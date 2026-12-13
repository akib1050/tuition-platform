import type { Db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { autoMark, computeResult, formatMarks, isObjective, isValidAward } from "@/lib/exams/marking";
import { saveMarksSchema, type SaveMarksInput } from "@/lib/validation/marking";
import { conflictError, notFoundError, validationError } from "@/server/errors";
import { parseOrThrow } from "@/server/validation";
import { writeAudit } from "./audit";
import { examState, finalizeExpiredAttempts } from "./exam-rules";
import { notifyUsers } from "./notifications";
import { assertRole, type TenantContext } from "./tenant-access";

type Tx = Prisma.TransactionClient;
const FINISHED = ["SUBMITTED", "AUTO_SUBMITTED"] as const;

async function findExam(db: Db | Tx, ctx: TenantContext, examId: string) {
  const exam = await db.exam.findFirst({
    where: { id: examId, tenantId: ctx.tenant.id },
    include: {
      class: { select: { id: true, name: true } },
      questions: { orderBy: { position: "asc" }, include: { options: { orderBy: { position: "asc" } } } },
    },
  });
  if (!exam) throw notFoundError("Exam not found");
  return exam;
}

type ExamWithQuestions = Awaited<ReturnType<typeof findExam>>;

/** Recompute a result's figures from its answers' awarded marks. */
async function recompute(tx: Tx, exam: ExamWithQuestions, submissionId: string) {
  const answers = await tx.answer.findMany({ where: { submissionId }, select: { questionId: true, awardedMarks: true } });
  const byQ = new Map(answers.map((a) => [a.questionId, a.awardedMarks]));
  const figures = computeResult(exam.questions.map((q) => byQ.get(q.id) ?? null), exam.totalMarks, exam.passMarks);
  return tx.result.update({ where: { submissionId }, data: figures });
}

/**
 * Make sure every finished submission has an answer row per question (blank where unanswered),
 * auto marks for objective/blank answers, and a DRAFT result. Idempotent.
 */
async function prepareResults(tx: Tx, ctx: TenantContext, exam: ExamWithQuestions) {
  const subs = await tx.examSubmission.findMany({
    where: { tenantId: ctx.tenant.id, examId: exam.id, status: { in: [...FINISHED] }, result: null },
    include: { answers: true },
  });
  for (const sub of subs) {
    const byQ = new Map(sub.answers.map((a) => [a.questionId, a]));
    for (const q of exam.questions) {
      const a = byQ.get(q.id);
      const auto = autoMark(q, a ?? null);
      if (a) {
        await tx.answer.update({
          where: { id: a.id },
          data: { autoMarks: auto, awardedMarks: a.awardedMarks ?? auto },
        });
      } else {
        await tx.answer.create({
          data: { tenantId: ctx.tenant.id, submissionId: sub.id, questionId: q.id, autoMarks: auto, awardedMarks: auto },
        });
      }
    }
    await tx.result.create({ data: { tenantId: ctx.tenant.id, submissionId: sub.id, totalMarks: exam.totalMarks } });
    await recompute(tx, exam, sub.id);
  }
}

export async function getMarkingOverview(db: Db, ctx: TenantContext, examId: string, now = new Date()) {
  assertRole(ctx, "OWNER", "TEACHER");
  await finalizeExpiredAttempts(db, ctx.tenant.id, now, examId);
  const exam = await db.$transaction(async (tx) => {
    const e = await findExam(tx, ctx, examId);
    await prepareResults(tx, ctx, e);
    return e;
  });
  const [enrolled, subs] = await Promise.all([
    db.enrollment.findMany({
      where: { tenantId: ctx.tenant.id, classId: exam.classId, status: "ACTIVE", student: { status: "ACTIVE" } },
      select: { student: { select: { id: true, fullName: true, studentCode: true } } },
    }),
    db.examSubmission.findMany({
      where: { tenantId: ctx.tenant.id, examId: exam.id },
      select: {
        id: true, status: true, submittedAt: true,
        student: { select: { id: true, fullName: true, studentCode: true } },
        result: { select: { obtainedMarks: true, percentage: true, passed: true, pendingCount: true, status: true, version: true, publishedAt: true } },
      },
    }),
  ]);
  const rows = new Map<string, {
    student: { id: string; fullName: string; studentCode: string };
    submissionId: string | null;
    attempt: "NOT_STARTED" | "IN_PROGRESS" | "SUBMITTED" | "AUTO_SUBMITTED";
    result: (typeof subs)[number]["result"];
  }>();
  for (const { student } of enrolled) rows.set(student.id, { student, submissionId: null, attempt: "NOT_STARTED", result: null });
  for (const s of subs) rows.set(s.student.id, { student: s.student, submissionId: s.id, attempt: s.status, result: s.result });
  const list = [...rows.values()].sort((a, b) => a.student.fullName.localeCompare(b.student.fullName));
  const results = list.map((r) => r.result).filter((r): r is NonNullable<typeof r> => Boolean(r));
  return {
    exam: { id: exam.id, title: exam.title, totalMarks: exam.totalMarks, passMarks: exam.passMarks, className: exam.class.name, state: examState(exam, now) },
    rows: list,
    counts: {
      toMark: results.filter((r) => r.pendingCount > 0).length,
      ready: results.filter((r) => r.pendingCount === 0 && r.status === "DRAFT").length,
      published: results.filter((r) => r.status === "PUBLISHED").length,
      inProgress: list.filter((r) => r.attempt === "IN_PROGRESS").length,
      absent: list.filter((r) => r.attempt === "NOT_STARTED").length,
    },
    stats: results.length
      ? {
          average: Math.round((results.reduce((s, r) => s + r.percentage, 0) / results.length) * 10) / 10,
          highest: Math.max(...results.map((r) => r.obtainedMarks)),
          lowest: Math.min(...results.map((r) => r.obtainedMarks)),
          passed: results.filter((r) => r.passed === true).length,
        }
      : null,
  };
}

export async function getMarkingSheet(db: Db, ctx: TenantContext, submissionId: string, now = new Date()) {
  assertRole(ctx, "OWNER", "TEACHER");
  await finalizeExpiredAttempts(db, ctx.tenant.id, now);
  const sub = await db.examSubmission.findFirst({
    where: { id: submissionId, tenantId: ctx.tenant.id },
    select: { id: true, examId: true, status: true, submittedAt: true, student: { select: { id: true, fullName: true, studentCode: true } } },
  });
  if (!sub) throw notFoundError("Submission not found");
  if (sub.status === "IN_PROGRESS") throw conflictError("This student is still taking the exam.");
  const exam = await db.$transaction(async (tx) => {
    const e = await findExam(tx, ctx, sub.examId);
    await prepareResults(tx, ctx, e);
    return e;
  });
  const [answers, result, siblings] = await Promise.all([
    db.answer.findMany({ where: { submissionId: sub.id } }),
    db.result.findUniqueOrThrow({ where: { submissionId: sub.id } }),
    db.examSubmission.findMany({
      where: { tenantId: ctx.tenant.id, examId: exam.id, status: { in: [...FINISHED] } },
      orderBy: { student: { fullName: "asc" } },
      select: { id: true, result: { select: { pendingCount: true } } },
    }),
  ]);
  const byQ = new Map(answers.map((a) => [a.questionId, a]));
  const idx = siblings.findIndex((s) => s.id === sub.id);
  const nextUnmarked = [...siblings.slice(idx + 1), ...siblings.slice(0, idx)].find((s) => (s.result?.pendingCount ?? 1) > 0)?.id ?? null;
  return {
    submission: sub,
    exam: { id: exam.id, title: exam.title, totalMarks: exam.totalMarks, passMarks: exam.passMarks, state: examState(exam, now) },
    result,
    prevId: idx > 0 ? siblings[idx - 1].id : null,
    nextId: idx < siblings.length - 1 ? siblings[idx + 1].id : null,
    nextUnmarked,
    items: exam.questions.map((q) => {
      const a = byQ.get(q.id);
      return {
        question: q,
        objective: isObjective(q.type),
        selected: a?.selectedOptionIds ?? [],
        textAnswer: a?.textAnswer ?? null,
        autoMarks: a?.autoMarks ?? null,
        awardedMarks: a?.awardedMarks ?? null,
        feedback: a?.feedback ?? null,
      };
    }),
  };
}

/**
 * Save marks/feedback for one submission. Objective auto marks can be overridden.
 * Correcting an already-published result bumps its version, audits the change and notifies the student.
 */
export async function saveMarks(db: Db, ctx: TenantContext, submissionId: string, input: SaveMarksInput, now = new Date()) {
  assertRole(ctx, "OWNER", "TEACHER");
  const data = parseOrThrow(saveMarksSchema, input);
  return db.$transaction(async (tx) => {
    const sub = await tx.examSubmission.findFirst({
      where: { id: submissionId, tenantId: ctx.tenant.id },
      select: { id: true, examId: true, status: true, student: { select: { userId: true } } },
    });
    if (!sub) throw notFoundError("Submission not found");
    if (sub.status === "IN_PROGRESS") throw conflictError("This student is still taking the exam.");
    const exam = await findExam(tx, ctx, sub.examId);
    await prepareResults(tx, ctx, exam);
    const before = await tx.result.findUniqueOrThrow({ where: { submissionId: sub.id } });

    const questions = new Map(exam.questions.map((q) => [q.id, q]));
    const errors: Record<string, string[]> = {};
    for (const m of data.marks) {
      const q = questions.get(m.questionId);
      if (!q) throw validationError({ marks: ["A mark refers to a question that isn't in this exam."] });
      if (m.awardedMarks !== null && !isValidAward(m.awardedMarks, q.marks)) {
        errors[`q:${q.id}`] = [`Enter 0–${formatMarks(q.marks)} in steps of 0.25.`];
      }
    }
    if (Object.keys(errors).length) throw validationError(errors);

    for (const m of data.marks) {
      await tx.answer.update({
        where: { submissionId_questionId: { submissionId: sub.id, questionId: m.questionId } },
        data: { awardedMarks: m.awardedMarks, feedback: m.feedback, markedById: ctx.userId, markedAt: now },
      });
    }
    await tx.result.update({ where: { submissionId: sub.id }, data: { remarks: data.remarks, markedById: ctx.userId, markedAt: now } });
    let after = await recompute(tx, exam, sub.id);

    if (before.status === "PUBLISHED") {
      if (after.pendingCount > 0) throw validationError({ marks: ["A published result must stay fully marked."] });
      const changed = after.obtainedMarks !== before.obtainedMarks || after.passed !== before.passed || (before.remarks ?? null) !== data.remarks;
      if (changed) {
        after = await tx.result.update({ where: { id: after.id }, data: { version: { increment: 1 } } });
        await writeAudit(tx, {
          tenantId: ctx.tenant.id, actorUserId: ctx.userId, action: "result.corrected", entityType: "Result", entityId: after.id,
          metadata: { examId: exam.id, from: before.obtainedMarks, to: after.obtainedMarks, version: after.version },
        });
        await notifyUsers(tx, ctx.tenant.id, [sub.student.userId], {
          type: "result.updated",
          title: `Your result for ${exam.title} was updated`,
          body: "Your teacher corrected your marks. Open the portal to see the updated result.",
          link: `/p/${ctx.tenant.slug}/results/${exam.id}`,
        });
      }
    }
    return after;
  });
}

/**
 * Publish results for an exam that has ended. Only fully-marked results are published; the
 * rest are reported back. Optionally limit to specific submissions.
 */
export async function publishResults(
  db: Db, ctx: TenantContext, examId: string, opts: { submissionIds?: string[] } = {}, now = new Date(),
) {
  assertRole(ctx, "OWNER", "TEACHER");
  await finalizeExpiredAttempts(db, ctx.tenant.id, now, examId);
  return db.$transaction(async (tx) => {
    const exam = await findExam(tx, ctx, examId);
    if (examState(exam, now) !== "ended") throw conflictError("Results can be published once the exam has ended.");
    await prepareResults(tx, ctx, exam);
    const candidates = await tx.result.findMany({
      where: {
        tenantId: ctx.tenant.id, status: "DRAFT",
        submission: { examId: exam.id, ...(opts.submissionIds ? { id: { in: opts.submissionIds } } : {}) },
      },
      select: { id: true, pendingCount: true, submission: { select: { student: { select: { userId: true } } } } },
    });
    const ready = candidates.filter((r) => r.pendingCount === 0);
    if (ready.length) {
      await tx.result.updateMany({
        where: { id: { in: ready.map((r) => r.id) } },
        data: { status: "PUBLISHED", publishedAt: now, publishedById: ctx.userId },
      });
      await notifyUsers(tx, ctx.tenant.id, ready.map((r) => r.submission.student.userId), {
        type: "result.published",
        title: `Your result for ${exam.title} is ready`,
        body: "Open the portal to see your marks and your teacher's feedback.",
        link: `/p/${ctx.tenant.slug}/results/${exam.id}`,
      });
      await writeAudit(tx, {
        tenantId: ctx.tenant.id, actorUserId: ctx.userId, action: "results.published", entityType: "Exam", entityId: exam.id,
        metadata: { count: ready.length },
      });
    }
    return { published: ready.length, pending: candidates.length - ready.length };
  });
}

/** Results of one student (staff view, e.g. on the student page). */
export async function listStudentResults(db: Db, ctx: TenantContext, studentId: string) {
  assertRole(ctx, "OWNER", "TEACHER");
  return db.result.findMany({
    where: { tenantId: ctx.tenant.id, submission: { studentId } },
    orderBy: { submission: { exam: { startsAt: "desc" } } },
    select: {
      obtainedMarks: true, totalMarks: true, percentage: true, passed: true, status: true, pendingCount: true,
      submission: { select: { id: true, exam: { select: { id: true, title: true, startsAt: true } } } },
    },
  });
}

/** Pending-marking summary for the staff dashboard. */
export async function getMarkingQueue(db: Db, ctx: TenantContext, now = new Date()) {
  assertRole(ctx, "OWNER", "TEACHER");
  await finalizeExpiredAttempts(db, ctx.tenant.id, now);
  // Auto-mark any newly finished submissions first, so the counts are accurate.
  const needPrep = await db.exam.findMany({
    where: { tenantId: ctx.tenant.id, submissions: { some: { status: { in: [...FINISHED] }, result: null } } },
    select: { id: true },
    take: 20,
  });
  for (const { id } of needPrep) {
    await db.$transaction(async (tx) => prepareResults(tx, ctx, await findExam(tx, ctx, id)));
  }
  const exams = await db.exam.findMany({
    where: { tenantId: ctx.tenant.id, status: { in: ["PUBLISHED", "CLOSED"] }, submissions: { some: { status: { in: [...FINISHED] } } } },
    select: {
      id: true, title: true, status: true, startsAt: true, endsAt: true,
      submissions: { where: { status: { in: [...FINISHED] } }, select: { result: { select: { status: true, pendingCount: true } } } },
    },
    orderBy: { endsAt: "desc" },
    take: 20,
  });
  return exams
    .map((e) => {
      const unmarkedOrDraft = e.submissions.filter((s) => !s.result || s.result.status === "DRAFT");
      return {
        id: e.id, title: e.title, state: examState(e, now),
        toMark: e.submissions.filter((s) => !s.result || s.result.pendingCount > 0).length,
        unpublished: unmarkedOrDraft.length,
        total: e.submissions.length,
      };
    })
    .filter((e) => e.unpublished > 0);
}

// ───────────── Student result portal ─────────────

async function myStudentId(db: Db, ctx: TenantContext) {
  assertRole(ctx, "STUDENT");
  const me = await db.studentProfile.findFirst({ where: { tenantId: ctx.tenant.id, userId: ctx.userId }, select: { id: true } });
  if (!me) throw notFoundError("Student profile not found");
  return me.id;
}

export async function listMyResults(db: Db, ctx: TenantContext) {
  const studentId = await myStudentId(db, ctx);
  return db.result.findMany({
    where: { tenantId: ctx.tenant.id, status: "PUBLISHED", submission: { studentId, exam: { status: { not: "CANCELLED" } } } },
    orderBy: { publishedAt: "desc" },
    select: {
      obtainedMarks: true, totalMarks: true, percentage: true, passed: true, publishedAt: true, remarks: true, version: true,
      submission: { select: { exam: { select: { id: true, title: true, startsAt: true, passMarks: true, class: { select: { name: true } }, subject: { select: { name: true } } } } } },
    },
  });
}

/** One published result with per-question marks and feedback — never the answer key. */
export async function getMyResult(db: Db, ctx: TenantContext, examId: string) {
  const studentId = await myStudentId(db, ctx);
  const sub = await db.examSubmission.findFirst({
    where: { tenantId: ctx.tenant.id, examId, studentId, result: { status: "PUBLISHED" }, exam: { status: { not: "CANCELLED" } } },
    select: {
      submittedAt: true, status: true,
      result: { select: { obtainedMarks: true, totalMarks: true, percentage: true, passed: true, remarks: true, publishedAt: true, version: true } },
      exam: {
        select: {
          id: true, title: true, startsAt: true, passMarks: true, class: { select: { name: true } },
          questions: {
            orderBy: { position: "asc" },
            select: { id: true, type: true, prompt: true, marks: true, options: { orderBy: { position: "asc" }, select: { id: true, text: true } } },
          },
        },
      },
      answers: { select: { questionId: true, selectedOptionIds: true, textAnswer: true, awardedMarks: true, feedback: true } },
    },
  });
  if (!sub || !sub.result) throw notFoundError("Result not found");
  const byQ = new Map(sub.answers.map((a) => [a.questionId, a]));
  return {
    exam: { id: sub.exam.id, title: sub.exam.title, startsAt: sub.exam.startsAt, passMarks: sub.exam.passMarks, className: sub.exam.class.name },
    submittedAt: sub.submittedAt,
    result: sub.result,
    items: sub.exam.questions.map((q) => {
      const a = byQ.get(q.id);
      return {
        id: q.id, type: q.type, prompt: q.prompt, marks: q.marks, options: q.options,
        selected: a?.selectedOptionIds ?? [], textAnswer: a?.textAnswer ?? null,
        awardedMarks: a?.awardedMarks ?? 0, feedback: a?.feedback ?? null,
      };
    }),
  };
}
