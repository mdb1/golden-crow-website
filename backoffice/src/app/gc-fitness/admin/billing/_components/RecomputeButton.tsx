"use client";

// RecomputeButton.tsx — «Recalcular mes» / «Calcular ahora» (#586). Llama al callable
// `computeCoachBilling` por la server action y refresca la página. El motivo de un
// error llega como clave (`billingAdmin.recompute.errors.*`).

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { recomputeBillingMonth } from "@/lib/gc-fitness/coach-billing-actions";
import { isCoachBillingRecomputeError } from "@/lib/gc-fitness/coach-billing-model";

export function RecomputeButton({
  month,
  monthName,
  variant,
}: {
  month: string;
  /** El mes ya formateado («diciembre de 2026»). */
  monthName: string;
  /** `recompute` pide confirmación (ya hay filas); `now` es el del estado vacío. */
  variant: "recompute" | "now";
}) {
  const t = useTranslations("billingAdmin");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // Claves literales (i18n-literal-keys.test.ts las verifica en en + es).
  const errorMessage = (error: string): string => {
    const kind = isCoachBillingRecomputeError(error) ? error : "generic";
    switch (kind) {
      case "forbidden":
        return t("recompute.errors.forbidden");
      case "invalid_month":
        return t("recompute.errors.invalid_month");
      case "unavailable":
        return t("recompute.errors.unavailable");
      default:
        return t("recompute.errors.generic");
    }
  };

  const onClick = () => {
    if (variant === "recompute" && !window.confirm(t("recompute.confirm", { month: monthName }))) return;
    start(async () => {
      setError(null);
      const result = await recomputeBillingMonth(month);
      if (!result.ok) {
        setError(errorMessage(result.error));
        return;
      }
      toast.success(
        t("recompute.done", {
          month: monthName,
          coaches: result.totals.coaches,
          clients: result.totals.activeClients,
          amount: result.totals.amountUsd,
        }),
      );
      router.refresh();
    });
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        type="button"
        variant={variant === "now" ? "default" : "outline"}
        size="sm"
        className="rounded-full"
        onClick={onClick}
        disabled={pending}
        data-testid={`billing-recompute-${variant}`}
      >
        <RefreshCw className={pending ? "h-4 w-4 animate-spin" : "h-4 w-4"} aria-hidden />
        {pending ? t("recompute.pending") : variant === "now" ? t("recompute.now") : t("recompute.button")}
      </Button>
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
