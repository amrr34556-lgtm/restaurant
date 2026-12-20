import { z } from 'zod';

export const BUSINESS_TYPE_VALUES = [
  'restaurant',
  'cafe',
  'fast_food',
  'bakery',
  'takeaway',
  'food_court',
  'cloud_kitchen',
  'hotel',
  'other',
] as const;

export type BusinessType = (typeof BUSINESS_TYPE_VALUES)[number];

export const registerSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters')
      .max(100, 'Full name must be at most 100 characters'),
    email: z.string().trim().email('Enter a valid email address'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128, 'Password is too long'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const onboardingSchema = z.object({
  organizationName: z
    .string()
    .trim()
    .min(2, 'Restaurant name must be at least 2 characters')
    .max(120, 'Restaurant name is too long'),
  organizationSlug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      'Slug must use lowercase letters, numbers, and hyphens only',
    )
    .min(2, 'Slug must be at least 2 characters')
    .max(60, 'Slug must be at most 60 characters'),
  businessType: z.enum(BUSINESS_TYPE_VALUES),
  branchName: z
    .string()
    .trim()
    .min(2, 'Primary branch name must be at least 2 characters')
    .max(120, 'Branch name is too long'),
  branchCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{2,20}$/, 'Branch code must be 2–20 uppercase letters, digits, _ or -'),
  currencyCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, 'Currency code must be a 3-letter ISO code (e.g. PKR, USD)'),
  currencySymbol: z.string().trim().min(1).max(6),
  timezone: z.string().trim().min(2).max(64),
  countryCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, 'Country code must be a 2-letter ISO code (e.g. PK, US)'),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type OnboardingInput = z.infer<typeof onboardingSchema>;
