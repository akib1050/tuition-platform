"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireTenantRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { appBaseUrl } from "@/lib/app-url";
import { formValues, toFormState, type FormState } from "@/lib/forms/action-state";
import { runOrNotFound } from "@/lib/forms/run-action";
import { escapeHtml, sendMail } from "@/server/mailer";
import { LIMITS, rateLimit, retryMessage } from "@/server/rate-limit";
import { createStudent, setStudentStatus, updateStudent } from "@/server/services/students";
import { createStudentInvitation, revokeInvitation, INVITE_TTL_DAYS } from "@/server/services/invitations";

const studentFields = (v: Record<string, string>) => ({
  fullName: v.fullName ?? "",
  studentCode: v.studentCode,
  email: v.email,
  phone: v.phone,
  guardianName: v.guardianName,
  guardianPhone: v.guardianPhone,
  address: v.address,
  dateOfBirth: v.dateOfBirth,
  joinedOn: v.joinedOn,
  notes: v.notes,
});

export async function createStudentAction(slug: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  const values = formValues(formData);
  let id: string;
  try {
    id = (await createStudent(db, ctx, studentFields(values))).id;
  } catch (err) {
    return toFormState(err, values);
  }
  revalidatePath(`/p/${slug}/students`);
  redirect(`/p/${slug}/students/${id}?created=1`);
}

export async function updateStudentAction(slug: string, studentId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  const values = formValues(formData);
  try {
    await updateStudent(db, ctx, studentId, studentFields(values));
  } catch (err) {
    return toFormState(err, values);
  }
  revalidatePath(`/p/${slug}/students`);
  redirect(`/p/${slug}/students/${studentId}?saved=1`);
}

const statusSchema = z.enum(["ACTIVE", "INACTIVE", "ARCHIVED"]);

export async function setStudentStatusAction(slug: string, studentId: string, formData: FormData) {
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  const status = statusSchema.parse(formData.get("status"));
  await runOrNotFound(() => setStudentStatus(db, ctx, studentId, status));
  revalidatePath(`/p/${slug}/students`, "layout");
}

export interface InviteState extends FormState {
  link?: string;
  emailed?: boolean;
  sentTo?: string;
}

export async function inviteStudentAction(slug: string, studentId: string, _prev: InviteState, formData: FormData): Promise<InviteState> {
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  const values = formValues(formData);
  const limit = await rateLimit(db, `invite:tenant:${ctx.tenant.id}`, LIMITS.inviteCreatePerTenant);
  if (!limit.ok) return { formError: retryMessage(limit), values };
  try {
    const { token, invitation, studentName } = await createStudentInvitation(db, ctx, studentId, { email: values.email });
    const link = `${await appBaseUrl()}/invite/${token}`;
    const emailed = await sendMail({
      to: invitation.email,
      subject: `You're invited to ${ctx.tenant.name} on TuitionHub`,
      text: `Hello ${studentName},\n\n${ctx.tenant.name} has invited you to your student portal.\nActivate your account (link valid for ${INVITE_TTL_DAYS} days):\n${link}\n\nSign in with Google or an email link using ${invitation.email}.`,
      html: `<p>Hello ${escapeHtml(studentName)},</p><p><strong>${escapeHtml(ctx.tenant.name)}</strong> has invited you to your student portal.</p><p><a href="${link}">Activate your account</a> (valid for ${INVITE_TTL_DAYS} days).</p><p>Sign in with Google or an email link using <strong>${escapeHtml(invitation.email)}</strong>.</p>`,
    });
    revalidatePath(`/p/${slug}/students/${studentId}`);
    return { link, emailed, sentTo: invitation.email, values: { email: invitation.email } };
  } catch (err) {
    return toFormState(err, values);
  }
}

export async function revokeInviteAction(slug: string, studentId: string, invitationId: string) {
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  await runOrNotFound(() => revokeInvitation(db, ctx, invitationId));
  revalidatePath(`/p/${slug}/students/${studentId}`);
}
