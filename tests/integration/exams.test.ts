import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  addQuestion, cancelExam, closeExam, createExam, deleteDraftExam, deleteQuestion, getExam, getSubmissionReview,
  listExams, listSubmissions, moveQuestion, publishExam, unpublishExam, updateExamDetails, updateQuestion,
} from "@/server/services/exams";
import { getAttempt, getMyExam, listMyExams, saveAnswers, startAttempt, submitAttempt } from "@/server/services/exam-taking";
import { createClass, enrollStudents } from "@/server/services/classes";
import { createStudent, setStudentStatus } from "@/server/services/students";
import { acceptInvitation, createStudentInvitation } from "@/server/services/invitations";
import { utcToZonedLocal, zonedLocalToUtc } from "@/lib/dates";
import type { TenantContext } from "@/server/services/tenant-access";
import { makeUserWithEmail, resetDb, testDb } from "../helpers/db";
import { ctxFor, twoPortals } from "../helpers/tenants";

beforeEach(resetDb);
afterAll(() => testDb.$disconnect());

const TZ = "Asia/Dhaka";
const MIN = 60_000;
const T0 = new Date("2030-03-10T04:00:00Z"); // 10:00 in Dhaka
const local = (d: Date) => utcToZonedLocal(d, TZ);
const at = (mins: number) => new Date(T0.getTime() + mins * MIN);

async function joinAsStudent(a: TenantContext, studentId: string, email: string) {
  const { token } = await createStudentInvitation(testDb, a, studentId, { email });
  const user = await makeUserWithEmail(email);
  await acceptInvitation(testDb, { token, userId: user.id, userEmail: email });
  return ctxFor(user.id, "tenant-a");
}

/** Exam window 10:00–11:00 Dhaka, 30-minute duration, three questions. */
async function setup() {
  const portals = await twoPortals();
  const { a } = portals;
  const klass = await createClass(testDb, a, { name: "HSC Batch A" });
  const s1 = await createStudent(testDb, a, { fullName: "Ayesha" });
  const s2 = await createStudent(testDb, a, { fullName: "Bilal" });
  await enrollStudents(testDb, a, klass.id, [s1.id, s2.id]);
  const exam = await createExam(testDb, a, {
    title: "Physics Test 1", classId: klass.id, startsAt: local(at(0)), endsAt: local(at(60)), durationMinutes: 30, passMarks: "4",
  });
  const mcq = await addQuestion(testDb, a, exam.id, {
    type: "SINGLE_CHOICE", prompt: "SI unit of force?", marks: 2,
    options: [{ text: "Joule", isCorrect: false }, { text: "Newton", isCorrect: true }, { text: "Watt", isCorrect: false }],
  });
  const tf = await addQuestion(testDb, a, exam.id, { type: "TRUE_FALSE", prompt: "Light is a wave.", marks: 1, trueFalseAnswer: "true" });
  const long = await addQuestion(testDb, a, exam.id, { type: "LONG_ANSWER", prompt: "Explain inertia.", marks: 5, modelAnswer: "Resistance to change in motion." });
  const me1 = await joinAsStudent(a, s1.id, "ayesha@example.com");
  return { ...portals, klass, s1, s2, exam, mcq, tf, long, me1 };
}

const optionId = async (questionId: string, text: string) =>
  (await testDb.questionOption.findFirstOrThrow({ where: { questionId, text } })).id;

