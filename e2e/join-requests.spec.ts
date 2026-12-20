import { expect, test, type Browser } from "@playwright/test";
import { cuid, signInAs, sql, uid } from "./fixtures";

async function createPortal(browser: Browser, id: string) {
  const owner = await browser.newContext();
  await signInAs(owner, `join-owner-${id}@example.com`);
  const page = await owner.newPage();
  await page.goto("/onboarding");
  await page.getByLabel("Portal or institute name").fill(`Join ${id} Coaching`);
  await page.getByLabel("Your name, as students will see it").fill("Join Owner");
  await expect(page.getByText("✓ Available")).toBeVisible();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create portal" }).click();
  await expect(page).toHaveURL(/welcome=1/);
  const slug = `join-${id}-coaching`;
  const [tenant] = await sql<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug = $1`, [slug]);
  await sql(`INSERT INTO "Class" (id, "tenantId", name, "academicSession", "updatedAt") VALUES ($1, $2, 'HSC Physics', '2027', now())`, [cuid(), tenant.id]);
  return { page, slug };
}

test("a student asks to join, the owner approves, and the student gets in", async ({ browser }) => {
  const id = uid();
  const { page: owner, slug } = await createPortal(browser, id);

  // Closed until the owner turns it on.
  const student = await browser.newContext();
  await signInAs(student, `join-student-${id}@example.com`, { name: "Rafi Ahmed" });
  const sp = await student.newPage();
  await sp.goto(`/join/${slug}`);
  await expect(sp.getByText("This join link isn't active")).toBeVisible();

  await owner.goto(`/p/${slug}/settings`);
  await owner.getByLabel("Let students request to join").check();
  await owner.getByRole("button", { name: "Save sign-up setting" }).click();
  await expect(owner.getByText("Students can now request to join.")).toBeVisible();
  await expect(owner.getByLabel("Join link")).toHaveValue(new RegExp(`/join/${slug}$`));

  // The student asks; nothing opens until approval.
  await sp.goto(`/join/${slug}`);
  await sp.getByLabel("Your full name", { exact: true }).fill("Rafi Ahmed");
  await sp.getByLabel("Phone (optional)", { exact: true }).fill("01711111111");
  await sp.getByLabel("Message to your teacher (optional)").fill("HSC Physics please");
  await sp.getByRole("button", { name: "Send request" }).click();
  await expect(sp.getByRole("heading", { name: "Waiting for approval" })).toBeVisible();
  expect((await sp.goto(`/p/${slug}`))?.status()).toBe(404);

  // The owner approves and enrols in a class.
  await owner.goto(`/p/${slug}/students`);
  await owner.getByRole("link", { name: /Join requests/ }).click();
  await expect(owner.getByText("“HSC Physics please”")).toBeVisible();
  await owner.getByLabel("HSC Physics (2027)").check();
  await owner.getByRole("button", { name: "Approve" }).click();
  await expect(owner.getByText("Rafi Ahmed is now a student (S-0001).")).toBeVisible();

  await sp.goto(`/p/${slug}`);
  await expect(sp.getByText("Student ID S-0001")).toBeVisible();
  await expect(sp.getByText("HSC Physics", { exact: true }).first()).toBeVisible();
});

test("a rejected student sees the reason; another portal never sees the request", async ({ browser }) => {
  const id = uid();
  const { page: owner, slug } = await createPortal(browser, id);
  await owner.goto(`/p/${slug}/settings`);
  await owner.getByLabel("Let students request to join").check();
  await owner.getByRole("button", { name: "Save sign-up setting" }).click();
  await expect(owner.getByText("Students can now request to join.")).toBeVisible();

  const student = await browser.newContext();
  await signInAs(student, `join-rejected-${id}@example.com`);
  const sp = await student.newPage();
  await sp.goto(`/join/${slug}`);
  await sp.getByLabel("Your full name", { exact: true }).fill("Nadia Khan");
  await sp.getByRole("button", { name: "Send request" }).click();
  await expect(sp.getByRole("heading", { name: "Waiting for approval" })).toBeVisible();

  // An owner of a different portal can't see or reach it.
  const { page: other, slug: otherSlug } = await createPortal(browser, uid());
  await other.goto(`/p/${otherSlug}/students/requests`);
  await expect(other.getByText("No requests waiting")).toBeVisible();
  expect((await other.goto(`/p/${slug}/students/requests`))?.status()).toBe(404);

  await owner.goto(`/p/${slug}/students/requests`);
  await owner.getByText("Reject…").click();
  await owner.getByLabel("Reason (optional, shown to the student)").fill("This batch is full");
  await owner.getByRole("button", { name: "Reject request" }).click();
  await expect(owner.getByText("Request from Nadia Khan rejected.")).toBeVisible();

  await sp.goto(`/join/${slug}`);
  await expect(sp.getByText("This batch is full")).toBeVisible();
  await expect(sp.getByRole("button", { name: "Send request" })).toBeVisible();
});
