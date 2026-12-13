"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireTenantRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { formValues, toFormState, type FormState } from "@/lib/forms/action-state";
import { runOrNotFound } from "@/lib/forms/run-action";
import { createSubject, setSubjectStatus, updateSubject } from "@/server/services/subjects";

export async function createSubjectAction(slug: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  const values = formValues(fd);
  try {
    const s = await createSubject(db, ctx, { name: values.name ?? "", code: values.code });
    revalidatePath(`/p/${slug}/subjects`);
    return { success: `Added ${s.name}.` };
  } catch (err) {
    return toFormState(err, values);
  }
}

export async function renameSubjectAction(slug: string, subjectId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  const values = formValues(fd);
  try {
    await updateSubject(db, ctx, subjectId, { name: values.name ?? "", code: values.code });
    revalidatePath(`/p/${slug}/subjects`);
    return { success: "Saved." };
  } catch (err) {
    return toFormState(err, values);
  }
}

export async function setSubjectStatusAction(slug: string, subjectId: string, fd: FormData) {
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  const status = z.enum(["ACTIVE", "ARCHIVED"]).parse(fd.get("status"));
  await runOrNotFound(() => setSubjectStatus(db, ctx, subjectId, status));
  revalidatePath(`/p/${slug}/subjects`);
}
