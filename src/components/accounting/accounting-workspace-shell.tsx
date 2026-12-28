'use client';

import React, { createContext, useContext, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ChevronDown, Plus, Search, SlidersHorizontal } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { FinancialDiscoveryDialog } from '@/components/accounting/financial-discovery-dialog';
import {
  ACCOUNTING_QUICK_CREATE_ITEMS,
  ACCOUNTING_WORKSPACE_SECTIONS,
  isAccountingPrintRoute,
  resolveAccountingSection,
  resolveActiveSubViewId,
  type AccountingWorkspaceSection,
} from '@/lib/accounting-workspace-nav';
import { cn } from '@/lib/utils';

interface AccountingWorkspaceContextValue {
  isInsideWorkspace: boolean;
  activeSection: AccountingWorkspaceSection;
  openFinancialSearch: () => void;
}

const AccountingWorkspaceContext = createContext<AccountingWorkspaceContextValue>({
  isInsideWorkspace: false,
  activeSection: ACCOUNTING_WORKSPACE_SECTIONS[0],
  openFinancialSearch: () => {},
});

export function useAccountingWorkspace() {
  return useContext(AccountingWorkspaceContext);
}

export function AccountingWorkspaceShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  const isPrintOnly = isAccountingPrintRoute(pathname);
  const activeSection = useMemo(() => resolveAccountingSection(pathname), [pathname]);
  const activeSubViewId = useMemo(
    () => resolveActiveSubViewId(activeSection, pathname),
    [activeSection, pathname],
  );

  const contextValue = useMemo<AccountingWorkspaceContextValue>(
    () => ({
      isInsideWorkspace: !isPrintOnly,
      activeSection,
      openFinancialSearch: () => setIsSearchOpen(true),
    }),
    [isPrintOnly, activeSection],
  );

  if (isPrintOnly) {
    return (
      <AccountingWorkspaceContext.Provider value={contextValue}>
        {children}
      </AccountingWorkspaceContext.Provider>
    );
  }

  const moneyInItems = ACCOUNTING_QUICK_CREATE_ITEMS.filter((i) => i.group === 'money-in');
  const moneyOutItems = ACCOUNTING_QUICK_CREATE_ITEMS.filter((i) => i.group === 'money-out');
  const opsItems = ACCOUNTING_QUICK_CREATE_ITEMS.filter((i) => i.group === 'operations');

  return (
    <AccountingWorkspaceContext.Provider value={contextValue}>
      <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col px-3 py-3 sm:px-6 sm:py-5 print:p-0 print:max-w-none">
        <section
          aria-label="Accounting Workspace"
          className="flex flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 print:border-0 print:rounded-none print:overflow-visible"
        >
          {/* Signature Deep-Emerald Accounting Workspace Header Bar */}
          <header className="print:hidden flex flex-wrap items-center justify-between gap-3 bg-[#0c6b53] dark:bg-[#095542] px-4 sm:px-5 py-3.5 text-white">
            <Link
              href="/accounting"
              className="flex min-w-0 items-center gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded-lg"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white p-1 shadow-xs">
                <OgeemoIcon name="accounting-hub" framed={false} className="h-7 w-7" />
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-base sm:text-[17px] font-bold tracking-tight leading-tight text-white">
                  Accounting Workspace
                </h1>
                <p className="mt-0.5 truncate text-xs text-emerald-100/90">
                  {activeSection.subtitle}
                </p>
              </div>
            </Link>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setIsSearchOpen(true)}
                className="h-9 rounded-lg border border-white/20 bg-white/10 px-3 text-xs sm:text-sm font-medium text-white hover:bg-white/20 hover:text-white whitespace-nowrap shrink-0"
              >
                <Search className="mr-1.5 h-3.5 w-3.5" />
                <span>Search books</span>
              </Button>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    size="sm"
                    className="h-9 rounded-lg bg-white px-3 text-xs sm:text-sm font-semibold text-[#0c6b53] hover:bg-emerald-50 shadow-xs whitespace-nowrap shrink-0"
                  >
                    <Plus className="mr-1 h-4 w-4" />
                    <span>New</span>
                    <ChevronDown className="ml-1 h-3.5 w-3.5 opacity-75" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-60">
                  <DropdownMenuLabel className="text-xs font-semibold text-slate-500">
                    Billing &amp; Income
                  </DropdownMenuLabel>
                  {moneyInItems.map((item) => (
                    <DropdownMenuItem
                      key={item.id}
                      onSelect={() => router.push(item.href)}
                      className="cursor-pointer"
                    >
                      <OgeemoIcon name={item.icon} framed={false} className="mr-2.5 h-4 w-4" />
                      <span>{item.label}</span>
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel className="text-xs font-semibold text-slate-500">
                    Receipts &amp; Expenses
                  </DropdownMenuLabel>
                  {moneyOutItems.map((item) => (
                    <DropdownMenuItem
                      key={item.id}
                      onSelect={() => router.push(item.href)}
                      className="cursor-pointer"
                    >
                      <OgeemoIcon name={item.icon} framed={false} className="mr-2.5 h-4 w-4" />
                      <span>{item.label}</span>
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel className="text-xs font-semibold text-slate-500">
                    Team &amp; Review
                  </DropdownMenuLabel>
                  {opsItems.map((item) => (
                    <DropdownMenuItem
                      key={item.id}
                      onSelect={() => router.push(item.href)}
                      className="cursor-pointer"
                    >
                      <OgeemoIcon name={item.icon} framed={false} className="mr-2.5 h-4 w-4" />
                      <span>{item.label}</span>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>

              <Button
                asChild
                variant="ghost"
                size="icon"
                title="Manage Quick Navigation shortcuts"
                aria-label="Manage Quick Navigation shortcuts"
                className="h-9 w-9 rounded-lg border border-white/15 bg-white/5 text-white hover:bg-white/20 hover:text-white shrink-0"
              >
                <Link href="/accounting/manage-navigation">
                  <SlidersHorizontal className="h-4 w-4" />
                </Link>
              </Button>
            </div>
          </header>

          {/* Horizontal 7-Section Workspace Tab Strip */}
          <div className="print:hidden overflow-x-auto border-b border-slate-200/85 dark:border-slate-800 bg-[#f6faf8] dark:bg-slate-900/95 px-3 sm:px-5">
            <nav
              aria-label="Accounting workspace sections"
              className="flex min-w-max items-center gap-1 sm:gap-2"
            >
              {ACCOUNTING_WORKSPACE_SECTIONS.map((section) => {
                const isActive = activeSection.id === section.id;
                return (
                  <Link
                    key={section.id}
                    href={section.href}
                    aria-current={isActive ? 'page' : undefined}
                    className={cn(
                      'group relative inline-flex items-center gap-2 px-3 py-3 text-sm transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                      isActive
                        ? 'font-semibold text-[#0c6b53] dark:text-emerald-300'
                        : 'font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100',
                    )}
                  >
                    <OgeemoIcon
                      name={section.icon}
                      framed={false}
                      className={cn(
                        'h-5 w-5 shrink-0 transition-transform duration-150',
                        isActive ? 'scale-[1.04]' : 'opacity-85 group-hover:opacity-100',
                      )}
                    />
                    <span>{section.label}</span>
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-1 bottom-0 h-[2.5px] rounded-full bg-[#0c6b53] dark:bg-emerald-400"
                      />
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Contextual Sub-View Strip for active section */}
          {activeSection.subViews.length > 0 && (
            <div className="print:hidden overflow-x-auto border-b border-slate-200/75 dark:border-slate-800/80 bg-white dark:bg-slate-900 px-3 sm:px-5 py-2">
              <nav
                aria-label={`${activeSection.label} views`}
                className="flex min-w-max items-center gap-1"
              >
                {activeSection.subViews.map((subView) => {
                  const isActive = activeSubViewId === subView.id;
                  return (
                    <Link
                      key={subView.id}
                      href={subView.href}
                      aria-current={isActive ? 'page' : undefined}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:text-[13px] transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                        isActive
                          ? 'bg-[#0c6b53]/10 dark:bg-emerald-500/15 font-semibold text-[#0c6b53] dark:text-emerald-300'
                          : 'font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100',
                      )}
                    >
                      <OgeemoIcon
                        name={subView.icon}
                        framed={false}
                        className="h-4 w-4 shrink-0"
                      />
                      <span>{subView.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>
          )}

          {/* Active Module Viewport */}
          <div className="flex-1 bg-slate-50/45 dark:bg-slate-950/35 print:bg-white">
            {children}
          </div>
        </section>
      </div>

      <FinancialDiscoveryDialog isOpen={isSearchOpen} onOpenChange={setIsSearchOpen} />
    </AccountingWorkspaceContext.Provider>
  );
}
