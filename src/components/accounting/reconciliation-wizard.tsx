'use client';

import React, { useState, useMemo, useRef, useCallback } from 'react';
import Link from 'next/link';
import { 
    Dialog, 
    DialogContent, 
    DialogHeader, 
    DialogTitle, 
    DialogDescription, 
    DialogFooter 
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { 
    Upload, 
    CheckCircle2, 
    AlertCircle, 
    LoaderCircle, 
    GitMerge, 
    Landmark, 
    ArrowRight,
    ShieldCheck,
    XCircle,
    Info,
    PlusCircle,
    FileSpreadsheet,
    Clock,
    FileDigit,
    Search,
    X,
    TrendingUp,
    TrendingDown,
    Save,
    ChevronsUpDown,
    Check,
    Plus,
    BookOpen,
    Zap,
    AlertTriangle,
    Ban,
    Filter,
    RefreshCw,
    Activity,
    ArrowUpZA,
    ArrowDownAZ,
    ArrowUpDown,
    ScanSearch,
    Calendar as CalendarIcon,
    FilterX,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { 
    reconcileLedgerEntry,
    getInternalAccounts,
    type InternalAccount,
    reconcileInvoicePayment,
    reconcileBillPayment,
    addIncomeTransaction,
    addExpenseTransaction,
    type IncomeTransaction, 
    type ExpenseTransaction, 
    type Invoice,
    type PayableBill,
    type Company,
    type IncomeCategory,
    type ExpenseCategory,
    type TaxType
} from '@/core/accounting-service';
import { format, isValid, parse } from 'date-fns';
import { matchBankTransactions } from '@/lib/bank-reconcile';
import { accountsForStatement, chooseStatementAccount } from '@/lib/reconcile-account';
import { parseBankCsv } from '@/lib/bank-csv';
import { isLedgerDateInRange, todayDateKey } from '@/lib/ledger-date';
import { invoiceBalance } from '@/lib/invoice-status';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { 
    Table, 
    TableBody, 
    TableCell, 
    TableHead, 
    TableHeader, 
    TableRow,
    TableFooter
} from '@/components/ui/table';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { cn, formatCurrency } from '@/lib/utils';
import { useAuth } from '@/context/auth-context';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { CustomCalendar } from '@/components/ui/custom-calendar';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Separator } from '@/components/ui/separator';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface BankTransaction {
    id: string;
    date: string;
    name: string;
    memo: string;
    amount: number;
    status: 'unreconciled' | 'reconciled' | 'orphan';
}

interface ReconciliationNode {
    bank: BankTransaction;
    matchStatus: 'perfect' | 'drift' | 'unmatched' | 'duplicate';
    matchedLedgerNode?: any;
    driftDays?: number;
    recommendation: string;
}

interface ReconciliationWizardProps {
    isOpen: boolean;
    onOpenChange: (open: boolean) => void;
    incomeLedger: IncomeTransaction[];
    expenseLedger: ExpenseTransaction[];
    invoices: Invoice[];
    payableBills: PayableBill[];
    incomeCategories: IncomeCategory[];
    expenseCategories: ExpenseCategory[];
    companies: Company[];
    onSuccess: () => void;
    initialAccountId?: string;
}

const normalizeDate = (dateStr: string): string => {
    if (!dateStr) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
    const formats = ['M/d/yyyy', 'MM/dd/yyyy', 'd/M/yyyy', 'dd/MM/yyyy', 'yyyy/MM/dd', 'MMM d, yyyy'];
    for (const f of formats) {
        try {
            const parsed = parse(dateStr, f, new Date());
            if (isValid(parsed)) return format(parsed, 'yyyy-MM-dd');
        } catch (e) {}
    }
    const dObj = new Date(dateStr);
    return isValid(dObj) ? format(dObj, 'yyyy-MM-dd') : dateStr;
};

export function ReconciliationWizard({ 
    isOpen, 
    onOpenChange, 
    incomeLedger, 
    expenseLedger,
    invoices,
    payableBills,
    incomeCategories,
    expenseCategories,
    companies,
    onSuccess,
    initialAccountId,
}: ReconciliationWizardProps) {
    const [step, setStep] = useState<'upload' | 'ledger'>('upload');
    const [isProcessing, setIsProcessing] = useState(false);
    const [bankTransactions, setBankTransactions] = useState<BankTransaction[]>([]);
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [searchQuery, setSearchQuery] = useState('');
    
    // Filter State (Snag resolution)
    const [startDate, setStartDate] = useState<Date | undefined>(undefined);
    const [endDate, setEndDate] = useState<Date | undefined>(undefined);
    const [isStartFilterOpen, setIsStartFilterOpen] = useState(false);
    const [isEndFilterOpen, setIsEndFilterOpen] = useState(false);

    const { toast } = useToast();
    const { user } = useAuth();
    const fileInputRef = useRef<HTMLInputElement>(null);

    // The account this statement is for. Entries are recorded against it, not a generic "Bank Account".
    const [accounts, setAccounts] = useState<InternalAccount[]>([]);
    const [accountsLoaded, setAccountsLoaded] = useState(false);
    const [statementAccountId, setStatementAccountId] = useState(initialAccountId || '');
    const statementAccounts = useMemo(() => accountsForStatement(accounts), [accounts]);

    React.useEffect(() => {
        if (!isOpen || !user) return;
        let cancelled = false;
        getInternalAccounts(user.uid)
            .then((list) => {
                if (cancelled) return;
                setAccounts(list);
                const usable = accountsForStatement(list);
                // Prefer initialAccountId if provided and valid; otherwise keep current or auto-pick single account.
                setStatementAccountId((current) => {
                    if (initialAccountId && usable.some((a) => a.id === initialAccountId)) {
                        return initialAccountId;
                    }
                    if (current && usable.some((a) => a.id === current)) {
                        return current;
                    }
                    return usable.length === 1 ? usable[0].id : '';
                });
            })
            .catch((error: any) => toast({ variant: 'destructive', title: 'Could not load accounts', description: error?.message || 'Try again.' }))
            .finally(() => { if (!cancelled) setAccountsLoaded(true); });
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, user, initialAccountId]);

    const reconciliationNodes = useMemo((): ReconciliationNode[] => {
        if (bankTransactions.length === 0) return [];

        // Everything the books hold that a bank row could settle, with the direction of the money.
        // Unpaid invoices are matched on what is still owed; bills on their full amount.
        const allRegistry = [
            ...incomeLedger.map(i => ({ ...i, type: 'income' as const, matchType: 'ledger' as const })),
            ...expenseLedger.map(e => ({ ...e, type: 'expense' as const, matchType: 'ledger' as const })),
            ...invoices.map(inv => ({
                ...inv,
                type: 'income' as const,
                matchType: 'invoice' as const,
                totalAmount: invoiceBalance(inv.originalAmount, inv.amountPaid),
                company: inv.companyName,
                date: todayDateKey(new Date(inv.invoiceDate)),
            })),
            ...payableBills.map(bill => ({
                ...bill,
                type: 'expense' as const,
                matchType: 'bill' as const,
                company: bill.vendor,
                date: bill.dueDate,
            })),
        ];

        const matches = matchBankTransactions(
            bankTransactions.map(bt => ({ id: bt.id, date: normalizeDate(bt.date), amount: bt.amount })),
            allRegistry.map(entry => ({
                id: entry.id,
                date: entry.date,
                amount: entry.totalAmount,
                direction: entry.type === 'income' ? 'in' as const : 'out' as const,
                isReconciled: 'isReconciled' in entry ? !!entry.isReconciled : false,
                bankReferenceId: 'bankReferenceId' in entry ? entry.bankReferenceId : undefined,
            }))
        );
        const registryById = new Map(allRegistry.map(entry => [entry.id, entry]));

        return bankTransactions.map((bt, index) => {
            const match = matches[index];
            if (match.status === 'duplicate') {
                return { bank: bt, matchStatus: 'duplicate' as const, recommendation: 'Already Reconciled' };
            }
            if (match.status === 'perfect' || match.status === 'drift') {
                return {
                    bank: bt,
                    matchStatus: match.status,
                    matchedLedgerNode: registryById.get(match.registryId as string),
                    driftDays: match.driftDays,
                    recommendation: match.status === 'perfect' ? 'Verify Match' : 'Verify Drift',
                };
            }
            return { bank: bt, matchStatus: 'unmatched' as const, recommendation: 'Create Entry' };
        });
    }, [bankTransactions, incomeLedger, expenseLedger, invoices, payableBills]);

    const filteredNodes = useMemo(() => {
        let list = reconciliationNodes;

        if (searchQuery.trim()) {
            const term = searchQuery.toLowerCase();
            list = list.filter(node => 
                node.bank.name.toLowerCase().includes(term) || 
                node.bank.memo.toLowerCase().includes(term) ||
                node.bank.amount.toString().includes(term)
            );
        }

        if (startDate || endDate) {
            list = list.filter(node => {
                // Local-day comparison, both ends included (see lib/ledger-date).
                return isLedgerDateInRange(normalizeDate(node.bank.date), startDate, endDate);
            });
        }

        return list;
    }, [reconciliationNodes, searchQuery, startDate, endDate]);

    const stats = useMemo(() => {
        const total = reconciliationNodes.length;
        const matched = reconciliationNodes.filter(n => n.matchStatus === 'perfect' || n.matchStatus === 'drift').length;
        
        const debits = reconciliationNodes.filter(n => n.bank.amount < 0).reduce((sum, n) => sum + n.bank.amount, 0);
        const credits = reconciliationNodes.filter(n => n.bank.amount > 0).reduce((sum, n) => sum + n.bank.amount, 0);
        const net = credits + debits;

        return { total, matched, totalDebits: Math.abs(debits), totalCredits: credits, netActivity: net };
    }, [reconciliationNodes]);

    const handleCsvUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        setIsProcessing(true);
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const text = e.target?.result as string;
                // Rows with a bad date or amount are reported, never imported as $0 or on a wrong day,
                // and each row's id comes from its content so the same statement can be re-uploaded safely.
                const parsed = parseBankCsv(text);
                if (parsed.rows.length === 0) {
                    throw new Error(parsed.skipped.length > 0
                        ? `No usable rows. First problem: line ${parsed.skipped[0].line}: ${parsed.skipped[0].reason}.`
                        : 'CSV invalid format: no transactions found.');
                }

                const newTxns: BankTransaction[] = parsed.rows.map(row => ({
                    id: row.id,
                    date: row.date,
                    name: row.name,
                    memo: row.memo,
                    amount: row.amount,
                    status: 'unreconciled' as const,
                }));

                setBankTransactions(newTxns);
                setStep('ledger');
                const notes: string[] = [];
                if (parsed.skipped.length > 0) notes.push(`${parsed.skipped.length} row${parsed.skipped.length === 1 ? '' : 's'} skipped (first: line ${parsed.skipped[0].line}, ${parsed.skipped[0].reason})`);
                if (parsed.ambiguousDates > 0) notes.push(`${parsed.ambiguousDates} date${parsed.ambiguousDates === 1 ? ' is' : 's are'} ambiguous and read as month/day`);
                toast({
                    title: 'Statement Ingested',
                    description: `Discovered ${newTxns.length} bank transactions.${notes.length ? ' ' + notes.join('; ') + '.' : ''}`,
                });
            } catch (error: any) {
                toast({ variant: 'destructive', title: 'Ingestion Error', description: error.message });
            } finally {
                setIsProcessing(false);
            }
        };
        reader.readAsText(file);
    };

    const handleBulkVerify = async () => {
        if (!user || selectedIds.length === 0) return;
        const chosen = chooseStatementAccount(accounts, statementAccountId);
        if (!chosen.account) {
            toast({ variant: 'destructive', title: 'Account needed', description: chosen.error });
            return;
        }
        const statementAccountName = chosen.account.name;
        const doneIds: string[] = [];
        setIsProcessing(true);
        try {
            const nodesToVerify = reconciliationNodes.filter(n => 
                selectedIds.includes(n.bank.id) && 
                (n.matchStatus === 'perfect' || n.matchStatus === 'drift') &&
                n.bank.status !== 'reconciled'
            );

            if (nodesToVerify.length === 0) {
                toast({ variant: 'destructive', title: 'Invalid Selection', description: 'Selected items must have a registry match to verify.' });
                setIsProcessing(false);
                return;
            }

            // Rows already written are remembered, so if a later row fails they are still shown as done
            // here and are not posted a second time when the user tries again.
            const issuedReceipts: string[] = [];
            for (const node of nodesToVerify) {
                const match = node.matchedLedgerNode;
                if (!match) continue;
                if (match.matchType === 'ledger') {
                    await reconcileLedgerEntry(match.id, match.type, node.bank.id, statementAccountName);
                } else if (match.matchType === 'invoice') {
                    const receiptNumber = await reconcileInvoicePayment(user.uid, match.id, Math.abs(node.bank.amount), normalizeDate(node.bank.date), node.bank.id, statementAccountName);
                    if (receiptNumber) issuedReceipts.push(receiptNumber);
                } else if (match.matchType === 'bill') {
                    await reconcileBillPayment(user.uid, match.id, normalizeDate(node.bank.date), node.bank.id, statementAccountName);
                }
                doneIds.push(node.bank.id);
            }

            setBankTransactions(prev => prev.map(tx => selectedIds.includes(tx.id) ? { ...tx, status: 'reconciled' } : tx));
            setSelectedIds([]);
            toast({
                title: 'Verification Complete',
                description: `${nodesToVerify.length} nodes achieved parity.${issuedReceipts.length ? ` Receipts issued: ${issuedReceipts.slice(0, 5).join(', ')}${issuedReceipts.length > 5 ? '…' : ''}` : ''}`,
            });
            onSuccess();
        } catch (error: any) {
            if (doneIds.length > 0) {
                setBankTransactions(prev => prev.map(tx => doneIds.includes(tx.id) ? { ...tx, status: 'reconciled' } : tx));
                onSuccess();
            }
            toast({
                variant: 'destructive',
                title: 'Verification Failed',
                description: `${error.message}${doneIds.length > 0 ? ` ${doneIds.length} earlier row${doneIds.length === 1 ? ' was' : 's were'} already saved and marked reconciled.` : ''}`,
            });
        } finally {
            setIsProcessing(false);
        }
    };

    const handleBulkAutoIngest = async () => {
        if (!user || selectedIds.length === 0) return;
        // Rows already written stay marked done even if a later row fails, so a retry never posts them twice.
        const chosen = chooseStatementAccount(accounts, statementAccountId);
        if (!chosen.account) {
            toast({ variant: 'destructive', title: 'Account needed', description: chosen.error });
            return;
        }
        const statementAccountName = chosen.account.name;

        const doneIds: string[] = [];
        setIsProcessing(true);
        try {
            const nodesToIngest = reconciliationNodes.filter(n => 
                selectedIds.includes(n.bank.id) && 
                n.matchStatus === 'unmatched' &&
                n.bank.status !== 'reconciled'
            );

            if (nodesToIngest.length === 0) {
                toast({ variant: 'destructive', title: 'Invalid Selection', description: 'Selected items must be unmatched to auto-ingest.' });
                setIsProcessing(false);
                return;
            }

            for (const node of nodesToIngest) {
                const bt = node.bank;
                const isIncome = bt.amount > 0;
                const absAmount = Math.abs(bt.amount);
                
                let categoryId = "";
                if (isIncome) {
                    const defaultIncome = incomeCategories.find(c => c.categoryNumber === "Part 3A" || c.name.toLowerCase().includes("sales")) || incomeCategories[0];
                    categoryId = defaultIncome?.categoryNumber || defaultIncome?.id || "Part 3A";
                } else {
                    const defaultExpense = expenseCategories.find(c => c.categoryNumber === "9270" || c.name.toLowerCase().includes("other")) || expenseCategories[0];
                    categoryId = defaultExpense?.categoryNumber || defaultExpense?.id || "9270";
                }

                const baseData = {
                    date: normalizeDate(bt.date),
                    company: bt.name,
                    description: `Bank Ingested: ${bt.memo || bt.name}`,
                    totalAmount: absAmount,
                    preTaxAmount: absAmount,
                    taxAmount: 0,
                    taxRate: 0,
                    explanation: "Automated verification from statement ingestion hub.",
                    type: 'business' as const,
                    paymentMethod: 'Bank Transfer',
                    isReconciled: true,
                    bankReferenceId: bt.id,
                    userId: user.uid,
                };

                if (isIncome) {
                    await addIncomeTransaction({ ...baseData, incomeCategory: categoryId, depositedTo: statementAccountName } as any);
                    doneIds.push(bt.id);
                } else {
                    await addExpenseTransaction({ ...baseData, category: categoryId, paidFrom: statementAccountName } as any);
                    doneIds.push(bt.id);
                }
            }

            setBankTransactions(prev => prev.map(tx => selectedIds.includes(tx.id) ? { ...tx, status: 'reconciled' } : tx));
            setSelectedIds([]);
            toast({ title: 'Ingestion Successful', description: `${nodesToIngest.length} new transactions committed to General Ledger.` });
            onSuccess();
        } catch (error: any) {
            if (doneIds.length > 0) {
                setBankTransactions(prev => prev.map(tx => doneIds.includes(tx.id) ? { ...tx, status: 'reconciled' } : tx));
                onSuccess();
            }
            toast({
                variant: 'destructive',
                title: 'Ingestion Failed',
                description: `${error.message}${doneIds.length > 0 ? ` ${doneIds.length} earlier row${doneIds.length === 1 ? ' was' : 's were'} already saved and marked reconciled.` : ''}`,
            });
        } finally {
            setIsProcessing(false);
        }
    };

    const handleFlagAsOrphan = () => {
        setBankTransactions(prev => prev.map(tx => selectedIds.includes(tx.id) ? { ...tx, status: 'orphan' } : tx));
        setSelectedIds([]);
        toast({ title: 'Records Flagged', description: 'Selected items marked as Orphan / Duplicate.' });
    };

    const handleToggleSelect = (id: string) => {
        setSelectedIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
    };

    const resetWizard = () => {
        setStep('upload');
        setBankTransactions([]);
        setSelectedIds([]);
        setStartDate(undefined);
        setEndDate(undefined);
    };

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-none w-screen h-screen flex flex-col p-0 rounded-none overflow-hidden text-black bg-background">
                <DialogHeader className="p-6 bg-primary/5 border-b shrink-0">
                    <div className="flex items-center gap-3 text-primary mb-1">
                        <GitMerge className="h-8 w-8" />
                        <div>
                            <DialogTitle className="text-3xl font-headline uppercase tracking-tight">Financial Ingestion Hub</DialogTitle>
                            <DialogDescription className="text-base font-medium">Unified Transaction Reconciliation Ledger</DialogDescription>
                        </div>
                    </div>
                </DialogHeader>

                <div className="flex-1 flex flex-col overflow-hidden bg-white">
                    {step === 'upload' ? (
                        <div className="flex-1 flex flex-col items-center justify-center p-12 space-y-10">
                            <div className="w-32 h-32 rounded-full bg-primary/10 flex items-center justify-center text-primary border-4 border-primary/20">
                                <Upload className="h-14 w-14" />
                            </div>
                            <div className="text-center space-y-4 max-w-2xl">
                                <h3 className="text-4xl font-bold font-headline tracking-tight text-slate-900 uppercase">Commence Ingestion</h3>
                                <p className="text-muted-foreground text-xl leading-relaxed">
                                    Ingest a bank statement (CSV) to achieve professional parity between your bank activity and ledger entries.
                                </p>
                            </div>
                            <div className="w-full max-w-md space-y-2 text-left">
                                <Label className="text-xs uppercase font-bold text-muted-foreground tracking-widest">Which account is this statement for?</Label>
                                {accountsLoaded && statementAccounts.length === 0 ? (
                                    <p className="text-sm text-destructive">
                                        You have no business accounts yet. <Link href="/accounting/bank-statements" className="underline font-semibold">Add one in Bank Statements</Link>, then come back.
                                    </p>
                                ) : (
                                    <Select value={statementAccountId} onValueChange={setStatementAccountId}>
                                        <SelectTrigger className="h-12 text-base bg-white">
                                            <SelectValue placeholder={accountsLoaded ? 'Choose an account...' : 'Loading accounts...'} />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {statementAccounts.map((account) => (
                                                <SelectItem key={account.id} value={account.id}>{account.name}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                )}
                                <p className="text-xs text-muted-foreground">Entries confirmed or created from this statement are recorded against this account, so your cash balance stays right.</p>
                            </div>
                            <Button size="lg" className="h-20 px-20 text-2xl font-bold shadow-2xl rounded-2xl" disabled={isProcessing || !statementAccountId} onClick={() => fileInputRef.current?.click()}>
                                {isProcessing ? <LoaderCircle className="mr-3 h-8 w-8 animate-spin" /> : <FileSpreadsheet className="mr-3 h-8 w-8" />}
                                Select Statement File
                            </Button>
                            <input type="file" ref={fileInputRef} className="hidden" accept=".csv" onChange={handleCsvUpload} />
                        </div>
                    ) : (
                        <div className="flex-1 flex flex-col overflow-hidden">
                            <div className="bg-muted/30 border-b p-4 px-8 space-y-4">
                                <div className="flex flex-col md:flex-row items-center justify-between gap-4">
                                    <div className="grid grid-cols-3 gap-3 flex-1 max-w-2xl">
                                        <Card className="bg-red-50/50 border-red-100 py-2 px-4 border-2 shadow-none">
                                            <p className="text-[9px] uppercase font-bold text-red-600 tracking-widest mb-0.5 flex items-center gap-1">
                                                <TrendingDown className="h-3 w-3" /> Debits
                                            </p>
                                            <p className="font-mono font-bold text-red-600 text-lg">({formatCurrency(stats.totalDebits)})</p>
                                        </Card>
                                        <Card className="bg-green-50/50 border-green-100 py-2 px-4 border-2 shadow-none">
                                            <p className="text-[9px] uppercase font-bold text-green-600 tracking-widest mb-0.5 flex items-center gap-1">
                                                <TrendingUp className="h-3 w-3" /> Total Credits
                                            </p>
                                            <p className="font-mono font-bold text-green-600 text-lg">{formatCurrency(stats.totalCredits)}</p>
                                        </Card>
                                        <Card className="bg-primary/5 border-primary/10 py-2 px-4 border-2 shadow-none">
                                            <p className="text-[9px] uppercase font-bold text-primary tracking-widest mb-0.5 flex items-center gap-1">
                                                <Activity className="h-3 w-3" /> Net Impact
                                            </p>
                                            <p className={cn("font-mono font-bold text-lg", stats.netActivity >= 0 ? "text-primary" : "text-destructive")}>
                                                {formatCurrency(stats.netActivity)}
                                            </p>
                                        </Card>
                                    </div>

                                    <div className="flex items-center gap-6">
                                        <div className="flex flex-col text-right">
                                            <span className="text-[10px] uppercase font-black text-muted-foreground tracking-widest">Match Parity</span>
                                            <span className="text-xl font-bold text-primary">{stats.matched} / {stats.total} Verified</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="flex flex-col md:flex-row items-end justify-center gap-6 pt-2">
                                    <div className="flex-1 max-w-sm space-y-1">
                                        <Label className="text-[10px] uppercase font-bold text-muted-foreground tracking-widest ml-1">Search Terminal</Label>
                                        <div className="relative">
                                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                            <Input 
                                                placeholder="Search ingested activity..." 
                                                className="h-10 pl-9 bg-white"
                                                value={searchQuery}
                                                onChange={e => setSearchQuery(e.target.value)}
                                            />
                                        </div>
                                    </div>

                                    <div className="flex flex-col items-center space-y-1">
                                        <Label className="text-[10px] uppercase font-bold text-muted-foreground tracking-widest">Start Date</Label>
                                        <Popover open={isStartFilterOpen} onOpenChange={setIsStartFilterOpen}>
                                            <PopoverTrigger asChild>
                                                <Button variant="outline" className={cn("w-40 justify-start text-left font-normal px-3 h-10 text-xs bg-white", !startDate && "text-muted-foreground")}>
                                                    <CalendarIcon className="mr-2 h-3 w-3 opacity-50" />
                                                    {startDate ? format(startDate, "PP") : <span>Beginning</span>}
                                                </Button>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-auto p-0" align="start">
                                                <CustomCalendar mode="single" selected={startDate} onSelect={(d) => { if(d) { setStartDate(d); setIsStartFilterOpen(false); } }} initialFocus />
                                            </PopoverContent>
                                        </Popover>
                                    </div>

                                    <div className="flex flex-col items-center space-y-1">
                                        <Label className="text-[10px] uppercase font-bold text-muted-foreground tracking-widest">End Date</Label>
                                        <Popover open={isEndFilterOpen} onOpenChange={setIsEndFilterOpen}>
                                            <PopoverTrigger asChild>
                                                <Button variant="outline" className={cn("w-40 justify-start text-left font-normal px-3 h-10 text-xs bg-white", !endDate && "text-muted-foreground")} disabled={!startDate}>
                                                    <CalendarIcon className="mr-2 h-3 w-3 opacity-50" />
                                                    {endDate ? format(endDate, "PP") : <span>End</span>}
                                                </Button>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-auto p-0" align="start">
                                                <CustomCalendar mode="single" selected={endDate} onSelect={(d) => { if(d) { setEndDate(d); setIsEndFilterOpen(false); } }} initialFocus disabled={(date) => startDate ? date < startDate : false} />
                                            </PopoverContent>
                                        </Popover>
                                    </div>

                                    <Button variant="ghost" className="h-10 text-xs border-black/10" onClick={() => { setSearchQuery(''); setStartDate(undefined); setEndDate(undefined); }} disabled={!searchQuery && !startDate && !endDate}>
                                        <FilterX className="mr-2 h-4 w-4" /> Reset Filters
                                    </Button>

                                    {selectedIds.length > 0 && (
                                        <div className="flex items-center gap-2 p-1 bg-white border rounded-lg shadow-sm animate-in slide-in-from-right-2 ml-auto">
                                            <Button size="sm" onClick={handleBulkVerify} className="h-8 bg-green-600 hover:bg-green-700 text-white font-bold text-[10px] uppercase px-4">
                                                <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" /> Verify Matches
                                            </Button>
                                            <Button size="sm" onClick={handleBulkAutoIngest} className="h-8 bg-amber-600 hover:bg-amber-700 text-white font-bold text-[10px] uppercase px-4">
                                                <Zap className="mr-1.5 h-3.5 w-3.5" /> Ingest & Reconcile
                                            </Button>
                                            <Button size="sm" variant="ghost" onClick={handleFlagAsOrphan} className="h-8 text-muted-foreground font-bold text-[10px] uppercase hover:bg-red-50 hover:text-red-600">
                                                <Ban className="mr-1.5 h-3.5 w-3.5" /> Duplicate / Orphan
                                            </Button>
                                            <Separator orientation="vertical" className="h-6 mx-1" />
                                            <Button variant="ghost" size="icon" onClick={() => setSelectedIds([])} className="h-8 w-8 text-muted-foreground">
                                                <X className="h-4 w-4" />
                                            </Button>
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="flex-1 overflow-auto">
                                <Table>
                                    <TableHeader className="sticky top-0 bg-white z-10 border-b-2 border-black/5">
                                        <TableRow>
                                            <TableHead className="w-12 text-center">
                                                <Checkbox 
                                                    checked={filteredNodes.length > 0 && selectedIds.length === filteredNodes.length}
                                                    onCheckedChange={(checked) => setSelectedIds(checked ? filteredNodes.map(n => n.bank.id) : [])}
                                                />
                                            </TableHead>
                                            <TableHead className="w-32">Date</TableHead>
                                            <TableHead>Counterparty / Memo</TableHead>
                                            <TableHead className="text-right w-32">Amount</TableHead>
                                            <TableHead className="text-center w-48">Status node</TableHead>
                                            <TableHead>Suggested Action</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {filteredNodes.map((node) => {
                                            const bt = node.bank;
                                            const isSelected = selectedIds.includes(bt.id);
                                            const isReconciled = bt.status === 'reconciled';
                                            const isOrphan = bt.status === 'orphan';

                                            return (
                                                <TableRow 
                                                    key={bt.id} 
                                                    className={cn(
                                                        isSelected && "bg-primary/5",
                                                        isReconciled && "bg-green-50/30 opacity-60",
                                                        isOrphan && "opacity-40 grayscale"
                                                    )}
                                                >
                                                    <TableCell className="text-center">
                                                        <Checkbox 
                                                            checked={isSelected}
                                                            onCheckedChange={() => handleToggleSelect(bt.id)}
                                                            disabled={isReconciled || node.matchStatus === 'duplicate'}
                                                        />
                                                    </TableCell>
                                                    <TableCell className="text-xs font-mono font-bold">{bt.date}</TableCell>
                                                    <TableCell>
                                                        <div className="flex flex-col">
                                                            <span className="font-bold text-sm">{bt.name}</span>
                                                            <span className="text-[10px] text-muted-foreground truncate max-w-sm italic">{bt.memo}</span>
                                                        </div>
                                                    </TableCell>
                                                    <TableCell className={cn("text-right font-mono font-black", bt.amount > 0 ? "text-green-600" : "text-red-600")}>
                                                        {bt.amount > 0 ? '+' : ''}{formatCurrency(bt.amount)}
                                                    </TableCell>
                                                    <TableCell className="text-center">
                                                        {isReconciled ? (
                                                            <Badge variant="secondary" className="bg-green-100 text-green-800 border-green-200 text-[9px] uppercase tracking-widest font-black">
                                                                <CheckCircle2 className="h-2.5 w-2.5 mr-1" /> Reconciled
                                                            </Badge>
                                                        ) : isOrphan ? (
                                                            <Badge variant="outline" className="text-[9px] uppercase tracking-widest font-black">Orphaned</Badge>
                                                        ) : node.matchStatus === 'duplicate' ? (
                                                            <Badge variant="secondary" className="bg-blue-100 text-blue-800 border-blue-200 text-[9px] uppercase tracking-widest font-black">Already Reconciled</Badge>
                                                        ) : (
                                                            <div className="flex justify-center">
                                                                {node.matchStatus === 'perfect' && (
                                                                    <Badge className="bg-green-500 text-[9px] uppercase tracking-widest font-black">
                                                                        Matched: {node.matchedLedgerNode.company}
                                                                    </Badge>
                                                                )}
                                                                {node.matchStatus === 'drift' && (
                                                                    <TooltipProvider>
                                                                        <Tooltip>
                                                                            <TooltipTrigger asChild>
                                                                                <Badge variant="secondary" className="bg-amber-100 text-amber-800 border-amber-200 text-[9px] uppercase tracking-widest font-black cursor-help">
                                                                                    {Math.abs(node.driftDays!)} Day Drift: {node.matchedLedgerNode.company}
                                                                                </Badge>
                                                                            </TooltipTrigger>
                                                                            <TooltipContent>
                                                                                <p className="text-xs font-bold">Matches {node.matchedLedgerNode.company}</p>
                                                                                <p className="text-[10px] opacity-80">Recorded on {node.matchedLedgerNode.date}</p>
                                                                            </TooltipContent>
                                                                        </Tooltip>
                                                                    </TooltipProvider>
                                                                )}
                                                                {node.matchStatus === 'unmatched' && <Badge variant="outline" className="text-[9px] uppercase tracking-widest font-black">Unmatched</Badge>}
                                                            </div>
                                                        )}
                                                    </TableCell>
                                                    <TableCell>
                                                        <div className="flex items-center gap-3">
                                                            <span className="text-[10px] font-bold uppercase text-muted-foreground tracking-tighter w-24">{node.recommendation}</span>
                                                            {!isReconciled && !isOrphan && node.matchStatus !== 'duplicate' && (
                                                                <Button variant="ghost" size="sm" className="h-7 text-[10px] uppercase font-black hover:bg-primary/10 hover:text-primary px-3" onClick={() => handleToggleSelect(bt.id)}>
                                                                    {isSelected ? 'Deselect' : 'Select Item'}
                                                                </Button>
                                                            )}
                                                        </div>
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        })}
                                    </TableBody>
                                </Table>
                            </div>
                        </div>
                    )}
                </div>

                <DialogFooter className="p-8 border-t bg-muted/10 shrink-0 sm:justify-between items-center gap-6">
                    <div className="hidden sm:flex items-center gap-4">
                        {step === 'ledger' && (
                            <Button variant="ghost" size="lg" onClick={resetWizard} className="font-bold text-sm uppercase tracking-widest">
                                <RefreshCw className="mr-2 h-4 w-4" /> Reset Hub
                            </Button>
                        )}
                    </div>
                    <div className="flex gap-4 w-full sm:w-auto">
                        <Button variant="outline" size="lg" onClick={() => onOpenChange(false)} className="h-14 px-12 font-bold text-lg">Exit Terminal</Button>
                        {step === 'ledger' && (
                            <Button size="lg" asChild className="h-14 px-8 font-bold shadow-xl">
                                <Link href="/reports/bank-reconciliation">
                                    <FileDigit className="mr-2 h-5 w-5" /> Final Reconciliation Report
                                </Link>
                            </Button>
                        )}
                    </div>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}