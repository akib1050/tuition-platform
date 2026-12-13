import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { addQuestion, cancelExam, createExam, publishExam, updateExamDetails } from "@/server/services/exams";
import { startAttempt, submitAttempt } from "@/server/services/exam-taking";
import {
  getMarkingOverview, getMarkingSheet, getMarkingQueue, getMyResult, listMyResults, listStudentResults, publishResults, saveMarks,
} from "@/server/services/results";
import {
  listMyNotifications, markAllNotificationsRead, markNotificationRead, openNotification, unreadCount,
} from "@/server/services/notifications";
import { createClass, enrollStudents } from "@/server/services/classes";
import { createStudent } from "@/server/services/students";
import { acceptInvitation, createStudentInvitation } from "@/server/services/invitations";
import { utcToZonedLocal } from "@/lib/dates";
import type { TenantContext } from "@/server/services/tenant-access";
import { makeUserWithEmail, resetDb, testDb } from "../helpers/db";
import { ctxFor, twoPortals } from "../helpers/tenants";

beforeEach(resetDb);
afterAll(() => testDb.$disconnect());

const MIN = 60_000;
const T0 = new Date("2030-03-10T04:00:00Z");
const at = (m: number) => new Date(T0.getTime() + m * MIN);
const local = (d: Date) => utcToZonedLocal(d, "Asia/Dhaka");

async function join(a: TenantContext, studentId: string, email: string) {
  const { token } = await createStudentInvitation(testDb, a, studentId, { email });
  const user = await makeUserWithEmail(email);
  await acceptInvitation(testDb, { token, userId: user.id, userEmail: email });
  return ctxFor(user.id, "tenant-a");
}

const opt = async (questionId: string, text: string) => (await testDb.questionOption.findFirstOrThrow({ where: { questionId, text } })).id;

/** Exam 10:00–11:00, 4 questions (2 + 2 + 1 + 5 = 10 marks), pass 5. Ayesha & Bilal submit; Chandni is absent. */
async function setup() {
  const portals = await twoPortals();
  const { a } = portals;
  const klass = await createClass(testDb, a, { name: "HSC A" });
  const [s1, s2, s3] = await Promise.all(["Ayesha", "Bilal", "Chandni"].map((n) => createStudent(testDb, a, { fullName: n })));
  await enrollStudents(testDb, a, klass.id, [s1.id, s2.id, s3.id]);
  const exam = await createExam(testDb, a, { title: "Physics 1", classId: klass.id, startsAt: local(at(0)), endsAt: local(at(60)), durationMinutes: 30, passMarks: "5" });
  const mcq = await addQuestion(testDb, a, exam.id, { type: "SINGLE_CHOICE", prompt: "Unit of force?", marks: 2, options: [{ text: "Newton", isCorrect: true }, { text: "Joule", isCorrect: false }] });
  const multi = await addQuestion(testDb, a, exam.id, { type: "MULTIPLE_CHOICE", prompt: "Vectors?", marks: 2, options: [{ text: "Velocity", isCorrect: true }, { text: "Mass", isCorrect: false }, { text: "Force", isCorrect: true }] });
  const tf = await addQuestion(testDb, a, exam.id, { type: "TRUE_FALSE", prompt: "Light is fast.", marks: 1, trueFalseAnswer: "true" });
  const long = await addQuestion(testDb, a, exam.id, { type: "LONG_ANSWER", prompt: "Explain inertia.", marks: 5 });
  const me1 = await join(a, s1.id, "ayesha@example.com");
  const me2 = await join(a, s2.id, "bilal@example.com");
  const me3 = await join(a, s3.id, "chandni@example.com");
  await publishExam(testDb, a, exam.id, at(-60));

  await startAttempt(testDb, me1, exam.id, at(1));
  await submitAttempt(testDb, me1, exam.id, [
    { questionId: mcq.id, selectedOptionIds: [await opt(mcq.id, "Newton")] },
    { questionId: multi.id, selectedOptionIds: [await opt(multi.id, "Velocity"), await opt(multi.id, "Force")] },
    { questionId: tf.id, selectedOptionIds: [await opt(tf.id, "False")] },
    { questionId: long.id, textAnswer: "An object resists changes to its motion." },
  ], at(20));
  await startAttempt(testDb, me2, exam.id, at(2));
  await submitAttempt(testDb, me2, exam.id, [{ questionId: mcq.id, selectedOptionIds: [await opt(mcq.id, "Joule")] }], at(10)); // long left blank
  const subs = await testDb.examSubmission.findMany({ include: { student: true } });
  const sub1 = subs.find((s) => s.student.fullName === "Ayesha")!;
  const sub2 = subs.find((s) => s.student.fullName === "Bilal")!;
  return { ...portals, klass, exam, mcq, multi, tf, long, me1, me2, me3, sub1, sub2, s1 };
}

