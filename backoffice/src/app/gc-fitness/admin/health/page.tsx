import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/gc-fitness/page-header";
import { PillTabs } from "@/components/gc-fitness/pill-tabs";
import { getCurrentAdmin } from "@/lib/gc-fitness/auth-helpers";
import { loadHealthDashboard } from "@/lib/gc-fitness/health/load-health";
import { formatReasonValues, ms, p95Band, pct, signedPct, THRESHOLDS, worst } from "@/lib/gc-fitness/health/thresholds";
import {
  HEALTH_WINDOWS,
  isHealthWindow,
  WINDOW_SPEC,
  type FlowHealth,
  type FlowValue,
  type HealthStatus,
  type HealthWindow,
  type Reason,
} from "@/lib/gc-fitness/health/types";
import { sectionMetadata } from "@/lib/gc-fitness/page-metadata";

import { EndpointsTable } from "./_components/EndpointsTable";
import { HealthSparkline } from "./_components/HealthSparkline";
import { HealthTile, StatusBadge } from "./_components/HealthTile";

export const generateMetadata = () => sectionMetadata("adminPanel");

export const dynamic = "force-dynamic";

const TZ = "America/Argentina/Buenos_Aires";

export default async function HealthPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  try {
    await getCurrentAdmin();
  } catch (err) {
    const message = err instanceof Error ? err.message : "Forbidden";
    if (message === "Forbidden") redirect("/gc-fitness/forbidden");
    throw err;
  }

  const t = await getTranslations("admin.health");
  const locale = await getLocale();
  const sp = await searchParams;
  const window: HealthWindow = isHealthWindow(sp.window) ? sp.window : "24h";
  const data = await loadHealthDashboard(window);
  const spec = WINDOW_SPEC[window];

  const statusLabel = (s: HealthStatus) => t(`status.${s}`);
  const reason = (r: Reason) => (r.key === "logSample" ? (r.text ?? "") : t(`reasons.${r.key}`, formatReasonValues(r.values, locale)));
  const flowValue = (v: FlowValue): string => {
    switch (v.kind) {
      case "pct":
        return pct(v.rate, locale);
      case "ratio":
        return `${v.a.toLocaleString(locale)} / ${v.b.toLocaleString(locale)}`;
      case "count":
        return v.n.toLocaleString(locale);
      default:
        return "—";
    }
  };
  const fmtTime = (ts: number) =>
    new Date(ts).toLocaleString(locale, { timeZone: TZ, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

  const totals = data.endpoints.reduce(
    (acc, e) => ({ total: acc.total + e.total, s5: acc.s5 + e.server5xx, c4: acc.c4 + e.client4xx }),
    { total: 0, s5: 0, c4: 0 },
  );
  const availability = totals.total ? 1 - totals.s5 / totals.total : null;
  const callables = data.endpoints.filter((e) => !e.background && e.p95Ms != null);
  const slowest = [...callables].sort((a, b) => (b.p95Ms ?? 0) - (a.p95Ms ?? 0))[0] ?? null;
  const red = data.endpoints.filter((e) => e.status === "crit");
  const amber = data.endpoints.filter((e) => e.status === "warn");
  const overall = worst(
    ...data.endpoints.map((e) => e.status),
    ...data.flows.map((f) => f.status),
    ...data.productFlows.map((f) => f.status),
  );

  // One render site for both flow sections: the `flows.items.<key>` / `sources.<key>` lookups
  // are dynamic keys (pinned by health-i18n.test.ts), so they must not multiply. The
  // `fn-flow` tiles share one message key and differ by `values.flow` (gc-fitness#1765),
  // hence the compound React key.
  const flowTile = (f: FlowHealth) => (
    <HealthTile
      key={`${f.key}:${f.values.flow ?? ""}`}
      title={t(`flows.items.${f.key}.title`)}
      value={flowValue(f.value)}
      detail={t(`flows.items.${f.key}.detail`, { ...f.values, delta: signedPct(f.delta, locale) })}
      status={f.status}
      statusLabel={statusLabel(f.status)}
      reasons={f.reasons.map(reason)}
      source={t(`sources.${f.source}`)}
    >
      {f.spark ? <HealthSparkline requests={f.spark} windowSeconds={spec.seconds} /> : null}
    </HealthTile>
  );

  const errorRate = totals.total ? totals.s5 / totals.total : null;
  const availabilityStatus: HealthStatus =
    errorRate == null
      ? "unknown"
      : errorRate >= THRESHOLDS.endpoint.serverErrorCrit
        ? "crit"
        : errorRate >= THRESHOLDS.endpoint.serverErrorWarn
          ? "warn"
          : "ok";
  // Judged against the slowest service's OWN band (a mail-sending callable gets 5 s, not 2 s).
  const slowestBand = slowest ? p95Band(slowest.service) : null;
  const p95Status: HealthStatus =
    slowest?.p95Ms == null || !slowestBand
      ? "unknown"
      : slowest.p95Ms >= slowestBand.critMs
        ? "crit"
        : slowest.p95Ms >= slowestBand.warnMs
          ? "warn"
          : "ok";
  const outOfBandStatus: HealthStatus = red.length ? "crit" : amber.length ? "warn" : data.endpoints.length ? "ok" : "unknown";

  return (
    <div className="gc-page flex flex-col gap-6">
      <PageHeader
        title={
          <span className="inline-flex items-center gap-3">
            {t("title")} <StatusBadge status={overall} label={statusLabel(overall)} className="text-xs" />
          </span>
        }
        subtitle={t("subtitle", { window: t(`windows.${window}`), from: fmtTime(data.rangeStart), to: fmtTime(data.rangeEnd) })}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <PillTabs
              size="sm"
              activeKey={window}
              items={HEALTH_WINDOWS.map((w) => ({ key: w, label: w, href: `/gc-fitness/admin/health?window=${w}` }))}
            />
            <Button asChild variant="outline" className="rounded-full">
              <Link href="/gc-fitness/admin">
                <ArrowLeft className="size-4" /> {t("backToAdmin")}
              </Link>
            </Button>
          </div>
        }
      />

      {data.degraded.length > 0 ? (
        <div
          data-testid="health-degraded"
          className="rounded-2xl border border-[color:var(--badge-warning-border)] bg-[color:var(--badge-warning-bg)] px-4 py-3 text-sm text-[color:var(--badge-warning-fg)]"
        >
          <p className="font-medium">{t("degraded.title")}</p>
          <ul className="mt-1 list-disc pl-5 text-xs">
            {data.degraded.map((d) => (
              <li key={d.source}>
                <span className="font-medium">{d.source}:</span> {d.message}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label={t("summary.aria")}>
        <HealthTile
          title={t("summary.availability.title")}
          value={availability == null ? "—" : pct(availability, locale, 2)}
          detail={t("summary.availability.detail", { total: totals.total.toLocaleString(locale), s5: totals.s5, c4: totals.c4 })}
          status={availabilityStatus}
          statusLabel={statusLabel(availabilityStatus)}
          reasons={availabilityStatus !== "ok" && availabilityStatus !== "unknown" ? [t("summary.availability.target", { target: pct(1 - THRESHOLDS.endpoint.serverErrorWarn, locale) })] : []}
          source={t("sources.cloudRun")}
        />
        <HealthTile
          title={t("summary.errorRate.title")}
          value={errorRate == null ? "—" : pct(errorRate, locale, 2)}
          detail={t("summary.errorRate.detail", { warn: pct(THRESHOLDS.endpoint.serverErrorWarn, locale), crit: pct(THRESHOLDS.endpoint.serverErrorCrit, locale) })}
          status={availabilityStatus}
          statusLabel={statusLabel(availabilityStatus)}
          source={t("sources.cloudRun")}
        />
        <HealthTile
          title={t("summary.p95.title")}
          value={slowest?.p95Ms != null ? ms(slowest.p95Ms, locale) : "—"}
          detail={slowest ? slowest.service : t("summary.p95.none")}
          status={p95Status}
          statusLabel={statusLabel(p95Status)}
          reasons={p95Status !== "ok" && p95Status !== "unknown" && slowestBand ? [t("summary.p95.target", { target: ms(slowestBand.warnMs, locale) })] : []}
          source={t("sources.cloudRunLatency")}
        />
        <HealthTile
          title={t("summary.outOfBand.title")}
          value={t("summary.outOfBand.value", { red: red.length, amber: amber.length })}
          detail={t("summary.outOfBand.detail", { count: data.endpoints.length })}
          status={outOfBandStatus}
          statusLabel={statusLabel(outOfBandStatus)}
          reasons={[...red, ...amber].slice(0, 4).map((e) => `${e.service}: ${e.reasons.map(reason).join("; ")}`)}
          source={t("sources.cloudRun")}
        />
      </section>

      <section className="flex flex-col gap-3" aria-label={t("flows.aria")}>
        <h2 className="text-lg font-semibold">{t("flows.title")}</h2>
        <p className="-mt-2 text-sm text-muted-foreground">{t("flows.subtitle")}</p>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {data.flows.map(flowTile)}
          {data.flows.length === 0 ? <p className="text-sm text-muted-foreground">{t("flows.empty")}</p> : null}
        </div>
      </section>

      <section className="flex flex-col gap-3" aria-label={t("productFlows.aria")} data-testid="health-product-flows">
        <h2 className="text-lg font-semibold">{t("productFlows.title")}</h2>
        <p className="-mt-2 text-sm text-muted-foreground">{t("productFlows.subtitle")}</p>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {data.productFlows.map(flowTile)}
          {data.productFlows.length === 0 ? <p className="text-sm text-muted-foreground">{t("productFlows.empty")}</p> : null}
        </div>
      </section>

      <section className="flex flex-col gap-3" aria-label={t("endpoints.aria")}>
        <h2 className="text-lg font-semibold">{t("endpoints.title")}</h2>
        <p className="-mt-2 text-sm text-muted-foreground">{t("endpoints.subtitle")}</p>
        <Card>
          <CardContent className="p-0">
            <EndpointsTable endpoints={data.endpoints} windowSeconds={spec.seconds} />
          </CardContent>
        </Card>
      </section>

      <section className="text-xs text-muted-foreground">
        {t("thresholdsFooter", {
          availability: pct(1 - THRESHOLDS.endpoint.serverErrorWarn, locale),
          errWarn: pct(THRESHOLDS.endpoint.serverErrorWarn, locale),
          errCrit: pct(THRESHOLDS.endpoint.serverErrorCrit, locale),
          p95Warn: ms(THRESHOLDS.endpoint.callableP95WarnMs, locale),
          p95Crit: ms(THRESHOLDS.endpoint.callableP95CritMs, locale),
          signInWarn: pct(THRESHOLDS.signIn.failureWarnRate, locale),
          signInCrit: pct(THRESHOLDS.signIn.failureCritRate, locale),
          webAbandon: pct(THRESHOLDS.appleWeb.abandonCritRate, locale),
          denied: pct(THRESHOLDS.firestoreDenied.critRate, locale),
        })}{" "}
        {t("productThresholdsFooter", {
          baseline: THRESHOLDS.productFlow.minBaseline,
          dropWarn: pct(THRESHOLDS.productFlow.dropWarnRatio, locale, 0),
          dropCrit: pct(THRESHOLDS.productFlow.dropCritRatio, locale, 0),
          abandonWarn: pct(THRESHOLDS.workoutAbandon.warnRate, locale, 0),
          abandonCrit: pct(THRESHOLDS.workoutAbandon.critRate, locale, 0),
          prMin: THRESHOLDS.progressiveOverload.minCompleted,
          prWarn: pct(THRESHOLDS.progressiveOverload.prShareWarnRate, locale, 0),
        })}{" "}
        {t("appsThresholdsFooter", {
          clientWarn: THRESHOLDS.clientErrors.warnCount,
          clientCrit: THRESHOLDS.clientErrors.critCount,
          fnFailed: THRESHOLDS.functionFlow.failedCritCount,
          fnRate: pct(THRESHOLDS.functionFlow.failedCritRate, locale, 0),
          fnMin: THRESHOLDS.functionFlow.minAttemptsForRate,
          watchUsers: THRESHOLDS.watch.critUsers,
        })}{" "}
        <code>src/lib/gc-fitness/health/thresholds.ts</code>
      </section>
    </div>
  );
}
