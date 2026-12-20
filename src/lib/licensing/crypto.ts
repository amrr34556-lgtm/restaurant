import crypto from 'node:crypto';
import { z } from 'zod';

export type LicenseType = 'lifetime_local' | 'lifetime_hybrid' | 'lifetime_cloud';

export interface LicenseProductDefinition {
  type: LicenseType;
  label: string;
  usageRights: string;
  defaultMaxDevices: number;
  defaultMaxBranches: number;
  hostingEntitlement: string;
  cloudAllowanceMonths: number;
  updateEntitlementMonths: number;
  supportEntitlementMonths: number;
  transferPolicy: string;
}

export const LICENSE_PRODUCT_DEFINITIONS: Record<LicenseType, LicenseProductDefinition> = {
  lifetime_local: {
    type: 'lifetime_local',
    label: 'Lifetime Local',
    usageRights: 'Perpetual single-computer offline POS usage for one restaurant branch.',
    defaultMaxDevices: 1,
    defaultMaxBranches: 1,
    hostingEntitlement: 'Local browser/PWA POS on customer hardware (no managed cloud hosting).',
    cloudAllowanceMonths: 0,
    updateEntitlementMonths: 12,
    supportEntitlementMonths: 6,
    transferPolicy: '1 device transfer per 90 days upon deactivation of the previous machine.',
  },
  lifetime_hybrid: {
    type: 'lifetime_hybrid',
    label: 'Lifetime Hybrid',
    usageRights:
      'Perpetual offline POS plus cloud backup, multi-branch reporting, and KDS sync during cloud allowance.',
    defaultMaxDevices: 3,
    defaultMaxBranches: 3,
    hostingEntitlement: 'Local POS + 12 months managed cloud sync included (renewable cloud add-on).',
    cloudAllowanceMonths: 12,
    updateEntitlementMonths: 24,
    supportEntitlementMonths: 12,
    transferPolicy: 'Up to 2 device transfers per 90 days with administrator audit log.',
  },
  lifetime_cloud: {
    type: 'lifetime_cloud',
    label: 'Lifetime Cloud',
    usageRights:
      'Full cloud + offline POS, KDS, Inventory, QR Ordering, and priority support for multi-branch chains.',
    defaultMaxDevices: 10,
    defaultMaxBranches: 10,
    hostingEntitlement: 'Managed RestoraX cloud hosting subject to fair-use storage quotas.',
    cloudAllowanceMonths: 60,
    updateEntitlementMonths: 60,
    supportEntitlementMonths: 24,
    transferPolicy: 'Self-service device deactivation & transfer with full audit logging.',
  },
};

export interface SignedLicensePayload {
  licenseKey: string;
  licenseType: LicenseType;
  organizationId: string | null;
  maxDevices: number;
  maxBranches: number;
  hostingEntitlement: string;
  cloudAllowanceMonths: number;
  updatesUntil: string | null;
  supportUntil: string | null;
  issuedAt: string;
}

export function generateLicenseKey(type: LicenseType): string {
  const prefix =
    type === 'lifetime_local' ? 'RXLOC' : type === 'lifetime_hybrid' ? 'RXHYB' : 'RXCLD';
  const rand = crypto.randomBytes(8).toString('hex').toUpperCase();
  return `${prefix}-${rand.slice(0, 4)}-${rand.slice(4, 8)}-${rand.slice(8, 12)}-${rand.slice(12, 16)}`;
}

export function canonicalizeLicensePayload(payload: SignedLicensePayload): string {
  const ordered: SignedLicensePayload = {
    licenseKey: payload.licenseKey,
    licenseType: payload.licenseType,
    organizationId: payload.organizationId,
    maxDevices: payload.maxDevices,
    maxBranches: payload.maxBranches,
    hostingEntitlement: payload.hostingEntitlement,
    cloudAllowanceMonths: payload.cloudAllowanceMonths,
    updatesUntil: payload.updatesUntil,
    supportUntil: payload.supportUntil,
    issuedAt: payload.issuedAt,
  };
  return JSON.stringify(ordered);
}

