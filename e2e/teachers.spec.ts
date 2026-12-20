import { expect, test } from "@playwright/test";
import { cuid, signInAs, sql, uid } from "./fixtures";

test("the owner invites a teacher, assigns a class, and can turn their access off", async ({ browser }) => {
  const id = uid();
  const ownerCtx = await browser.newContext();
  await signInAs(ownerCtx, `staff-owner-${id}@example.com`);
  const owner = await ownerCtx.newPage();
  await owner.goto("/onboarding");
  await owner.getByLabel("Portal or institute name").fill(`Staff ${id} Academy`);
  await owner.getByLabel("Your name, as students will see it").fill("Staff Owner");
  await expect(owner.getByText("✓ Available")).toBeVisible();
  await owner.getByRole("checkbox").check();
  await owner.getByRole("button", { name: "Create portal" }).click();
  await expect(owner).toHaveURL(/welcome=1/);
  const slug = `staff-${id}-academy`;
  const [tenant] = await sql<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug = $1`, [slug]);
  const classId = cuid();
  await sql(`INSERT INTO "Class" (id, "tenantId", name, "updatedAt") VALUES ($1, $2, 'SSC Maths', now())`, [classId, tenant.id]);

  // Invite. No email server in tests, so the link is shown to copy.
  const teacherEmail = `staff-teacher-${id}@example.com`;
  await owner.getByRole("navigation").first().getByRole("link", { name: "Teachers", exact: true }).click();
  await owner.getByLabel("Teacher's email").fill(teacherEmail);
  await owner.getByRole("button", { name: "Invite teacher" }).click();
  const link = await owner.getByLabel("Invitation link").inputValue();
  expect(link).toContain("/invite/");

  // The teacher accepts and gets staff pages, but not owner-only ones.
  const teacherCtx = await browser.newContext();
  await signInAs(teacherCtx, teacherEmail, { name: "Nusrat Jahan" });
  const teacher = await teacherCtx.newPage();
  await teacher.goto(new URL(link).pathname);
  await expect(teacher.getByText("as a teacher")).toBeVisible();
  await teacher.getByRole("button", { name: "Accept and join" }).click();
  await expect(teacher).toHaveURL(new RegExp(`/p/${slug}`));
  const nav = teacher.getByRole("navigation").first();
  await expect(nav.getByRole("link", { name: "Students", exact: true })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Settings", exact: true })).toHaveCount(0);
  expect((await teacher.goto(`/p/${slug}/teachers`))?.status()).toBe(404);
  expect((await teacher.goto(`/p/${slug}/settings`))?.status()).toBe(404);

  // The owner puts the teacher on a class.
  await owner.goto(`/p/${slug}/classes/${classId}`);
  await owner.getByLabel("Nusrat Jahan").check();
  await owner.getByRole("button", { name: "Save teachers" }).click();
  await expect(owner.getByText(/Teacher:.*Nusrat Jahan/)).toBeVisible();

  // Turning access off locks the teacher out straight away.
  await owner.goto(`/p/${slug}/teachers`);
  await owner.getByRole("button", { name: "Turn off access" }).click();
  await expect(owner.getByText("Access off")).toBeVisible();
  expect((await teacher.goto(`/p/${slug}`))?.status()).toBe(404);
});
