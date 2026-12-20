import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function normalizeBranchCode(input: string): string {
  const cleaned = input
    .toUpperCase()
    .trim()
    .replace(/[^A-Z0-9_-]+/g, '');
  return cleaned.length >= 2 ? cleaned.slice(0, 20) : 'MAIN';
}
