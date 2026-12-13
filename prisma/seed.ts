// Local development seed: one demo owner + portal. Safe to run repeatedly.
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("Refusing to seed production");
  const owner = await db.user.upsert({
    where: { email: "demo.owner@example.com" },
    update: {},
    create: { email: "demo.owner@example.com", name: "Demo Owner", emailVerified: new Date() },
  });
  const existing = await db.tenant.findUnique({ where: { slug: "demo-coaching" } });
  if (!existing) {
    await db.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: { name: "Demo Coaching Centre", slug: "demo-coaching", termsAcceptedAt: new Date() },
      });
      await tx.membership.create({ data: { tenantId: tenant.id, userId: owner.id, role: "OWNER" } });
      const teacher = await tx.teacherProfile.create({ data: { tenantId: tenant.id, userId: owner.id, displayName: "Demo Owner" } });
      const [physics, maths] = await Promise.all([
        tx.subject.create({ data: { tenantId: tenant.id, name: "Physics" } }),
        tx.subject.create({ data: { tenantId: tenant.id, name: "Higher Maths" } }),
      ]);
      const klass = await tx.class.create({
        data: { tenantId: tenant.id, name: "HSC Batch A", academicSession: "2026", schedule: "Sun & Tue, 5–7 pm" },
      });
      await tx.classSubject.createMany({
        data: [physics, maths].map((s) => ({ tenantId: tenant.id, classId: klass.id, subjectId: s.id })),
      });
      await tx.classTeacher.create({ data: { tenantId: tenant.id, classId: klass.id, teacherId: teacher.id } });
      const names = ["Sadia Islam", "Tanvir Hasan", "Nusrat Jahan", "Rafi Ahmed", "Mitu Akter"];
      const students = [];
      for (const [i, fullName] of names.entries()) {
        const student = await tx.studentProfile.create({
          data: { tenantId: tenant.id, fullName, studentCode: `S-${String(i + 1).padStart(4, "0")}` },
        });
        await tx.enrollment.create({ data: { tenantId: tenant.id, classId: klass.id, studentId: student.id } });
        students.push(student);
      }

      // ~6 weeks of Sun/Tue/Thu attendance with a deterministic pattern per student.
      const patterns: ("PRESENT" | "LATE" | "ABSENT" | "EXCUSED")[][] = [
        ["PRESENT"],                                         // Sadia — always there
        ["PRESENT", "ABSENT", "ABSENT", "LATE", "ABSENT"],   // Tanvir — low attendance
        ["PRESENT", "PRESENT", "LATE", "PRESENT"],           // Nusrat
        ["PRESENT", "PRESENT", "PRESENT", "EXCUSED", "ABSENT", "PRESENT"], // Rafi
        ["LATE", "PRESENT", "PRESENT"],                      // Mitu
      ];
      const today = new Date();
      let n = 0;
      for (let back = 42; back >= 1; back--) {
        const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - back));
        if (![0, 2, 4].includes(d.getUTCDay())) continue;
        const session = await tx.attendanceSession.create({
          data: { tenantId: tenant.id, classId: klass.id, date: d, topic: `Lesson ${++n}`, createdById: owner.id },
        });
        for (const [i, st] of students.entries()) {
          const status = patterns[i][n % patterns[i].length];
          const rec = await tx.attendanceRecord.create({
            data: { tenantId: tenant.id, sessionId: session.id, studentId: st.id, status, markedById: owner.id },
          });
          await tx.attendanceRecordChange.create({
            data: { tenantId: tenant.id, recordId: rec.id, toStatus: status, changedById: owner.id },
          });
        }
      }

      // A published exam tomorrow at 10:00 Dhaka (04:00 UTC), 30 minutes.
      const start = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + 1, 4, 0));
      const exam = await tx.exam.create({
        data: {
          tenantId: tenant.id, classId: klass.id, subjectId: physics.id, title: "Physics — Motion quiz",
          instructions: "Answer all questions. You have 30 minutes once you start.",
          startsAt: start, endsAt: new Date(start.getTime() + 2 * 3600_000), durationMinutes: 30,
          totalMarks: 5, passMarks: 3, status: "PUBLISHED", publishedAt: new Date(), createdById: owner.id,
        },
      });
      await tx.question.create({
        data: {
          tenantId: tenant.id, examId: exam.id, type: "SINGLE_CHOICE", prompt: "What is the SI unit of acceleration?", marks: 1, position: 0,
          options: { create: [
            { text: "m/s", isCorrect: false, position: 0 }, { text: "m/s²", isCorrect: true, position: 1 }, { text: "N", isCorrect: false, position: 2 },
          ] },
        },
      });
      await tx.question.create({
        data: {
          tenantId: tenant.id, examId: exam.id, type: "TRUE_FALSE", prompt: "A body moving at constant speed in a circle is accelerating.", marks: 1, position: 1,
          options: { create: [{ text: "True", isCorrect: true, position: 0 }, { text: "False", isCorrect: false, position: 1 }] },
        },
      });
      await tx.question.create({
        data: {
          tenantId: tenant.id, examId: exam.id, type: "LONG_ANSWER", prompt: "Explain the difference between speed and velocity, with an example.", marks: 3, position: 2,
          modelAnswer: "Speed is scalar (magnitude only); velocity is a vector (magnitude and direction).",
        },
      });
    }, { timeout: 30_000 });
  }
  console.log("Seeded: sign in with demo.owner@example.com (magic link) → /p/demo-coaching");
}

main().finally(() => db.$disconnect());
