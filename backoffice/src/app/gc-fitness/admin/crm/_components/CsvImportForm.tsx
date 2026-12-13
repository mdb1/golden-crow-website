"use client";

// CsvImportForm.tsx — pegar o subir un CSV, ver qué crearía / qué duplica / qué
// está mal, elegir qué hacer con los duplicados y confirmar (#584). Las dos
// acciones (`previewCoachCrmImport`, `commitCoachCrmImport`) devuelven
// ActionResult, así que el error se muestra tal cual (#1104).

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Download } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import {
  commitCoachCrmImport,
  previewCoachCrmImport,
  type CoachCrmImportPreview,
  type CoachCrmImportResult,
} from "@/lib/gc-fitness/coach-crm-actions";
import { COACH_CRM_CSV_COLUMNS, coachCrmCsvTemplate } from "@/lib/gc-fitness/coach-crm-csv";
import { cn } from "@/lib/utils";

const PREVIEW_ROWS = 50;

export function CsvImportForm() {
  const t = useTranslations("crmAdmin");
  const [csvText, setCsvText] = useState("");
  const [preview, setPreview] = useState<CoachCrmImportPreview | null>(null);
  const [duplicates, setDuplicates] = useState<"skip" | "update">("skip");
  const [result, setResult] = useState<CoachCrmImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);

  const onFile = (file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setCsvText(typeof reader.result === "string" ? reader.result : "");
      setPreview(null);
      setResult(null);
    };
    reader.readAsText(file, "utf-8");
  };

  const onPreview = () =>
    start(async () => {
      setError(null);
      setResult(null);
      const r = await previewCoachCrmImport(csvText);
      if (!r.ok) {
        setError(r.error);
        setPreview(null);
        return;
      }
      setPreview(r.preview);
    });

  const onCommit = () =>
    start(async () => {
      setError(null);
      const r = await commitCoachCrmImport({ csvText, duplicates });
      if (!r.ok) {
        setError(r.error);
        return;
      }
      setResult(r.result);
      setPreview(null);
    });

  const downloadTemplate = () => {
    const blob = new Blob([coachCrmCsvTemplate()], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "corvo-crm-plantilla.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{t("import.columnsTitle")}</CardTitle>
          <CardDescription>{t("import.columnsDescription")}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <code className="block overflow-x-auto rounded-xl bg-muted px-3 py-2 text-xs">{COACH_CRM_CSV_COLUMNS.join(", ")}</code>
          <p className="text-xs text-muted-foreground">{t("import.columnsHint")}</p>
          <Button type="button" variant="outline" size="sm" className="self-start rounded-full" onClick={downloadTemplate}>
            <Download className="h-4 w-4" aria-hidden />
            {t("import.downloadTemplate")}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{t("import.inputTitle")}</CardTitle>
          <CardDescription>{t("import.inputDescription")}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <input
            ref={fileInput}
            type="file"
            accept=".csv,text/csv,text/plain"
            className="text-sm"
            aria-label={t("import.fileLabel")}
            onChange={(e) => onFile(e.target.files?.[0] ?? null)}
            data-testid="crm-import-file"
          />
          <Textarea
            value={csvText}
            onChange={(e) => {
              setCsvText(e.target.value);
              setPreview(null);
              setResult(null);
            }}
            rows={8}
            placeholder={t("import.pastePlaceholder")}
            aria-label={t("import.pasteLabel")}
            className="font-mono text-xs"
            data-testid="crm-import-text"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" className="rounded-full" onClick={onPreview} disabled={pending || csvText.trim().length === 0} data-testid="crm-import-preview">
              {pending && !preview ? t("import.previewing") : t("import.preview")}
            </Button>
          </div>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </CardContent>
      </Card>

      {preview ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">{t("import.previewTitle")}</CardTitle>
            <CardDescription>
              {t("import.previewSummary", { create: preview.toCreate, duplicates: preview.duplicates, invalid: preview.invalid })}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {preview.unknownHeaders.length > 0 ? (
              <p className="text-xs text-muted-foreground">{t("import.unknownHeaders", { headers: preview.unknownHeaders.join(", ") })}</p>
            ) : null}
            {preview.errors.length > 0 ? (
              <ul className="list-disc pl-5 text-xs text-destructive">
                {preview.errors.slice(0, 10).map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            ) : null}

            <fieldset className="flex flex-wrap items-center gap-4 text-sm">
              <legend className="mb-1 text-xs font-medium text-muted-foreground">{t("import.duplicatesTitle")}</legend>
              <label className="flex items-center gap-2">
                <input type="radio" name="duplicates" value="skip" checked={duplicates === "skip"} onChange={() => setDuplicates("skip")} />
                {t("import.duplicatesSkip")}
              </label>
              <label className="flex items-center gap-2">
                <input type="radio" name="duplicates" value="update" checked={duplicates === "update"} onChange={() => setDuplicates("update")} />
                {t("import.duplicatesUpdate")}
              </label>
            </fieldset>

            <div className="overflow-x-auto rounded-xl border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("import.colLine")}</TableHead>
                    <TableHead>{t("fields.name")}</TableHead>
                    <TableHead>{t("fields.instagram")}</TableHead>
                    <TableHead>{t("fields.email")}</TableHead>
                    <TableHead>{t("fields.whatsapp")}</TableHead>
                    <TableHead>{t("import.colAction")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {preview.rows.slice(0, PREVIEW_ROWS).map((row) => (
                    <TableRow key={row.line} data-testid={`crm-import-row-${row.line}`}>
                      <TableCell className="text-xs tabular-nums text-muted-foreground">{row.line}</TableCell>
                      <TableCell className="text-sm">{row.name}</TableCell>
                      <TableCell className="text-xs">{row.instagram ? `@${row.instagram}` : "—"}</TableCell>
                      <TableCell className="text-xs">{row.email ?? "—"}</TableCell>
                      <TableCell className="text-xs">{row.whatsapp ?? "—"}</TableCell>
                      <TableCell className="text-xs">
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 font-medium",
                            row.action === "create" && "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
                            row.action === "duplicate" && "bg-amber-500/15 text-amber-700 dark:text-amber-300",
                            row.action === "invalid" && "bg-destructive/10 text-destructive",
                          )}
                        >
                          {row.action === "create"
                            ? t("import.actionCreate")
                            : row.action === "duplicate"
                              ? duplicates === "update"
                                ? t("import.actionUpdate")
                                : t("import.actionSkip")
                              : t("import.actionInvalid")}
                        </span>
                        {row.action === "duplicate" && row.matchId ? (
                          <Link href={`/gc-fitness/admin/crm/${row.matchId}`} className="ml-2 underline underline-offset-2">
                            {t("import.openExisting")}
                          </Link>
                        ) : null}
                        {row.error ? <span className="ml-2 text-destructive">{row.error}</span> : null}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {preview.rows.length > PREVIEW_ROWS ? (
              <p className="text-xs text-muted-foreground">{t("import.previewTruncated", { shown: PREVIEW_ROWS, total: preview.rows.length })}</p>
            ) : null}

            <div className="flex justify-end">
              <Button
                type="button"
                className="rounded-full"
                onClick={onCommit}
                disabled={pending || preview.toCreate + (duplicates === "update" ? preview.duplicates : 0) === 0}
                data-testid="crm-import-commit"
              >
                {pending ? t("import.committing") : t("import.commit")}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {result ? (
        <Card className="border-emerald-500/40" data-testid="crm-import-result">
          <CardHeader>
            <CardTitle className="text-lg">{t("import.resultTitle")}</CardTitle>
            <CardDescription>
              {t("import.resultSummary", {
                created: result.created,
                updated: result.updated,
                skipped: result.skipped,
                invalid: result.invalid,
              })}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild size="sm" className="rounded-full">
              <Link href="/gc-fitness/admin/crm">{t("backToList")}</Link>
            </Button>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
