import Link from 'next/link';
import {
  Banknote,
  BarChart3,
  Bell,
  BookOpen,
  Boxes,
  Building2,
  ChefHat,
  CreditCard,
  FolderTree,
  GitBranch,
  KeyRound,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Package,
  Percent,
  QrCode,
  ReceiptText,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Truck,
  UserCheck,
  Users,
  Utensils,
  UtensilsCrossed,
  Wallet,
  WifiOff,
} from 'lucide-react';
import { requireTenantContext } from '@/lib/auth/context';
import { logoutAction } from '@/app/auth/actions';
import { BranchSelector } from '@/components/branches/branch-selector';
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
          {tenant.settings?.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={tenant.settings.logo_url}
              alt={`${tenant.organization.name} logo`}
              className="h-9 w-9 rounded-lg border border-slate-200 object-contain bg-white"
            />
          ) : (
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-orange-600 text-white">
              <UtensilsCrossed className="h-5 w-5" />
            </div>
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-slate-900">RestoraX</p>
            <p className="truncate text-xs text-slate-500">{tenant.organization.name}</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3" aria-label="Primary navigation">
          <Link
            href="/dashboard"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-orange-50 hover:text-orange-700"
          >
            <LayoutDashboard className="h-4 w-4" />
            Overview
          </Link>
          <Link
            href="/dashboard/pos"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-orange-700 bg-orange-50/70 hover:bg-orange-100"
          >
            <ShoppingCart className="h-4 w-4" />
            POS Terminal
          </Link>
          <Link
            href="/dashboard/orders"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-orange-50 hover:text-orange-700"
          >
            <ReceiptText className="h-4 w-4" />
            Orders
          </Link>
          <Link
            href="/dashboard/cash-register"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-orange-50 hover:text-orange-700"
          >
            <Banknote className="h-4 w-4" />
            Cash Register
          </Link>
          <Link
            href="/dashboard/kds"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-orange-50 hover:text-orange-700"
          >
            <ChefHat className="h-4 w-4" />
            Kitchen Display
          </Link>
          <Link
            href="/dashboard/inventory"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-orange-50 hover:text-orange-700"
          >
            <Boxes className="h-4 w-4" />
            Inventory
          </Link>
          <Link
            href="/dashboard/recipes"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-orange-50 hover:text-orange-700"
          >
            <BookOpen className="h-4 w-4" />
            Recipes & Wastage
          </Link>
          <Link
            href="/dashboard/purchasing"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-orange-50 hover:text-orange-700"
          >
            <Truck className="h-4 w-4" />
            Purchasing
          </Link>
          <Link
            href="/dashboard/finance"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-orange-50 hover:text-orange-700"
          >
            <Wallet className="h-4 w-4" />
            Finance
          </Link>
          <Link
            href="/dashboard/crm"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-orange-50 hover:text-orange-700"
          >
            <Users className="h-4 w-4" />
            Customers
          </Link>
          <Link
            href="/dashboard/delivery"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-orange-50 hover:text-orange-700"
          >
            <QrCode className="h-4 w-4" />
            QR &amp; Delivery
          </Link>
          <Link
            href="/dashboard/settings"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-orange-50 hover:text-orange-700"
          >
            <Settings className="h-4 w-4" />
            Restaurant Settings
          </Link>
          <Link
            href="/dashboard/branches"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-orange-50 hover:text-orange-700"
          >
            <GitBranch className="h-4 w-4" />
            Branches
          </Link>
          <Link
            href="/dashboard/catalog"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-orange-50 hover:text-orange-700"
          >
            <Package className="h-4 w-4" />
            Products
          </Link>
          <Link
            href="/dashboard/catalog/categories"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-orange-50 hover:text-orange-700"
          >
            <FolderTree className="h-4 w-4" />
            Categories
          </Link>
          <Link
            href="/dashboard/catalog/menus"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-orange-50 hover:text-orange-700"
          >
            <Utensils className="h-4 w-4" />
            Menus
          </Link>
          <Link
            href="/dashboard/pricing"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-orange-50 hover:text-orange-700"
          >
            <Percent className="h-4 w-4" />
            Pricing & Tax
          </Link>
          <Link
            href="/dashboard/tables"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-orange-50 hover:text-orange-700"
          >
            <LayoutGrid className="h-4 w-4" />
            Tables
          </Link>
          <Link
            href="/dashboard/staff"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-orange-50 hover:text-orange-700"
          >
            <UserCheck className="h-4 w-4" />
            Staff &amp; Payroll
          </Link>
          <Link
            href="/dashboard/reports"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-orange-50 hover:text-orange-700"
          >
            <BarChart3 className="h-4 w-4" />
            Reports
          </Link>
          <Link
            href="/dashboard/offline-pos"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-orange-50 hover:text-orange-700"
          >
            <WifiOff className="h-4 w-4" />
            Offline POS
          </Link>
          <Link
            href="/dashboard/billing"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-orange-50 hover:text-orange-700"
          >
            <CreditCard className="h-4 w-4" />
            Billing &amp; Plans
          </Link>
          <Link
            href="/dashboard/licensing"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-orange-50 hover:text-orange-700"
          >
            <KeyRound className="h-4 w-4" />
            Lifetime Licensing
          </Link>
          <Link
            href="/dashboard/notifications"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-orange-50 hover:text-orange-700"
          >
            <Bell className="h-4 w-4" />
            Notifications
          </Link>

          <div className="pt-4 px-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Release Readiness
            </p>
            <ul className="mt-2 space-y-1.5 text-xs text-slate-500">
              <li className="flex items-center justify-between py-1">
                <span>Production Handover</span>
                <Badge variant="secondary">Task 23</Badge>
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
        <header className="flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Building2 className="h-5 w-5 text-orange-600 shrink-0" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900">
                {tenant.organization.name}
              </p>
              <BranchSelector
                branches={tenant.branches}
                activeBranchId={tenant.activeBranch?.id ?? null}
              />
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

        {!tenant.organization.onboarding_completed && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 sm:px-6">
            <span>
              Restaurant setup is incomplete (Step {tenant.organization.onboarding_step} of 12).
            </span>
            <Link
              href="/onboarding"
              className="font-semibold text-amber-900 underline hover:text-amber-700"
            >
              Resume Onboarding →
            </Link>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
