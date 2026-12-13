import { z } from "zod";

export const saveMarksSchema = z.object({
  marks: z
    .array(
      z.object({
        questionId: z.string().min(1).max(64),
        awardedMarks: z.union([z.literal(""), z.null(), z.coerce.number("Enter a number.")]).transform((v) => (v === "" || v === null ? null : v)),
        feedback: z.string().trim().max(2000).optional().transform((v) => (v ? v : null)),
      }),
    )
    .max(300),
  remarks: z.string().trim().max(2000).optional().transform((v) => (v ? v : null)),
});
export type SaveMarksInput = z.input<typeof saveMarksSchema>;
