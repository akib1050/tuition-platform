import { PageHeader } from "@/components/ui";
import { requireTenantRole } from "@/lib/auth/guards";
import { StudentForm } from "../student-form";
import { createStudentAction } from "../actions";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Add student" };

export default async function NewStudentPage(props: PageProps<"/p/[slug]/students/new">) {
  const t = await getT();
  const { slug } = await props.params;
  await requireTenantRole(slug, "OWNER", "TEACHER");
  return (
    <>
      <PageHeader title={t("Add a student")} back={{ href: `/p/${slug}/students`, label: "Students" }}
        description={t("You can invite them to the portal after saving.")} />
      <StudentForm action={createStudentAction.bind(null, slug)} submitLabel={t("Save student")} />
    </>
  );
}
