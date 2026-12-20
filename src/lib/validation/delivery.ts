import { z } from 'zod';

export const DELIVERY_STATUS_VALUES = [
  'pending',
  'assigned',
  'picked_up',
  'on_the_way',
  'delivered',
  'failed',
] as const;

export type DeliveryStatus = (typeof DELIVERY_STATUS_VALUES)[number];

export const deliveryZoneSchema = z.object({
  name: z.string().trim().min(2, 'Zone name must be at least 2 characters').max(80),
  deliveryFee: z.coerce.number().min(0, 'Delivery fee cannot be negative').max(99999),
  minOrderAmount: z.coerce.number().min(0, 'Minimum order cannot be negative').max(999999),
  estimatedMinutes: z.coerce.number().int().min(5).max(240).default(45),
});

export const publicOrderSchema = z.object({
  orgSlug: z.string().trim().min(2),
  branchCode: z.string().trim().optional(),
  idempotencyKey: z.string().trim().min(8).max(120),
  orderType: z.enum(['pickup', 'delivery', 'dine_in']),
  customerName: z.string().trim().min(2, 'Enter your name').max(120),
  customerPhone: z.string().trim().min(6, 'Enter a valid phone number').max(32),
  deliveryZoneId: z.string().uuid().optional().or(z.literal('')),
  deliveryAddress: z.string().trim().max(300).optional().or(z.literal('')),
  paymentChoice: z.enum(['cash_on_delivery', 'pay_at_counter', 'manual_transfer']).default('cash_on_delivery'),
  notes: z.string().trim().max(400).optional().or(z.literal('')),
  items: z
    .array(
      z.object({
        productId: z.string().uuid(),
        variantId: z.string().uuid().optional().nullable(),
        quantity: z.coerce.number().int().min(1).max(99),
      }),
    )
    .min(1, 'Your cart is empty'),
});

export function validateDeliveryZoneEligibility(input: {
  subtotal: number;
  zone: { name: string; deliveryFee: number; minOrderAmount: number };
}): { ok: true; deliveryFee: number } | { ok: false; error: string } {
  if (input.subtotal < input.zone.minOrderAmount) {
    return {
      ok: false,
      error: `Minimum order for ${input.zone.name} is ${input.zone.minOrderAmount.toFixed(2)}.`,
    };
  }
  return { ok: true, deliveryFee: input.zone.deliveryFee };
}
