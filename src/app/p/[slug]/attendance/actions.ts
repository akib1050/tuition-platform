"use server";

import { revalidatePath } from "next/cache";
import { requireTenantRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { toFormState, type FormState } from "@/lib/forms/action-state";
import { runOrNotFound } from "@/lib/forms/run-action";
import { ATTENDANCE_STATUSES, type AttendanceStatusValue } from "@/lib/attendance/rules";
import { saveAttendance, setSessionCancelled } from "@/server/services/attendance";

export interface SaveState extends FormState {
  savedAt?: number;
}

export async function saveAttendanceAction(
  slug: string, classId: string, date: string, _prev: SaveState, fd: FormData,
): Promise<SaveState> {
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  const entries = fd
    .getAll("studentId")
    .filter((x): x is string => typeof x === "string")
    .flatMap((studentId) => {
      const status = fd.get(`status:${studentId}`);
      if (typeof status !== "string" || !ATTENDANCE_STATUSES.includes(status as AttendanceStatusValue)) return [];
      const remark = fd.get(`remark:${studentId}`);
      return [{ studentId, status: status as AttendanceStatusValue, remark: typeof remark === "string" ? remark : undefined }];
    });
  try {
    const res = await saveAttendance(db, ctx, classId, {
      date,
      topic: String(fd.get("topic") ?? ""),
      note: String(fd.get("note") ?? ""),
      entries,
    });
    revalidatePath(`/p/${slug}/attendance`, "layout");
    const changed = res.created + res.updated;
    return {
      success: changed === 0 ? "No changes to save." : `Saved — ${res.created} marked${res.updated ? `, ${res.updated} changed` : ""}.`,
      savedAt: Date.now(),
    };
  } catch (err) {
    return toFormState(err, {});
  }
}

export async function setCancelledAction(slug: string, classId: string, date: string, fd: FormData) {
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  const cancelled = fd.get("cancelled") === "true";
  const note = fd.get("note");
  await runOrNotFound(() => setSessionCancelled(db, ctx, classId, date, cancelled, typeof note === "string" ? note.slice(0, 1000) : undefined));
  revalidatePath(`/p/${slug}/attendance`, "layout");
}
