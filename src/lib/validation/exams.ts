import { z } from "zod";
import { LOCAL_DATETIME } from "@/lib/dates";

const optionalText = (max: number) =>
  z.string().trim().max(max, `Use at most ${max} characters.`).optional().transform((v) => (v ? v : null));

const marks = z.coerce
  .number("Enter a number.")
  .min(0.25, "Marks must be at least 0.25.")
  .max(1000, "That's too many marks.")
  .refine((n) => Number.isInteger(n * 4), "Use whole, half or quarter marks.");

export const examDetailsSchema = z.object({
  title: z.string().trim().min(3, "Give the exam a title.").max(150),
  instructions: optionalText(5000),
  classId: z.string().min(1, "Choose a class.").max(64),
  subjectId: z.string().max(64).optional().transform((v) => (v ? v : null)),
  startsAt: z.string().regex(LOCAL_DATETIME, "Choose a start date and time."),
  endsAt: z.string().regex(LOCAL_DATETIME, "Choose an end date and time."),
  durationMinutes: z.coerce.number("Enter the duration in minutes.").int("Use whole minutes.").min(1, "At least 1 minute.").max(600, "At most 10 hours."),
  passMarks: z
    .union([z.literal(""), z.coerce.number().min(0, "Can't be negative.")])
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : v)),
});
export type ExamDetailsInput = z.input<typeof examDetailsSchema>;

export const QUESTION_TYPES = ["SINGLE_CHOICE", "MULTIPLE_CHOICE", "TRUE_FALSE", "SHORT_ANSWER", "LONG_ANSWER"] as const;
export type QuestionTypeValue = (typeof QUESTION_TYPES)[number];

export const QUESTION_TYPE_LABEL: Record<QuestionTypeValue, string> = {
  SINGLE_CHOICE: "Multiple choice (one answer)",
  MULTIPLE_CHOICE: "Multiple select (several answers)",
  TRUE_FALSE: "True / false",
  SHORT_ANSWER: "Short answer",
  LONG_ANSWER: "Long answer",
};

export const SHORT_ANSWER_MAX = 500;
export const LONG_ANSWER_MAX = 10_000;

export const questionSchema = z
  .object({
    type: z.enum(QUESTION_TYPES, "Choose a question type."),
    prompt: z.string().trim().min(1, "Write the question.").max(5000),
    marks,
    options: z
      .array(z.object({ text: z.string().trim().max(500), isCorrect: z.boolean() }))
      .max(10, "Use at most 10 options.")
      .default([]),
    trueFalseAnswer: z.enum(["true", "false"]).optional(),
    modelAnswer: optionalText(5000),
  })
  .superRefine((q, ctx) => {
    if (q.type === "SINGLE_CHOICE" || q.type === "MULTIPLE_CHOICE") {
      const filled = q.options.filter((o) => o.text);
      if (filled.length < 2) ctx.addIssue({ code: "custom", path: ["options"], message: "Add at least two options." });
      if (filled.length !== q.options.length) ctx.addIssue({ code: "custom", path: ["options"], message: "Fill in or remove empty options." });
      const correct = q.options.filter((o) => o.isCorrect).length;
      if (q.type === "SINGLE_CHOICE" && correct !== 1) ctx.addIssue({ code: "custom", path: ["options"], message: "Mark exactly one correct option." });
      if (q.type === "MULTIPLE_CHOICE" && correct < 1) ctx.addIssue({ code: "custom", path: ["options"], message: "Mark at least one correct option." });
      if (new Set(filled.map((o) => o.text.toLowerCase())).size !== filled.length)
        ctx.addIssue({ code: "custom", path: ["options"], message: "Options must be different." });
    }
    if (q.type === "TRUE_FALSE" && !q.trueFalseAnswer) {
      ctx.addIssue({ code: "custom", path: ["trueFalseAnswer"], message: "Choose whether the statement is true or false." });
    }
  });
export type QuestionInput = z.input<typeof questionSchema>;

export const answerSchema = z.object({
  questionId: z.string().min(1).max(64),
  selectedOptionIds: z.array(z.string().min(1).max(64)).max(10).default([]),
  textAnswer: z.string().max(LONG_ANSWER_MAX).optional().transform((v) => (v?.trim() ? v : null)),
});
export const answersSchema = z.array(answerSchema).max(300);
export type AnswerInput = z.input<typeof answerSchema>;
