import { Check, Clock3 } from "lucide-react";
import { getT } from "@/lib/i18n/server";

/**
 * The hero's moving part: a page from an attendance register that ticks itself
 * off once on load, with an exam timer and a result slip lying on top of it.
 * Illustrative sample data, not real students.
 */
const ROWS: { name: string; mark: "P" | "L" | "A" }[] = [
  { name: "Ayesha Rahman", mark: "P" },
  { name: "Tanvir Hasan", mark: "P" },
  { name: "Nusrat Jahan", mark: "L" },
  { name: "Rafi Ahmed", mark: "P" },
  { name: "Mitu Akter", mark: "A" },
  { name: "Sakib Hossain", mark: "P" },
];
const MARK_STYLE = {
  P: "bg-emerald-600 text-white",
  L: "bg-amber-400 text-stone-900",
  A: "bg-surface text-red-600 ring-1 ring-red-300",
} as const;

export async function RegisterPreview() {
  const t = await getT();
  return (
    <div aria-hidden className="relative mx-auto w-full max-w-[26rem] select-none pt-24 pb-16 sm:pt-14">
      {/* Register page */}
      <div className="paper-in relative rounded-xl border border-slate-200 bg-surface p-5 pl-12 shadow-[0_18px_40px_-18px_rgba(29,63,184,0.35)] [--r:-1.5deg]"
        style={{ backgroundImage: "repeating-linear-gradient(to bottom, transparent 0 35px, var(--color-rule) 35px 36px)", backgroundPositionY: "52px" }}>
        <span className="absolute inset-y-0 left-8 w-px bg-margin/60" />
        <div className="flex items-baseline justify-between">
          <p className="font-[family-name:var(--font-display)] text-[15px] font-semibold text-slate-900">{t("HSC Physics, Batch A")}</p>
          <p className="text-xs text-slate-500">{t("Tue, 14 Jan")}</p>
        </div>
        <ul className="mt-3">
          {ROWS.map((r, i) => (
            <li key={r.name} className="flex h-9 items-center justify-between text-sm text-slate-700">
              <span>{r.name}</span>
              <span
                className={`tick flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ${MARK_STYLE[r.mark]}`}
                style={{ animationDelay: `${700 + i * 260}ms` }}
              >
                {r.mark === "P" ? <Check size={13} strokeWidth={3} /> : r.mark}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-slate-500">{t("4 present, 1 late, 1 absent")}</p>
      </div>

      {/* Exam timer */}
      <div className="paper-in absolute -left-4 bottom-0 w-48 rounded-xl border border-slate-200 bg-surface p-3.5 shadow-lg [--r:3deg] sm:-left-12" style={{ animationDelay: "350ms" }}>
        <div className="flex items-center gap-3">
          <svg viewBox="0 0 44 44" className="h-11 w-11 -rotate-90">
            <circle cx="22" cy="22" r="19" fill="none" stroke="var(--color-rule)" strokeWidth="5" />
            <circle cx="22" cy="22" r="19" fill="none" stroke="var(--color-brand-600)" strokeWidth="5" strokeLinecap="round" strokeDasharray="119.4" strokeDashoffset="38" />
          </svg>
          <div>
            <p className="text-xs text-slate-500">{t("Motion quiz")}</p>
            <p className="flex items-center gap-1 font-[family-name:var(--font-display)] text-lg font-semibold tabular-nums text-slate-900"><Clock3 size={14} className="text-brand-ink" />18:42</p>
          </div>
        </div>
      </div>

      {/* Result slip */}
      <div className="paper-in absolute -right-2 top-0 w-40 rounded-xl border border-slate-200 bg-surface p-3.5 shadow-lg [--r:4deg] sm:-right-8" style={{ animationDelay: "500ms" }}>
        <p className="text-xs text-slate-500">{t("Chemistry test")}</p>
        <p className="mt-0.5 font-[family-name:var(--font-display)] text-2xl font-bold text-slate-900">46<span className="text-sm font-medium text-slate-500">/50</span></p>
        <span className="mt-1 inline-block -rotate-2 rounded bg-highlight px-1.5 text-xs font-semibold text-stone-900">{t("Grade A+")}</span>
      </div>
    </div>
  );
}
