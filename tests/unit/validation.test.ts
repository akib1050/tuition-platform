import { describe, expect, it } from "vitest";
import { slugSchema, suggestSlug, createTenantSchema, updateTenantSettingsSchema } from "@/lib/validation/tenant";
import { safeCallbackUrl } from "@/lib/safe-redirect";
import { hasPlatformAdminAccess, isAllowlistedAdmin } from "@/server/services/platform-admin";

describe("slug validation", () => {
  it.each(["rahman-coaching", "abc", "physics-101"])("accepts %s", (s) => {
    expect(slugSchema.safeParse(s).success).toBe(true);
  });
  it.each(["ab", "-abc", "abc-", "a--b", "has space", "UPPER_case", "admin", "api", "x".repeat(41)])("rejects %s", (s) => {
    const parsed = slugSchema.safeParse(s);
    // "UPPER_case" lowercases to "upper_case", still invalid because of the underscore
    expect(parsed.success).toBe(false);
  });
  it("normalises case", () => {
    expect(slugSchema.parse("My-Portal")).toBe("my-portal");
  });
  it("suggests a slug from a portal name", () => {
    expect(suggestSlug("Rahman's Science  Coaching!")).toBe("rahmans-science-coaching");
    expect(slugSchema.safeParse(suggestSlug("Rahman's Science Coaching")).success).toBe(true);
  });
});

describe("tenant form schemas", () => {
  it("requires terms acceptance", () => {
    const r = createTenantSchema.safeParse({
      name: "X Portal", slug: "x-portal", ownerDisplayName: "Owner", country: "BD",
      timeZone: "Asia/Dhaka", language: "en", acceptTerms: false,
    });
    expect(r.success).toBe(false);
  });
  it("rejects unknown time zones", () => {
    const r = updateTenantSettingsSchema.safeParse({ name: "Portal", country: "BD", timeZone: "Mars/Olympus", language: "en" });
    expect(r.success).toBe(false);
  });
  it("only accepts https logo links and hex colours", () => {
    const base = { name: "Portal", country: "BD", timeZone: "Asia/Dhaka", language: "en" as const };
    expect(updateTenantSettingsSchema.safeParse({ ...base, logoUrl: "javascript:alert(1)" }).success).toBe(false);
    expect(updateTenantSettingsSchema.safeParse({ ...base, logoUrl: "http://x.com/a.png" }).success).toBe(false);
    expect(updateTenantSettingsSchema.safeParse({ ...base, brandColor: "red" }).success).toBe(false);
    const ok = updateTenantSettingsSchema.parse({ ...base, logoUrl: "https://x.com/a.png", brandColor: "#AABBCC" });
    expect(ok.brandColor).toBe("#aabbcc");
  });
});

describe("safeCallbackUrl", () => {
  it.each([
    ["/p/abc", "/p/abc"],
    ["https://evil.com", "/portals"],
    ["//evil.com", "/portals"],
    ["/\\evil.com", "/portals"],
    [undefined, "/portals"],
  ])("%s → %s", (input, expected) => {
    expect(safeCallbackUrl(input)).toBe(expected);
  });
});

describe("platform admin allow-list", () => {
  it("matches case-insensitively", () => {
    expect(isAllowlistedAdmin("Owner@Example.com", "a@b.com, owner@example.com")).toBe(true);
    expect(isAllowlistedAdmin("other@example.com", "owner@example.com")).toBe(false);
    expect(isAllowlistedAdmin("owner@example.com", "")).toBe(false);
  });

  it("revokes access as soon as an admin is removed from the list", () => {
    const admin = { email: "owner@example.com", isPlatformAdmin: true };
    expect(hasPlatformAdminAccess(admin, "owner@example.com")).toBe(true);
    expect(hasPlatformAdminAccess(admin, "someone-else@example.com")).toBe(false);
    expect(hasPlatformAdminAccess(admin, "")).toBe(false);
    // Being listed alone isn't enough until sign-in has granted the flag.
    expect(hasPlatformAdminAccess({ email: "owner@example.com", isPlatformAdmin: false }, "owner@example.com")).toBe(false);
  });
});

import { brandStyle, contrastWithWhite } from "@/lib/brand";

describe("portal brand colours", () => {
  it("applies dark-enough colours and ignores ones that would make buttons unreadable", () => {
    expect(contrastWithWhite("#0f766e")).toBeGreaterThan(4.5);
    expect(brandStyle("#0f766e")).toMatchObject({ "--color-brand-600": "#0f766e" });
    expect(brandStyle("#fde047")).toBeUndefined(); // yellow: white text unreadable
    expect(brandStyle(null)).toBeUndefined();
    expect(brandStyle("red")).toBeUndefined();
  });
});
