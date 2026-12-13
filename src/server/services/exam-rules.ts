import type { ExamStatus, Prisma } from "@/generated/prisma/client";

/** Network grace after a deadline before a save/submit is refused. */
export const SUBMIT_GRACE_MS = 30_000;

export type ExamState = "draft" | "scheduled" | "open" | "ended" | "cancelled";

export function examState(exam: { status: ExamStatus; startsAt: Date; endsAt: Date }, now = new Date()): ExamState {
  if (exam.status === "DRAFT") return "draft";
  if (exam.status === "CANCELLED") return "cancelled";
  if (exam.status === "CLOSED") return "ended";
  if (now < exam.startsAt) return "scheduled";
  if (now < exam.endsAt) return "open";
  return "ended";
}

/** A student's personal deadline: start + duration, never past the exam window. */
export function attemptDeadline(startedAt: Date, exam: { endsAt: Date; durationMinutes: number }) {
  return new Date(Math.min(startedAt.getTime() + exam.durationMinutes * 60_000, exam.endsAt.getTime()));
}

/**
 * Finalize attempts whose time ran out without a submit: they become AUTO_SUBMITTED with their
 * last autosaved answers, stamped at the deadline. Called lazily on every relevant read/write.
 */
export async function finalizeExpiredAttempts(
  tx: Pick<Prisma.TransactionClient, "$executeRaw">,
  tenantId: string,
  now = new Date(),
  examId?: string,
) {
  const cutoff = new Date(now.getTime() - SUBMIT_GRACE_MS);
  if (examId) {
    await tx.$executeRaw`
      UPDATE "ExamSubmission" SET "status" = 'AUTO_SUBMITTED', "submittedAt" = "deadlineAt", "updatedAt" = ${now}
      WHERE "tenantId" = ${tenantId} AND "examId" = ${examId} AND "status" = 'IN_PROGRESS' AND "deadlineAt" < ${cutoff}`;
  } else {
    await tx.$executeRaw`
      UPDATE "ExamSubmission" SET "status" = 'AUTO_SUBMITTED', "submittedAt" = "deadlineAt", "updatedAt" = ${now}
      WHERE "tenantId" = ${tenantId} AND "status" = 'IN_PROGRESS' AND "deadlineAt" < ${cutoff}`;
  }
}
