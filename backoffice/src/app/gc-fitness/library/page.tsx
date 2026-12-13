// /gc-fitness/library/page.tsx — consolidated "Biblioteca" (redesign 2026-06).
//
// Folds the former standalone Workouts / Exercises / Habits list views into one
// tabbed surface, matching the reference design. The deep routes (`/new`,
// `/[id]/edit`, detail) are untouched; only the three LIST views move here. The
// old list routes redirect to the matching tab.
//
// Each tab reuses its existing client + QueryProvider in `embedded` mode (the
// shared PageHeader supplies the title), so no data/logic is duplicated.

import { redirect } from "next/navigation";
import { Dumbbell, ListChecks, Activity, Utensils } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { getCurrentTrainer } from "@/lib/gc-fitness/auth-helpers";
import { civilDateToday } from "@/lib/gc-fitness/civil-date";
import { getTrainerTimezone } from "@/lib/gc-fitness/trainer-timezone";
import { listClients } from "@/lib/gc-fitness/client-roster";
import { BlogLink } from "@/components/gc-fitness/blog-link";
import { PageHeader } from "@/components/gc-fitness/page-header";
import { PillTabs } from "@/components/gc-fitness/pill-tabs";
import type { BlogSlug } from "@/lib/gc-fitness/blog-links";

import { TemplatesQueryProvider } from "../templates/providers";
import { TemplatesLibraryClient } from "../templates/client";
import { ExerciseQueryProvider } from "../exercises/providers";
import { ExerciseLibraryClient } from "../exercises/client";
import { HabitsQueryProvider } from "../habits/providers";
import { HabitsLibraryClient } from "../habits/client";
import { NutritionLibraryQueryProvider } from "./_nutrition/providers";
import { NutritionLibraryClient } from "./_nutrition/NutritionLibraryClient";
import { sectionMetadata } from "@/lib/gc-fitness/page-metadata";

// Tab title: "Corvo - <library>" (issue #170).
export const generateMetadata = () => sectionMetadata("library");

export const dynamic = "force-dynamic";

type LibraryTab = "workouts" | "exercises" | "habits" | "nutrition";

// #587 — the blog post(s) each tab links from its header («Guía»). Workouts gets both
// the assign guide and the library + generator one; the rest map one-to-one.
const LIBRARY_TAB_GUIDES: Record<LibraryTab, BlogSlug[]> = {
  workouts: ["coaches-asignar-rutinas", "coaches-biblioteca-y-generador"],
  exercises: ["coaches-biblioteca-y-generador"],
  habits: ["coaches-habitos"],
  nutrition: ["coaches-nutricion"],
};

function resolveTab(raw: string | undefined): LibraryTab {
  if (raw === "exercises" || raw === "habits" || raw === "nutrition") return raw;
  return "workouts";
}

interface LibraryPageProps {
  searchParams: Promise<{ tab?: string }>;
}

export default async function LibraryPage({ searchParams }: LibraryPageProps) {
  let trainerUid: string;
  try {
    const trainer = await getCurrentTrainer();
    trainerUid = trainer.uid;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Forbidden";
    if (message === "Forbidden") {
      redirect("/gc-fitness/login");
    }
    throw err;
  }

  const { tab: rawTab } = await searchParams;
  const tab = resolveTab(rawTab);
  const tNav = await getTranslations("nav");

  return (
    <div className="gc-page flex min-w-0 flex-col gap-6">
      <PageHeader
        title={tNav("library")}
        subtitle={tNav("contentSectionDescription")}
        actions={LIBRARY_TAB_GUIDES[tab].map((slug) => (
          <BlogLink key={slug} slug={slug} />
        ))}
      />

      <PillTabs
        activeKey={tab}
        items={[
          {
            key: "workouts",
            label: tNav("workouts"),
            icon: <Dumbbell />,
            href: "/gc-fitness/library?tab=workouts",
          },
          {
            key: "exercises",
            label: tNav("exercises"),
            icon: <Activity />,
            href: "/gc-fitness/library?tab=exercises",
          },
          {
            key: "habits",
            label: tNav("habits"),
            icon: <ListChecks />,
            href: "/gc-fitness/library?tab=habits",
          },
          {
            key: "nutrition",
            label: tNav("nutrition"),
            icon: <Utensils />,
            href: "/gc-fitness/library?tab=nutrition",
          },
        ]}
      />

      {tab === "workouts" ? (
        <TemplatesQueryProvider>
          <TemplatesLibraryClient trainerUid={trainerUid} embedded />
        </TemplatesQueryProvider>
      ) : null}

      {tab === "exercises" ? (
        <ExerciseQueryProvider>
          <ExerciseLibraryClient trainerUid={trainerUid} embedded />
        </ExerciseQueryProvider>
      ) : null}

      {tab === "habits" ? <HabitsTab trainerUid={trainerUid} /> : null}

      {tab === "nutrition" ? (
        <NutritionLibraryQueryProvider>
          {/* Today in the TRAINER's zone. The bulk-assign dialog (#927) needs a default
              start date and the library has no single client whose zone to ask; the
              coach's own is the only sane answer, and it is the one they are reading the
              screen in. Each client's phase boundary is still evaluated in THEIR zone
              downstream — this only seeds the date picker. */}
          <NutritionLibraryClient defaultStartsOn={civilDateToday(await getTrainerTimezone())} />
        </NutritionLibraryQueryProvider>
      ) : null}
    </div>
  );
}

async function HabitsTab({ trainerUid }: { trainerUid: string }) {
  const clients = await listClients();
  const clientRoster = clients.map((c) => ({
    uid: c.uid,
    displayName: c.displayName,
    email: c.email,
    photoURL: c.photoURL,
    pendingProvisioning: c.pendingProvisioning,
  }));
  return (
    <HabitsQueryProvider>
      <HabitsLibraryClient
        clientRoster={clientRoster}
        trainerUid={trainerUid}
        embedded
      />
    </HabitsQueryProvider>
  );
}
