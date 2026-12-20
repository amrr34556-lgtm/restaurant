'use client';

import { useState, useTransition } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import {
  finishOnboardingAction,
  provisionOrganizationStepAction,
  saveWizardStepAction,
} from '@/app/onboarding/actions';
import {
  BUSINESS_TYPE_OPTIONS,
  CURRENCY_OPTIONS,
  TIMEZONE_OPTIONS,
} from '@/lib/auth/permissions';
import {
  DATE_FORMAT_VALUES,
  DAYS_OF_WEEK,
  DEFAULT_OPERATING_HOURS,
  LANGUAGE_VALUES,
  ORDER_TYPE_VALUES,
  type OperatingHours,
} from '@/lib/validation/settings';
import { normalizeBranchCode, slugify } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';

const STEP_LABELS = [
  'Restaurant Info',
  'Restaurant Type',
  'Primary Branch',
  'Currency',
  'Timezone',
  'Country',
  'Language',
  'Tax Settings',
  'Receipt Settings',
  'Operating Hours',
  'Table Management',
  'Complete Setup',
] as const;

export interface OnboardingInitialData {
  hasOrganization: boolean;
  initialStep: number;
  organizationName: string;
  organizationSlug: string;
  legalName: string;
  contactEmail: string;
  contactPhone: string;
  address: string;
  businessType: string;
  branchName: string;
  branchCode: string;
  branchCity: string;
  branchAddress: string;
  branchPhone: string;
  branchEmail: string;
  currencyCode: string;
  currencySymbol: string;
  timezone: string;
  countryCode: string;
  languageCode: string;
  dateFormat: string;
  taxEnabled: boolean;
  defaultTaxRate: string;
  taxInclusive: boolean;
  orderNumberPrefix: string;
  receiptPaperWidthMm: number;
  receiptHeader: string;
  receiptFooter: string;
  operatingHours: OperatingHours;
  tableManagementEnabled: boolean;
  defaultOrderType: string;
}

