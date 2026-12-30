'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Calendar as CalendarIcon, Printer, LoaderCircle, FileText, FilterX } from 'lucide-react';
import { CustomCalendar } from '@/components/ui/custom-calendar';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { Label } from '@/components/ui/label';
import { format, startOfMonth, endOfDay, startOfDay } from 'date-fns';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import { useReactToPrint } from '@/hooks/use-react-to-print';
import { getContacts, type Contact } from '@/services/contact-service';
import { getInvoices, type Invoice, getIncomeTransactions, type IncomeTransaction } from '@/core/accounting-service';
import { cn } from '@/lib/utils';
import { parseLedgerDate } from '@/lib/ledger-date';
import { ReportsPageHeader } from '@/components/reports/page-header';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import type { DateRange } from 'react-day-picker';
import { ContactSelector } from '@/components/contacts/contact-selector';

const formatCurrency = (amount: number) => {
  return amount.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
};

type StatementEntry = {
  date: Date;
  description: string;
  invoiceAmount: number | null;
  paymentAmount: number | null;
};

export default function ClientStatementPage() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [incomeTransactions, setIncomeTransactions] = useState<IncomeTransaction[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [selectedContactId, setSelectedContactId] = useState<string | null>(null);
  const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);

  const [isStartDatePickerOpen, setIsStartDatePickerOpen] = useState(false);
  const [isEndDatePickerOpen, setIsEndDatePickerOpen] = useState(false);

  const { user } = useAuth();
  const { toast } = useToast();
  const { handlePrint, contentRef } = useReactToPrint();

  useEffect(() => {
    async function loadData() {
      if (!user) {
        setIsLoading(false);
        return;
      }
      setIsLoading(true);
      try {
        const [accounts, allInvoices, allIncome] = await Promise.all([
          getContacts(),
          getInvoices(user.uid),
          getIncomeTransactions(user.uid),
        ]);
        setContacts(accounts);
        setInvoices(allInvoices);
        setIncomeTransactions(allIncome);
      } catch (error: any) {
        toast({ variant: 'destructive', title: 'Failed to load data', description: error.message });
      } finally {
        setIsLoading(false);
      }
    }
    loadData();
  }, [user, toast]);

  const statementData = useMemo(() => {
    if (!selectedContactId) return { entries: [], startingBalance: 0, endingBalance: 0 };

    const contact = contacts.find(c => c.id === selectedContactId);
    if (!contact) return { entries: [], startingBalance: 0, endingBalance: 0 };

    const clientInvoices = invoices.filter(inv => inv.contactId === selectedContactId);
    const clientPayments = incomeTransactions.filter(tx => tx.company === contact.name);

    const allEntries: StatementEntry[] = [];

    clientInvoices.forEach(inv => {
      allEntries.push({
        date: inv.invoiceDate,
        description: `Invoice #${inv.invoiceNumber}`,
        invoiceAmount: inv.originalAmount,
        paymentAmount: null,
      });
    });

    clientPayments.forEach(tx => {
      allEntries.push({
        date: parseLedgerDate(tx.date) ?? new Date(tx.date),
        description: tx.description || 'Payment Received',
        invoiceAmount: null,
        paymentAmount: tx.totalAmount,
      });
    });

    const sortedEntries = allEntries.sort((a, b) => a.date.getTime() - b.date.getTime());

    let filteredEntries = sortedEntries;
    let startingBalance = 0;

    const fromDate = dateRange?.from ? startOfDay(dateRange.from) : null;
    const toDate = dateRange?.to ? endOfDay(dateRange.to) : null;

    if (fromDate) {
      startingBalance = sortedEntries
        .filter(entry => entry.date < fromDate)
        .reduce((acc, entry) => acc + (entry.invoiceAmount || 0) - (entry.paymentAmount || 0), 0);

      filteredEntries = sortedEntries.filter(entry => {
        const entryDate = entry.date;
        if (toDate) {
          return entryDate >= fromDate && entryDate <= toDate;
        }
        return entryDate >= fromDate;
      });
    }

    const endingBalance = filteredEntries.reduce(
      (acc, entry) => acc + (entry.invoiceAmount || 0) - (entry.paymentAmount || 0),
      startingBalance
    );

    return { entries: filteredEntries, startingBalance, endingBalance };
  }, [selectedContactId, contacts, invoices, incomeTransactions, dateRange]);

  const setMonthToDate = () => {
    setDateRange({ from: startOfMonth(new Date()), to: new Date() });
  };

  const clearDates = () => {
    setDateRange(undefined);
  };

  const selectedContact = contacts.find(c => c.id === selectedContactId);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
      <ReportsPageHeader pageTitle="Client Statement" />

      <header className="flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <OgeemoIcon name="client-statement" className="h-10 w-10" framed={false} />
          </div>
          <div className="space-y-0.5">
            <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
              Client Statement
            </h1>
            <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400">
              Generate an itemized statement of invoices, payments, and balance due.
            </p>
          </div>
        </div>

        <Button
          onClick={handlePrint}
          disabled={!selectedContactId}
          className="h-10 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-4 font-medium shadow-xs"
        >
          <Printer className="mr-2 h-4 w-4" />
          Print statement
        </Button>
      </header>

      {/* Filter Bar Card */}
      <section className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden print:hidden">
        <div className="bg-[#eef5f2] dark:bg-emerald-950/35 px-5 py-3 border-b border-slate-200/75 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-[#23433a] dark:text-emerald-200">
            Statement Filters
          </h2>
        </div>

        <div className="p-5 flex flex-wrap items-end gap-4">
          <div className="space-y-1.5 w-full sm:w-64">
            <Label className="text-xs font-medium text-slate-600 dark:text-slate-300">Client</Label>
            <ContactSelector
              contacts={contacts}
              selectedContactId={selectedContactId}
              onSelectContact={setSelectedContactId}
              className="w-full"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-slate-600 dark:text-slate-300">Start date</Label>
            <Popover open={isStartDatePickerOpen} onOpenChange={setIsStartDatePickerOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className={cn(
                    'h-10 w-full sm:w-44 justify-start text-left font-normal rounded-xl border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm',
                    !dateRange?.from && 'text-slate-500 dark:text-slate-400'
                  )}
                >
                  <CalendarIcon className="mr-2 h-4 w-4 opacity-50 shrink-0" />
                  <span className="truncate">{dateRange?.from ? format(dateRange.from, 'PP') : 'Any start'}</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <CustomCalendar
                  mode="single"
                  selected={dateRange?.from}
                  onSelect={date => {
                    if (date) setDateRange(prev => ({ from: date, to: prev?.to }));
                    setIsStartDatePickerOpen(false);
                  }}
                  initialFocus
                />
              </PopoverContent>
            </Popover>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-slate-600 dark:text-slate-300">End date</Label>
            <Popover open={isEndDatePickerOpen} onOpenChange={setIsEndDatePickerOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  disabled={!dateRange?.from}
                  className={cn(
                    'h-10 w-full sm:w-44 justify-start text-left font-normal rounded-xl border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm',
                    !dateRange?.to && 'text-slate-500 dark:text-slate-400'
                  )}
                >
                  <CalendarIcon className="mr-2 h-4 w-4 opacity-50 shrink-0" />
                  <span className="truncate">{dateRange?.to ? format(dateRange.to, 'PP') : 'Any end'}</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <CustomCalendar
                  mode="single"
                  selected={dateRange?.to}
                  onSelect={date => {
                    if (date) setDateRange(prev => ({ from: prev?.from, to: date }));
                    setIsEndDatePickerOpen(false);
                  }}
                  disabled={date => (dateRange?.from ? date < dateRange.from : false)}
                  initialFocus
                />
              </PopoverContent>
            </Popover>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={setMonthToDate}
              className="h-10 rounded-xl border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
            >
              Month to date
            </Button>
            {dateRange && (
              <Button variant="ghost" onClick={clearDates} className="h-10 rounded-xl text-slate-600 dark:text-slate-300">
                <FilterX className="mr-1.5 h-4 w-4" />
                Clear
              </Button>
            )}
          </div>
        </div>
      </section>

      {/* Statement Document */}
      <div ref={contentRef}>
        <section className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden print:border-none print:shadow-none">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 px-6 py-5">
            <div className="space-y-0.5">
              <h2 className="text-xl font-bold font-headline text-slate-900 dark:text-slate-100">
                {selectedContact ? `Statement for ${selectedContact.name}` : 'Account Statement'}
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {dateRange?.from
                  ? dateRange.to
                    ? `${format(dateRange.from, 'PPP')} – ${format(dateRange.to, 'PPP')}`
                    : `Starting ${format(dateRange.from, 'PPP')}`
                  : 'All time'}
              </p>
            </div>
            {selectedContactId && (
              <div className="text-left sm:text-right">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Balance due</p>
                <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {formatCurrency(statementData.endingBalance)}
                </p>
              </div>
            )}
          </div>

          {isLoading ? (
            <div className="h-48 flex items-center justify-center">
              <LoaderCircle className="h-6 w-6 animate-spin text-[#0c6b53] dark:text-emerald-400" />
            </div>
          ) : selectedContactId ? (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-[#eef5f2] dark:bg-emerald-950/35 hover:bg-[#eef5f2] dark:hover:bg-emerald-950/35 border-b border-slate-200/80 dark:border-slate-800">
                    <TableHead className="text-xs font-semibold text-[#23433a] dark:text-emerald-200 w-32">Date</TableHead>
                    <TableHead className="text-xs font-semibold text-[#23433a] dark:text-emerald-200">Description</TableHead>
                    <TableHead className="text-right text-xs font-semibold text-[#23433a] dark:text-emerald-200">Charges</TableHead>
                    <TableHead className="text-right text-xs font-semibold text-[#23433a] dark:text-emerald-200">Payments</TableHead>
                    <TableHead className="text-right text-xs font-semibold text-[#23433a] dark:text-emerald-200">Balance</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow className="bg-slate-50/70 dark:bg-slate-800/30 border-b border-slate-100 dark:border-slate-800/80">
                    <TableCell colSpan={4} className="font-medium text-sm text-slate-700 dark:text-slate-300">
                      Balance forward
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums text-slate-900 dark:text-slate-100">
                      {formatCurrency(statementData.startingBalance)}
                    </TableCell>
                  </TableRow>
                  {statementData.entries.map((entry, index) => {
                    const runningBalance = statementData.entries
                      .slice(0, index + 1)
                      .reduce(
                        (acc, curr) => acc + (curr.invoiceAmount || 0) - (curr.paymentAmount || 0),
                        statementData.startingBalance
                      );
                    return (
                      <TableRow
                        key={index}
                        className="hover:bg-emerald-50/35 dark:hover:bg-emerald-950/20 border-b border-slate-100 dark:border-slate-800/80"
                      >
                        <TableCell className="tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {format(entry.date, 'yyyy-MM-dd')}
                        </TableCell>
                        <TableCell className="font-medium text-slate-900 dark:text-slate-100">
                          {entry.description}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                          {entry.invoiceAmount ? formatCurrency(entry.invoiceAmount) : ''}
                        </TableCell>
                        <TableCell className="text-right tabular-nums font-medium text-[#0c6b53] dark:text-emerald-400 whitespace-nowrap">
                          {entry.paymentAmount ? `(${formatCurrency(entry.paymentAmount)})` : ''}
                        </TableCell>
                        <TableCell className="text-right tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {formatCurrency(runningBalance)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {statementData.entries.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5} className="h-24 text-center text-sm text-slate-500 dark:text-slate-400">
                        No invoices or payments recorded during this period.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
                <TableFooter className="bg-[#eef5f2]/75 dark:bg-emerald-950/30 border-t border-slate-200/80 dark:border-slate-800">
                  <TableRow>
                    <TableCell colSpan={4} className="font-semibold text-base text-[#23433a] dark:text-emerald-200">
                      Total balance due
                    </TableCell>
                    <TableCell className="text-right font-bold tabular-nums text-lg text-[#0c6b53] dark:text-emerald-400">
                      {formatCurrency(statementData.endingBalance)}
                    </TableCell>
                  </TableRow>
                </TableFooter>
              </Table>
            </div>
          ) : (
            <div className="py-16 px-6 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#eef5f2] dark:bg-emerald-950/50 text-[#0c6b53] dark:text-emerald-400 mb-3">
                <FileText className="h-6 w-6" />
              </div>
              <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Select a client to generate a statement
              </p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Choose a client above to inspect their invoices, payments, and current balance.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
