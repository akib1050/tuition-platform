"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireTenantRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { appBaseUrl } from "@/lib/app-url";
import { toFormState, type FormState } from "@/lib/forms/action-state";
import { escapeHtml, sendMail } from "@/server/mailer";
import { queueNotificationEmails } from "@/server/notification-email";
import { approveJoinRequest, rejectJoinRequest } from "@/server/services/join-requests";

// A decided request leaves the pending list, so its card unmounts. The outcome is passed
// to the page in the URL instead, and shown there.

export async function approveJoinRequestAction(slug: string, requestId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  const link = String(formData.get("linkStudentId") ?? "");
  let studentId: string;
  try {
    ({ studentId } = await approveJoinRequest(db, ctx, requestId, {
      linkStudentId: link === "new" ? "" : link,
      classIds: formData.getAll("classIds").map(String),
    }));
  } catch (err) {
    return toFormState(err, {});
  }
  await queueNotificationEmails();
  revalidatePath(`/p/${slug}/students`, "layout");
  redirect(`/p/${slug}/students/requests?approved=${encodeURIComponent(studentId)}`);
}

export async function rejectJoinRequestAction(slug: string, requestId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  const values = { reason: String(formData.get("reason") ?? "") };
  let decided: Awaited<ReturnType<typeof rejectJoinRequest>>;
  try {
    decided = await rejectJoinRequest(db, ctx, requestId, values);
  } catch (err) {
    return toFormState(err, values);
  }
  // The student isn't a member, so they can't see an in-app notification: email them directly.
  const { email, fullName, reason } = decided;
  const page = `${await appBaseUrl()}/join/${ctx.tenant.slug}`;
  await sendMail({
    to: email,
    subject: `Your request to join ${ctx.tenant.name}`,
    text: `Hello ${fullName},\n\nYour request to join ${ctx.tenant.name} on TuitionHub was not approved.${reason ? `\nReason: ${reason}` : ""}\n\nYou can see the details or send a new request here: ${page}`,
    html: `<p>Hello ${escapeHtml(fullName)},</p><p>Your request to join <strong>${escapeHtml(ctx.tenant.name)}</strong> on TuitionHub was not approved.</p>${reason ? `<p>Reason: ${escapeHtml(reason)}</p>` : ""}<p><a href="${page}">See the details or send a new request</a>.</p>`,
  });
  revalidatePath(`/p/${slug}/students`, "layout");
  redirect(`/p/${slug}/students/requests?rejected=${encodeURIComponent(requestId)}`);
}
