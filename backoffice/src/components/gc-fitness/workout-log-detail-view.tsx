"use client";

// workout-log-detail-view.tsx
//
// THE single, canonical "real workout detail" body — the rich logged-actuals
// view (status/RPE/notes + per-exercise completed sets with timestamps and
// rest). Extracted from the recent-logs `/workouts/[logId]` page so the SAME
// view renders in every place a workout can be inspected:
//   - Recent Logs → /workouts/[logId] (full page)
//   - Calendar → WorkoutDetailDialog (modal, for COMPLETED assignments)
//
// Presentational only: it takes a fully-resolved `WorkoutLogDetail` (a plain
// serializable object, so a server component can fetch + pass it straight in)
// and renders the body. Action chrome (share image, open chat, edit, delete)
// stays with each host so the controls can adapt to the surface ("según
// contexto"): the calendar host adds edit/delete, the recent-logs host adds
// back/chat. This is a client component (uses `useTranslations`) and renders
// fine inside both server pages and client dialogs.

import { Trophy, Dumbbell, Gauge, NotebookText } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ProgressiveOverloadBadge } from "@/components/gc-fitness/progressive-overload-badge";
import { WorkoutKindBadge } from "@/components/gc-fitness/workout-kind-badge";
import type { WorkoutLogDetail } from "@/lib/gc-fitness/recent-logs-actions";
import { WorkoutHeartRateChart } from "@/components/gc-fitness/workout-heart-rate-chart";
// quick-260714-m57 (#403) — W/F/D badge on logged sets in "Detalle de series".
import {
  SET_TYPE_BADGE_CLASS,
  SET_TYPE_LABELS_ES,
  SET_TYPE_LETTERS,
} from "@/lib/gc-fitness/set-type";
// gc-fitness #1623 — per-set effort (RPE) logged by the client.
import { formatRpe, rirFromRpe } from "@/lib/gc-fitness/set-effort";
// gc-fitness #1646 — the coach reads kg; a client who uses lb also gets the lb they typed.
import { coachLoadText, type WeightUnits } from "@/lib/gc-fitness/weight-units";
import { coachDistanceText } from "@/lib/gc-fitness/distance-format";

/** Compact "previous PR" value for the PR row: duration for time PRs, else
 * "{weight} kg × {reps}" (issue #405). */
function prPreviousText(
  prev: NonNullable<WorkoutLogDetail["sets"][number]["prPrevious"]>,
  clientUnits: WeightUnits | undefined,
  locale: string,
): string {
  if (prev.distanceMeters != null && prev.distanceMeters > 0) {
    return coachDistanceText(prev.distanceMeters, clientUnits, locale);
  }
  if (prev.durationSeconds !== null) return `${prev.durationSeconds}s`;
  return `${coachLoadText(prev.weightKg, clientUnits, locale)} × ${prev.reps}`;
}

// Stable HSL palette — assigns each distinct exerciseId a recognisable
// accent so the per-exercise blocks read at a glance.
const EXERCISE_COLORS = [
  { ring: "ring-category-1/50", chip: "bg-category-1/15 text-category-1" },
  { ring: "ring-category-2/50", chip: "bg-category-2/15 text-category-2" },
  { ring: "ring-category-3/50", chip: "bg-category-3/15 text-category-3" },
  { ring: "ring-category-4/50", chip: "bg-category-4/15 text-category-4" },
  { ring: "ring-category-5/50", chip: "bg-category-5/15 text-category-5" },
  { ring: "ring-category-7/50", chip: "bg-category-7/15 text-category-7" },
  { ring: "ring-category-6/50", chip: "bg-category-6/15 text-category-6" },
  { ring: "ring-category-8/50", chip: "bg-category-8/15 text-category-8" },
];

interface ExerciseGroup {
  exerciseId: string;
  exerciseName: string;
  sets: WorkoutLogDetail["sets"];
  topWeight: number | null;
  hasPR: boolean;
  supersetGroup: string | null;
}

