import { z } from "zod";

export const RESERVED_SLUGS = new Set([
  "admin", "api", "app", "auth", "www", "p", "portal", "portals", "onboarding",
  "signin", "signup", "login", "logout", "settings", "help", "support", "static",
  "assets", "public", "new", "dashboard", "billing", "terms", "privacy", "tuitionhub",
]);

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Use at least 3 characters.")
  .max(40, "Use at most 40 characters.")
  .regex(SLUG_PATTERN, "Use lowercase letters, numbers and single hyphens (e.g. rahman-coaching).")
  .refine((s) => !RESERVED_SLUGS.has(s), "That address is reserved. Please choose another.");

/** Turn a portal name into a suggested slug. */
export function suggestSlug(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40)
    .replace(/-$/, "");
}

const supportedTimeZones = new Set(Intl.supportedValuesOf("timeZone"));

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : null));

export const timeZoneSchema = z
  .string()
  .refine((tz) => supportedTimeZones.has(tz) || tz === "UTC", "Choose a valid time zone.");

const portalDetails = {
  name: z.string().trim().min(2, "Enter your portal's name.").max(80),
  ownerDisplayName: z.string().trim().min(2, "Enter your name as students will see it.").max(80),
  contactEmail: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : null))
    .pipe(z.email("Enter a valid email.").nullable()),
  contactPhone: optionalText(30),
  country: z.string().trim().length(2, "Choose a country.").toUpperCase(),
  timeZone: timeZoneSchema,
  language: z.enum(["en", "bn"]),
  description: optionalText(500),
  address: optionalText(300),
};

export const createTenantSchema = z.object({
  ...portalDetails,
  slug: slugSchema,
  acceptTerms: z.literal(true, "You must accept the terms and privacy policy."),
});
export type CreateTenantInput = z.input<typeof createTenantSchema>;

export const brandColorSchema = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? v.toLowerCase() : null))
  .pipe(z.string().regex(/^#[0-9a-f]{6}$/, "Use a hex colour like #2563eb.").nullable());

export const updateTenantSettingsSchema = z.object({
  name: portalDetails.name,
  contactEmail: portalDetails.contactEmail,
  contactPhone: portalDetails.contactPhone,
  country: portalDetails.country,
  timeZone: portalDetails.timeZone,
  language: portalDetails.language,
  description: portalDetails.description,
  address: portalDetails.address,
  brandColor: brandColorSchema,
  logoUrl: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : null))
    .pipe(z.url({ protocol: /^https$/, message: "Use an https:// image link." }).nullable()),
});
export type UpdateTenantSettingsInput = z.input<typeof updateTenantSettingsSchema>;
