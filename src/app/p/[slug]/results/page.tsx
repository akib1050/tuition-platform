import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/ui";
import { requireTenantRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/dates";
import { formatMarks } from "@/lib/exams/marking";
import { listMyResults } from "@/server/services/results";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "My results" };

export default async function MyResultsPage(props: PageProps<"/p/[slug]/results">) {
  const t = await getT();
  const { slug } = await props.params;
  const ctx = await requireTenantRole(slug, "STUDENT");
  const results = await listMyResults(db, ctx);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t("My results")} description={t("Only you can see your results.")} />
      {results.length === 0 ? (
        <EmptyState title={t("No results yet")} body={t("When your teacher publishes exam results, they'll appear here.")} />
      ) : (
        <ul className="card divide-y divide-slate-100 p-0">
          {results.map((r) => {
            const e = r.submission.exam;
            return (
              <li key={e.id}>
                <Link href={`/p/${slug}/results/${e.id}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-slate-50">
                  <div>
                    <p className="font-medium">{e.title}</p>
                    <p className="text-sm text-slate-500">{e.class.name}{e.subject && ` · ${e.subject.name}`} · {formatDateTime(e.startsAt, ctx.tenant.timeZone, { dateStyle: "medium" })}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-semibold tabular-nums">{formatMarks(r.obtainedMarks)}<span className="text-sm font-normal text-slate-500"> / {formatMarks(r.totalMarks)}</span></p>
                    <p className="text-xs text-slate-600">
                      {r.percentage}%{r.passed === true && <span className="ml-1 text-green-700">{t("· Pass")}</span>}{r.passed === false && <span className="ml-1 text-red-700">{t("· Fail")}</span>}
                      {r.version > 1 && <span className="ml-1">{t("· updated")}</span>}
                    </p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
