import { describe, expect, it } from "vitest";
import { formatRate, isLowAttendance, summarize } from "@/lib/attendance/rules";
import { addDays, isValidIsoDate, todayIn } from "@/lib/dates";

describe("attendance percentage rules", () => {
  it("counts late as attended and leaves excused out", () => {
    const s = summarize(["PRESENT", "LATE", "ABSENT", "EXCUSED"]);
    expect(s).toMatchObject({ present: 1, late: 1, absent: 1, excused: 1, total: 4, attended: 2, considered: 3 });
    expect(s.rate).toBeCloseTo(2 / 3);
    expect(formatRate(s.rate)).toBe("67%");
  });

  it("has no rate when only excused absences exist", () => {
    expect(summarize(["EXCUSED", "EXCUSED"]).rate).toBeNull();
    expect(formatRate(null)).toBe("—");
  });

  it("flags low attendance only below 75% with at least 3 counted sessions", () => {
    expect(isLowAttendance(summarize(["ABSENT", "ABSENT"]))).toBe(false); // too few sessions
    expect(isLowAttendance(summarize(["PRESENT", "ABSENT", "ABSENT"]))).toBe(true);
    expect(isLowAttendance(summarize(["PRESENT", "PRESENT", "PRESENT", "ABSENT"]))).toBe(false); // exactly 75%
  });
});

describe("tenant-local dates", () => {
  it("uses the tenant time zone for 'today'", () => {
    const instant = new Date("2026-12-13T20:30:00Z"); // 02:30 on the 14th in Dhaka
    expect(todayIn("Asia/Dhaka", instant)).toBe("2026-12-14");
    expect(todayIn("America/New_York", instant)).toBe("2026-12-13");
  });
  it("validates and shifts calendar dates", () => {
    expect(isValidIsoDate("2026-02-29")).toBe(false);
    expect(isValidIsoDate("2028-02-29")).toBe(true);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
});
