import type { ReactNode } from "react";

import { Card, CardContent } from "@/components/ui/card";
import type { HealthStatus } from "@/lib/gc-fitness/health/types";
import { cn } from "@/lib/utils";

export type StatusLabels = Record<HealthStatus, string>;

const STATUS_CLASS: Record<HealthStatus, string> = {
  ok: "border-[color:var(--badge-success-border)] bg-[color:var(--badge-success-bg)] text-[color:var(--badge-success-fg)]",
  warn: "border-[color:var(--badge-warning-border)] bg-[color:var(--badge-warning-bg)] text-[color:var(--badge-warning-fg)]",
  crit: "border-[color:var(--badge-rose-border)] bg-[color:var(--badge-rose-bg)] text-[color:var(--badge-rose-fg)]",
  unknown: "border-border bg-muted/60 text-muted-foreground",
};

const DOT_CLASS: Record<HealthStatus, string> = {
  ok: "bg-emerald-500",
  warn: "bg-amber-500",
  crit: "bg-rose-500",
  unknown: "bg-muted-foreground/50",
};

export function StatusBadge({ status, label, className }: { status: HealthStatus; label: string; className?: string }) {
  return (
    <span
      data-testid={`health-status-${status}`}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold",
        STATUS_CLASS[status],
        className,
      )}
    >
      <span className={cn("size-1.5 rounded-full", DOT_CLASS[status])} aria-hidden />
      {label}
    </span>
  );
}

/** A traffic-light tile: title, headline value, detail, reasons, optional sparkline. */
export function HealthTile({
  title,
  value,
  detail,
  status,
  statusLabel,
  reasons,
  source,
  children,
}: {
  title: ReactNode;
  value: ReactNode;
  detail?: ReactNode;
  status: HealthStatus;
  statusLabel: string;
  reasons?: string[];
  source?: string;
  children?: ReactNode;
}) {
  return (
    <Card
      data-testid="health-tile"
      data-status={status}
      className={cn(
        "h-full border-l-4",
        status === "crit" && "border-l-rose-500",
        status === "warn" && "border-l-amber-500",
        status === "ok" && "border-l-emerald-500",
        status === "unknown" && "border-l-border",
      )}
    >
      <CardContent className="flex h-full flex-col gap-2">
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm font-medium text-muted-foreground">{title}</p>
          <StatusBadge status={status} label={statusLabel} />
        </div>
        <p className="text-2xl font-semibold tabular-nums">{value}</p>
        {detail ? <p className="text-xs text-muted-foreground">{detail}</p> : null}
        {reasons && reasons.length > 0 ? (
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs">
            {reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        ) : null}
        {children}
        {source ? <p className="mt-auto pt-1 text-[11px] text-muted-foreground/80">{source}</p> : null}
      </CardContent>
    </Card>
  );
}
