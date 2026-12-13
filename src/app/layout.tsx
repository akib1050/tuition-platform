import type { Metadata } from "next";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource/hind-siliguri/400.css";
import "@fontsource/hind-siliguri/500.css";
import "@fontsource/hind-siliguri/600.css";
import "@fontsource/hind-siliguri/700.css";
import "./globals.css";
import { getLocale, getTheme } from "@/lib/i18n/server";
import { LocaleProvider } from "@/lib/i18n/client";

export const metadata: Metadata = {
  title: { default: "TuitionHub", template: "%s · TuitionHub" },
  description: "Run your tuition or coaching centre online: students, attendance, exams and results.",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const [locale, theme] = await Promise.all([getLocale(), getTheme()]);
  // theme "system" adds no class: the CSS follows the device's light/dark setting.
  return (
    <html lang={locale} className={`h-full antialiased ${theme === "system" ? "" : theme}`} suppressHydrationWarning>
      <body className="flex min-h-full flex-col">
        <LocaleProvider locale={locale}>{children}</LocaleProvider>
      </body>
    </html>
  );
}
