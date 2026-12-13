import Link from "next/link";
import { T } from "@/lib/i18n/client";

export function PageHeader({
  title,
  description,
  back,
  actions,
}: {
  title: string;
  description?: React.ReactNode;
  back?: { href: string; label: string };
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6">
      {back && (
        <Link href={back.href} className="mb-2 inline-block text-sm text-slate-500 hover:text-slate-800">
          ← <T>{back.label}</T>
        </Link>
      )}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{title}</h1>
          {description && <p className="mt-1 text-sm text-slate-600">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  );
}

const BADGE_TONES = {
  green: "bg-green-50 text-green-700",
  amber: "bg-amber-50 text-amber-800",
  red: "bg-red-50 text-red-700",
  slate: "bg-slate-100 text-slate-700",
  blue: "bg-brand-50 text-brand-ink",
} as const;

export function Badge({ tone = "slate", children }: { tone?: keyof typeof BADGE_TONES; children: React.ReactNode }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs ${BADGE_TONES[tone]}`}>{children}</span>;
}

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: React.ReactNode }) {
  return (
    <div className="card flex flex-col items-center py-12 text-center">
      <p className="font-medium">{title}</p>
      {body && <p className="mt-1 max-w-md text-sm text-slate-600">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Notice({ tone = "green", children }: { tone?: "green" | "red" | "amber"; children: React.ReactNode }) {
  const cls = { green: "bg-green-50 text-green-800 border-green-200", red: "bg-red-50 text-red-700 border-red-200", amber: "bg-amber-50 text-amber-800 border-amber-200" }[tone];
  return (
    <p role={tone === "red" ? "alert" : "status"} className={`rounded-lg border px-4 py-3 text-sm ${cls}`}>
      {children}
    </p>
  );
}

export const STUDENT_STATUS_TONE = { ACTIVE: "green", INACTIVE: "amber", ARCHIVED: "slate" } as const;
export const ACCOUNT_LABEL = {
  active: { label: "Account active", tone: "green" },
  invited: { label: "Invited", tone: "blue" },
  none: { label: "No account", tone: "slate" },
  disabled: { label: "Access disabled", tone: "amber" },
} as const;

export function formatDate(d: Date | null | undefined, timeZone = "UTC") {
  if (!d) return "—";
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone }).format(d);
}

/** Dates stored as SQL DATE come back as UTC midnight: format them in UTC. */
export function toDateInput(d: Date | null | undefined) {
  return d ? d.toISOString().slice(0, 10) : "";
}
