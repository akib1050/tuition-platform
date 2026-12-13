import { z } from "zod";
import { ATTENDANCE_STATUSES } from "@/lib/attendance/rules";
import { isValidIsoDate } from "@/lib/dates";

export const isoDateSchema = z.string().refine(isValidIsoDate, "Use a valid date.");

export const attendanceEntrySchema = z.object({
  studentId: z.string().min(1).max(64),
  status: z.enum(ATTENDANCE_STATUSES, "Choose a status."),
  remark: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((v) => (v ? v : null)),
});

export const saveAttendanceSchema = z.object({
  date: isoDateSchema,
  topic: z.string().trim().max(200).optional().transform((v) => (v ? v : null)),
  note: z.string().trim().max(1000).optional().transform((v) => (v ? v : null)),
  entries: z.array(attendanceEntrySchema).max(500),
});
export type SaveAttendanceInput = z.input<typeof saveAttendanceSchema>;

export const dateRangeSchema = z
  .object({ from: isoDateSchema, to: isoDateSchema })
  .refine((r) => r.from <= r.to, { path: ["to"], message: "End date must be on or after the start date." });