export function OnboardingWizard({ initial }: { initial: OnboardingInitialData }) {
  const [step, setStep] = useState<number>(
    Math.min(12, Math.max(1, initial.initialStep)),
  );
  const [hasOrg, setHasOrg] = useState<boolean>(initial.hasOrganization);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Step 1-3 fields
  const [organizationName, setOrganizationName] = useState(initial.organizationName);
  const [organizationSlug, setOrganizationSlug] = useState(initial.organizationSlug);
  const [slugTouched, setSlugTouched] = useState(Boolean(initial.organizationSlug));
  const [legalName, setLegalName] = useState(initial.legalName);
  const [contactEmail, setContactEmail] = useState(initial.contactEmail);
  const [contactPhone, setContactPhone] = useState(initial.contactPhone);
  const [address, setAddress] = useState(initial.address);
  const [businessType, setBusinessType] = useState(initial.businessType);

  const [branchName, setBranchName] = useState(initial.branchName);
  const [branchCode, setBranchCode] = useState(initial.branchCode);
  const [branchCity, setBranchCity] = useState(initial.branchCity);
  const [branchAddress, setBranchAddress] = useState(initial.branchAddress);
  const [branchPhone, setBranchPhone] = useState(initial.branchPhone);
  const [branchEmail, setBranchEmail] = useState(initial.branchEmail);

  // Step 4-7 fields
  const [currencyCode, setCurrencyCode] = useState(initial.currencyCode);
  const [currencySymbol, setCurrencySymbol] = useState(initial.currencySymbol);
  const [timezone, setTimezone] = useState(initial.timezone);
  const [countryCode, setCountryCode] = useState(initial.countryCode);
  const [languageCode, setLanguageCode] = useState(initial.languageCode);
  const [dateFormat, setDateFormat] = useState(initial.dateFormat);

  // Step 8-11 fields
  const [taxEnabled, setTaxEnabled] = useState(initial.taxEnabled);
  const [defaultTaxRate, setDefaultTaxRate] = useState(initial.defaultTaxRate);
  const [taxInclusive, setTaxInclusive] = useState(initial.taxInclusive);

  const [orderNumberPrefix, setOrderNumberPrefix] = useState(initial.orderNumberPrefix);
  const [receiptPaperWidthMm, setReceiptPaperWidthMm] = useState(
    initial.receiptPaperWidthMm,
  );
  const [receiptHeader, setReceiptHeader] = useState(initial.receiptHeader);
  const [receiptFooter, setReceiptFooter] = useState(initial.receiptFooter);

  const [operatingHours, setOperatingHours] = useState<OperatingHours>(
    initial.operatingHours ?? DEFAULT_OPERATING_HOURS,
  );
  const [tableManagementEnabled, setTableManagementEnabled] = useState(
    initial.tableManagementEnabled,
  );
  const [defaultOrderType, setDefaultOrderType] = useState(initial.defaultOrderType);

  function handleNext() {
    setError(null);

    if (step === 1) {
      if (organizationName.trim().length < 2) {
        setError('Please enter a restaurant name (at least 2 characters).');
        return;
      }
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(organizationSlug.trim())) {
        setError('Workspace slug must use lowercase letters, numbers, and hyphens.');
        return;
      }
      setStep(2);
      return;
    }

    if (step === 2) {
      setStep(3);
      return;
    }

    if (step === 3) {
      startTransition(async () => {
        const res = await provisionOrganizationStepAction({
          organizationName,
          organizationSlug,
          legalName,
          contactEmail,
          contactPhone,
          address,
          businessType,
          branchName,
          branchCode,
          branchCity,
          branchAddress,
          branchPhone,
          branchEmail,
        });
        if (!res.ok) {
          setError(res.error ?? 'Failed to save organization and branch.');
          return;
        }
        setHasOrg(true);
        setStep(res.nextStep ?? 4);
      });
      return;
    }

    if (step >= 4 && step <= 11) {
      startTransition(async () => {
        const res = await saveWizardStepAction(step, {
          currencyCode,
          currencySymbol,
          timezone,
          countryCode,
          languageCode,
          dateFormat,
          taxEnabled,
          defaultTaxRate: Number(defaultTaxRate),
          taxInclusive,
          orderNumberPrefix,
          receiptPaperWidthMm,
          receiptHeader,
          receiptFooter,
          operatingHours,
          tableManagementEnabled,
          defaultOrderType,
        });
        if (!res.ok) {
          setError(res.error ?? 'Failed to save step.');
          return;
        }
        setStep(res.nextStep ?? step + 1);
      });
      return;
    }

    if (step === 12) {
      startTransition(async () => {
        const res = await finishOnboardingAction();
        if (res && !res.ok) {
          setError(res.error ?? 'Could not complete onboarding.');
        }
      });
    }
  }

  function updateDaySchedule(
    day: (typeof DAYS_OF_WEEK)[number],
    patch: Partial<OperatingHours['monday']>,
  ) {
    setOperatingHours((prev) => ({
      ...prev,
      [day]: { ...prev[day], ...patch },
    }));
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs font-medium text-slate-600">
          <span>
            Step {step} of 12 — <strong className="text-slate-900">{STEP_LABELS[step - 1]}</strong>
          </span>
          <span>{Math.round((step / 12) * 100)}%</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
          <div
            className="h-full rounded-full bg-orange-600 transition-all duration-300"
            style={{ width: `${(step / 12) * 100}%` }}
          />
        </div>
      </div>

      {error && <Alert variant="error">{error}</Alert>}

      {step === 1 && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="organizationName">Restaurant Name *</Label>
              <Input
                id="organizationName"
                value={organizationName}
                onChange={(e) => {
                  setOrganizationName(e.target.value);
                  if (!slugTouched) setOrganizationSlug(slugify(e.target.value));
                }}
                placeholder="Karachi Spice House"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="organizationSlug">Workspace Slug *</Label>
              <Input
                id="organizationSlug"
                value={organizationSlug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setOrganizationSlug(e.target.value.toLowerCase());
                }}
                placeholder="karachi-spice-house"
                disabled={hasOrg}
                required
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="legalName">Legal Entity Name (Optional)</Label>
              <Input
                id="legalName"
                value={legalName}
                onChange={(e) => setLegalName(e.target.value)}
                placeholder="Karachi Spice Hospitality Pvt Ltd"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="contactEmail">Business Contact Email</Label>
              <Input
                id="contactEmail"
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="hello@karachispice.pk"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="contactPhone">Contact Phone</Label>
              <Input
                id="contactPhone"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="+92 300 1234567"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="address">Head Office / Main Address</Label>
              <Input
                id="address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Block 5, Clifton, Karachi"
              />
            </div>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-3">
          <p className="text-sm text-slate-600">
            Select the primary business model for your restaurant. This configures sensible defaults.
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            {BUSINESS_TYPE_OPTIONS.map((opt) => {
              const selected = businessType === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setBusinessType(opt.value)}
                  className={`flex items-center justify-between rounded-lg border p-3.5 text-left text-sm font-medium transition-colors cursor-pointer ${
                    selected
                      ? 'border-orange-600 bg-orange-50 text-orange-800'
                      : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <span>{opt.label}</span>
                  {selected && <Check className="h-4 w-4 text-orange-600" />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="branchName">Primary Branch Name *</Label>
              <Input
                id="branchName"
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
                placeholder="Main Branch"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="branchCode">Branch Code *</Label>
              <Input
                id="branchCode"
                value={branchCode}
                onChange={(e) => setBranchCode(normalizeBranchCode(e.target.value))}
                placeholder="MAIN"
                required
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="branchCity">City</Label>
              <Input
                id="branchCity"
                value={branchCity}
                onChange={(e) => setBranchCity(e.target.value)}
                placeholder="Karachi"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="branchPhone">Branch Phone</Label>
              <Input
                id="branchPhone"
                value={branchPhone}
                onChange={(e) => setBranchPhone(e.target.value)}
                placeholder="+92 21 35123456"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="branchAddress">Branch Address</Label>
              <Input
                id="branchAddress"
                value={branchAddress}
                onChange={(e) => setBranchAddress(e.target.value)}
                placeholder="Plot 12-C, Shahbaz Commercial"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="branchEmail">Branch Email</Label>
              <Input
                id="branchEmail"
                type="email"
                value={branchEmail}
                onChange={(e) => setBranchEmail(e.target.value)}
                placeholder="clifton@karachispice.pk"
              />
            </div>
          </div>
        </div>
      )}

      {step === 4 && (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="currencyCode">Primary Currency</Label>
            <select
              id="currencyCode"
              value={currencyCode}
              onChange={(e) => {
                const code = e.target.value;
                setCurrencyCode(code);
                const found = CURRENCY_OPTIONS.find((c) => c.code === code);
                if (found) setCurrencySymbol(found.symbol);
              }}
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
              value={currencySymbol}
              onChange={(e) => setCurrencySymbol(e.target.value)}
              maxLength={6}
            />
          </div>
        </div>
      )}

      {step === 5 && (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="timezone">Operating Timezone</Label>
            <select
              id="timezone"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {TIMEZONE_OPTIONS.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
            <p className="text-xs text-slate-500">
              All database timestamps are stored in UTC and displayed in this timezone.
            </p>
          </div>
        </div>
      )}

      {step === 6 && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="countryCode">Country Code (ISO 2-Letter)</Label>
              <Input
                id="countryCode"
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value.toUpperCase())}
                maxLength={2}
                placeholder="PK"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dateFormat">Date Display Format</Label>
              <select
                id="dateFormat"
                value={dateFormat}
                onChange={(e) => setDateFormat(e.target.value)}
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
        </div>
      )}

      {step === 7 && (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="languageCode">Primary Interface Language</Label>
            <select
              id="languageCode"
              value={languageCode}
              onChange={(e) => setLanguageCode(e.target.value)}
              className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {LANGUAGE_VALUES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {step === 8 && (
        <div className="space-y-4">
          <label className="flex items-center gap-3 rounded-lg border border-slate-200 p-3.5 cursor-pointer">
            <input
              type="checkbox"
              checked={taxEnabled}
              onChange={(e) => setTaxEnabled(e.target.checked)}
              className="h-4 w-4 accent-orange-600"
            />
            <div>
              <p className="text-sm font-medium text-slate-900">Enable Tax Calculation</p>
              <p className="text-xs text-slate-500">
                Apply default GST/VAT rate to taxable menu items.
              </p>
            </div>
          </label>

          {taxEnabled && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="defaultTaxRate">Default Tax Rate (%)</Label>
                <Input
                  id="defaultTaxRate"
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  value={defaultTaxRate}
                  onChange={(e) => setDefaultTaxRate(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="taxMode">Tax Mode</Label>
                <select
                  id="taxMode"
                  value={taxInclusive ? 'inclusive' : 'exclusive'}
                  onChange={(e) => setTaxInclusive(e.target.value === 'inclusive')}
                  className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="exclusive">Exclusive (Added on top of menu price)</option>
                  <option value="inclusive">Inclusive (Included in menu price)</option>
                </select>
              </div>
            </div>
          )}
        </div>
      )}

      {step === 9 && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="orderNumberPrefix">Order Number Prefix</Label>
              <Input
                id="orderNumberPrefix"
                value={orderNumberPrefix}
                onChange={(e) => setOrderNumberPrefix(e.target.value.toUpperCase())}
                maxLength={8}
                placeholder="RX"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="receiptPaperWidthMm">Thermal Receipt Width</Label>
              <select
                id="receiptPaperWidthMm"
                value={receiptPaperWidthMm}
                onChange={(e) => setReceiptPaperWidthMm(Number(e.target.value))}
                className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value={80}>80mm Standard Thermal</option>
                <option value={58}>58mm Compact Thermal</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="receiptHeader">Receipt Header Message</Label>
            <Input
              id="receiptHeader"
              value={receiptHeader}
              onChange={(e) => setReceiptHeader(e.target.value)}
              placeholder="Welcome to Karachi Spice House"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="receiptFooter">Receipt Footer Message</Label>
            <Input
              id="receiptFooter"
              value={receiptFooter}
              onChange={(e) => setReceiptFooter(e.target.value)}
              placeholder="Thank you for dining with us!"
            />
          </div>
        </div>
      )}

      {step === 10 && (
        <div className="space-y-3">
          <p className="text-sm text-slate-600">
            Configure weekly operating hours for your primary branch.
          </p>
          <div className="divide-y divide-slate-200 rounded-lg border border-slate-200">
            {DAYS_OF_WEEK.map((day) => {
              const sched = operatingHours[day];
              return (
                <div
                  key={day}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-sm"
                >
                  <span className="w-28 font-medium capitalize text-slate-800">{day}</span>
                  <label className="flex items-center gap-2 text-xs text-slate-600">
                    <input
                      type="checkbox"
                      checked={sched.closed}
                      onChange={(e) => updateDaySchedule(day, { closed: e.target.checked })}
                      className="h-4 w-4 accent-orange-600"
                    />
                    Closed
                  </label>
                  {!sched.closed && (
                    <div className="flex items-center gap-2">
                      <Input
                        type="time"
                        value={sched.open}
                        onChange={(e) => updateDaySchedule(day, { open: e.target.value })}
                        className="h-8 w-32"
                      />
                      <span className="text-slate-400">to</span>
                      <Input
                        type="time"
                        value={sched.close}
                        onChange={(e) => updateDaySchedule(day, { close: e.target.value })}
                        className="h-8 w-32"
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {step === 11 && (
        <div className="space-y-4">
          <label className="flex items-center gap-3 rounded-lg border border-slate-200 p-3.5 cursor-pointer">
            <input
              type="checkbox"
              checked={tableManagementEnabled}
              onChange={(e) => setTableManagementEnabled(e.target.checked)}
              className="h-4 w-4 accent-orange-600"
            />
            <div>
              <p className="text-sm font-medium text-slate-900">Enable Table Management</p>
              <p className="text-xs text-slate-500">
                Turn off for takeaway-only or cloud kitchen operations.
              </p>
            </div>
          </label>

          <div className="space-y-1.5">
            <Label htmlFor="defaultOrderType">Default POS Order Type</Label>
            <select
              id="defaultOrderType"
              value={defaultOrderType}
              onChange={(e) => setDefaultOrderType(e.target.value)}
              className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {ORDER_TYPE_VALUES.map((type) => (
                <option key={type} value={type}>
                  {type.replace('_', ' ').replace(/\b\w/g, (l) => l.toUpperCase())}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {step === 12 && (
        <div className="space-y-4">
          <Alert variant="success" title="Ready to launch your restaurant workspace">
            Review your configuration below. You can update any setting later from Restaurant
            Settings or Branches.
          </Alert>
          <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm sm:grid-cols-2">
            <div>
              <p className="text-xs text-slate-500">Restaurant</p>
              <p className="font-semibold text-slate-900">{organizationName}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Business Type</p>
              <p className="font-semibold capitalize text-slate-900">
                {businessType.replace('_', ' ')}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Primary Branch</p>
              <p className="font-semibold text-slate-900">
                {branchName} ({branchCode})
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Regional</p>
              <p className="font-semibold text-slate-900">
                {currencyCode} ({currencySymbol}) · {timezone} · {countryCode}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Tax</p>
              <p className="font-semibold text-slate-900">
                {taxEnabled
                  ? `${defaultTaxRate}% (${taxInclusive ? 'Inclusive' : 'Exclusive'})`
                  : 'Disabled'}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">POS & Receipts</p>
              <p className="font-semibold text-slate-900">
                {receiptPaperWidthMm}mm · Prefix {orderNumberPrefix} ·{' '}
                <Badge variant="secondary">
                  {tableManagementEnabled ? 'Tables On' : 'Tables Off'}
                </Badge>
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between border-t border-slate-200 pt-4">
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setError(null);
            setStep((s) => Math.max(1, s - 1));
          }}
          disabled={step === 1 || isPending}
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </Button>

        <Button type="button" onClick={handleNext} disabled={isPending}>
          {isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Saving…
            </>
          ) : step === 12 ? (
            <>
              <CheckCircle2 className="h-4 w-4" />
              Complete Setup
            </>
          ) : (
            <>
              Save & Continue
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
