import type { Db } from "@/lib/db";
import type { ExamStatus, Prisma, QuestionType } from "@/generated/prisma/client";
import { formatDateTime, zonedLocalToUtc } from "@/lib/dates";
import { notifyClassStudents } from "./notifications";
import { examDetailsSchema, questionSchema, type ExamDetailsInput, type QuestionInput } from "@/lib/validation/exams";
import { conflictError, notFoundError, validationError } from "@/server/errors";
import { parseOrThrow } from "@/server/validation";
import { writeAudit } from "./audit";
import { examState, finalizeExpiredAttempts } from "./exam-rules";
import { assertRole, type TenantContext } from "./tenant-access";

type Tx = Prisma.TransactionClient;

async function findExam(db: Db | Tx, ctx: TenantContext, examId: string) {
  const exam = await db.exam.findFirst({
    where: { id: examId, tenantId: ctx.tenant.id },
    include: { _count: { select: { submissions: true, questions: true } } },
  });
  if (!exam) throw notFoundError("Exam not found");
  return exam;
}

async function audit(tx: Tx, ctx: TenantContext, action: string, examId: string, metadata?: Prisma.InputJsonValue) {
  await writeAudit(tx, { tenantId: ctx.tenant.id, actorUserId: ctx.userId, action, entityType: "Exam", entityId: examId, metadata });
}

/** Parse details and convert the wall-clock times from the tenant's zone to UTC. */
async function resolveDetails(tx: Tx, ctx: TenantContext, input: ExamDetailsInput) {
  const d = parseOrThrow(examDetailsSchema, input);
  const startsAt = zonedLocalToUtc(d.startsAt, ctx.tenant.timeZone);
  const endsAt = zonedLocalToUtc(d.endsAt, ctx.tenant.timeZone);
  const errors: Record<string, string[]> = {};
  if (!startsAt) errors.startsAt = ["Choose a valid start time."];
  if (!endsAt) errors.endsAt = ["Choose a valid end time."];
  if (startsAt && endsAt && endsAt <= startsAt) errors.endsAt = ["The exam must end after it starts."];
  if (startsAt && endsAt && d.durationMinutes * 60_000 > endsAt.getTime() - startsAt.getTime()) {
    errors.durationMinutes = ["The duration is longer than the time between start and end."];
  }
  const klass = await tx.class.findFirst({ where: { id: d.classId, tenantId: ctx.tenant.id }, select: { id: true, status: true } });
  if (!klass) errors.classId = ["Choose a class from your portal."];
  else if (klass.status !== "ACTIVE") errors.classId = ["That class is archived."];
  if (d.subjectId) {
    const subject = await tx.subject.findFirst({ where: { id: d.subjectId, tenantId: ctx.tenant.id }, select: { id: true } });
    if (!subject) errors.subjectId = ["Choose a subject from your portal."];
  }
  if (Object.keys(errors).length) throw validationError(errors);
  return { ...d, startsAt: startsAt!, endsAt: endsAt! };
}

async function recomputeTotal(tx: Tx, examId: string) {
  const agg = await tx.question.aggregate({ where: { examId }, _sum: { marks: true } });
  await tx.exam.update({ where: { id: examId }, data: { totalMarks: agg._sum.marks ?? 0 } });
}

// ───────────── Exams ─────────────

export async function listExams(db: Db, ctx: TenantContext, { status, now = new Date() }: { status?: ExamStatus; now?: Date } = {}) {
  assertRole(ctx, "OWNER", "TEACHER");
  const exams = await db.exam.findMany({
    where: { tenantId: ctx.tenant.id, ...(status ? { status } : {}) },
    orderBy: [{ startsAt: "desc" }],
    select: {
      id: true, title: true, status: true, startsAt: true, endsAt: true, durationMinutes: true, totalMarks: true,
      class: { select: { id: true, name: true } },
      subject: { select: { name: true } },
      _count: { select: { questions: true, submissions: true } },
    },
  });
  return exams.map((e) => ({ ...e, state: examState(e, now) }));
}

