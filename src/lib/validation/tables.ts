import { z } from 'zod';

export const TABLE_STATUS_VALUES = [
  'available',
  'occupied',
  'reserved',
  'cleaning',
  'unavailable',
] as const;

export type TableStatus = (typeof TABLE_STATUS_VALUES)[number];

export const TABLE_SHAPE_VALUES = ['square', 'round', 'rectangle'] as const;
export type TableShape = (typeof TABLE_SHAPE_VALUES)[number];

export const RESERVATION_STATUS_VALUES = [
  'pending',
  'confirmed',
  'seated',
  'completed',
  'cancelled',
  'no_show',
] as const;

export type ReservationStatus = (typeof RESERVATION_STATUS_VALUES)[number];

export const diningAreaSchema = z.object({
  name: z.string().trim().min(2, 'Area name must be at least 2 characters').max(80),
  floorLevel: z.string().trim().max(40).optional().or(z.literal('')),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
});

export const diningTableSchema = z.object({
  diningAreaId: z.string().uuid().optional().or(z.literal('')),
  tableNumber: z
    .string()
    .trim()
    .min(1, 'Table number is required (e.g. T-01)')
    .max(20),
  label: z.string().trim().max(60).optional().or(z.literal('')),
  capacity: z.coerce.number().int().min(1, 'Capacity must be at least 1').max(100),
  shape: z.enum(TABLE_SHAPE_VALUES).default('square'),
  posX: z.coerce.number().int().min(0).max(2000).default(0),
  posY: z.coerce.number().int().min(0).max(2000).default(0),
});

export const reservationSchema = z.object({
  tableId: z.string().uuid().optional().or(z.literal('')),
  customerName: z.string().trim().min(2, 'Guest name must be at least 2 characters').max(120),
  customerPhone: z.string().trim().min(6, 'Phone number is required').max(32),
  customerEmail: z.string().trim().email('Invalid email').optional().or(z.literal('')),
  partySize: z.coerce.number().int().min(1, 'Party size must be at least 1').max(100),
  reservedFor: z.string().trim().min(1, 'Reservation date & time is required'),
  durationMinutes: z.coerce.number().int().min(15).max(480).default(90),
  notes: z.string().trim().max(400).optional().or(z.literal('')),
});

const ALLOWED_TABLE_TRANSITIONS: Record<TableStatus, readonly TableStatus[]> = {
  available: ['occupied', 'reserved', 'cleaning', 'unavailable'],
  reserved: ['occupied', 'available', 'cleaning', 'unavailable'],
  occupied: ['cleaning', 'available'],
  cleaning: ['available', 'unavailable'],
  unavailable: ['available', 'cleaning'],
};

export function canTransitionTableStatus(
  from: TableStatus,
  to: TableStatus,
): boolean {
  if (from === to) return false;
  return ALLOWED_TABLE_TRANSITIONS[from].includes(to);
}

const ALLOWED_RESERVATION_TRANSITIONS: Record<
  ReservationStatus,
  readonly ReservationStatus[]
> = {
  pending: ['confirmed', 'seated', 'cancelled', 'no_show'],
  confirmed: ['seated', 'cancelled', 'no_show'],
  seated: ['completed'],
  completed: [],
  cancelled: [],
  no_show: [],
};

export function canTransitionReservationStatus(
  from: ReservationStatus,
  to: ReservationStatus,
): boolean {
  if (from === to) return false;
  return ALLOWED_RESERVATION_TRANSITIONS[from].includes(to);
}
