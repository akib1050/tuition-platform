"use client";

import { createContext, useContext, useMemo } from "react";
import type { Locale } from "./config";
import { makeT } from "./translate";

const LocaleContext = createContext<Locale>("en");

export function LocaleProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  return useContext(LocaleContext);
}

/** Translator for client components: `const t = useT();` */
export function useT() {
  const locale = useContext(LocaleContext);
  return useMemo(() => makeT(locale), [locale]);
}

/** Translate a string where no `t` is in scope; works inside server and client components. */
export function T({ children, params }: { children: string | undefined | null; params?: Record<string, string | number> }) {
  const t = useT();
  return <>{t(children, params)}</>;
}
