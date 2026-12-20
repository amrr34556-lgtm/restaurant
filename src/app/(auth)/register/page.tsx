import type { Metadata } from 'next';
import { UtensilsCrossed } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert } from '@/components/ui/alert';
import { RegisterForm } from '@/components/auth/register-form';
import { isSupabaseConfigured } from '@/lib/env';

export const metadata: Metadata = {
  title: 'Create Account',
};

export default function RegisterPage() {
  const configured = isSupabaseConfigured();

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-orange-600 text-white shadow-sm">
            <UtensilsCrossed className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">
            Start with RestoraX
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Create your owner account and launch your first restaurant branch.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Create your account</CardTitle>
            <CardDescription>
              You will set up your organization and primary branch in the next step.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!configured && (
              <Alert variant="info" title="Supabase API key required">
                Set <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in <code>.env.local</code> to
                enable live account registration.
              </Alert>
            )}
            <RegisterForm />
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
