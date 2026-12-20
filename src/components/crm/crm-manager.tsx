'use client';

import { useActionState, useMemo, useState } from 'react';
import { Award, MessageSquare, Plus, Search, Star, Users } from 'lucide-react';
import {
  createCustomerAction,
  recordFeedbackAction,
  recordLoyaltyTransactionAction,
  updateLoyaltySettingsAction,
  type CrmActionState,
} from '@/app/(dashboard)/dashboard/crm/actions';
import { formatMoney } from '@/lib/validation/catalog';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';

export interface CustomerRow {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  preferences: string | null;
  status: string;
  loyalty_points_balance: number;
  total_orders_count: number;
  total_spent: string;
  registered_at: string;
}

export interface LoyaltySettingsRow {
  is_enabled: boolean;
  points_per_currency_unit: string;
  currency_value_per_point: string;
  min_redemption_points: number;
  points_expiry_days: number | null;
}

export interface LoyaltyLedgerRow {
  id: string;
  customer_id: string;
  transaction_type: string;
  points_delta: number;
  balance_after: number;
  reason: string | null;
  created_at: string;
}

export interface FeedbackRow {
  id: string;
  customer_id: string | null;
  rating: number;
  comment: string | null;
  created_at: string;
}

const initialState: CrmActionState = {};

