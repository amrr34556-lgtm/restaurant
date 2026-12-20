'use client';

import { useState, useTransition } from 'react';
import { Check, CreditCard, ShieldAlert, Sparkles, X } from 'lucide-react';
import {
  cancelSubscriptionAction,
  requestSubscriptionInvoiceAction,
  startTrialSubscriptionAction,
} from '@/app/(dashboard)/dashboard/billing/actions';
import type {
  ModuleFeatureKey,
  SubscriptionAccessDecision,
  SubscriptionPlanEntitlements,
} from '@/lib/billing/entitlements';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export interface BillingInvoiceRow {
  id: string;
  invoice_number: string;
  plan_code: string;
  billing_cycle: string;
  subtotal: string;
  discount_amount: string;
  total_amount: string;
  currency_code: string;
  status: string;
  payment_verification_mode: string;
  created_at: string;
}

interface BillingManagerProps {
  plans: SubscriptionPlanEntitlements[];
  currentPlanCode: string | null;
  subscriptionStatus: string | null;
  currentPeriodEnd: string | null;
  accessDecision: SubscriptionAccessDecision;
  usage: {
    branches: number;
    users: number;
    posDevices: number;
    products: number;
  };
  invoices: BillingInvoiceRow[];
  canManageBilling: boolean;
}

const MODULE_LABELS: Array<{ key: ModuleFeatureKey; label: string }> = [
  { key: 'reports', label: 'Analytics & Reports' },
  { key: 'qr_menu', label: 'QR Menu' },
  { key: 'inventory', label: 'Inventory & Recipes' },
  { key: 'kds', label: 'Kitchen Display (KDS)' },
  { key: 'online_ordering', label: 'Online Ordering & Delivery' },
];

