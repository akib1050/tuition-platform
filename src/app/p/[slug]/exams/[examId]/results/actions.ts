"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireTenantRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { toFormState, type FormState } from "@/lib/forms/action-state";
import { AppError } from "@/server/errors";
import { queueNotificationEmails } from "@/server/notification-email";
import { publishResults, saveMarks } from "@/server/services/results";

export async function saveMarksAction(
  slug: string, examId: string, submissionId: string, nextUnmarked: string | null, _prev: FormState, fd: FormData,
): Promise<FormState> {
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  const marks = fd.getAll("questionId").filter((x): x is string => typeof x === "string").map((questionId) => ({
    questionId,
    awardedMarks: String(fd.get(`marks:${questionId}`) ?? ""),
    feedback: String(fd.get(`feedback:${questionId}`) ?? ""),
  }));
  try {
    await saveMarks(db, ctx, submissionId, { marks, remarks: String(fd.get("remarks") ?? "") });
  } catch (err) {
    return toFormState(err, {});
  }
  await queueNotificationEmails();
  revalidatePath(`/p/${slug}/exams/${examId}`, "layout");
  if (fd.get("intent") === "next" && nextUnmarked) redirect(`/p/${slug}/exams/${examId}/results/${nextUnmarked}?saved=1`);
  if (fd.get("intent") === "next") redirect(`/p/${slug}/exams/${examId}/results?saved=1`);
  return { success: "Marks saved." };
}

export interface PublishState { message?: string; error?: string }

export async function publishResultsAction(slug: string, examId: string, submissionIds: string[] | null): Promise<PublishState> {
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  try {
    const r = await publishResults(db, ctx, examId, submissionIds ? { submissionIds } : {});
    await queueNotificationEmails();
    revalidatePath(`/p/${slug}/exams/${examId}`, "layout");
    if (r.published === 0) return { error: r.pending ? "Nothing to publish yet: finish marking first." : "Nothing new to publish." };
    return { message: `Published ${r.published} result${r.published === 1 ? "" : "s"}. Students have been notified.${r.pending ? ` ${r.pending} still need marking.` : ""}` };
  } catch (err) {
    if (err instanceof AppError) return { error: err.message };
    throw err;
  }
}
