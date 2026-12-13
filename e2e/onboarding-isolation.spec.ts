import { expect, test } from "@playwright/test";
import { signInAs, uid } from "./fixtures";

test("an owner creates a portal; another owner can't see it", async ({ browser }) => {
  const id = uid();
  const owner = await browser.newContext();
  await signInAs(owner, `owner-${id}@example.com`);
  const page = await owner.newPage();
  await page.goto("/onboarding");
  await page.getByLabel("Portal or institute name").fill(`Alpha ${id} Coaching`);
  await page.getByLabel("Your name, as students will see it").fill("Alpha Owner");
  await expect(page.getByText("✓ Available")).toBeVisible();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create portal" }).click();
  await expect(page).toHaveURL(new RegExp(`/p/alpha-${id}-coaching\\?welcome=1`));
  await expect(page.getByText("Your portal is ready")).toBeVisible();

  const other = await browser.newContext();
  await signInAs(other, `intruder-${id}@example.com`);
  const p2 = await other.newPage();
  for (const path of ["", "/students", "/settings", "/export"]) {
    const res = await p2.goto(`/p/alpha-${id}-coaching${path}`);
    expect(res?.status(), path).toBe(404);
  }
});

test("security headers are set", async ({ request }) => {
  const res = await request.get("/");
  const h = res.headers();
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(h["content-security-policy"]).not.toContain("unsafe-eval");
  expect(h["x-powered-by"]).toBeUndefined();
});

test("anonymous visitors are sent to a branded sign-in", async ({ browser, page }) => {
  const id = uid();
  const owner = await browser.newContext();
  await signInAs(owner, `brand-${id}@example.com`);
  const op = await owner.newPage();
  await op.goto("/onboarding");
  await op.getByLabel("Portal or institute name").fill(`Brand ${id} Academy`);
  await op.getByLabel("Your name, as students will see it").fill("Owner");
  await expect(op.getByText("✓ Available")).toBeVisible();
  await op.getByRole("checkbox").check();
  await op.getByRole("button", { name: "Create portal" }).click();
  await expect(op).toHaveURL(/welcome=1/);

  await page.goto(`/p/brand-${id}-academy`);
  await expect(page).toHaveURL(/\/signin\?callbackUrl=/);
  await expect(page.getByRole("heading", { name: `Sign in to Brand ${id} Academy` })).toBeVisible();
});
