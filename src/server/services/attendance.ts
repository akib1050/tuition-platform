import type { Db } from "@/lib/db";
import type { AttendanceStatus, Prisma } from "@/generated/prisma/client";
import {
  addToSummary, emptySummary, isLowAttendance, summarize,
  type AttendanceStatusValue, type AttendanceSummary,
} from "@/lib/attendance/rules";
import { addDays, dateToDb, dbToDate, todayIn } from "@/lib/dates";
import { dateRangeSchema, isoDateSchema, saveAttendanceSchema, type SaveAttendanceInput } from "@/lib/validation/attendance";
import { conflictError, notFoundError, validationError } from "@/server/errors";
import { parseOrThrow } from "@/server/validation";
import { writeAudit } from "./audit";
import { assertRole, type TenantContext } from "./tenant-access";

export interface DateRange { from: string; to: string }

/** Default reporting window: the last 30 days up to today, in the tenant's time zone. */
export function defaultRange(ctx: TenantContext, now = new Date()): DateRange {
  const to = todayIn(ctx.tenant.timeZone, now);
  return { from: addDays(to, -29), to };
}

function parseRange(range: Partial<DateRange> | undefined, ctx: TenantContext, now?: Date): DateRange {
  const fallback = defaultRange(ctx, now);
  return parseOrThrow(dateRangeSchema, { from: range?.from || fallback.from, to: range?.to || fallback.to });
}

function assertNotFuture(ctx: TenantContext, date: string, now = new Date()) {
  if (date > todayIn(ctx.tenant.timeZone, now)) {
    throw validationError({ date: ["You can't take attendance for a future date."] });
  }
}

/** Display names for actor user ids, as known inside this tenant. */
async function actorNames(db: Db | Prisma.TransactionClient, tenantId: string, userIds: (string | null)[]) {
  const ids = [...new Set(userIds.filter((x): x is string => Boolean(x)))];
  if (ids.length === 0) return new Map<string, string>();
  const users = await db.user.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true, email: true, teacherProfiles: { where: { tenantId }, select: { displayName: true } } },
  });
  return new Map(users.map((u) => [u.id, u.teacherProfiles[0]?.displayName ?? u.name ?? u.email ?? "Unknown"]));
}

async function findClass(db: Db | Prisma.TransactionClient, ctx: TenantContext, classId: string) {
  const klass = await db.class.findFirst({
    where: { id: classId, tenantId: ctx.tenant.id },
    select: { id: true, name: true, academicSession: true, status: true },
  });
  if (!klass) throw notFoundError("Class not found");
  return klass;
}

// ───────────── Taking attendance ─────────────

export async function getAttendanceSheet(db: Db, ctx: TenantContext, classId: string, rawDate: string, now = new Date()) {
  assertRole(ctx, "OWNER", "TEACHER");
  const date = parseOrThrow(isoDateSchema, rawDate);
  assertNotFuture(ctx, date, now);
  const klass = await findClass(db, ctx, classId);

  const [session, enrolled] = await Promise.all([
    db.attendanceSession.findUnique({
      where: { classId_date: { classId: klass.id, date: dateToDb(date) } },
      include: {
        records: {
          include: {
            student: { select: { id: true, fullName: true, studentCode: true } },
            _count: { select: { changes: true } },
          },
        },
      },
    }),
    db.enrollment.findMany({
      where: { tenantId: ctx.tenant.id, classId: klass.id, status: "ACTIVE", student: { status: "ACTIVE" } },
      select: { student: { select: { id: true, fullName: true, studentCode: true } } },
    }),
  ]);

  const rows = new Map<string, {
    studentId: string; fullName: string; studentCode: string; onRoster: boolean;
    status: AttendanceStatus | null; remark: string | null; recordId: string | null; edits: number;
  }>();
  for (const { student } of enrolled) {
    rows.set(student.id, { studentId: student.id, fullName: student.fullName, studentCode: student.studentCode, onRoster: true, status: null, remark: null, recordId: null, edits: 0 });
  }
  for (const r of session?.records ?? []) {
    rows.set(r.studentId, {
      studentId: r.studentId,
      fullName: r.student.fullName,
      studentCode: r.student.studentCode,
      onRoster: rows.has(r.studentId),
      status: r.status,
      remark: r.remark,
      recordId: r.id,
      edits: Math.max(0, r._count.changes - 1),
    });
  }

  let lastEdit: { at: Date; by: string } | null = null;
  if (session) {
    const latest = await db.attendanceRecordChange.findFirst({
      where: { tenantId: ctx.tenant.id, record: { sessionId: session.id } },
      orderBy: { changedAt: "desc" },
      select: { changedAt: true, changedById: true },
    });
    if (latest) {
      const names = await actorNames(db, ctx.tenant.id, [latest.changedById]);
      lastEdit = { at: latest.changedAt, by: names.get(latest.changedById ?? "") ?? "Unknown" };
    }
  }

  return {
    class: klass,
    date,
    session: session ? { id: session.id, topic: session.topic, note: session.note, cancelled: session.cancelled } : null,
    rows: [...rows.values()].sort((a, b) => a.fullName.localeCompare(b.fullName)),
    lastEdit,
  };
}