describe("marking", () => {
  it("auto-marks objective questions and leaves written ones pending", async () => {
    const { a, exam, sub1, sub2 } = await setup();
    const o = await getMarkingOverview(testDb, a, exam.id, at(70));
    expect(o.counts).toMatchObject({ toMark: 1, ready: 1, published: 0, absent: 1 });
    const ay = o.rows.find((r) => r.student.fullName === "Ayesha")!;
    expect(ay.result).toMatchObject({ obtainedMarks: 4, pendingCount: 1 }); // 2 + 2 + 0 (TF wrong), long pending
    const bi = o.rows.find((r) => r.student.fullName === "Bilal")!;
    expect(bi.result).toMatchObject({ obtainedMarks: 0, pendingCount: 0, passed: false }); // blank long = 0

    const sheet = await getMarkingSheet(testDb, a, sub1.id, at(70));
    expect(sheet.items.map((i) => i.autoMarks)).toEqual([2, 2, 0, null]);
    expect(sheet.nextUnmarked).toBeNull(); // Ayesha is the only one to mark
    expect((await getMarkingSheet(testDb, a, sub2.id, at(70))).nextUnmarked).toBe(sub1.id);
  });

  it("saves hand marks and feedback, allows overriding auto marks, validates ranges", async () => {
    const { a, sub1, tf, long } = await setup();
    await expect(saveMarks(testDb, a, sub1.id, { marks: [{ questionId: long.id, awardedMarks: 6 }] }, at(70))).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(saveMarks(testDb, a, sub1.id, { marks: [{ questionId: long.id, awardedMarks: 2.3 }] }, at(70))).rejects.toMatchObject({ code: "VALIDATION" });
    const r = await saveMarks(testDb, a, sub1.id, {
      marks: [{ questionId: long.id, awardedMarks: 4.5, feedback: "Good, add an example." }, { questionId: tf.id, awardedMarks: 0.5 }],
      remarks: "Solid work.",
    }, at(70));
    expect(r).toMatchObject({ obtainedMarks: 9, percentage: 90, passed: true, pendingCount: 0, remarks: "Solid work." });
  });

  it("only publishes after the exam ends, and only fully-marked results", async () => {
    const { a, exam } = await setup();
    await expect(publishResults(testDb, a, exam.id, {}, at(30))).rejects.toMatchObject({ code: "CONFLICT" });
    const r = await publishResults(testDb, a, exam.id, {}, at(70));
    expect(r).toEqual({ published: 1, pending: 1 }); // Bilal ready; Ayesha's long answer unmarked
  });

  it("publishing notifies only those students; nobody sees unpublished results", async () => {
    const { a, exam, me1, me2, me3, sub1, long } = await setup();
    await publishResults(testDb, a, exam.id, {}, at(70));
    expect((await listMyResults(testDb, me2)).map((r) => r.submission.exam.title)).toEqual(["Physics 1"]);
    expect(await listMyResults(testDb, me1)).toHaveLength(0);
    await expect(getMyResult(testDb, me1, exam.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await listMyResults(testDb, me3)).toHaveLength(0);

    const n2 = await listMyNotifications(testDb, me2);
    expect(n2.items.map((n) => n.type)).toContain("result.published");
    expect(n2.items.find((n) => n.type === "result.published")?.title).not.toMatch(/\d+\s*(marks|%)/); // no marks in previews

    await saveMarks(testDb, a, sub1.id, { marks: [{ questionId: long.id, awardedMarks: 3 }] }, at(71));
    await publishResults(testDb, a, exam.id, {}, at(72));
    const mine = await getMyResult(testDb, me1, exam.id);
    expect(mine.result).toMatchObject({ obtainedMarks: 7, passed: true });
    expect(JSON.stringify(mine)).not.toContain("isCorrect");
    expect(mine.items.map((i) => i.awardedMarks)).toEqual([2, 2, 0, 3]);
  });

  it("correcting a published result bumps the version, audits and notifies", async () => {
    const { a, exam, me2, sub2, long } = await setup();
    await publishResults(testDb, a, exam.id, {}, at(70));
    const before = await unreadCount(testDb, me2);
    const r = await saveMarks(testDb, a, sub2.id, { marks: [{ questionId: long.id, awardedMarks: 1 }] }, at(80));
    expect(r).toMatchObject({ version: 2, obtainedMarks: 1, status: "PUBLISHED" });
    expect(await unreadCount(testDb, me2)).toBe(before + 1);
    const log = await testDb.auditLog.findFirstOrThrow({ where: { action: "result.corrected" } });
    expect(log.metadata).toMatchObject({ from: 0, to: 1, version: 2 });
    await expect(saveMarks(testDb, a, sub2.id, { marks: [{ questionId: long.id, awardedMarks: null }] }, at(81))).rejects.toMatchObject({ code: "VALIDATION" });
  });

  it("lists pending marking for the dashboard and results per student", async () => {
    const { a, exam, s1 } = await setup();
    const q = await getMarkingQueue(testDb, a, at(70));
    expect(q).toEqual([expect.objectContaining({ id: exam.id, toMark: 1, unpublished: 2, total: 2 })]);
    await getMarkingOverview(testDb, a, exam.id, at(70));
    expect((await listStudentResults(testDb, a, s1.id))[0]).toMatchObject({ status: "DRAFT", pendingCount: 1 });
  });
});

describe("notifications", () => {
  it("are created for exam published, rescheduled, submitted and cancelled", async () => {
    const { a, klass, me1, me3 } = await setup();
    const types = (await listMyNotifications(testDb, me1)).items.map((n) => n.type);
    expect(types).toEqual(expect.arrayContaining(["exam.published", "exam.submitted"]));
    expect((await listMyNotifications(testDb, me3)).items.map((n) => n.type)).not.toContain("exam.submitted");

    const e2 = await createExam(testDb, a, { title: "Physics 2", classId: klass.id, startsAt: local(at(200)), endsAt: local(at(260)), durationMinutes: 30 });
    await addQuestion(testDb, a, e2.id, { type: "SHORT_ANSWER", prompt: "Q", marks: 1 });
    await publishExam(testDb, a, e2.id, at(100));
    await updateExamDetails(testDb, a, e2.id, { title: "Physics 2", classId: klass.id, startsAt: local(at(300)), endsAt: local(at(360)), durationMinutes: 30 }, at(101));
    await cancelExam(testDb, a, e2.id);
    const t3 = (await listMyNotifications(testDb, me3)).items.map((n) => n.type);
    expect(t3).toEqual(expect.arrayContaining(["exam.published", "exam.rescheduled", "exam.cancelled"]));
  });

  it("are private to each user and portal; read state works", async () => {
    const { b, me1, me2 } = await setup();
    const mine = await listMyNotifications(testDb, me1);
    const id = mine.items[0].id;
    await expect(markNotificationRead(testDb, me2, id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(openNotification(testDb, b, id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await listMyNotifications(testDb, b)).total).toBe(0);
    const link = await openNotification(testDb, me1, id);
    expect(link).toMatch(/^\/p\/tenant-a\//);
    expect(await unreadCount(testDb, me1)).toBe(mine.unread - 1);
    await markAllNotificationsRead(testDb, me1);
    expect(await unreadCount(testDb, me1)).toBe(0);
  });
});

describe("results isolation", () => {
  it("another portal or a student can't mark, publish or read results", async () => {
    const { b, exam, sub1, sub2, long, me1 } = await setup();
    await expect(getMarkingOverview(testDb, b, exam.id, at(70))).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(getMarkingSheet(testDb, b, sub1.id, at(70))).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(saveMarks(testDb, b, sub1.id, { marks: [{ questionId: long.id, awardedMarks: 5 }] }, at(70))).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(publishResults(testDb, b, exam.id, {}, at(70))).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(getMarkingOverview(testDb, me1, exam.id, at(70))).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(saveMarks(testDb, me1, sub2.id, { marks: [] }, at(70))).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("a student can never read another student's result", async () => {
    const { a, exam, me1, sub1, long } = await setup();
    await saveMarks(testDb, a, sub1.id, { marks: [{ questionId: long.id, awardedMarks: 5 }] }, at(70));
    await publishResults(testDb, a, exam.id, {}, at(70));
    const mine = await getMyResult(testDb, me1, exam.id);
    expect(mine.result.obtainedMarks).toBe(9); // Ayesha's own, never Bilal's
    expect(JSON.stringify(await listMyResults(testDb, me1))).not.toContain("Bilal");
  });
});
