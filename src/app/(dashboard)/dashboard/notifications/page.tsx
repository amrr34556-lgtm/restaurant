import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import { getServerIntegrationStatuses } from '@/lib/integrations/providers';
import {
  NotificationsHub,
  type DeliveryRow,
  type NotificationRow,
  type WebhookRow,
} from '@/components/notifications/notifications-hub';

export const metadata = {
  title: 'Notifications & Integrations',
};

export default async function NotificationsPage() {
  const tenant = await requireTenantContext();
  const supabase = await createClient();
  const orgId = tenant.organization.id;

  const canManageSettings = hasPermission(
    { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
    'settings.manage',
  );

  const [notifRes, webhookRes, delivRes] = await Promise.all([
    supabase
      .from('notifications')
      .select('id, category, severity, title, message, is_read, created_at')
      .eq('organization_id', orgId)
      .order('created_at', { ascending: false })
      .limit(50),
    supabase
      .from('webhook_endpoints')
      .select('id, url, subscribed_events, is_active')
      .eq('organization_id', orgId)
      .order('created_at', { ascending: false }),
    supabase
      .from('notification_deliveries')
      .select('id, channel, recipient, status, retry_count, error_message, created_at')
      .eq('organization_id', orgId)
      .order('created_at', { ascending: false })
      .limit(30),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Notifications &amp; External Integrations
        </h1>
        <p className="text-sm text-slate-500">
          In-app operational alerts, provider adapter health, signed HTTPS webhooks, and delivery logs.
        </p>
      </div>

      <NotificationsHub
        notifications={(notifRes.data ?? []) as NotificationRow[]}
        integrations={getServerIntegrationStatuses()}
        webhooks={(webhookRes.data ?? []) as WebhookRow[]}
        deliveries={(delivRes.data ?? []) as DeliveryRow[]}
        canManageSettings={canManageSettings}
      />
    </div>
  );
}
