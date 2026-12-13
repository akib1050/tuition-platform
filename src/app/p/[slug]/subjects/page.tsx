import { Badge, PageHeader } from "@/components/ui";
import { Archive, ArchiveRestore } from "lucide-react";
import { SubmitButton } from "@/components/submit-button";
import { requireTenantRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { listSubjects } from "@/server/services/subjects";
import { createSubjectAction, renameSubjectAction, setSubjectStatusAction } from "./actions";
import { AddSubjectForm, RenameSubjectForm } from "./subject-forms";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Subjects" };

export default async function SubjectsPage(props: PageProps<"/p/[slug]/subjects">) {
  const t = await getT();
  const { slug } = await props.params;
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  const subjects = await listSubjects(db, ctx, { includeArchived: true });

  return (
    <div className="max-w-3xl">
      <PageHeader title={t("Subjects")} description={t("Subjects you teach. Attach them to classes so students see what each batch covers.")} />
      <section className="card mb-6"><AddSubjectForm action={createSubjectAction.bind(null, slug)} /></section>
      {subjects.length === 0 ? (
        <p className="text-sm text-slate-500">{t("No subjects yet.")}</p>
      ) : (
        <ul className="card divide-y divide-slate-100 p-0">
          {subjects.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              {s.status === "ACTIVE" ? (
                <RenameSubjectForm action={renameSubjectAction.bind(null, slug, s.id)} name={s.name} code={s.code ?? ""} />
              ) : (
                <span className="text-sm text-slate-500">{s.name} <Badge>{t("archived")}</Badge></span>
              )}
              <div className="flex items-center gap-3 text-xs text-slate-500">
                <span>{s._count.classes} {s._count.classes === 1 ? t("class") : t("classes")}</span>
                <form action={setSubjectStatusAction.bind(null, slug, s.id)}>
                  <input type="hidden" name="status" value={s.status === "ACTIVE" ? "ARCHIVED" : "ACTIVE"} />
                  <SubmitButton className="btn-ghost btn-sm">
                    {s.status === "ACTIVE" ? <><Archive />{t("Archive")}</> : <><ArchiveRestore />{t("Restore")}</>}
                  </SubmitButton>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
