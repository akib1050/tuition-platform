import type { Db } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import { answersSchema, SHORT_ANSWER_MAX, type AnswerInput } from "@/lib/validation/exams";
import { conflictError, forbiddenError, notFoundError, validationError } from "@/server/errors";
import { parseOrThrow } from "@/server/validation";
import { writeAudit } from "./audit";
import { notifyUsers } from "./notifications";
import { attemptDeadline, examState, finalizeExpiredAttempts, SUBMIT_GRACE_MS, type ExamState } from "./exam-rules";
import { assertRole, type TenantContext } from "./tenant-access";

type Tx = Prisma.TransactionClient;

async function me(db: Db | Tx, ctx: TenantContext) {
  assertRole(ctx, "STUDENT");
  const student = await db.studentProfile.findFirst({
    where: { tenantId: ctx.tenant.id, userId: ctx.userId, status: "ACTIVE" },
    select: { id: true },
  });
  if (!student) throw forbiddenError();
  return student;
}

/** Students only ever see published/closed exams for classes they're actively enrolled in. */
function visibleTo(ctx: TenantContext, studentId: string): Prisma.ExamWhereInput {
  return {
    tenantId: ctx.tenant.id,
    status: { in: ["PUBLISHED", "CLOSED"] },
    class: { enrollments: { some: { studentId, status: "ACTIVE" } } },
  };
}

async function eligibleExam(db: Db | Tx, ctx: TenantContext, studentId: string, examId: string) {
  const exam = await db.exam.findFirst({
    where: { id: examId, ...visibleTo(ctx, studentId) },
    select: {
      id: true, title: true, instructions: true, status: true, startsAt: true, endsAt: true, durationMinutes: true,
      totalMarks: true, passMarks: true, closedAt: true,
      class: { select: { name: true } }, subject: { select: { name: true } },
      _count: { select: { questions: true } },
    },
  });
  if (!exam) throw notFoundError("Exam not found");
  return exam;
}

export type MyAttemptStatus = "NOT_STARTED" | "IN_PROGRESS" | "SUBMITTED" | "AUTO_SUBMITTED" | "MISSED";

function myStatus(state: ExamState, sub: { status: string } | null | undefined): MyAttemptStatus {
  if (sub) return sub.status as MyAttemptStatus;
  return state === "ended" ? "MISSED" : "NOT_STARTED";
}

export async function listMyExams(db: Db, ctx: TenantContext, now = new Date()) {
  const student = await me(db, ctx);
  await finalizeExpiredAttempts(db, ctx.tenant.id, now);
  const exams = await db.exam.findMany({
    where: visibleTo(ctx, student.id),
    orderBy: { startsAt: "asc" },
    select: {
      id: true, title: true, status: true, startsAt: true, endsAt: true, durationMinutes: true, totalMarks: true,
      class: { select: { name: true } }, subject: { select: { name: true } },
      submissions: { where: { studentId: student.id }, select: { status: true, submittedAt: true, deadlineAt: true } },
    },
  });
  return exams.map(({ submissions, ...e }) => {
    const state = examState(e, now);
    return { ...e, state, mine: myStatus(state, submissions[0]), submittedAt: submissions[0]?.submittedAt ?? null };
  });
}

/** Intro page data: no questions are returned here. */
export async function getMyExam(db: Db, ctx: TenantContext, examId: string, now = new Date()) {
  const student = await me(db, ctx);
  await finalizeExpiredAttempts(db, ctx.tenant.id, now, examId);
  const exam = await eligibleExam(db, ctx, student.id, examId);
  const sub = await db.examSubmission.findUnique({
    where: { examId_studentId: { examId: exam.id, studentId: student.id } },
    select: { status: true, startedAt: true, deadlineAt: true, submittedAt: true },
  });
  const state = examState(exam, now);
  return { exam, state, submission: sub, mine: myStatus(state, sub) };
}

