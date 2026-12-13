// /gc-fitness/admin/crm/loading.tsx — esqueleto mientras el server lee Firestore (#584).

import { HeaderSkeleton, PageSkeleton, StatGridSkeleton, TableSkeleton } from "@/components/gc-fitness/page-skeletons";

export default function CoachCrmLoading() {
  return (
    <PageSkeleton>
      <HeaderSkeleton actions={3} />
      <StatGridSkeleton count={6} />
      <TableSkeleton rows={8} cols={8} />
    </PageSkeleton>
  );
}
