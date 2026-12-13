"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Languages, Monitor, Moon, Sun } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { LOCALE_COOKIE, THEME_COOKIE, type Locale, type ThemeChoice } from "@/lib/i18n/config";

const YEAR = 60 * 60 * 24 * 365;
const setCookie = (name: string, value: string) => {
  document.cookie = `${name}=${value}; path=/; max-age=${YEAR}; samesite=lax`;
};

/** Theme (light / dark / follow device) and language (English / বাংলা), remembered on this device. */
export function PreferencesMenu({ theme: initialTheme, locale }: { theme: ThemeChoice; locale: Locale }) {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState(initialTheme);
  const [pending, start] = useTransition();
  const ref = useRef<HTMLDivElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  function chooseTheme(next: ThemeChoice) {
    setTheme(next);
    setCookie(THEME_COOKIE, next);
    const html = document.documentElement;
    html.classList.remove("light", "dark");
    if (next !== "system") html.classList.add(next);
  }

  function chooseLocale(next: Locale) {
    if (next === locale) return;
    setCookie(LOCALE_COOKIE, next);
    document.documentElement.setAttribute("lang", next);
    start(() => router.refresh());
  }

  const ThemeIcon = theme === "dark" ? Moon : theme === "light" ? Sun : Monitor;
  const themes: { value: ThemeChoice; label: string; Icon: typeof Sun }[] = [
    { value: "light", label: t("Light"), Icon: Sun },
    { value: "dark", label: t("Dark"), Icon: Moon },
    { value: "system", label: t("Device"), Icon: Monitor },
  ];
  const langs: { value: Locale; label: string }[] = [
    { value: "en", label: "English" },
    { value: "bn", label: "বাংলা" },
  ];

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        className="btn-ghost btn-sm gap-1.5 px-2"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={t("Display and language")}
        onClick={() => setOpen((o) => !o)}
      >
        <ThemeIcon />
        <span className="text-xs font-semibold">{locale === "bn" ? "বাং" : "EN"}</span>
      </button>

      {open && (
        <div id={panelId} className="absolute right-0 z-50 mt-2 w-64 rounded-xl border border-slate-200 bg-surface p-3 shadow-xl">
          <p className="px-1 text-xs font-medium text-slate-500">{t("Appearance")}</p>
          <div role="radiogroup" aria-label={t("Appearance")} className="mt-1.5 grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
            {themes.map(({ value, label, Icon }) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={theme === value}
                onClick={() => chooseTheme(value)}
                className={`flex flex-col items-center gap-1 rounded-md px-1 py-2 text-xs transition ${
                  theme === value ? "bg-surface font-medium text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Icon size={16} aria-hidden />
                {label}
              </button>
            ))}
          </div>

          <p className="mt-4 flex items-center gap-1.5 px-1 text-xs font-medium text-slate-500">
            <Languages size={13} aria-hidden />
            {t("Language")}
          </p>
          <ul role="radiogroup" aria-label={t("Language")} className="mt-1.5 space-y-0.5">
            {langs.map(({ value, label }) => (
              <li key={value}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={locale === value}
                  lang={value}
                  disabled={pending}
                  onClick={() => chooseLocale(value)}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-sm transition ${
                    locale === value ? "bg-brand-50 font-medium text-brand-ink" : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {label}
                  {locale === value && <Check size={15} aria-hidden />}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
