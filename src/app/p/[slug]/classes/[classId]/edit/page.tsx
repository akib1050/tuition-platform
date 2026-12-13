import { PageHeader, toDateInput } from "@/components/ui";
import { requireTenantRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { runOrNotFound } from "@/lib/forms/run-action";
import { getClass } from "@/server/services/classes";
import { listSubjects } from "@/server/services/subjects";
import { ClassForm } from "../../class-form";
import { updateClassAction } from "../../actions";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Edit class" };

export default async function EditClassPage(props: PageProps<"/p/[slug]/classes/[classId]/edit">) {
  const t = await getT();
  const { slug, classId } = await props.params;
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  const [k, subjects] = await Promise.all([runOrNotFound(() => getClass(db, ctx, classId)), listSubjects(db, ctx)]);
  const selected = k.subjects.map((s) => s.subject);
  // Keep archived subjects that are still attached visible so saving doesn't silently drop them.
  const options = [...subjects, ...selected.filter((s) => !subjects.some((x) => x.id === s.id))];
  return (
    <>
      <PageHeader title={`Edit ${k.name}`} back={{ href: `/p/${slug}/classes/${k.id}`, label: k.name }} />
      <ClassForm
        action={updateClassAction.bind(null, slug, k.id)}
        subjects={options}
        subjectsHref={`/p/${slug}/subjects`}
        initial={{
          name: k.name, academicSession: k.academicSession, schedule: k.schedule ?? "", description: k.description ?? "",
          startDate: toDateInput(k.startDate), endDate: toDateInput(k.endDate),
        }}
        initialSubjectIds={selected.map((s) => s.id)}
        submitLabel={t("Save changes")}
      />
    </>
  );
}
