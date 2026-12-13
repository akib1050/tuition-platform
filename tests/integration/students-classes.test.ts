import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  createStudent, getStudent, listStudents, setStudentStatus, updateStudent,
} from "@/server/services/students";
import { createSubject, listSubjects, setSubjectStatus, updateSubject } from "@/server/services/subjects";
import {
  createClass, dropEnrollment, enrollStudents, getClass, listClasses, listEnrollableStudents, setClassStatus, updateClass,
} from "@/server/services/classes";
import { getTenantOverview } from "@/server/services/tenants";
import { resetDb, testDb } from "../helpers/db";
import { twoPortals } from "../helpers/tenants";

beforeEach(resetDb);
afterAll(() => testDb.$disconnect());

describe("students", () => {
  it("auto-generates sequential student IDs per portal", async () => {
    const { a, b } = await twoPortals();
    const s1 = await createStudent(testDb, a, { fullName: "Ayesha Khan" });
    const s2 = await createStudent(testDb, a, { fullName: "Rafi Ahmed" });
    const sb = await createStudent(testDb, b, { fullName: "Other Portal" });
    expect([s1.studentCode, s2.studentCode, sb.studentCode]).toEqual(["S-0001", "S-0002", "S-0001"]);
  });

  it("rejects a duplicate custom ID within a portal but allows it in another", async () => {
    const { a, b } = await twoPortals();
    await createStudent(testDb, a, { fullName: "First", studentCode: "hsc-01" });
    await expect(createStudent(testDb, a, { fullName: "Second", studentCode: "HSC-01" })).rejects.toMatchObject({
      code: "CONFLICT", fieldErrors: { studentCode: [expect.stringMatching(/already used/)] },
    });
    await expect(createStudent(testDb, b, { fullName: "Elsewhere", studentCode: "HSC-01" })).resolves.toBeTruthy();
  });

  it("validates input", async () => {
    const { a } = await twoPortals();
    await expect(createStudent(testDb, a, { fullName: "X", email: "not-an-email" })).rejects.toMatchObject({
      code: "VALIDATION", fieldErrors: { fullName: expect.any(Array), email: expect.any(Array) },
    });
  });

  it("cannot read or modify another portal's student by id", async () => {
    const { a, b } = await twoPortals();
    const theirs = await createStudent(testDb, b, { fullName: "Private Student" });
    await expect(getStudent(testDb, a, theirs.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(updateStudent(testDb, a, theirs.id, { fullName: "Hacked" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(setStudentStatus(testDb, a, theirs.id, "ARCHIVED")).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await testDb.studentProfile.findUniqueOrThrow({ where: { id: theirs.id } })).fullName).toBe("Private Student");
    expect((await listStudents(testDb, a)).total).toBe(0);
  });

  it("searches, filters and hides archived students by default", async () => {
    const { a } = await twoPortals();
    await createStudent(testDb, a, { fullName: "Nusrat Jahan", phone: "01711" });
    const s = await createStudent(testDb, a, { fullName: "Tanvir Hasan" });
    await setStudentStatus(testDb, a, s.id, "ARCHIVED");
    expect((await listStudents(testDb, a)).items.map((i) => i.fullName)).toEqual(["Nusrat Jahan"]);
    expect((await listStudents(testDb, a, { q: "nusrat" })).total).toBe(1);
    expect((await listStudents(testDb, a, { status: "ARCHIVED" })).items[0].fullName).toBe("Tanvir Hasan");
    expect((await listStudents(testDb, a, { status: "ALL" })).total).toBe(2);
  });
});

describe("subjects and classes", () => {
  it("creates a class with subjects and assigns the creator as teacher", async () => {
    const { a } = await twoPortals();
    const physics = await createSubject(testDb, a, { name: "Physics" });
    const klass = await createClass(testDb, a, { name: "HSC Batch A", academicSession: "2026", subjectIds: [physics.id] });
    const full = await getClass(testDb, a, klass.id);
    expect(full.subjects.map((s) => s.subject.name)).toEqual(["Physics"]);
    expect(full.teachers.map((t) => t.teacher.displayName)).toEqual(["Owner Name"]);
  });

  it("refuses subjects from another portal", async () => {
    const { a, b } = await twoPortals();
    const theirSubject = await createSubject(testDb, b, { name: "Chemistry" });
    await expect(createClass(testDb, a, { name: "Mine", subjectIds: [theirSubject.id] })).rejects.toMatchObject({ code: "VALIDATION" });
    expect(await testDb.class.count()).toBe(0);
  });

  it("enforces unique names per session and allows the same name in another session", async () => {
    const { a } = await twoPortals();
    await createClass(testDb, a, { name: "Batch A", academicSession: "2026" });
    await expect(createClass(testDb, a, { name: "Batch A", academicSession: "2026" })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(createClass(testDb, a, { name: "Batch A", academicSession: "2027" })).resolves.toBeTruthy();
  });

  it("treats subject and class names case-insensitively", async () => {
    const { a } = await twoPortals();
    const physics = await createSubject(testDb, a, { name: "Physics" });
    await expect(createSubject(testDb, a, { name: "physics" })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(updateSubject(testDb, a, physics.id, { name: "PHYSICS", code: "PHY" })).resolves.toBeTruthy();
    await createClass(testDb, a, { name: "Batch A", academicSession: "2026" });
    await expect(createClass(testDb, a, { name: "batch a", academicSession: "2026" })).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("rejects an end date before the start date", async () => {
    const { a } = await twoPortals();
    await expect(createClass(testDb, a, { name: "X", startDate: "2026-06-01", endDate: "2026-01-01" })).rejects.toMatchObject({
      code: "VALIDATION", fieldErrors: { endDate: expect.any(Array) },
    });
  });

  it("updates subjects and archives classes and subjects", async () => {
    const { a } = await twoPortals();
    const [m, p] = await Promise.all([createSubject(testDb, a, { name: "Maths" }), createSubject(testDb, a, { name: "Physics" })]);
    const klass = await createClass(testDb, a, { name: "Batch", subjectIds: [m.id] });
    await updateClass(testDb, a, klass.id, { name: "Batch 1", subjectIds: [p.id] });
    expect((await getClass(testDb, a, klass.id)).subjects.map((s) => s.subject.name)).toEqual(["Physics"]);
    await setClassStatus(testDb, a, klass.id, "ARCHIVED");
    expect(await listClasses(testDb, a)).toHaveLength(0);
    await setSubjectStatus(testDb, a, m.id, "ARCHIVED");
    expect((await listSubjects(testDb, a)).map((s) => s.name)).toEqual(["Physics"]);
  });

  it("cannot read or change another portal's class", async () => {
    const { a, b } = await twoPortals();
    const theirs = await createClass(testDb, b, { name: "Their Batch" });
    await expect(getClass(testDb, a, theirs.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(updateClass(testDb, a, theirs.id, { name: "x" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(setClassStatus(testDb, a, theirs.id, "ARCHIVED")).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("enrolment", () => {
  it("enrols, lists, drops and re-enrols students", async () => {
    const { a } = await twoPortals();
    const klass = await createClass(testDb, a, { name: "Batch" });
    const s1 = await createStudent(testDb, a, { fullName: "One" });
    const s2 = await createStudent(testDb, a, { fullName: "Two" });
    expect(await enrollStudents(testDb, a, klass.id, [s1.id, s2.id, s1.id])).toBe(2);
    expect((await getClass(testDb, a, klass.id)).enrollments).toHaveLength(2);
    expect(await listEnrollableStudents(testDb, a, klass.id)).toHaveLength(0);

    await dropEnrollment(testDb, a, klass.id, s1.id);
    expect((await listEnrollableStudents(testDb, a, klass.id)).map((s) => s.fullName)).toEqual(["One"]);
    await enrollStudents(testDb, a, klass.id, [s1.id]);
    expect(await testDb.enrollment.count()).toBe(2); // reactivated, not duplicated
    expect((await getTenantOverview(testDb, a)).classes[0].studentCount).toBe(2);
  });

  it("refuses to enrol another portal's student or into another portal's class", async () => {
    const { a, b } = await twoPortals();
    const myClass = await createClass(testDb, a, { name: "Mine" });
    const theirClass = await createClass(testDb, b, { name: "Theirs" });
    const mine = await createStudent(testDb, a, { fullName: "Mine" });
    const theirs = await createStudent(testDb, b, { fullName: "Theirs" });

    await expect(enrollStudents(testDb, a, myClass.id, [theirs.id])).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(enrollStudents(testDb, a, theirClass.id, [mine.id])).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await testDb.enrollment.count()).toBe(0);
  });

  it("is blocked by the database even if application checks are bypassed", async () => {
    const { a, b } = await twoPortals();
    const myClass = await createClass(testDb, a, { name: "Mine" });
    const theirs = await createStudent(testDb, b, { fullName: "Theirs" });
    await expect(
      testDb.enrollment.create({ data: { tenantId: a.tenant.id, classId: myClass.id, studentId: theirs.id } }),
    ).rejects.toThrow();
  });

  it("does not enrol archived students or into archived classes", async () => {
    const { a } = await twoPortals();
    const klass = await createClass(testDb, a, { name: "Batch" });
    const s = await createStudent(testDb, a, { fullName: "Gone" });
    await setStudentStatus(testDb, a, s.id, "ARCHIVED");
    await expect(enrollStudents(testDb, a, klass.id, [s.id])).rejects.toMatchObject({ code: "VALIDATION" });
    await setStudentStatus(testDb, a, s.id, "ACTIVE");
    await setClassStatus(testDb, a, klass.id, "ARCHIVED");
    await expect(enrollStudents(testDb, a, klass.id, [s.id])).rejects.toMatchObject({ code: "CONFLICT" });
  });
});