describe("exam authoring", () => {
  it("converts wall-clock times in the portal's time zone to UTC", async () => {
    const { exam } = await setup();
    expect(exam.startsAt.toISOString()).toBe("2030-03-10T04:00:00.000Z");
    expect(zonedLocalToUtc("2030-07-01T09:00", "Europe/London")?.toISOString()).toBe("2030-07-01T08:00:00.000Z"); // BST
    expect(zonedLocalToUtc("2030-01-01T09:00", "Europe/London")?.toISOString()).toBe("2030-01-01T09:00:00.000Z");
  });

  it("keeps the total marks in sync with the questions", async () => {
    const { a, exam, long } = await setup();
    expect((await getExam(testDb, a, exam.id, at(-60))).totalMarks).toBe(8);
    await updateQuestion(testDb, a, long.id, { type: "LONG_ANSWER", prompt: "Explain inertia.", marks: 4.5 });
    expect((await getExam(testDb, a, exam.id, at(-60))).totalMarks).toBe(7.5);
    await deleteQuestion(testDb, a, long.id);
    expect((await getExam(testDb, a, exam.id, at(-60))).totalMarks).toBe(3);
  });

  it("validates questions by type", async () => {
    const { a, exam } = await setup();
    const bad = [
      { type: "SINGLE_CHOICE", prompt: "Q", marks: 1, options: [{ text: "A", isCorrect: true }] },
      { type: "SINGLE_CHOICE", prompt: "Q", marks: 1, options: [{ text: "A", isCorrect: true }, { text: "B", isCorrect: true }] },
      { type: "MULTIPLE_CHOICE", prompt: "Q", marks: 1, options: [{ text: "A", isCorrect: false }, { text: "B", isCorrect: false }] },
      { type: "TRUE_FALSE", prompt: "Q", marks: 1 },
      { type: "SHORT_ANSWER", prompt: "", marks: 1 },
      { type: "SHORT_ANSWER", prompt: "Q", marks: 0.3 },
    ] as const;
    for (const q of bad) await expect(addQuestion(testDb, a, exam.id, q as never)).rejects.toMatchObject({ code: "VALIDATION" });
  });

  it("validates the schedule", async () => {
    const { a, klass } = await setup();
    await expect(createExam(testDb, a, { title: "X test", classId: klass.id, startsAt: local(at(60)), endsAt: local(at(0)), durationMinutes: 30 }))
      .rejects.toMatchObject({ code: "VALIDATION", fieldErrors: { endsAt: expect.any(Array) } });
    await expect(createExam(testDb, a, { title: "X test", classId: klass.id, startsAt: local(at(0)), endsAt: local(at(20)), durationMinutes: 30 }))
      .rejects.toMatchObject({ code: "VALIDATION", fieldErrors: { durationMinutes: expect.any(Array) } });
  });

  it("publishes only valid drafts, then freezes questions", async () => {
    const { a, klass, exam, mcq } = await setup();
    const empty = await createExam(testDb, a, { title: "Empty test", classId: klass.id, startsAt: local(at(0)), endsAt: local(at(60)), durationMinutes: 30 });
    await expect(publishExam(testDb, a, empty.id, at(-60))).rejects.toMatchObject({ code: "VALIDATION", fieldErrors: { publish: ["Add at least one question."] } });
    await expect(publishExam(testDb, a, exam.id, at(61))).rejects.toMatchObject({ code: "VALIDATION" }); // end time passed

    await publishExam(testDb, a, exam.id, at(-60));
    await expect(addQuestion(testDb, a, exam.id, { type: "SHORT_ANSWER", prompt: "Late", marks: 1 })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(updateQuestion(testDb, a, mcq.id, { type: "SHORT_ANSWER", prompt: "x", marks: 1 })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(moveQuestion(testDb, a, mcq.id, "down")).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(deleteDraftExam(testDb, a, exam.id)).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("can unpublish or reschedule before the start, but not after anyone begins", async () => {
    const { a, exam, me1 } = await setup();
    await publishExam(testDb, a, exam.id, at(-60));
    await updateExamDetails(testDb, a, exam.id, {
      title: "Physics Test 1", classId: exam.classId, startsAt: local(at(0)), endsAt: local(at(90)), durationMinutes: 45,
    }, at(-30));
    await unpublishExam(testDb, a, exam.id, at(-30));
    await publishExam(testDb, a, exam.id, at(-20));
    await startAttempt(testDb, me1, exam.id, at(5));
    await expect(unpublishExam(testDb, a, exam.id, at(6))).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(updateExamDetails(testDb, a, exam.id, {
      title: "Changed", classId: exam.classId, startsAt: local(at(0)), endsAt: local(at(90)), durationMinutes: 45,
    }, at(6))).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("reorders questions", async () => {
    const { a, exam, tf } = await setup();
    await moveQuestion(testDb, a, tf.id, "up");
    expect((await getExam(testDb, a, exam.id, at(-60))).questions.map((q) => q.prompt)).toEqual(["Light is a wave.", "SI unit of force?", "Explain inertia."]);
  });
});

describe("taking an exam", () => {
  it("hides drafts and other classes' exams from students", async () => {
    const { a, exam, me1 } = await setup();
    expect(await listMyExams(testDb, me1, at(-60))).toHaveLength(0);
    await expect(getMyExam(testDb, me1, exam.id, at(-60))).rejects.toMatchObject({ code: "NOT_FOUND" });
    const other = await createClass(testDb, a, { name: "Other class" });
    const otherExam = await createExam(testDb, a, { title: "Not mine", classId: other.id, startsAt: local(at(0)), endsAt: local(at(60)), durationMinutes: 30 });
    await addQuestion(testDb, a, otherExam.id, { type: "SHORT_ANSWER", prompt: "Q", marks: 1 });
    await publishExam(testDb, a, otherExam.id, at(-60));
    await publishExam(testDb, a, exam.id, at(-60));
    expect((await listMyExams(testDb, me1, at(-60))).map((e) => e.title)).toEqual(["Physics Test 1"]);
    await expect(startAttempt(testDb, me1, otherExam.id, at(5))).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("enforces the window on the server", async () => {
    const { a, exam, me1 } = await setup();
    await publishExam(testDb, a, exam.id, at(-60));
    await expect(startAttempt(testDb, me1, exam.id, at(-1))).rejects.toMatchObject({ code: "CONFLICT", message: expect.stringMatching(/hasn't started/) });
    await expect(startAttempt(testDb, me1, exam.id, at(60))).rejects.toMatchObject({ code: "CONFLICT", message: expect.stringMatching(/ended/) });
    const view = await getMyExam(testDb, me1, exam.id, at(61));
    expect(view.mine).toBe("MISSED");
  });

  it("never sends answer keys or model answers to the student", async () => {
    const { a, exam, me1 } = await setup();
    await publishExam(testDb, a, exam.id, at(-60));
    await startAttempt(testDb, me1, exam.id, at(1));
    const attempt = await getAttempt(testDb, me1, exam.id, at(2));
    expect(attempt.status).toBe("IN_PROGRESS");
    const json = JSON.stringify(attempt);
    expect(json).not.toContain("isCorrect");
    expect(json).not.toContain("modelAnswer");
    expect(json).not.toContain("Resistance to change");
  });

  it("sets a personal deadline, resumes the same attempt and autosaves", async () => {
    const { a, exam, mcq, long, me1 } = await setup();
    await publishExam(testDb, a, exam.id, at(-60));
    const s = await startAttempt(testDb, me1, exam.id, at(40));
    expect(s.deadlineAt.toISOString()).toBe(at(60).toISOString()); // capped by the window, not 40+30
    const again = await startAttempt(testDb, me1, exam.id, at(41));
    expect(again.id).toBe(s.id);

    const newton = await optionId(mcq.id, "Newton");
    await saveAnswers(testDb, me1, exam.id, [{ questionId: mcq.id, selectedOptionIds: [newton] }], at(42));
    await saveAnswers(testDb, me1, exam.id, [{ questionId: long.id, textAnswer: "Objects keep doing what they do." }], at(43));
    const attempt = await getAttempt(testDb, me1, exam.id, at(44));
    if (attempt.status !== "IN_PROGRESS") throw new Error("expected in progress");
    expect(attempt.answers).toHaveLength(2);
  });

  it("validates answers against the exam's own questions and options", async () => {
    const { a, klass, exam, mcq, tf, long, me1 } = await setup();
    await publishExam(testDb, a, exam.id, at(-60));
    await startAttempt(testDb, me1, exam.id, at(1));
    const [newton, joule] = [await optionId(mcq.id, "Newton"), await optionId(mcq.id, "Joule")];
    const trueId = await optionId(tf.id, "True");
    const other = await createExam(testDb, a, { title: "Other", classId: klass.id, startsAt: local(at(0)), endsAt: local(at(60)), durationMinutes: 30 });
    const foreign = await addQuestion(testDb, a, other.id, { type: "SHORT_ANSWER", prompt: "Q", marks: 1 });
    const cases = [
      [{ questionId: mcq.id, selectedOptionIds: [newton, joule] }],
      [{ questionId: mcq.id, selectedOptionIds: [trueId] }],
      [{ questionId: long.id, selectedOptionIds: [newton] }],
      [{ questionId: mcq.id, textAnswer: "Newton" }],
      [{ questionId: foreign.id, textAnswer: "x" }],
      [{ questionId: mcq.id, selectedOptionIds: [newton] }, { questionId: mcq.id, selectedOptionIds: [joule] }],
    ];
    for (const c of cases) await expect(saveAnswers(testDb, me1, exam.id, c, at(2))).rejects.toMatchObject({ code: "VALIDATION" });
  });

  it("submits once; repeating is harmless; nothing can change afterwards", async () => {
    const { a, exam, mcq, me1 } = await setup();
    await publishExam(testDb, a, exam.id, at(-60));
    await startAttempt(testDb, me1, exam.id, at(1));
    const newton = await optionId(mcq.id, "Newton");
    const r = await submitAttempt(testDb, me1, exam.id, [{ questionId: mcq.id, selectedOptionIds: [newton] }], at(10));
    expect(r).toMatchObject({ status: "SUBMITTED", late: false });
    expect((await submitAttempt(testDb, me1, exam.id, [], at(11))).status).toBe("SUBMITTED");
    await expect(saveAnswers(testDb, me1, exam.id, [{ questionId: mcq.id, selectedOptionIds: [] }], at(12))).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(startAttempt(testDb, me1, exam.id, at(13))).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await testDb.answer.findFirstOrThrow()).selectedOptionIds).toEqual([newton]);
  });

  it("refuses late answers but auto-submits what was saved", async () => {
    const { a, exam, mcq, long, me1 } = await setup();
    await publishExam(testDb, a, exam.id, at(-60));
    await startAttempt(testDb, me1, exam.id, at(0)); // deadline 10:30
    const newton = await optionId(mcq.id, "Newton");
    await saveAnswers(testDb, me1, exam.id, [{ questionId: mcq.id, selectedOptionIds: [newton] }], at(29));
    // within grace: accepted
    await saveAnswers(testDb, me1, exam.id, [{ questionId: long.id, textAnswer: "in grace" }], new Date(at(30).getTime() + 20_000));
    // after grace: refused, attempt auto-submitted
    const late = await submitAttempt(testDb, me1, exam.id, [{ questionId: long.id, textAnswer: "too late" }], at(32));
    expect(late).toMatchObject({ status: "AUTO_SUBMITTED", late: true });
    const sub = await testDb.examSubmission.findFirstOrThrow();
    expect(sub.submittedAt?.toISOString()).toBe(at(30).toISOString());
    expect((await testDb.answer.findFirstOrThrow({ where: { questionId: long.id } })).textAnswer).toBe("in grace");
  });

  it("labels a timer-triggered submit as time-up but keeps the final answers", async () => {
    const { a, exam, long, me1 } = await setup();
    await publishExam(testDb, a, exam.id, at(-60));
    await startAttempt(testDb, me1, exam.id, at(0));
    const r = await submitAttempt(testDb, me1, exam.id, [{ questionId: long.id, textAnswer: "last words" }], new Date(at(30).getTime() + 5000), { timeUp: true });
    expect(r).toMatchObject({ status: "AUTO_SUBMITTED", late: true });
    expect((await testDb.answer.findFirstOrThrow()).textAnswer).toBe("last words");
  });

  it("auto-submits abandoned attempts when anyone looks", async () => {
    const { a, exam, me1 } = await setup();
    await publishExam(testDb, a, exam.id, at(-60));
    await startAttempt(testDb, me1, exam.id, at(0));
    const list = await listSubmissions(testDb, a, exam.id, at(45));
    expect(list.rows.find((r) => r.student.fullName === "Ayesha")?.status).toBe("AUTO_SUBMITTED");
    expect(list.counts).toMatchObject({ total: 2, submitted: 1, notStarted: 1 });
  });

  it("ending an exam early submits in-progress attempts", async () => {
    const { a, exam, mcq, me1 } = await setup();
    await publishExam(testDb, a, exam.id, at(-60));
    await startAttempt(testDb, me1, exam.id, at(1));
    await closeExam(testDb, a, exam.id, at(5));
    const newton = await optionId(mcq.id, "Newton");
    await expect(saveAnswers(testDb, me1, exam.id, [{ questionId: mcq.id, selectedOptionIds: [newton] }], at(6))).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await testDb.examSubmission.findFirstOrThrow()).status).toBe("AUTO_SUBMITTED");
    expect((await getExam(testDb, a, exam.id, at(6))).state).toBe("ended");
  });

  it("cancelled exams disappear for students", async () => {
    const { a, exam, me1 } = await setup();
    await publishExam(testDb, a, exam.id, at(-60));
    await cancelExam(testDb, a, exam.id);
    expect(await listMyExams(testDb, me1, at(1))).toHaveLength(0);
    await expect(startAttempt(testDb, me1, exam.id, at(1))).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("a deactivated student can't take exams", async () => {
    const { a, exam, s1, me1 } = await setup();
    await publishExam(testDb, a, exam.id, at(-60));
    await setStudentStatus(testDb, a, s1.id, "INACTIVE");
    await expect(startAttempt(testDb, me1, exam.id, at(1))).rejects.toBeTruthy();
  });

  it("shows teachers each answer next to the key", async () => {
    const { a, exam, mcq, tf, me1 } = await setup();
    await publishExam(testDb, a, exam.id, at(-60));
    await startAttempt(testDb, me1, exam.id, at(1));
    await submitAttempt(testDb, me1, exam.id, [
      { questionId: mcq.id, selectedOptionIds: [await optionId(mcq.id, "Watt")] },
      { questionId: tf.id, selectedOptionIds: [await optionId(tf.id, "True")] },
    ], at(5));
    const sub = await testDb.examSubmission.findFirstOrThrow();
    const review = await getSubmissionReview(testDb, a, sub.id, at(6));
    expect(review.items.map((i) => i.matchesKey)).toEqual([false, true, null]);
    expect(review.items[2].answered).toBe(false);
  });
});

describe("exam isolation", () => {
  it("another portal can't see, edit or review my exams", async () => {
    const { a, b, exam, mcq, me1 } = await setup();
    await expect(getExam(testDb, b, exam.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(addQuestion(testDb, b, exam.id, { type: "SHORT_ANSWER", prompt: "x", marks: 1 })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(updateQuestion(testDb, b, mcq.id, { type: "SHORT_ANSWER", prompt: "x", marks: 1 })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(publishExam(testDb, b, exam.id, at(-60))).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(cancelExam(testDb, b, exam.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(listSubmissions(testDb, b, exam.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await listExams(testDb, b)).toHaveLength(0);

    await publishExam(testDb, a, exam.id, at(-60));
    await startAttempt(testDb, me1, exam.id, at(1));
    const sub = await testDb.examSubmission.findFirstOrThrow();
    await expect(getSubmissionReview(testDb, b, sub.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("can't create an exam for another portal's class", async () => {
    const { b, klass } = await setup();
    await expect(createExam(testDb, b, { title: "Sneaky", classId: klass.id, startsAt: local(at(0)), endsAt: local(at(60)), durationMinutes: 30 }))
      .rejects.toMatchObject({ code: "VALIDATION", fieldErrors: { classId: expect.any(Array) } });
  });

  it("students can't use teacher functions or touch someone else's attempt", async () => {
    const { a, exam, s2, me1 } = await setup();
    await expect(getExam(testDb, me1, exam.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(listSubmissions(testDb, me1, exam.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await publishExam(testDb, a, exam.id, at(-60));
    const me2 = await joinAsStudent(a, s2.id, "bilal@example.com");
    await startAttempt(testDb, me2, exam.id, at(1));
    // me1 has no attempt: can't save into Bilal's
    await expect(saveAnswers(testDb, me1, exam.id, [], at(2))).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(submitAttempt(testDb, me1, exam.id, [], at(2))).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await testDb.examSubmission.findFirstOrThrow()).status).toBe("IN_PROGRESS");
  });
});
