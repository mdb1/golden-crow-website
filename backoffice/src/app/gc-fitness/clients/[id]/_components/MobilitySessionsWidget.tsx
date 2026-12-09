// MobilitySessionsWidget.tsx — gc-fitness#1734 (D7): «Sesiones de movilidad».
//
// The mobility twin of WorkoutTrendsWidget: completed mobility sessions per bucket (daily
// for ≤30d, weekly beyond) with the same TrendRangeSelector, plus sessions / minutes
// totals for the range. No volume, no PRs — a mobility session is duration and drills.
//
// Reads nothing of its own: it takes the `mobility` half of the React-cached
// `loadWorkoutTrendPoints`, so turning this chart on costs no extra Firestore read
// when «Volumen y entrenamientos» is also on.

import { getTranslations } from "next-intl/server";

import { civilDateFormat } from "@/lib/gc-fitness/civil-date";
import { addCivilDays } from "./trend-range";
import { loadWorkoutTrendPoints, TREND_MAX_LOOKBACK_DAYS } from "./workout-trend-points";
import { MobilitySessionsClient } from "./MobilitySessionsClient";

export interface MobilitySessionsWidgetProps {
  clientId: string;
  timezone: string;
}

export async function MobilitySessionsWidget({
  clientId,
  timezone,
}: MobilitySessionsWidgetProps) {
  const t = await getTranslations("clients.detail.mobilitySessions");

  const today = civilDateFormat(new Date(), timezone);
  const { mobility: points } = await loadWorkoutTrendPoints(clientId, timezone);

  const rangeStarts = {
    all: addCivilDays(today, -(TREND_MAX_LOOKBACK_DAYS - 1)),
    "90": addCivilDays(today, -89),
    "30": addCivilDays(today, -29),
    "7": addCivilDays(today, -6),
  };

  return (
    <MobilitySessionsClient
      points={points}
      today={today}
      rangeStarts={rangeStarts}
      labels={{
        title: t("title"),
        empty: t("empty"),
        statSessions: t("statSessions"),
        statMinutes: t("statMinutes"),
        minutesUnit: t("minutesUnit"),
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
