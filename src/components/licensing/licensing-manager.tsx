'use client';

import { useState, useTransition } from 'react';
import { KeyRound, Laptop, ShieldCheck, ArrowRightLeft } from 'lucide-react';
import {
  registerLicenseDeviceAction,
  transferLicenseDeviceAction,
} from '@/app/(dashboard)/dashboard/licensing/actions';
import {
  LICENSE_PRODUCT_DEFINITIONS,
  type LicenseType,
} from '@/lib/licensing/crypto';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export interface LicenseRow {
  id: string;
  license_key: string;
  license_type: LicenseType;
  status: string;
  max_devices: number;
  max_branches: number;
  hosting_entitlement: string;
  cloud_allowance_months: number;
  updates_until: string | null;
  support_until: string | null;
  transfer_policy: string;
  signing_key_id: string;
  signatureValid: boolean;
}

export interface LicenseDeviceRow {
  id: string;
  license_id: string;
  device_fingerprint: string;
  device_name: string;
  is_active: boolean;
  last_verified_at: string | null;
}

export interface LicenseAuditRow {
  id: string;
  action: string;
  created_at: string;
  details: Record<string, unknown>;
}

interface LicensingManagerProps {
  licenses: LicenseRow[];
  devices: LicenseDeviceRow[];
  auditLogs: LicenseAuditRow[];
  canManage: boolean;
}

