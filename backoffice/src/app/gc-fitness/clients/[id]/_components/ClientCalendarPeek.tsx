"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { staleAwareQueryCaches } from "@/lib/gc-fitness/stale-aware-query-caches";
import {
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  ChevronLeftIcon,
  ChevronRightIcon,
  Dumbbell,
  History,
  Loader2,
  User,
  XCircle,
} from "lucide-react";

import { toast } from "sonner";

import {
  getClientCalendarPeek,
  type ClientCalendarPeekPayload,
} from "@/lib/gc-fitness/client-calendar-peek-actions";
import {
  moveAssignment,
  type MonthWorkoutChip,
} from "@/lib/gc-fitness/schedule-month-actions";
import { formatCivilDateLabel } from "@/lib/gc-fitness/civil-date";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { HabitChip } from "@/components/gc-fitness/schedule/habit-chip";
import { MoveAssignmentDialog } from "@/components/gc-fitness/schedule/move-assignment-dialog";
import { ClientWeekMuscleMap } from "./ClientWeekMuscleMap";
import { WorkoutDetailDialog } from "@/components/gc-fitness/schedule/workout-detail-dialog";

const DAY_MS = 86_400_000;

// Workout-only card row data. Habits render separately as compact
// HabitChip pills (issue #447 — same visual hierarchy as the Agenda).
type PeekItem = {
  id: string;
  /** Raw MonthWorkoutChip.id = the assignment doc id, used to open the
   * WorkoutDetailDialog (issue #449 follow-up). Distinct from `id`, which is
   * `workout:`-prefixed for React keys. */
  assignmentId: string;
  name: string;
  status: MonthWorkoutChip["status"];
  detail: string | null;
  /** Issue #449 — true when the client created this workout for themselves
   * (issue #392: `trainerId === clientId`). Renders a User icon beside the
   * name, mirroring the Agenda calendar's client-created badge. */
  selfAssigned: boolean;
  /** Issue #461 — raw chip carried through so the drag & drop handlers can
   * read `scheduledFor`/`seriesId`/`recurrenceKind` without reshaping the
   * render fields (mirrors the Agenda's month-calendar chips). */
  chip: MonthWorkoutChip;
};

