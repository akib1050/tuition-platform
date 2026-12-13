import { PageHeader } from "@/components/ui";
import { requireTenantRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { addDays, todayIn } from "@/lib/dates";
import { listClasses } from "@/server/services/classes";
import { listSubjects } from "@/server/services/subjects";
import { ExamForm } from "../exam-form";
import { createExamAction } from "../actions";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "New exam" };

export default async function NewExamPage(props: PageProps<"/p/[slug]/exams/new">) {
  const t = await getT();
  const { slug } = await props.params;
  const sp = await props.searchParams;
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  const [classes, subjects] = await Promise.all([listClasses(db, ctx), listSubjects(db, ctx)]);
  const tomorrow = addDays(todayIn(ctx.tenant.timeZone), 1);
  return (
    <>
      <PageHeader title={t("New exam")} back={{ href: `/p/${slug}/exams`, label: "Exams" }}
        description={t("Set it up first. You'll add questions on the next screen, then publish when it's ready.")} />
      <ExamForm action={createExamAction.bind(null, slug)} classes={classes} subjects={subjects} timeZone={ctx.tenant.timeZone}
        initial={{ classId: typeof sp.class === "string" ? sp.class : "", startsAt: `${tomorrow}T10:00`, endsAt: `${tomorrow}T11:00`, durationMinutes: "30" }}
        submitLabel={t("Create exam and add questions")} />
    </>
  );
}
