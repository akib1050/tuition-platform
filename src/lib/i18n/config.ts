export const LOCALES = ["en", "bn"] as const;
export type Locale = (typeof LOCALES)[number];
export const LOCALE_COOKIE = "lang";
export const THEME_COOKIE = "theme";
export type ThemeChoice = "light" | "dark" | "system";

export function parseLocale(v: string | undefined | null): Locale {
  return v === "bn" ? "bn" : "en";
}
export function parseTheme(v: string | undefined | null): ThemeChoice {
  return v === "light" || v === "dark" ? v : "system";
}
/** Intl locale for dates and numbers. Bangla text keeps Latin digits, as most BD apps do. */
export function intlLocale(locale: Locale) {
  return locale === "bn" ? "bn-BD-u-nu-latn" : "en-GB";
}