export async function saveAttendance(db: Db, ctx: TenantContext, classId: string, input: SaveAttendanceInput, now = new Date()) {
  assertRole(ctx, "OWNER", "TEACHER");
  const data = parseOrThrow(saveAttendanceSchema, input);
  assertNotFuture(ctx, data.date, now);
  const ids = data.entries.map((e) => e.studentId);
  if (new Set(ids).size !== ids.length) throw validationError({ entries: ["Each student can only be marked once."] });

  return db.$transaction(async (tx) => {
    const klass = await findClass(tx, ctx, classId);
    const date = dateToDb(data.date);
    const existingSession = await tx.attendanceSession.findUnique({ where: { classId_date: { classId: klass.id, date } } });
    if (!existingSession && klass.status !== "ACTIVE") throw conflictError("This class is archived.");
    if (existingSession?.cancelled) throw conflictError("This class is marked as cancelled for that day. Undo the cancellation first.");

    const session = existingSession
      ? await tx.attendanceSession.update({ where: { id: existingSession.id }, data: { topic: data.topic, note: data.note } })
      : await tx.attendanceSession.create({
          data: { tenantId: ctx.tenant.id, classId: klass.id, date, topic: data.topic, note: data.note, createdById: ctx.userId },
        });

    const [enrolled, existing] = await Promise.all([
      tx.enrollment.findMany({
        where: { tenantId: ctx.tenant.id, classId: klass.id, status: "ACTIVE", student: { status: "ACTIVE" } },
        select: { studentId: true },
      }),
      tx.attendanceRecord.findMany({ where: { tenantId: ctx.tenant.id, sessionId: session.id } }),
    ]);
    const existingByStudent = new Map(existing.map((r) => [r.studentId, r]));
    const allowed = new Set([...enrolled.map((e) => e.studentId), ...existingByStudent.keys()]);
    if (ids.some((id) => !allowed.has(id))) {
      throw validationError({ entries: ["Some students are not enrolled in this class."] });
    }

    let created = 0;
    let updated = 0;
    for (const entry of data.entries) {
      const prev = existingByStudent.get(entry.studentId);
      if (!prev) {
        const rec = await tx.attendanceRecord.create({
          data: {
            tenantId: ctx.tenant.id, sessionId: session.id, studentId: entry.studentId,
            status: entry.status, remark: entry.remark, markedById: ctx.userId,
          },
        });
        await tx.attendanceRecordChange.create({
          data: { tenantId: ctx.tenant.id, recordId: rec.id, toStatus: entry.status, toRemark: entry.remark, changedById: ctx.userId },
        });
        created++;
      } else if (prev.status !== entry.status || (prev.remark ?? null) !== entry.remark) {
        await tx.attendanceRecord.update({
          where: { id: prev.id },
          data: { status: entry.status, remark: entry.remark, updatedById: ctx.userId },
        });
        await tx.attendanceRecordChange.create({
          data: {
            tenantId: ctx.tenant.id, recordId: prev.id, fromStatus: prev.status, toStatus: entry.status,
            fromRemark: prev.remark, toRemark: entry.remark, changedById: ctx.userId,
          },
        });
        updated++;
      }
    }

    if (created || updated || !existingSession) {
      await writeAudit(tx, {
        tenantId: ctx.tenant.id, actorUserId: ctx.userId,
        action: existingSession && !created ? "attendance.updated" : "attendance.recorded",
        entityType: "AttendanceSession", entityId: session.id,
        metadata: { classId: klass.id, date: data.date, created, updated },
      });
    }
    return { sessionId: session.id, created, updated, unchanged: data.entries.length - created - updated };
  });
}

