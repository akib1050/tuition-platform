"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { createTenantWithOwner } from "@/server/services/tenants";
import { formValues, toFormState, type FormState } from "@/lib/forms/action-state";
import { LIMITS, rateLimit, retryMessage } from "@/server/rate-limit";

export async function createPortalAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser("/onboarding");
  const values = formValues(formData);
  const limit = await rateLimit(db, `tenant-create:user:${user.id}`, LIMITS.tenantCreatePerUser);
  if (!limit.ok) return { formError: retryMessage(limit), values };
  let slug: string;
  try {
    const tenant = await createTenantWithOwner(db, user.id, {
      name: values.name ?? "",
      slug: values.slug ?? "",
      ownerDisplayName: values.ownerDisplayName ?? "",
      contactEmail: values.contactEmail,
      contactPhone: values.contactPhone,
      country: values.country ?? "",
      timeZone: values.timeZone ?? "",
      language: (values.language ?? "en") as "en" | "bn",
      description: values.description,
      address: values.address,
      acceptTerms: (values.acceptTerms === "on") as true,
    });
    slug = tenant.slug;
  } catch (err) {
    return toFormState(err, values);
  }
  redirect(`/p/${slug}?welcome=1`);
}
