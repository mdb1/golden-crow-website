"use client";

// ExportCsvButton.tsx — descarga el CSV de los leads que pasan el filtro actual (#584).
// La acción devuelve el texto (ActionResult); el browser arma el Blob y lo baja.

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Download } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { exportCoachCrmCsv } from "@/lib/gc-fitness/coach-crm-actions";
import type { CoachCrmListFilters } from "@/lib/gc-fitness/coach-crm-model";

export function ExportCsvButton({ filters, timeZone }: { filters: CoachCrmListFilters; timeZone: string }) {
  const t = useTranslations("crmAdmin");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const onClick = () =>
    start(async () => {
      setError(null);
      const result = await exportCoachCrmCsv(filters, timeZone);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      const blob = new Blob([result.csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = result.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success(t("export.done", { count: result.count }));
    });

  return (
    <div className="flex flex-col items-end gap-1">
      <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={onClick} disabled={pending} data-testid="crm-export">
        <Download className="h-4 w-4" aria-hidden />
        {pending ? t("export.pending") : t("export.button")}
      </Button>
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