/** Mark a class as not held (holiday, teacher absent). Existing records are kept but excluded from percentages. */
export async function setSessionCancelled(
  db: Db, ctx: TenantContext, classId: string, rawDate: string, cancelled: boolean, note?: string | null, now = new Date(),
) {
  assertRole(ctx, "OWNER", "TEACHER");
  const date = parseOrThrow(isoDateSchema, rawDate);
  assertNotFuture(ctx, date, now);
  return db.$transaction(async (tx) => {
    const klass = await findClass(tx, ctx, classId);
    const session = await tx.attendanceSession.upsert({
      where: { classId_date: { classId: klass.id, date: dateToDb(date) } },
      create: { tenantId: ctx.tenant.id, classId: klass.id, date: dateToDb(date), cancelled, note: note ?? null, createdById: ctx.userId },
      update: { cancelled, ...(note !== undefined ? { note } : {}) },
    });
    if (session.tenantId !== ctx.tenant.id) throw notFoundError("Class not found");
    await writeAudit(tx, {
      tenantId: ctx.tenant.id, actorUserId: ctx.userId, action: cancelled ? "attendance.cancelled" : "attendance.uncancelled",
      entityType: "AttendanceSession", entityId: session.id, metadata: { classId: klass.id, date },
    });
    return session;
  });
}

export async function getRecordHistory(db: Db, ctx: TenantContext, recordId: string) {
  assertRole(ctx, "OWNER", "TEACHER");
  const changes = await db.attendanceRecordChange.findMany({
    where: { tenantId: ctx.tenant.id, recordId },
    orderBy: { changedAt: "asc" },
    select: { id: true, fromStatus: true, toStatus: true, fromRemark: true, toRemark: true, changedById: true, changedAt: true },
  });
  if (changes.length === 0) throw notFoundError("Record not found");
  const names = await actorNames(db, ctx.tenant.id, changes.map((c) => c.changedById));
  return changes.map((c) => ({ ...c, changedBy: names.get(c.changedById ?? "") ?? "Unknown" }));
}

// ───────────── Lists & reports ─────────────

const SESSION_PAGE = 20;

export async function listSessions(
  db: Db, ctx: TenantContext, query: { classId?: string; from?: string; to?: string; page?: number } = {},
) {
  assertRole(ctx, "OWNER", "TEACHER");
  const range = parseRange(query, ctx);
  const page = Math.max(1, Math.floor(query.page ?? 1));
  const where: Prisma.AttendanceSessionWhereInput = {
    tenantId: ctx.tenant.id,
    date: { gte: dateToDb(range.from), lte: dateToDb(range.to) },
    ...(query.classId ? { classId: query.classId } : {}),
  };
  const [total, sessions] = await Promise.all([
    db.attendanceSession.count({ where }),
    db.attendanceSession.findMany({
      where,
      orderBy: [{ date: "desc" }, { class: { name: "asc" } }],
      skip: (page - 1) * SESSION_PAGE,
      take: SESSION_PAGE,
      select: {
        id: true, date: true, topic: true, cancelled: true,
        class: { select: { id: true, name: true, academicSession: true } },
        records: { select: { status: true } },
      },
    }),
  ]);
  return {
    range, page, total, pageCount: Math.max(1, Math.ceil(total / SESSION_PAGE)),
    items: sessions.map(({ records, date, ...s }) => ({ ...s, date: dbToDate(date), summary: summarize(records.map((r) => r.status)) })),
  };
}

export interface StudentRow {
  studentId: string;
  fullName: string;
  studentCode: string;
  summary: AttendanceSummary;
  low: boolean;
}

