import Link from 'next/link';
import {
  ArrowRight,
  Building2,
  Database,
  Lock,
  UtensilsCrossed,
} from 'lucide-react';
import { getAuthenticatedUser } from '@/lib/auth/context';
import { isSupabaseConfigured } from '@/lib/env';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert } from '@/components/ui/alert';

export default async function HomePage() {
  const configured = isSupabaseConfigured();
  const user = configured ? await getAuthenticatedUser() : null;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-orange-600 text-white">
              <UtensilsCrossed className="h-5 w-5" />
            </div>
            <span className="text-lg font-bold tracking-tight text-slate-900">
              RestoraX
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            {user ? (
              <Link href="/dashboard">
                <Button size="sm">
                  Open Dashboard
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            ) : (
              <>
                <Link href="/login">
                  <Button variant="ghost" size="sm">
                    Sign in
                  </Button>
                </Link>
                <Link href="/register">
                  <Button size="sm">Get Started</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 py-16 sm:px-6">
        {!configured && (
          <div className="mb-8">
            <Alert variant="info" title="Environment Configuration Needed">
              Add <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to <code>.env.local</code> and apply
              migrations <code>0001</code>–<code>0004</code> to activate live Supabase
              authentication and tenant onboarding.
            </Alert>
          </div>
        )}

        <div className="max-w-3xl space-y-5">
          <p className="inline-flex items-center rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-700">
            Restaurant POS · ERP · Multi-Tenant SaaS
          </p>
          <h1 className="text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
            Manage Your Restaurant. Grow Your Business.
          </h1>
          <p className="text-lg text-slate-600">
            Built for restaurants, cafes, fast food, bakeries, cloud kitchens, and multi-branch
            chains with strict tenant isolation, atomic branch setup, and offline-ready
            architecture.
          </p>

          <div className="flex flex-wrap gap-3 pt-2">
            <Link href={user ? '/dashboard' : '/register'}>
              <Button size="lg">
                {user ? 'Go to Workspace' : 'Create Restaurant Account'}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            {!user && (
              <Link href="/login">
                <Button variant="outline" size="lg">
                  Sign in to existing workspace
                </Button>
              </Link>
            )}
          </div>
        </div>

        <div className="mt-14 grid gap-5 sm:grid-cols-3">
          <Card>
            <CardHeader>
              <Lock className="h-5 w-5 text-orange-600" />
              <CardTitle className="mt-2 text-base">Strict Tenant Isolation</CardTitle>
              <CardDescription>
                PostgreSQL Row-Level Security enforced on every business table with role-based
                permissions.
              </CardDescription>
            </CardHeader>
            <CardContent className="text-xs text-slate-500">
              Migrations 0001–0004 isolate profiles, organizations, branches, and roles.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <Building2 className="h-5 w-5 text-orange-600" />
              <CardTitle className="mt-2 text-base">Atomic Branch Provisioning</CardTitle>
              <CardDescription>
                Organization, default settings, primary branch, and owner membership created in one
                database transaction.
              </CardDescription>
            </CardHeader>
            <CardContent className="text-xs text-slate-500">
              Multi-branch ready from day one, even on a single POS workstation.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <Database className="h-5 w-5 text-orange-600" />
              <CardTitle className="mt-2 text-base">Commercial-Grade Foundation</CardTitle>
              <CardDescription>
                Strict TypeScript, Zod validation, server-side authorization, and UTC timestamps.
              </CardDescription>
            </CardHeader>
            <CardContent className="text-xs text-slate-500">
              Built with Next.js App Router, Tailwind CSS, and Supabase PostgreSQL.
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
