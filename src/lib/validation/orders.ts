import { z } from 'zod';
import { ORDER_TYPE_VALUES } from '@/lib/validation/settings';

export const ORDER_STATUS_VALUES = [
  'draft',
  'pending',
  'confirmed',
  'preparing',
  'ready',
  'served',
  'completed',
  'cancelled',
] as const;

export type OrderStatus = (typeof ORDER_STATUS_VALUES)[number];

export const ORDER_TYPE_OPTIONS = [
  { value: 'dine_in', label: 'Dine-In' },
  { value: 'takeaway', label: 'Takeaway' },
  { value: 'pickup', label: 'Pickup' },
  { value: 'delivery', label: 'Delivery' },
  { value: 'counter', label: 'Counter' },
  { value: 'drive_through', label: 'Drive-Through' },
] as const;

export const submitPosOrderSchema = z.object({
  idempotencyKey: z.string().trim().min(8, 'Idempotency key is required').max(120),
  orderType: z.enum(ORDER_TYPE_VALUES),
  targetMode: z.enum(['hold', 'send_to_kitchen', 'complete']),
  tableId: z.string().uuid().optional().or(z.literal('')),
  customerName: z.string().trim().max(120).optional().or(z.literal('')),
  customerPhone: z.string().trim().max(32).optional().or(z.literal('')),
  notes: z.string().trim().max(500).optional().or(z.literal('')),
  orderDiscountType: z.enum(['none', 'fixed', 'percent']).default('none'),
  orderDiscountValue: z.coerce.number().min(0).max(999999.99).default(0),
  deliveryCharge: z.coerce.number().min(0).max(999999.99).default(0),
  items: z
    .array(
      z.object({
        productId: z.string().uuid(),
        variantId: z.string().uuid().optional().nullable(),
        modifierIds: z.array(z.string().uuid()).default([]),
        quantity: z.coerce.number().positive('Quantity must be greater than zero').max(999),
        itemDiscountType: z.enum(['none', 'fixed', 'percent']).default('none'),
        itemDiscountValue: z.coerce.number().min(0).max(999999.99).default(0),
        notes: z.string().trim().max(300).optional().or(z.literal('')),
      }),
    )
    .min(1, 'Add at least one item to the order'),
});

export type SubmitPosOrderInput = z.infer<typeof submitPosOrderSchema>;

const ALLOWED_ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  draft: ['pending', 'confirmed', 'completed', 'cancelled'],
  pending: ['confirmed', 'preparing', 'ready', 'completed', 'cancelled'],
  confirmed: ['preparing', 'ready', 'served', 'completed', 'cancelled'],
  preparing: ['ready', 'served', 'completed', 'cancelled'],
  ready: ['served', 'completed', 'cancelled'],
  served: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

export function canTransitionOrderStatus(
  from: OrderStatus,
  to: OrderStatus,
): boolean {
  if (from === to) return false;
  return ALLOWED_ORDER_TRANSITIONS[from].includes(to);
}