export function BillingManager({
  plans,
  currentPlanCode,
  subscriptionStatus,
  currentPeriodEnd,
  accessDecision,
  usage,
  invoices,
  canManageBilling,
}: BillingManagerProps) {
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const [couponCode, setCouponCode] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const currentPlan = plans.find((p) => p.code === currentPlanCode) ?? plans[0] ?? null;

  const handleStartTrial = (planCode: string) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await startTrialSubscriptionAction(planCode);
      setFeedback(
        res.ok
          ? { type: 'ok', text: res.message ?? 'Trial started.' }
          : { type: 'err', text: res.error ?? 'Failed to start trial.' },
      );
    });
  };

  const handleRequestInvoice = (planCode: string) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await requestSubscriptionInvoiceAction({
        planCode,
        billingCycle,
        couponCode: couponCode.trim() || undefined,
      });
      setFeedback(
        res.ok
          ? { type: 'ok', text: res.message ?? 'Invoice created.' }
          : { type: 'err', text: res.error ?? 'Failed to create invoice.' },
      );
    });
  };

  const handleCancel = () => {
    setFeedback(null);
    startTransition(async () => {
      const res = await cancelSubscriptionAction();
      setFeedback(
        res.ok
          ? { type: 'ok', text: res.message ?? 'Subscription cancelled.' }
          : { type: 'err', text: res.error ?? 'Failed to cancel subscription.' },
      );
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

      {/* Current Subscription & Usage */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-start justify-between gap-4">
            <div>
              <CardTitle>Current Subscription</CardTitle>
              <CardDescription>{accessDecision.reason}</CardDescription>
            </div>
            <Badge
              variant={
                accessDecision.mode === 'full'
                  ? 'success'
                  : accessDecision.mode === 'grace'
                    ? 'warning'
                    : 'secondary'
              }
            >
              {subscriptionStatus ? subscriptionStatus.replace('_', ' ') : 'Unassigned'} (
              {accessDecision.mode.replace('_', ' ')})
            </Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-4 text-sm">
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-xs text-slate-500">Branches</p>
                <p className="text-lg font-bold text-slate-900">
                  {usage.branches} / {currentPlan?.maxBranches ?? '—'}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-xs text-slate-500">Team Members</p>
                <p className="text-lg font-bold text-slate-900">
                  {usage.users} / {currentPlan?.maxUsers ?? '—'}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-xs text-slate-500">POS Devices</p>
                <p className="text-lg font-bold text-slate-900">
                  {usage.posDevices} / {currentPlan?.maxPosDevices ?? '—'}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-xs text-slate-500">Products</p>
                <p className="text-lg font-bold text-slate-900">
                  {usage.products} / {currentPlan?.maxProducts ?? '—'}
                </p>
              </div>
            </div>

            {currentPeriodEnd && (
              <p className="text-xs text-slate-500">
                Current period ends: <strong>{new Date(currentPeriodEnd).toLocaleDateString()}</strong>
              </p>
            )}

            {canManageBilling && subscriptionStatus && subscriptionStatus !== 'cancelled' && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isPending}
                onClick={handleCancel}
              >
                Cancel Subscription
              </Button>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldAlert className="h-4 w-4 text-orange-600" /> Billing &amp; Data Policy
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs text-slate-600">
            <p>
              <strong>Manual Invoice Verification:</strong> No external payment gateway is active yet.
              Selecting a paid plan generates a traceable pending invoice; paid access activates only
              after verified payment confirmation.
            </p>
            <p>
              <strong>Zero Silent Data Deletion:</strong> If a subscription expires or is cancelled,
              your restaurant enters read-only mode. Historical orders, receipts, and inventory records
              are never silently deleted.
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Billing Cycle & Coupon Controls */}
      <div className="flex flex-wrap items-end justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant={billingCycle === 'monthly' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setBillingCycle('monthly')}
          >
            Monthly Billing
          </Button>
          <Button
            type="button"
            variant={billingCycle === 'annual' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setBillingCycle('annual')}
          >
            Annual Billing (2 months free)
          </Button>
        </div>

        <div className="w-full sm:w-64">
          <Label htmlFor="billing-coupon">Coupon Code (Optional)</Label>
          <Input
            id="billing-coupon"
            placeholder="e.g. LAUNCH20"
            value={couponCode}
            onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
          />
        </div>
      </div>

      {/* Configurable Plans */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {plans.map((plan) => {
          const isCurrent = plan.code === currentPlanCode;
          const displayPrice =
            billingCycle === 'annual' ? plan.annualPrice : plan.monthlyPrice;

          return (
            <Card
              key={plan.code}
              className={isCurrent ? 'border-orange-500 ring-1 ring-orange-500' : ''}
            >
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-lg">{plan.name}</CardTitle>
                  {isCurrent && <Badge variant="success">Current</Badge>}
                </div>
                <p className="text-2xl font-bold text-slate-900 pt-1">
                  {plan.currencyCode} {displayPrice}
                  <span className="text-xs font-normal text-slate-500">
                    /{billingCycle === 'annual' ? 'yr' : 'mo'}
                  </span>
                </p>
              </CardHeader>
              <CardContent className="space-y-4">
                <ul className="space-y-1.5 text-xs text-slate-600">
                  <li>Up to {plan.maxBranches} branch(es)</li>
                  <li>Up to {plan.maxUsers} staff users</li>
                  <li>Up to {plan.maxPosDevices} POS device(s)</li>
                  <li>Up to {plan.maxProducts} products</li>
                  <li>Support: {plan.supportLevel}</li>
                </ul>

                <ul className="space-y-1 border-t border-slate-100 pt-3 text-xs">
                  {MODULE_LABELS.map((mod) => {
                    const enabled = Boolean(plan.modules[mod.key]);
                    return (
                      <li key={mod.key} className="flex items-center gap-2">
                        {enabled ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <X className="h-3.5 w-3.5 text-slate-300" />
                        )}
                        <span className={enabled ? 'text-slate-700' : 'text-slate-400'}>
                          {mod.label}
                        </span>
                      </li>
                    );
                  })}
                </ul>

                {canManageBilling && (
                  <div className="space-y-2 pt-2">
                    <Button
                      type="button"
                      className="w-full"
                      size="sm"
                      disabled={isPending}
                      onClick={() => handleRequestInvoice(plan.code)}
                    >
                      <CreditCard className="h-4 w-4" /> Request Invoice
                    </Button>
                    {!subscriptionStatus && (
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full"
                        size="sm"
                        disabled={isPending}
                        onClick={() => handleStartTrial(plan.code)}
                      >
                        <Sparkles className="h-4 w-4" /> Start 14-Day Trial
                      </Button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Invoice History */}
      <Card>
        <CardHeader>
          <CardTitle>Billing History &amp; Invoices ({invoices.length})</CardTitle>
          <CardDescription>
            Every plan request creates a verifiable invoice record.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {invoices.length === 0 ? (
            <p className="text-sm text-slate-500">No invoices generated yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-slate-500">
                    <th className="py-2 pr-3">Invoice #</th>
                    <th className="py-2 pr-3">Plan</th>
                    <th className="py-2 pr-3">Cycle</th>
                    <th className="py-2 pr-3">Total</th>
                    <th className="py-2 pr-3">Verification</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="py-2 pr-3 font-mono font-medium">{inv.invoice_number}</td>
                      <td className="py-2 pr-3 capitalize">{inv.plan_code}</td>
                      <td className="py-2 pr-3 capitalize">{inv.billing_cycle}</td>
                      <td className="py-2 pr-3 font-semibold">
                        {inv.currency_code} {inv.total_amount}
                      </td>
                      <td className="py-2 pr-3 capitalize">
                        {inv.payment_verification_mode.replace('_', ' ')}
                      </td>
                      <td className="py-2 pr-3">
                        <Badge
                          variant={
                            inv.status === 'paid'
                              ? 'success'
                              : inv.status === 'pending'
                                ? 'warning'
                                : 'secondary'
                          }
                        >
                          {inv.status}
                        </Badge>
                      </td>
                      <td className="py-2 text-slate-500">
                        {new Date(inv.created_at).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
