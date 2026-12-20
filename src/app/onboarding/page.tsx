import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { UtensilsCrossed, LogOut } from 'lucide-react';
import { getTenantContext, requireAuth } from '@/lib/auth/context';
import { logoutAction } from '@/app/auth/actions';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { OnboardingForm } from '@/components/onboarding/onboarding-form';

export const metadata: Metadata = {
  title: 'Organization Onboarding',
};

export default async function OnboardingPage() {
  const user = await requireAuth();
  const existingTenant = await getTenantContext();

  if (existingTenant) {
    redirect('/dashboard');
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-600 text-white">
              <UtensilsCrossed className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">RestoraX Setup</h1>
              <p className="text-xs text-slate-500">Signed in as {user.email}</p>
            </div>
          </div>

          <form action={logoutAction}>
            <Button type="submit" variant="ghost" size="sm">
              <LogOut className="h-4 w-4" />
              Sign out
            </Button>
          </form>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Create your restaurant organization</CardTitle>
            <CardDescription>
              This atomically provisions your organization, default settings, primary branch, and
              owner membership with full tenant isolation.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <OnboardingForm />
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
