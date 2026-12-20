"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireTenantRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { formValues, toFormState, type FormState } from "@/lib/forms/action-state";
import { runOrNotFound } from "@/lib/forms/run-action";
import { createClass, dropEnrollment, enrollStudents, setClassStatus, updateClass } from "@/server/services/classes";
import { setClassTeachers } from "@/server/services/teachers";

const classFields = (v: Record<string, string>, fd: FormData) => ({
  name: v.name ?? "",
  academicSession: v.academicSession,
  description: v.description,
  schedule: v.schedule,
  startDate: v.startDate,
  endDate: v.endDate,
  subjectIds: fd.getAll("subjectIds").filter((x): x is string => typeof x === "string"),
});

export async function createClassAction(slug: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  const values = formValues(fd);
  let id: string;
  try {
    id = (await createClass(db, ctx, classFields(values, fd))).id;
  } catch (err) {
    return toFormState(err, values);
  }
  revalidatePath(`/p/${slug}/classes`);
  redirect(`/p/${slug}/classes/${id}?created=1`);
}

export async function updateClassAction(slug: string, classId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  const values = formValues(fd);
  try {
    await updateClass(db, ctx, classId, classFields(values, fd));
  } catch (err) {
    return toFormState(err, values);
  }
  revalidatePath(`/p/${slug}/classes`, "layout");
  redirect(`/p/${slug}/classes/${classId}?saved=1`);
}

export async function setClassStatusAction(slug: string, classId: string, fd: FormData) {
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  const status = z.enum(["ACTIVE", "ARCHIVED"]).parse(fd.get("status"));
  await runOrNotFound(() => setClassStatus(db, ctx, classId, status));
  revalidatePath(`/p/${slug}/classes`, "layout");
}

export async function enrollAction(slug: string, classId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  const ids = fd.getAll("studentIds").filter((x): x is string => typeof x === "string");
  try {
    const n = await enrollStudents(db, ctx, classId, ids);
    revalidatePath(`/p/${slug}/classes/${classId}`);
    return { success: `Enrolled ${n} ${n === 1 ? "student" : "students"}.` };
  } catch (err) {
    return toFormState(err, {});
  }
}

export async function setClassTeachersAction(slug: string, classId: string, fd: FormData) {
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  await runOrNotFound(() => setClassTeachers(db, ctx, classId, fd.getAll("teacherIds").map(String)));
  revalidatePath(`/p/${slug}/classes/${classId}`);
}

export async function dropAction(slug: string, classId: string, studentId: string) {
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  await runOrNotFound(() => dropEnrollment(db, ctx, classId, studentId));
  revalidatePath(`/p/${slug}/classes/${classId}`);
}
