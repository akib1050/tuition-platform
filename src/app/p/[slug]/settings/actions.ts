"use server";

import { revalidatePath } from "next/cache";
import { requireTenantRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { updateStudentEditableFields, updateTenantSettings } from "@/server/services/tenants";
import { setAllowJoinRequests } from "@/server/services/join-requests";
import { formValues, toFormState, type FormState } from "@/lib/forms/action-state";

// The slug comes from the bound route param, but authority comes from the session:
// requireTenantRole re-checks the caller's OWNER membership on every call.
export async function updateSettingsAction(slug: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireTenantRole(slug, "OWNER");
  const values = formValues(formData);
  try {
    await updateTenantSettings(db, ctx, {
      name: values.name ?? "",
      contactEmail: values.contactEmail,
      contactPhone: values.contactPhone,
      country: values.country ?? "",
      timeZone: values.timeZone ?? "",
      language: (values.language ?? "en") as "en" | "bn",
      description: values.description,
      address: values.address,
      brandColor: values.brandColor,
      logoUrl: values.logoUrl,
    });
  } catch (err) {
    return toFormState(err, values);
  }
  revalidatePath(`/p/${slug}`, "layout");
  return { success: "Settings saved.", values };
}

export async function updateJoinSettingsAction(slug: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireTenantRole(slug, "OWNER");
  const allow = formData.get("allow") === "on";
  try {
    await setAllowJoinRequests(db, ctx, allow);
  } catch (err) {
    return toFormState(err, {});
  }
  revalidatePath(`/p/${slug}`, "layout");
  return {
    success: allow ? "Students can now request to join." : "Join requests are turned off.",
    values: { allow: allow ? "on" : "" },
  };
}

export async function updateStudentFieldsAction(slug: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireTenantRole(slug, "OWNER");
  try {
    await updateStudentEditableFields(db, ctx, formData.getAll("fields"));
  } catch (err) {
    return toFormState(err, {});
  }
  return { success: "Student permissions saved." };
}
