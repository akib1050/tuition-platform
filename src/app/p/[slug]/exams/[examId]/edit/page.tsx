import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { requireTenantRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { utcToZonedLocal } from "@/lib/dates";
import { runOrNotFound } from "@/lib/forms/run-action";
import { getExam } from "@/server/services/exams";
import { listClasses } from "@/server/services/classes";
import { listSubjects } from "@/server/services/subjects";
import { ExamForm } from "../../exam-form";
import { updateExamAction } from "../../actions";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Edit exam" };

export default async function EditExamPage(props: PageProps<"/p/[slug]/exams/[examId]/edit">) {
  const t = await getT();
  const { slug, examId } = await props.params;
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  const exam = await runOrNotFound(() => getExam(db, ctx, examId));
  if (!exam.canEditDetails) redirect(`/p/${slug}/exams/${examId}`);
  const [classes, subjects] = await Promise.all([listClasses(db, ctx), listSubjects(db, ctx)]);
  const tz = ctx.tenant.timeZone;
  return (
    <>
      <PageHeader title={`Edit ${exam.title}`} back={{ href: `/p/${slug}/exams/${exam.id}`, label: exam.title }} />
      <ExamForm action={updateExamAction.bind(null, slug, exam.id)} classes={classes} subjects={subjects} timeZone={tz}
        initial={{
          title: exam.title, instructions: exam.instructions ?? "", classId: exam.classId, subjectId: exam.subjectId ?? "",
          startsAt: utcToZonedLocal(exam.startsAt, tz), endsAt: utcToZonedLocal(exam.endsAt, tz),
          durationMinutes: String(exam.durationMinutes), passMarks: exam.passMarks == null ? "" : String(exam.passMarks),
        }}
        submitLabel={t("Save changes")} />
    </>
  );
}
