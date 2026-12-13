/**
 * Marking rules (ADR 0007). Pure functions shared by the marking service and tests.
 *  - SINGLE_CHOICE / TRUE_FALSE: full marks when the chosen option is the correct one.
 *  - MULTIPLE_CHOICE: all-or-nothing — the selection must equal the key exactly.
 *  - SHORT_ANSWER / LONG_ANSWER: marked by hand; a blank answer scores 0 automatically.
 */
export type MarkableType = "SINGLE_CHOICE" | "MULTIPLE_CHOICE" | "TRUE_FALSE" | "SHORT_ANSWER" | "LONG_ANSWER";

export const isObjective = (t: MarkableType) => t === "SINGLE_CHOICE" || t === "MULTIPLE_CHOICE" || t === "TRUE_FALSE";

/** Marks the system can award without a teacher, or null if a teacher must decide. */
export function autoMark(
  q: { type: MarkableType; marks: number; options: { id: string; isCorrect: boolean }[] },
  answer: { selectedOptionIds: string[]; textAnswer: string | null } | null,
): number | null {
  if (isObjective(q.type)) {
    const chosen = new Set(answer?.selectedOptionIds ?? []);
    if (chosen.size === 0) return 0;
    const correct = q.options.filter((o) => o.isCorrect).map((o) => o.id);
    const exact = correct.length === chosen.size && correct.every((id) => chosen.has(id));
    return exact ? q.marks : 0;
  }
  return answer?.textAnswer?.trim() ? null : 0;
}

export function isValidAward(value: number, max: number) {
  return Number.isFinite(value) && value >= 0 && value <= max && Number.isInteger(Math.round(value * 400) / 100);
}

export interface ResultFigures {
  obtainedMarks: number;
  totalMarks: number;
  percentage: number;
  passed: boolean | null;
  pendingCount: number;
}

export function computeResult(
  awards: (number | null)[], totalMarks: number, passMarks: number | null,
): ResultFigures {
  const obtained = Math.round(awards.reduce<number>((sum, a) => sum + (a ?? 0), 0) * 100) / 100;
  const pendingCount = awards.filter((a) => a === null).length;
  const percentage = totalMarks > 0 ? Math.round((obtained / totalMarks) * 1000) / 10 : 0;
  // Pass/fail is only decided once nothing is waiting for a mark.
  const passed = passMarks == null || pendingCount > 0 ? null : obtained >= passMarks;
  return { obtainedMarks: obtained, totalMarks, percentage, passed, pendingCount };
}

export function formatMarks(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0$/, "");
}