export async function getExam(db: Db, ctx: TenantContext, examId: string, now = new Date()) {
  assertRole(ctx, "OWNER", "TEACHER");
  const exam = await db.exam.findFirst({
    where: { id: examId, tenantId: ctx.tenant.id },
    include: {
      class: { select: { id: true, name: true, academicSession: true } },
      subject: { select: { id: true, name: true } },
      questions: { orderBy: { position: "asc" }, include: { options: { orderBy: { position: "asc" } } } },
      _count: { select: { submissions: true } },
    },
  });
  if (!exam) throw notFoundError("Exam not found");
  const state = examState(exam, now);
  return {
    ...exam,
    state,
    canEditQuestions: exam.status === "DRAFT",
    canEditDetails: exam.status === "DRAFT" || (exam.status === "PUBLISHED" && state === "scheduled" && exam._count.submissions === 0),
    canUnpublish: exam.status === "PUBLISHED" && state === "scheduled" && exam._count.submissions === 0,
    canClose: exam.status === "PUBLISHED" && state === "open",
    canCancel: exam.status !== "CANCELLED",
    canDelete: exam.status === "DRAFT",
  };
}

export async function createExam(db: Db, ctx: TenantContext, input: ExamDetailsInput) {
  assertRole(ctx, "OWNER", "TEACHER");
  return db.$transaction(async (tx) => {
    const d = await resolveDetails(tx, ctx, input);
    const exam = await tx.exam.create({ data: { ...d, tenantId: ctx.tenant.id, createdById: ctx.userId } });
    await audit(tx, ctx, "exam.created", exam.id, { title: exam.title });
    return exam;
  });
}

export async function updateExamDetails(db: Db, ctx: TenantContext, examId: string, input: ExamDetailsInput, now = new Date()) {
  assertRole(ctx, "OWNER", "TEACHER");
  return db.$transaction(async (tx) => {
    const exam = await findExam(tx, ctx, examId);
    const editable = exam.status === "DRAFT" || (exam.status === "PUBLISHED" && now < exam.startsAt && exam._count.submissions === 0);
    if (!editable) throw conflictError("This exam has already started, so its details can't be changed.");
    const d = await resolveDetails(tx, ctx, input);
    if (exam.status === "PUBLISHED") {
      if (d.endsAt <= now) throw validationError({ endsAt: ["A published exam must end in the future."] });
      if (d.passMarks !== null && d.passMarks > exam.totalMarks) throw validationError({ passMarks: [`Pass marks can't exceed the total (${exam.totalMarks}).`] });
    }
    const updated = await tx.exam.update({ where: { id: exam.id }, data: d });
    await audit(tx, ctx, exam.status === "PUBLISHED" ? "exam.rescheduled" : "exam.updated", exam.id);
    const timesChanged = d.startsAt.getTime() !== exam.startsAt.getTime() || d.endsAt.getTime() !== exam.endsAt.getTime()
      || d.durationMinutes !== exam.durationMinutes || d.classId !== exam.classId;
    if (exam.status === "PUBLISHED" && timesChanged) {
      await notifyClassStudents(tx, ctx.tenant.id, updated.classId, {
        type: "exam.rescheduled",
        title: `Exam rescheduled: ${updated.title}`,
        body: `Now opens ${formatDateTime(updated.startsAt, ctx.tenant.timeZone)}. You'll have ${updated.durationMinutes} minutes.`,
        link: `/p/${ctx.tenant.slug}/exams/${updated.id}`,
      });
    }
    return updated;
  });
}

