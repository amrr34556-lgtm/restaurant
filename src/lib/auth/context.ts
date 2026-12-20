import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/env';

export const ACTIVE_BRANCH_COOKIE = 'restorax_active_branch';
import type {
  BranchRecord,
  MembershipRecord,
  OrganizationRecord,
  OrganizationSettingsRecord,
  ProfileRecord,
  TenantContext,
} from '@/lib/auth/types';

export async function getAuthenticatedUser() {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  return user;
}

export async function requireAuth() {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect('/login');
  }
  return user;
}

export async function getTenantContext(): Promise<TenantContext | null> {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return null;
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, email, full_name, phone, avatar_url, default_organization_id, is_platform_admin')
    .eq('id', user.id)
    .maybeSingle<ProfileRecord>();

  const { data: memberships } = await supabase
    .from('organization_memberships')
    .select('id, organization_id, user_id, status, is_owner, all_branches, default_branch_id')
    .eq('user_id', user.id)
    .eq('status', 'active')
    .order('created_at', { ascending: true })
    .returns<MembershipRecord[]>();

  if (!memberships || memberships.length === 0) {
    return null;
  }

  const activeMembership =
    memberships.find((m) => m.organization_id === profile?.default_organization_id) ??
    memberships[0];

  const [orgRes, settingsRes, branchesRes, rolesRes] = await Promise.all([
    supabase
      .from('organizations')
      .select(
        'id, name, slug, legal_name, business_type, status, onboarding_completed, onboarding_step, owner_user_id',
      )
      .eq('id', activeMembership.organization_id)
      .single<OrganizationRecord>(),
    supabase
      .from('organization_settings')
      .select(
        'organization_id, currency_code, currency_symbol, timezone, country_code, language_code, date_format, tax_enabled, default_tax_rate, tax_inclusive, order_number_prefix, default_order_type, table_management_enabled, receipt_header, receipt_footer, receipt_paper_width_mm, logo_url, contact_email, contact_phone, address',
      )
      .eq('organization_id', activeMembership.organization_id)
      .maybeSingle<OrganizationSettingsRecord>(),
    supabase
      .from('branches')
      .select(
        'id, organization_id, name, code, address, city, country_code, phone, email, timezone, is_primary, is_active, operating_hours',
      )
      .eq('organization_id', activeMembership.organization_id)
      .order('is_primary', { ascending: false })
      .order('name', { ascending: true })
      .returns<BranchRecord[]>(),
    supabase
      .from('membership_roles')
      .select('roles(code, role_permissions(permission_code))')
      .eq('membership_id', activeMembership.id),
  ]);

  if (orgRes.error || !orgRes.data) {
    return null;
  }

  const branches = branchesRes.data ?? [];
  const activeBranches = branches.filter((b) => b.is_active);
  const cookieStore = await cookies();
  const cookieBranchId = cookieStore.get(ACTIVE_BRANCH_COOKIE)?.value;

  const activeBranch =
    activeBranches.find((b) => b.id === cookieBranchId) ??
    activeBranches.find((b) => b.id === activeMembership.default_branch_id) ??
    activeBranches.find((b) => b.is_primary) ??
    activeBranches[0] ??
    branches[0] ??
    null;

  const roleCodes = new Set<string>();
  const permissionCodes = new Set<string>();

  interface JoinedRoleRow {
    roles:
      | {
          code: string;
          role_permissions: Array<{ permission_code: string }> | null;
        }
      | Array<{
          code: string;
          role_permissions: Array<{ permission_code: string }> | null;
        }>
      | null;
  }

  const roleRows = (rolesRes.data ?? []) as unknown as JoinedRoleRow[];
  for (const row of roleRows) {
    const roleList = Array.isArray(row.roles) ? row.roles : row.roles ? [row.roles] : [];
    for (const role of roleList) {
      roleCodes.add(role.code);
      for (const perm of role.role_permissions ?? []) {
        permissionCodes.add(perm.permission_code);
      }
    }
  }

  return {
    user: {
      id: user.id,
      email: user.email ?? profile?.email ?? '',
    },
    profile: profile ?? {
      id: user.id,
      email: user.email ?? '',
      full_name: null,
      phone: null,
      avatar_url: null,
      default_organization_id: activeMembership.organization_id,
      is_platform_admin: false,
    },
    organization: orgRes.data,
    settings: settingsRes.data ?? null,
    membership: activeMembership,
    branches,
    activeBranch,
    roles: Array.from(roleCodes),
    permissions: Array.from(permissionCodes),
  };
}

export async function requireTenantContext(): Promise<TenantContext> {
  const user = await requireAuth();
  const context = await getTenantContext();

  if (!context) {
    redirect('/onboarding');
  }

  if (context.user.id !== user.id) {
    redirect('/login');
  }

  return context;
}
