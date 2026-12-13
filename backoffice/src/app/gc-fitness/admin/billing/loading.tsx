// /gc-fitness/admin/billing/loading.tsx — esqueleto mientras el server lee Firestore (#586).

import { HeaderSkeleton, PageSkeleton, TableSkeleton } from "@/components/gc-fitness/page-skeletons";

export default function CoachBillingLoading() {
  return (
    <PageSkeleton>
      <HeaderSkeleton actions={2} />
      <TableSkeleton rows={6} cols={5} />
    </PageSkeleton>
  );
}
