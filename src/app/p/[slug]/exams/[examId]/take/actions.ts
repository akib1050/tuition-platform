"use server";

import { redirect } from "next/navigation";
import { requireTenantRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { AppError } from "@/server/errors";
import { queueNotificationEmails } from "@/server/notification-email";
import { LIMITS, rateLimit, retryMessage } from "@/server/rate-limit";
import type { AnswerInput } from "@/lib/validation/exams";
import { saveAnswers, startAttempt, submitAttempt } from "@/server/services/exam-taking";

export async function startAttemptAction(slug: string, examId: string) {
  const ctx = await requireTenantRole(slug, "STUDENT");
  try {
    await startAttempt(db, ctx, examId);
  } catch (err) {
    if (err instanceof AppError) redirect(`/p/${slug}/exams/${examId}?error=${encodeURIComponent(err.message)}`);
    throw err;
  }
  redirect(`/p/${slug}/exams/${examId}/take`);
}

export type SaveResult = { ok: true; savedAt: string } | { ok: false; error: string; finished?: boolean };

/** Called by the exam runner's autosave. Returns a result instead of throwing so the UI can react. */
export async function autosaveAction(slug: string, examId: string, answers: AnswerInput[]): Promise<SaveResult> {
  const ctx = await requireTenantRole(slug, "STUDENT");
  const limit = await rateLimit(db, `exam-save:user:${ctx.userId}`, LIMITS.examSavePerUser);
  if (!limit.ok) return { ok: false, error: "Saving too often — we'll retry in a moment." };
  try {
    const r = await saveAnswers(db, ctx, examId, answers);
    return { ok: true, savedAt: r.savedAt.toISOString() };
  } catch (err) {
    if (err instanceof AppError) return { ok: false, error: err.message, finished: err.code === "CONFLICT" };
    return { ok: false, error: "Couldn't reach the server. Your answers will be saved when you're back online." };
  }
}

export async function submitExamAction(
  slug: string, examId: string, answers: AnswerInput[], timeUp = false,
): Promise<SaveResult & { late?: boolean }> {
  const ctx = await requireTenantRole(slug, "STUDENT");
  const limit = await rateLimit(db, `exam-submit:user:${ctx.userId}`, LIMITS.examSubmitPerUser);
  if (!limit.ok) return { ok: false, error: retryMessage(limit) };
  try {
    const r = await submitAttempt(db, ctx, examId, answers, new Date(), { timeUp: timeUp === true });
    await queueNotificationEmails();
    return { ok: true, savedAt: r.submittedAt.toISOString(), late: r.late };
  } catch (err) {
    if (err instanceof AppError) return { ok: false, error: err.message, finished: err.code === "CONFLICT" };
    throw err;
  }
}
