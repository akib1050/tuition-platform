import Link from "next/link";
import { ArrowRight, BookMarked, Check, ChevronDown, ChevronRight, ClipboardCheck, FilePlus2, Lock, Palette, Send, UserPlus, Users, type LucideIcon } from "lucide-react";
import { getT } from "@/lib/i18n/server";

export type SetupStep = {
  id: string;
  label: string;
  /** Why this step matters, in one line. */
  hint: string;
  /** What the button says when this is the next step. */
  action: string;
  href: string;
  done: boolean;
  /** Steps that must be done first (ids). */
  needs?: string[];
  minutes: number;
  icon: LucideIcon;
};

export const STEP_ICONS = { Palette, BookMarked, Users, UserPlus, Send, ClipboardCheck, FilePlus2 };

/**
 * Guided setup: a progress ring, the single next step as a clear call to action,
 * the rest as a list (locked until their prerequisites are done), and finished steps
 * folded away.
 */
export async function SetupChecklist({ steps }: { steps: SetupStep[] }) {
  const t = await getT();
  const byId = new Map(steps.map((s) => [s.id, s]));
  const blockedBy = (s: SetupStep) => (s.needs ?? []).map((id) => byId.get(id)!).filter((n) => !n.done);
  const done = steps.filter((s) => s.done);
  const todo = steps.filter((s) => !s.done);
  const next = todo.find((s) => blockedBy(s).length === 0);
  const rest = todo.filter((s) => s !== next);
  const minutesLeft = todo.reduce((n, s) => n + s.minutes, 0);
  const pct = Math.round((done.length / steps.length) * 100);

  return (
    <section className="card overflow-hidden p-0" aria-labelledby="setup-title">
      <div className="flex items-center gap-4 border-b border-slate-100 p-5">
        <ProgressRing value={done.length} total={steps.length} />
        <div className="min-w-0">
          <h2 id="setup-title" className="font-semibold">{t("Get your portal ready")}</h2>
          <p className="text-sm text-slate-600">
            {t("{done} of {total} done · about {min} min left", { done: done.length, total: steps.length, min: minutesLeft })}</p>
          <p className="sr-only">{t("{pct}% complete", { pct })}</p>
        </div>
      </div>

      {next && (
        <div className="relative border-b border-slate-100 bg-brand-50/70 p-5">
          <span className="absolute inset-y-0 left-0 w-1 bg-brand-600" aria-hidden />
          <p className="text-xs font-medium text-brand-ink">{t("Next step")}</p>
          <div className="mt-2 flex items-start gap-3">
            <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface text-brand-ink shadow-sm ring-1 ring-brand-100">
              <next.icon size={20} />
            </span>
            <div className="min-w-0">
              <p className="font-medium text-slate-900">{t(next.label)}</p>
              <p className="mt-0.5 text-sm text-slate-600">{t(next.hint)}</p>
            </div>
          </div>
          <Link href={next.href} className="btn-primary btn-sm mt-4 w-full sm:w-auto">
            {t(next.action)}
            <ArrowRight />
          </Link>
        </div>
      )}

      {rest.length > 0 && (
        <ol className="divide-y divide-slate-100" aria-label={t("Still to do")}>
          {rest.map((s) => {
            const blockers = blockedBy(s);
            const locked = blockers.length > 0;
            const inner = (
              <>
                <span aria-hidden className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${locked ? "bg-slate-100 text-slate-400" : "bg-slate-100 text-slate-600 group-hover:bg-brand-50 group-hover:text-brand-ink"}`}>
                  {locked ? <Lock size={15} /> : <s.icon size={16} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block text-sm ${locked ? "text-slate-500" : "font-medium text-slate-800"}`}>{t(s.label)}</span>
                  <span className="block text-xs text-slate-500">
                    {locked ? t("After: {steps}", { steps: blockers.map((b) => t(b.label)).join(", ") }) : t("{n} min", { n: s.minutes })}
                  </span>
                </span>
                {!locked && <ChevronRight size={16} aria-hidden className="text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-brand-ink" />}
              </>
            );
            return (
              <li key={s.id}>
                {locked ? (
                  <div className="flex items-center gap-3 px-5 py-3" aria-disabled="true">{inner}</div>
                ) : (
                  <Link href={s.href} className="group flex items-center gap-3 px-5 py-3 transition hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none">{inner}</Link>
                )}
              </li>
            );
          })}
        </ol>
      )}

      {done.length > 0 && (
        <details className="group/done border-t border-slate-100">
          <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-3 text-sm text-slate-600 hover:bg-slate-50 [&::-webkit-details-marker]:hidden">
            <span className="flex items-center gap-2">
              <span aria-hidden className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-white"><Check size={12} strokeWidth={3} /></span>{t("Completed ({n})", { n: done.length })}
            </span>
            <ChevronDown size={16} aria-hidden className="transition group-open/done:rotate-180" />
          </summary>
          <ul className="space-y-2 px-5 pb-4">
            {done.map((s) => (
              <li key={s.id} className="flex items-center gap-3 text-sm text-slate-500">
                <Check size={15} className="text-emerald-600" aria-hidden />
                {t(s.label)}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

function ProgressRing({ value, total }: { value: number; total: number }) {
  const r = 24;
  const len = 2 * Math.PI * r;
  const offset = len * (1 - value / total);
  return (
    <div className="relative h-16 w-16 shrink-0" aria-hidden>
      <svg viewBox="0 0 60 60" className="h-16 w-16 -rotate-90">
        <circle cx="30" cy="30" r={r} fill="none" stroke="var(--color-brand-100)" strokeWidth="6" />
        <circle
          cx="30" cy="30" r={r} fill="none" stroke="var(--color-brand-600)" strokeWidth="6" strokeLinecap="round"
          strokeDasharray={len} strokeDashoffset={offset} className="ring-fill" style={{ ["--len" as string]: len }}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center font-[family-name:var(--font-display)] text-sm font-bold text-slate-900">
        {value}/{total}
      </span>
    </div>
  );
}
