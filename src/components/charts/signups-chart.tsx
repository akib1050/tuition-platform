"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/lib/i18n/client";

/** New portals per week. One series, so no legend; values in the tooltip. */
export function SignupsChart({ data }: { data: { week: string; count: number }[] }) {
  const t = useT();
  const fmt = (iso: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
  return (
    <div role="img" aria-label={t("New portals per week")} className="h-40 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -24 }}>
          <CartesianGrid stroke="#e7e7e7" vertical={false} />
          <XAxis dataKey="week" tickFormatter={fmt} stroke="#c2c2c2" tick={{ fill: "#64748b", fontSize: 11 }} tickLine={false} />
          <YAxis allowDecimals={false} stroke="#c2c2c2" tick={{ fill: "#64748b", fontSize: 11 }} tickLine={false} axisLine={false} />
          <Tooltip cursor={{ fill: "rgba(15,23,42,0.04)" }} labelFormatter={(l) => `Week of ${fmt(String(l))}`} formatter={(v) => [String(v), "New portals"]} />
          <Bar dataKey="count" fill="#2370cd" radius={[4, 4, 0, 0]} maxBarSize={32} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
