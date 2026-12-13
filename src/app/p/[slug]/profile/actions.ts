"use server";

import { revalidatePath } from "next/cache";
import { requireTenant } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { formValues, toFormState, type FormState } from "@/lib/forms/action-state";
import { updateMyTeacherProfile } from "@/server/services/profiles";
import { updateMyStudentProfile } from "@/server/services/students";
import { redirect } from "next/navigation";
import { signOutEverywhere } from "@/server/services/accounts";

export async function updateMyProfileAction(slug: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireTenant(slug);
  const values = formValues(fd);
  try {
    if (ctx.membership.role === "STUDENT") await updateMyStudentProfile(db, ctx, values);
    else await updateMyTeacherProfile(db, ctx, values);
  } catch (err) {
    return toFormState(err, values);
  }
  revalidatePath(`/p/${slug}`, "layout");
  return { success: "Profile saved.", values };
}

export async function signOutEverywhereAction(slug: string) {
  const ctx = await requireTenant(slug);
  await signOutEverywhere(db, ctx.userId);
  redirect("/signin");
}