export function ClientCalendarPeek({
  clientId,
  initialPayload,
}: {
  clientId: string;
  initialPayload: ClientCalendarPeekPayload;
}) {
  const locale = useLocale();
  const t = useTranslations("clients.detail.calendarPeek");
  const tKind = useTranslations("common.workoutKind");
  const mobilityLabel = tKind("mobility");
  const [peek, setPeek] = useState(initialPayload);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The WorkoutDetailDialog uses `useQuery`, so it needs a QueryClientProvider
  // ancestor — the client-detail route ships none. Mirror ClientSummaryLists'
  // local provider defaults (issue #449 follow-up).
  const [queryClient] = useState(
    () =>
      new QueryClient({
        ...staleAwareQueryCaches(),
        defaultOptions: {
          queries: { staleTime: 30_000, refetchOnWindowFocus: false },
        },
      }),
  );
  const [detailAssignmentId, setDetailAssignmentId] = useState<string | null>(
    null,
  );

  // Issue #461 — per-cell drag-and-drop state, same names as the Agenda's
  // month-calendar.tsx.
  const [dragChip, setDragChip] = useState<MonthWorkoutChip | null>(null);
  const [dragOverDay, setDragOverDay] = useState<string | null>(null);
  // Pending move → MoveAssignmentDialog (prompts the scope for recurring).
  const [pendingMove, setPendingMove] = useState<
    | { chip: MonthWorkoutChip; newDate: string }
    | null
  >(null);

  const days = useMemo(
    () => civilDaysInRange(peek.startCivil, peek.endCivil),
    [peek.startCivil, peek.endCivil],
  );
  const totals = useMemo(
    () =>
      days.reduce(
        (acc, day) => {
          acc.workouts += peek.calendar.workoutsByDay[day]?.length ?? 0;
          acc.habits += peek.calendar.habitsByDay[day]?.length ?? 0;
          return acc;
        },
        { workouts: 0, habits: 0 },
      ),
    [days, peek.calendar.habitsByDay, peek.calendar.workoutsByDay],
  );

  const scheduleHref = `/gc-fitness/schedule?month=${peek.anchorCivil.slice(
    0,
    7,
  )}&clientIds=${encodeURIComponent(clientId)}`;

  async function loadAnchor(anchorCivil: string) {
    setLoading(true);
    setError(null);
    try {
      const next = await getClientCalendarPeek({ clientId, anchorCivil });
      setPeek(next);
    } catch {
      setError(t("loadFailed"));
    } finally {
      setLoading(false);
    }
  }

  // Issue #461 — same move semantics as the Agenda (moveAssignment server
  // action + hardcoded-Spanish toasts, consistent with MoveAssignmentDialog).
  // Peek data lives in local state (not useQuery), so a successful move
  // refreshes the visible week via the existing loadAnchor mechanism.
  async function performMove(input: {
    id: string;
    newScheduledFor: string;
    scope: "one" | "future" | "all";
  }) {
    try {
      // #513 — the action RETURNS its failure (ActionResult); only a network
      // or programmer error still lands in the catch.
      const result = await moveAssignment(input);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const { movedCount } = result;
      toast.success(
        movedCount === 1
          ? "Workout movido"
          : `${movedCount} workouts movidos`,
      );
      void loadAnchor(peek.anchorCivil);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo mover");
    }
  }

  // Mirrors month-calendar.tsx onCellDrop: recurring series prompt the
  // one/future/all scope dialog; single occurrences move directly.
  function onCellDrop(targetDay: string) {
    setDragOverDay(null);
    const chip = dragChip;
    setDragChip(null);
    if (!chip) return;
    requestMove(chip, targetDay);
  }

  // The ONE move path — shared by the drop above and the detail dialog's
  // "Mover a fecha…" (#513, same as the Agenda's #493). Same-day is a no-op;
  // a recurring chip asks for the scope first.
  function requestMove(chip: MonthWorkoutChip, targetDay: string) {
    if (chip.scheduledFor === targetDay) return;
    if (chip.seriesId && chip.recurrenceKind && chip.recurrenceKind !== "single") {
      setPendingMove({ chip, newDate: targetDay });
      return;
    }
    void performMove({
      id: chip.id,
      newScheduledFor: targetDay,
      scope: "one",
    });
  }

  const rangeTitle = formatRange(peek.startCivil, peek.endCivil, locale);
  const isOnTodayWeek = peek.anchorCivil === peek.todayCivil;

  return (
   <QueryClientProvider client={queryClient}>
    <section className="rounded-xl border bg-card p-4">
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 font-medium">
            <CalendarDays className="size-4" />
            {t("title")}
          </h2>
          <p className="text-sm text-muted-foreground">
            {rangeTitle} · {t("rangeSummary", totals)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* ‹ [week range] › — mirrors the Agenda month-calendar rangeNav. */}
          <div className="flex items-center gap-1 rounded-full border bg-background p-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8 rounded-full"
              disabled={loading}
              onClick={() => void loadAnchor(addCivilDays(peek.anchorCivil, -7))}
              aria-label={t("previousWeek")}
              title={t("previousWeek")}
            >
              <ChevronLeftIcon className="size-4" />
            </Button>
            <span className="min-w-0 flex-1 truncate px-2 text-center text-sm font-semibold tracking-tight sm:min-w-[13ch] sm:flex-none">
              {rangeTitle}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8 rounded-full"
              disabled={loading}
              onClick={() => void loadAnchor(addCivilDays(peek.anchorCivil, 7))}
              aria-label={t("nextWeek")}
              title={t("nextWeek")}
            >
              <ChevronRightIcon className="size-4" />
            </Button>
          </div>

          {/* Separate jump-to-today button, disabled on today's week. */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 rounded-full"
            disabled={loading || isOnTodayWeek}
            onClick={() => void loadAnchor(peek.todayCivil)}
          >
            {t("today")}
          </Button>

          <Button variant="outline" size="sm" className="h-9 rounded-full" asChild>
            <Link href={scheduleHref}>
              {t("openSchedule")}
              <ArrowUpRight className="ml-1.5 size-3.5" />
            </Link>
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="mb-3 flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="size-3.5 animate-spin" />
          {t("loading")}
        </div>
      ) : null}

      {error ? (
        <div className="mb-3 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </div>
      ) : null}

      <div className="overflow-x-auto pb-1">
        <div className="grid min-w-[780px] grid-cols-7 gap-2 xl:min-w-0">
          {days.map((day) => {
            const workouts = peek.calendar.workoutsByDay[day] ?? [];
            const habits = peek.calendar.habitsByDay[day] ?? [];
            const workoutItems = buildWorkoutItems(workouts, t, mobilityLabel);
            const isToday = day === peek.todayCivil;

            return (
              <div
                key={day}
                className={cn(
                  "flex min-h-48 flex-col rounded-lg border bg-background p-2",
                  isToday && "border-primary bg-primary/5",
                  dragOverDay === day && "border-primary bg-primary/5",
                )}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverDay(day);
                }}
                onDragLeave={() => {
                  if (dragOverDay === day) setDragOverDay(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  onCellDrop(day);
                }}
              >
                <div className="mb-2 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs text-muted-foreground">
                      {formatCivilDateLabel(day, { weekday: "short" }, locale)}
                    </p>
                    <p className="text-base font-semibold tabular-nums">
                      {day.slice(8, 10)}
                    </p>
                  </div>
                  {isToday ? (
                    <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-medium text-primary-foreground">
                      {t("today")}
                    </span>
                  ) : null}
                </div>

                {workoutItems.length === 0 && habits.length === 0 ? (
                  <div className="flex flex-1 items-center justify-center rounded-md border border-dashed px-2 text-center text-xs text-muted-foreground">
                    {t("emptyDay")}
                  </div>
                ) : (
                  <div className="flex flex-1 flex-col gap-1.5">
                    {workoutItems.map((item) => (
                      <PeekItemRow
                        key={item.id}
                        item={item}
                        onOpenDetail={setDetailAssignmentId}
                        onDragStart={setDragChip}
                      />
                    ))}
                    {habits.length > 0 ? (
                      <div className="flex min-w-0 flex-wrap gap-1">
                        {habits.map((h) => (
                          <HabitChip
                            key={h.id}
                            habit={h}
                            title={`${h.habitName} · ${t(`habitStatus.${h.status}`)}`}
                          />
                        ))}
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* #1074 (M6, `S9`) — el heatmap de la semana del cliente.
          ⚠️ El ancla se pasa tal cual y el server resuelve su LUNES: esta agenda es una
          ventana rodante de ±3 días, y la vista de músculos tiene que cortar la semana igual
          que las dos apps (lunes→domingo) o le mostraría al coach un total distinto del que ve
          el cliente para "la misma semana" — el error que #534 ya corrigió en mobile. */}
      <ClientWeekMuscleMap clientId={clientId} anchorCivil={peek.anchorCivil} />
    </section>

    {/* Issue #461 — recurrence-scope prompt on series move, same dialog the
        Agenda uses (mirrors month-calendar.tsx). */}
    {pendingMove ? (
      <MoveAssignmentDialog
        open
        chip={pendingMove.chip}
        newDate={pendingMove.newDate}
        onOpenChange={(open) => !open && setPendingMove(null)}
        onConfirm={(scope) => {
          void performMove({
            id: pendingMove.chip.id,
            newScheduledFor: pendingMove.newDate,
            scope,
          });
          setPendingMove(null);
        }}
      />
    ) : null}

    {detailAssignmentId ? (
      <WorkoutDetailDialog
        open
        onOpenChange={(open) => !open && setDetailAssignmentId(null)}
        assignmentId={detailAssignmentId}
        onDeleted={() => {
          setDetailAssignmentId(null);
          // Refresh the currently-viewed week so an edit/delete reflects here.
          void loadAnchor(peek.anchorCivil);
        }}
        // #513 — keyboard/touch alternative to dragging, same as the Agenda.
        // The dialog itself hides the control for read-only (self-assigned /
        // inherited) workouts.
        onMoveTo={(newDate) => {
          const chip = findWorkoutChip(peek.calendar.workoutsByDay, detailAssignmentId);
          setDetailAssignmentId(null);
          if (chip) requestMove(chip, newDate);
        }}
      />
    ) : null}
   </QueryClientProvider>
  );
}

function PeekItemRow({
  item,
  onOpenDetail,
  onDragStart,
}: {
  item: PeekItem;
  onOpenDetail: (assignmentId: string) => void;
  onDragStart: (chip: MonthWorkoutChip) => void;
}) {
  const t = useTranslations("clients.detail.calendarPeek");
  const Icon = itemIcon(item);
  return (
    <button
      type="button"
      // Issue #461 (same rule as #449 on the Agenda) — self-assigned cards
      // are NOT draggable: dropping would hit moveAssignment's ownership
      // throw (the coach must not move a client's own workout). Click and
      // drag coexist: a completed drag does not fire click.
      // gc-fitness#1504 — nor are a former coach's: read-only for the same reason.
      draggable={!item.selfAssigned && !item.chip.inherited}
      onDragStart={(e) => {
        if (item.selfAssigned || item.chip.inherited) return;
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", item.assignmentId);
        onDragStart(item.chip);
      }}
      onClick={() => onOpenDetail(item.assignmentId)}
      className={cn(
        "flex w-full min-w-0 items-start gap-1.5 rounded-md border px-2 py-1.5 text-left text-[11px] transition-colors hover:border-primary/50 hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        !item.selfAssigned && !item.chip.inherited && "cursor-grab active:cursor-grabbing",
        itemClassName(item),
      )}
    >
      <Icon className="mt-0.5 size-3.5 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="flex min-w-0 items-center gap-1">
          <span className="truncate font-medium">{item.name}</span>
          {/* Issue #449 — client self-assigned workout marker (same User
              icon the Agenda calendar's chips use). */}
          {item.selfAssigned ? (
            <span title={t("clientCreated")} className="inline-flex shrink-0">
              <User
                className="size-3 shrink-0 opacity-70"
                aria-label={t("clientCreated")}
              />
            </span>
          ) : null}
          {item.chip.inherited ? (
            <span title={t("inherited")} className="inline-flex shrink-0">
              <History className="size-3 shrink-0 opacity-70" aria-label={t("inherited")} />
            </span>
          ) : null}
        </p>
        {item.detail ? (
          <p className="truncate text-[10px] opacity-75">{item.detail}</p>
        ) : null}
      </div>
    </button>
  );
}

function buildWorkoutItems(
  workouts: MonthWorkoutChip[],
  t: ReturnType<typeof useTranslations>,
  mobilityLabel: string,
): PeekItem[] {
  return workouts.map((workout): PeekItem => ({
    id: `workout:${workout.id}`,
    assignmentId: workout.id,
    name: workout.templateName,
    status: workout.status,
    // gc-fitness#1734 — a mobility routine says so in its sub-line (D2: shown, with a badge).
    detail: [
      t(`workoutStatus.${workout.status}`),
      workout.kind === "mobility" ? mobilityLabel : null,
      workout.templateTag,
    ]
      .filter(Boolean)
      .join(" · "),
    selfAssigned: workout.selfAssigned,
    chip: workout,
  }));
}

function itemIcon(item: PeekItem) {
  if (item.status === "completed") return CheckCircle2;
  if (item.status === "missed") return XCircle;
  return Dumbbell;
}

function itemClassName(item: PeekItem): string {
  if (item.status === "completed") {
    return "border-success/40 bg-success/10 text-success";
  }
  if (item.status === "missed") {
    return "border-danger/40 bg-danger/10 text-danger";
  }
  if (item.status === "started") {
    return "border-info/40 bg-info/10 text-info";
  }
  return "border-border bg-muted/40 text-foreground";
}

function findWorkoutChip(
  workoutsByDay: Record<string, MonthWorkoutChip[]>,
  id: string,
): MonthWorkoutChip | null {
  for (const chips of Object.values(workoutsByDay)) {
    const hit = chips.find((c) => c.id === id);
    if (hit) return hit;
  }
  return null;
}

function civilDaysInRange(startCivil: string, endCivil: string): string[] {
  const days: string[] = [];
  for (
    let day = startCivil;
    day <= endCivil && days.length < 14;
    day = addCivilDays(day, 1)
  ) {
    days.push(day);
  }
  return days;
}

function addCivilDays(civilDate: string, days: number): string {
  return formatCivilDate(
    new Date(parseCivilDate(civilDate).getTime() + days * DAY_MS),
  );
}

function formatRange(startCivil: string, endCivil: string, locale: string): string {
  return `${formatCivilDateLabel(startCivil, { day: "numeric", month: "short" }, locale)} - ${formatCivilDateLabel(
    endCivil,
    { day: "numeric", month: "short" },
    locale,
  )}`;
}

function parseCivilDate(civilDate: string): Date {
  const [year, month, day] = civilDate.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function formatCivilDate(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
