'use client';

import { useActionState, useState } from 'react';
import { ImageIcon, Loader2, Save, Upload } from 'lucide-react';
import {
  updateOrganizationProfileAction,
  updateReceiptSettingsAction,
  updateRegionalSettingsAction,
  updateTaxSettingsAction,
  uploadOrganizationLogoAction,
  type SettingsActionState,
} from '@/app/(dashboard)/dashboard/settings/actions';
import type { OrganizationRecord, OrganizationSettingsRecord } from '@/lib/auth/types';
import {
  BUSINESS_TYPE_OPTIONS,
  CURRENCY_OPTIONS,
  TIMEZONE_OPTIONS,
} from '@/lib/auth/permissions';
import {
  DATE_FORMAT_VALUES,
  LANGUAGE_VALUES,
  ORDER_TYPE_VALUES,
} from '@/lib/validation/settings';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert } from '@/components/ui/alert';

const initialState: SettingsActionState = {};

export function SettingsPanel({
  organization,
  settings,
  canEdit,
}: {
  organization: OrganizationRecord;
  settings: OrganizationSettingsRecord | null;
  canEdit: boolean;
}) {
  const [profileState, profileAction, profilePending] = useActionState(
    updateOrganizationProfileAction,
    initialState,
  );
  const [logoState, logoAction, logoPending] = useActionState(
    uploadOrganizationLogoAction,
    initialState,
  );
  const [regionalState, regionalAction, regionalPending] = useActionState(
    updateRegionalSettingsAction,
    initialState,
  );
  const [taxState, taxAction, taxPending] = useActionState(
    updateTaxSettingsAction,
    initialState,
  );
  const [receiptState, receiptAction, receiptPending] = useActionState(
    updateReceiptSettingsAction,
    initialState,
  );

  const [currencyCode, setCurrencyCode] = useState(settings?.currency_code ?? 'PKR');
  const [currencySymbol, setCurrencySymbol] = useState(settings?.currency_symbol ?? 'Rs');

  return (
    <div className="space-y-6">
      {!canEdit && (
        <Alert variant="info">
          You have read-only access to restaurant settings. Contact an organization owner or
          administrator to make changes.
        </Alert>
      )}

      {/* Restaurant Profile */}
      <Card>
        <CardHeader>
          <CardTitle>Restaurant Profile</CardTitle>
          <CardDescription>
            Core business identity and contact information shown on receipts and customer views.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={profileAction} className="space-y-4">
            {profileState.error && <Alert variant="error">{profileState.error}</Alert>}
            {profileState.success && <Alert variant="success">{profileState.success}</Alert>}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="name">Restaurant Name</Label>
                <Input
                  id="name"
                  name="name"
                  defaultValue={organization.name}
                  disabled={!canEdit || profilePending}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="legalName">Legal Entity Name</Label>
                <Input
                  id="legalName"
                  name="legalName"
                  defaultValue={organization.legal_name ?? ''}
                  disabled={!canEdit || profilePending}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="businessType">Restaurant Type</Label>
                <select
                  id="businessType"
                  name="businessType"
                  defaultValue={organization.business_type}
                  disabled={!canEdit || profilePending}
                  className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {BUSINESS_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="contactEmail">Contact Email</Label>
                <Input
                  id="contactEmail"
                  name="contactEmail"
                  type="email"
                  defaultValue={settings?.contact_email ?? ''}
                  disabled={!canEdit || profilePending}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="contactPhone">Contact Phone</Label>
                <Input
                  id="contactPhone"
                  name="contactPhone"
                  defaultValue={settings?.contact_phone ?? ''}
                  disabled={!canEdit || profilePending}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="address">Head Office / Main Address</Label>
              <Input
                id="address"
                name="address"
                defaultValue={settings?.address ?? ''}
                disabled={!canEdit || profilePending}
              />
            </div>

            {canEdit && (
              <Button type="submit" disabled={profilePending}>
                {profilePending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Save Profile
              </Button>
            )}
          </form>
        </CardContent>
      </Card>

      {/* Logo Upload */}
      <Card>
        <CardHeader>
          <CardTitle>Restaurant Logo</CardTitle>
          <CardDescription>
            Upload a PNG, JPEG, or WebP logo (max 2 MB) stored securely in Supabase Storage.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={logoAction} className="space-y-4">
            {logoState.error && <Alert variant="error">{logoState.error}</Alert>}
            {logoState.success && <Alert variant="success">{logoState.success}</Alert>}

            <div className="flex flex-wrap items-center gap-4">
              <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                {settings?.logo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={settings.logo_url}
                    alt={`${organization.name} logo`}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <ImageIcon className="h-6 w-6 text-slate-400" />
                )}
              </div>

              <div className="flex-1 min-w-[220px] space-y-1.5">
                <Label htmlFor="logo">Logo File</Label>
                <Input
                  id="logo"
                  name="logo"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={!canEdit || logoPending}
                  required
                />
              </div>
            </div>

            {canEdit && (
              <Button type="submit" variant="outline" disabled={logoPending}>
                {logoPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4" />
                )}
                Upload Logo
              </Button>
            )}
          </form>
        </CardContent>
      </Card>

      {/* Regional & Currency */}
      <Card>
        <CardHeader>
          <CardTitle>Currency, Timezone & Locale</CardTitle>
          <CardDescription>
            Database timestamps remain in UTC and display in your selected timezone.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={regionalAction} className="space-y-4">
            {regionalState.error && <Alert variant="error">{regionalState.error}</Alert>}
            {regionalState.success && <Alert variant="success">{regionalState.success}</Alert>}

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="currencyCode">Currency</Label>
                <select
                  id="currencyCode"
                  name="currencyCode"
                  value={currencyCode}
                  onChange={(e) => {
                    setCurrencyCode(e.target.value);
                    const found = CURRENCY_OPTIONS.find((c) => c.code === e.target.value);
                    if (found) setCurrencySymbol(found.symbol);
                  }}
                  disabled={!canEdit || regionalPending}
                  className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {CURRENCY_OPTIONS.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="currencySymbol">Currency Symbol</Label>
                <Input
                  id="currencySymbol"
                  name="currencySymbol"
                  value={currencySymbol}
                  onChange={(e) => setCurrencySymbol(e.target.value)}
                  disabled={!canEdit || regionalPending}
                  maxLength={6}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="timezone">Timezone</Label>
                <select
                  id="timezone"
                  name="timezone"
                  defaultValue={settings?.timezone ?? 'Asia/Karachi'}
                  disabled={!canEdit || regionalPending}
                  className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {TIMEZONE_OPTIONS.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="countryCode">Country Code</Label>
                <Input
                  id="countryCode"
                  name="countryCode"
                  defaultValue={settings?.country_code ?? 'PK'}
                  maxLength={2}
                  disabled={!canEdit || regionalPending}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="languageCode">Language</Label>
                <select
                  id="languageCode"
                  name="languageCode"
                  defaultValue={settings?.language_code ?? 'en'}
                  disabled={!canEdit || regionalPending}
                  className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {LANGUAGE_VALUES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="dateFormat">Date Format</Label>
                <select
                  id="dateFormat"
                  name="dateFormat"
                  defaultValue={settings?.date_format ?? 'DD/MM/YYYY'}
                  disabled={!canEdit || regionalPending}
                  className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {DATE_FORMAT_VALUES.map((fmt) => (
                    <option key={fmt} value={fmt}>
                      {fmt}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {canEdit && (
              <Button type="submit" disabled={regionalPending}>
                {regionalPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Save Regional Settings
              </Button>
            )}
          </form>
        </CardContent>
      </Card>

      {/* Tax Configuration */}
      <Card>
        <CardHeader>
          <CardTitle>Tax Configuration</CardTitle>
          <CardDescription>
            Default tax policy for new menu items (stored with decimal-safe NUMERIC precision).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={taxAction} className="space-y-4">
            {taxState.error && <Alert variant="error">{taxState.error}</Alert>}
            {taxState.success && <Alert variant="success">{taxState.success}</Alert>}

            <label className="flex items-center gap-3 text-sm font-medium text-slate-800">
              <input
                type="checkbox"
                name="taxEnabled"
                defaultChecked={settings?.tax_enabled ?? true}
                disabled={!canEdit || taxPending}
                className="h-4 w-4 accent-orange-600"
              />
              Enable tax calculations
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="defaultTaxRate">Default Tax Rate (%)</Label>
                <Input
                  id="defaultTaxRate"
                  name="defaultTaxRate"
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  defaultValue={settings?.default_tax_rate ?? '0.00'}
                  disabled={!canEdit || taxPending}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="taxMode">Tax Mode</Label>
                <select
                  id="taxMode"
                  name="taxMode"
                  defaultValue={settings?.tax_inclusive ? 'inclusive' : 'exclusive'}
                  disabled={!canEdit || taxPending}
                  className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="exclusive">Exclusive (Added at checkout)</option>
                  <option value="inclusive">Inclusive (Included in item price)</option>
                </select>
              </div>
            </div>

            {canEdit && (
              <Button type="submit" disabled={taxPending}>
                {taxPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Save Tax Settings
              </Button>
            )}
          </form>
        </CardContent>
      </Card>

      {/* Receipt & Business Preferences */}
      <Card>
        <CardHeader>
          <CardTitle>Receipt & POS Order Preferences</CardTitle>
          <CardDescription>
            Order numbering, default order type, table management, and thermal receipt layout.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={receiptAction} className="space-y-4">
            {receiptState.error && <Alert variant="error">{receiptState.error}</Alert>}
            {receiptState.success && <Alert variant="success">{receiptState.success}</Alert>}

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="orderNumberPrefix">Order Prefix</Label>
                <Input
                  id="orderNumberPrefix"
                  name="orderNumberPrefix"
                  defaultValue={settings?.order_number_prefix ?? 'RX'}
                  maxLength={8}
                  disabled={!canEdit || receiptPending}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="orderNumberFormat">Order Number Format</Label>
                <Input
                  id="orderNumberFormat"
                  name="orderNumberFormat"
                  defaultValue={settings?.order_number_format ?? '{PREFIX}-{YYYY}-{SEQ}'}
                  disabled={!canEdit || receiptPending}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="defaultOrderType">Default Order Type</Label>
                <select
                  id="defaultOrderType"
                  name="defaultOrderType"
                  defaultValue={settings?.default_order_type ?? 'dine_in'}
                  disabled={!canEdit || receiptPending}
                  className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {ORDER_TYPE_VALUES.map((t) => (
                    <option key={t} value={t}>
                      {t.replace('_', ' ').replace(/\b\w/g, (l) => l.toUpperCase())}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="receiptPaperWidthMm">Thermal Receipt Width</Label>
                <select
                  id="receiptPaperWidthMm"
                  name="receiptPaperWidthMm"
                  defaultValue={settings?.receipt_paper_width_mm ?? 80}
                  disabled={!canEdit || receiptPending}
                  className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value={80}>80mm Standard</option>
                  <option value={58}>58mm Compact</option>
                </select>
              </div>

              <label className="flex items-center gap-3 pt-6 text-sm font-medium text-slate-800">
                <input
                  type="checkbox"
                  name="tableManagementEnabled"
                  defaultChecked={settings?.table_management_enabled ?? true}
                  disabled={!canEdit || receiptPending}
                  className="h-4 w-4 accent-orange-600"
                />
                Enable dining table management
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="receiptHeader">Receipt Header</Label>
                <Input
                  id="receiptHeader"
                  name="receiptHeader"
                  defaultValue={settings?.receipt_header ?? ''}
                  disabled={!canEdit || receiptPending}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="receiptFooter">Receipt Footer</Label>
                <Input
                  id="receiptFooter"
                  name="receiptFooter"
                  defaultValue={settings?.receipt_footer ?? ''}
                  disabled={!canEdit || receiptPending}
                />
              </div>
            </div>

            {canEdit && (
              <Button type="submit" disabled={receiptPending}>
                {receiptPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Save Receipt & Order Preferences
              </Button>
            )}
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
