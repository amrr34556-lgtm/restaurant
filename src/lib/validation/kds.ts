import { z } from 'zod';

export const KDS_STATUS_VALUES = [
  'new',
  'accepted',
  'preparing',
  'ready',
  'served',
  'cancelled',
] as const;

export type KdsTicketStatus = (typeof KDS_STATUS_VALUES)[number];

export const KDS_PRIORITY_VALUES = ['normal', 'rush', 'vip'] as const;
export type KdsPriority = (typeof KDS_PRIORITY_VALUES)[number];

export const DEFAULT_KITCHEN_STATIONS = [
  { code: 'main_kitchen', name: 'Main Kitchen', warningMinutes: 10, criticalMinutes: 20 },
  { code: 'grill', name: 'Grill', warningMinutes: 12, criticalMinutes: 22 },
  { code: 'drinks', name: 'Drinks', warningMinutes: 5, criticalMinutes: 10 },
  { code: 'bakery', name: 'Bakery', warningMinutes: 10, criticalMinutes: 20 },
  { code: 'dessert', name: 'Dessert', warningMinutes: 8, criticalMinutes: 15 },
] as const;

export const kitchenStationSchema = z
  .object({
    code: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9_]{2,40}$/, 'Station code must be 2–40 lowercase letters, digits, or _'),
    name: z.string().trim().min(2, 'Station name must be at least 2 characters').max(80),
    warningMinutes: z.coerce.number().int().min(1).max(180).default(10),
    criticalMinutes: z.coerce.number().int().min(1).max(360).default(20),
  })
  .refine((d) => d.criticalMinutes >= d.warningMinutes, {
    message: 'Critical delay threshold must be >= warning threshold',
    path: ['criticalMinutes'],
  });

const ALLOWED_KDS_TRANSITIONS: Record<KdsTicketStatus, readonly KdsTicketStatus[]> = {
  new: ['accepted', 'preparing', 'cancelled'],
  accepted: ['preparing', 'ready', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['served', 'cancelled'],
  served: [],
  cancelled: [],
};

export function canTransitionTicketStatus(
  from: KdsTicketStatus,
  to: KdsTicketStatus,
): boolean {
  if (from === to) return false;
  return ALLOWED_KDS_TRANSITIONS[from].includes(to);
}

export function getTicketTimerState(
  createdAtIso: string,
  nowMs: number,
  warningMinutes = 10,
  criticalMinutes = 20,
): {
  elapsedSeconds: number;
  formatted: string;
  severity: 'normal' | 'warning' | 'critical';
} {
  const createdMs = new Date(createdAtIso).getTime();
  const elapsedSeconds = Math.max(0, Math.floor((nowMs - createdMs) / 1000));
  const mins = Math.floor(elapsedSeconds / 60);
  const secs = elapsedSeconds % 60;
  const formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  const severity =
    mins >= criticalMinutes
      ? 'critical'
      : mins >= warningMinutes
        ? 'warning'
        : 'normal';

  return { elapsedSeconds, formatted, severity };
}
