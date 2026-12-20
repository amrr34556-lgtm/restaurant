'use client';

import { useState, useTransition } from 'react';
import { Bell, Check, Plug, RefreshCw, Webhook } from 'lucide-react';
import {
  markNotificationReadAction,
  registerWebhookEndpointAction,
  scanOperationalAlertsAction,
} from '@/app/(dashboard)/dashboard/notifications/actions';
import type { IntegrationStatusItem } from '@/lib/integrations/providers';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export interface NotificationRow {
  id: string;
  category: string;
  severity: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface WebhookRow {
  id: string;
  url: string;
  subscribed_events: string[];
  is_active: boolean;
}

export interface DeliveryRow {
  id: string;
  channel: string;
  recipient: string;
  status: string;
  retry_count: number;
  error_message: string | null;
  created_at: string;
}

interface NotificationsHubProps {
  notifications: NotificationRow[];
  integrations: IntegrationStatusItem[];
  webhooks: WebhookRow[];
  deliveries: DeliveryRow[];
  canManageSettings: boolean;
}

export function NotificationsHub({
  notifications,
  integrations,
  webhooks,
  deliveries,
  canManageSettings,
}: NotificationsHubProps) {
  const [webhookUrl, setWebhookUrl] = useState('');
  const [webhookEvent, setWebhookEvent] = useState<
    'order.completed' | 'payment.recorded' | 'inventory.low_stock' | 'sync.conflict'
  >('order.completed');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleScan = () => {
    setFeedback(null);
    startTransition(async () => {
      const res = await scanOperationalAlertsAction();
      setFeedback(
        res.ok
          ? { type: 'ok', text: res.message ?? 'Scan complete.' }
          : { type: 'err', text: res.error ?? 'Scan failed.' },
      );
    });
  };

  const handleMarkRead = (id: string) => {
    startTransition(async () => {
      await markNotificationReadAction(id);
    });
  };

  const handleAddWebhook = () => {
    setFeedback(null);
    startTransition(async () => {
      const res = await registerWebhookEndpointAction({ url: webhookUrl, event: webhookEvent });
      if (res.ok) {
        setWebhookUrl('');
        setFeedback({ type: 'ok', text: res.message ?? 'Webhook added.' });
      } else {
        setFeedback({ type: 'err', text: res.error ?? 'Failed to add webhook.' });
      }
    });
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`rounded-lg border p-3 text-sm ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* In-App Notifications */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Bell className="h-5 w-5 text-orange-600" /> In-App Operational Alerts (
              {notifications.filter((n) => !n.is_read).length} unread)
            </CardTitle>
            <CardDescription>
              Low stock, kitchen delays, failed offline syncs, subscription expiry, and payment alerts.
            </CardDescription>
          </div>
          <Button type="button" size="sm" variant="outline" disabled={isPending} onClick={handleScan}>
            <RefreshCw className="h-4 w-4" /> Scan Live Alerts
          </Button>
        </CardHeader>
        <CardContent className="space-y-2">
          {notifications.length === 0 ? (
            <p className="text-sm text-slate-500">
              No notifications yet. Click &ldquo;Scan Live Alerts&rdquo; to check inventory and sync status.
            </p>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={`flex items-start justify-between gap-3 rounded-lg border p-3 text-xs ${
                  n.is_read ? 'border-slate-200 bg-white' : 'border-orange-200 bg-orange-50/40'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={
                        n.severity === 'critical'
                          ? 'warning'
                          : n.severity === 'warning'
                            ? 'warning'
                            : 'secondary'
                      }
                    >
                      {n.category.replace('_', ' ')}
                    </Badge>
                    <span className="font-semibold text-slate-900">{n.title}</span>
                  </div>
                  <p className="text-slate-600">{n.message}</p>
                  <p className="text-[11px] text-slate-400">
                    {new Date(n.created_at).toLocaleString()}
                  </p>
                </div>
                {!n.is_read && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isPending}
                    onClick={() => handleMarkRead(n.id)}
                  >
                    <Check className="h-3.5 w-3.5" /> Read
                  </Button>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* External Provider Integration Status */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Plug className="h-4 w-4 text-orange-600" /> External Provider Adapters &amp; Status
          </CardTitle>
          <CardDescription>
            Providers operate through typed server-side adapters. No credentials are fabricated or exposed to the browser.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2">
          {integrations.map((item) => (
            <div
              key={item.providerType}
              className="rounded-lg border border-slate-200 p-3 flex items-start justify-between gap-3"
            >
              <div className="space-y-1 text-xs">
                <p className="font-semibold text-slate-900">{item.label}</p>
                <p className="text-slate-500">{item.details}</p>
              </div>
              <Badge
                variant={
                  item.status === 'configured' || item.status === 'browser_native'
                    ? 'success'
                    : 'secondary'
                }
              >
                {item.status.replace('_', ' ')}
              </Badge>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Signed Webhooks & Delivery Logs */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Webhook className="h-4 w-4 text-orange-600" /> Outbound HTTPS Webhooks ({webhooks.length})
            </CardTitle>
            <CardDescription>
              Payloads are signed with HMAC-SHA256 and verified using constant-time comparison.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {canManageSettings && (
              <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div>
                  <Label htmlFor="wh-url">HTTPS Endpoint URL</Label>
                  <Input
                    id="wh-url"
                    value={webhookUrl}
                    onChange={(e) => setWebhookUrl(e.target.value)}
                    placeholder="https://example.com/webhooks/restorax"
                  />
                </div>
                <div>
                  <Label htmlFor="wh-event">Event</Label>
                  <select
                    id="wh-event"
                    className="mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm"
                    value={webhookEvent}
                    onChange={(e) =>
                      setWebhookEvent(
                        e.target.value as
                          | 'order.completed'
                          | 'payment.recorded'
                          | 'inventory.low_stock'
                          | 'sync.conflict',
                      )
                    }
                  >
                    <option value="order.completed">order.completed</option>
                    <option value="payment.recorded">payment.recorded</option>
                    <option value="inventory.low_stock">inventory.low_stock</option>
                    <option value="sync.conflict">sync.conflict</option>
                  </select>
                </div>
                <Button type="button" size="sm" disabled={isPending} onClick={handleAddWebhook}>
                  Register Webhook
                </Button>
              </div>
            )}

            {webhooks.length === 0 ? (
              <p className="text-xs text-slate-500">No webhook endpoints registered.</p>
            ) : (
              webhooks.map((w) => (
                <div key={w.id} className="rounded border border-slate-200 p-2 text-xs">
                  <p className="font-mono truncate">{w.url}</p>
                  <p className="text-slate-500 mt-0.5">Events: {w.subscribed_events.join(', ')}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Delivery &amp; Failure Log ({deliveries.length})</CardTitle>
            <CardDescription>Idempotent notification delivery attempts across channels.</CardDescription>
          </CardHeader>
          <CardContent>
            {deliveries.length === 0 ? (
              <p className="text-xs text-slate-500">No external delivery attempts logged yet.</p>
            ) : (
              <ul className="space-y-2 text-xs">
                {deliveries.map((d) => (
                  <li key={d.id} className="rounded border border-slate-200 p-2">
                    <div className="flex justify-between">
                      <span className="font-medium">
                        {d.channel} → {d.recipient}
                      </span>
                      <Badge variant={d.status === 'sent' ? 'success' : 'warning'}>
                        {d.status}
                      </Badge>
                    </div>
                    {d.error_message && <p className="text-red-600 mt-1">{d.error_message}</p>}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
