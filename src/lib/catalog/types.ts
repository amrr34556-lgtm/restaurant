import type { PreparationStation, ProductType } from '@/lib/validation/catalog';

export interface CategoryRecord {
  id: string;
  organization_id: string;
  name: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
}

export interface ProductRecord {
  id: string;
  organization_id: string;
  category_id: string | null;
  name: string;
  slug: string;
  description: string | null;
  sku: string | null;
  barcode: string | null;
  image_url: string | null;
  cost_price: string;
  selling_price: string;
  tax_exempt: boolean;
  tax_rate_override: string | null;
  tax_inclusive: boolean | null;
  preparation_station: PreparationStation;
  product_type: ProductType;
  track_inventory: boolean;
  is_available: boolean;
  is_out_of_stock: boolean;
  is_active: boolean;
  availability_schedule: { start?: string; end?: string } | null;
  created_at: string;
}

export interface ProductBranchAvailabilityRecord {
  product_id: string;
  branch_id: string;
  is_available: boolean;
  is_out_of_stock: boolean;
  price_override: string | null;
}

export interface CategoryBranchAvailabilityRecord {
  category_id: string;
  branch_id: string;
  is_available: boolean;
}

export interface MenuRecord {
  id: string;
  organization_id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  availability_schedule: { start?: string; end?: string } | null;
  created_at: string;
}

export interface MenuCategoryRecord {
  menu_id: string;
  category_id: string;
  sort_order: number;
}

export interface MenuBranchAvailabilityRecord {
  menu_id: string;
  branch_id: string;
  is_available: boolean;
}
