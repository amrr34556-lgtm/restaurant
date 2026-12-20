'use server';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/env';
import {
  loginSchema,
  onboardingSchema,
  registerSchema,
} from '@/lib/validation/auth';

export interface ActionState {
  error?: string;
  fieldErrors?: Record<string, string[]>;
  success?: string;
}

export async function registerAction(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) {
    return {
      error:
        'Supabase is not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.local.',
    };
  }

  const parsed = registerSchema.safeParse({
    fullName: formData.get('fullName'),
    email: formData.get('email'),
    password: formData.get('password'),
    confirmPassword: formData.get('confirmPassword'),
  });

  if (!parsed.success) {
    return {
      error: 'Please correct the highlighted fields.',
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const supabase = await createClient();
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';

  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${appUrl}/auth/callback?next=/onboarding`,
      data: {
        full_name: parsed.data.fullName,
      },
    },
  });

  if (error) {
    return { error: error.message };
  }

  if (data.session) {
    redirect('/onboarding');
  }

  return {
    success:
      'Account created! Please check your email to confirm your address before signing in.',
  };
}

export async function loginAction(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) {
    return {
      error:
        'Supabase is not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.local.',
    };
  }

  const parsed = loginSchema.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
  });

  if (!parsed.success) {
    return {
      error: 'Please enter a valid email and password.',
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error) {
    return { error: error.message };
  }

  const nextPath = formData.get('next');
  const safeNext =
    typeof nextPath === 'string' && nextPath.startsWith('/') && !nextPath.startsWith('//')
      ? nextPath
      : '/dashboard';

  redirect(safeNext);
}

export async function logoutAction(): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect('/login');
}

export async function completeOnboardingAction(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) {
    return {
      error:
        'Supabase is not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.local.',
    };
  }

  const parsed = onboardingSchema.safeParse({
    organizationName: formData.get('organizationName'),
    organizationSlug: formData.get('organizationSlug'),
    businessType: formData.get('businessType'),
    branchName: formData.get('branchName'),
    branchCode: formData.get('branchCode'),
    currencyCode: formData.get('currencyCode'),
    currencySymbol: formData.get('currencySymbol'),
    timezone: formData.get('timezone'),
    countryCode: formData.get('countryCode'),
  });

  if (!parsed.success) {
    return {
      error: 'Please review the highlighted restaurant and branch fields.',
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const { error } = await supabase.rpc('create_organization_with_branch', {
    p_org_name: parsed.data.organizationName,
    p_org_slug: parsed.data.organizationSlug,
    p_business_type: parsed.data.businessType,
    p_branch_name: parsed.data.branchName,
    p_branch_code: parsed.data.branchCode,
    p_currency_code: parsed.data.currencyCode,
    p_currency_symbol: parsed.data.currencySymbol,
    p_timezone: parsed.data.timezone,
    p_country_code: parsed.data.countryCode,
  });

  if (error) {
    if (error.code === '23505') {
      return {
        error: 'That restaurant URL slug is already taken. Please choose a different slug.',
      };
    }
    return { error: error.message };
  }

  redirect('/dashboard');
}
