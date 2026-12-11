// /gc-fitness/admin/crm/[id]/loading.tsx — esqueleto de la ficha (#584).

import { CardGridSkeleton, HeaderSkeleton, PageSkeleton, StatGridSkeleton } from "@/components/gc-fitness/page-skeletons";

export default function CoachCrmLeadLoading() {
  return (
    <PageSkeleton>
      <HeaderSkeleton actions={3} />
      <StatGridSkeleton count={4} />
      <CardGridSkeleton count={4} />
    </PageSkeleton>
  );
}
