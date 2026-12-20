import { SiteHeader } from "@/components/site-header";
import { TenantNav } from "@/components/tenant-nav";
import Link from "next/link";
import { db } from "@/lib/db";
import { unreadCount } from "@/server/services/notifications";
import { brandStyle } from "@/lib/brand";
import { requireTenant } from "@/lib/auth/guards";
import { PortalBackdrop } from "@/components/portal-backdrop";
import { getT } from "@/lib/i18n/server";

export default async function TenantLayout(props: LayoutProps<"/p/[slug]">) {
  const { slug } = await props.params;
  const ctx = await requireTenant(slug);
  const t = await getT();
  const role = ctx.membership.role;
  const unread = await unreadCount(db, ctx);
  const base = `/p/${ctx.tenant.slug}`;
  const nav =
    role === "STUDENT"
      ? [
          { href: base, label: "My classes", exact: true },
          { href: `${base}/exams`, label: "Exams" },
          { href: `${base}/results`, label: "Results" },
          { href: `${base}/attendance`, label: "Attendance" },
          { href: `${base}/profile`, label: "My profile" },
        ]
      : [
          { href: base, label: "Dashboard", exact: true },
          { href: `${base}/students`, label: "Students" },
          { href: `${base}/classes`, label: "Classes" },
          { href: `${base}/attendance`, label: "Attendance" },
          { href: `${base}/exams`, label: "Exams" },
          { href: `${base}/subjects`, label: "Subjects" },
          { href: `${base}/profile`, label: "My profile" },
          ...(role === "OWNER"
            ? [{ href: `${base}/teachers`, label: "Teachers" }, { href: `${base}/settings`, label: "Settings" }]
            : []),
        ];

  return (
    // Brand colour applies to everything inside the portal (CSS variables inherit).
    <div style={brandStyle(ctx.tenant.brandColor)} className="brand-scope relative isolate flex min-h-full flex-1 flex-col">
      <PortalBackdrop />
      <SiteHeader
        actions={
          <Link href={`${base}/notifications`} className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            aria-label={unread ? t("Notifications, {n} unread", { n: unread }) : t("Notifications")}>
            <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
            </svg>
            {unread > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold text-white">
                {unread > 9 ? "9+" : unread}
              </span>
            )}
          </Link>
        }
      >
        <div className="flex min-w-0 items-center gap-2 border-l border-slate-200 pl-6">
          {ctx.tenant.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={ctx.tenant.logoUrl} alt="" className="h-7 w-7 rounded object-cover" />
          ) : (
            <span
              aria-hidden
              className="flex h-7 w-7 items-center justify-center rounded text-xs font-semibold text-white"
              style={{ backgroundColor: ctx.tenant.brandColor ?? "#2554e6" }}
            >
              {ctx.tenant.name.slice(0, 1).toUpperCase()}
            </span>
          )}
          <span className="truncate text-sm font-medium">{ctx.tenant.name}</span>
        </div>
      </SiteHeader>
      <div className="border-b border-slate-200 bg-surface/90 backdrop-blur">
        <TenantNav items={nav} />
      </div>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{props.children}</main>
    </div>
  );
}
