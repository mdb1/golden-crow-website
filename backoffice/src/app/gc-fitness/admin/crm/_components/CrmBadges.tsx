"use client";

// CrmBadges.tsx — los rótulos del CRM como componentes cliente (#584): un
// `useTranslations("crmAdmin")` propio, así una página server los renderiza sin
// pasar el `t`.

import { useTranslations } from "next-intl";

import { Badge } from "@/components/ui/badge";
import type {
  CoachCrmActivityType,
  CoachCrmChannel,
  CoachCrmSource,
  CoachCrmStatus,
} from "@/lib/gc-fitness/coach-crm-model";
import { cn } from "@/lib/utils";

import { activityTypeLabel, channelLabel, sourceLabel, statusClass, statusLabel } from "./crm-labels";

export function StatusBadge({ status, className }: { status: CoachCrmStatus; className?: string }) {
  const t = useTranslations("crmAdmin");
  return (
    <Badge
      variant="secondary"
      className={cn("rounded-full border-0 px-2.5 py-0.5 text-xs font-medium", statusClass(status), className)}
      data-testid={`crm-status-${status}`}
    >
      {statusLabel(t, status)}
    </Badge>
  );
}

export function SourceLabel({ source }: { source: CoachCrmSource }) {
  const t = useTranslations("crmAdmin");
  return <>{sourceLabel(t, source)}</>;
}

export function ChannelLabel({ channel }: { channel: CoachCrmChannel }) {
  const t = useTranslations("crmAdmin");
  return <>{channelLabel(t, channel)}</>;
}

export function ActivityTypeLabel({ type }: { type: CoachCrmActivityType }) {
  const t = useTranslations("crmAdmin");
  return <>{activityTypeLabel(t, type)}</>;
}