function groupSetsByExercise(sets: WorkoutLogDetail["sets"]): ExerciseGroup[] {
  // Preserve the order in which each exerciseId first appeared so the
  // visual layout matches the workout flow.
  const order: string[] = [];
  const buckets = new Map<string, ExerciseGroup>();
  for (const set of sets) {
    const key = set.exerciseId || set.exerciseName;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        exerciseId: key,
        exerciseName: set.exerciseName,
        sets: [],
        topWeight: null,
        hasPR: false,
        supersetGroup: set.supersetGroup,
      };
      buckets.set(key, bucket);
      order.push(key);
    }
    bucket.sets.push(set);
    if (set.metric !== "time" && set.weight !== null) {
      bucket.topWeight =
        bucket.topWeight === null ? set.weight : Math.max(bucket.topWeight, set.weight);
    }
    if (set.isPR) bucket.hasPR = true;
  }
  return order.map((id) => buckets.get(id)!);
}

export function WorkoutLogDetailView({ detail }: { detail: WorkoutLogDetail }) {
  const t = useTranslations("recentLogs.workoutDetail");
  // #747 sibling: the zone was already explicit here, the LOCALE was not — an
  // `undefined` locale is the runtime's, so a Spanish UI printed "Aug 04".
  const locale = useLocale();
  const groups = groupSetsByExercise(detail.sets);
  const restMap = restBySetLogId(detail.sets);
  const completedAtForDisplay = resolveCompletedAtForDisplay(detail);
  const sessionDate = formatDateOnly(
    completedAtForDisplay ?? detail.startedAt,
    detail.clientTimezone,
    locale,
  );

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xl">
            <Dumbbell className="h-5 w-5" />
            {detail.clientName} · {detail.workoutName}
          </CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="text-[10px] font-normal uppercase tracking-wide">
              {(detail.source ?? "client") === "coach"
                ? t("sourceCoach")
                : t("sourceClient")}
            </Badge>
            {detail.progressiveOverload ? (
              <ProgressiveOverloadBadge label={t("progressiveOverloadTitle")} />
            ) : null}
            {/* gc-fitness#1734 — the session is a mobility routine (no volume / PR reading). */}
            <WorkoutKindBadge kind={detail.kind} />
          </div>
        </CardHeader>
        <CardContent className="grid gap-3 text-sm md:grid-cols-3">
          <Metric
            label={t("metricStatus")}
            value={
              detail.status === "completed"
                ? t("statusCompleted")
                : t("statusStarted")
            }
          />
          <Metric label={t("metricStarted")} value={formatDateTime(detail.startedAt, detail.clientTimezone, locale)} />
          <Metric
            label={t("metricCompleted")}
            value={formatDateTime(completedAtForDisplay, detail.clientTimezone, locale)}
          />
          <Metric label={t("metricExercises")} value={String(detail.exerciseCount)} />
          <Metric label={t("metricSetsLogged")} value={`${detail.completedSetCount}/${detail.setCount}`} />
          <Metric label={t("metricLogId")} value={detail.id} mono />
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Gauge className="h-4 w-4" />
              {t("rpeTitle")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {detail.rpe === null ? (
              <p className="text-sm text-muted-foreground">{t("rpeNotReported")}</p>
            ) : (
              <RpeMeter value={detail.rpe} label={t("rpeValue", { value: detail.rpe })} />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <NotebookText className="h-4 w-4" />
              {t("athleteNotesTitle")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {detail.athleteNotes ? (
              <p className="whitespace-pre-wrap text-sm">{detail.athleteNotes}</p>
            ) : (
              <p className="text-sm text-muted-foreground">{t("noAthleteNotes")}</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Above the set detail because it describes the SESSION, not a set — and
          it renders nothing at all when the workout has no series, which is
          most of them (no watch, no wearable). */}
      <WorkoutHeartRateChart series={detail.heartRate ?? null} />

      <Card>
        <CardHeader>
          <CardTitle>{t("setDetailTitle")}</CardTitle>
          {sessionDate ? (
            <p className="text-sm capitalize text-muted-foreground">
              {sessionDate}
            </p>
          ) : null}
        </CardHeader>
        <CardContent>
          {groups.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("noSetsLogged")}</p>
          ) : (
            <div className="flex flex-col gap-3">
              {groups.map((group, gIdx) => {
                const palette = EXERCISE_COLORS[gIdx % EXERCISE_COLORS.length];
                const isTimeGroup =
                  group.sets.length > 0 &&
                  group.sets.every((set) => set.metric === "time");
                return (
                  <div
                    key={group.exerciseId}
                    className={`rounded-2xl border bg-card p-4 ring-1 ${palette.ring}`}
                  >
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold ${palette.chip}`}
                        >
                          {gIdx + 1}
                        </span>
                        <h3 className="text-sm font-semibold">{group.exerciseName}</h3>
                        {group.supersetGroup ? (
                          <span
                            className="inline-flex items-center rounded-full border border-highlight/40 bg-highlight/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-highlight"
                            title="Superserie"
                          >
                            Superserie {group.supersetGroup}
                          </span>
                        ) : null}
                        {group.hasPR ? (
                          <span
                            className="inline-flex items-center gap-1 rounded-full bg-warning/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-warning"
                            title={t("prBadge")}
                          >
                            <Trophy className="h-3 w-3" />
                            {t("prBadge")}
                          </span>
                        ) : null}
                      </div>
                      <div className="flex items-center gap-3 text-xs text-muted-foreground">
                        <span>
                          {t("exerciseSetCount", { count: group.sets.length })}
                        </span>
                        <span>
                          {group.topWeight !== null
                            ? t("exerciseTopLoad", { load: coachLoadText(group.topWeight, detail.clientUnits, locale) })
                            : t("exerciseNoWeight")}
                        </span>
                      </div>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[420px] text-sm">
                        <thead className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                          <tr>
                            <th className="py-1.5 pr-3">{t("columnHash")}</th>
                            <th className="py-1.5 pr-3">
                              {isTimeGroup ? t("columnDuration") : t("columnReps")}
                            </th>
                            {!isTimeGroup ? (
                              <th className="py-1.5 pr-3">{t("columnWeight")}</th>
                            ) : null}
                            <th className="py-1.5 pr-3">{t("columnCompletedAt")}</th>
                            <th className="py-1.5 pr-3">Descanso</th>
                          </tr>
                        </thead>
                        <tbody>
                          {group.sets.map((set) => {
                            const isTimeSet = set.metric === "time";
                            return (
                              <tr
                                key={`${set.index}-${set.setLogId}`}
                                className={
                                  set.isPR
                                    ? "border-b bg-warning-soft last:border-b-0"
                                    : "border-b last:border-b-0"
                                }
                              >
                                <td className="py-2 pr-3">
                                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                    <span>{set.index}</span>
                                    {/* quick-260714-m57 (#403) — logged set
                                        type badge (W/F/D + name tooltip). */}
                                    {set.setType !== "normal" ? (
                                      <span
                                        title={SET_TYPE_LABELS_ES[set.setType]}
                                        aria-label={SET_TYPE_LABELS_ES[set.setType]}
                                        className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-bold ${SET_TYPE_BADGE_CLASS[set.setType]}`}
                                      >
                                        {SET_TYPE_LETTERS[set.setType]}
                                      </span>
                                    ) : null}
                                    {set.isPR ? (
                                      <span
                                        title={
                                          set.prEstimatedOneRM !== null
                                            ? t("prBadgeTitle", {
                                                value: Math.round(set.prEstimatedOneRM * 10) / 10,
                                              })
                                            : t("prBadge")
                                        }
                                      >
                                        <Trophy
                                          className="h-3.5 w-3.5 text-warning"
                                          aria-label={t("prBadge")}
                                        />
                                      </span>
                                    ) : null}
                                    {set.isPR && set.prPrevious ? (
                                      <span className="whitespace-nowrap text-[10px] text-muted-foreground">
                                        {t("prPreviousLabel", {
                                          value: prPreviousText(set.prPrevious, detail.clientUnits, locale),
                                        })}
                                      </span>
                                    ) : null}
                                  </div>
                                </td>
                                <td className="py-2 pr-3">
                                  {isTimeSet
                                    ? set.durationSeconds !== null
                                      ? `${set.durationSeconds}s`
                                      : t("emptyDash")
                                    : (set.reps ?? t("emptyDash"))}
                                  {/* gc-fitness #1649 — cardio: time · distance. */}
                                  {isTimeSet && set.distanceMeters != null && set.distanceMeters > 0 ? (
                                    <span data-testid="set-distance">
                                      {` · ${coachDistanceText(set.distanceMeters, detail.clientUnits, locale)}`}
                                    </span>
                                  ) : null}
                                  {/* #1623 — on a time-only block there is no
                                      weight column, so the RPE rides here. */}
                                  {isTimeGroup ? (
                                    <SetRpe rpe={set.rpe} locale={locale} />
                                  ) : null}
                                </td>
                                {!isTimeGroup ? (
                                  <td className="py-2 pr-3">
                                    {!isTimeSet && set.weight !== null
                                      ? coachLoadText(set.weight, detail.clientUnits, locale)
                                      : t("emptyDash")}
                                    <SetRpe rpe={set.rpe} locale={locale} />
                                  </td>
                                ) : null}
                                <td className="py-2 pr-3 text-muted-foreground">
                                  {formatTimeOnly(set.completedAt, detail.clientTimezone, locale)}
                                </td>
                                <td className="py-2 pr-3 text-muted-foreground">
                                  {restMap.has(set.setLogId)
                                    ? formatRest(restMap.get(set.setLogId)!)
                                    : t("emptyDash")}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/**
 * gc-fitness #1623 — muted "RPE 8" next to a logged set. The coach always sees
 * RPE (RIR is a client-only display mode); RIR goes in the tooltip. Renders
 * NOTHING when the set has no RPE so the row layout is unchanged.
 */
function SetRpe({ rpe, locale }: { rpe: number | undefined; locale: string }) {
  const t = useTranslations("recentLogs.workoutDetail");
  if (rpe === undefined) return null;
  const value = formatRpe(rpe, locale);
  const rir = formatRpe(rirFromRpe(rpe), locale);
  const title = t("setRpeTitle", { value, rir });
  return (
    <span
      data-testid="set-rpe"
      title={title}
      aria-label={title}
      className="ml-1.5 whitespace-nowrap text-xs text-muted-foreground tabular-nums"
    >
      {t("setRpe", { value })}
    </span>
  );
}

function Metric({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="rounded-2xl border p-3">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={`mt-1 ${mono ? "font-mono text-xs" : "font-medium"}`}>{value}</p>
    </div>
  );
}

function RpeMeter({ value, label }: { value: number; label: string }) {
  // Color ramps from emerald (light effort) to amber (8-9) to rose (10).
  const tone =
    value <= 4
      ? "bg-success"
      : value <= 7
        ? "bg-warning"
        : "bg-danger";
  const pct = Math.max(0, Math.min(100, value * 10));
  return (
    <div className="flex flex-col gap-2">
      <p className="text-2xl font-semibold tabular-nums">{label}</p>
      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
        <div className={`h-full ${tone}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

// `timeZone` is the CLIENT's IANA zone — REQUIRED. Omitting it would format
// in the host tz (UTC). The recent-logs server page resolves it; the calendar
// dialog gets it from the same WorkoutLogDetail builder.
function formatDateTime(iso: string | null, timeZone: string, locale: string): string {
  if (!iso) return "-";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString(locale, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  });
}

// Per-row timestamps only need the time — the date is shown once in the
// section header (it's the same day for the whole workout).
function formatTimeOnly(iso: string | null, timeZone: string, locale: string): string {
  if (!iso) return "-";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString(locale, {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  });
}

function formatDateOnly(iso: string | null, timeZone: string, locale: string): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(locale, {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone,
  });
}

function resolveCompletedAtForDisplay(detail: WorkoutLogDetail): string | null {
  const startedAt = detail.startedAt;
  const completedAt = detail.completedAt;
  const durationSeconds = detail.durationSeconds;

  if (completedAt && startedAt && completedAt !== startedAt) {
    return completedAt;
  }

  if (durationSeconds !== null && durationSeconds > 0 && startedAt) {
    const startMs = Date.parse(startedAt);
    if (!Number.isNaN(startMs)) {
      return new Date(startMs + durationSeconds * 1000).toISOString();
    }
  }

  return completedAt ?? startedAt;
}

// Human rest gap between two consecutive set timestamps.
function formatRest(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return s === 0 ? `${m}m` : `${m}m ${s}s`;
}

/**
 * Rest (seconds) BEFORE each set — the gap from the previous set's
 * completion. Keyed by setLogId. Computed across the flat, completion-ordered
 * set list so it reflects true inter-set rest even across supersets. First
 * set (and any non-positive/again-stamped gaps) → omitted.
 */
function restBySetLogId(
  sets: WorkoutLogDetail["sets"],
): Map<string, number> {
  const map = new Map<string, number>();
  for (let i = 1; i < sets.length; i += 1) {
    const prev = sets[i - 1].completedAt;
    const cur = sets[i].completedAt;
    if (!prev || !cur || !sets[i].setLogId) continue;
    const delta = Math.round(
      (new Date(cur).getTime() - new Date(prev).getTime()) / 1000,
    );
    if (Number.isFinite(delta) && delta > 0) {
      map.set(sets[i].setLogId, delta);
    }
  }
  return map;
}
