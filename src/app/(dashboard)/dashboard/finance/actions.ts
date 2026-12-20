'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import {
  canTransitionExpenseStatus,
  expenseSchema,
  type ExpenseStatus,
} from '@/lib/validation/finance';

export interface FinanceActionState {
  error?: string;
  success?: string;
}

export async function createExpenseAction(
  _prev: FinanceActionState,
  formData: FormData,
): Promise<FinanceActionState> {
  const tenant = await requireTenantContext();
  if (!tenant.activeBranch) return { error: 'No active branch selected.' };
  if (
    !hasPermission(
      { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
      'finance.manage',
    )
  ) {
    return { error: 'You do not have permission to create expenses.' };
  }

  const parsed = expenseSchema.safeParse({
    category: formData.get('category'),
    title: formData.get('title'),
    description: formData.get('description') ?? '',
    amount: formData.get('amount'),
    expenseDate: formData.get('expenseDate') || new Date().toISOString().slice(0, 10),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid expense details.' };
  }

  const supabase = await createClient();
  const { error } = await supabase.from('expenses').insert({
    organization_id: tenant.organization.id,
    branch_id: tenant.activeBranch.id,
    category: parsed.data.category,
    title: parsed.data.title,
    description: parsed.data.description || null,
    amount: parsed.data.amount.toFixed(2),
    expense_date: parsed.data.expenseDate,
    status: 'draft',
    submitted_by: tenant.user.id,
  });

  if (error) return { error: error.message };

  revalidatePath('/dashboard/finance');
  return { success: `Draft expense "${parsed.data.title}" saved.` };
}

export async function transitionExpenseAction(payload: {
  expenseId: string;
  currentStatus: ExpenseStatus;
  nextStatus: ExpenseStatus;
  paymentMethod?: string;
  reason?: string;
}): Promise<FinanceActionState> {
  await requireTenantContext();

  if (!canTransitionExpenseStatus(payload.currentStatus, payload.nextStatus)) {
    return {
      error: `Cannot move expense from "${payload.currentStatus}" to "${payload.nextStatus}".`,
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc('transition_expense_status', {
    p_expense_id: payload.expenseId,
    p_next_status: payload.nextStatus,
    p_payment_method: payload.paymentMethod ?? null,
    p_reason: payload.reason ?? null,
  });

  if (error) return { error: error.message };

  revalidatePath('/dashboard/finance');
  return { success: `Expense marked ${payload.nextStatus}.` };
}