export async function publishExam(db: Db, ctx: TenantContext, examId: string, now = new Date()) {
  assertRole(ctx, "OWNER", "TEACHER");
  return db.$transaction(async (tx) => {
    const exam = await findExam(tx, ctx, examId);
    if (exam.status !== "DRAFT") throw conflictError("Only draft exams can be published.");
    const problems: string[] = [];
    if (exam._count.questions === 0) problems.push("Add at least one question.");
    if (exam.endsAt <= now) problems.push("The end time is in the past. Reschedule the exam first.");
    if (exam.passMarks !== null && exam.passMarks > exam.totalMarks) problems.push(`Pass marks (${exam.passMarks}) are more than the total (${exam.totalMarks}).`);
    const klass = await tx.class.findFirst({ where: { id: exam.classId, tenantId: ctx.tenant.id }, select: { status: true } });
    if (klass?.status !== "ACTIVE") problems.push("The class is archived.");
    if (problems.length) throw validationError({ publish: problems });
    const updated = await tx.exam.update({ where: { id: exam.id }, data: { status: "PUBLISHED", publishedAt: now } });
    await audit(tx, ctx, "exam.published", exam.id);
    await notifyClassStudents(tx, ctx.tenant.id, exam.classId, {
      type: "exam.published",
      title: `New exam: ${exam.title}`,
      body: `Opens ${formatDateTime(exam.startsAt, ctx.tenant.timeZone)}. You'll have ${exam.durationMinutes} minutes.`,
      link: `/p/${ctx.tenant.slug}/exams/${exam.id}`,
    });
    return updated;
  });
}

export async function unpublishExam(db: Db, ctx: TenantContext, examId: string, now = new Date()) {
  assertRole(ctx, "OWNER", "TEACHER");
  await db.$transaction(async (tx) => {
    const exam = await findExam(tx, ctx, examId);
    if (exam.status !== "PUBLISHED" || now >= exam.startsAt || exam._count.submissions > 0) {
      throw conflictError("Only a published exam that hasn't started can be moved back to draft.");
    }
    await tx.exam.update({ where: { id: exam.id }, data: { status: "DRAFT", publishedAt: null } });
    await audit(tx, ctx, "exam.unpublished", exam.id);
  });
}

/** End an open exam now. In-progress attempts are submitted with their saved answers. */
export async function closeExam(db: Db, ctx: TenantContext, examId: string, now = new Date()) {
  assertRole(ctx, "OWNER", "TEACHER");
  await db.$transaction(async (tx) => {
    const exam = await findExam(tx, ctx, examId);
    if (exam.status !== "PUBLISHED" || examState(exam, now) !== "open") throw conflictError("Only an exam that is currently open can be ended early.");
    await tx.exam.update({ where: { id: exam.id }, data: { status: "CLOSED", closedAt: now } });
    await tx.examSubmission.updateMany({
      where: { tenantId: ctx.tenant.id, examId: exam.id, status: "IN_PROGRESS" },
      data: { status: "AUTO_SUBMITTED", submittedAt: now },
    });
    await audit(tx, ctx, "exam.closed", exam.id);
  });
}

export async function cancelExam(db: Db, ctx: TenantContext, examId: string) {
  assertRole(ctx, "OWNER", "TEACHER");
  await db.$transaction(async (tx) => {
    const exam = await findExam(tx, ctx, examId);
    if (exam.status === "CANCELLED") return;
    await tx.exam.update({ where: { id: exam.id }, data: { status: "CANCELLED" } });
    await audit(tx, ctx, "exam.cancelled", exam.id, { from: exam.status });
    if (exam.status !== "DRAFT") {
      await notifyClassStudents(tx, ctx.tenant.id, exam.classId, {
        type: "exam.cancelled",
        title: `Exam cancelled: ${exam.title}`,
        body: "Your teacher has cancelled this exam.",
        link: `/p/${ctx.tenant.slug}/exams`,
      });
    }
  });
}

export async function deleteDraftExam(db: Db, ctx: TenantContext, examId: string) {
  assertRole(ctx, "OWNER", "TEACHER");
  await db.$transaction(async (tx) => {
    const exam = await findExam(tx, ctx, examId);
    if (exam.status !== "DRAFT") throw conflictError("Only drafts can be deleted. Cancel a published exam instead.");
    await tx.exam.delete({ where: { id: exam.id } });
    await audit(tx, ctx, "exam.deleted", exam.id, { title: exam.title });
  });
}

// ───────────── Questions (draft only) ─────────────

