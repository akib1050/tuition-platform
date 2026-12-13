import { Badge } from "@/components/ui";
import { T } from "@/lib/i18n/client";

export const STATE_BADGE = {
  draft: { label: "Draft", tone: "slate" },
  scheduled: { label: "Scheduled", tone: "blue" },
  open: { label: "Open now", tone: "green" },
  ended: { label: "Ended", tone: "slate" },
  cancelled: { label: "Cancelled", tone: "red" },
} as const;

export function ExamStateBadge({ state }: { state: keyof typeof STATE_BADGE }) {
  const b = STATE_BADGE[state];
  return <Badge tone={b.tone}>{state === "open" && <span aria-hidden className="mr-1">●</span>}<T>{b.label}</T></Badge>;
}

export const ATTEMPT_LABEL = {
  NOT_STARTED: { label: "Not started", tone: "slate" },
  IN_PROGRESS: { label: "In progress", tone: "amber" },
  SUBMITTED: { label: "Submitted", tone: "green" },
  AUTO_SUBMITTED: { label: "Submitted (time up)", tone: "green" },
  MISSED: { label: "Missed", tone: "red" },
} as const;

export function AttemptBadge({ status }: { status: keyof typeof ATTEMPT_LABEL }) {
  const a = ATTEMPT_LABEL[status];
  return <Badge tone={a.tone}><T>{a.label}</T></Badge>;
}

export const marksLabel = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(2).replace(/0$/, "")} ${n === 1 ? "mark" : "marks"}`;
