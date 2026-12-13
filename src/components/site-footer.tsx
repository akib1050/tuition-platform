import Link from "next/link";
import { getT } from "@/lib/i18n/server";

export async function SiteFooter({ inset = false }: { inset?: boolean }) {
  const t = await getT();
  return (
    <footer className="mt-auto border-t border-slate-200 bg-surface py-6 text-xs text-slate-500">
      <div className={`mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 ${inset ? "px-6 sm:pl-24" : "px-4"}`}>
        <span>© {new Date().getFullYear()} TuitionHub</span>
        <nav aria-label={t("Legal")} className="flex gap-4">
          <Link href="/terms" className="hover:text-slate-800">{t("Terms")}</Link>
          <Link href="/privacy" className="hover:text-slate-800">{t("Privacy")}</Link>
          <Link href="/support" className="hover:text-slate-800">{t("Support")}</Link>
        </nav>
      </div>
    </footer>
  );
}
