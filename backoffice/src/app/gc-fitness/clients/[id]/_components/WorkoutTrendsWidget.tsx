// WorkoutTrendsWidget.tsx — Per-client workout frequency with a time-range
// selector (All time / 90d / 30d / 7d). Async React Server Component.
//
// Replaces RecentWorkoutsWidget (recent sessions now live in the calendar /
// daily timeline). Surfaces how hard a client is hitting their training:
// a bar chart of sessions-per-bucket (daily for ≤30d, weekly beyond) plus
// summary stats — total workouts, completed sets, and tonnage (kg) — for
// the selected range.
//
// Query budget: 1 read, shared with MobilitySessionsWidget through the
// React-cached `loadWorkoutTrendPoints` (workout-trend-points.ts). Each log
// is reduced to a lightweight point { date, sets, volumeKg, durationMinutes }
// before crossing to the client so the heavy sets[] arrays never ship.
//
// gc-fitness#1734 (D2) — STRENGTH ONLY. A mobility session is not a workout
// here: it has its own chart («Sesiones de movilidad») and never counts toward
// these totals.

import { getTranslations } from "next-intl/server";

import { civilDateFormat } from "@/lib/gc-fitness/civil-date";
import { addCivilDays } from "./trend-range";
import { loadWorkoutTrendPoints, TREND_MAX_LOOKBACK_DAYS } from "./workout-trend-points";
import { WorkoutTrendsClient } from "./WorkoutTrendsClient";

export interface WorkoutTrendsWidgetProps {
  clientId: string;
  timezone: string;
}

export async function WorkoutTrendsWidget({
  clientId,
  timezone,
}: WorkoutTrendsWidgetProps) {
  const t = await getTranslations("clients.detail.workoutTrends");

  const today = civilDateFormat(new Date(), timezone);
  const { strength: points } = await loadWorkoutTrendPoints(clientId, timezone);

  // Anchor every range to today so empty trailing days still render in the
  // bar chart (a gap reads as "no training", not a missing bucket).
  const rangeStarts = {
    all: addCivilDays(today, -(TREND_MAX_LOOKBACK_DAYS - 1)),
    "90": addCivilDays(today, -89),
    "30": addCivilDays(today, -29),
    "7": addCivilDays(today, -6),
  };

  return (
    <WorkoutTrendsClient
      points={points}
      today={today}
      rangeStarts={rangeStarts}
      labels={{
        title: t("title"),
        empty: t("empty"),
        statWorkouts: t("statWorkouts"),
        statSets: t("statSets"),
        statVolume: t("statVolume"),
        volumeUnit: t("volumeUnit"),
        barLabel: t("barLabel"),
        ranges: {
          all: t("rangeAll"),
          "90": t("range90"),
          "30": t("range30"),
          "7": t("range7"),
        },
      }}
    />
  );
}
