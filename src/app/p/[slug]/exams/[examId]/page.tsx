import Link from "next/link";
import { redirect } from "next/navigation";
import { Notice, PageHeader } from "@/components/ui";
import { AttemptBadge, ExamStateBadge, marksLabel } from "@/components/exam-ui";
import { SubmitButton } from "@/components/submit-button";
import { requireTenant } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { formatDateTime, formatDuration } from "@/lib/dates";
import { runOrNotFound } from "@/lib/forms/run-action";
import { getExam } from "@/server/services/exams";
import { getMyExam } from "@/server/services/exam-taking";
import { listMyResults } from "@/server/services/results";
import type { TenantContext } from "@/server/services/tenant-access";
import { deleteQuestionAction, examLifecycleAction, moveQuestionAction, saveQuestionAction } from "../actions";
import { startAttemptAction } from "./take/actions";
import { QuestionCard } from "./question-card";
import { QuestionEditor } from "./question-editor";
import { LifecycleButton } from "./lifecycle-buttons";
import { CheckCircle2, Eye, ListChecks, Pencil, Play } from "lucide-react";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Exam" };

type SP = Record<string, string | string[] | undefined>;

export default async function ExamPage(props: PageProps<"/p/[slug]/exams/[examId]">) {
  const { slug, examId } = await props.params;
  const sp = await props.searchParams;
  const ctx = await requireTenant(slug);
  return ctx.membership.role === "STUDENT"
    ? <StudentExamIntro ctx={ctx} examId={examId} sp={sp} />
    : <ExamBuilder ctx={ctx} examId={examId} sp={sp} />;
}

