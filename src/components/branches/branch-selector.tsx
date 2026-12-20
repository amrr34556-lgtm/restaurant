'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { MapPin } from 'lucide-react';
import { switchActiveBranchAction } from '@/app/(dashboard)/dashboard/branches/actions';
import type { BranchRecord } from '@/lib/auth/types';

export function BranchSelector({
  branches,
  activeBranchId,
}: {
  branches: BranchRecord[];
  activeBranchId: string | null;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const activeBranches = branches.filter((b) => b.is_active);

  if (activeBranches.length === 0) {
    return (
      <span className="flex items-center gap-1.5 text-xs text-slate-500">
        <MapPin className="h-3.5 w-3.5" />
        No active branch
      </span>
    );
  }

  return (
    <div className="flex items-center gap-1.5">
      <MapPin className="h-3.5 w-3.5 text-orange-600 shrink-0" />
      <select
        aria-label="Active Branch"
        value={activeBranchId ?? activeBranches[0].id}
        disabled={isPending}
        onChange={(e) => {
          const nextBranchId = e.target.value;
          startTransition(async () => {
            await switchActiveBranchAction(nextBranchId);
            router.refresh();
          });
        }}
        className="h-8 rounded-md border border-slate-200 bg-slate-50 px-2 text-xs font-medium text-slate-700 focus:border-orange-500 focus:outline-none"
      >
        {activeBranches.map((branch) => (
          <option key={branch.id} value={branch.id}>
            {branch.name} ({branch.code})
          </option>
        ))}
      </select>
    </div>
  );
}
