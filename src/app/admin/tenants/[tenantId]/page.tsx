import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import { SubmitButton } from "@/components/submit-button";
import { Badge, PageHeader } from "@/components/ui";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { AppError } from "@/server/errors";
import { getTenantForAdmin } from "@/server/services/platform-admin";
import { setTenantPlanAction, setTenantStatusAction } from "../../actions";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Portal · Platform admin" };

const PLANS = [
  { value: "TRIAL", label: "Trial" },
  { value: "ACTIVE", label: "Paid (active)" },
  { value: "PAST_DUE", label: "Payment overdue" },
  { value: "CANCELLED", label: "Cancelled" },
] as const;

export default async function AdminTenantPage(props: PageProps<"/admin/tenants/[tenantId]">) {
  const t = await getT();
  const actor = await requirePlatformAdmin();
  const { tenantId } = await props.params;
  const tn = await getTenantForAdmin(db, actor, tenantId).catch((e) => {
    if (e instanceof AppError && e.code === "NOT_FOUND") notFound();
    throw e;
  });
  const fmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });
  const counts = [
    ["Students", tn._count.studentProfiles], ["Classes", tn._count.classes], ["Exams", tn._count.exams],
    ["Exam attempts", tn._count.examSubmissions], ["Attendance days", tn._count.attendanceSessions], ["Members", tn._count.memberships],
    ["Join requests waiting", tn.pendingJoinRequests],
  ] as const;
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10">
        <PageHeader title={tn.name} back={{ href: "/admin", label: "Platform admin" }}
          description={<span className="inline-flex flex-wrap items-center gap-2"><Badge tone={tn.status === "ACTIVE" ? "green" : "red"}>{tn.status.toLowerCase()}</Badge>/p/{tn.slug} · {tn.country} · {tn.timeZone}{" "}{t("· plan")}{" "}{tn.subscriptionStatus.toLowerCase()}{" "}{t("· student sign-up")}{" "}{tn.allowJoinRequests ? "on" : "off"}</span>}
          actions={
            <form action={setTenantStatusAction}>
              <input type="hidden" name="tenantId" value={tn.id} />
              <input type="hidden" name="status" value={tn.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE"} />
              <SubmitButton className={tn.status === "ACTIVE" ? "btn-danger" : "btn-secondary"}>{tn.status === "ACTIVE" ? "Suspend portal" : "Reactivate portal"}</SubmitButton>
            </form>
          } />
        <div className="mb-6 grid gap-4 sm:grid-cols-4 lg:grid-cols-7">
          {counts.map(([k, v]) => <div key={k} className="card py-4"><p className="text-xs text-slate-500">{k}</p><p className="mt-1 text-xl font-semibold tabular-nums">{v}</p></div>)}
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="card text-sm">
            <h2 className="font-medium">{t("Staff")}</h2>
            <ul className="mt-3 space-y-1">
              {tn.memberships.map((m) => <li key={m.user.email}>{m.user.name ?? m.user.email} <span className="text-slate-500">· {m.user.email} · {m.role.toLowerCase()}</span></li>)}
            </ul>
            <p className="mt-4 text-slate-500">{t("Created")}{" "}{fmt.format(tn.createdAt)}{" "}{t("UTC · last activity")}{" "}{tn.lastActivity ? `${fmt.format(tn.lastActivity)} UTC` : "—"}</p>
            {tn.contactEmail && <p className="text-slate-500">{t("Contact:")}{" "}{tn.contactEmail}</p>}
            <form action={setTenantPlanAction} className="mt-4 flex flex-wrap items-end gap-2 border-t border-slate-100 pt-4">
              <input type="hidden" name="tenantId" value={tn.id} />
              <div className="space-y-1">
                <label htmlFor="plan" className="block font-medium">{t("Plan")}</label>
                <select id="plan" name="plan" defaultValue={tn.subscriptionStatus} className="input w-auto">
                  {PLANS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                </select>
              </div>
              <SubmitButton className="btn-secondary" pendingText="Saving…">{t("Save plan")}</SubmitButton>
              <p className="w-full text-xs text-slate-500">{t("Set by hand until online payments exist. It's a record only: nothing in the portal is limited by plan yet.")}</p>
            </form>
          </section>
          <section className="card text-sm">
            <h2 className="font-medium">{t("Recent activity")}{" "}<span className="font-normal text-slate-500">{t("(action types only)")}</span></h2>
            <ul className="mt-3 divide-y divide-slate-100">
              {tn.recent.map((r) => <li key={r.id} className="flex justify-between py-1.5"><code className="text-xs">{r.action}</code><span className="text-xs text-slate-500">{fmt.format(r.createdAt)}</span></li>)}
            </ul>
          </section>
        </div>
      </main>
    </>
  );
}
