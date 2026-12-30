'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Calendar as CalendarIcon, FilterX, LoaderCircle, Printer, FileText } from 'lucide-react';
import { OgeemoIcon, OgeemoInfoIcon as Info } from '@/components/icons/ogeemo-icons';
import { useReactToPrint } from '@/hooks/use-react-to-print';
import { format, startOfYear, endOfYear, startOfMonth, endOfMonth } from 'date-fns';
import { cn } from '@/lib/utils';
import { buildIncomeStatement, type IncomeStatementData } from '@/lib/income-statement';
import type { DateRange } from 'react-day-picker';
import { useAuth } from '@/context/auth-context';
import {
  getIncomeTransactions,
  getExpenseTransactions,
  type IncomeTransaction,
  type ExpenseTransaction,
} from '@/core/accounting-service';
import { T2125FormDisplay } from './income-statement-form-display';
import { t2125ExpenseCategories, t2125IncomeCategories } from '@/data/standard-expense-categories';
import { useToast } from '@/hooks/use-toast';
import { Label } from '@/components/ui/label';
import { CustomCalendar } from '@/components/ui/custom-calendar';

export type CalculatedT2125Data = IncomeStatementData;

const formatNoteAmount = (amount: number) =>
  amount.toLocaleString('en-US', { style: 'currency', currency: 'USD' });