export function CrmManager({
  customers,
  loyaltySettings,
  ledger,
  feedback,
  currencySymbol,
  canManage,
}: {
  customers: CustomerRow[];
  loyaltySettings: LoyaltySettingsRow | null;
  ledger: LoyaltyLedgerRow[];
  feedback: FeedbackRow[];
  currencySymbol: string;
  canManage: boolean;
}) {
  const [tab, setTab] = useState<'customers' | 'loyalty' | 'feedback'>('customers');
  const [search, setSearch] = useState('');

  const [custState, custAction, custPending] = useActionState(createCustomerAction, initialState);
  const [rulesState, rulesAction, rulesPending] = useActionState(
    updateLoyaltySettingsAction,
    initialState,
  );
  const [txState, txAction, txPending] = useActionState(
    recordLoyaltyTransactionAction,
    initialState,
  );
  const [fbState, fbAction, fbPending] = useActionState(recordFeedbackAction, initialState);

  const custMap = useMemo(() => new Map(customers.map((c) => [c.id, c.name])), [customers]);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.phone ?? '').toLowerCase().includes(q) ||
        (c.email ?? '').toLowerCase().includes(q),
    );
  }, [customers, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <Button
          type="button"
          size="sm"
          variant={tab === 'customers' ? 'default' : 'outline'}
          onClick={() => setTab('customers')}
        >
          <Users className="h-4 w-4" />
          Customers ({customers.length})
        </Button>
        <Button
          type="button"
          size="sm"
          variant={tab === 'loyalty' ? 'default' : 'outline'}
          onClick={() => setTab('loyalty')}
        >
          <Award className="h-4 w-4" />
          Loyalty &amp; Ledger
        </Button>
        <Button
          type="button"
          size="sm"
          variant={tab === 'feedback' ? 'default' : 'outline'}
          onClick={() => setTab('feedback')}
        >
          <MessageSquare className="h-4 w-4" />
          Feedback ({feedback.length})
        </Button>
      </div>

      {tab === 'customers' && (
        <div className="space-y-6">
          {canManage && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Add Customer Profile</CardTitle>
                <CardDescription>
                  Guest &amp; walk-in checkout remains supported without creating a profile.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form action={custAction} className="space-y-3">
                  {custState.error && <Alert variant="error">{custState.error}</Alert>}
                  {custState.success && <Alert variant="success">{custState.success}</Alert>}

                  <div className="grid gap-3 sm:grid-cols-3">
                    <Input name="name" placeholder="Full Name *" required disabled={custPending} />
                    <Input name="phone" placeholder="Phone (+92…)" disabled={custPending} />
                    <Input name="email" type="email" placeholder="Email" disabled={custPending} />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input name="address" placeholder="Delivery Address" disabled={custPending} />
                    <Input name="preferences" placeholder="Preferences (e.g. No peanuts)" disabled={custPending} />
                  </div>
                  <Button type="submit" size="sm" disabled={custPending}>
                    <Plus className="h-4 w-4" />
                    Register Customer
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customers by name, phone, or email…"
              className="pl-9"
            />
          </div>

          {filteredCustomers.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-slate-500">
                No customers found.
              </CardContent>
            </Card>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Contact</th>
                    <th className="px-4 py-3 text-right">Loyalty Points</th>
                    <th className="px-4 py-3 text-right">Orders / Spend</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredCustomers.map((c) => (
                    <tr key={c.id}>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{c.name}</p>
                        {c.preferences && (
                          <p className="text-xs text-slate-500">{c.preferences}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {[c.phone, c.email].filter(Boolean).join(' · ') || '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-orange-700">
                        {c.loyalty_points_balance} pts
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs">
                        {c.total_orders_count} · {formatMoney(c.total_spent, currencySymbol)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={c.status === 'active' ? 'success' : 'secondary'}>
                          {c.status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'loyalty' && (
        <div className="space-y-6">
          {canManage && (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Loyalty Earning &amp; Redemption Rules</CardTitle>
                </CardHeader>
                <CardContent>
                  <form action={rulesAction} className="space-y-3">
                    {rulesState.error && <Alert variant="error">{rulesState.error}</Alert>}
                    {rulesState.success && <Alert variant="success">{rulesState.success}</Alert>}

                    <label className="flex items-center gap-2 text-sm font-medium">
                      <input
                        type="checkbox"
                        name="isEnabled"
                        defaultChecked={loyaltySettings?.is_enabled ?? false}
                        className="h-4 w-4 accent-orange-600"
                      />
                      Enable Loyalty Program
                    </label>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label>Points per 1 {currencySymbol}</Label>
                        <Input
                          name="pointsPerCurrencyUnit"
                          type="number"
                          step="0.001"
                          defaultValue={loyaltySettings?.points_per_currency_unit ?? '0.0100'}
                          disabled={rulesPending}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>Value per Point ({currencySymbol})</Label>
                        <Input
                          name="currencyValuePerPoint"
                          type="number"
                          step="0.01"
                          defaultValue={loyaltySettings?.currency_value_per_point ?? '1.0000'}
                          disabled={rulesPending}
                        />
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label>Min Redemption Points</Label>
                        <Input
                          name="minRedemptionPoints"
                          type="number"
                          min="0"
                          defaultValue={loyaltySettings?.min_redemption_points ?? 50}
                          disabled={rulesPending}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>Expiry Days (Optional)</Label>
                        <Input
                          name="pointsExpiryDays"
                          type="number"
                          min="1"
                          defaultValue={loyaltySettings?.points_expiry_days ?? ''}
                          placeholder="Never expires"
                          disabled={rulesPending}
                        />
                      </div>
                    </div>

                    <Button type="submit" size="sm" disabled={rulesPending}>
                      Save Loyalty Rules
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Post Loyalty Ledger Transaction</CardTitle>
                  <CardDescription>
                    Balances can only change through immutable ledger entries (never silently edited).
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form action={txAction} className="space-y-3">
                    {txState.error && <Alert variant="error">{txState.error}</Alert>}
                    {txState.success && <Alert variant="success">{txState.success}</Alert>}

                    <select
                      name="customerId"
                      required
                      disabled={txPending}
                      className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm"
                    >
                      <option value="">Select customer…</option>
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.loyalty_points_balance} pts)
                        </option>
                      ))}
                    </select>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <select
                        name="transactionType"
                        defaultValue="earn"
                        disabled={txPending}
                        className="h-10 rounded-lg border border-slate-300 bg-white px-2 text-sm"
                      >
                        <option value="earn">Earn (+)</option>
                        <option value="redeem">Redeem (-)</option>
                        <option value="adjust">Manual Adjust (+/-)</option>
                        <option value="expire">Expire (-)</option>
                      </select>
                      <Input
                        name="points"
                        type="number"
                        placeholder="Points *"
                        required
                        disabled={txPending}
                      />
                    </div>
                    <Input
                      name="reason"
                      placeholder="Audit reason *"
                      required
                      disabled={txPending}
                    />
                    <Button type="submit" size="sm" variant="outline" disabled={txPending}>
                      Record Points Transaction
                    </Button>
                  </form>
                </CardContent>
              </Card>
            </div>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Immutable Loyalty Ledger</CardTitle>
            </CardHeader>
            <CardContent>
              {ledger.length === 0 ? (
                <p className="text-sm text-slate-500">No loyalty transactions recorded yet.</p>
              ) : (
                <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 text-xs sm:text-sm">
                  {ledger.map((l) => (
                    <div key={l.id} className="flex items-center justify-between px-4 py-2.5">
                      <div>
                        <p className="font-medium text-slate-900">
                          {custMap.get(l.customer_id) ?? 'Customer'} —{' '}
                          <span className="capitalize">{l.transaction_type}</span>
                        </p>
                        <p className="text-xs text-slate-500">
                          {l.reason || '—'} · {new Date(l.created_at).toLocaleString()}
                        </p>
                      </div>
                      <div className="text-right font-mono">
                        <p className={l.points_delta >= 0 ? 'font-bold text-emerald-700' : 'font-bold text-red-700'}>
                          {l.points_delta >= 0 ? '+' : ''}
                          {l.points_delta} pts
                        </p>
                        <p className="text-[11px] text-slate-500">Bal: {l.balance_after}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === 'feedback' && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Record Customer Feedback</CardTitle>
            </CardHeader>
            <CardContent>
              <form action={fbAction} className="space-y-3">
                {fbState.error && <Alert variant="error">{fbState.error}</Alert>}
                {fbState.success && <Alert variant="success">{fbState.success}</Alert>}

                <div className="grid gap-3 sm:grid-cols-3">
                  <select
                    name="customerId"
                    disabled={fbPending}
                    className="h-10 rounded-lg border border-slate-300 bg-white px-2 text-sm"
                  >
                    <option value="">Walk-in / Guest</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <select
                    name="rating"
                    defaultValue="5"
                    disabled={fbPending}
                    className="h-10 rounded-lg border border-slate-300 bg-white px-2 text-sm"
                  >
                    <option value="5">5 Stars — Excellent</option>
                    <option value="4">4 Stars — Good</option>
                    <option value="3">3 Stars — Average</option>
                    <option value="2">2 Stars — Poor</option>
                    <option value="1">1 Star — Very Poor</option>
                  </select>
                  <Input name="comment" placeholder="Guest comment…" disabled={fbPending} />
                </div>
                <Button type="submit" size="sm" disabled={fbPending}>
                  Save Feedback
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Recent Feedback</CardTitle>
            </CardHeader>
            <CardContent>
              {feedback.length === 0 ? (
                <p className="text-sm text-slate-500">No feedback recorded yet.</p>
              ) : (
                <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 text-sm">
                  {feedback.map((f) => (
                    <div key={f.id} className="flex items-center justify-between px-4 py-3">
                      <div>
                        <p className="font-medium text-slate-900">
                          {f.customer_id ? custMap.get(f.customer_id) ?? 'Customer' : 'Walk-in Guest'}
                        </p>
                        {f.comment && <p className="text-xs text-slate-600">{f.comment}</p>}
                      </div>
                      <Badge variant="default">
                        <Star className="mr-1 h-3 w-3" />
                        {f.rating}/5
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
