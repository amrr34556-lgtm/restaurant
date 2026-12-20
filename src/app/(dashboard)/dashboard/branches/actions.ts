'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { ACTIVE_BRANCH_COOKIE, requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import {
  branchFormSchema,
  DEFAULT_OPERATING_HOURS,
  operatingHoursSchema,
  type OperatingHours,
} from '@/lib/validation/settings';

export interface BranchActionState {
  error?: string;
  success?: string;
}

export async function switchActiveBranchAction(branchId: string): Promise<{ ok: boolean; error?: string }> {
  const tenant = await requireTenantContext();
  const authorized = tenant.branches.find((b) => b.id === branchId && b.is_active);

  if (!authorized) {
    return { ok: false, error: 'You are not authorized to access that branch.' };
  }

  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_BRANCH_COOKIE, authorized.id, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });

  revalidatePath('/dashboard');
  return { ok: true };
}

export async function createBranchAction(
  _prev: BranchActionState,
  formData: FormData,
): Promise<BranchActionState> {
  const tenant = await requireTenantContext();
  if (
    !hasPermission(
      { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
      'branch.create',
    )
  ) {
    return { error: 'You do not have permission to create branches.' };
  }

  const parsed = branchFormSchema.safeParse({
    name: formData.get('name'),
    code: formData.get('code'),
    address: formData.get('address') ?? '',
    city: formData.get('city') ?? '',
    countryCode: formData.get('countryCode') || tenant.settings?.country_code || 'PK',
    phone: formData.get('phone') ?? '',
    email: formData.get('email') ?? '',
    timezone: formData.get('timezone') || tenant.settings?.timezone || 'Asia/Karachi',
    isActive: true,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid branch details.' };
  }

  const supabase = await createClient();
  const { error } = await supabase.from('branches').insert({
    organization_id: tenant.organization.id,
    name: parsed.data.name,
    code: parsed.data.code,
    address: parsed.data.address || null,
    city: parsed.data.city || null,
    country_code: parsed.data.countryCode,
    phone: parsed.data.phone || null,
    email: parsed.data.email || null,
    timezone: parsed.data.timezone,
    is_primary: false,
    is_active: true,
    operating_hours: DEFAULT_OPERATING_HOURS,
  });

  if (error) {
    if (error.code === '23505') {
      return { error: 'A branch with this code already exists in your organization.' };
    }
    return { error: error.message };
  }

  revalidatePath('/dashboard');
  revalidatePath('/dashboard/branches');
  return { success: `Branch "${parsed.data.name}" created.` };
}

export async function updateBranchAction(payload: {
  branchId: string;
  name: string;
  code: string;
  address: string;
  city: string;
  countryCode: string;
  phone: string;
  email: string;
  timezone: string;
  isActive: boolean;
  operatingHours: OperatingHours;
}): Promise<BranchActionState> {
  const tenant = await requireTenantContext();
  if (
    !hasPermission(
      { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
      'branch.update',
    )
  ) {
    return { error: 'You do not have permission to update branches.' };
  }

  const existing = tenant.branches.find((b) => b.id === payload.branchId);
  if (!existing) {
    return { error: 'Branch not found or access denied.' };
  }

  const parsedBranch = branchFormSchema.safeParse({
    name: payload.name,
    code: payload.code,
    address: payload.address,
    city: payload.city,
    countryCode: payload.countryCode,
    phone: payload.phone,
    email: payload.email,
    timezone: payload.timezone,
    isActive: existing.is_primary ? true : payload.isActive,
  });

  if (!parsedBranch.success) {
    return { error: parsedBranch.error.issues[0]?.message ?? 'Invalid branch profile.' };
  }

  const parsedHours = operatingHoursSchema.safeParse(payload.operatingHours);
  if (!parsedHours.success) {
    return { error: parsedHours.error.issues[0]?.message ?? 'Invalid operating hours.' };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from('branches')
    .update({
      name: parsedBranch.data.name,
      code: parsedBranch.data.code,
      address: parsedBranch.data.address || null,
      city: parsedBranch.data.city || null,
      country_code: parsedBranch.data.countryCode,
      phone: parsedBranch.data.phone || null,
      email: parsedBranch.data.email || null,
      timezone: parsedBranch.data.timezone,
      is_active: parsedBranch.data.isActive,
      operating_hours: parsedHours.data,
    })
    .eq('id', existing.id)
    .eq('organization_id', tenant.organization.id);

  if (error) {
    if (error.code === '23505') {
      return { error: 'Another branch in your organization already uses this code.' };
    }
    return { error: error.message };
  }

  revalidatePath('/dashboard');
  revalidatePath('/dashboard/branches');
  return { success: `Saved changes for ${parsedBranch.data.name}.` };
}
