"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useT } from "@/lib/i18n/client";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useT();
  const digest = typeof error === "object" && error && "digest" in error ? String((error as { digest?: string }).digest) : undefined;
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-24">
      <div className="max-w-md text-center">
        <p className="text-sm font-medium text-red-600">{t("Something went wrong")}</p>
        <h1 className="mt-2 text-2xl font-semibold">{t("We couldn't load this page")}</h1>
        <p className="mt-2 text-sm text-slate-600">{t("Please try again. If it keeps happening, contact support and mention the reference below.")}</p>
        {digest && <p className="mt-3 font-mono text-xs text-slate-500">{t("Reference:")}{" "}{digest}</p>}
        <div className="mt-6 flex justify-center gap-2">
          <button type="button" onClick={() => retry()} className="btn-primary">{t("Try again")}</button>
          <Link href="/support" className="btn-secondary">{t("Contact support")}</Link>
        </div>
      </div>
    </main>
  );
}
