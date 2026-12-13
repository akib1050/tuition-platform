import Link from "next/link";
import { LogIn, LogOut, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/logo";
import { signOut } from "@/lib/auth";
import { getCurrentUser } from "@/lib/auth/guards";
import { getLocale, getT, getTheme } from "@/lib/i18n/server";
import { PreferencesMenu } from "@/components/preferences-menu";

export async function SiteHeader({ children, actions, inset = false }: { children?: React.ReactNode; actions?: React.ReactNode; inset?: boolean }) {
  const t = await getT();
  const [user, theme, locale] = await Promise.all([getCurrentUser(), getTheme(), getLocale()]);
  const prefs = <PreferencesMenu theme={theme} locale={locale} />;
  return (
    <header className="border-b border-slate-200 bg-surface">
      <div className={`mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 ${inset ? "px-6 sm:pl-24" : "px-4"}`}>
        <div className="flex min-w-0 items-center gap-3 sm:gap-6">
          <Link href={user ? "/portals" : "/"} className="shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-600" aria-label={t("TuitionHub home")}>
            <Logo compact={Boolean(children)} />
          </Link>
          {children}
        </div>
        {user ? (
          <div className="flex items-center gap-1.5 sm:gap-3">
            {actions}
            {prefs}
            {user.isPlatformAdmin && (
              <Link href="/admin" className="btn-ghost btn-sm hidden sm:inline-flex">
                <ShieldCheck />{t("Platform admin")}</Link>
            )}
            <span className="hidden max-w-48 truncate text-sm text-slate-500 lg:inline">{user.email}</span>
            <form
              action={async () => {
                "use server";
                await signOut({ redirectTo: "/" });
              }}
            >
              <button type="submit" className="btn-secondary btn-sm" aria-label={t("Sign out")}>
                <LogOut /><span className="hidden sm:inline">{t("Sign out")}</span></button>
            </form>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 sm:gap-3">
            {prefs}
            <Link href="/signin" className="btn-primary btn-sm">
              <LogIn />{t("Sign in")}</Link>
          </div>
        )}
      </div>
    </header>
  );
}