function optionRows(q: ReturnType<typeof questionSchema.parse>) {
  if (q.type === "TRUE_FALSE") {
    return [
      { text: "True", isCorrect: q.trueFalseAnswer === "true", position: 0 },
      { text: "False", isCorrect: q.trueFalseAnswer === "false", position: 1 },
    ];
  }
  if (q.type === "SINGLE_CHOICE" || q.type === "MULTIPLE_CHOICE") {
    return q.options.map((o, i) => ({ text: o.text, isCorrect: o.isCorrect, position: i }));
  }
  return [];
}

async function draftExam(tx: Tx, ctx: TenantContext, examId: string) {
  const exam = await findExam(tx, ctx, examId);
  if (exam.status !== "DRAFT") throw conflictError("Questions can only be changed while the exam is a draft.");
  return exam;
}

async function questionInDraft(tx: Tx, ctx: TenantContext, questionId: string) {
  const q = await tx.question.findFirst({ where: { id: questionId, tenantId: ctx.tenant.id }, select: { id: true, examId: true, position: true } });
  if (!q) throw notFoundError("Question not found");
  await draftExam(tx, ctx, q.examId);
  return q;
}

export async function addQuestion(db: Db, ctx: TenantContext, examId: string, input: QuestionInput) {
  assertRole(ctx, "OWNER", "TEACHER");
  const q = parseOrThrow(questionSchema, input);
  return db.$transaction(async (tx) => {
    const exam = await draftExam(tx, ctx, examId);
    const last = await tx.question.aggregate({ where: { examId: exam.id }, _max: { position: true } });
    const question = await tx.question.create({
      data: {
        tenantId: ctx.tenant.id, examId: exam.id, type: q.type as QuestionType, prompt: q.prompt, marks: q.marks,
        modelAnswer: q.type === "SHORT_ANSWER" || q.type === "LONG_ANSWER" ? q.modelAnswer : null,
        position: (last._max.position ?? -1) + 1,
        options: { create: optionRows(q) }, // tenantId is inherited through the composite relation
      },
    });
    await recomputeTotal(tx, exam.id);
    return question;
  });
}

export async function updateQuestion(db: Db, ctx: TenantContext, questionId: string, input: QuestionInput) {
  assertRole(ctx, "OWNER", "TEACHER");
  const q = parseOrThrow(questionSchema, input);
  return db.$transaction(async (tx) => {
    const existing = await questionInDraft(tx, ctx, questionId);
    await tx.questionOption.deleteMany({ where: { tenantId: ctx.tenant.id, questionId: existing.id } });
    const question = await tx.question.update({
      where: { id: existing.id },
      data: {
        type: q.type as QuestionType, prompt: q.prompt, marks: q.marks,
        modelAnswer: q.type === "SHORT_ANSWER" || q.type === "LONG_ANSWER" ? q.modelAnswer : null,
        options: { create: optionRows(q) }, // tenantId is inherited through the composite relation
      },
    });
    await recomputeTotal(tx, existing.examId);
    return question;
  });
}

export async function deleteQuestion(db: Db, ctx: TenantContext, questionId: string) {
  assertRole(ctx, "OWNER", "TEACHER");
  await db.$transaction(async (tx) => {
    const q = await questionInDraft(tx, ctx, questionId);
    await tx.question.delete({ where: { id: q.id } });
    const rest = await tx.question.findMany({ where: { examId: q.examId }, orderBy: { position: "asc" }, select: { id: true } });
    for (const [i, r] of rest.entries()) await tx.question.update({ where: { id: r.id }, data: { position: i } });
    await recomputeTotal(tx, q.examId);
  });
}

export async function moveQuestion(db: Db, ctx: TenantContext, questionId: string, direction: "up" | "down") {
  assertRole(ctx, "OWNER", "TEACHER");
  await db.$transaction(async (tx) => {
    const q = await questionInDraft(tx, ctx, questionId);
    const all = await tx.question.findMany({ where: { examId: q.examId }, orderBy: { position: "asc" }, select: { id: true } });
    const i = all.findIndex((x) => x.id === q.id);
    const j = direction === "up" ? i - 1 : i + 1;
    if (j < 0 || j >= all.length) return;
    [all[i], all[j]] = [all[j], all[i]];
    for (const [pos, r] of all.entries()) await tx.question.update({ where: { id: r.id }, data: { position: pos } });
  });
}

