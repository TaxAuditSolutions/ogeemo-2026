'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileSearch,
  LoaderCircle,
  Play,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { AccountingPageHeader } from '@/components/accounting/page-header';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import { generateAuditReviewSummary } from '@/app/actions/audit-actions';
import {
  analyzeBenford,
  firstDigitOf,
  firstTwoDigitsOf,
  type BenfordResult,
} from '@/lib/audit/benford';
import {
  centsOf,
  findMissingEvidence,
  findPossibleDuplicates,
  findThresholdProximity,
  isFullHundred,
  isRoundDollar,
  isWeekendPosting,
} from '@/lib/audit/companion-checks';
import {
  buildAuditDateRange,
  exclusionTotal,
  type AuditRangeSelection,
} from '@/lib/audit/dataset';
import type { AuditDatasetKind, AuditTransaction, PreparedAuditDataset } from '@/lib/audit/types';
import { parseLedgerDate } from '@/lib/ledger-date';
import { loadPreparedAuditDataset } from '@/services/audit-service';

const DATASET_LABELS: Record<AuditDatasetKind, string> = {
  journal: 'Journal entries',
  expenses: 'Expenses',
  ap: 'AP invoices / bills',
  ar: 'AR invoices',
  all: 'All transactions',
};

const CURRENCY = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' });

function formatDate(value: unknown): string {
  return parseLedgerDate(value)?.toLocaleDateString('en-CA') || 'Invalid date';
}

function ReviewListCard({
  title,
  description,
  rows,
  openDrilldown,
}: {
  title: string;
  description: string;
  rows: Array<{ label: string; count: number; records: AuditTransaction[] }>;
  openDrilldown: (title: string, records: AuditTransaction[]) => void;
}) {
  return (
    <div className="rounded-lg border p-4 space-y-2">
      <p className="font-bold">{title}</p>
      <p className="text-xs text-muted-foreground">{description}</p>
      <div className="space-y-1">
        {rows.map((row) => (
          <Button
            key={row.label}
            type="button"
            variant="ghost"
            className="h-auto w-full justify-between px-2 py-2"
            disabled={row.count === 0}
            onClick={() => openDrilldown(row.label, row.records)}
          >
            <span className="text-sm font-normal">{row.label}</span>
            <Badge variant="outline">{row.count.toLocaleString()}</Badge>
          </Button>
        ))}
      </div>
    </div>
  );
}

