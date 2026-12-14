"use client";

// AddClientPanel.tsx — roster header + collapsible "Add client" form
// (2026-06 redesign).
//
// Renders the PageHeader ("Clientes" + active/pending count subtitle) with a
// hero "+ Nuevo Cliente" gold pill in the actions slot. Toggling the pill
// reveals the existing ProvisionClientForm card beneath the header. The form's
// data wiring / server action is untouched — this wrapper only owns the
// open/closed UI state, which requires a client boundary (hence this file is
// `"use client"` while the page stays a Server Component).
//
// #650 — the client cap. The header shows «X de Y clientes» (linked + pending
// invitations of `coach_plans/{coachId}.maxClients`, 3 without a plan). At the cap
// the pill is disabled and a notice links to the pricing page's «Quiero Corvo»
// form. The server action refuses above the cap too (`cap-reached`), so this is
// the explanation, not the guard.

import { useState } from "react";
import { UserPlus, X } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { BlogLink } from "@/components/gc-fitness/blog-link";
import { HelperBanner } from "@/components/helper-banner";
import { PageHeader } from "@/components/gc-fitness/page-header";
import { ProvisionClientForm } from "./ProvisionClientForm";

export interface RosterCapView {
  used: number;
  max: number;
  atCap: boolean;
  /** Pricing page «Quiero Corvo» form, in the coach's language. */
  contactUrl: string;
}

export function AddClientPanel({
  title,
  subtitle,
  cap,
}: {
  title: string;
  subtitle: string;
  /** null = the count could not be read: no pill, no block (the server still enforces). */
  cap: RosterCapView | null;
}) {
  const t = useTranslations("clients.provisionForm");
  const tc = useTranslations("clients.cap");
  const [open, setOpen] = useState(false);
  const atCap = cap?.atCap === true;
  const showForm = open && !atCap;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={title}
        subtitle={subtitle}
        actions={
          <>
            {cap ? (
              <span
                className={
                  cap.atCap
                    ? "rounded-full bg-amber-500/15 px-3 py-1 text-sm font-medium tabular-nums text-amber-700 dark:text-amber-300"
                    : "rounded-full bg-muted px-3 py-1 text-sm font-medium tabular-nums text-muted-foreground"
                }
                data-testid="roster-cap"
              >
                {tc("usage", { used: cap.used, max: cap.max })}
              </span>
            ) : null}
            {/* #587 — how inviting works (same email rule, what the client sees). */}
            <BlogLink slug="coaches-invitar-clientes" />
            <Button
              className="gap-2 rounded-full"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={showForm}
              disabled={atCap}
              data-testid="roster-add-client"
            >
              {showForm ? (
                <X className="size-4" />
              ) : (
                <UserPlus className="size-4" />
              )}
              {t("submitCta")}
            </Button>
          </>
        }
      />
      {cap && cap.atCap ? (
        <div data-testid="roster-cap-notice">
          <HelperBanner title={tc("atCapTitle")} tone="amber">
            {tc("atCapBody", { max: cap.max })}{" "}
            <a
              href={cap.contactUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium underline underline-offset-2"
              data-testid="roster-cap-contact"
            >
              {tc("contactLink")}
            </a>
          </HelperBanner>
        </div>
      ) : null}
      {showForm ? <ProvisionClientForm /> : null}
    </div>
  );
}
