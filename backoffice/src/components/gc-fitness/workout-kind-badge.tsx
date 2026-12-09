"use client";

// workout-kind-badge.tsx — gc-fitness#1734 (D2 «mostrar CON badge»).
//
// The «Movilidad» marker a mobility routine carries wherever it is SHOWN (template library,
// calendar chips, assignment detail, recent-logs feed, workout detail). Strength renders
// nothing: the badge exists to flag the exception, not to label every row.

import { StretchHorizontal } from "lucide-react";
import { useTranslations } from "next-intl";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { WorkoutKind } from "@/lib/gc-fitness/workout-kind";

export function WorkoutKindBadge({
  kind,
  className,
  compact = false,
}: {
  kind: WorkoutKind | null | undefined;
  className?: string;
  /** Icon-only glyph for the tight calendar chips (the label goes in the tooltip). */
  compact?: boolean;
}) {
  const t = useTranslations("common.workoutKind");
  if (kind !== "mobility") return null;
  const label = t("mobility");
  if (compact) {
    return (
      <span title={label} className={cn("inline-flex shrink-0", className)}>
        <StretchHorizontal className="size-2.5 opacity-80" aria-label={label} />
      </span>
    );
  }
  return (
    <Badge
      variant="outline"
      data-testid="workout-kind-badge-mobility"
      className={cn(
        "gap-1 border-info/40 bg-info-soft font-normal text-info [&>svg]:size-3",
        className,
      )}
    >
      <StretchHorizontal aria-hidden="true" />
      {label}
    </Badge>
  );
}
