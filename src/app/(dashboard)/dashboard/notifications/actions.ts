'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import { webhookEndpointSchema } from '@/lib/integrations/providers';

export interface NotificationActionResult {
  ok: boolean;
  error?: string;
  message?: string;
}

export async function markNotificationReadAction(
  notificationId: string,
): Promise<NotificationActionResult> {
  const tenant = await requireTenantContext();
  const supabase = await createClient();

  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq('id', notificationId)
    .eq('organization_id', tenant.organization.id);

  if (error) return { ok: false, error: error.message };
  revalidatePath('/dashboard/notifications');
  return { ok: true };
}

export async function scanOperationalAlertsAction(): Promise<NotificationActionResult> {
  const tenant = await requireTenantContext();
  const supabase = await createClient();
  const orgId = tenant.organization.id;
  const branchId = tenant.activeBranch?.id ?? null;

  const [invRes, syncRes] = await Promise.all([
    supabase
      .from('inventory_items')
      .select('id, name, current_stock, minimum_stock')
      .eq('organization_id', orgId)
      .eq('is_active', true),
    supabase
      .from('offline_sync_events')
      .select('id, local_id, conflict_reason')
      .eq('organization_id', orgId)
      .eq('status', 'conflict')
      .limit(10),
  ]);

  const inserts: Array<{
    organization_id: string;
    branch_id: string | null;
    category: string;
    severity: string;
    title: string;
    message: string;
  }> = [];

  const lowStock = (invRes.data ?? []).filter(
    (item) => Number(item.current_stock) <= Number(item.minimum_stock),
  );
  if (lowStock.length > 0) {
    inserts.push({
      organization_id: orgId,
      branch_id: branchId,
      category: 'low_stock',
      severity: 'warning',
      title: `${lowStock.length} inventory item(s) at or below minimum stock`,
      message: `Low stock items: ${lowStock
        .slice(0, 5)
        .map((i) => i.name)
        .join(', ')}.`,
    });
  }

  const conflicts = syncRes.data ?? [];
  if (conflicts.length > 0) {
    inserts.push({
      organization_id: orgId,
      branch_id: branchId,
      category: 'failed_sync',
      severity: 'critical',
      title: `${conflicts.length} offline POS sync conflict(s) require review`,
      message: `Review offline sync conflicts in Offline POS before closing the register.`,
    });
  }

  if (inserts.length === 0) {
    return { ok: true, message: 'No low-stock or sync-conflict alerts detected.' };
  }

  const { error } = await supabase.from('notifications').insert(inserts);
  if (error) return { ok: false, error: error.message };

  revalidatePath('/dashboard/notifications');
  return { ok: true, message: `Generated ${inserts.length} operational alert(s).` };
}

export async function registerWebhookEndpointAction(input: {
  url: string;
  event: 'order.completed' | 'payment.recorded' | 'inventory.low_stock' | 'sync.conflict';
}): Promise<NotificationActionResult> {
  const tenant = await requireTenantContext();
  const subject = {
    isOwner: tenant.membership.is_owner,
    permissions: tenant.permissions,
  };
  if (!hasPermission(subject, 'settings.manage')) {
    return { ok: false, error: 'You do not have permission to configure webhooks.' };
  }

  const parsed = webhookEndpointSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid webhook input.' };
  }

  const supabase = await createClient();
  const { error } = await supabase.from('webhook_endpoints').insert({
    organization_id: tenant.organization.id,
    url: parsed.data.url,
    subscribed_events: [parsed.data.event],
    is_active: true,
  });

  if (error) return { ok: false, error: error.message };
  revalidatePath('/dashboard/notifications');
  return { ok: true, message: 'HTTPS webhook endpoint registered.' };
}