// ───────────── Submissions (review) ─────────────

export type SubmissionRowStatus = "NOT_STARTED" | "IN_PROGRESS" | "SUBMITTED" | "AUTO_SUBMITTED";

export async function listSubmissions(db: Db, ctx: TenantContext, examId: string, now = new Date()) {
  assertRole(ctx, "OWNER", "TEACHER");
  const exam = await findExam(db, ctx, examId);
  await finalizeExpiredAttempts(db, ctx.tenant.id, now, exam.id);
  const [enrolled, submissions] = await Promise.all([
    db.enrollment.findMany({
      where: { tenantId: ctx.tenant.id, classId: exam.classId, status: "ACTIVE", student: { status: "ACTIVE" } },
      select: { student: { select: { id: true, fullName: true, studentCode: true } } },
    }),
    db.examSubmission.findMany({
      where: { tenantId: ctx.tenant.id, examId: exam.id },
      select: {
        id: true, status: true, startedAt: true, submittedAt: true, deadlineAt: true, lastSavedAt: true,
        student: { select: { id: true, fullName: true, studentCode: true } },
        answers: { select: { selectedOptionIds: true, textAnswer: true } },
      },
    }),
  ]);
  const byStudent = new Map(submissions.map((s) => [s.student.id, s]));
  const rows = new Map<string, {
    student: { id: string; fullName: string; studentCode: string };
    submissionId: string | null; status: SubmissionRowStatus; startedAt: Date | null; submittedAt: Date | null; answered: number;
  }>();
  for (const { student } of enrolled) {
    rows.set(student.id, { student, submissionId: null, status: "NOT_STARTED", startedAt: null, submittedAt: null, answered: 0 });
  }
  for (const s of byStudent.values()) {
    rows.set(s.student.id, {
      student: s.student, submissionId: s.id, status: s.status, startedAt: s.startedAt, submittedAt: s.submittedAt,
      answered: s.answers.filter((a) => a.selectedOptionIds.length > 0 || a.textAnswer).length,
    });
  }
  const list = [...rows.values()].sort((a, b) => a.student.fullName.localeCompare(b.student.fullName));
  return {
    exam: { ...exam, state: examState(exam, now) },
    rows: list,
    counts: {
      total: list.length,
      submitted: list.filter((r) => r.status === "SUBMITTED" || r.status === "AUTO_SUBMITTED").length,
      inProgress: list.filter((r) => r.status === "IN_PROGRESS").length,
      notStarted: list.filter((r) => r.status === "NOT_STARTED").length,
    },
  };
}

export async function getSubmissionReview(db: Db, ctx: TenantContext, submissionId: string, now = new Date()) {
  assertRole(ctx, "OWNER", "TEACHER");
  await finalizeExpiredAttempts(db, ctx.tenant.id, now);
  const sub = await db.examSubmission.findFirst({
    where: { id: submissionId, tenantId: ctx.tenant.id },
    include: {
      student: { select: { id: true, fullName: true, studentCode: true } },
      answers: true,
      exam: {
        include: {
          class: { select: { name: true } },
          questions: { orderBy: { position: "asc" }, include: { options: { orderBy: { position: "asc" } } } },
        },
      },
    },
  });
  if (!sub) throw notFoundError("Submission not found");
  const answers = new Map(sub.answers.map((a) => [a.questionId, a]));
  return {
    ...sub,
    items: sub.exam.questions.map((q) => {
      const a = answers.get(q.id);
      const selected = new Set(a?.selectedOptionIds ?? []);
      const objective = q.type === "SINGLE_CHOICE" || q.type === "MULTIPLE_CHOICE" || q.type === "TRUE_FALSE";
      const matchesKey = objective && a && selected.size > 0
        ? q.options.every((o) => o.isCorrect === selected.has(o.id))
        : null;
      return { question: q, selected, textAnswer: a?.textAnswer ?? null, answered: Boolean(a && (selected.size || a.textAnswer)), matchesKey };
    }),
  };
}
