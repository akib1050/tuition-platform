import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  getAttendanceOverview, getAttendanceSheet, getClassReport, getMyAttendance, getRecordHistory,
  getStudentAttendance, listSessions, saveAttendance, setSessionCancelled,
} from "@/server/services/attendance";
import { createClass, dropEnrollment, enrollStudents } from "@/server/services/classes";
import { createStudent, setStudentStatus } from "@/server/services/students";
import { acceptInvitation, createStudentInvitation } from "@/server/services/invitations";
import { addDays, todayIn } from "@/lib/dates";
import { makeUserWithEmail, resetDb, testDb } from "../helpers/db";
import { ctxFor, twoPortals } from "../helpers/tenants";

beforeEach(resetDb);
afterAll(() => testDb.$disconnect());

const today = () => todayIn("Asia/Dhaka");

async function setup() {
  const portals = await twoPortals();
  const { a } = portals;
  const klass = await createClass(testDb, a, { name: "HSC Batch A" });
  const s1 = await createStudent(testDb, a, { fullName: "Ayesha", email: "ayesha@example.com" });
  const s2 = await createStudent(testDb, a, { fullName: "Bilal" });
  const s3 = await createStudent(testDb, a, { fullName: "Chandni" });
  await enrollStudents(testDb, a, klass.id, [s1.id, s2.id, s3.id]);
  return { ...portals, klass, s1, s2, s3 };
}

describe("taking attendance", () => {
  it("shows the roster and records a session", async () => {
    const { a, klass, s1, s2, s3 } = await setup();
    const sheet = await getAttendanceSheet(testDb, a, klass.id, today());
    expect(sheet.session).toBeNull();
    expect(sheet.rows.map((r) => r.fullName)).toEqual(["Ayesha", "Bilal", "Chandni"]);

    const res = await saveAttendance(testDb, a, klass.id, {
      date: today(), topic: "Kinematics",
      entries: [
        { studentId: s1.id, status: "PRESENT" },
        { studentId: s2.id, status: "LATE", remark: "Bus delay" },
        { studentId: s3.id, status: "ABSENT" },
      ],
    });
    expect(res).toMatchObject({ created: 3, updated: 0 });
    const after = await getAttendanceSheet(testDb, a, klass.id, today());
    expect(after.session?.topic).toBe("Kinematics");
    expect(after.rows.map((r) => r.status)).toEqual(["PRESENT", "LATE", "ABSENT"]);
    expect(after.lastEdit?.by).toBe("Owner Name");
  });

  it("prevents duplicate sessions and duplicate records (one per student per day)", async () => {
    const { a, klass, s1 } = await setup();
    await saveAttendance(testDb, a, klass.id, { date: today(), entries: [{ studentId: s1.id, status: "PRESENT" }] });
    await saveAttendance(testDb, a, klass.id, { date: today(), entries: [{ studentId: s1.id, status: "PRESENT" }] });
    expect(await testDb.attendanceSession.count()).toBe(1);
    expect(await testDb.attendanceRecord.count()).toBe(1);
    await expect(
      saveAttendance(testDb, a, klass.id, { date: today(), entries: [{ studentId: s1.id, status: "PRESENT" }, { studentId: s1.id, status: "ABSENT" }] }),
    ).rejects.toMatchObject({ code: "VALIDATION" });
  });

  it("keeps an edit history with who changed what", async () => {
    const { a, klass, s1 } = await setup();
    await saveAttendance(testDb, a, klass.id, { date: today(), entries: [{ studentId: s1.id, status: "ABSENT" }] });
    const r = await saveAttendance(testDb, a, klass.id, { date: today(), entries: [{ studentId: s1.id, status: "EXCUSED", remark: "Doctor's note" }] });
    expect(r.updated).toBe(1);
    const sheet = await getAttendanceSheet(testDb, a, klass.id, today());
    const row = sheet.rows.find((x) => x.studentId === s1.id)!;
    expect(row.edits).toBe(1);
    const history = await getRecordHistory(testDb, a, row.recordId!);
    expect(history.map((h) => [h.fromStatus, h.toStatus])).toEqual([[null, "ABSENT"], ["ABSENT", "EXCUSED"]]);
    expect(history[1]).toMatchObject({ toRemark: "Doctor's note", changedBy: "Owner Name" });
    expect(await testDb.auditLog.count({ where: { action: { startsWith: "attendance." } } })).toBe(2);
  });

  it("rejects future dates (in the tenant's time zone)", async () => {
    const { a, klass, s1 } = await setup();
    const tomorrow = addDays(today(), 1);
    await expect(getAttendanceSheet(testDb, a, klass.id, tomorrow)).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(saveAttendance(testDb, a, klass.id, { date: tomorrow, entries: [{ studentId: s1.id, status: "PRESENT" }] })).rejects.toMatchObject({ code: "VALIDATION" });
  });

  it("only accepts students enrolled in the class", async () => {
    const { a, klass } = await setup();
    const outsider = await createStudent(testDb, a, { fullName: "Not Enrolled" });
    await expect(saveAttendance(testDb, a, klass.id, { date: today(), entries: [{ studentId: outsider.id, status: "PRESENT" }] })).rejects.toMatchObject({ code: "VALIDATION" });
  });

  it("keeps existing records editable after a student leaves the class", async () => {
    const { a, klass, s1 } = await setup();
    await saveAttendance(testDb, a, klass.id, { date: today(), entries: [{ studentId: s1.id, status: "ABSENT" }] });
    await dropEnrollment(testDb, a, klass.id, s1.id);
    const sheet = await getAttendanceSheet(testDb, a, klass.id, today());
    expect(sheet.rows.find((r) => r.studentId === s1.id)).toMatchObject({ onRoster: false, status: "ABSENT" });
    await expect(saveAttendance(testDb, a, klass.id, { date: today(), entries: [{ studentId: s1.id, status: "PRESENT" }] })).resolves.toMatchObject({ updated: 1 });
  });

  it("cancelled classes block marking and are excluded from percentages", async () => {
    const { a, klass, s1 } = await setup();
    const d1 = addDays(today(), -1);
    await saveAttendance(testDb, a, klass.id, { date: d1, entries: [{ studentId: s1.id, status: "ABSENT" }] });
    await saveAttendance(testDb, a, klass.id, { date: today(), entries: [{ studentId: s1.id, status: "PRESENT" }] });
    await setSessionCancelled(testDb, a, klass.id, d1, true, "Holiday");
    await expect(saveAttendance(testDb, a, klass.id, { date: d1, entries: [{ studentId: s1.id, status: "PRESENT" }] })).rejects.toMatchObject({ code: "CONFLICT" });

    const report = await getClassReport(testDb, a, klass.id);
    expect(report).toMatchObject({ heldSessions: 1, cancelledSessions: 1 });
    expect(report.students.find((r) => r.studentId === s1.id)?.summary.rate).toBe(1);
  });
});