async function ExamBuilder({ ctx, examId, sp }: { ctx: TenantContext; examId: string; sp: SP }) {
  const t = await getT();
  const slug = ctx.tenant.slug;
  const exam = await runOrNotFound(() => getExam(db, ctx, examId));
  const tz = ctx.tenant.timeZone;
  const base = `/p/${slug}/exams/${exam.id}`;
  const life = (op: "publish" | "unpublish" | "close" | "cancel" | "delete") => examLifecycleAction.bind(null, slug, exam.id, op);

  return (
    <>
      <PageHeader
        title={exam.title}
        back={{ href: `/p/${slug}/exams`, label: "Exams" }}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <ExamStateBadge state={exam.state} />
            {exam.class.name}{exam.subject && ` · ${exam.subject.name}`}
          </span>
        }
        actions={
          <>
            {exam._count.submissions > 0 && <Link href={`${base}/results`} className="btn-primary"><CheckCircle2 />{t("Marking & results")}</Link>}
            {exam.state !== "draft" && <Link href={`${base}/submissions`} className="btn-secondary"><ListChecks />{t("Submissions (")}{exam._count.submissions})</Link>}
            <Link href={`${base}/preview`} className="btn-secondary"><Eye />{t("Preview as student")}</Link>
            {exam.canEditDetails && <Link href={`${base}/edit`} className="btn-secondary"><Pencil />{t("Edit details")}</Link>}
          </>
        }
      />
      <div className="mb-6 space-y-2">
        {sp.created && <Notice>{t("Exam created as a draft. Add your questions below, then publish it.")}</Notice>}
        {sp.saved && <Notice>{t("Changes saved.")}</Notice>}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="flex items-baseline justify-between">
            <h2 className="text-lg font-semibold">{t("Questions")}</h2>
            <p className="text-sm text-slate-600">{exam.questions.length}{" "}{t("questions ·")}{" "}<strong>{marksLabel(exam.totalMarks)}</strong></p>
          </div>
          {!exam.canEditQuestions && exam.questions.length > 0 && (
            <p className="text-xs text-slate-500">{t("Questions are locked because the exam has been published.")}</p>
          )}
          {exam.questions.length === 0 && <p className="card text-sm text-slate-500">{t("No questions yet. Add the first one below.")}</p>}
          <ol className="space-y-3">
            {exam.questions.map((q, i) => (
              <QuestionCard
                key={q.id}
                q={{ id: q.id, number: i + 1, type: q.type, prompt: q.prompt, marks: q.marks, modelAnswer: q.modelAnswer, options: q.options }}
                editable={exam.canEditQuestions}
                isFirst={i === 0}
                isLast={i === exam.questions.length - 1}
                saveAction={saveQuestionAction.bind(null, slug, exam.id, q.id)}
                deleteAction={deleteQuestionAction.bind(null, slug, exam.id, q.id)}
                moveAction={moveQuestionAction.bind(null, slug, exam.id, q.id)}
              />
            ))}
          </ol>
          {exam.canEditQuestions && (
            <section className="card border-dashed">
              <h3 className="mb-4 font-medium">{t("Add a question")}</h3>
              <QuestionEditor action={saveQuestionAction.bind(null, slug, exam.id, null)} submitLabel={t("Add question")} />
            </section>
          )}
        </div>

        <aside className="space-y-6">
          <section className="card space-y-2 text-sm">
            <h2 className="font-medium">{t("Schedule")}</h2>
            <p><span className="text-slate-500">{t("Opens:")}</span> {formatDateTime(exam.startsAt, tz)}</p>
            <p><span className="text-slate-500">{t("Closes:")}</span> {formatDateTime(exam.closedAt ?? exam.endsAt, tz)}{exam.closedAt && " (ended early)"}</p>
            <p><span className="text-slate-500">{t("Time allowed:")}</span> {formatDuration(exam.durationMinutes)}</p>
            <p><span className="text-slate-500">{t("Pass marks:")}</span> {exam.passMarks ?? "—"}</p>
            <p className="text-xs text-slate-500">{t("Times in")}{" "}{tz}.</p>
          </section>
          {exam.instructions && (
            <section className="card text-sm">
              <h2 className="font-medium">{t("Instructions")}</h2>
              <p className="mt-2 whitespace-pre-line text-slate-700">{exam.instructions}</p>
            </section>
          )}
          <section className="card space-y-3">
            <h2 className="font-medium">{t("Status")}</h2>
            {exam.state === "draft" && <p className="text-sm text-slate-600">{t("Students can't see drafts. Publish when the questions are ready. They can't be changed after that.")}</p>}
            {exam.state === "scheduled" && <p className="text-sm text-slate-600">{t("Published. Students in")}{" "}{exam.class.name}{" "}{t("can see it and start from the opening time.")}</p>}
            {exam.state === "open" && <p className="text-sm text-slate-600">{t("Students can start now.")}{" "}{exam._count.submissions}{" "}{t("have started.")}</p>}
            {exam.state === "ended" && <p className="text-sm text-slate-600">{t("This exam is over. Mark the written answers and publish the results.")}</p>}
            {exam.state === "cancelled" && <p className="text-sm text-slate-600">{t("Cancelled. Students can't see it.")}</p>}
            {/* key: a stale "not ready" message disappears as soon as the exam changes */}
            <div key={`${exam.status}-${exam.questions.length}-${exam.totalMarks}-${exam.updatedAt.getTime()}`} className="flex flex-col items-start gap-2">
              {exam.status === "DRAFT" && <LifecycleButton op="publish" action={life("publish")} />}
              {exam.canUnpublish && <LifecycleButton op="unpublish" action={life("unpublish")} />}
              {exam.canClose && <LifecycleButton op="close" action={life("close")} />}
              {exam.canDelete && <LifecycleButton op="delete" action={life("delete")} />}
              {exam.canCancel && exam.status !== "DRAFT" && <LifecycleButton op="cancel" action={life("cancel")} />}
            </div>
          </section>
        </aside>
      </div>
    </>
  );
}

