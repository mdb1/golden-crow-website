"use client";

// workout-kind-segmented-control.tsx — gc-fitness#1734 (D3).
//
// The «Tipo de rutina» pill toggle of the template form: «Entrenamiento» / «Movilidad». Same
// pill treatment as the library's Todos / Creados por mí toggle so the two surfaces read alike.
// Pure presentational: the form owns the value (react-hook-form `field`).

import { cn } from "@/lib/utils";
import { WORKOUT_KINDS, type WorkoutKind } from "@/lib/gc-fitness/workout-kind";

export function WorkoutKindSegmentedControl({
  value,
  onChange,
  ariaLabel,
  labels,
  size = "md",
}: {
  value: WorkoutKind;
  onChange: (next: WorkoutKind) => void;
  ariaLabel: string;
  labels: Record<WorkoutKind, string>;
  size?: "sm" | "md";
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className="inline-flex w-fit items-center gap-1 rounded-full bg-muted/70 p-1"
    >
      {WORKOUT_KINDS.map((kind) => {
        const selected = value === kind;
        return (
          <button
            key={kind}
            type="button"
            role="radio"
            aria-checked={selected}
            data-testid={`workout-kind-${kind}`}
            data-active={selected}
            onClick={() => onChange(kind)}
            className={cn(
              "rounded-full font-medium transition-colors",
              size === "sm" ? "min-h-8 px-3 py-1 text-xs" : "min-h-9 px-4 py-1.5 text-sm",
              selected
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {labels[kind]}
          </button>
        );
      })}
    </div>
  );
}