export async function getClassReport(db: Db, ctx: TenantContext, classId: string, rawRange?: Partial<DateRange>) {
  assertRole(ctx, "OWNER", "TEACHER");
  const range = parseRange(rawRange, ctx);
  const klass = await findClass(db, ctx, classId);
  const inRange = { tenantId: ctx.tenant.id, classId: klass.id, date: { gte: dateToDb(range.from), lte: dateToDb(range.to) } };
  // Counting happens in the database (GROUP BY), not by loading every record.
  const [sessions, bySession, byStudent, enrolled] = await Promise.all([
    db.attendanceSession.findMany({ where: inRange, orderBy: { date: "asc" }, select: { id: true, date: true, cancelled: true } }),
    db.attendanceRecord.groupBy({ by: ["sessionId", "status"], where: { tenantId: ctx.tenant.id, session: { ...inRange, cancelled: false } }, _count: { _all: true } }),
    db.attendanceRecord.groupBy({ by: ["studentId", "status"], where: { tenantId: ctx.tenant.id, session: { ...inRange, cancelled: false } }, _count: { _all: true } }),
    db.enrollment.findMany({
      where: { tenantId: ctx.tenant.id, classId: klass.id, status: "ACTIVE" },
      select: { student: { select: { id: true, fullName: true, studentCode: true } } },
    }),
  ]);

  const sessionSummaries = new Map<string, AttendanceSummary>();
  let overall = emptySummary();
  for (const g of bySession) {
    sessionSummaries.set(g.sessionId, addToSummary(sessionSummaries.get(g.sessionId) ?? emptySummary(), g.status, g._count._all));
    overall = addToSummary(overall, g.status, g._count._all);
  }
  const series = sessions.filter((x) => !x.cancelled).map((x) => {
    const d = sessionSummaries.get(x.id) ?? emptySummary();
    return { date: dbToDate(x.date), rate: d.rate, present: d.present, late: d.late, absent: d.absent, excused: d.excused };
  });

  const studentSummaries = new Map<string, AttendanceSummary>();
  for (const g of byStudent) studentSummaries.set(g.studentId, addToSummary(studentSummaries.get(g.studentId) ?? emptySummary(), g.status, g._count._all));
  const known = new Map(enrolled.map((e) => [e.student.id, e.student]));
  const missing = [...studentSummaries.keys()].filter((id) => !known.has(id));
  if (missing.length) {
    const extra = await db.studentProfile.findMany({ where: { tenantId: ctx.tenant.id, id: { in: missing } }, select: { id: true, fullName: true, studentCode: true } });
    extra.forEach((x) => known.set(x.id, x));
  }
  const students: StudentRow[] = [...known.values()]
    .map((st) => {
      const summary = studentSummaries.get(st.id) ?? emptySummary();
      return { studentId: st.id, fullName: st.fullName, studentCode: st.studentCode, summary, low: isLowAttendance(summary) };
    })
    .sort((a, b) => a.fullName.localeCompare(b.fullName));

  return {
    class: klass, range, overall, series, students,
    heldSessions: series.length,
    cancelledSessions: sessions.filter((x) => x.cancelled).length,
  };
}

async function studentAttendance(db: Db, tenantId: string, studentId: string, range: DateRange) {
  const records = await db.attendanceRecord.findMany({
    where: {
      tenantId, studentId,
      session: { cancelled: false, date: { gte: dateToDb(range.from), lte: dateToDb(range.to) } },
    },
    orderBy: { session: { date: "desc" } },
    select: {
      id: true, status: true, remark: true,
      session: { select: { date: true, topic: true, class: { select: { id: true, name: true } } } },
    },
  });

  let summary = emptySummary();
  const byClass = new Map<string, { classId: string; name: string; summary: AttendanceSummary }>();
  const byMonth = new Map<string, AttendanceSummary>();
  for (const r of records) {
    summary = addToSummary(summary, r.status);
    const c = byClass.get(r.session.class.id) ?? { classId: r.session.class.id, name: r.session.class.name, summary: emptySummary() };
    c.summary = addToSummary(c.summary, r.status);
    byClass.set(c.classId, c);
    const month = dbToDate(r.session.date).slice(0, 7);
    byMonth.set(month, addToSummary(byMonth.get(month) ?? emptySummary(), r.status));
  }
  return {
    range,
    summary,
    low: isLowAttendance(summary),
    byClass: [...byClass.values()].sort((a, b) => a.name.localeCompare(b.name)),
    monthly: [...byMonth.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, s]) => ({ month, ...s })),
    records: records.map((r) => ({
      id: r.id, status: r.status as AttendanceStatusValue, remark: r.remark,
      date: dbToDate(r.session.date), topic: r.session.topic, className: r.session.class.name, classId: r.session.class.id,
    })),
  };
}

