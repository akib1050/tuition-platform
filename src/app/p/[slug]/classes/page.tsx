import Link from "next/link";
import { Badge, EmptyState, PageHeader, formatDate } from "@/components/ui";
import { requireTenantRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { listClasses } from "@/server/services/classes";
import { Plus } from "lucide-react";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Classes" };

export default async function ClassesPage(props: PageProps<"/p/[slug]/classes">) {
  const t = await getT();
  const { slug } = await props.params;
  const sp = await props.searchParams;
  const showArchived = sp.archived === "1";
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  const classes = await listClasses(db, ctx, { status: showArchived ? "ARCHIVED" : "ACTIVE" });
  const base = `/p/${slug}/classes`;

  return (
    <>
      <PageHeader title={showArchived ? t("Archived classes") : t("Classes & batches")}
        actions={
          <>
            <Link href={showArchived ? base : `${base}?archived=1`} className="btn-secondary">{showArchived ? t("Show active") : t("Show archived")}</Link>
            {!showArchived && <Link href={`${base}/new`} className="btn-primary"><Plus />{t("New class")}</Link>}
          </>
        } />
      {classes.length === 0 ? (
        showArchived ? <EmptyState title={t("No archived classes")} /> : (
          <EmptyState title={t("No classes yet")} body={t("Create a class or batch, add its subjects, then enrol students.")}
            action={<Link href={`${base}/new`} className="btn-primary">{t("Create your first class")}</Link>} />
        )
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {classes.map((c) => (
            <Link key={c.id} href={`${base}/${c.id}`} className="card block transition hover:border-brand-500">
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-medium">{c.name}</h2>
                {c.academicSession && <Badge>{c.academicSession}</Badge>}
              </div>
              <p className="mt-1 text-sm text-slate-600">{c.subjects.map((s) => s.name).join(", ") || "No subjects"}</p>
              {c.schedule && <p className="mt-1 text-xs text-slate-500">{c.schedule}</p>}
              <div className="mt-4 flex items-center justify-between text-sm">
                <span className="tabular-nums"><strong>{c.studentCount}</strong> {c.studentCount === 1 ? t("student") : t("students")}</span>
                <span className="text-xs text-slate-500">
                  {c.startDate ? `${formatDate(c.startDate)}${c.endDate ? ` – ${formatDate(c.endDate)}` : ""}` : c.teachers.join(", ")}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
