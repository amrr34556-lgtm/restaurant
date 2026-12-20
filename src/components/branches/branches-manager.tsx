'use client';

import { useActionState, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Building2, Clock, Loader2, Plus, Save } from 'lucide-react';
import {
  createBranchAction,
  updateBranchAction,
  type BranchActionState,
} from '@/app/(dashboard)/dashboard/branches/actions';
import type { BranchRecord } from '@/lib/auth/types';
import { TIMEZONE_OPTIONS } from '@/lib/auth/permissions';
import {
  DAYS_OF_WEEK,
  parseOperatingHours,
  type OperatingHours,
} from '@/lib/validation/settings';
import { normalizeBranchCode } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';

const initialState: BranchActionState = {};

function BranchEditor({
  branch,
  canEdit,
}: {
  branch: BranchRecord;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [status, setStatus] = useState<BranchActionState>({});
  const [name, setName] = useState(branch.name);
  const [code, setCode] = useState(branch.code);
  const [city, setCity] = useState(branch.city ?? '');
  const [address, setAddress] = useState(branch.address ?? '');
  const [phone, setPhone] = useState(branch.phone ?? '');
  const [email, setEmail] = useState(branch.email ?? '');
  const [countryCode, setCountryCode] = useState(branch.country_code);
  const [timezone, setTimezone] = useState(branch.timezone);
  const [isActive, setIsActive] = useState(branch.is_active);
  const [operatingHours, setOperatingHours] = useState<OperatingHours>(
    parseOperatingHours(branch.operating_hours),
  );

  function updateDay(
    day: (typeof DAYS_OF_WEEK)[number],
    patch: Partial<OperatingHours['monday']>,
  ) {
    setOperatingHours((prev) => ({
      ...prev,
      [day]: { ...prev[day], ...patch },
    }));
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setStatus({});
    startTransition(async () => {
      const res = await updateBranchAction({
        branchId: branch.id,
        name,
        code,
        address,
        city,
        countryCode,
        phone,
        email,
        timezone,
        isActive,
        operatingHours,
      });
      setStatus(res);
      if (res.success) router.refresh();
    });
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-orange-600" />
            {branch.name}
          </CardTitle>
          <CardDescription>
            Code: <span className="font-mono">{branch.code}</span> · {branch.timezone}
          </CardDescription>
        </div>
        <div className="flex items-center gap-2">
          {branch.is_primary && <Badge>Primary</Badge>}
          <Badge variant={branch.is_active ? 'success' : 'secondary'}>
            {branch.is_active ? 'Active' : 'Inactive'}
          </Badge>
        </div>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSave} className="space-y-5">
          {status.error && <Alert variant="error">{status.error}</Alert>}
          {status.success && <Alert variant="success">{status.success}</Alert>}

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Branch Name</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={!canEdit || isPending}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Branch Code</Label>
              <Input
                value={code}
                onChange={(e) => setCode(normalizeBranchCode(e.target.value))}
                disabled={!canEdit || isPending}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>City</Label>
              <Input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                disabled={!canEdit || isPending}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Phone</Label>
              <Input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                disabled={!canEdit || isPending}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Email</Label>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={!canEdit || isPending}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Timezone</Label>
              <select
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                disabled={!canEdit || isPending}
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
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Street Address</Label>
              <Input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                disabled={!canEdit || isPending}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Country Code</Label>
              <Input
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value.toUpperCase())}
                maxLength={2}
                disabled={!canEdit || isPending}
              />
            </div>
          </div>

          {!branch.is_primary && (
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                disabled={!canEdit || isPending}
                className="h-4 w-4 accent-orange-600"
              />
              Branch is active
            </label>
          )}

          <div className="space-y-2 border-t border-slate-200 pt-4">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
              <Clock className="h-4 w-4 text-orange-600" />
              Operating Hours
            </p>
            <div className="divide-y divide-slate-200 rounded-lg border border-slate-200">
              {DAYS_OF_WEEK.map((day) => {
                const sched = operatingHours[day];
                return (
                  <div
                    key={day}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs sm:text-sm"
                  >
                    <span className="w-24 font-medium capitalize text-slate-800">{day}</span>
                    <label className="flex items-center gap-1.5 text-xs text-slate-600">
                      <input
                        type="checkbox"
                        checked={sched.closed}
                        disabled={!canEdit || isPending}
                        onChange={(e) => updateDay(day, { closed: e.target.checked })}
                        className="h-3.5 w-3.5 accent-orange-600"
                      />
                      Closed
                    </label>
                    {!sched.closed && (
                      <div className="flex items-center gap-1.5">
                        <Input
                          type="time"
                          value={sched.open}
                          disabled={!canEdit || isPending}
                          onChange={(e) => updateDay(day, { open: e.target.value })}
                          className="h-8 w-28"
                        />
                        <span className="text-slate-400">–</span>
                        <Input
                          type="time"
                          value={sched.close}
                          disabled={!canEdit || isPending}
                          onChange={(e) => updateDay(day, { close: e.target.value })}
                          className="h-8 w-28"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {canEdit && (
            <Button type="submit" disabled={isPending}>
              {isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              Save Branch & Hours
            </Button>
          )}
        </form>
      </CardContent>
    </Card>
  );
}

export function BranchesManager({
  branches,
  canCreate,
  canUpdate,
  defaultCountryCode,
  defaultTimezone,
}: {
  branches: BranchRecord[];
  canCreate: boolean;
  canUpdate: boolean;
  defaultCountryCode: string;
  defaultTimezone: string;
}) {
  const [createState, createAction, createPending] = useActionState(
    createBranchAction,
    initialState,
  );
  const [newCode, setNewCode] = useState('');

  return (
    <div className="space-y-6">
      {canCreate && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Plus className="h-4 w-4 text-orange-600" />
              Add New Branch
            </CardTitle>
            <CardDescription>
              RestoraX supports multi-branch chains while allowing single-computer POS operation per
              branch.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={createAction} className="space-y-4">
              {createState.error && <Alert variant="error">{createState.error}</Alert>}
              {createState.success && <Alert variant="success">{createState.success}</Alert>}

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="newBranchName">Branch Name *</Label>
                  <Input
                    id="newBranchName"
                    name="name"
                    placeholder="DHA Phase 6"
                    required
                    disabled={createPending}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="newBranchCode">Branch Code *</Label>
                  <Input
                    id="newBranchCode"
                    name="code"
                    value={newCode}
                    onChange={(e) => setNewCode(normalizeBranchCode(e.target.value))}
                    placeholder="DHA-06"
                    required
                    disabled={createPending}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="newBranchCity">City</Label>
                  <Input
                    id="newBranchCity"
                    name="city"
                    placeholder="Karachi"
                    disabled={createPending}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="newBranchPhone">Phone</Label>
                  <Input
                    id="newBranchPhone"
                    name="phone"
                    placeholder="+92 21 35240000"
                    disabled={createPending}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="newBranchTimezone">Timezone</Label>
                  <select
                    id="newBranchTimezone"
                    name="timezone"
                    defaultValue={defaultTimezone}
                    disabled={createPending}
                    className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {TIMEZONE_OPTIONS.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="newBranchCountry">Country Code</Label>
                  <Input
                    id="newBranchCountry"
                    name="countryCode"
                    defaultValue={defaultCountryCode}
                    maxLength={2}
                    disabled={createPending}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="newBranchAddress">Address</Label>
                <Input
                  id="newBranchAddress"
                  name="address"
                  placeholder="Plot 44, Bukhari Commercial"
                  disabled={createPending}
                />
              </div>

              <Button type="submit" disabled={createPending}>
                {createPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                Create Branch
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      <div className="space-y-4">
        {branches.map((branch) => (
          <BranchEditor key={branch.id} branch={branch} canEdit={canUpdate} />
        ))}
      </div>
    </div>
  );
}
