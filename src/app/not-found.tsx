import Link from "next/link";
import { Home } from "lucide-react";
import { StudyBackdrop } from "@/components/study-backdrop";
import { getT } from "@/lib/i18n/server";

export default async function NotFound() {
  const t = await getT();
  return (
    <main className="relative isolate flex flex-1 items-center justify-center overflow-hidden px-4 py-24">
      <StudyBackdrop variant="quiet" margin={false} />
      <div className="text-center">
        <p className="text-sm font-medium text-brand-ink">404</p>
        <h1 className="mt-2 text-2xl font-semibold">{t("Page not found")}</h1>
        <p className="mt-2 text-sm text-slate-600">{t("It doesn't exist, or you don't have access to it.")}</p>
        <Link href="/portals" className="btn-secondary mt-6">
          <Home />{t("Go to my portals")}</Link>
      </div>
    </main>
  );
}
