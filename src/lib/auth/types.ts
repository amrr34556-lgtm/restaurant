import type { BusinessType } from '@/lib/validation/auth';

export interface ProfileRecord {
  id: string;
  email: string;
  full_name: string | null;
  phone: string | null;
  avatar_url: string | null;
  default_organization_id: string | null;
  is_platform_admin: boolean;
}

export interface OrganizationRecord {
  id: string;
  name: string;
  slug: string;
  legal_name: string | null;
  business_type: BusinessType;
  status: 'active' | 'suspended' | 'archived';
  onboarding_completed: boolean;
  onboarding_step: number;
  owner_user_id: string;
}

export interface OrganizationSettingsRecord {
  organization_id: string;
  currency_code: string;
  currency_symbol: string;
  timezone: string;
  country_code: string;
  language_code: string;
  date_format: string;
  tax_enabled: boolean;
  default_tax_rate: string;
  tax_inclusive: boolean;
  order_number_prefix: string;
  order_number_format?: string;
  default_order_type: string;
  table_management_enabled: boolean;
  receipt_header: string | null;
  receipt_footer: string | null;
  receipt_paper_width_mm: number;
  logo_url: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  address: string | null;
  business_preferences?: Record<string, unknown>;
}

export interface BranchRecord {
  id: string;
  organization_id: string;
  name: string;
  code: string;
  address: string | null;
  city: string | null;
  country_code: string;
  phone: string | null;
  email: string | null;
  timezone: string;
  is_primary: boolean;
  is_active: boolean;
  operating_hours: Record<string, unknown>;
}

export interface MembershipRecord {
  id: string;
  organization_id: string;
  user_id: string;
  status: 'invited' | 'active' | 'suspended';
  is_owner: boolean;
  all_branches: boolean;
  default_branch_id: string | null;
}

export interface TenantContext {
  user: {
    id: string;
    email: string;
  };
  profile: ProfileRecord;
  organization: OrganizationRecord;
  settings: OrganizationSettingsRecord | null;
  membership: MembershipRecord;
  branches: BranchRecord[];
  activeBranch: BranchRecord | null;
  roles: string[];
  permissions: string[];
}
