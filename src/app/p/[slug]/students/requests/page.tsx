import Link from "next/link";
import { Badge, EmptyState, Notice, PageHeader, formatDate } from "@/components/ui";
import { requireTenantRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { listClasses } from "@/server/services/classes";
import { listJoinRequests } from "@/server/services/join-requests";
import { getT } from "@/lib/i18n/server";
import { approveJoinRequestAction, rejectJoinRequestAction } from "./actions";
import { RequestCard } from "./request-card";

export const metadata = { title: "Join requests" };

export default async function JoinRequestsPage(props: PageProps<"/p/[slug]/students/requests">) {
  const t = await getT();
  const { slug } = await props.params;
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  const [{ pending, recent }, classes, tenant] = await Promise.all([
    listJoinRequests(db, ctx),
    listClasses(db, ctx),
    db.tenant.findUniqueOrThrow({ where: { id: ctx.tenant.id }, select: { allowJoinRequests: true } }),
  ]);
  const studentsBase = `/p/${slug}/students`;
  const tz = ctx.tenant.timeZone;
  // Outcome of the last decision, looked up among this portal's own recent decisions.
  const sp = await props.searchParams;
  const approved = typeof sp.approved === "string" ? recent.find((r) => r.student?.id === sp.approved) : undefined;
  const rejected = typeof sp.rejected === "string" ? recent.find((r) => r.id === sp.rejected && r.status === "REJECTED") : undefined;
  const classOptions = classes.map((c) => ({ id: c.id, label: c.academicSession ? `${c.name} (${c.academicSession})` : c.name }));

  return (
    <>
      <PageHeader
        title={t("Join requests")}
        back={{ href: studentsBase, label: "Students" }}
        description={pending.length ? t("{n} waiting for approval", { n: pending.length }) : t("Nobody is waiting.")}
      />

      {approved?.student && (
        <div className="mb-4">
          <Notice>
            {t("{name} is now a student ({code}).", { name: approved.fullName, code: approved.student.studentCode })}{" "}
            <Link href={`${studentsBase}/${approved.student.id}`} className="link">{t("Open student")}</Link>
          </Notice>
        </div>
      )}
      {rejected && <div className="mb-4"><Notice tone="amber">{t("Request from {name} rejected.", { name: rejected.fullName })}</Notice></div>}

      {!tenant.allowJoinRequests && (
        <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {t("Students can't send new requests right now.")}{" "}
          {ctx.membership.role === "OWNER"
            ? <Link href={`/p/${slug}/settings`} className="link">{t("Turn on student sign-up in Settings.")}</Link>
            : t("The portal owner can turn on student sign-up in Settings.")}
        </p>
      )}

      {pending.length === 0 ? (
        <EmptyState title={t("No requests waiting")} body={t("When a student asks to join with your join link, their request appears here.")} />
      ) : (
        <ul className="space-y-4">
          {pending.map((r) => (
            <RequestCard
              key={r.id}
              request={{
                id: r.id, fullName: r.fullName, email: r.email, phone: r.phone, guardianName: r.guardianName,
                guardianPhone: r.guardianPhone, message: r.message, requestedOn: formatDate(r.createdAt, tz),
                matches: r.matches.map((m) => ({ id: m.id, studentCode: m.studentCode, fullName: m.fullName })),
              }}
              classes={classOptions}
              approve={approveJoinRequestAction.bind(null, slug, r.id)}
              reject={rejectJoinRequestAction.bind(null, slug, r.id)}
            />
          ))}
        </ul>
      )}

      {recent.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 font-medium">{t("Recently decided")}</h2>
          <div className="card overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">{t("Student")}</th>
                  <th className="px-4 py-3">{t("Decision")}</th>
                  <th className="px-4 py-3">{t("Date")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recent.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3">
                      {r.student
                        ? <Link href={`${studentsBase}/${r.student.id}`} className="font-medium hover:text-brand-ink">{r.fullName}</Link>
                        : <span className="font-medium">{r.fullName}</span>}
                      <p className="text-xs text-slate-500">{r.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={r.status === "APPROVED" ? "green" : "slate"}>{t(r.status === "APPROVED" ? "Approved" : "Rejected")}</Badge>
                      {r.rejectionReason && <p className="mt-1 text-xs text-slate-500">{r.rejectionReason}</p>}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{formatDate(r.decidedAt, tz)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