describe("reports", () => {
  it("computes per-student rates, a daily series and low-attendance flags", async () => {
    const { a, klass, s1, s2, s3 } = await setup();
    const days = [-3, -2, -1, 0].map((d) => addDays(today(), d));
    const plan: Record<string, ("PRESENT" | "ABSENT" | "LATE" | "EXCUSED")[]> = {
      [s1.id]: ["PRESENT", "PRESENT", "PRESENT", "PRESENT"],
      [s2.id]: ["PRESENT", "LATE", "EXCUSED", "ABSENT"],
      [s3.id]: ["ABSENT", "ABSENT", "PRESENT", "ABSENT"],
    };
    for (const [i, date] of days.entries()) {
      await saveAttendance(testDb, a, klass.id, {
        date, entries: Object.entries(plan).map(([studentId, st]) => ({ studentId, status: st[i] })),
      });
    }
    const report = await getClassReport(testDb, a, klass.id);
    const byName = Object.fromEntries(report.students.map((r) => [r.fullName, r]));
    expect(byName.Ayesha.summary.rate).toBe(1);
    expect(byName.Bilal.summary.rate).toBeCloseTo(2 / 3);
    expect(byName.Chandni.summary.rate).toBe(0.25);
    expect(byName.Chandni.low).toBe(true);
    expect(byName.Bilal.low).toBe(true);
    expect(byName.Ayesha.low).toBe(false);
    expect(report.series).toHaveLength(4);
    expect(report.series[0]).toMatchObject({ date: days[0], present: 2, absent: 1 });

    const list = await listSessions(testDb, a, { classId: klass.id });
    expect(list.total).toBe(4);
    expect(list.items[0].date).toBe(days[3]); // newest first

    const overview = await getAttendanceOverview(testDb, a);
    expect(overview.lowStudents.map((s) => s.fullName)).toEqual(["Chandni", "Bilal"]);
    expect(overview.classesToday[0].state).toBe("marked");

    const st = await getStudentAttendance(testDb, a, s3.id);
    expect(st.summary).toMatchObject({ attended: 1, considered: 4 });
    expect(st.records).toHaveLength(4);
  });

  it("honours date ranges", async () => {
    const { a, klass, s1 } = await setup();
    await saveAttendance(testDb, a, klass.id, { date: addDays(today(), -40), entries: [{ studentId: s1.id, status: "ABSENT" }] });
    await saveAttendance(testDb, a, klass.id, { date: today(), entries: [{ studentId: s1.id, status: "PRESENT" }] });
    expect((await getClassReport(testDb, a, klass.id)).heldSessions).toBe(1); // default: last 30 days
    expect((await getClassReport(testDb, a, klass.id, { from: addDays(today(), -60), to: today() })).heldSessions).toBe(2);
    await expect(getClassReport(testDb, a, klass.id, { from: today(), to: addDays(today(), -1) })).rejects.toMatchObject({ code: "VALIDATION" });
  });
});

