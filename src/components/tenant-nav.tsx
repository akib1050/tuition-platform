"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "@/lib/i18n/client";

export function TenantNav({ items }: { items: { href: string; label: string; exact?: boolean }[] }) {
  const t = useT();
  const pathname = usePathname();
  return (
    <nav aria-label={t("Portal")} className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4">
      {items.map((item) => {
        const active = item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`shrink-0 border-b-2 px-3 py-3 text-sm transition ${
              active ? "border-brand-600 font-medium text-slate-900" : "border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900"
            }`}
          >
            {t(item.label)}
          </Link>
        );
      })}
    </nav>
  );
}
