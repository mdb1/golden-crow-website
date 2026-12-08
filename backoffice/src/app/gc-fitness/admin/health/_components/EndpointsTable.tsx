import { getLocale, getTranslations } from "next-intl/server";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatReasonValues, ms, pct } from "@/lib/gc-fitness/health/thresholds";
import type { EndpointHealth, HealthStatus } from "@/lib/gc-fitness/health/types";

import { HealthSparkline } from "./HealthSparkline";
import { StatusBadge } from "./HealthTile";

export async function EndpointsTable({ endpoints, windowSeconds }: { endpoints: EndpointHealth[]; windowSeconds: number }) {
  const t = await getTranslations("admin.health");
  const locale = await getLocale();
  const statusLabel = (s: HealthStatus) => t(`status.${s}`);
  if (endpoints.length === 0) {
    return <p className="p-6 text-sm text-muted-foreground">{t("endpoints.empty")}</p>;
  }
  return (
    <Table data-testid="health-endpoints">
      <TableHeader>
        <TableRow>
          <TableHead>{t("endpoints.service")}</TableHead>
          <TableHead className="text-right">{t("endpoints.requests")}</TableHead>
          <TableHead className="text-right">2xx</TableHead>
          <TableHead className="text-right">4xx</TableHead>
          <TableHead className="text-right">5xx</TableHead>
          <TableHead className="text-right">p50</TableHead>
          <TableHead className="text-right">p95</TableHead>
          <TableHead className="w-40">{t("endpoints.traffic")}</TableHead>
          <TableHead>{t("endpoints.status")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {endpoints.map((e) => (
          <TableRow key={e.service} data-status={e.status}>
            <TableCell className="font-mono text-xs">
              {e.service}
              {e.background ? (
                <span className="ml-2 rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">{t("endpoints.background")}</span>
              ) : null}
            </TableCell>
            <TableCell className="text-right tabular-nums">{e.total.toLocaleString(locale)}</TableCell>
            <TableCell className="text-right tabular-nums">{e.ok2xx.toLocaleString(locale)}</TableCell>
            <TableCell className="text-right tabular-nums">
              {e.client4xx}
              {e.total ? <span className="ml-1 text-[11px] text-muted-foreground">({pct(e.clientErrorRate, locale)})</span> : null}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {e.server5xx}
              {e.total ? <span className="ml-1 text-[11px] text-muted-foreground">({pct(e.errorRate, locale)})</span> : null}
            </TableCell>
            <TableCell className="text-right tabular-nums">{e.p50Ms != null ? ms(e.p50Ms, locale) : "—"}</TableCell>
            <TableCell className="text-right tabular-nums">{e.p95Ms != null ? ms(e.p95Ms, locale) : "—"}</TableCell>
            <TableCell>
              <HealthSparkline
                requests={e.requests}
                errors={e.errors}
                windowSeconds={windowSeconds}
                height={28}
                tone={e.status === "crit" ? "crit" : e.status === "warn" ? "warn" : "neutral"}
              />
            </TableCell>
            <TableCell>
              <div className="flex flex-col gap-1">
                <StatusBadge status={e.status} label={statusLabel(e.status)} />
                {e.reasons.length ? (
                  <span className="text-[11px] text-muted-foreground">
                    {e.reasons.map((r) => t(`reasons.${r.key}`, formatReasonValues(r.values, locale))).join(" · ")}
                  </span>
                ) : null}
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
