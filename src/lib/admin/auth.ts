import { createClient } from '@/lib/supabase/server';

export type PlatformAdminRole = 'super_admin' | 'billing_admin' | 'support_agent';

export interface PlatformAdminContext {
  userId: string;
  email: string;
  role: PlatformAdminRole;
}

export function canPerformPlatformAction(
  role: PlatformAdminRole,
  requiredRoles: PlatformAdminRole[],
): boolean {
  return requiredRoles.includes(role);
}

/**
 * Verifies the authenticated user is an active platform administrator in public.platform_admins.
 * Returns null if not authorized (never grants access to regular tenant users).
 */
export async function getPlatformAdminContext(): Promise<PlatformAdminContext | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: adminRow } = await supabase
    .from('platform_admins')
    .select('role, is_active')
    .eq('user_id', user.id)
    .eq('is_active', true)
    .maybeSingle();

  if (!adminRow) return null;

  return {
    userId: user.id,
    email: user.email ?? '',
    role: adminRow.role as PlatformAdminRole,
  };
}
