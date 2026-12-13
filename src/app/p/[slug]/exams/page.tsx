import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/ui";
import { AttemptBadge, ExamStateBadge, marksLabel } from "@/components/exam-ui";
import { requireTenant } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { formatDateTime, formatDuration } from "@/lib/dates";
import { listExams } from "@/server/services/exams";
import { listMyExams } from "@/server/services/exam-taking";
import type { TenantContext } from "@/server/services/tenant-access";
import { FilePlus2 } from "lucide-react";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Exams" };

export default async function ExamsPage(props: PageProps<"/p/[slug]/exams">) {
  const { slug } = await props.params;
  const ctx = await requireTenant(slug);
  return ctx.membership.role === "STUDENT" ? <MyExams ctx={ctx} /> : <StaffExams ctx={ctx} />;
}

async function StaffExams({ ctx }: { ctx: TenantContext }) {
  const t = await getT();
  const exams = await listExams(db, ctx);
  const base = `/p/${ctx.tenant.slug}/exams`;
  const tz = ctx.tenant.timeZone;
  const groups = [
    { title: "Open now", items: exams.filter((e) => e.state === "open") },
    { title: "Drafts", items: exams.filter((e) => e.state === "draft") },
    { title: "Scheduled", items: exams.filter((e) => e.state === "scheduled").reverse() },
    { title: "Past", items: exams.filter((e) => e.state === "ended" || e.state === "cancelled") },
  ].filter((g) => g.items.length);

  return (
    <>
      <PageHeader title={t("Exams")} actions={<Link href={`${base}/new`} className="btn-primary"><FilePlus2 />{t("New exam")}</Link>} />
      {exams.length === 0 ? (
        <EmptyState title={t("No exams yet")} body={t("Create an exam, add questions, then publish it to a class.")}
          action={<Link href={`${base}/new`} className="btn-primary">{t("Create your first exam")}</Link>} />
      ) : (
        <div className="space-y-8">
          {groups.map((g) => (
            <section key={g.title}>
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">{t(g.title)}</h2>
              <ul className="card divide-y divide-slate-100 p-0">
                {g.items.map((e) => (
                  <li key={e.id}>
                    <Link href={`${base}/${e.id}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-slate-50">
                      <div>
                        <p className="font-medium">{e.title}</p>
                        <p className="text-sm text-slate-500">
                          {e.class.name}{e.subject && ` · ${e.subject.name}`} · {formatDateTime(e.startsAt, tz)} · {formatDuration(e.durationMinutes)}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 text-sm text-slate-600">
                        <span>{e._count.questions} Q · {marksLabel(e.totalMarks)}</span>
                        {e.state !== "draft" && <span>{e._count.submissions}{" "}{t("started")}</span>}
                        <ExamStateBadge state={e.state} />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}

async function MyExams({ ctx }: { ctx: TenantContext }) {
  const t = await getT();
  const exams = await listMyExams(db, ctx);
  const base = `/p/${ctx.tenant.slug}/exams`;
  const tz = ctx.tenant.timeZone;
  const open = exams.filter((e) => e.state === "open");
  const upcoming = exams.filter((e) => e.state === "scheduled");
  const past = exams.filter((e) => e.state === "ended").reverse();
  const Item = ({ e }: { e: (typeof exams)[number] }) => (
    <li>
      <Link href={`${base}/${e.id}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-slate-50">
        <div>
          <p className="font-medium">{e.title}</p>
          <p className="text-sm text-slate-500">
            {e.class.name}{e.subject && ` · ${e.subject.name}`} · {formatDuration(e.durationMinutes)} · {marksLabel(e.totalMarks)}
          </p>
          <p className="text-xs text-slate-500">
            {e.state === "scheduled" ? `${t("Opens")} ${formatDateTime(e.startsAt, tz)}` : e.state === "open" ? `${t("Closes")} ${formatDateTime(e.endsAt, tz)}` : `Closed ${formatDateTime(e.endsAt, tz)}`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {e.state === "open" && e.mine === "NOT_STARTED" ? <span className="btn-primary btn-sm">{t("Start")}</span>
            : e.state === "open" && e.mine === "IN_PROGRESS" ? <span className="btn-primary btn-sm">{t("Continue")}</span>
            : e.state !== "scheduled" ? <AttemptBadge status={e.mine} /> : null}
        </div>
      </Link>
    </li>
  );
  return (
    <>
      <PageHeader title={t("My exams")} />
      {exams.length === 0 ? (
        <EmptyState title={t("No exams yet")} body={t("When your teacher schedules an exam for your class, it will appear here.")} />
      ) : (
        <div className="space-y-8">
          {[["Open now", open], ["Upcoming", upcoming], ["Past", past]].map(([title, items]) =>
            (items as typeof exams).length ? (
              <section key={title as string}>
                <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">{title as string}</h2>
                <ul className="card divide-y divide-slate-100 p-0">{(items as typeof exams).map((e) => <Item key={e.id} e={e} />)}</ul>
              </section>
            ) : null,
          )}
        </div>
      )}
    </>
  );
}