export function AiAuditView() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [dataset, setDataset] = useState<AuditDatasetKind>('journal');
  const [rangeSelection, setRangeSelection] = useState<AuditRangeSelection>('current_year');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [isRunning, setIsRunning] = useState(false);
  const [hasRun, setHasRun] = useState(false);
  const [rangeLabel, setRangeLabel] = useState('');
  const [prepared, setPrepared] = useState<PreparedAuditDataset | null>(null);
  const [result, setResult] = useState<BenfordResult | null>(null);
  const [drilldown, setDrilldown] = useState<{ title: string; records: AuditTransaction[] } | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showExplanation, setShowExplanation] = useState(false);
  const [aiSummary, setAiSummary] = useState('');
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);

  const duplicates = useMemo(() => findPossibleDuplicates(prepared?.transactions || []), [prepared]);
  const thresholds = useMemo(() => findThresholdProximity(prepared?.transactions || []), [prepared]);
  const weekendRecords = useMemo(() => (prepared?.transactions || []).filter(isWeekendPosting), [prepared]);
  const missingEvidence = useMemo(() => findMissingEvidence(prepared?.transactions || []), [prepared]);
  const roundDollarRecords = useMemo(() => (prepared?.transactions || []).filter(isRoundDollar), [prepared]);
  const fullHundredRecords = useMemo(() => (prepared?.transactions || []).filter(isFullHundred), [prepared]);
  const flaggedFirstTwo = useMemo(
    () => (result?.firstTwoDigits || []).filter((row) => row.flagged).sort((a, b) => Math.abs(b.zScore) - Math.abs(a.zScore)).slice(0, 5),
    [result],
  );

  const openDrilldown = (title: string, records: AuditTransaction[]) => setDrilldown({ title, records });

  const runReview = async () => {
    if (!user?.uid) return;
    const range = buildAuditDateRange(rangeSelection, { customFrom, customTo });
    if (range.from && range.to && range.from.getTime() > range.to.getTime()) {
      toast({ variant: 'destructive', title: 'The custom start date must be on or before the end date.' });
      return;
    }
    setIsRunning(true);
    setAiSummary('');
    setDrilldown(null);
    try {
      const nextPrepared = await loadPreparedAuditDataset(dataset, range, user.uid);
      setPrepared(nextPrepared);
      setRangeLabel(range.label);
      setResult(analyzeBenford(nextPrepared.transactions.map((record) => record.totalAmount)));
      setHasRun(true);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Could not run the accounting audit',
        description: error?.message || 'Please try again.',
      });
    } finally {
      setIsRunning(false);
    }
  };



  const generateSummary = async () => {
    if (!prepared || !result) return;
    setIsGeneratingAi(true);
    const response = await generateAuditReviewSummary({
      datasetLabel: DATASET_LABELS[dataset],
      dateRangeLabel: rangeLabel,
      loadedCount: prepared.loadedCount,
      analyzedCount: result.totalCount,
      excludedCount: exclusionTotal(prepared.exclusions),
      firstDigitMad: result.firstDigitMad,
      firstTwoDigitMad: result.firstTwoDigitMad,
      verdictLabel: result.verdict.label,
      flaggedFirstDigits: result.firstDigits.filter((row) => row.flagged).map((row) => row.digit),
      flaggedFirstTwoPairs: flaggedFirstTwo.map((row) => row.digit),
      possibleDuplicateGroups: duplicates.length,
      roundDollarCount: roundDollarRecords.length,
      fullHundredCount: fullHundredRecords.length,
      thresholdCounts: Object.fromEntries(thresholds.map((finding) => [String(finding.limit), finding.transactions.length])),
      weekendCount: weekendRecords.length,
      missingEvidenceCount: missingEvidence.length,
    });
    if (response.ok) setAiSummary(response.summary || '');
    else toast({ variant: 'destructive', title: 'AI summary unavailable', description: response.error });
    setIsGeneratingAi(false);
  };

  return (
    <div className="p-4 sm:p-6 space-y-6">
      <AccountingPageHeader pageTitle="Accounting Audit" />

      <Alert className="border-[#0c6b53]/20 bg-[#f6faf8] dark:bg-emerald-950/20">
        <ShieldCheck className="h-5 w-5 text-[#0c6b53] dark:text-emerald-400" />
        <AlertTitle className="text-slate-900 dark:text-slate-100">AI-assisted analytical review of your books</AlertTitle>
        <AlertDescription className="text-slate-600 dark:text-slate-400">
          CRA-inspired review techniques for spotting records worth a closer look. The results can be indicative of how an auditor might view your accounting.
        </AlertDescription>
      </Alert>

      <Card className="border-slate-200/85 dark:border-slate-800 shadow-none">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base text-slate-900 dark:text-slate-100">
            <OgeemoIcon name="accounting-audit" framed={false} className="h-6 w-6" /> Run an accounting review
          </CardTitle>
          <CardDescription>
            Choose the records and period. Only transaction totals are analyzed — invoice, cheque, and other assigned document numbers are never used as amounts.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Dataset</Label>
              <Select value={dataset} onValueChange={(value) => setDataset(value as AuditDatasetKind)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="journal">Journal entries (income + expenses)</SelectItem>
                  <SelectItem value="expenses">Expenses</SelectItem>
                  <SelectItem value="ap">AP invoices / bills</SelectItem>
                  <SelectItem value="ar">AR invoices</SelectItem>
                  <SelectItem value="all">All transactions</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Date range</Label>
              <Select value={rangeSelection} onValueChange={(value) => setRangeSelection(value as AuditRangeSelection)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="current_year">Current calendar year</SelectItem>
                  <SelectItem value="previous_year">Previous calendar year</SelectItem>
                  <SelectItem value="last_12_months">Last 12 months</SelectItem>
                  <SelectItem value="custom">Custom range</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          {rangeSelection === 'custom' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border bg-muted/20 p-4">
              <div className="space-y-2"><Label htmlFor="audit-from">From</Label><Input id="audit-from" type="date" value={customFrom} onChange={(event) => setCustomFrom(event.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="audit-to">To</Label><Input id="audit-to" type="date" value={customTo} onChange={(event) => setCustomTo(event.target.value)} /></div>
            </div>
          )}
          <Button onClick={runReview} disabled={isRunning || !user?.uid} className="bg-[#0c6b53] hover:bg-[#095542] text-white font-semibold">
            {isRunning ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <Play className="mr-2 h-4 w-4" />}
            {isRunning ? 'Analyzing records…' : 'Run Review'}
          </Button>
        </CardContent>
      </Card>

      {hasRun && prepared && result && (
        <>
      <Card className="border-slate-200/85 dark:border-slate-800 shadow-none">
        <CardHeader>
          <CardTitle className="text-base">First-two-digit review flags</CardTitle>
          <CardDescription>First-two-digit results are the most useful drill-down for the Benford pattern.</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {flaggedFirstTwo.length > 0 ? (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="py-2">Pair</th>
                  <th>Count</th>
                  <th>Actual %</th>
                  <th>Expected %</th>
                  <th>Z-score</th>
                  <th>Review</th>
                </tr>
              </thead>
              <tbody>
                {flaggedFirstTwo.map((row) => (
                  <tr key={row.digit} className="border-b last:border-0">
                    <td className="py-2 font-mono tabular-nums">
                      <Button
                        variant="link"
                        className="h-auto p-0 font-bold"
                        onClick={() => openDrilldown(
                          `Amounts beginning with ${row.digit}`,
                          prepared.transactions.filter((record) => firstTwoDigitsOf(record.totalAmount) === Number(row.digit)),
                        )}
                      >
                        {row.digit}
                      </Button>
                    </td>
                    <td className="font-mono tabular-nums">{row.count}</td>
                    <td className="font-mono tabular-nums">{(row.actualProportion * 100).toFixed(2)}%</td>
                    <td className="font-mono tabular-nums">{(row.expectedProportion * 100).toFixed(2)}%</td>
                    <td className="font-mono tabular-nums">{row.zScore.toFixed(2)}</td>
                    <td><Badge variant="outline" className="border-amber-400 text-amber-800 dark:text-amber-300">Review</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-sm text-muted-foreground">No first-two-digit pairs exceeded the |z| &gt; 1.96 review threshold.</p>
          )}
        </CardContent>
      </Card>

      {showAdvanced && (
        <Card>
          <CardHeader>
            <CardTitle>Advanced tests and limits</CardTitle>
            <CardDescription>Secondary diagnostic information. MAD remains the headline conformity measure.</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
            <div className="rounded-lg border p-4">
              <p className="text-muted-foreground">First-two-digit MAD</p>
              <p className="font-bold">{result.firstTwoDigitMad.toFixed(5)}</p>
            </div>
            <div className="rounded-lg border p-4">
              <p className="text-muted-foreground">First-digit chi-square</p>
              <p className="font-bold">{result.firstDigitChiSquare.toFixed(2)} (df 8)</p>
            </div>
            <div className="rounded-lg border p-4">
              <p className="text-muted-foreground">Second-digit test</p>
              <p className="font-bold">Coming soon</p>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="flex justify-end">
        <Button variant="ghost" size="sm" onClick={() => setShowAdvanced((current) => !current)}>
          {showAdvanced ? 'Hide' : '+'} Advanced Tests &amp; Limits
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Exceptions &amp; companion checks</CardTitle>
          <CardDescription>Review flags for evidence and unusual patterns; these are not confirmed errors.</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <ReviewListCard title="Possible duplicate payments" description="Same vendor and amount within 30 days" rows={duplicates.map((group) => ({
            label: `${group.company}: ${CURRENCY.format(group.cents / 100)}`,
            count: group.transactions.length,
            records: group.transactions,
          }))} openDrilldown={openDrilldown} />
          <ReviewListCard title="Round-dollar and full-hundred amounts" description="Exact dollars and exact hundreds" rows={[
            { label: 'Round-dollar amounts', count: roundDollarRecords.length, records: roundDollarRecords },
            { label: 'Exact hundreds', count: fullHundredRecords.length, records: fullHundredRecords },
          ]} openDrilldown={openDrilldown} />
          <ReviewListCard title="Just below approval thresholds" description="Top 5% below $500, $1,000, and $5,000" rows={thresholds.map((finding) => ({
            label: `Below ${CURRENCY.format(finding.limit)}`,
            count: finding.transactions.length,
            records: finding.transactions,
          }))} openDrilldown={openDrilldown} />
          <ReviewListCard title="Weekend postings" description="Entries dated Saturday or Sunday" rows={[{
            label: 'Weekend entries',
            count: weekendRecords.length,
            records: weekendRecords,
          }]} openDrilldown={openDrilldown} />
          <ReviewListCard title="Missing expense evidence" description="Expense or bill with no linked receipt/document" rows={[{
            label: 'Missing supporting evidence',
            count: missingEvidence.length,
            records: missingEvidence,
          }]} openDrilldown={openDrilldown} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <button type="button" className="flex w-full items-center justify-between text-left" onClick={() => setShowExplanation((current) => !current)}>
            <CardTitle>How to read this</CardTitle>
            <Badge variant="outline">{showExplanation ? 'Hide' : 'Show'}</Badge>
          </button>
        </CardHeader>
        {showExplanation && (
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>Benford&apos;s Law describes how naturally occurring amounts often have a leading digit pattern: about 30.1% begin with 1, 17.6% with 2, and progressively fewer begin with larger digits.</p>
            <p>This is an analytical review tool, not a compliance conclusion or evidence of wrongdoing. A deviation is a reason to inspect the underlying records, not proof that any transaction is improper.</p>
            <p>Common innocent causes include fixed or psychological pricing such as $99.99, rent and other fixed costs, approval limits, assigned or capped amounts, and small datasets. Cash thresholds, tax categories, currency rounding, and business-specific practices can also affect the pattern.</p>
          </CardContent>
        )}
      </Card>

      {drilldown && (
        <Card>
          <CardHeader>
            <div className="flex items-start justify-between gap-4">
              <div>
                <CardTitle>{drilldown.title}</CardTitle>
                <CardDescription>{drilldown.records.length.toLocaleString()} matching transactions</CardDescription>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setDrilldown(null)}>Close</Button>
            </div>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="py-2">Date</th>
                  <th>Vendor / client / company</th>
                  <th>Description</th>
                  <th>Amount</th>
                  <th>Source</th>
                </tr>
              </thead>
              <tbody>
                {drilldown.records.slice(0, 200).map((record) => (
                  <tr key={`${record.sourceCollection}:${record.sourceId}`} className="border-b last:border-0">
                    <td className="py-2 whitespace-nowrap">{formatDate(record.date)}</td>
                    <td>{record.company}</td>
                    <td>{record.description}</td>
                    <td className="font-medium whitespace-nowrap">{CURRENCY.format(record.totalAmount)}</td>
                    <td>
                      {record.documentUrl ? (
                        <Link href={record.documentUrl} target="_blank" className="inline-flex items-center gap-1 text-primary underline">
                          {record.documentNumber || 'Document'} <ExternalLink className="h-3 w-3" />
                        </Link>
                      ) : (
                        <Link href={record.sourceHref} className="inline-flex items-center gap-1 text-primary underline">
                          {record.documentNumber || 'Open source'} <ExternalLink className="h-3 w-3" />
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {drilldown.records.length > 200 && (
              <p className="pt-3 text-xs text-muted-foreground">
                Showing the first 200 of {drilldown.records.length.toLocaleString()} matching transactions. The full set was used in the analysis.
              </p>
            )}
          </CardContent>
        </Card>
      )}
        </>
      )}

      {hasRun && prepared && result && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Dataset</p><p className="font-bold">{DATASET_LABELS[dataset]}</p></CardContent></Card>
            <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Loaded records</p><p className="text-2xl font-bold">{prepared.loadedCount.toLocaleString()}</p></CardContent></Card>
            <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Analyzed amounts</p><p className="text-2xl font-bold">{result.totalCount.toLocaleString()}</p></CardContent></Card>
            <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Excluded</p><p className="text-2xl font-bold">{exclusionTotal(prepared.exclusions).toLocaleString()}</p></CardContent></Card>
          </div>
          <p className="text-xs text-muted-foreground">
            {rangeLabel}. Exclusions: {Object.entries(prepared.exclusions).filter(([, count]) => count > 0).map(([key, count]) => `${key.replace(/([A-Z])/g, ' $1').toLowerCase()} ${count}`).join(' • ') || 'none'}.
          </p>

          {result.totalCount < 50 ? (
            <Alert className="border-amber-300 bg-amber-50 text-amber-950">
              <AlertTriangle className="h-5 w-5" />
              <AlertTitle>Not enough records for a meaningful Benford chart</AlertTitle>
              <AlertDescription>
                Benford analysis needs at least ~300 transactions to be meaningful. You have {result.totalCount}. Add more records or broaden the dataset/date range; the chart is suppressed below 50 records.
              </AlertDescription>
            </Alert>
          ) : (
            <div className={result.totalCount < 300 ? 'space-y-6 opacity-70' : 'space-y-6'}>
              {result.totalCount < 300 && (
                <Alert className="border-amber-300 bg-amber-50 text-amber-950">
                  <AlertTriangle className="h-5 w-5" />
                  <AlertTitle>Small dataset — indicative only</AlertTitle>
                  <AlertDescription>
                    Benford analysis needs at least ~300 transactions to be meaningful. You have {result.totalCount}. Results below are indicative only.
                  </AlertDescription>
                </Alert>
              )}

              <Card className={result.verdict.level === 'close' || result.verdict.level === 'acceptable' ? 'border-emerald-300 bg-emerald-50' : 'border-amber-300 bg-amber-50'}>
                <CardContent className="p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">First-digit MAD verdict</p>
                    <h2 className="text-2xl font-bold">{result.verdict.label}</h2>
                    <p className="text-sm text-muted-foreground">Mean Absolute Deviation: {result.firstDigitMad.toFixed(5)}. A review flag, not proof of wrongdoing.</p>
                  </div>
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div><span className="text-muted-foreground">First-two MAD</span><p className="font-bold">{result.firstTwoDigitMad.toFixed(5)}</p></div>
                    <div><span className="text-muted-foreground">Chi-square (secondary)</span><p className="font-bold">{result.firstDigitChiSquare.toFixed(2)}</p></div>
                  </div>
                </CardContent>
              </Card>

              <div className="flex flex-wrap items-center gap-3">
                <Button variant="outline" onClick={generateSummary} disabled={isGeneratingAi}>
                  {isGeneratingAi ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4 text-primary" />}
                  {isGeneratingAi ? 'Generating…' : 'Generate AI Review Summary'}
                </Button>
                <span className="text-xs text-muted-foreground">Uses aggregate findings only; no ledger rows are sent for commentary.</span>
              </div>
              {aiSummary && (
                <Card className="border-primary/20 bg-primary/5">
                  <CardHeader><CardTitle className="text-lg">AI review summary</CardTitle></CardHeader>
                  <CardContent><p className="whitespace-pre-wrap text-sm leading-relaxed">{aiSummary}</p></CardContent>
                </Card>
              )}


              <Card>
                <CardHeader>
                  <CardTitle>First-digit distribution — expected vs actual</CardTitle>
                  <CardDescription>About 30.1% of amounts naturally begin with 1 under Benford&apos;s Law. The table below is the text equivalent of this chart.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {result.firstDigits.map((row) => {
                    const max = Math.max(0.35, row.actualProportion, row.expectedProportion);
                    return (
                      <div key={row.digit} className="grid grid-cols-[24px_1fr] gap-3 items-center text-xs">
                        <span className="font-bold">{row.digit}</span>
                        <div className="space-y-1">
                          <div className="h-2 rounded bg-primary/15 overflow-hidden" aria-label={`Expected ${(row.expectedProportion * 100).toFixed(1)} percent`}>
                            <div className="h-full bg-primary/40" style={{ width: `${(row.expectedProportion / max) * 100}%` }} />
                          </div>
                          <div className="h-2 rounded bg-emerald-100 overflow-hidden" aria-label={`Actual ${(row.actualProportion * 100).toFixed(1)} percent`}>
                            <div className="h-full bg-emerald-600" style={{ width: `${(row.actualProportion / max) * 100}%` }} />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  <div className="flex gap-4 text-xs text-muted-foreground"><span className="flex items-center gap-1"><span className="h-2 w-4 bg-primary/40" /> Expected</span><span className="flex items-center gap-1"><span className="h-2 w-4 bg-emerald-600" /> Actual</span></div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader><CardTitle>First-digit results and z-scores</CardTitle><CardDescription>Click a digit to review the matching transactions. Rows with |z| &gt; 1.96 are flagged.</CardDescription></CardHeader>
                <CardContent className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2">Digit</th><th>Count</th><th>Actual %</th><th>Expected %</th><th>Difference</th><th>Z-score</th><th>Review</th></tr></thead>
                    <tbody>
                      {result.firstDigits.map((row) => (
                        <tr key={row.digit} className="border-b last:border-0 hover:bg-muted/20">
                          <td className="py-2"><Button variant="link" className="h-auto p-0 font-bold" onClick={() => openDrilldown(`Amounts beginning with ${row.digit}`, prepared.transactions.filter((record) => firstDigitOf(record.totalAmount) === Number(row.digit)))}>{row.digit}</Button></td>
                          <td>{row.count}</td>
                          <td>{(row.actualProportion * 100).toFixed(2)}%</td>
                          <td>{(row.expectedProportion * 100).toFixed(2)}%</td>
                          <td>{(row.difference * 100).toFixed(2)}%</td>
                          <td>{row.zScore.toFixed(2)}</td>
                          <td>{row.flagged ? <Badge variant="outline" className="border-amber-400 text-amber-800">Review</Badge> : <span className="text-muted-foreground">—</span>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            </div>
          )}
          </>
      )}
    </div>
  );
}

