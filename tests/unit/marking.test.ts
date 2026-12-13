import { describe, expect, it } from "vitest";
import { autoMark, computeResult, isValidAward } from "@/lib/exams/marking";

const opts = (correct: string[]) => ["a", "b", "c", "d"].map((id) => ({ id, isCorrect: correct.includes(id) }));

describe("automatic marking", () => {
  it("single choice / true-false: right option = full marks", () => {
    const q = { type: "SINGLE_CHOICE" as const, marks: 2, options: opts(["b"]) };
    expect(autoMark(q, { selectedOptionIds: ["b"], textAnswer: null })).toBe(2);
    expect(autoMark(q, { selectedOptionIds: ["a"], textAnswer: null })).toBe(0);
    expect(autoMark(q, null)).toBe(0);
  });
  it("multiple select is all-or-nothing", () => {
    const q = { type: "MULTIPLE_CHOICE" as const, marks: 3, options: opts(["a", "c"]) };
    expect(autoMark(q, { selectedOptionIds: ["c", "a"], textAnswer: null })).toBe(3);
    expect(autoMark(q, { selectedOptionIds: ["a"], textAnswer: null })).toBe(0);
    expect(autoMark(q, { selectedOptionIds: ["a", "b", "c"], textAnswer: null })).toBe(0);
  });
  it("written answers need a teacher unless blank", () => {
    const q = { type: "LONG_ANSWER" as const, marks: 5, options: [] };
    expect(autoMark(q, { selectedOptionIds: [], textAnswer: "Something" })).toBeNull();
    expect(autoMark(q, { selectedOptionIds: [], textAnswer: "   " })).toBe(0);
    expect(autoMark(q, null)).toBe(0);
  });
});

describe("result figures", () => {
  it("adds up, rounds, flags pass/fail and pending marks", () => {
    expect(computeResult([2, 1.5, null], 10, 4)).toEqual({ obtainedMarks: 3.5, totalMarks: 10, percentage: 35, passed: null, pendingCount: 1 });
    expect(computeResult([2, 1.5, 0], 10, 4)).toMatchObject({ passed: false, pendingCount: 0 });
    expect(computeResult([2, 3], 8, null)).toMatchObject({ percentage: 62.5, passed: null, pendingCount: 0 });
    expect(computeResult([], 0, null).percentage).toBe(0);
  });
  it("accepts awards in quarter steps within range", () => {
    expect(isValidAward(2.75, 3)).toBe(true);
    expect(isValidAward(0, 3)).toBe(true);
    expect(isValidAward(3.25, 3)).toBe(false);
    expect(isValidAward(-1, 3)).toBe(false);
    expect(isValidAward(1.3, 3)).toBe(false);
  });
});
