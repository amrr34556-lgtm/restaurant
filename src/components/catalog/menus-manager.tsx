'use client';

import { useActionState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Plus, Power, Trash2, Utensils } from 'lucide-react';
import {
  createMenuAction,
  deleteMenuAction,
  toggleMenuStatusAction,
  type CatalogActionState,
} from '@/app/(dashboard)/dashboard/catalog/actions';
import type { BranchRecord } from '@/lib/auth/types';
import type {
  CategoryRecord,
  MenuBranchAvailabilityRecord,
  MenuCategoryRecord,
  MenuRecord,
} from '@/lib/catalog/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';

const initialState: CatalogActionState = {};

export function MenusManager({
  menus,
  categories,
  branches,
  menuCategories,
  menuBranches,
  canManage,
}: {
  menus: MenuRecord[];
  categories: CategoryRecord[];
  branches: BranchRecord[];
  menuCategories: MenuCategoryRecord[];
  menuBranches: MenuBranchAvailabilityRecord[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [createState, createAction, createPending] = useActionState(
    createMenuAction,
    initialState,
  );
  const [isPending, startTransition] = useTransition();

  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const branchMap = new Map(branches.map((b) => [b.id, `${b.name} (${b.code})`]));

  return (
    <div className="space-y-6">
      {canManage && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Plus className="h-4 w-4 text-orange-600" />
              Create Menu
            </CardTitle>
            <CardDescription>
              Group categories into scheduled menus (e.g., Breakfast, Lunch, Dinner, Delivery).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={createAction} className="space-y-4">
              {createState.error && <Alert variant="error">{createState.error}</Alert>}
              {createState.success && <Alert variant="success">{createState.success}</Alert>}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="menuName">Menu Name *</Label>
                  <Input
                    id="menuName"
                    name="name"
                    placeholder="All-Day Dine-In Menu"
                    required
                    disabled={createPending}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="menuDesc">Description</Label>
                  <Input
                    id="menuDesc"
                    name="description"
                    placeholder="Main dining room menu"
                    disabled={createPending}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="menuStart">Available From (Optional)</Label>
                  <Input id="menuStart" name="scheduleStart" type="time" disabled={createPending} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="menuEnd">Available Until (Optional)</Label>
                  <Input id="menuEnd" name="scheduleEnd" type="time" disabled={createPending} />
                </div>
              </div>

              {categories.length > 0 && (
                <div className="space-y-1.5">
                  <Label>Included Categories</Label>
                  <div className="flex flex-wrap gap-2">
                    {categories.map((cat) => (
                      <label
                        key={cat.id}
                        className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                      >
                        <input
                          type="checkbox"
                          name="categoryIds"
                          value={cat.id}
                          disabled={createPending}
                          className="h-3.5 w-3.5 accent-orange-600"
                        />
                        {cat.name}
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {branches.length > 0 && (
                <div className="space-y-1.5">
                  <Label>Branch Availability</Label>
                  <div className="flex flex-wrap gap-2">
                    {branches.map((branch) => (
                      <label
                        key={branch.id}
                        className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                      >
                        <input
                          type="checkbox"
                          name="branchIds"
                          value={branch.id}
                          defaultChecked
                          disabled={createPending}
                          className="h-3.5 w-3.5 accent-orange-600"
                        />
                        {branch.name} ({branch.code})
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <Button type="submit" disabled={createPending}>
                {createPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                Create Menu
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {menus.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-10 text-center text-sm text-slate-500">
            <Utensils className="h-8 w-8 text-slate-300 mb-2" />
            No menus created yet.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {menus.map((menu) => {
            const linkedCats = menuCategories
              .filter((mc) => mc.menu_id === menu.id)
              .map((mc) => catMap.get(mc.category_id))
              .filter(Boolean);
            const linkedBranches = menuBranches
              .filter((mb) => mb.menu_id === menu.id && mb.is_available)
              .map((mb) => branchMap.get(mb.branch_id))
              .filter(Boolean);

            return (
              <Card key={menu.id}>
                <CardHeader className="flex flex-row items-start justify-between gap-2 pb-3">
                  <div>
                    <CardTitle className="text-base">{menu.name}</CardTitle>
                    {menu.description && <CardDescription>{menu.description}</CardDescription>}
                  </div>
                  <Badge variant={menu.is_active ? 'success' : 'secondary'}>
                    {menu.is_active ? 'Active' : 'Inactive'}
                  </Badge>
                </CardHeader>
                <CardContent className="space-y-3 text-xs text-slate-600">
                  {menu.availability_schedule?.start && menu.availability_schedule?.end && (
                    <p>
                      Schedule:{' '}
                      <strong className="text-slate-800">
                        {menu.availability_schedule.start} – {menu.availability_schedule.end}
                      </strong>
                    </p>
                  )}
                  <div>
                    <p className="font-medium text-slate-700 mb-1">Categories:</p>
                    <div className="flex flex-wrap gap-1">
                      {linkedCats.length > 0 ? (
                        linkedCats.map((name) => (
                          <Badge key={name} variant="secondary">
                            {name}
                          </Badge>
                        ))
                      ) : (
                        <span className="text-slate-400">None assigned</span>
                      )}
                    </div>
                  </div>
                  <div>
                    <p className="font-medium text-slate-700 mb-1">Branches:</p>
                    <p>{linkedBranches.length > 0 ? linkedBranches.join(', ') : 'None'}</p>
                  </div>

                  {canManage && (
                    <div className="flex items-center gap-2 pt-2 border-t border-slate-200">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isPending}
                        onClick={() => {
                          startTransition(async () => {
                            await toggleMenuStatusAction(menu.id, !menu.is_active);
                            router.refresh();
                          });
                        }}
                      >
                        <Power className="h-3.5 w-3.5" />
                        {menu.is_active ? 'Deactivate' : 'Activate'}
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        disabled={isPending}
                        onClick={() => {
                          startTransition(async () => {
                            await deleteMenuAction(menu.id);
                            router.refresh();
                          });
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
