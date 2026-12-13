import { PageHeader } from "@/components/ui";
import { requireTenantRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { listSubjects } from "@/server/services/subjects";
import { ClassForm } from "../class-form";
import { createClassAction } from "../actions";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "New class" };

export default async function NewClassPage(props: PageProps<"/p/[slug]/classes/new">) {
  const t = await getT();
  const { slug } = await props.params;
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  const subjects = await listSubjects(db, ctx);
  return (
    <>
      <PageHeader title={t("New class or batch")} back={{ href: `/p/${slug}/classes`, label: "Classes" }} />
      <ClassForm action={createClassAction.bind(null, slug)} subjects={subjects} subjectsHref={`/p/${slug}/subjects`} submitLabel={t("Create class")} />
    </>
  );
}
