import Link from "next/link";
import { addDays } from "@/lib/dates";
import { getT } from "@/lib/i18n/server";

/** GET form with preset ranges, kept in one row above the content. */
export async function RangeFilter({
  action, from, to, today, extra, hidden = {},
}: {
  action: string;
  from: string;
  to: string;
  today: string;
  extra?: React.ReactNode;
  hidden?: Record<string, string>;
}) {
  const t = await getT();
  const presets = [
    { label: "7 days", from: addDays(today, -6) },
    { label: "30 days", from: addDays(today, -29) },
    { label: "90 days", from: addDays(today, -89) },
    { label: "This month", from: `${today.slice(0, 7)}-01` },
  ];
  const href = (f: string) => `${action}?${new URLSearchParams({ ...hidden, from: f, to: today })}`;
  return (
    <div className="mb-6 flex flex-wrap items-end gap-3">
      <form action={action} className="flex flex-wrap items-end gap-2">
        {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
        {extra}
        <div>
          <label htmlFor="from" className="block text-xs font-medium text-slate-600">{t("From")}</label>
          <input id="from" name="from" type="date" defaultValue={from} max={today} className="input mt-1 w-auto" />
        </div>
        <div>
          <label htmlFor="to" className="block text-xs font-medium text-slate-600">{t("To")}</label>
          <input id="to" name="to" type="date" defaultValue={to} max={today} className="input mt-1 w-auto" />
        </div>
        <button className="btn-secondary">{t("Apply")}</button>
      </form>
      <div className="flex flex-wrap gap-1 text-xs">
        {presets.map((p) => {
          const on = p.from === from && to === today;
          return (
            <Link key={p.label} href={href(p.from)} aria-current={on ? "true" : undefined}
              className={`rounded-full px-2.5 py-1 ${on ? "bg-brand-600 text-white" : "bg-surface text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"}`}>
              {on && "✓ "}{t(p.label)}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
