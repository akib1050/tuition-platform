import "dotenv/config";
import { createPrismaClient } from "@/lib/db";

export const testDb = createPrismaClient(process.env.TEST_DATABASE_URL);

export async function resetDb() {
  await testDb.$executeRawUnsafe(
    `TRUNCATE "RateLimit", "AuditLog", "Notification", "JoinRequest", "Result", "Answer", "ExamSubmission", "QuestionOption", "Question", "Exam", "AttendanceRecordChange", "AttendanceRecord", "AttendanceSession", "Invitation", "Enrollment", "ClassTeacher", "ClassSubject", "Class", "Subject", "StudentProfile", "TeacherProfile", "Membership", "Tenant", "Session", "Account", "VerificationToken", "User" CASCADE`,
  );
}

let n = 0;
export async function makeUser(overrides: { isPlatformAdmin?: boolean; isActive?: boolean } = {}) {
  n += 1;
  return testDb.user.create({
    data: { email: `user${n}-${Date.now()}@example.com`, name: `User ${n}`, ...overrides },
  });
}

export const validTenantInput = (slug: string) => ({
  name: `Portal ${slug}`,
  slug,
  ownerDisplayName: "Owner Name",
  contactEmail: "",
  country: "BD",
  timeZone: "Asia/Dhaka",
  language: "en" as const,
  acceptTerms: true as const,
});

export async function makeUserWithEmail(email: string) {
  return testDb.user.create({ data: { email, name: email.split("@")[0] } });
}
