// /gc-fitness/clients/page.tsx — Trainer roster (Server Component shell)
//
// Closes BO-07. Phase 11 Plan 11-05.
//
// Pattern C — page-level trainer auth gate; mirrors chat/page.tsx (P08-11).
// Auth: getCurrentTrainer() → Forbidden → redirect to /gc-fitness/login.
//
// Plan 13-03 — i18n via getTranslations('clients'). The active/pending
// breakdown uses ICU pluralization on `subtitleOne`/`subtitleOther`.

import { redirect } from "next/navigation";
import { Bell } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";

import {
  getCurrentTrainer,
  type CurrentTrainer,
} from "@/lib/gc-fitness/auth-helpers";
import { listClientsForRoster } from "@/lib/gc-fitness/client-roster";
import { readCoachClientUsage } from "@/lib/gc-fitness/coach-plans";
import { coachCapContactUrl, type CoachClientUsage } from "@/lib/gc-fitness/coach-plans-model";
import { getTrainerTimezone } from "@/lib/gc-fitness/trainer-timezone";
import { AddClientPanel } from "./_components/AddClientPanel";
import { RosterTable } from "./_components/RosterTable";
import { RosterQueryProvider } from "./providers";
import { sectionMetadata } from "@/lib/gc-fitness/page-metadata";

// Tab title: "Corvo - <clients>" (issue #170).
export const generateMetadata = () => sectionMetadata("clients");

export const dynamic = "force-dynamic";

export default async function ClientsPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string }>;
}) {
  let trainer: CurrentTrainer;
  try {
    trainer = await getCurrentTrainer();
  } catch (err) {
    const message = err instanceof Error ? err.message : "Forbidden";
    if (message === "Forbidden") {
      redirect("/gc-fitness/login");
    }
    throw err;
  }

  // #650 — «X de Y clientes». Fresh (uncached) count: the same one `provisionClient`
  // checks, so the header and the refusal never disagree. Fails SOFT: on a read
  // hiccup the pill is hidden and the button stays enabled (the server still
  // enforces) — never a wrong «3 de 3» that locks out a coach with a bigger cap.
  const [rows, usageOrNull] = await Promise.all([
    listClientsForRoster(),
    readCoachClientUsage(trainer.uid).catch(() => null as CoachClientUsage | null),
  ]);
  const t = await getTranslations("clients");
  const locale = await getLocale();
  const params = await searchParams;
  const initialNeedsAttentionOnly = params.filter === "attention";

  const activeCount = rows.filter((row) => !row.pendingProvisioning).length;
  const pendingCount = rows.filter((row) => row.pendingProvisioning).length;
  const activeText =
    activeCount === 1
      ? t("subtitleOne", { count: activeCount })
      : t("subtitleOther", { count: activeCount });
  const pendingSuffix =
    pendingCount > 0 ? t("subtitlePendingSuffix", { count: pendingCount }) : "";

  // #535 — no «ordenados por actividad» suffix: the coach can re-sort now, so it would lie.
  const subtitle = `${activeText}${pendingSuffix}`;

  const cap = usageOrNull
    ? {
        used: usageOrNull.used,
        max: usageOrNull.max,
        atCap: usageOrNull.atCap,
        contactUrl: coachCapContactUrl(locale),
      }
    : null;

  // New clients that signed up WITHOUT a coach pre-assignment (no user_mirror)
  // and were auto-attached to this coach by the sign-up fallback. Surface them
  // as a notification so they get triaged (kept or transferred via admin).
  const newAutoAssigned = rows.filter((row) => row.autoAssignedCoach);

  return (
    <div className="gc-page flex flex-col gap-6">
      <AddClientPanel title={t("title")} subtitle={subtitle} cap={cap} />
      {newAutoAssigned.length > 0 ? (
        <div className="flex items-start gap-3 rounded-2xl border border-primary/40 bg-primary/10 px-4 py-3 text-sm">
          <Bell className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
          <div className="flex flex-col gap-0.5">
            <p className="font-medium text-foreground">
              {newAutoAssigned.length === 1
                ? t("autoAssignedBanner.titleOne")
                : t("autoAssignedBanner.titleOther", {
                    count: newAutoAssigned.length,
                  })}
            </p>
            <p className="text-muted-foreground">
              {t.rich("autoAssignedBanner.body", {
                badge: (chunks) => (
                  <span className="font-semibold text-foreground">{chunks}</span>
                ),
              })}
            </p>
          </div>
        </div>
      ) : null}
      <RosterQueryProvider>
        <RosterTable
          rows={rows}
          trainerUid={trainer.uid}
          initialNeedsAttentionOnly={initialNeedsAttentionOnly}
          timezone={await getTrainerTimezone()}
        />
      </RosterQueryProvider>
    </div>
  );
}