/**
 * Generates an Ed25519 keypair for server-side license signing and public-key offline verification.
 * Private keys MUST remain on the trusted server only (never exposed to browser code).
 */
export function generateEd25519KeyPair(): { publicKeyPem: string; privateKeyPem: string } {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  return {
    publicKeyPem: publicKey.export({ type: 'spki', format: 'pem' }).toString(),
    privateKeyPem: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
  };
}

let cachedDevKeyPair: { publicKeyPem: string; privateKeyPem: string } | null = null;

export function getServerSigningKeys(): {
  publicKeyPem: string;
  privateKeyPem: string;
  keyId: string;
  isEphemeralDevKey: boolean;
} {
  const envPriv = process.env.LICENSE_SIGNING_PRIVATE_KEY?.replace(/\\n/g, '\n');
  const envPub = process.env.LICENSE_SIGNING_PUBLIC_KEY?.replace(/\\n/g, '\n');
  if (envPriv && envPub) {
    return {
      publicKeyPem: envPub,
      privateKeyPem: envPriv,
      keyId: process.env.LICENSE_SIGNING_KEY_ID || 'restorax-ed25519-prod',
      isEphemeralDevKey: false,
    };
  }
  if (!cachedDevKeyPair) {
    cachedDevKeyPair = generateEd25519KeyPair();
  }
  return {
    publicKeyPem: cachedDevKeyPair.publicKeyPem,
    privateKeyPem: cachedDevKeyPair.privateKeyPem,
    keyId: 'restorax-ed25519-dev-ephemeral',
    isEphemeralDevKey: true,
  };
}

export function signLicensePayload(
  payload: SignedLicensePayload,
  privateKeyPem: string,
): string {
  const canonical = canonicalizeLicensePayload(payload);
  const sig = crypto.sign(null, Buffer.from(canonical, 'utf8'), privateKeyPem);
  return sig.toString('base64url');
}

export function verifySignedLicensePayload(
  payload: SignedLicensePayload,
  signatureBase64Url: string,
  publicKeyPem: string,
): boolean {
  try {
    const canonical = canonicalizeLicensePayload(payload);
    const sigBuf = Buffer.from(signatureBase64Url, 'base64url');
    return crypto.verify(null, Buffer.from(canonical, 'utf8'), publicKeyPem, sigBuf);
  } catch {
    return false;
  }
}

export interface LicenseEvaluationResult {
  valid: boolean;
  updatesActive: boolean;
  supportActive: boolean;
  reason: string;
}

export function evaluateLicensePolicy(input: {
  status: 'issued' | 'active' | 'revoked' | 'suspended';
  maxDevices: number;
  activeDeviceCount: number;
  updatesUntil: string | null;
  supportUntil: string | null;
  now?: Date;
}): LicenseEvaluationResult {
  const now = input.now ?? new Date();
  if (input.status === 'revoked') {
    return {
      valid: false,
      updatesActive: false,
      supportActive: false,
      reason: 'License has been revoked by platform administration.',
    };
  }
  if (input.status === 'suspended') {
    return {
      valid: false,
      updatesActive: false,
      supportActive: false,
      reason: 'License is currently suspended.',
    };
  }
  if (input.activeDeviceCount > input.maxDevices) {
    return {
      valid: false,
      updatesActive: false,
      supportActive: false,
      reason: `Active device count (${input.activeDeviceCount}) exceeds license limit (${input.maxDevices}).`,
    };
  }

  const updatesActive = input.updatesUntil
    ? new Date(input.updatesUntil).getTime() >= now.getTime()
    : true;
  const supportActive = input.supportUntil
    ? new Date(input.supportUntil).getTime() >= now.getTime()
    : true;

  return {
    valid: true,
    updatesActive,
    supportActive,
    reason: 'License is valid and active.',
  };
}

export const verifyLicenseRequestSchema = z.object({
  licenseKey: z.string().trim().min(6).max(64),
  deviceFingerprint: z.string().trim().min(4).max(120),
});
