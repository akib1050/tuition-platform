import { z } from "zod";

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use at most ${max} characters.`)
    .optional()
    .transform((v) => (v ? v : null));

const email = z
  .string()
  .trim()
  .toLowerCase()
  .optional()
  .transform((v) => (v ? v : null))
  .pipe(z.email("Enter a valid email.").nullable());

const isoDate = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? v : null))
  .pipe(
    z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date.")
      .transform((v) => new Date(`${v}T00:00:00.000Z`))
      .refine((d) => !Number.isNaN(d.getTime()), "Use a valid date.")
      .nullable(),
  );

export const STUDENT_CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9-_/]{0,19}$/;

export const studentSchema = z.object({
  fullName: z.string().trim().min(2, "Enter the student's name.").max(100),
  studentCode: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v.toUpperCase() : null))
    .pipe(z.string().regex(STUDENT_CODE_PATTERN, "Use up to 20 letters, numbers, - _ or /.").nullable()),
  email,
  phone: text(30),
  guardianName: text(100),
  guardianPhone: text(30),
  address: text(300),
  dateOfBirth: isoDate,
  joinedOn: isoDate,
  notes: text(1000),
});
export type StudentInput = z.input<typeof studentSchema>;

export const STUDENT_SELF_EDITABLE = ["phone", "guardianName", "guardianPhone", "address"] as const;
export type StudentSelfEditableField = (typeof STUDENT_SELF_EDITABLE)[number];
export const STUDENT_FIELD_LABELS: Record<StudentSelfEditableField, string> = {
  phone: "Phone",
  guardianName: "Guardian name",
  guardianPhone: "Guardian phone",
  address: "Address",
};

export const studentSelfProfileSchema = z.object({
  phone: text(30),
  guardianName: text(100),
  guardianPhone: text(30),
  address: text(300),
});

export const studentEditableFieldsSchema = z.array(z.enum(STUDENT_SELF_EDITABLE)).max(STUDENT_SELF_EDITABLE.length);

export const subjectSchema = z.object({
  name: z.string().trim().min(1, "Enter a subject name.").max(60),
  code: text(20),
});
export type SubjectInput = z.input<typeof subjectSchema>;

export const classSchema = z
  .object({
    name: z.string().trim().min(1, "Enter a class or batch name.").max(80),
    academicSession: z.string().trim().max(30).optional().transform((v) => v ?? ""),
    description: text(500),
    schedule: text(120),
    startDate: isoDate,
    endDate: isoDate,
    subjectIds: z.array(z.string().min(1).max(64)).max(30).default([]),
  })
  .refine((c) => !c.startDate || !c.endDate || c.endDate >= c.startDate, {
    path: ["endDate"],
    message: "End date must be on or after the start date.",
  });
export type ClassInput = z.input<typeof classSchema>;

export const idListSchema = z.array(z.string().min(1).max(64)).min(1, "Select at least one student.").max(200);

export const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Enter the student's email address.")),
});

export const inviteTeacherSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Enter the teacher's email address.")),
});

// ───────────── Student join requests ─────────────

/** What a student types when asking to join a portal. Their email comes from the session, never the form. */
export const joinRequestSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name.").max(100),
  phone: text(30),
  guardianName: text(100),
  guardianPhone: text(30),
  message: text(500),
});
export type JoinRequestInput = z.input<typeof joinRequestSchema>;

const optionalId = z
  .string()
  .trim()
  .max(64)
  .optional()
  .transform((v) => (v ? v : null));

export const approveJoinRequestSchema = z.object({
  // Link the request to this existing (unlinked) student record instead of creating a new one.
  linkStudentId: optionalId,
  classIds: z.array(z.string().min(1).max(64)).max(30).default([]),
});
export type ApproveJoinRequestInput = z.input<typeof approveJoinRequestSchema>;

export const rejectJoinRequestSchema = z.object({
  reason: text(300),
});

export const teacherProfileSchema = z.object({
  displayName: z.string().trim().min(2, "Enter your name.").max(80),
  phone: text(30),
  bio: text(500),
});
