// /gc-fitness/admin/crm/nuevo — alta manual de un lead (#584).

import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { AdminActionForm } from "@/app/gc-fitness/admin/_components/admin-action-form";
import { AdminSubmitButton } from "@/app/gc-fitness/admin/_components/admin-submit-button";
import { PageHeader } from "@/components/gc-fitness/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getCurrentAdmin, type CurrentAdmin } from "@/lib/gc-fitness/auth-helpers";
import { listCoachCrmLeads } from "@/lib/gc-fitness/coach-crm-actions";
import { EMPTY_COACH_CRM_FILTERS } from "@/lib/gc-fitness/coach-crm-model";
import { sectionMetadata } from "@/lib/gc-fitness/page-metadata";
import { getTrainerTimezone } from "@/lib/gc-fitness/trainer-timezone";

import { createLeadAction } from "../actions";
import { LeadFormFields } from "../_components/LeadFormFields";

export const generateMetadata = () => sectionMetadata("adminPanel");

export const dynamic = "force-dynamic";

export default async function NewCoachCrmLeadPage() {
  let admin: CurrentAdmin;
  try {
    admin = await getCurrentAdmin();
  } catch (err) {
    const message = err instanceof Error ? err.message : "Forbidden";
    if (message === "Forbidden") redirect("/gc-fitness/forbidden");
    throw err;
  }
  const t = await getTranslations("crmAdmin");
  const owners = await listCoachCrmLeads(EMPTY_COACH_CRM_FILTERS, await getTrainerTimezone())
    .then((r) => r.owners)
    .catch(() => [] as string[]);

  return (
    <div className="gc-page flex flex-col gap-6">
      <PageHeader title={t("new.title")} subtitle={t("new.subtitle")} />
      <Button asChild variant="outline" size="sm" className="self-start rounded-full">
        <Link href="/gc-fitness/admin/crm">
          <ArrowLeft className="h-4 w-4" />
          {t("backToList")}
        </Link>
      </Button>
      <Card>
        <CardContent className="py-6">
          <AdminActionForm action={createLeadAction} className="flex flex-col gap-5">
            <LeadFormFields defaultOwner={admin.email} owners={owners} />
            <div className="flex justify-end">
              <AdminSubmitButton
                idleLabel={t("new.submit")}
                pendingLabel={t("new.pending")}
                className="h-10 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-primary/90"
              />
            </div>
          </AdminActionForm>
        </CardContent>
      </Card>
    </div>
  );
}