export function IncomeStatementView() {
  const [income, setIncome] = useState<IncomeTransaction[]>([]);
  const [expenses, setExpenses] = useState<ExpenseTransaction[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: startOfYear(new Date()),
    to: endOfYear(new Date()),
  });

  const [isStartDatePickerOpen, setIsStartDatePickerOpen] = useState(false);
  const [isEndDatePickerOpen, setIsEndDatePickerOpen] = useState(false);

  const { handlePrint, contentRef } = useReactToPrint();
  const { user } = useAuth();
  const { toast } = useToast();

  useEffect(() => {
    if (user) {
      const loadData = async () => {
        setIsLoading(true);
        try {
          const [incomeData, expenseData] = await Promise.all([
            getIncomeTransactions(user.uid),
            getExpenseTransactions(user.uid),
          ]);
          setIncome(incomeData);
          setExpenses(expenseData);
        } catch (error: any) {
          toast({ variant: 'destructive', title: 'Error', description: 'Failed to load financial data.' });
        } finally {
          setIsLoading(false);
        }
      };
      loadData();
    } else {
      setIsLoading(false);
    }
  }, [user, toast]);

  const calculatedData: CalculatedT2125Data | null = useMemo(() => {
    if (!dateRange?.from) return null;
    return buildIncomeStatement(
      income,
      expenses,
      { from: dateRange.from, to: dateRange.to || dateRange.from },
      {
        salesLine: t2125IncomeCategories.find(c => c.key === 'sales')?.line ?? '',
        expenseCategories: t2125ExpenseCategories,
      }
    );
  }, [income, expenses, dateRange]);

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <LoaderCircle className="h-8 w-8 animate-spin text-[#0c6b53] dark:text-emerald-400" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <OgeemoIcon name="income-statement" className="h-10 w-10" framed={false} />
          </div>
          <div className="space-y-0.5">
            <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
              Income Statement (T2125)
            </h1>
            <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400">
              Revenue and expenses organized by tax category, before sales tax.
            </p>
          </div>
        </div>

        <Button
          onClick={handlePrint}
          disabled={!calculatedData}
          className="h-10 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-4 font-medium shadow-xs"
        >
          <Printer className="mr-2 h-4 w-4" />
          Print report
        </Button>
      </header>

      {/* Informational Notice */}
      <div className="rounded-2xl border border-[#0c6b53]/20 dark:border-emerald-800/60 bg-[#eef5f2]/75 dark:bg-emerald-950/30 p-4 flex items-start gap-3 print:hidden">
        <Info className="h-4 w-4 text-[#0c6b53] dark:text-emerald-400 shrink-0 mt-0.5" />
        <div className="text-xs sm:text-sm text-[#23433a] dark:text-emerald-100/90 leading-relaxed space-y-1">
          <p className="font-semibold">Tax calculation note</p>
          <p className="text-[#23433a]/85 dark:text-emerald-200/80">
            Ensure ledger entries are assigned to the right tax line numbers for accuracy. All figures are shown before sales tax (GST/HST), which is tracked separately on the Sales Tax page.
            {calculatedData && calculatedData.notes.remittancesExcluded > 0 && (
              <>
                {' '}
                {calculatedData.notes.remittancesExcluded} sales tax{' '}
                {calculatedData.notes.remittancesExcluded === 1 ? 'payment' : 'payments'} to CRA (
                {formatNoteAmount(calculatedData.notes.remittanceTotal)}){' '}
                {calculatedData.notes.remittancesExcluded === 1 ? 'is' : 'are'} excluded from expenses.
              </>
            )}
            {calculatedData && calculatedData.notes.payrollRemittancesExcluded > 0 && (
              <>
                {' '}
                {calculatedData.notes.payrollRemittancesExcluded} payroll{' '}
                {calculatedData.notes.payrollRemittancesExcluded === 1 ? 'remittance' : 'remittances'} to CRA (
                {formatNoteAmount(calculatedData.notes.payrollRemittanceTotal)}){' '}
                {calculatedData.notes.payrollRemittancesExcluded === 1 ? 'is' : 'are'} excluded because payroll already counted gross pay.
              </>
            )}
            {calculatedData && calculatedData.notes.incomeWithoutTaxRecorded > 0 && (
              <>
                {' '}
                {calculatedData.notes.incomeWithoutTaxRecorded} income{' '}
                {calculatedData.notes.incomeWithoutTaxRecorded === 1 ? 'entry has' : 'entries have'} no tax recorded and{' '}
                {calculatedData.notes.incomeWithoutTaxRecorded === 1 ? 'is' : 'are'} counted at the full amount.
              </>
            )}
          </p>
        </div>
      </div>

      {/* Date Filter Bar */}
      <section className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-4 sm:p-5 print:hidden">
        <div className="flex flex-wrap items-end gap-4">
          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-slate-600 dark:text-slate-300">Start date</Label>
            <Popover open={isStartDatePickerOpen} onOpenChange={setIsStartDatePickerOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className={cn(
                    'h-10 w-44 justify-start text-left font-normal rounded-xl border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm',
                    !dateRange?.from && 'text-slate-500 dark:text-slate-400'
                  )}
                >
                  <CalendarIcon className="mr-2 h-4 w-4 opacity-50 shrink-0" />
                  <span className="truncate">{dateRange?.from ? format(dateRange.from, 'PP') : 'Start date'}</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <CustomCalendar
                  mode="single"
                  selected={dateRange?.from}
                  onSelect={date => {
                    setDateRange(prev => ({ from: date, to: prev?.to }));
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
                    'h-10 w-44 justify-start text-left font-normal rounded-xl border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm',
                    !dateRange?.to && 'text-slate-500 dark:text-slate-400'
                  )}
                >
                  <CalendarIcon className="mr-2 h-4 w-4 opacity-50 shrink-0" />
                  <span className="truncate">{dateRange?.to ? format(dateRange.to, 'PP') : 'End date'}</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <CustomCalendar
                  mode="single"
                  selected={dateRange?.to}
                  onSelect={date => {
                    setDateRange(prev => ({ from: prev?.from, to: date }));
                    setIsEndDatePickerOpen(false);
                  }}
                  disabled={date => (dateRange?.from ? date < dateRange.from : false)}
                  initialFocus
                />
              </PopoverContent>
            </Popover>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              className="h-10 rounded-xl border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
              onClick={() => setDateRange({ from: startOfYear(new Date()), to: endOfYear(new Date()) })}
            >
              This year
            </Button>
            <Button
              variant="outline"
              className="h-10 rounded-xl border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
              onClick={() => setDateRange({ from: startOfMonth(new Date()), to: endOfMonth(new Date()) })}
            >
              This month
            </Button>
            {dateRange && (
              <Button
                variant="ghost"
                className="h-10 rounded-xl text-slate-600 dark:text-slate-300"
                onClick={() => setDateRange(undefined)}
              >
                <FilterX className="mr-1.5 h-4 w-4" />
                Clear
              </Button>
            )}
          </div>
        </div>
      </section>

      {calculatedData ? (
        <div ref={contentRef}>
          <T2125FormDisplay data={calculatedData} dateRange={dateRange} />
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 py-16 px-6 text-center shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#eef5f2] dark:bg-emerald-950/50 text-[#0c6b53] dark:text-emerald-400 mb-3">
            <FileText className="h-6 w-6" />
          </div>
          <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Select a date range to generate your income statement
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Choose a start and end date above, or pick This year or This month.
          </p>
        </div>
      )}
    </div>
  );
}
