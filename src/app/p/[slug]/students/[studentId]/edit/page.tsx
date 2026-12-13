import { PageHeader, toDateInput } from "@/components/ui";
import { requireTenantRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { runOrNotFound } from "@/lib/forms/run-action";
import { getStudent } from "@/server/services/students";
import { StudentForm } from "../../student-form";
import { updateStudentAction } from "../../actions";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Edit student" };

export default async function EditStudentPage(props: PageProps<"/p/[slug]/students/[studentId]/edit">) {
  const t = await getT();
  const { slug, studentId } = await props.params;
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  const s = await runOrNotFound(() => getStudent(db, ctx, studentId));
  const initial = {
    fullName: s.fullName, studentCode: s.studentCode, email: s.email ?? "", phone: s.phone ?? "",
    guardianName: s.guardianName ?? "", guardianPhone: s.guardianPhone ?? "", address: s.address ?? "",
    dateOfBirth: toDateInput(s.dateOfBirth), joinedOn: toDateInput(s.joinedOn), notes: s.notes ?? "",
  };
  return (
    <>
      <PageHeader title={`Edit ${s.fullName}`} back={{ href: `/p/${slug}/students/${s.id}`, label: s.fullName }} />
      <StudentForm action={updateStudentAction.bind(null, slug, s.id)} initial={initial} submitLabel={t("Save changes")} />
    </>
  );
}
