import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { StudyBackdrop } from "@/components/study-backdrop";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Portal suspended" };

export default async function SuspendedPage() {
  const t = await getT();
  return (
    <>
      <SiteHeader />
      <main className="relative isolate flex flex-1 items-center justify-center overflow-hidden px-4">
        <StudyBackdrop variant="quiet" margin={false} />
        <div className="card max-w-md text-center">
          <h1 className="text-lg font-semibold">{t("This portal is temporarily unavailable")}</h1>
          <p className="mt-2 text-sm text-slate-600">{t("The portal has been suspended. If you own it, please contact TuitionHub support to reactivate it.")}</p>
          <Link href="/portals" className="btn-secondary mt-6">{t("Back to my portals")}</Link>
        </div>
      </main>
    </>
  );
}
