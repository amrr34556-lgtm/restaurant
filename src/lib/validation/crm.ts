import { z } from 'zod';

export const customerSchema = z.object({
  name: z.string().trim().min(2, 'Customer name must be at least 2 characters').max(120),
  phone: z.string().trim().max(32).optional().or(z.literal('')),
  email: z.string().trim().email('Invalid email').optional().or(z.literal('')),
  address: z.string().trim().max(300).optional().or(z.literal('')),
  preferences: z.string().trim().max(300).optional().or(z.literal('')),
  notes: z.string().trim().max(400).optional().or(z.literal('')),
});

export const loyaltySettingsSchema = z.object({
  isEnabled: z.boolean(),
  pointsPerCurrencyUnit: z.coerce.number().min(0).max(100),
  currencyValuePerPoint: z.coerce.number().min(0).max(10000),
  minRedemptionPoints: z.coerce.number().int().min(0).max(100000),
  pointsExpiryDays: z.union([z.literal(''), z.null(), z.coerce.number().int().min(1).max(3650)]).optional(),
});

export const loyaltyTxSchema = z.object({
  customerId: z.string().uuid('Select a customer'),
  transactionType: z.enum(['earn', 'redeem', 'adjust', 'expire']),
  points: z.coerce.number().int().refine((v) => v !== 0, 'Points cannot be zero'),
  reason: z.string().trim().min(2, 'Audit reason is required').max(250),
});

export const feedbackSchema = z.object({
  customerId: z.string().uuid().optional().or(z.literal('')),
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().max(500).optional().or(z.literal('')),
});

export function calculateEarnedPoints(
  netOrderAmount: number,
  pointsPerCurrencyUnit: number,
): number {
  if (!Number.isFinite(netOrderAmount) || netOrderAmount <= 0 || pointsPerCurrencyUnit <= 0) {
    return 0;
  }
  return Math.floor(netOrderAmount * pointsPerCurrencyUnit);
}

export function validatePointsRedemption(input: {
  requestedPoints: number;
  availableBalance: number;
  minRedemptionPoints: number;
  currencyValuePerPoint: number;
}): { ok: true; discountValue: string } | { ok: false; error: string } {
  if (input.requestedPoints <= 0) {
    return { ok: false, error: 'Redemption points must be greater than zero.' };
  }
  if (input.requestedPoints < input.minRedemptionPoints) {
    return {
      ok: false,
      error: `Minimum redemption is ${input.minRedemptionPoints} points.`,
    };
  }
  if (input.requestedPoints > input.availableBalance) {
    return { ok: false, error: 'Insufficient loyalty points balance.' };
  }
  return {
    ok: true,
    discountValue: (input.requestedPoints * input.currencyValuePerPoint).toFixed(2),
  };
}
