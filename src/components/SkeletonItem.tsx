import { memo } from 'react';

import { AccountRowSkeleton } from './SkeletonLoader';

/** A virtual row whose account has not loaded yet. Kept as its own export: design-sync previews import it (GH#114). */
export const SkeletonItem = memo(function SkeletonItem({ first = false }: { first?: boolean }) {
  return <AccountRowSkeleton first={first} />;
});
