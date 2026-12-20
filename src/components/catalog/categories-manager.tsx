'use client';

import { useActionState, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ImageIcon, Loader2, Plus, Save, Trash2, Upload } from 'lucide-react';
import {
  createCategoryAction,
  deleteCategoryAction,
  updateCategoryAction,
  uploadCategoryImageAction,
  type CatalogActionState,
} from '@/app/(dashboard)/dashboard/catalog/actions';
import type { BranchRecord } from '@/lib/auth/types';
import type {
  CategoryBranchAvailabilityRecord,
  CategoryRecord,
} from '@/lib/catalog/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';

const initialState: CatalogActionState = {};

function CategoryRowEditor({
  category,
  branches,
  availableBranchIds,
  canManage,
}: {
  category: CategoryRecord;
  branches: BranchRecord[];
  availableBranchIds: string[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [status, setStatus] = useState<CatalogActionState>({});

  function handleUpdate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setStatus({});
    startTransition(async () => {
      const res = await updateCategoryAction(category.id, fd);
      setStatus(res);
      if (res.success) router.refresh();
    });
  }

  function handleImageUpload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setStatus({});
    startTransition(async () => {
      const res = await uploadCategoryImageAction(category.id, fd);
      setStatus(res);
      if (res.success) router.refresh();
    });
  }

  function handleDelete() {
    setStatus({});
    startTransition(async () => {
      const res = await deleteCategoryAction(category.id);
      setStatus(res);
      if (res.success) router.refresh();
    });
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
            {category.image_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={category.image_url}
                alt={category.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <ImageIcon className="h-4 w-4 text-slate-400" />
            )}
          </div>
          <div>
            <CardTitle className="text-base">{category.name}</CardTitle>
            <CardDescription>Sort order: {category.sort_order}</CardDescription>
          </div>
        </div>
        <Badge variant={category.is_active ? 'success' : 'secondary'}>
          {category.is_active ? 'Active' : 'Inactive'}
        </Badge>
      </CardHeader>

      <CardContent className="space-y-4">
        {status.error && <Alert variant="error">{status.error}</Alert>}
        {status.success && <Alert variant="success">{status.success}</Alert>}

        <form onSubmit={handleUpdate} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label>Name</Label>
              <Input
                name="name"
                defaultValue={category.name}
                disabled={!canManage || isPending}
                required
              />
            </div>
            <div className="space-y-1">
              <Label>Sort Order</Label>
              <Input
                name="sortOrder"
                type="number"
                min="0"
                defaultValue={category.sort_order}
                disabled={!canManage || isPending}
              />
            </div>
            <div className="space-y-1">
              <Label>Description</Label>
              <Input
                name="description"
                defaultValue={category.description ?? ''}
                disabled={!canManage || isPending}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                name="isActive"
                defaultChecked={category.is_active}
                disabled={!canManage || isPending}
                className="h-4 w-4 accent-orange-600"
              />
              Active
            </label>

            {branches.map((branch) => (
              <label
                key={branch.id}
                className="flex items-center gap-1.5 rounded border border-slate-200 px-2.5 py-1 text-xs"
              >
                <input
                  type="checkbox"
                  name="branchIds"
                  value={branch.id}
                  defaultChecked={availableBranchIds.includes(branch.id)}
                  disabled={!canManage || isPending}
                  className="h-3.5 w-3.5 accent-orange-600"
                />
                {branch.code}
              </label>
            ))}
          </div>

          {canManage && (
            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" size="sm" disabled={isPending}>
                {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                Save
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={isPending}
                onClick={handleDelete}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </Button>
            </div>
          )}
        </form>

        {canManage && (
          <form
            onSubmit={handleImageUpload}
            className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3"
          >
            <Input
              name="image"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="max-w-xs h-9 text-xs"
              disabled={isPending}
              required
            />
            <Button type="submit" variant="outline" size="sm" disabled={isPending}>
              <Upload className="h-3.5 w-3.5" />
              Upload Image
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

export function CategoriesManager({
  categories,
  branches,
  availability,
  canManage,
}: {
  categories: CategoryRecord[];
  branches: BranchRecord[];
  availability: CategoryBranchAvailabilityRecord[];
  canManage: boolean;
}) {
  const [createState, createAction, createPending] = useActionState(
    createCategoryAction,
    initialState,
  );

  return (
    <div className="space-y-6">
      {canManage && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Plus className="h-4 w-4 text-orange-600" />
              New Category
            </CardTitle>
            <CardDescription>
              Organize your menu into sortable categories with branch-level availability.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={createAction} className="space-y-4">
              {createState.error && <Alert variant="error">{createState.error}</Alert>}
              {createState.success && <Alert variant="success">{createState.success}</Alert>}

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="catName">Category Name *</Label>
                  <Input
                    id="catName"
                    name="name"
                    placeholder="Burgers & Sandwiches"
                    required
                    disabled={createPending}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="catSort">Sort Order</Label>
                  <Input
                    id="catSort"
                    name="sortOrder"
                    type="number"
                    min="0"
                    defaultValue={0}
                    disabled={createPending}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="catDesc">Description</Label>
                  <Input
                    id="catDesc"
                    name="description"
                    placeholder="Flame-grilled burgers and club sandwiches"
                    disabled={createPending}
                  />
                </div>
              </div>

              {branches.length > 0 && (
                <div className="flex flex-wrap gap-3 text-sm">
                  {branches.map((branch) => (
                    <label
                      key={branch.id}
                      className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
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
              )}

              <Button type="submit" disabled={createPending}>
                {createPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                Create Category
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {categories.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-slate-500">
            No categories created yet.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {categories.map((cat) => {
            const availIds = availability
              .filter((a) => a.category_id === cat.id && a.is_available)
              .map((a) => a.branch_id);
            return (
              <CategoryRowEditor
                key={cat.id}
                category={cat}
                branches={branches}
                availableBranchIds={availIds}
                canManage={canManage}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
