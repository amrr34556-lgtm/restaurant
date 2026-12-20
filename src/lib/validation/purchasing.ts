import { z } from 'zod';
import {
  formatCents,
  parseDecimalScaled,
  roundScaledToCents,
} from '@/lib/pricing/engine';

export const supplierSchema = z.object({
  name: z.string().trim().min(2, 'Supplier name must be at least 2 characters').max(120),
  contactName: z.string().trim().max(100).optional().or(z.literal('')),
  phone: z.string().trim().max(32).optional().or(z.literal('')),
  email: z.string().trim().email('Invalid email').optional().or(z.literal('')),
  address: z.string().trim().max(300).optional().or(z.literal('')),
  notes: z.string().trim().max(400).optional().or(z.literal('')),
  openingBalance: z.coerce.number().min(-99999999).max(99999999).default(0),
});

export const createPoSchema = z.object({
  supplierId: z.string().uuid('Select a supplier'),
  expectedDeliveryDate: z.string().optional().or(z.literal('')),
  notes: z.string().trim().max(400).optional().or(z.literal('')),
  inventoryItemId: z.string().uuid('Select an inventory item'),
  orderedQuantity: z.coerce.number().positive('Quantity must be greater than zero'),
  unitCost: z.coerce.number().min(0, 'Unit cost cannot be negative'),
  taxRate: z.coerce.number().min(0).max(100).default(0),
});

export const supplierLedgerSchema = z.object({
  supplierId: z.string().uuid('Select a supplier'),
  entryType: z.enum(['payment', 'return', 'adjustment']),
  amount: z.coerce.number().refine((v) => v !== 0, 'Amount cannot be zero'),
  notes: z.string().trim().min(2, 'Notes/reference required').max(300),
});

export function computePoLineTotal(
  quantity: string | number,
  unitCost: string | number,
  taxRatePercent: string | number,
): { subtotal: string; tax: string; total: string } {
  const qty = parseDecimalScaled(quantity);
  const cost = parseDecimalScaled(unitCost);
  const rate = parseDecimalScaled(taxRatePercent);

  const subScaled = (qty * cost) / 10_000n;
  const subCents = roundScaledToCents(subScaled);
  const taxScaled = (subCents * 100n * (rate / 100n)) / 10_000n;
  const taxCents = roundScaledToCents(taxScaled);

  return {
    subtotal: formatCents(subCents),
    tax: formatCents(taxCents),
    total: formatCents(subCents + taxCents),
  };
}

export function reconcileSupplierBalance(
  openingBalance: string | number,
  entries: Array<{ entryType: 'purchase' | 'payment' | 'return' | 'adjustment'; amount: string | number }>,
): string {
  let balanceCents = roundScaledToCents(parseDecimalScaled(openingBalance));
  for (const e of entries) {
    const cents = roundScaledToCents(parseDecimalScaled(e.amount));
    if (e.entryType === 'purchase') {
      balanceCents += cents < 0n ? -cents : cents;
    } else if (e.entryType === 'payment' || e.entryType === 'return') {
      balanceCents -= cents < 0n ? -cents : cents;
    } else {
      balanceCents += cents;
    }
  }
  return formatCents(balanceCents);
}
