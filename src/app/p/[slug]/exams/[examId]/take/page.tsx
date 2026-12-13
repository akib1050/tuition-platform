import { redirect } from "next/navigation";
import { requireTenantRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { runOrNotFound } from "@/lib/forms/run-action";
import { getAttempt } from "@/server/services/exam-taking";
import { autosaveAction, submitExamAction } from "./actions";
import { ExamRunner } from "./exam-runner";

export const metadata = { title: "Exam in progress" };

export default async function TakeExamPage(props: PageProps<"/p/[slug]/exams/[examId]/take">) {
  const { slug, examId } = await props.params;
  const ctx = await requireTenantRole(slug, "STUDENT");
  const attempt = await runOrNotFound(() => getAttempt(db, ctx, examId));
  const intro = `/p/${slug}/exams/${examId}`;
  if (attempt.status === "NOT_STARTED") redirect(intro);
  if (attempt.status !== "IN_PROGRESS") redirect(`${intro}?submitted=1${attempt.status === "AUTO_SUBMITTED" ? "&late=1" : ""}`);
  return (
    <ExamRunner
      title={attempt.exam.title}
      questions={attempt.questions}
      initialAnswers={attempt.answers}
      deadlineAt={attempt.deadlineAt.toISOString()}
      serverNow={attempt.serverNow.toISOString()}
      doneHref={intro}
      autosave={autosaveAction.bind(null, slug, examId)}
      submit={submitExamAction.bind(null, slug, examId)}
    />
  );
}
