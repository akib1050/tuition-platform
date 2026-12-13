import { redirect } from "next/navigation";

/** Superseded by the marking sheet, which shows the same review plus marks. */
export default async function ReviewSubmissionPage(props: PageProps<"/p/[slug]/exams/[examId]/submissions/[submissionId]">) {
  const { slug, examId, submissionId } = await props.params;
  redirect(`/p/${slug}/exams/${examId}/results/${submissionId}`);
}