export function LicensingManager({
  licenses,
  devices,
  auditLogs,
  canManage,
}: LicensingManagerProps) {
  const [selectedLicenseId, setSelectedLicenseId] = useState(licenses[0]?.id ?? '');
  const [deviceFingerprint, setDeviceFingerprint] = useState('');
  const [deviceName, setDeviceName] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleRegisterDevice = () => {
    setFeedback(null);
    if (!selectedLicenseId) return;
    startTransition(async () => {
      const res = await registerLicenseDeviceAction({
        licenseId: selectedLicenseId,
        deviceFingerprint,
        deviceName,
      });
      if (res.ok) {
        setDeviceFingerprint('');
        setDeviceName('');
        setFeedback({ type: 'ok', text: res.message ?? 'Device registered.' });
      } else {
        setFeedback({ type: 'err', text: res.error ?? 'Failed to register device.' });
      }
    });
  };

  const handleTransfer = (oldDevice: LicenseDeviceRow) => {
    if (!deviceFingerprint.trim() || !deviceName.trim()) {
      setFeedback({
        type: 'err',
        text: 'Enter the new device fingerprint and name in the form first, then click Transfer.',
      });
      return;
    }
    setFeedback(null);
    startTransition(async () => {
      const res = await transferLicenseDeviceAction({
        licenseId: oldDevice.license_id,
        oldDeviceId: oldDevice.id,
        newDeviceFingerprint: deviceFingerprint,
        newDeviceName: deviceName,
      });
      if (res.ok) {
        setDeviceFingerprint('');
        setDeviceName('');
        setFeedback({ type: 'ok', text: res.message ?? 'Transferred.' });
      } else {
        setFeedback({ type: 'err', text: res.error ?? 'Transfer failed.' });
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

      {/* License Product Tiers Reference */}
      <div className="grid gap-4 md:grid-cols-3">
        {Object.values(LICENSE_PRODUCT_DEFINITIONS).map((def) => (
          <Card key={def.type}>
            <CardHeader>
              <CardTitle className="text-base">{def.label}</CardTitle>
              <CardDescription className="text-xs">{def.usageRights}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-1.5 text-xs text-slate-600">
              <p>
                <strong>Devices:</strong> up to {def.defaultMaxDevices} •{' '}
                <strong>Branches:</strong> up to {def.defaultMaxBranches}
              </p>
              <p>
                <strong>Hosting:</strong> {def.hostingEntitlement}
              </p>
              <p>
                <strong>Updates:</strong> {def.updateEntitlementMonths} mo •{' '}
                <strong>Support:</strong> {def.supportEntitlementMonths} mo
              </p>
              <p>
                <strong>Transfer:</strong> {def.transferPolicy}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Organization Licenses */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-orange-600" /> Assigned Lifetime Licenses ({licenses.length})
          </CardTitle>
          <CardDescription>
            Cryptographically signed with server-only Ed25519 keys. Offline signature verification uses
            the public key; online verification enforces revocation and device limits whenever connected.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {licenses.length === 0 ? (
            <p className="text-sm text-slate-500">
              No lifetime license is currently assigned to your organization. Platform administrators issue
              signed lifetime licenses from the Super Admin panel.
            </p>
          ) : (
            <div className="space-y-3">
              {licenses.map((lic) => (
                <div
                  key={lic.id}
                  className="rounded-lg border border-slate-200 p-4 flex flex-wrap items-start justify-between gap-4"
                >
                  <div className="space-y-1 text-xs">
                    <div className="flex items-center gap-2">
                      <code className="font-mono text-sm font-bold text-slate-900">
                        {lic.license_key}
                      </code>
                      <Badge variant={lic.status === 'active' ? 'success' : 'warning'}>
                        {lic.status}
                      </Badge>
                      <Badge variant={lic.signatureValid ? 'success' : 'warning'}>
                        <ShieldCheck className="h-3 w-3 mr-1" />
                        {lic.signatureValid ? 'Ed25519 Signature Valid' : 'Signature Mismatch'}
                      </Badge>
                    </div>
                    <p className="text-slate-600">
                      Type: <strong>{lic.license_type.replace('_', ' ')}</strong> • Max Devices:{' '}
                      <strong>{lic.max_devices}</strong> • Max Branches:{' '}
                      <strong>{lic.max_branches}</strong>
                    </p>
                    <p className="text-slate-500">
                      Updates until: {lic.updates_until ? lic.updates_until.slice(0, 10) : 'Perpetual'} •
                      Support until: {lic.support_until ? lic.support_until.slice(0, 10) : 'Standard'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Device Registration & Transfer */}
      {licenses.length > 0 && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Laptop className="h-4 w-4 text-orange-600" /> Registered POS Devices ({devices.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {canManage && (
                <div className="space-y-2 rounded-lg bg-slate-50 p-3 border border-slate-200">
                  <div>
                    <Label htmlFor="lic-select">License</Label>
                    <select
                      id="lic-select"
                      className="mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm"
                      value={selectedLicenseId}
                      onChange={(e) => setSelectedLicenseId(e.target.value)}
                    >
                      {licenses.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.license_key} ({l.license_type})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div>
                      <Label htmlFor="dev-fp">Device Fingerprint</Label>
                      <Input
                        id="dev-fp"
                        value={deviceFingerprint}
                        onChange={(e) => setDeviceFingerprint(e.target.value)}
                        placeholder="pos-main-counter-01"
                      />
                    </div>
                    <div>
                      <Label htmlFor="dev-name">Device Name</Label>
                      <Input
                        id="dev-name"
                        value={deviceName}
                        onChange={(e) => setDeviceName(e.target.value)}
                        placeholder="Front Desk POS PC"
                      />
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={isPending}
                    onClick={handleRegisterDevice}
                  >
                    Register Device
                  </Button>
                </div>
              )}

              {devices.length === 0 ? (
                <p className="text-xs text-slate-500">No devices registered yet.</p>
              ) : (
                <div className="space-y-2">
                  {devices.map((d) => (
                    <div
                      key={d.id}
                      className="flex items-center justify-between gap-2 rounded-md border border-slate-200 p-2.5 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-slate-900">{d.device_name}</p>
                        <p className="font-mono text-slate-500">{d.device_fingerprint}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={d.is_active ? 'success' : 'secondary'}>
                          {d.is_active ? 'Active' : 'Deactivated'}
                        </Badge>
                        {canManage && d.is_active && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isPending}
                            onClick={() => handleTransfer(d)}
                          >
                            <ArrowRightLeft className="h-3.5 w-3.5" /> Transfer
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">License Audit Trail</CardTitle>
              <CardDescription>Immutable log of activations, verifications, and transfers.</CardDescription>
            </CardHeader>
            <CardContent>
              {auditLogs.length === 0 ? (
                <p className="text-xs text-slate-500">No audit entries recorded yet.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {auditLogs.map((log) => (
                    <li
                      key={log.id}
                      className="flex items-center justify-between border-b border-slate-100 pb-1.5"
                    >
                      <span className="font-medium capitalize">{log.action.replace('_', ' ')}</span>
                      <span className="text-slate-500">
                        {new Date(log.created_at).toLocaleString()}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
