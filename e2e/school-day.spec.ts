import { expect, test } from "@playwright/test";
import { cuid, dhakaLocal, signInAs, sql, uid } from "./fixtures";

/**
 * The core loop across roles: owner sets up a class and a student, takes attendance,
 * publishes an exam; the student takes it; the owner marks and publishes the result;
 * the student is notified and sees it.
 */
test("class → attendance → exam → result → notification", async ({ browser }) => {
  test.setTimeout(120_000);
  const id = uid();
  const slug = `school-${id}`;
  const ownerCtx = await browser.newContext();
  await signInAs(ownerCtx, `teacher-${id}@example.com`);
  const t = await ownerCtx.newPage();

  // Portal
  await t.goto("/onboarding");
  await t.getByLabel("Portal or institute name").fill(`School ${id}`);
  await t.getByLabel("Your name, as students will see it").fill("Ms Rahman");
  await expect(t.getByText("✓ Available")).toBeVisible();
  await t.getByRole("checkbox").check();
  await t.getByRole("button", { name: "Create portal" }).click();
  await expect(t).toHaveURL(new RegExp(`/p/${slug}`));

  // Class + student
  await t.goto(`/p/${slug}/classes/new`);
  await t.getByLabel("Class or batch name").fill("Batch A");
  await t.getByRole("button", { name: "Create class" }).click();
  await expect(t.getByText("Class created.")).toBeVisible();
  const classUrl = t.url().split("?")[0];
  await t.goto(`/p/${slug}/students/new`);
  await t.getByLabel("Full name").fill("Sadia Islam");
  await t.getByLabel("Email", { exact: true }).fill(`sadia-${id}@example.com`);
  await t.getByRole("button", { name: "Save student" }).click();
  await expect(t.getByText("Student added.")).toBeVisible();
  await t.goto(classUrl);
  await t.getByLabel("Sadia Islam").check();
  await t.getByRole("button", { name: "Enrol selected" }).click();
  await expect(t.getByText("Enrolled 1 student.")).toBeVisible();

  // Student account: the invitation flow is covered by integration tests; here we link directly.
  const studentCtx = await browser.newContext();
  const studentUser = await signInAs(studentCtx, `sadia-${id}@example.com`);
  const [tenant] = await sql<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug = $1`, [slug]);
  await sql(`INSERT INTO "Membership" (id, "tenantId", "userId", role, status, "updatedAt") VALUES ($1, $2, $3, 'STUDENT', 'ACTIVE', now())`, [cuid(), tenant.id, studentUser.id]);
  await sql(`UPDATE "StudentProfile" SET "userId" = $1 WHERE "tenantId" = $2 AND "fullName" = 'Sadia Islam'`, [studentUser.id, tenant.id]);

  // Attendance
  await t.goto(`/p/${slug}/attendance/take`);
  await t.getByRole("button", { name: "All present" }).click();
  await t.getByRole("button", { name: "Save attendance" }).click();
  await expect(t.getByText("Saved — 1 marked")).toBeVisible();

  // Exam
  await t.goto(`/p/${slug}/exams/new`);
  await t.getByLabel("Exam title").fill("Quick quiz");
  await t.getByLabel("Class", { exact: true }).selectOption({ label: "Batch A" });
  await t.getByLabel("Opens at").fill(dhakaLocal(-5));
  await t.getByLabel("Closes at").fill(dhakaLocal(60));
  await t.getByLabel("Time allowed (minutes)").fill("10");
  await t.getByRole("button", { name: "Create exam and add questions" }).click();
  await expect(t.getByText("Exam created as a draft")).toBeVisible();
  const examUrl = t.url().split("?")[0];
  const examId = examUrl.split("/").pop()!;
  const add = t.locator("section", { hasText: "Add a question" });
  await add.getByLabel("Question type").selectOption("TRUE_FALSE");
  await add.getByLabel("Statement").fill("Water boils at 100 °C at sea level.");
  await add.getByLabel("True").check();
  await add.getByRole("button", { name: "Add question" }).click();
  await expect(t.getByText("Water boils at 100 °C")).toBeVisible();
  await add.getByLabel("Question type").selectOption("SHORT_ANSWER");
  await add.getByLabel("Question", { exact: true }).fill("Name a noble gas.");
  await add.getByRole("button", { name: "Add question" }).click();
  await expect(t.getByText("Name a noble gas.")).toBeVisible();
  await t.getByRole("button", { name: "Publish exam" }).click();
  await expect(t.getByText("Open now").first()).toBeVisible();

  // Student takes it
  const s = await studentCtx.newPage();
  await s.goto(`/p/${slug}`);
  await expect(s.getByLabel(/Notifications, 1 unread/)).toBeVisible();
  await s.goto(`/p/${slug}/exams/${examId}`);
  await s.getByRole("button", { name: "Start exam" }).click();
  await expect(s.getByRole("timer")).toBeVisible();
  await s.getByText("True", { exact: true }).click();
  await s.getByLabel("Answer to question 2").fill("Neon");
  await s.getByRole("button", { name: "Submit exam" }).click();
  await s.getByRole("button", { name: "Yes, submit" }).click();
  await expect(s.getByText("Your answers have been submitted")).toBeVisible();

  // Owner marks; exam window is closed in the DB to avoid waiting for real time.
  await sql(`UPDATE "Exam" SET "endsAt" = now() - interval '1 second' WHERE id = $1`, [examId]);
  await t.goto(`${examUrl}/results`);
  await t.getByRole("link", { name: "Mark" }).click();
  await t.locator("li", { hasText: "Name a noble gas." }).getByRole("spinbutton").fill("1");
  await t.getByRole("button", { name: "Save & finish" }).click();
  await expect(t.getByText("All submissions are marked")).toBeVisible();
  await t.getByRole("button", { name: /Publish 1 result/ }).click();
  await expect(t.getByText("Published 1 result")).toBeVisible();

  // Student sees result
  await s.goto(`/p/${slug}/notifications`);
  await s.getByRole("button", { name: /Your result for Quick quiz is ready/ }).click();
  await expect(s.getByText("Your score")).toBeVisible();
  await expect(s.getByText("100%")).toBeVisible();
});
