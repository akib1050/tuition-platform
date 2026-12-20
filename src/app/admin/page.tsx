import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { SubmitButton } from "@/components/submit-button";
import { Badge } from "@/components/ui";
import { SignupsChart } from "@/components/charts/signups-chart";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { getPlatformUsage, listSecurityEvents, listTenantsForAdmin } from "@/server/services/platform-admin";
import { findUserForAdmin } from "@/server/services/accounts";
import { setTenantStatusAction, setUserActiveAction } from "./actions";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Platform admin" };

export default async function AdminPage(props: PageProps<"/admin">) {
  const t = await getT();
  const actor = await requirePlatformAdmin();
  const sp = await props.searchParams;
  const email = typeof sp.email === "string" ? sp.email.slice(0, 200) : "";
  const [usage, tenants, events, found] = await Promise.all([
    getPlatformUsage(db, actor), listTenantsForAdmin(db, actor), listSecurityEvents(db, actor),
    email ? findUserForAdmin(db, actor, email) : Promise.resolve(null),
  ]);
  const fmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" });
  const fmtTime = new Intl.DateTimeFormat("en-GB", { dateStyle: "short", timeStyle: "short" });
  const stats = [
    ["Portals", usage.tenants, `${usage.newTenants30} new in 30 days`],
    ["Active portals", usage.activeTenants30, "any activity in 30 days"],
    ["Users", usage.users, `${usage.students} active students`],
    ["Exams (30 days)", usage.exams30, `${usage.submissions30} attempts`],
    ["Attendance marks (30 days)", usage.attendance30, ""],
    ["Join requests (30 days)", usage.joinRequests30, "students asking to join"],
  ] as const;

  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-8 px-4 py-10">
        <div>
          <h1 className="text-2xl font-semibold">{t("Platform admin")}</h1>
          <p className="mt-1 text-sm text-slate-600">{t("Operational view: counts and owner contacts only. Students' academic records are never shown here.")}</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {stats.map(([label, value, sub]) => (
            <div key={label} className="card py-4">
              <p className="text-sm text-slate-500">{label}</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
              {sub && <p className="text-xs text-slate-500">{sub}</p>}
            </div>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <section className="card lg:col-span-2">
            <h2 className="font-medium">{t("New portals per week")}</h2>
            {usage.signupsByWeek.length ? <SignupsChart data={usage.signupsByWeek} /> : <p className="mt-3 text-sm text-slate-500">{t("No sign-ups in the last 12 weeks.")}</p>}
          </section>
          <section className="card space-y-3">
            <h2 className="font-medium">{t("Find an account")}</h2>
            <form className="flex gap-2" role="search">
              <label htmlFor="email" className="sr-only">{t("Email")}</label>
              <input id="email" name="email" type="email" defaultValue={email} placeholder={t("name@example.com")} className="input" />
              <button className="btn-secondary">{t("Find")}</button>
            </form>
            {email && !found && <p className="text-sm text-slate-500">{t("No account with that email.")}</p>}
            {found && (
              <div className="space-y-2 rounded-lg bg-slate-50 p-3 text-sm">
                <p className="font-medium">{found.name ?? found.email}</p>
                <p className="text-xs text-slate-600">{found.email}{" "}{t("· joined")}{" "}{fmt.format(found.createdAt)} · {found._count.sessions}{" "}{t("active session(s)")}</p>
                <p className="flex flex-wrap gap-1">
                  {found.isActive ? <Badge tone="green">{t("Active")}</Badge> : <Badge tone="red">{t("Deactivated")}</Badge>}
                  {found.isPlatformAdmin && <Badge tone="blue">{t("Platform admin")}</Badge>}
                </p>
                <ul className="text-xs text-slate-600">
                  {found.memberships.map((m) => <li key={m.tenant.id}>{m.role.toLowerCase()}{" "}{t("at")}{" "}{m.tenant.name} (/p/{m.tenant.slug}){m.status !== "ACTIVE" && ` · ${m.status.toLowerCase()}`}</li>)}
                </ul>
                {found.id !== actor.userId && (
                  <form action={setUserActiveAction}>
                    <input type="hidden" name="userId" value={found.id} />
                    <input type="hidden" name="active" value={found.isActive ? "false" : "true"} />
                    <SubmitButton className={found.isActive ? "btn-danger btn-sm" : "btn-secondary btn-sm"}>
                      {found.isActive ? "Deactivate & sign out" : "Reactivate account"}
                    </SubmitButton>
                  </form>
                )}
              </div>
            )}
          </section>
        </div>

        <section className="card overflow-x-auto p-0">
          <h2 className="border-b border-slate-200 px-4 py-3 font-medium">{t("Portals")}</h2>
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr><th className="px-4 py-3">{t("Portal")}</th><th className="px-4 py-3">{t("Owner")}</th><th className="px-4 py-3">{t("Members")}</th><th className="px-4 py-3">{t("Plan")}</th><th className="px-4 py-3">{t("Created")}</th><th className="px-4 py-3">{t("Status")}</th><th className="px-4 py-3"><span className="sr-only">{t("Actions")}</span></th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tenants.length === 0 && <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-500">{t("No portals yet.")}</td></tr>}
              {tenants.map((t) => (
                <tr key={t.id}>
                  <td className="px-4 py-3"><Link href={`/admin/tenants/${t.id}`} className="font-medium hover:text-brand-ink">{t.name}</Link><p className="text-xs text-slate-500">/p/{t.slug}</p></td>
                  <td className="px-4 py-3">{t.owner?.email ?? "—"}</td>
                  <td className="px-4 py-3 tabular-nums">{t.memberCount}</td>
                  <td className="px-4 py-3">{t.subscriptionStatus.toLowerCase()}</td>
                  <td className="px-4 py-3">{fmt.format(t.createdAt)}</td>
                  <td className="px-4 py-3"><Badge tone={t.status === "ACTIVE" ? "green" : "red"}>{t.status.toLowerCase()}</Badge></td>
                  <td className="px-4 py-3 text-right">
                    <form action={setTenantStatusAction}>
                      <input type="hidden" name="tenantId" value={t.id} />
                      <input type="hidden" name="status" value={t.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE"} />
                      <SubmitButton className={t.status === "ACTIVE" ? "btn-danger btn-sm" : "btn-secondary btn-sm"}>{t.status === "ACTIVE" ? "Suspend" : "Reactivate"}</SubmitButton>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="card">
          <h2 className="font-medium">{t("Security events")}</h2>
          {events.length === 0 ? <p className="mt-3 text-sm text-slate-500">{t("Nothing recorded yet.")}</p> : (
            <ul className="mt-3 divide-y divide-slate-100 text-sm">
              {events.map((e) => (
                <li key={e.id} className="flex flex-wrap justify-between gap-2 py-2">
                  <span><code className="text-xs">{e.action}</code>{e.tenant && <span className="text-slate-500"> · {e.tenant.name}</span>}{e.actor?.email && <span className="text-slate-500">{" "}{t("· by")}{" "}{e.actor.email}</span>}</span>
                  <span className="text-xs text-slate-500">{fmtTime.format(e.createdAt)}{" "}{t("UTC")}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </>
  );
}