async function StudentExamIntro({ ctx, examId, sp }: { ctx: TenantContext; examId: string; sp: SP }) {
  const t = await getT();
  const slug = ctx.tenant.slug;
  const { exam, state, submission, mine } = await runOrNotFound(() => getMyExam(db, ctx, examId));
  const resultPublished = (await listMyResults(db, ctx)).some((r) => r.submission.exam.id === exam.id);
  if (mine === "IN_PROGRESS" && state === "open" && !sp.error) redirect(`/p/${slug}/exams/${exam.id}/take`);
  const tz = ctx.tenant.timeZone;
  const error = typeof sp.error === "string" ? sp.error.slice(0, 200) : null;
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={exam.title} back={{ href: `/p/${slug}/exams`, label: "My exams" }}
        description={`${exam.class.name}${exam.subject ? ` · ${exam.subject.name}` : ""}`} />
      {sp.submitted && <div className="mb-4"><Notice>{sp.late ? t("Time was up, so your last saved answers were submitted.") : t("Your answers have been submitted. Well done!")}</Notice></div>}
      {error && <div className="mb-4"><Notice tone="red">{error}</Notice></div>}
      <section className="card space-y-4">
        <dl className="grid gap-4 text-sm sm:grid-cols-2">
          <div><dt className="text-slate-500">{t("Opens")}</dt><dd className="font-medium">{formatDateTime(exam.startsAt, tz)}</dd></div>
          <div><dt className="text-slate-500">{t("Closes")}</dt><dd className="font-medium">{formatDateTime(exam.closedAt ?? exam.endsAt, tz)}</dd></div>
          <div><dt className="text-slate-500">{t("Time allowed")}</dt><dd className="font-medium">{formatDuration(exam.durationMinutes)}</dd></div>
          <div><dt className="text-slate-500">{t("Questions")}</dt><dd className="font-medium">{exam._count.questions} · {marksLabel(exam.totalMarks)}</dd></div>
        </dl>
        {exam.instructions && (
          <div className="rounded-lg bg-slate-50 p-4 text-sm">
            <p className="font-medium">{t("Instructions")}</p>
            <p className="mt-1 whitespace-pre-line text-slate-700">{exam.instructions}</p>
          </div>
        )}
        {mine === "NOT_STARTED" && state === "open" && (
          <>
            <ul className="list-inside list-disc text-sm text-slate-600">
              <li>{t("Your timer starts when you press Start and can't be paused.")}</li>
              <li>{t("Your answers are saved automatically as you go.")}</li>
              <li>{t("If time runs out, your saved answers are submitted for you.")}</li>
              <li>{t("You get one attempt. If your connection drops, come back to this page to continue.")}</li>
            </ul>
            <form action={startAttemptAction.bind(null, slug, exam.id)}>
              <SubmitButton className="btn-primary btn-lg w-full" pendingText={t("Starting…")}><Play />{t("Start exam")}</SubmitButton>
            </form>
          </>
        )}
        {mine === "NOT_STARTED" && state === "scheduled" && (
          <p className="rounded-lg bg-brand-50 p-3 text-sm text-brand-ink">{t("This exam opens on")}{" "}{formatDateTime(exam.startsAt, tz, { dateStyle: "full", timeStyle: "short" })}{t(". Come back then.")}</p>
        )}
        {mine !== "NOT_STARTED" && mine !== "IN_PROGRESS" && (
          <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3 text-sm">
            <span>{submission?.submittedAt ? `${t("Submitted")} ${formatDateTime(submission.submittedAt, tz)}` : t("You didn't take this exam.")}</span>
            <AttemptBadge status={mine} />
          </div>
        )}
        {(mine === "SUBMITTED" || mine === "AUTO_SUBMITTED") && (resultPublished
          ? <Link href={`/p/${slug}/results/${exam.id}`} className="btn-primary w-full">{t("See your result")}</Link>
          : <p className="text-sm text-slate-500">{t("Your marks will appear under Results once your teacher publishes them.")}</p>)}
      </section>
    </div>
  );
}
