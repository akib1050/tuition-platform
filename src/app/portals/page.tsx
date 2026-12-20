import Link from "next/link";
import { redirect } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import { requireUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { listPortalsForUser } from "@/server/services/tenants";
import { listMyPendingJoinRequests } from "@/server/services/join-requests";
import { Plus } from "lucide-react";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "My portals" };

const ROLE_LABEL = { OWNER: "Owner", TEACHER: "Teacher", STUDENT: "Student" } as const;

export default async function PortalsPage() {
  const t = await getT();
  const user = await requireUser("/portals");
  const portals = await listPortalsForUser(db, user.id);
  if (portals.length === 0) {
    // A student waiting on a join request has no portal yet: show them their request, not the teacher wizard.
    const [waiting] = await listMyPendingJoinRequests(db, user.id);
    redirect(waiting ? `/join/${waiting.tenant.slug}` : "/onboarding");
  }
  if (portals.length === 1 && portals[0].status === "ACTIVE") redirect(`/p/${portals[0].slug}`);

  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
        <div className="mb-6 flex items-center justify-between">
          <h1 className="text-2xl font-semibold">{t("My portals")}</h1>
          <Link href="/onboarding" className="btn-secondary">
            <Plus />{t("Create another portal")}</Link>
        </div>
        <ul className="space-y-3">
          {portals.map((p) => (
            <li key={p.id}>
              <Link href={`/p/${p.slug}`} className="card flex items-center justify-between transition hover:border-brand-500">
                <div>
                  <p className="font-medium">{p.name}</p>
                  <p className="text-sm text-slate-500">/p/{p.slug}</p>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  {p.status !== "ACTIVE" && <span className="rounded-full bg-red-50 px-2 py-1 text-red-700">{t("Suspended")}</span>}
                  <span className="rounded-full bg-slate-100 px-2 py-1 text-slate-700">{t(ROLE_LABEL[p.role])}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
