"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { signOut } from "@/lib/auth";
import { getCurrentUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { formValues, toFormState, type FormState } from "@/lib/forms/action-state";
import { AppError } from "@/server/errors";
import { queueNotificationEmails } from "@/server/notification-email";
import { LIMITS, rateLimit, retryMessage } from "@/server/rate-limit";
import { cancelMyJoinRequest, submitJoinRequest } from "@/server/services/join-requests";

// The slug is bound from the route. Who is asking comes only from the session.

export async function submitJoinRequestAction(slug: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const here = `/join/${slug}`;
  const user = await getCurrentUser();
  if (!user) redirect(`/signin?callbackUrl=${encodeURIComponent(here)}`);
  const values = formValues(formData);

  const byUser = await rateLimit(db, `join-request:user:${user.id}`, LIMITS.joinRequestPerUser);
  if (!byUser.ok) return { formError: retryMessage(byUser), values };
  const byPortal = await rateLimit(db, `join-request:portal:${slug}`, LIMITS.joinRequestPerTenant);
  if (!byPortal.ok) return { formError: retryMessage(byPortal), values };

  try {
    await submitJoinRequest(db, slug, { userId: user.id, email: user.email }, {
      fullName: values.fullName ?? "",
      phone: values.phone,
      guardianName: values.guardianName,
      guardianPhone: values.guardianPhone,
      message: values.message,
    });
  } catch (err) {
    return toFormState(err, values);
  }
  await queueNotificationEmails();
  revalidatePath(here);
  redirect(`${here}?sent=1`);
}

export async function cancelJoinRequestAction(slug: string) {
  const here = `/join/${slug}`;
  const user = await getCurrentUser();
  if (!user) redirect(`/signin?callbackUrl=${encodeURIComponent(here)}`);
  try {
    await cancelMyJoinRequest(db, slug, user.id);
  } catch (err) {
    if (!(err instanceof AppError)) throw err;
  }
  revalidatePath(here);
  redirect(here);
}

export async function switchAccountAction(slug: string) {
  await signOut({ redirectTo: `/signin?callbackUrl=${encodeURIComponent(`/join/${slug}`)}` });
}
