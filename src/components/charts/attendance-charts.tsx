"use client";

import {
  Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
  type TooltipContentProps,
} from "recharts";
import type { NameType, ValueType } from "recharts/types/component/DefaultTooltipContent";
import { useT } from "@/lib/i18n/client";

/**
 * Status colours (good / warning / critical / neutral). Never colour-alone: every chart
 * has a text legend and sits next to a table with the same numbers.
 */
export const STATUS_COLORS = {
  present: "#0aac23",
  late: "#fbb315",
  absent: "#dc3c3d",
  excused: "#8c8c8c",
} as const;
const LINE = "#2370cd";
const GRID = "#e7e7e7";
const AXIS = "#c2c2c2";
const INK_MUTED = "#64748b";

const fmtDay = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
const fmtMonth = (ym: string) =>
  new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${ym}-01T00:00:00Z`));
const pct = (v: number | null | undefined) => (v == null ? "—" : `${Math.round(v * 100)}%`);

function TooltipBox({ title, rows }: { title: string; rows: { label: string; value: string; color?: string }[] }) {
  const t = useT();
  return (
    <div className="rounded-lg border border-slate-200 bg-surface px-3 py-2 text-xs shadow-md">
      <p className="mb-1 font-medium text-slate-900">{title}</p>
      {rows.map((r) => (
        <p key={r.label} className="flex items-center gap-2 text-slate-700">
          {r.color && <span aria-hidden className="inline-block h-2 w-2 rounded-sm" style={{ background: r.color }} />}
          <span>{t(r.label)}</span>
          <span className="ml-auto pl-3 font-medium tabular-nums text-slate-900">{r.value}</span>
        </p>
      ))}
    </div>
  );
}

export interface SessionPoint {
  date: string;
  rate: number | null;
  present: number;
  late: number;
  absent: number;
  excused: number;
}

/** Attendance rate per held session: one series, so no legend. */
export function RateTrendChart({ data }: { data: SessionPoint[] }) {
  const t = useT();
  const points = data.map((d) => ({ ...d, ratePct: d.rate == null ? null : Math.round(d.rate * 1000) / 10 }));
  return (
    <div role="img" aria-label={t("Attendance rate per session")} className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey="date" tickFormatter={fmtDay} stroke={AXIS} tick={{ fill: INK_MUTED, fontSize: 11 }} tickLine={false} minTickGap={16} />
          <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(v) => `${v}%`} stroke={AXIS} tick={{ fill: INK_MUTED, fontSize: 11 }} tickLine={false} axisLine={false} />
          <Tooltip
            cursor={{ stroke: AXIS, strokeWidth: 1 }}
            content={({ active, payload }: TooltipContentProps<ValueType, NameType>) => {
              const p = active && payload?.[0]?.payload as (SessionPoint & { ratePct: number | null }) | undefined;
              if (!p) return null;
              return (
                <TooltipBox title={fmtDay(p.date)} rows={[
                  { label: "Attendance", value: pct(p.rate) },
                  { label: "Present", value: String(p.present), color: STATUS_COLORS.present },
                  { label: "Late", value: String(p.late), color: STATUS_COLORS.late },
                  { label: "Absent", value: String(p.absent), color: STATUS_COLORS.absent },
                  { label: "Excused", value: String(p.excused), color: STATUS_COLORS.excused },
                ]} />
              );
            }}
          />
          <Line type="linear" dataKey="ratePct" stroke={LINE} strokeWidth={2} connectNulls
            dot={{ r: 4, fill: LINE, stroke: "#fff", strokeWidth: 2 }} activeDot={{ r: 6, fill: LINE, stroke: "#fff", strokeWidth: 2 }}
            isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function StatusLegend() {
  const t = useT();
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600" aria-label={t("Legend")}>
      {(["present", "late", "absent", "excused"] as const).map((k) => (
        <li key={k} className="flex items-center gap-1.5">
          <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: STATUS_COLORS[k] }} />
          <span className="capitalize">{k}</span>
        </li>
      ))}
    </ul>
  );
}

/** Head-count by status per session (stacked). */
export function StatusStackChart({ data }: { data: SessionPoint[] }) {
  const t = useT();
  const keys = ["present", "late", "absent", "excused"] as const;
  return (
    <div role="img" aria-label={t("Students by attendance status per session")} className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -20 }} barCategoryGap="25%">
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey="date" tickFormatter={fmtDay} stroke={AXIS} tick={{ fill: INK_MUTED, fontSize: 11 }} tickLine={false} minTickGap={16} />
          <YAxis allowDecimals={false} stroke={AXIS} tick={{ fill: INK_MUTED, fontSize: 11 }} tickLine={false} axisLine={false} />
          <Tooltip
            cursor={{ fill: "rgba(15,23,42,0.04)" }}
            content={({ active, payload }: TooltipContentProps<ValueType, NameType>) => {
              const p = active && payload?.[0]?.payload as SessionPoint | undefined;
              if (!p) return null;
              return <TooltipBox title={fmtDay(p.date)} rows={keys.map((k) => ({ label: k[0].toUpperCase() + k.slice(1), value: String(p[k]), color: STATUS_COLORS[k] }))} />;
            }}
          />
          {keys.map((k, i) => (
            <Bar key={k} dataKey={k} stackId="s" fill={STATUS_COLORS[k]} stroke="#fff" strokeWidth={2}
              radius={i === keys.length - 1 ? [4, 4, 0, 0] : 0} isAnimationActive={false} maxBarSize={36} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export interface MonthPoint {
  month: string;
  rate: number | null;
  attended: number;
  considered: number;
  excused: number;
}

/** A student's attendance rate per month. */
export function MonthlyRateChart({ data }: { data: MonthPoint[] }) {
  const t = useT();
  const points = data.map((d) => ({ ...d, ratePct: d.rate == null ? null : Math.round(d.rate * 1000) / 10 }));
  return (
    <div role="img" aria-label={t("Attendance rate by month")} className="h-48 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey="month" tickFormatter={fmtMonth} stroke={AXIS} tick={{ fill: INK_MUTED, fontSize: 11 }} tickLine={false} />
          <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(v) => `${v}%`} stroke={AXIS} tick={{ fill: INK_MUTED, fontSize: 11 }} tickLine={false} axisLine={false} />
          <Tooltip
            cursor={{ fill: "rgba(15,23,42,0.04)" }}
            content={({ active, payload }: TooltipContentProps<ValueType, NameType>) => {
              const p = active && payload?.[0]?.payload as MonthPoint | undefined;
              if (!p) return null;
              return <TooltipBox title={fmtMonth(p.month)} rows={[
                { label: "Attendance", value: pct(p.rate) },
                { label: "Attended", value: `${p.attended} of ${p.considered}` },
                ...(p.excused ? [{ label: "Excused", value: String(p.excused) }] : []),
              ]} />;
            }}
          />
          <Bar dataKey="ratePct" fill={LINE} radius={[4, 4, 0, 0]} maxBarSize={40} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
