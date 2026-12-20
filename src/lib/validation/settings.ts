import { z } from 'zod';
import { BUSINESS_TYPE_VALUES } from '@/lib/validation/auth';

export const ORDER_TYPE_VALUES = [
  'dine_in',
  'takeaway',
  'pickup',
  'delivery',
  'counter',
  'drive_through',
] as const;

export type OrderType = (typeof ORDER_TYPE_VALUES)[number];

export const DATE_FORMAT_VALUES = [
  'DD/MM/YYYY',
  'MM/DD/YYYY',
  'YYYY-MM-DD',
] as const;

export const LANGUAGE_VALUES = [
  { code: 'en', label: 'English' },
  { code: 'ur', label: 'Urdu (اردو)' },
  { code: 'ar', label: 'Arabic (العربية)' },
] as const;

export const DAYS_OF_WEEK = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
] as const;

export type DayOfWeek = (typeof DAYS_OF_WEEK)[number];

export const dayScheduleSchema = z.object({
  closed: z.boolean(),
  open: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM 24-hour format'),
  close: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM 24-hour format'),
});

export const operatingHoursSchema = z.object({
  monday: dayScheduleSchema,
  tuesday: dayScheduleSchema,
  wednesday: dayScheduleSchema,
  thursday: dayScheduleSchema,
  friday: dayScheduleSchema,
  saturday: dayScheduleSchema,
  sunday: dayScheduleSchema,
});

export type OperatingHours = z.infer<typeof operatingHoursSchema>;

export const DEFAULT_OPERATING_HOURS: OperatingHours = {
  monday: { closed: false, open: '09:00', close: '23:00' },
  tuesday: { closed: false, open: '09:00', close: '23:00' },
  wednesday: { closed: false, open: '09:00', close: '23:00' },
  thursday: { closed: false, open: '09:00', close: '23:00' },
  friday: { closed: false, open: '14:00', close: '23:59' },
  saturday: { closed: false, open: '09:00', close: '23:59' },
  sunday: { closed: false, open: '09:00', close: '23:00' },
};

export function parseOperatingHours(raw: unknown): OperatingHours {
  const parsed = operatingHoursSchema.safeParse(raw);
  return parsed.success ? parsed.data : DEFAULT_OPERATING_HOURS;
}

export const organizationProfileSchema = z.object({
  name: z.string().trim().min(2, 'Restaurant name must be at least 2 characters').max(120),
  legalName: z.string().trim().max(160).optional().or(z.literal('')),
  businessType: z.enum(BUSINESS_TYPE_VALUES),
  contactEmail: z.string().trim().email('Enter a valid email').optional().or(z.literal('')),
  contactPhone: z.string().trim().max(32).optional().or(z.literal('')),
  address: z.string().trim().max(300).optional().or(z.literal('')),
});

export const regionalSettingsSchema = z.object({
  currencyCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, 'Must be a 3-letter ISO currency code'),
  currencySymbol: z.string().trim().min(1).max(6),
  timezone: z.string().trim().min(2).max(64),
  countryCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, 'Must be a 2-letter ISO country code'),
  languageCode: z.string().trim().min(2).max(10),
  dateFormat: z.enum(DATE_FORMAT_VALUES),
});

export const taxSettingsSchema = z.object({
  taxEnabled: z.boolean(),
  defaultTaxRate: z.coerce
    .number()
    .min(0, 'Tax rate cannot be negative')
    .max(100, 'Tax rate cannot exceed 100%'),
  taxInclusive: z.boolean(),
});

export const receiptAndOrderSettingsSchema = z.object({
  orderNumberPrefix: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{1,8}$/, 'Prefix must be 1–8 uppercase letters/digits'),
  orderNumberFormat: z
    .string()
    .trim()
    .min(5)
    .max(40)
    .refine(
      (v) => v.includes('{SEQ}'),
      'Order number format must include {SEQ} placeholder',
    ),
  defaultOrderType: z.enum(ORDER_TYPE_VALUES),
  tableManagementEnabled: z.boolean(),
  receiptPaperWidthMm: z.coerce.number().refine((v) => v === 58 || v === 80, {
    message: 'Receipt width must be 58mm or 80mm',
  }),
  receiptHeader: z.string().trim().max(300).optional().or(z.literal('')),
  receiptFooter: z.string().trim().max(300).optional().or(z.literal('')),
});

export const branchFormSchema = z.object({
  name: z.string().trim().min(2, 'Branch name must be at least 2 characters').max(120),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{2,20}$/, 'Code must be 2–20 uppercase letters, digits, _ or -'),
  address: z.string().trim().max(300).optional().or(z.literal('')),
  city: z.string().trim().max(100).optional().or(z.literal('')),
  countryCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, 'Use 2-letter country code'),
  phone: z.string().trim().max(32).optional().or(z.literal('')),
  email: z.string().trim().email('Enter a valid email').optional().or(z.literal('')),
  timezone: z.string().trim().min(2).max(64),
  isActive: z.boolean().default(true),
});

export const ALLOWED_LOGO_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

export const MAX_LOGO_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB

export function validateLogoFile(file: {
  size: number;
  type: string;
  name: string;
}): { ok: true; extension: 'png' | 'jpg' | 'webp' } | { ok: false; error: string } {
  if (file.size <= 0) {
    return { ok: false, error: 'Selected file is empty.' };
  }
  if (file.size > MAX_LOGO_SIZE_BYTES) {
    return { ok: false, error: 'Logo file must be 2 MB or smaller.' };
  }
  if (
    !ALLOWED_LOGO_MIME_TYPES.includes(
      file.type as (typeof ALLOWED_LOGO_MIME_TYPES)[number],
    )
  ) {
    return { ok: false, error: 'Logo must be a PNG, JPEG, or WebP image.' };
  }

  const extension =
    file.type === 'image/png'
      ? 'png'
      : file.type === 'image/webp'
        ? 'webp'
        : 'jpg';

  return { ok: true, extension };
}
