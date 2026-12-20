import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { UtensilsCrossed, LogOut } from 'lucide-react';
import { getTenantContext, requireAuth } from '@/lib/auth/context';
import { logoutAction } from '@/app/auth/actions';
import { parseOperatingHours } from '@/lib/validation/settings';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  OnboardingWizard,
  type OnboardingInitialData,
} from '@/components/onboarding/onboarding-wizard';

export const metadata: Metadata = {
  title: 'Restaurant Onboarding',
};

export default async function OnboardingPage() {
  const user = await requireAuth();
  const existingTenant = await getTenantContext();

  if (existingTenant?.organization.onboarding_completed) {
    redirect('/dashboard');
  }

  const primaryBranch =
    existingTenant?.branches.find((b) => b.is_primary) ?? existingTenant?.branches[0];

  const initial: OnboardingInitialData = {
    hasOrganization: Boolean(existingTenant),
    initialStep: existingTenant ? Math.max(4, existingTenant.organization.onboarding_step) : 1,
    organizationName: existingTenant?.organization.name ?? '',
    organizationSlug: existingTenant?.organization.slug ?? '',
    legalName: existingTenant?.organization.legal_name ?? '',
    contactEmail: existingTenant?.settings?.contact_email ?? user.email ?? '',
    contactPhone: existingTenant?.settings?.contact_phone ?? '',
    address: existingTenant?.settings?.address ?? '',
    businessType: existingTenant?.organization.business_type ?? 'restaurant',
    branchName: primaryBranch?.name ?? 'Main Branch',
    branchCode: primaryBranch?.code ?? 'MAIN',
    branchCity: primaryBranch?.city ?? '',
    branchAddress: primaryBranch?.address ?? '',
    branchPhone: primaryBranch?.phone ?? '',
    branchEmail: primaryBranch?.email ?? '',
    currencyCode: existingTenant?.settings?.currency_code ?? 'PKR',
    currencySymbol: existingTenant?.settings?.currency_symbol ?? 'Rs',
    timezone: existingTenant?.settings?.timezone ?? 'Asia/Karachi',
    countryCode: existingTenant?.settings?.country_code ?? 'PK',
    languageCode: existingTenant?.settings?.language_code ?? 'en',
    dateFormat: existingTenant?.settings?.date_format ?? 'DD/MM/YYYY',
    taxEnabled: existingTenant?.settings?.tax_enabled ?? true,
    defaultTaxRate: existingTenant?.settings?.default_tax_rate ?? '0.00',
    taxInclusive: existingTenant?.settings?.tax_inclusive ?? false,
    orderNumberPrefix: existingTenant?.settings?.order_number_prefix ?? 'RX',
    receiptPaperWidthMm: existingTenant?.settings?.receipt_paper_width_mm ?? 80,
    receiptHeader: existingTenant?.settings?.receipt_header ?? '',
    receiptFooter: existingTenant?.settings?.receipt_footer ?? '',
    operatingHours: parseOperatingHours(primaryBranch?.operating_hours),
    tableManagementEnabled: existingTenant?.settings?.table_management_enabled ?? true,
    defaultOrderType: existingTenant?.settings?.default_order_type ?? 'dine_in',
  };

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-600 text-white">
              <UtensilsCrossed className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">RestoraX Onboarding</h1>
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
            <CardTitle>
              {existingTenant
                ? `Resume setup for ${existingTenant.organization.name}`
                : 'Set up your restaurant workspace'}
            </CardTitle>
            <CardDescription>
              Your progress is saved automatically so you can resume at any time.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <OnboardingWizard initial={initial} />
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
