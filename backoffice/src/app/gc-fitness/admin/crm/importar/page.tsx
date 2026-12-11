// /gc-fitness/admin/crm/importar — importación CSV con previsualización (#584).

import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/gc-fitness/page-header";
import { Button } from "@/components/ui/button";
import { getCurrentAdmin } from "@/lib/gc-fitness/auth-helpers";
import { sectionMetadata } from "@/lib/gc-fitness/page-metadata";

import { CsvImportForm } from "../_components/CsvImportForm";

export const generateMetadata = () => sectionMetadata("adminPanel");

export const dynamic = "force-dynamic";

export default async function ImportCoachCrmPage() {
  try {
    await getCurrentAdmin();
  } catch (err) {
    const message = err instanceof Error ? err.message : "Forbidden";
    if (message === "Forbidden") redirect("/gc-fitness/forbidden");
    throw err;
  }
  const t = await getTranslations("crmAdmin");

  return (
    <div className="gc-page flex flex-col gap-6">
      <PageHeader title={t("import.title")} subtitle={t("import.subtitle")} />
      <Button asChild variant="outline" size="sm" className="self-start rounded-full">
        <Link href="/gc-fitness/admin/crm">
          <ArrowLeft className="h-4 w-4" />
          {t("backToList")}
        </Link>
      </Button>
      <CsvImportForm />
    </div>
  );
}
