import type { BusinessType } from '@/lib/validation/auth';

export interface BusinessTypeOption {
  value: BusinessType;
  label: string;
}

export const BUSINESS_TYPE_OPTIONS: BusinessTypeOption[] = [
  { value: 'restaurant', label: 'Restaurant' },
  { value: 'cafe', label: 'Cafe' },
  { value: 'fast_food', label: 'Fast Food' },
  { value: 'bakery', label: 'Bakery' },
  { value: 'takeaway', label: 'Takeaway' },
  { value: 'food_court', label: 'Food Court' },
  { value: 'cloud_kitchen', label: 'Cloud Kitchen' },
  { value: 'hotel', label: 'Hotel' },
  { value: 'other', label: 'Other' },
];

export const CURRENCY_OPTIONS = [
  { code: 'PKR', symbol: 'Rs', label: 'PKR — Pakistani Rupee (Rs)' },
  { code: 'USD', symbol: '$', label: 'USD — US Dollar ($)' },
  { code: 'AED', symbol: 'AED', label: 'AED — UAE Dirham (AED)' },
  { code: 'SAR', symbol: 'SAR', label: 'SAR — Saudi Riyal (SAR)' },
  { code: 'GBP', symbol: '£', label: 'GBP — British Pound (£)' },
  { code: 'EUR', symbol: '€', label: 'EUR — Euro (€)' },
] as const;

export const TIMEZONE_OPTIONS = [
  'Asia/Karachi',
  'Asia/Dubai',
  'Asia/Riyadh',
  'Europe/London',
  'America/New_York',
  'UTC',
] as const;

export interface PermissionSubject {
  isOwner: boolean;
  permissions: readonly string[];
}

export function hasPermission(
  subject: PermissionSubject,
  permissionCode: string,
): boolean {
  if (subject.isOwner) {
    return true;
  }
  return subject.permissions.includes(permissionCode);
}

export interface BranchAccessSubject {
  isOwner: boolean;
  allBranches: boolean;
  authorizedBranchIds: readonly string[];
}

export function canAccessBranch(
  subject: BranchAccessSubject,
  branchId: string,
): boolean {
  if (subject.isOwner || subject.allBranches) {
    return true;
  }
  return subject.authorizedBranchIds.includes(branchId);
}