export async function getStudentAttendance(db: Db, ctx: TenantContext, studentId: string, rawRange?: Partial<DateRange>) {
  assertRole(ctx, "OWNER", "TEACHER");
  const student = await db.studentProfile.findFirst({ where: { id: studentId, tenantId: ctx.tenant.id }, select: { id: true } });
  if (!student) throw notFoundError("Student not found");
  return studentAttendance(db, ctx.tenant.id, student.id, parseRange(rawRange, ctx));
}

/** A student's own attendance. Scoped by the session user — no student id is accepted. */
export async function getMyAttendance(db: Db, ctx: TenantContext, rawRange?: Partial<DateRange>) {
  assertRole(ctx, "STUDENT");
  const me = await db.studentProfile.findFirst({ where: { tenantId: ctx.tenant.id, userId: ctx.userId }, select: { id: true } });
  if (!me) throw notFoundError("Student profile not found");
  return studentAttendance(db, ctx.tenant.id, me.id, parseRange(rawRange, ctx));
}

/** Dashboard: today's classes and who's falling behind. */
export async function getAttendanceOverview(db: Db, ctx: TenantContext, now = new Date()) {
  assertRole(ctx, "OWNER", "TEACHER");
  const range = defaultRange(ctx, now);
  const today = range.to;
  const recordWhere = {
    tenantId: ctx.tenant.id,
    session: { cancelled: false, date: { gte: dateToDb(range.from), lte: dateToDb(range.to) } },
    student: { status: "ACTIVE" as const },
  };
  const [classes, todaySessions, byStudent] = await Promise.all([
    db.class.findMany({
      where: { tenantId: ctx.tenant.id, status: "ACTIVE", enrollments: { some: { status: "ACTIVE" } } },
      orderBy: { name: "asc" },
      select: { id: true, name: true, academicSession: true },
    }),
    db.attendanceSession.findMany({
      where: { tenantId: ctx.tenant.id, date: dateToDb(today) },
      select: { classId: true, cancelled: true, _count: { select: { records: true } } },
    }),
    db.attendanceRecord.groupBy({ by: ["studentId", "status"], where: recordWhere, _count: { _all: true } }),
  ]);
  const todayByClass = new Map(todaySessions.map((x) => [x.classId, x]));
  let overall = emptySummary();
  const perStudent = new Map<string, AttendanceSummary>();
  for (const g of byStudent) {
    overall = addToSummary(overall, g.status, g._count._all);
    perStudent.set(g.studentId, addToSummary(perStudent.get(g.studentId) ?? emptySummary(), g.status, g._count._all));
  }
  const lowIds = [...perStudent.entries()].filter(([, sum]) => isLowAttendance(sum)).map(([id]) => id);
  const lowProfiles = lowIds.length
    ? await db.studentProfile.findMany({ where: { tenantId: ctx.tenant.id, id: { in: lowIds } }, select: { id: true, fullName: true, studentCode: true } })
    : [];
  const lowStudents: StudentRow[] = lowProfiles
    .map((p) => ({ studentId: p.id, fullName: p.fullName, studentCode: p.studentCode, summary: perStudent.get(p.id)!, low: true }))
    .sort((a, b) => (a.summary.rate ?? 0) - (b.summary.rate ?? 0));

  return {
    today,
    range,
    overall,
    lowStudents,
    classesToday: classes.map((c) => {
      const x = todayByClass.get(c.id);
      return { ...c, state: x?.cancelled ? "cancelled" : x && x._count.records > 0 ? "marked" : "pending" } as const;
    }),
  };
}
