// /gc-fitness/admin/health/loading.tsx — #492 / #566.
//
// Instant skeleton while the server waits on Cloud Monitoring + Logging + Firestore
// (shared blocks: components/gc-fitness/page-skeletons.tsx).

import {
  HeaderSkeleton,
  PageSkeleton,
  TableSkeleton,
} from "@/components/gc-fitness/page-skeletons";

export default function AdminHealthLoading() {
  return (
    <PageSkeleton>
      <HeaderSkeleton actions={1} />
      <TableSkeleton rows={4} cols={4} />
      <TableSkeleton rows={12} cols={6} />
    </PageSkeleton>
  );
}
