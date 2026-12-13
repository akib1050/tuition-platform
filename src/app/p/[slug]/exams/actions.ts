"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireTenantRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { formValues, toFormState, type FormState } from "@/lib/forms/action-state";
import { runOrNotFound } from "@/lib/forms/run-action";
import { AppError } from "@/server/errors";
import { queueNotificationEmails } from "@/server/notification-email";
import {
  addQuestion, cancelExam, closeExam, createExam, deleteDraftExam, deleteQuestion, moveQuestion,
  publishExam, unpublishExam, updateExamDetails, updateQuestion,
} from "@/server/services/exams";

const details = (v: Record<string, string>) => ({
  title: v.title ?? "", instructions: v.instructions, classId: v.classId ?? "", subjectId: v.subjectId,
  startsAt: v.startsAt ?? "", endsAt: v.endsAt ?? "", durationMinutes: v.durationMinutes ?? "", passMarks: v.passMarks ?? "",
});

export async function createExamAction(slug: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  const values = formValues(fd);
  let id: string;
  try {
    id = (await createExam(db, ctx, details(values))).id;
  } catch (err) {
    return toFormState(err, values);
  }
  redirect(`/p/${slug}/exams/${id}?created=1`);
}

export async function updateExamAction(slug: string, examId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  const values = formValues(fd);
  try {
    await updateExamDetails(db, ctx, examId, details(values));
  } catch (err) {
    return toFormState(err, values);
  }
  await queueNotificationEmails();
  revalidatePath(`/p/${slug}/exams`, "layout");
  redirect(`/p/${slug}/exams/${examId}?saved=1`);
}

/** Question editor posts its state as JSON (options are a dynamic list). */
function questionPayload(fd: FormData) {
  try {
    return JSON.parse(String(fd.get("payload") ?? "{}"));
  } catch {
    return {};
  }
}

export async function saveQuestionAction(
  slug: string, examId: string, questionId: string | null, _prev: FormState, fd: FormData,
): Promise<FormState> {
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  try {
    const payload = questionPayload(fd);
    if (questionId) await updateQuestion(db, ctx, questionId, payload);
    else await addQuestion(db, ctx, examId, payload);
  } catch (err) {
    return toFormState(err, {});
  }
  revalidatePath(`/p/${slug}/exams/${examId}`);
  return { success: questionId ? "Question saved." : "Question added." };
}

export async function deleteQuestionAction(slug: string, examId: string, questionId: string) {
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  await runOrNotFound(() => deleteQuestion(db, ctx, questionId));
  revalidatePath(`/p/${slug}/exams/${examId}`);
}

export async function moveQuestionAction(slug: string, examId: string, questionId: string, direction: "up" | "down") {
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  await runOrNotFound(() => moveQuestion(db, ctx, questionId, direction));
  revalidatePath(`/p/${slug}/exams/${examId}`);
}

export interface LifecycleState { error?: string; problems?: string[] }

export async function examLifecycleAction(
  slug: string, examId: string, op: "publish" | "unpublish" | "close" | "cancel" | "delete",
): Promise<LifecycleState> {
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  try {
    if (op === "publish") await publishExam(db, ctx, examId);
    else if (op === "unpublish") await unpublishExam(db, ctx, examId);
    else if (op === "close") await closeExam(db, ctx, examId);
    else if (op === "cancel") await cancelExam(db, ctx, examId);
    else await deleteDraftExam(db, ctx, examId);
  } catch (err) {
    if (err instanceof AppError) {
      if (err.code === "NOT_FOUND") return { error: "Exam not found." };
      return { error: err.code === "VALIDATION" ? "This exam isn't ready to publish yet:" : err.message, problems: err.fieldErrors?.publish };
    }
    throw err;
  }
  await queueNotificationEmails();
  revalidatePath(`/p/${slug}/exams`, "layout");
  if (op === "delete") redirect(`/p/${slug}/exams`);
  return {};
}
