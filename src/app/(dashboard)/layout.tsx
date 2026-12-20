import Link from 'next/link';
import {
  Building2,
  LayoutDashboard,
  LogOut,
  MapPin,
  ShieldCheck,
  UtensilsCrossed,
} from 'lucide-react';
import { requireTenantContext } from '@/lib/auth/context';
import { logoutAction } from '@/app/auth/actions';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const tenant = await requireTenantContext();

  return (
    <div className="flex min-h-screen bg-slate-50">
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:flex lg:flex-col">
        <div className="flex h-16 items-center gap-3 border-b border-slate-200 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-orange-600 text-white">
            <UtensilsCrossed className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-slate-900">RestoraX</p>
            <p className="truncate text-xs text-slate-500">{tenant.organization.name}</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3" aria-label="Primary navigation">
          <Link
            href="/dashboard"
            className="flex items-center gap-2.5 rounded-lg bg-orange-50 px-3 py-2 text-sm font-medium text-orange-700"
          >
            <LayoutDashboard className="h-4 w-4" />
            Overview
          </Link>

          <div className="pt-4 px-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Upcoming Modules
            </p>
            <ul className="mt-2 space-y-1.5 text-xs text-slate-500">
              <li className="flex items-center justify-between py-1">
                <span>Restaurant Setup</span>
                <Badge variant="secondary">Task 02</Badge>
              </li>
              <li className="flex items-center justify-between py-1">
                <span>Catalog & Menu</span>
                <Badge variant="secondary">Task 03</Badge>
              </li>
              <li className="flex items-center justify-between py-1">
                <span>POS & Orders</span>
                <Badge variant="secondary">Task 06</Badge>
              </li>
              <li className="flex items-center justify-between py-1">
                <span>Kitchen Display</span>
                <Badge variant="secondary">Task 08</Badge>
              </li>
              <li className="flex items-center justify-between py-1">
                <span>Inventory</span>
                <Badge variant="secondary">Task 09</Badge>
              </li>
            </ul>
          </div>
        </nav>

        <div className="border-t border-slate-200 p-4 space-y-3">
          <div className="rounded-lg bg-slate-50 p-3 text-xs">
            <p className="font-medium text-slate-900 truncate">
              {tenant.profile.full_name ?? tenant.user.email}
            </p>
            <p className="text-slate-500 truncate">{tenant.user.email}</p>
            <div className="mt-2 flex flex-wrap gap-1">
              {tenant.membership.is_owner && <Badge variant="success">Owner</Badge>}
              {tenant.roles
                .filter((r) => r !== 'owner')
                .map((role) => (
                  <Badge key={role} variant="secondary">
                    {role}
                  </Badge>
                ))}
            </div>
          </div>

          <form action={logoutAction}>
            <Button type="submit" variant="outline" size="sm" className="w-full">
              <LogOut className="h-4 w-4" />
              Sign out
            </Button>
          </form>
        </div>
      </aside>

      <div className="flex flex-1 flex-col min-w-0">
        <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Building2 className="h-5 w-5 text-orange-600 shrink-0" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900">
                {tenant.organization.name}
              </p>
              <p className="flex items-center gap-1.5 text-xs text-slate-500 truncate">
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                {tenant.activeBranch
                  ? `${tenant.activeBranch.name} (${tenant.activeBranch.code})`
                  : 'No active branch'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 border border-emerald-200">
              <ShieldCheck className="h-3.5 w-3.5" />
              RLS Isolated
            </span>
            <form action={logoutAction} className="lg:hidden">
              <Button type="submit" variant="outline" size="sm">
                <LogOut className="h-4 w-4" />
                Sign out
              </Button>
            </form>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
