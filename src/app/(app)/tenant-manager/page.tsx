'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/context/auth-context';
import {
  createTenantWithSuperAdmin,
  checkTenantAdminEmailExists,
  listCompanies,
  updateTenantStatus,
  updateTenantDetails,
  deleteTenant,
} from '@/app/actions/org-actions';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  LoaderCircle,
  ShieldAlert,
  Building2,
  Eye,
  EyeOff,
  MoreHorizontal,
  Pencil,
  Trash2,
  Power,
  PowerOff,
  Plus,
  Search,
  Save,
} from 'lucide-react';
import { OgeemoIcon, OgeemoInfoIcon as Info } from '@/components/icons/ogeemo-icons';
import { cn } from '@/lib/utils';

interface Company {
  id: string;
  name: string;
  ownerUid: string | null;
  status: 'active' | 'suspended';
  adminEmail: string;
  adminName: string;
}

type StatusFilter = 'all' | 'active' | 'suspended';

export default function TenantManagerPage() {
  const { isLoading: isAuthLoading, accessLevel, isMasterTenant } = useAuth();
  const { toast } = useToast();

  const [companies, setCompanies] = useState<Company[]>([]);
  const [isLoadingCompanies, setIsLoadingCompanies] = useState(true);
  const [companyName, setCompanyName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminName, setAdminName] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isExistingAccount, setIsExistingAccount] = useState(false);

  // Filter & search state
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  // Edit state
  const [actioningId, setActioningId] = useState<string | null>(null);
  const [editCompany, setEditCompany] = useState<Company | null>(null);
  const [editName, setEditName] = useState('');
  const [editAdminEmail, setEditAdminEmail] = useState('');
  const [editAdminName, setEditAdminName] = useState('');
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Delete state
  const [deleteCompany, setDeleteCompany] = useState<Company | null>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  const canAccess = accessLevel === 'super_admin' && isMasterTenant;

  const loadCompanies = useCallback(async () => {
    setIsLoadingCompanies(true);
    try {
      const result = await listCompanies();
      setCompanies(result);
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Load Failed', description: error.message });
    } finally {
      setIsLoadingCompanies(false);
    }
  }, [toast]);

  useEffect(() => {
    if (canAccess) void loadCompanies();
  }, [canAccess, loadCompanies]);

  useEffect(() => {
    const email = adminEmail.trim();
    if (!canAccess || !email || !email.includes('@')) {
      setIsExistingAccount(false);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      checkTenantAdminEmailExists(email)
        .then((exists) => {
          if (!cancelled) setIsExistingAccount(exists);
        })
        .catch(() => {
          if (!cancelled) setIsExistingAccount(false);
        });
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [adminEmail, canAccess]);

  const activeCount = useMemo(
    () => companies.filter((c) => c.status === 'active').length,
    [companies],
  );
  const pausedCount = companies.length - activeCount;

  const filteredCompanies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return companies.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.adminName || '').toLowerCase().includes(q) ||
        (c.adminEmail || '').toLowerCase().includes(q)
      );
    });
  }, [companies, searchQuery, statusFilter]);

  const handleCreateTenant = async () => {
    if (!companyName.trim() || !adminEmail.trim()) return;
    setIsCreating(true);
    try {
      const result = await createTenantWithSuperAdmin({
        companyName: companyName.trim(),
        email: adminEmail.trim(),
        name: adminName.trim() || undefined,
        password: adminPassword.trim() || undefined,
      });
      toast({
        title: 'Tenant Created',
        description: result.reusedExistingAccount
          ? `"${companyName}" has been provisioned. ${adminEmail} already had an account, so it was granted super admin access to this new tenant (use the org switcher to manage it).`
          : `"${companyName}" has been provisioned with ${adminEmail} as its super admin.`,
      });
      setCompanyName('');
      setAdminEmail('');
      setAdminName('');
      setAdminPassword('');
      setIsExistingAccount(false);
      void loadCompanies();
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Creation Failed', description: error.message });
    } finally {
      setIsCreating(false);
    }
  };

  const handleOpenEdit = (company: Company) => {
    setEditCompany(company);
    setEditName(company.name);
    setEditAdminEmail(company.adminEmail);
    setEditAdminName(company.adminName);
    setIsEditOpen(true);
  };

  const handleSaveEdit = async () => {
    if (!editCompany || !editName.trim() || !editAdminEmail.trim()) return;
    setIsSaving(true);
    try {
      await updateTenantDetails(
        editCompany.id,
        editName.trim(),
        editAdminEmail.trim(),
        editAdminName.trim(),
      );
      toast({ title: 'Tenant Updated', description: `Details updated for "${editName.trim()}".` });
      setCompanies((prev) =>
        prev.map((c) =>
          c.id === editCompany.id
            ? {
                ...c,
                name: editName.trim(),
                adminEmail: editAdminEmail.trim(),
                adminName: editAdminName.trim(),
              }
            : c,
        ),
      );
      setIsEditOpen(false);
      setEditCompany(null);
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Update Failed', description: error.message });
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleStatus = async (company: Company) => {
    const newStatus = company.status === 'active' ? 'suspended' : 'active';
    const action = newStatus === 'suspended' ? 'pause' : 'activate';
    setActioningId(company.id);
    try {
      await updateTenantStatus(company.id, newStatus);
      toast({ title: `Tenant ${action}d`, description: `"${company.name}" has been ${action}d.` });
      setCompanies((prev) =>
        prev.map((c) => (c.id === company.id ? { ...c, status: newStatus } : c)),
      );
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Action Failed', description: error.message });
    } finally {
      setActioningId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteCompany) return;
    setActioningId(deleteCompany.id);
    try {
      await deleteTenant(deleteCompany.id);
      toast({
        title: 'Tenant Deleted',
        description: `"${deleteCompany.name}" and all its users have been removed.`,
      });
      setCompanies((prev) => prev.filter((c) => c.id !== deleteCompany.id));
      setIsDeleteOpen(false);
      setDeleteCompany(null);
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Delete Failed', description: error.message });
    } finally {
      setActioningId(null);
    }
  };

  if (isAuthLoading) {
    return (
      <div className="flex h-full w-full items-center justify-center p-8">
        <LoaderCircle className="h-8 w-8 animate-spin text-[#0c6b53]" />
      </div>
    );
  }

  if (!canAccess) {
    return (
      <div className="mx-auto flex h-full w-full max-w-lg flex-col items-center justify-center px-4 py-12 text-center">
        <div className="w-full rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100">
              Restricted Area
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Tenant Management is reserved for Ogeemo master-tenant super admins.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
      {/* Header lockup matching Ogeemo Projects & Activity Manager */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <OgeemoIcon name="settings" className="h-10 w-10" framed={false} />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
              Tenant Management
            </h1>
            <p className="mt-0.5 text-sm sm:text-base text-slate-500 dark:text-slate-400">
              Provision isolated subscriber companies with their founding super admin.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {!isLoadingCompanies && (
            <div className="flex items-center gap-2 text-sm tabular-nums text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {companies.length} {companies.length === 1 ? 'tenant' : 'tenants'}
              </span>
              <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                ·
              </span>
              <span className="font-medium text-[#0c6b53] dark:text-emerald-400">
                {activeCount} active
              </span>
              {pausedCount > 0 && (
                <>
                  <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-medium text-amber-700 dark:text-amber-400">
                    {pausedCount} paused
                  </span>
                </>
              )}
            </div>
          )}

          <Button
            asChild
            variant="outline"
            size="sm"
            className="h-9 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:border-[#0c6b53]/40 hover:text-[#0c6b53] whitespace-nowrap"
          >
            <Link href="/learn/guides/tenant-manager" aria-label="Open tenant manager instructions">
              <Info className="mr-1.5 h-4 w-4" />
              Guide
            </Link>
          </Button>
        </div>
      </header>

      {/* Create Tenant Card */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="border-b border-slate-200/80 dark:border-slate-800 bg-[#eef5f2] dark:bg-emerald-950/35 px-5 py-3.5 sm:px-7">
          <h2 className="text-sm font-semibold text-[#23433a] dark:text-emerald-200">
            Create Tenant
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Creates a new, fully isolated company along with its founding super admin in one step.
          </p>
        </div>

        <div className="p-5 sm:p-7 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label
                htmlFor="tenant-company-name"
                className="text-[13px] font-medium text-slate-700 dark:text-slate-200"
              >
                Company name <span className="text-[#0c6b53] dark:text-emerald-400">*</span>
              </Label>
              <Input
                id="tenant-company-name"
                name="tenant-company-name"
                placeholder="Acme Inc."
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                disabled={isCreating}
                autoComplete="organization"
                className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60"
              />
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="tenant-admin-email"
                className="text-[13px] font-medium text-slate-700 dark:text-slate-200"
              >
                Admin email <span className="text-[#0c6b53] dark:text-emerald-400">*</span>
              </Label>
              <Input
                id="tenant-admin-email"
                type="email"
                name="tenant-admin-email"
                placeholder="admin@acme.com"
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                disabled={isCreating}
                autoComplete="off"
                spellCheck={false}
                className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60"
              />
              {isExistingAccount && (
                <p className="text-xs text-[#0c6b53] dark:text-emerald-400">
                  Existing account detected — it will be granted super admin access to this new tenant with its current password unchanged.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="tenant-admin-name"
                className="text-[13px] font-medium text-slate-700 dark:text-slate-200"
              >
                Admin name{' '}
                <span className="font-normal text-slate-400 dark:text-slate-500">(optional)</span>
              </Label>
              <Input
                id="tenant-admin-name"
                placeholder="Jane Doe"
                value={adminName}
                onChange={(e) => setAdminName(e.target.value)}
                disabled={isCreating}
                className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60"
              />
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="tenant-admin-password"
                className="text-[13px] font-medium text-slate-700 dark:text-slate-200"
              >
                Admin password{' '}
                <span className="font-normal text-slate-400 dark:text-slate-500">(optional)</span>
              </Label>
              <div className="relative">
                <Input
                  id="tenant-admin-password"
                  type={showPassword ? 'text' : 'password'}
                  name="tenant-admin-password"
                  autoComplete="new-password"
                  placeholder={
                    isExistingAccount
                      ? 'Not used — existing password stays the same'
                      : 'Leave blank to send a reset link'
                  }
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  disabled={isCreating || isExistingAccount}
                  className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60 pr-10"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-1 top-1/2 -translate-y-1/2 h-8 w-8 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-transparent"
                  onClick={() => setShowPassword(!showPassword)}
                  tabIndex={-1}
                  disabled={isExistingAccount}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 dark:border-slate-800 pt-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Master-tenant access never extends to a subscriber company&apos;s own data.
            </p>
            <Button
              type="button"
              onClick={handleCreateTenant}
              disabled={isCreating || !companyName.trim() || !adminEmail.trim()}
              className="h-10 rounded-lg bg-[#0c6b53] hover:bg-[#095542] text-white px-6 text-sm font-semibold whitespace-nowrap"
            >
              {isCreating ? (
                <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Plus className="mr-1.5 h-4 w-4" />
              )}
              {isCreating ? 'Creating...' : 'Create tenant'}
            </Button>
          </div>
        </div>
      </section>

      {/* All Subscriber Tenants Table Card */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 px-5 py-4 sm:px-7">
          <div>
            <h2 className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
              All Subscriber Tenants
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Full subscriber roster managed by the master tenant, separate from your personal workspace switcher.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            <div className="relative flex-1 sm:flex-initial">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search tenants..."
                aria-label="Search tenants"
                className="h-9 w-full sm:w-52 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60 pl-8 text-sm"
              />
            </div>

            <div
              role="group"
              aria-label="Filter by status"
              className="flex items-center gap-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5"
            >
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'active', label: 'Active' },
                  { id: 'suspended', label: 'Paused' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={cn(
                    'rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap',
                    statusFilter === tab.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100',
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {isLoadingCompanies ? (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="flex items-center justify-between gap-4 px-5 py-4 sm:px-7 animate-pulse"
              >
                <div className="space-y-2">
                  <div className="h-4 w-44 rounded bg-slate-200/80 dark:bg-slate-800" />
                  <div className="h-3 w-32 rounded bg-slate-100 dark:bg-slate-800/70" />
                </div>
                <div className="h-4 w-40 rounded bg-slate-100 dark:bg-slate-800" />
                <div className="h-6 w-16 rounded-full bg-slate-100 dark:bg-slate-800" />
              </div>
            ))}
          </div>
        ) : companies.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400">
              <Building2 className="h-6 w-6" />
            </div>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              No subscriber tenants yet
            </p>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-sm">
              Provision your first subscriber company using the Create Tenant form above.
            </p>
          </div>
        ) : filteredCompanies.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              No matching tenants
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Try a different search term or reset the status filter.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('all');
              }}
              className="mt-1 h-8 rounded-lg text-xs"
            >
              Clear filters
            </Button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-b border-slate-200/80 dark:border-slate-800 bg-[#eef5f2] dark:bg-emerald-950/35 hover:bg-[#eef5f2] dark:hover:bg-emerald-950/35">
                  <TableHead className="pl-5 sm:pl-7 text-xs font-semibold text-[#23433a] dark:text-emerald-200">
                    Company
                  </TableHead>
                  <TableHead className="text-xs font-semibold text-[#23433a] dark:text-emerald-200">
                    Super admin
                  </TableHead>
                  <TableHead className="text-xs font-semibold text-[#23433a] dark:text-emerald-200">
                    Admin email
                  </TableHead>
                  <TableHead className="text-xs font-semibold text-[#23433a] dark:text-emerald-200">
                    Status
                  </TableHead>
                  <TableHead className="pr-5 sm:pr-7 text-right text-xs font-semibold text-[#23433a] dark:text-emerald-200">
                    Actions
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredCompanies.map((company) => {
                  const isActive = company.status === 'active';
                  return (
                    <TableRow
                      key={company.id}
                      className="border-0 transition-colors hover:bg-emerald-50/35 dark:hover:bg-emerald-950/20"
                    >
                      <TableCell className="pl-5 sm:pl-7 py-3.5 font-semibold text-slate-900 dark:text-slate-100">
                        {company.name}
                      </TableCell>
                      <TableCell className="py-3.5 text-sm text-slate-600 dark:text-slate-300">
                        {company.adminName || '—'}
                      </TableCell>
                      <TableCell className="py-3.5 text-sm text-slate-500 dark:text-slate-400">
                        {company.adminEmail || '—'}
                      </TableCell>
                      <TableCell className="py-3.5">
                        <span
                          className={cn(
                            'inline-flex min-w-[72px] items-center justify-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
                            isActive
                              ? 'bg-[#e6f4ee] text-[#0c6b53] dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-amber-100/80 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
                          )}
                        >
                          {isActive ? 'Active' : 'Paused'}
                        </span>
                      </TableCell>
                      <TableCell className="pr-5 sm:pr-7 py-3.5 text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={`Manage ${company.name}`}
                              className="h-8 w-8 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                              disabled={actioningId === company.id}
                            >
                              {actioningId === company.id ? (
                                <LoaderCircle className="h-4 w-4 animate-spin text-[#0c6b53]" />
                              ) : (
                                <MoreHorizontal className="h-4 w-4" />
                              )}
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-40">
                            <DropdownMenuItem onSelect={() => handleOpenEdit(company)}>
                              <Pencil className="mr-2 h-4 w-4" />
                              Edit
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => handleToggleStatus(company)}>
                              {isActive ? (
                                <>
                                  <PowerOff className="mr-2 h-4 w-4" />
                                  Pause
                                </>
                              ) : (
                                <>
                                  <Power className="mr-2 h-4 w-4" />
                                  Activate
                                </>
                              )}
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              className="text-rose-600 focus:text-rose-600 dark:text-rose-400"
                              onSelect={() => {
                                setDeleteCompany(company);
                                setIsDeleteOpen(true);
                              }}
                            >
                              <Trash2 className="mr-2 h-4 w-4" />
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </section>

      {/* Edit Tenant Dialog */}
      <Dialog
        open={isEditOpen}
        onOpenChange={(open) => {
          setIsEditOpen(open);
          if (!open) {
            setEditCompany(null);
            setEditName('');
            setEditAdminEmail('');
            setEditAdminName('');
          }
        }}
      >
        <DialogContent className="rounded-2xl border-slate-200/85 dark:border-slate-800 sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100">
              Edit Tenant
            </DialogTitle>
            <DialogDescription className="text-sm text-slate-500 dark:text-slate-400">
              Update the company name and super admin details for this tenant.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 py-2">
            <div className="space-y-1.5">
              <Label
                htmlFor="edit-tenant-name"
                className="text-[13px] font-medium text-slate-700 dark:text-slate-200"
              >
                Company name <span className="text-[#0c6b53] dark:text-emerald-400">*</span>
              </Label>
              <Input
                id="edit-tenant-name"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="Company name"
                className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700"
              />
            </div>
            <div className="space-y-1.5">
              <Label
                htmlFor="edit-tenant-email"
                className="text-[13px] font-medium text-slate-700 dark:text-slate-200"
              >
                Admin email <span className="text-[#0c6b53] dark:text-emerald-400">*</span>
              </Label>
              <Input
                id="edit-tenant-email"
                type="email"
                value={editAdminEmail}
                onChange={(e) => setEditAdminEmail(e.target.value)}
                placeholder="admin@acme.com"
                className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700"
              />
            </div>
            <div className="space-y-1.5 md:col-span-2">
              <Label
                htmlFor="edit-tenant-admin-name"
                className="text-[13px] font-medium text-slate-700 dark:text-slate-200"
              >
                Admin name
              </Label>
              <Input
                id="edit-tenant-admin-name"
                value={editAdminName}
                onChange={(e) => setEditAdminName(e.target.value)}
                placeholder="Jane Doe"
                className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700"
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsEditOpen(false)}
              className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700 px-5"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleSaveEdit}
              disabled={!editName.trim() || !editAdminEmail.trim() || isSaving}
              className="h-10 rounded-lg bg-[#0c6b53] hover:bg-[#095542] text-white px-5 font-semibold"
            >
              {isSaving ? (
                <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-2 h-4 w-4" />
              )}
              {isSaving ? 'Saving...' : 'Save changes'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={isDeleteOpen}
        onOpenChange={(open) => {
          setIsDeleteOpen(open);
          if (!open) setDeleteCompany(null);
        }}
      >
        <DialogContent className="rounded-2xl border-slate-200/85 dark:border-slate-800 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100">
              Delete Tenant
            </DialogTitle>
            <DialogDescription className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">
              This will permanently delete{' '}
              <strong className="font-semibold text-slate-900 dark:text-slate-100">
                {deleteCompany?.name}
              </strong>{' '}
              and remove all its user profiles. Firebase Auth users will be disabled to preserve
              audit trails. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsDeleteOpen(false)}
              className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700 px-5"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleDelete}
              disabled={actioningId === deleteCompany?.id}
              className="h-10 rounded-lg bg-rose-600 hover:bg-rose-700 text-white px-5 font-semibold"
            >
              {actioningId === deleteCompany?.id ? (
                <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="mr-2 h-4 w-4" />
              )}
              Delete tenant
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}