describe("attendance isolation", () => {
  it("another portal can't read or write my class's attendance", async () => {
    const { a, b, klass, s1 } = await setup();
    await saveAttendance(testDb, a, klass.id, { date: today(), entries: [{ studentId: s1.id, status: "PRESENT" }] });
    const recordId = (await testDb.attendanceRecord.findFirstOrThrow()).id;

    await expect(getAttendanceSheet(testDb, b, klass.id, today())).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(saveAttendance(testDb, b, klass.id, { date: today(), entries: [{ studentId: s1.id, status: "ABSENT" }] })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(setSessionCancelled(testDb, b, klass.id, today(), true)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(getClassReport(testDb, b, klass.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(getStudentAttendance(testDb, b, s1.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(getRecordHistory(testDb, b, recordId)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await listSessions(testDb, b)).total).toBe(0);
    expect((await testDb.attendanceRecord.findFirstOrThrow()).status).toBe("PRESENT");
  });

  it("can't mark another portal's student in my class", async () => {
    const { a, b, klass } = await setup();
    const theirs = await createStudent(testDb, b, { fullName: "Theirs" });
    await expect(saveAttendance(testDb, a, klass.id, { date: today(), entries: [{ studentId: theirs.id, status: "PRESENT" }] })).rejects.toMatchObject({ code: "VALIDATION" });
  });

  it("a student sees only their own attendance and can't use staff functions", async () => {
    const { a, klass, s1, s2 } = await setup();
    await saveAttendance(testDb, a, klass.id, { date: today(), entries: [{ studentId: s1.id, status: "LATE" }, { studentId: s2.id, status: "ABSENT" }] });
    const { token } = await createStudentInvitation(testDb, a, s1.id, {});
    const user = await makeUserWithEmail("ayesha@example.com");
    await acceptInvitation(testDb, { token, userId: user.id, userEmail: user.email });
    const me = await ctxFor(user.id, "tenant-a");

    const mine = await getMyAttendance(testDb, me);
    expect(mine.records).toHaveLength(1);
    expect(mine.records[0]).toMatchObject({ status: "LATE", className: "HSC Batch A" });
    await expect(getAttendanceSheet(testDb, me, klass.id, today())).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(getStudentAttendance(testDb, me, s2.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(saveAttendance(testDb, me, klass.id, { date: today(), entries: [{ studentId: s1.id, status: "PRESENT" }] })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("inactive students drop off the roster", async () => {
    const { a, klass, s2 } = await setup();
    await setStudentStatus(testDb, a, s2.id, "INACTIVE");
    const sheet = await getAttendanceSheet(testDb, a, klass.id, today());
    expect(sheet.rows.map((r) => r.fullName)).toEqual(["Ayesha", "Chandni"]);
  });
});