/** Start (or resume) the single attempt. Idempotent; safe under double clicks. */
export async function startAttempt(db: Db, ctx: TenantContext, examId: string, now = new Date()) {
  const student = await me(db, ctx);
  await finalizeExpiredAttempts(db, ctx.tenant.id, now, examId);
  const exam = await eligibleExam(db, ctx, student.id, examId);
  const existing = await db.examSubmission.findUnique({ where: { examId_studentId: { examId: exam.id, studentId: student.id } } });
  if (existing) {
    if (existing.status === "IN_PROGRESS") return existing;
    throw conflictError("You have already submitted this exam.");
  }
  const state = examState(exam, now);
  if (state === "scheduled") throw conflictError("This exam hasn't started yet.");
  if (state !== "open") throw conflictError("This exam has ended.");
  try {
    return await db.$transaction(async (tx) => {
      const sub = await tx.examSubmission.create({
        data: { tenantId: ctx.tenant.id, examId: exam.id, studentId: student.id, startedAt: now, deadlineAt: attemptDeadline(now, exam) },
      });
      await writeAudit(tx, {
        tenantId: ctx.tenant.id, actorUserId: ctx.userId, action: "exam.attempt_started", entityType: "ExamSubmission", entityId: sub.id,
        metadata: { examId: exam.id },
      });
      return sub;
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      const sub = await db.examSubmission.findUniqueOrThrow({ where: { examId_studentId: { examId: exam.id, studentId: student.id } } });
      if (sub.status === "IN_PROGRESS") return sub;
      throw conflictError("You have already submitted this exam.");
    }
    throw err;
  }
}

/**
 * The live attempt: questions WITHOUT answer keys or model answers, the student's saved answers,
 * the server deadline and the server's clock (so the browser countdown can correct for skew).
 */
export async function getAttempt(db: Db, ctx: TenantContext, examId: string, now = new Date()) {
  const student = await me(db, ctx);
  await finalizeExpiredAttempts(db, ctx.tenant.id, now, examId);
  const exam = await eligibleExam(db, ctx, student.id, examId);
  const sub = await db.examSubmission.findUnique({
    where: { examId_studentId: { examId: exam.id, studentId: student.id } },
    include: { answers: { select: { questionId: true, selectedOptionIds: true, textAnswer: true } } },
  });
  if (!sub) return { status: "NOT_STARTED" as const, exam };
  if (sub.status !== "IN_PROGRESS") return { status: sub.status, exam, submittedAt: sub.submittedAt };

  const questions = await db.question.findMany({
    where: { tenantId: ctx.tenant.id, examId: exam.id },
    orderBy: { position: "asc" },
    select: {
      id: true, type: true, prompt: true, marks: true, position: true,
      options: { orderBy: { position: "asc" }, select: { id: true, text: true } }, // no isCorrect
    },
  });
  return {
    status: "IN_PROGRESS" as const,
    exam,
    deadlineAt: sub.deadlineAt,
    serverNow: now,
    lastSavedAt: sub.lastSavedAt,
    questions,
    answers: sub.answers,
  };
}

async function liveAttempt(tx: Tx, ctx: TenantContext, studentId: string, examId: string) {
  const sub = await tx.examSubmission.findUnique({
    where: { examId_studentId: { examId, studentId } },
    include: { exam: { select: { id: true, status: true, tenantId: true } } },
  });
  if (!sub || sub.tenantId !== ctx.tenant.id) throw notFoundError("You haven't started this exam.");
  return sub;
}

async function writeAnswers(tx: Tx, ctx: TenantContext, submissionId: string, examId: string, input: AnswerInput[]) {
  const answers = parseOrThrow(answersSchema, input);
  if (answers.length === 0) return 0;
  const ids = answers.map((a) => a.questionId);
  if (new Set(ids).size !== ids.length) throw validationError({ answers: ["Each question can only be answered once."] });
  const questions = await tx.question.findMany({
    where: { tenantId: ctx.tenant.id, examId, id: { in: ids } },
    select: { id: true, type: true, options: { select: { id: true } } },
  });
  const byId = new Map(questions.map((q) => [q.id, q]));
  for (const a of answers) {
    const q = byId.get(a.questionId);
    if (!q) throw validationError({ answers: ["An answer refers to a question that isn't in this exam."] });
    const valid = new Set(q.options.map((o) => o.id));
    if (a.selectedOptionIds.some((id) => !valid.has(id))) throw validationError({ answers: ["Invalid option selected."] });
    const choice = q.type === "SINGLE_CHOICE" || q.type === "TRUE_FALSE" || q.type === "MULTIPLE_CHOICE";
    if ((q.type === "SINGLE_CHOICE" || q.type === "TRUE_FALSE") && a.selectedOptionIds.length > 1) {
      throw validationError({ answers: ["Choose only one option."] });
    }
    if (choice && a.textAnswer) throw validationError({ answers: ["This question takes a choice, not text."] });
    if (!choice && a.selectedOptionIds.length) throw validationError({ answers: ["This question takes a written answer."] });
    if (q.type === "SHORT_ANSWER" && (a.textAnswer?.length ?? 0) > SHORT_ANSWER_MAX) {
      throw validationError({ answers: [`Short answers are limited to ${SHORT_ANSWER_MAX} characters.`] });
    }
  }
  for (const a of answers) {
    const data = { selectedOptionIds: [...new Set(a.selectedOptionIds)], textAnswer: a.textAnswer };
    await tx.answer.upsert({
      where: { submissionId_questionId: { submissionId, questionId: a.questionId } },
      create: { tenantId: ctx.tenant.id, submissionId, questionId: a.questionId, ...data },
      update: data,
    });
  }
  return answers.length;
}

const TIME_UP = "Time is up. Your last saved answers have been submitted.";

/** Autosave. Accepted until the deadline plus a short network grace period. */
export async function saveAnswers(db: Db, ctx: TenantContext, examId: string, answers: AnswerInput[], now = new Date()) {
  const student = await me(db, ctx);
  return db.$transaction(async (tx) => {
    const sub = await liveAttempt(tx, ctx, student.id, examId);
    if (sub.status !== "IN_PROGRESS") throw conflictError("This exam has already been submitted.");
    if (sub.exam.status !== "PUBLISHED") {
      throw conflictError(sub.exam.status === "CLOSED" ? "Your teacher has ended this exam." : "This exam is no longer available.");
    }
    if (now.getTime() > sub.deadlineAt.getTime() + SUBMIT_GRACE_MS) {
      await tx.examSubmission.update({ where: { id: sub.id }, data: { status: "AUTO_SUBMITTED", submittedAt: sub.deadlineAt } });
      throw conflictError(TIME_UP);
    }
    const saved = await writeAnswers(tx, ctx, sub.id, examId, answers);
    await tx.examSubmission.update({ where: { id: sub.id }, data: { lastSavedAt: now } });
    return { savedAt: now, saved };
  });
}

/**
 * Final submit. Saves any last answers, then locks the attempt. Repeating it is harmless.
 * After the deadline (+grace) the new answers are refused and the saved ones are submitted.
 */
export async function submitAttempt(
  db: Db, ctx: TenantContext, examId: string, answers: AnswerInput[] = [], now = new Date(), opts: { timeUp?: boolean } = {},
) {
  const student = await me(db, ctx);
  const receipt = (tx: Tx, title: string) => notifyUsers(tx, ctx.tenant.id, [ctx.userId], {
    type: "exam.submitted",
    title: `We received your answers for ${title}`,
    body: "Your results will appear in the portal once your teacher publishes them.",
    link: `/p/${ctx.tenant.slug}/exams/${examId}`,
  });
  const result = await db.$transaction(async (tx) => {
    const sub = await liveAttempt(tx, ctx, student.id, examId);
    if (sub.status !== "IN_PROGRESS") return { status: sub.status, submittedAt: sub.submittedAt!, late: false };
    const { title } = await tx.exam.findUniqueOrThrow({ where: { id: sub.examId }, select: { title: true } });
    const late = now.getTime() > sub.deadlineAt.getTime() + SUBMIT_GRACE_MS || sub.exam.status !== "PUBLISHED";
    if (late) {
      const s = await tx.examSubmission.update({
        where: { id: sub.id }, data: { status: "AUTO_SUBMITTED", submittedAt: sub.exam.status === "CLOSED" ? now : sub.deadlineAt },
      });
      await receipt(tx, title);
      return { status: s.status, submittedAt: s.submittedAt!, late: true };
    }
    await writeAnswers(tx, ctx, sub.id, examId, answers);
    // timeUp: the browser's timer ran out and submitted for the student (still within the grace period).
    const s = await tx.examSubmission.update({
      where: { id: sub.id },
      data: { status: opts.timeUp ? "AUTO_SUBMITTED" : "SUBMITTED", submittedAt: opts.timeUp ? sub.deadlineAt : now, lastSavedAt: now },
    });
    await writeAudit(tx, {
      tenantId: ctx.tenant.id, actorUserId: ctx.userId, action: "exam.submitted", entityType: "ExamSubmission", entityId: sub.id,
      metadata: { examId },
    });
    await receipt(tx, title);
    return { status: s.status, submittedAt: s.submittedAt!, late: Boolean(opts.timeUp) };
  });
  return { ...result, message: result.late ? TIME_UP : "Your answers have been submitted." };
}
