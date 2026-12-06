"use client";

// MobilitySessionsClient.tsx — gc-fitness#1734 (D7): interactive shell for
// MobilitySessionsWidget. Reuses the WorkoutTrendsClient bucketing / chart in its
// `mobility` variant (sessions + minutes, no volume) so the two frequency charts on the
// profile stay visually identical.

import { WorkoutTrendsClient, type WorkoutTrendPoint } from "./WorkoutTrendsClient";
import type { TrendRangeKey } from "./trend-range";

export interface MobilitySessionsClientProps {
  points: WorkoutTrendPoint[];
  today: string;
  rangeStarts: Record<TrendRangeKey, string>;
  labels: {
    title: string;
    empty: string;
    statSessions: string;
    statMinutes: string;
    minutesUnit: string;
    barLabel: string;
    ranges: Record<TrendRangeKey, string>;
  };
}

export function MobilitySessionsClient({
  points,
  today,
  rangeStarts,
  labels,
}: MobilitySessionsClientProps) {
  return (
    <WorkoutTrendsClient
      variant="mobility"
      points={points}
      today={today}
      rangeStarts={rangeStarts}
      labels={{
        title: labels.title,
        empty: labels.empty,
        statWorkouts: labels.statSessions,
        statMinutes: labels.statMinutes,
        minutesUnit: labels.minutesUnit,
        barLabel: labels.barLabel,
        ranges: labels.ranges,
      }}
    />
  );
}
