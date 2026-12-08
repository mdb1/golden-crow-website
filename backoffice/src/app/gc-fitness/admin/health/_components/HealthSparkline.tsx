"use client";

import { Area, AreaChart, ResponsiveContainer, Tooltip } from "recharts";

import type { SeriesPoint } from "@/lib/gc-fitness/health/types";

const TZ = "America/Argentina/Buenos_Aires";

function fmt(t: number, windowSeconds: number): string {
  const d = new Date(t);
  return windowSeconds > 86_400
    ? d.toLocaleString("es-AR", { timeZone: TZ, weekday: "short", hour: "2-digit", minute: "2-digit" })
    : d.toLocaleTimeString("es-AR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
}

/**
 * A tiny area chart: requests per bucket, with the 5xx per bucket as a second
 * (rose) area when provided. No axes — the tooltip carries the numbers.
 */
export function HealthSparkline({
  requests,
  errors,
  windowSeconds,
  height = 36,
  tone = "neutral",
}: {
  requests: SeriesPoint[];
  errors?: SeriesPoint[];
  windowSeconds: number;
  height?: number;
  tone?: "neutral" | "crit" | "warn";
}) {
  const errByT = new Map((errors ?? []).map((p) => [p.t, p.v]));
  const data = requests.map((p) => ({ t: p.t, req: p.v, err: errByT.get(p.t) ?? 0 }));
  const stroke = tone === "crit" ? "var(--chart-2)" : tone === "warn" ? "var(--chart-4)" : "var(--chart-1)";
  if (data.every((d) => d.req === 0)) {
    return <div className="text-[11px] text-muted-foreground" style={{ height }} aria-label="sin tráfico" />;
  }
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
          <Tooltip
            cursor={{ stroke, strokeOpacity: 0.3 }}
            contentStyle={{ fontSize: 11, padding: "4px 8px", borderRadius: 8 }}
            labelFormatter={(t) => fmt(Number(t), windowSeconds)}
            formatter={(value, name) => [String(value), name === "req" ? "pedidos" : "5xx"]}
          />
          <Area type="monotone" dataKey="req" stroke={stroke} fill={stroke} fillOpacity={0.18} strokeWidth={1.5} isAnimationActive={false} />
          {errors ? (
            <Area type="monotone" dataKey="err" stroke="var(--chart-2)" fill="var(--chart-2)" fillOpacity={0.35} strokeWidth={1} isAnimationActive={false} />
          ) : null}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
