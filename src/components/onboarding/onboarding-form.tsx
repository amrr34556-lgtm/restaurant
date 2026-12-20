'use client';

import { useActionState, useState } from 'react';
import { Building2, Loader2 } from 'lucide-react';
import { completeOnboardingAction, type ActionState } from '@/app/auth/actions';
import {
  BUSINESS_TYPE_OPTIONS,
  CURRENCY_OPTIONS,
  TIMEZONE_OPTIONS,
} from '@/lib/auth/permissions';
import { normalizeBranchCode, slugify } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert } from '@/components/ui/alert';

const initialState: ActionState = {};

export function OnboardingForm() {
  const [state, formAction, isPending] = useActionState(
    completeOnboardingAction,
    initialState,
  );
  const [orgName, setOrgName] = useState('');
  const [orgSlug, setOrgSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [branchName, setBranchName] = useState('Main Branch');
  const [branchCode, setBranchCode] = useState('MAIN');
  const [currencyCode, setCurrencyCode] = useState<string>('PKR');

  const selectedCurrency =
    CURRENCY_OPTIONS.find((c) => c.code === currencyCode) ?? CURRENCY_OPTIONS[0];

  function handleOrgNameChange(value: string) {
    setOrgName(value);
    if (!slugEdited) {
      setOrgSlug(slugify(value));
    }
  }

  return (
    <form action={formAction} className="space-y-6">
      {state.error && <Alert variant="error">{state.error}</Alert>}

      <div className="space-y-4">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
          1. Organization Details
        </h3>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="organizationName">Restaurant / Business Name</Label>
            <Input
              id="organizationName"
              name="organizationName"
              value={orgName}
              onChange={(e) => handleOrgNameChange(e.target.value)}
              placeholder="Karachi Spice House"
              required
              disabled={isPending}
            />
            {state.fieldErrors?.organizationName && (
              <p className="text-xs text-red-600">
                {state.fieldErrors.organizationName[0]}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="organizationSlug">Unique Workspace Slug</Label>
            <Input
              id="organizationSlug"
              name="organizationSlug"
              value={orgSlug}
              onChange={(e) => {
                setSlugEdited(true);
                setOrgSlug(e.target.value.toLowerCase());
              }}
              placeholder="karachi-spice-house"
              required
              disabled={isPending}
            />
            {state.fieldErrors?.organizationSlug && (
              <p className="text-xs text-red-600">
                {state.fieldErrors.organizationSlug[0]}
              </p>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="businessType">Business Type</Label>
          <select
            id="businessType"
            name="businessType"
            defaultValue="restaurant"
            disabled={isPending}
            className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
          >
            {BUSINESS_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="space-y-4 border-t border-slate-200 pt-6">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
          2. Primary Branch & Regional Defaults
        </h3>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="branchName">Primary Branch Name</Label>
            <Input
              id="branchName"
              name="branchName"
              value={branchName}
              onChange={(e) => setBranchName(e.target.value)}
              placeholder="Main Branch"
              required
              disabled={isPending}
            />
            {state.fieldErrors?.branchName && (
              <p className="text-xs text-red-600">{state.fieldErrors.branchName[0]}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="branchCode">Branch Code</Label>
            <Input
              id="branchCode"
              name="branchCode"
              value={branchCode}
              onChange={(e) => setBranchCode(normalizeBranchCode(e.target.value))}
              placeholder="MAIN"
              required
              disabled={isPending}
            />
            {state.fieldErrors?.branchCode && (
              <p className="text-xs text-red-600">{state.fieldErrors.branchCode[0]}</p>
            )}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="currencyCode">Currency</Label>
            <select
              id="currencyCode"
              name="currencyCode"
              value={currencyCode}
              onChange={(e) => setCurrencyCode(e.target.value)}
              disabled={isPending}
              className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
            >
              {CURRENCY_OPTIONS.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
            <input type="hidden" name="currencySymbol" value={selectedCurrency.symbol} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="timezone">Timezone</Label>
            <select
              id="timezone"
              name="timezone"
              defaultValue="Asia/Karachi"
              disabled={isPending}
              className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
            >
              {TIMEZONE_OPTIONS.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="countryCode">Country Code</Label>
            <Input
              id="countryCode"
              name="countryCode"
              defaultValue="PK"
              maxLength={2}
              placeholder="PK"
              required
              disabled={isPending}
            />
            {state.fieldErrors?.countryCode && (
              <p className="text-xs text-red-600">{state.fieldErrors.countryCode[0]}</p>
            )}
          </div>
        </div>
      </div>

      <Button type="submit" size="lg" className="w-full" disabled={isPending}>
        {isPending ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Creating workspace & primary branch…
          </>
        ) : (
          <>
            <Building2 className="h-4 w-4" />
            Create Restaurant Workspace
          </>
        )}
      </Button>
    </form>
  );
}
