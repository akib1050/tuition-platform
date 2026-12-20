"use server";

import { revalidatePath } from "next/cache";
import { requireTenantRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { appBaseUrl } from "@/lib/app-url";
import { formValues, toFormState } from "@/lib/forms/action-state";
import { runOrNotFound } from "@/lib/forms/run-action";
import { escapeHtml, sendMail } from "@/server/mailer";
import { LIMITS, rateLimit, retryMessage } from "@/server/rate-limit";
import { INVITE_TTL_DAYS } from "@/server/services/invitations";
import { createTeacherInvitation, revokeTeacherInvitation, setTeacherActive } from "@/server/services/teachers";
import type { InviteState } from "../students/actions";

export async function inviteTeacherAction(slug: string, _prev: InviteState, formData: FormData): Promise<InviteState> {
  const ctx = await requireTenantRole(slug, "OWNER");
  const values = formValues(formData);
  const limit = await rateLimit(db, `invite:tenant:${ctx.tenant.id}`, LIMITS.inviteCreatePerTenant);
  if (!limit.ok) return { formError: retryMessage(limit), values };
  try {
    const { token, invitation } = await createTeacherInvitation(db, ctx, { email: values.email });
    const link = `${await appBaseUrl()}/invite/${token}`;
    const emailed = await sendMail({
      to: invitation.email,
      subject: `You're invited to teach at ${ctx.tenant.name} on TuitionHub`,
      text: `Hello,\n\n${ctx.tenant.name} has invited you to join their portal as a teacher.\nAccept the invitation (link valid for ${INVITE_TTL_DAYS} days):\n${link}\n\nSign in with Google or an email link using ${invitation.email}.`,
      html: `<p>Hello,</p><p><strong>${escapeHtml(ctx.tenant.name)}</strong> has invited you to join their portal as a teacher.</p><p><a href="${link}">Accept the invitation</a> (valid for ${INVITE_TTL_DAYS} days).</p><p>Sign in with Google or an email link using <strong>${escapeHtml(invitation.email)}</strong>.</p>`,
    });
    revalidatePath(`/p/${slug}/teachers`);
    return { link, emailed, sentTo: invitation.email, values: { email: "" } };
  } catch (err) {
    return toFormState(err, values);
  }
}

export async function revokeTeacherInviteAction(slug: string, invitationId: string) {
  const ctx = await requireTenantRole(slug, "OWNER");
  await runOrNotFound(() => revokeTeacherInvitation(db, ctx, invitationId));
  revalidatePath(`/p/${slug}/teachers`);
}

export async function setTeacherActiveAction(slug: string, userId: string, active: boolean) {
  const ctx = await requireTenantRole(slug, "OWNER");
  await runOrNotFound(() => setTeacherActive(db, ctx, userId, active));
  revalidatePath(`/p/${slug}/teachers`);
}
