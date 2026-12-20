import Link from "next/link";
import { ACCOUNT_LABEL, Badge, EmptyState, PageHeader, STUDENT_STATUS_TONE } from "@/components/ui";
import { requireTenantRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { listStudents } from "@/server/services/students";
import { listClasses } from "@/server/services/classes";
import { countPendingJoinRequests } from "@/server/services/join-requests";
import { ChevronLeft, ChevronRight, Filter, Inbox, UserPlus } from "lucide-react";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Students" };

const STATUSES = [
  { value: "", label: "Current (active & inactive)" },
  { value: "ACTIVE", label: "Active" },
  { value: "INACTIVE", label: "Inactive" },
  { value: "ARCHIVED", label: "Archived" },
  { value: "ALL", label: "All" },
] as const;

export default async function StudentsPage(props: PageProps<"/p/[slug]/students">) {
  const t = await getT();
  const { slug } = await props.params;
  const sp = await props.searchParams;
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const statusParam = str("status");
  const status = STATUSES.some((s) => s.value === statusParam && s.value) ? (statusParam as "ACTIVE") : undefined;
  const q = str("q");
  const classId = str("class");
  const page = Number(str("page")) || 1;

  const [result, classes, pendingRequests] = await Promise.all([
    listStudents(db, ctx, { q, status, classId: classId || undefined, page }),
    listClasses(db, ctx),
    countPendingJoinRequests(db, ctx),
  ]);
  const base = `/p/${slug}/students`;
  const qs = (overrides: Record<string, string | number>) => {
    const p = new URLSearchParams({ ...(q && { q }), ...(statusParam && { status: statusParam }), ...(classId && { class: classId }) });
    for (const [k, v] of Object.entries(overrides)) p.set(k, String(v));
    return `${base}?${p}`;
  };
  const filtered = Boolean(q || statusParam || classId);

  return (
    <>
      <PageHeader title={t("Students")} description={t(result.total === 1 ? "{n} student" : "{n} students", { n: result.total })}
        actions={<>
          <Link href={`${base}/requests`} className="btn-secondary">
            <Inbox />{t("Join requests")}
            {pendingRequests > 0 && <span className="rounded-full bg-red-600 px-1.5 text-xs font-semibold text-white">{pendingRequests}</span>}
          </Link>
          <Link href={`${base}/new`} className="btn-primary"><UserPlus />{t("Add student")}</Link>
        </>} />

      <form className="mb-4 flex flex-wrap gap-2" role="search">
        <label htmlFor="q" className="sr-only">{t("Search students")}</label>
        <input id="q" name="q" defaultValue={q} placeholder={t("Search name, ID, email or phone")} className="input max-w-xs" />
        <label htmlFor="status" className="sr-only">{t("Status")}</label>
        <select id="status" name="status" defaultValue={statusParam} className="input w-auto">
          {STATUSES.map((s) => <option key={s.value} value={s.value}>{t(s.label)}</option>)}
        </select>
        <label htmlFor="class" className="sr-only">{t("Class")}</label>
        <select id="class" name="class" defaultValue={classId} className="input w-auto">
          <option value="">{t("All classes")}</option>
          {classes.map((c) => <option key={c.id} value={c.id}>{c.name}{c.academicSession && ` (${c.academicSession})`}</option>)}
        </select>
        <button type="submit" className="btn-secondary"><Filter />{t("Filter")}</button>
        {filtered && <Link href={base} className="btn-ghost">{t("Clear filters")}</Link>}
      </form>

      {result.items.length === 0 ? (
        filtered ? (
          <EmptyState title={t("No students match")} body={t("Try a different search or filter.")} />
        ) : (
          <EmptyState title={t("No students yet")} body={t("Add your students, then invite them so they can sign in to your portal.")}
            action={<Link href={`${base}/new`} className="btn-primary"><UserPlus />{t("Add your first student")}</Link>} />
        )
      ) : (
        <div className="card overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">{t("Student")}</th>
                <th className="px-4 py-3">{t("Contact")}</th>
                <th className="px-4 py-3">{t("Classes")}</th>
                <th className="px-4 py-3">{t("Portal account")}</th>
                <th className="px-4 py-3">{t("Status")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {result.items.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <Link href={`${base}/${s.id}`} className="font-medium text-slate-900 hover:text-brand-ink">{s.fullName}</Link>
                    <p className="text-xs text-slate-500">{s.studentCode}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{s.email ?? s.phone ?? "—"}</td>
                  <td className="px-4 py-3 text-slate-600">{s.classes.map((c) => c.name).join(", ") || "—"}</td>
                  <td className="px-4 py-3"><Badge tone={ACCOUNT_LABEL[s.account].tone}>{t(ACCOUNT_LABEL[s.account].label)}</Badge></td>
                  <td className="px-4 py-3"><Badge tone={STUDENT_STATUS_TONE[s.status]}>{t(s.status.toLowerCase())}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {result.pageCount > 1 && (
        <nav aria-label={t("Pagination")} className="mt-4 flex items-center justify-between text-sm">
          <span className="text-slate-500">{t("Page {page} of {count}", { page: result.page, count: result.pageCount })}</span>
          <div className="flex gap-2">
            {result.page > 1 && <Link href={qs({ page: result.page - 1 })} className="btn-secondary btn-sm"><ChevronLeft />{t("Previous")}</Link>}
            {result.page < result.pageCount && <Link href={qs({ page: result.page + 1 })} className="btn-secondary btn-sm">{t("Next")}<ChevronRight /></Link>}
          </div>
        </nav>
      )}
    </>
  );
}
