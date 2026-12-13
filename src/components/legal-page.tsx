import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { getT } from "@/lib/i18n/server";

export const LEGAL_UPDATED = "13 December 2026";

export async function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  const t = await getT();
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-12">
        <p className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <strong>{t("Draft for review.")}</strong>{" "}{t("This template must be reviewed by a qualified lawyer for each country you operate in before public launch.")}</p>
        <h1 className="text-3xl font-semibold">{title}</h1>
        <p className="mt-1 text-sm text-slate-500">{t("Last updated")}{" "}{LEGAL_UPDATED}</p>
        <div className="prose-legal mt-8 space-y-6 text-[15px] leading-7 text-slate-700 [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-slate-900 [&_li]:ml-5 [&_li]:list-disc">
          {children}
        </div>
      </main>
      <SiteFooter />
    </>
  );
}

export const supportEmail = () => process.env.SUPPORT_EMAIL || "support@example.com";
