'use client';

import * as React from "react";
import { useSearchParams, useRouter } from 'next/navigation';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableFooter,
} from "@/components/ui/table";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { AccountingPageHeader } from "@/components/accounting/page-header";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  MoreVertical,
  Pencil,
  Trash2,
  LoaderCircle,
  Calendar as CalendarIcon,
  X,
  TrendingUp,
  ArrowUpDown,
  ArrowDownAZ,
  ArrowUpZA,
  Printer,
  FilterX,
  Link as LinkIcon,
  PlusCircle,
  FileSpreadsheet,
  ShieldCheck,
  GitMerge,
  CheckCircle2,
  Eye,
  ScanSearch,
  AlertTriangle,
  Zap,
  Layers,
  Scale,
  Bot,
  BookOpen,
} from "lucide-react";
import { OgeemoInfoIcon as Info } from '@/components/icons/ogeemo-icons';
import { cn, formatCurrency } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from '@/context/auth-context';
import { 
    getIncomeTransactions, deleteIncomeTransaction, type IncomeTransaction, 
    getExpenseTransactions, deleteExpenseTransaction, type ExpenseTransaction, 
    getExpenseCategories, type ExpenseCategory,
    getIncomeCategories, type IncomeCategory,
    getCompanies, type Company,
    getTaxTypes, type TaxType,
    reconcileLedgerEntry,
    getInvoices,
    getPayableBills,
    type Invoice,
    type PayableBill,
    deleteIncomeTransactions,
    deleteExpenseTransactions
} from '@/core/accounting-service';
import { getContacts, type Contact } from '@/services/contact-service';
import { getFolders as getContactFolders, type FolderData } from '@/services/contact-folder-service';
import { getIndustries, type Industry } from '@/services/industry-service';
import { format, parseISO } from 'date-fns';
import { isLedgerDateInRange } from '@/lib/ledger-date';
import { getLedgerPostingNotice } from '@/lib/ledger-posting';
import { isBusinessEntry, sumCents } from '@/lib/ledger-totals';
import { CustomCalendar } from "@/components/ui/custom-calendar";
import Link from "next/link";
import ContactFormDialog from "@/components/contacts/contact-form-dialog";
import { useReactToPrint } from "@/hooks/use-react-to-print";
import { TransactionDialog } from "./transaction-dialog";
import { ReconciliationWizard } from "./reconciliation-wizard";
import { ReceiptViewerDialog, ReceiptPreview } from "./receipt-viewer-dialog";
import { getAllReceiptsForArchive } from '@/services/receipt-staging-service';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Checkbox } from "../ui/checkbox";
import { Switch } from "../ui/switch";
import { ScrollArea } from "../ui/scroll-area";
import { Separator } from "../ui/separator";

type GeneralTransaction = (IncomeTransaction | ExpenseTransaction) & { transactionType: 'income' | 'expense' };

export function LedgersView() {
  const [incomeLedger, setIncomeLedger] = React.useState<IncomeTransaction[]>([]);
  const [expenseLedger, setExpenseLedger] = React.useState<ExpenseTransaction[]>([]);
  const [invoices, setInvoices] = React.useState<Invoice[]>([]);
  const [payableBills, setPayableBills] = React.useState<PayableBill[]>([]);
  const [contacts, setContacts] = React.useState<Contact[]>([]);
  const [contactFolders, setContactFolders] = React.useState<FolderData[]>([]);
  const [expenseCategories, setExpenseCategories] = React.useState<ExpenseCategory[]>([]);
  const [incomeCategories, setIncomeCategories] = React.useState<IncomeCategory[]>([]);
  const [companies, setCompanies] = React.useState<Company[]>([]);
  const [customIndustries, setCustomIndustries] = React.useState<Industry[]>([]);
  const [taxTypes, setTaxTypes] = React.useState<TaxType[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  
  const [transactionToDelete, setTransactionToDelete] = React.useState<GeneralTransaction | null>(null);
  const [transactionToEdit, setTransactionToEdit] = React.useState<GeneralTransaction | null>(null);
  const [isTransactionDialogOpen, setIsTransactionDialogOpen] = React.useState(false);
  const [newTransactionType, setNewTransactionType] = React.useState<'income' | 'expense'>('income');
  const [isReconciliationWizardOpen, setIsReconciliationWizardOpen] = React.useState(false);
  const [isContactFormOpen, setIsContactFormOpen] = React.useState(false);
  const [isPhilosophyDialogOpen, setIsPhilosophyDialogOpen] = React.useState(false);
  const [transactionToInspect, setTransactionToInspect] = React.useState<GeneralTransaction | null>(null);
  // Scanned receipt opened from a ledger document number.
  const [receiptToView, setReceiptToView] = React.useState<{ receiptId: string; documentNumber?: string } | null>(null);
  // Stored scans by Ogeemo document number, so older entries and paid bills still open their scan.
  const [receiptIdByNumber, setReceiptIdByNumber] = React.useState<Map<string, string>>(new Map());
  
  const [sortConfig, setSortConfig] = React.useState<{ key: string; direction: 'asc' | 'desc' } | null>({ key: 'date', direction: 'desc' });

  const [startDate, setStartDate] = React.useState<Date | undefined>(undefined);
  const [endDate, setEndDate] = React.useState<Date | undefined>(undefined);
  const [isStartFilterOpen, setIsStartFilterOpen] = React.useState(false);
  const [isEndFilterOpen, setIsEndFilterOpen] = React.useState(false);

  // Selection & Duplicate states
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [isBulkDeleteAlertOpen, setIsBulkDeleteAlertOpen] = React.useState(false);
  const [showDuplicatesOnly, setShowDuplicatesOnly] = React.useState(false);

  const { user } = useAuth();
  const { toast } = useToast();
  const { handlePrint, contentRef } = useReactToPrint();
  
  const searchParams = useSearchParams();
  const highlightedId = searchParams ? searchParams.get('highlight') : null;
  const initialTabFromParams = searchParams ? searchParams.get('tab') : 'all';
  
  const [activeTab, setActiveTab] = React.useState(initialTabFromParams || 'all');
  const router = useRouter();

  const getCategoryName = React.useCallback((categoryNumber: string, type: 'income' | 'expense') => {
      if (type === 'income') {
          return incomeCategories.find(c => c.categoryNumber === categoryNumber)?.name || categoryNumber || 'Unknown';
      }
      return expenseCategories.find(c => c.categoryNumber === categoryNumber)?.name || categoryNumber || 'Unknown';
  }, [incomeCategories, expenseCategories]);

  const loadData = React.useCallback(async () => {
    if (!user) { setIsLoading(false); return; }
    setIsLoading(true);
    try {
        const [income, expenses, invs, bills, fetchedContacts, fetchedFolders, fetchedExpenseCategories, fetchedIncomeCategories, fetchedIndustries, fetchedCompanies, fetchedTaxTypes] = await Promise.all([
            getIncomeTransactions(user.uid), 
            getExpenseTransactions(user.uid), 
            getInvoices(user.uid),
            getPayableBills(user.uid),
            getContacts(), 
            getContactFolders(user.uid),
            getExpenseCategories(user.uid), 
            getIncomeCategories(user.uid),
            getIndustries(user.uid),
            getCompanies(user.uid),
            getTaxTypes(user.uid)
        ]);
        setIncomeLedger(income); 
        setExpenseLedger(expenses); 
        setInvoices(invs);
        setPayableBills(bills);
        setContacts(fetchedContacts);
        setContactFolders(fetchedFolders);
        setExpenseCategories(fetchedExpenseCategories); 
        setIncomeCategories(fetchedIncomeCategories);
        setCustomIndustries(fetchedIndustries);
        setCompanies(fetchedCompanies);
        setTaxTypes(fetchedTaxTypes);
        try {
            const receipts = await getAllReceiptsForArchive();
            const byNumber = new Map<string, string>();
            receipts.forEach(r => {
                const num = (r.auditReferenceId || '').trim().toLowerCase();
                if (num && r.storagePath && r.status !== 'rejected') byNumber.set(num, r.id);
            });
            setReceiptIdByNumber(byNumber);
        } catch {
            // The ledger still works without the receipt index; entries with their own receiptId stay linked.
        }
    } catch (e: any) {}
    finally { setIsLoading(false); }
  }, [user]);

  React.useEffect(() => { loadData(); }, [loadData]);

  const generalLedgerFull = React.useMemo(() => {
    const combined: GeneralTransaction[] = [
      ...incomeLedger.map(item => ({ ...item, transactionType: 'income' as const })),
      ...expenseLedger.map(item => ({ ...item, transactionType: 'expense' as const })),
    ];
    return combined;
  }, [incomeLedger, expenseLedger]);

  const duplicateMap = React.useMemo(() => {
    const counts = new Map<string, string[]>();
    generalLedgerFull.forEach(item => {
        const key = `${item.date}|${item.company.toLowerCase().trim()}|${item.totalAmount.toFixed(2)}`;
        const existing = counts.get(key) || [];
        counts.set(key, [...existing, item.id]);
    });
    
    const dupeIds = new Set<string>();
    counts.forEach((ids) => {
        if (ids.length > 1) {
            ids.forEach(id => dupeIds.add(id));
        }
    });
    return dupeIds;
  }, [generalLedgerFull]);

  const generalLedgerFiltered = React.useMemo(() => {
    let list = generalLedgerFull;

    if (activeTab === 'income') list = list.filter(tx => tx.transactionType === 'income');
    if (activeTab === 'expenses') list = list.filter(tx => tx.transactionType === 'expense');

    if (startDate || endDate) {
        // Entries are dated by a plain day, so compare local days (see lib/ledger-date); an entry
        // on the first or last day of the range is included, and one in the next period is not.
        list = list.filter(tx => isLedgerDateInRange(tx.date, startDate, endDate));
    }

    if (showDuplicatesOnly) {
        list = list.filter(tx => duplicateMap.has(tx.id));
    }

    if (sortConfig !== null) {
        list.sort((a, b) => {
            let aValue: any;
            let bValue: any;

            switch (sortConfig.key) {
                case 'date':
                    aValue = new Date(a.date).getTime() || 0;
                    bValue = new Date(b.date).getTime() || 0;
                    break;
                case 'company':
                    aValue = (a.company || '').toLowerCase();
                    bValue = (b.company || '').toLowerCase();
                    break;
                case 'category':
                    aValue = getCategoryName(
                        a.transactionType === 'income' ? (a as IncomeTransaction).incomeCategory : (a as ExpenseTransaction).category, 
                        a.transactionType
                    ).toLowerCase();
                    bValue = getCategoryName(
                        b.transactionType === 'income' ? (b as IncomeTransaction).incomeCategory : (b as ExpenseTransaction).category, 
                        b.transactionType
                    ).toLowerCase();
                    break;
                case 'type':
                    aValue = a.transactionType;
                    bValue = b.transactionType;
                    break;
                case 'totalAmount':
                    aValue = a.totalAmount;
                    bValue = b.totalAmount;
                    break;
                default:
                    aValue = 0;
                    bValue = 0;
            }

            if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1;
            if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1;
            return 0;
        });
    }

    return list;
  }, [generalLedgerFull, activeTab, startDate, endDate, showDuplicatesOnly, duplicateMap, sortConfig, getCategoryName]);

  // Business totals: entries marked Personal stay visible in the ledger but are not business
  // income or expense, and the sums are kept exact to the cent (see lib/ledger-totals).
  const incomeTotal = React.useMemo(() => sumCents(generalLedgerFiltered.filter(t => t.transactionType === 'income' && isBusinessEntry(t)).map(item => item.totalAmount)), [generalLedgerFiltered]);
  const expenseTotal = React.useMemo(() => sumCents(generalLedgerFiltered.filter(t => t.transactionType === 'expense' && isBusinessEntry(t)).map(item => item.totalAmount)), [generalLedgerFiltered]);
  const netIncome = sumCents([incomeTotal, -expenseTotal]);

  const handleConfirmDelete = async () => {
    if (!transactionToDelete || !user) return;
    const target = transactionToDelete;
    setTransactionToDelete(null);
    try {
        // Awaited: the entry is only reported removed once it has really been deleted.
        if (target.transactionType === 'income') {
            await deleteIncomeTransaction(target.id);
        } else {
            await deleteExpenseTransaction(target.id);
        }
        toast({ title: 'Entry Deleted', description: 'The ledger entry has been removed.' });
    } catch (e: any) {
        toast({ variant: 'destructive', title: 'Delete Failed', description: e?.message || 'The entry could not be deleted.' });
    } finally {
        loadData();
    }
  };

  const handleBulkDelete = async () => {
      if (!user || selectedIds.length === 0) return;
      setIsLoading(true);
      try {
          const incomeIds = selectedIds.filter(id => incomeLedger.some(tx => tx.id === id));
          const expenseIds = selectedIds.filter(id => expenseLedger.some(tx => tx.id === id));

          if (incomeIds.length > 0) await deleteIncomeTransactions(incomeIds);
          if (expenseIds.length > 0) await deleteExpenseTransactions(expenseIds);

          toast({ title: 'Batch Delete Complete', description: `${selectedIds.length} records removed.` });
          setSelectedIds([]);
          loadData();
      } catch (e: any) {
          toast({ variant: 'destructive', title: 'Batch Failed', description: e.message });
      } finally {
          setIsLoading(false);
          setIsBulkDeleteAlertOpen(false);
      }
  };

  const handleEdit = (transaction: GeneralTransaction) => {
      setTransactionToEdit(transaction);
      setIsTransactionDialogOpen(true);
  };

  const handleNewTransaction = (type: 'income' | 'expense') => {
      setTransactionToEdit(null);
      setNewTransactionType(type);
      setIsTransactionDialogOpen(true);
  };

  // --- "View original" support -------------------------------------------------
  // Firestore may hand back Timestamps for fields typed as Date; coerce for display.
  const safeDate = (value: any): Date | null => {
      if (!value) return null;
      const d: Date = value?.toDate ? value.toDate() : new Date(value);
      return isNaN(d.getTime()) ? null : d;
  };

  const formatDateValue = (value: any, fallback = '-'): string => {
      const d = safeDate(value);
      return d ? format(d, 'PP') : fallback;
  };

  // Best-effort resolution of the original document behind a posted entry:
  // invoice payments and bill payments post to the ledger with the source
  // document number (see accounting-service record-payment / bill-payment),
  // receipts and imports carry a document URL, and anything else was posted
  // directly to the ledger.
  const resolveSource = (item: GeneralTransaction):
      | { kind: 'invoice'; invoice: Invoice }
      | { kind: 'bill'; bill: PayableBill }
      | { kind: 'attachment' }
      | { kind: 'manual' } => {
      const docNumber = (item.documentNumber || '').trim().toLowerCase();
      if (docNumber) {
          if (item.transactionType === 'income') {
              const invoice = invoices.find(i => (i.invoiceNumber || '').trim().toLowerCase() === docNumber);
              if (invoice) return { kind: 'invoice', invoice };
          } else {
              const bill = payableBills.find(b => (b.invoiceNumber || '').trim().toLowerCase() === docNumber);
              if (bill) return { kind: 'bill', bill };
          }
      }
      if (item.documentUrl) return { kind: 'attachment' };
      return { kind: 'manual' };
  };

  // Custom ID reference for ledger rows - matched through the source invoice's
  // document number (same join as resolveSource above).
  const customIdByDocumentNumber = React.useMemo(() => {
      const map = new Map<string, string>();
      invoices.forEach(i => {
          const num = (i.invoiceNumber || '').trim().toLowerCase();
          if (num && i.customId) map.set(num, i.customId);
      });
      return map;
  }, [invoices]);

  // The stored scan for a ledger entry: its own receiptId, else the scan filed under its document number.
  const receiptIdFor = (item: GeneralTransaction): string | undefined =>
      item.receiptId || (item.documentNumber ? receiptIdByNumber.get(item.documentNumber.trim().toLowerCase()) : undefined);

  const clearFilters = () => {
      setStartDate(undefined);
      setEndDate(undefined);
      setShowDuplicatesOnly(false);
  };

  const handleDownloadCSV = () => {
    let dataToExport = generalLedgerFiltered;
    let fileName = "Ogeemo_General_Ledger";

    if (dataToExport.length === 0) {
      toast({ variant: 'destructive', title: "No data to export", description: "The current view has no transactions." });
      return;
    }

    const headers = ["Date", "Contact", "Category", "Category #", "Type", "Amount", "Rationale", "Document Link", "Custom ID", "Reconciled"];
    const csvRows = dataToExport.map(item => {
      const catNum = item.transactionType === 'income' ? (item as IncomeTransaction).incomeCategory : (item as ExpenseTransaction).category;
      const catName = getCategoryName(catNum, item.transactionType);
      const combinedRationale = `${item.description || ""}${item.explanation ? ' - ' + item.explanation : ''}`;
      
      return [
        item.date,
        `"${item.company.replace(/"/g, '""')}"`, 
        `"${catName.replace(/"/g, '""')}"`,
        catNum,
        item.transactionType.toUpperCase(),
        item.totalAmount.toFixed(2),
        `"${combinedRationale.replace(/"/g, '""')}"`,
        item.documentUrl || "",
        (item.documentNumber && customIdByDocumentNumber.get(item.documentNumber.trim().toLowerCase())) || "",
        item.isReconciled ? "YES" : "NO"
      ];
    });

    const csvString = [headers.join(","), ...csvRows.map(row => row.join(","))].join("\n");
    const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `${fileName}_${format(new Date(), 'yyyy-MM-dd')}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast({ title: "Export Successful" });
  };

  const handleToggleSelect = (id: string) => {
      setSelectedIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
  };

  const handleToggleSelectAll = (checked: boolean) => {
      setSelectedIds(checked ? generalLedgerFiltered.map(t => t.id) : []);
  };

  const renderTable = (data: GeneralTransaction[], type: 'income' | 'expense' | 'all') => (
    <div className="border border-black rounded-md overflow-hidden bg-card">
        <Table>
            <TableHeader className="bg-muted/50 border-b border-black">
                <TableRow>
                    <TableHead className="w-12 text-center">
                        <Checkbox 
                            checked={data.length > 0 && selectedIds.length === data.length}
                            onCheckedChange={handleToggleSelectAll}
                        />
                    </TableHead>
                    <TableHead className="p-0">
                        <Button variant="ghost" onClick={() => setSortConfig({ key: 'date', direction: sortConfig?.direction === 'asc' ? 'desc' : 'asc' })} className="h-full w-full justify-start px-4 font-bold hover:bg-muted/50 rounded-none">
                            Date {sortConfig?.key === 'date' ? (sortConfig.direction === 'asc' ? <ArrowUpZA className="ml-2 h-4 w-4" /> : <ArrowDownAZ className="ml-2 h-4 w-4" />) : <ArrowUpDown className="ml-2 h-4 w-4 opacity-30" />}
                        </Button>
                    </TableHead>
                    <TableHead className="p-0">
                        <Button variant="ghost" onClick={() => setSortConfig({ key: 'company', direction: sortConfig?.direction === 'asc' ? 'desc' : 'asc' })} className="h-full w-full justify-start px-4 font-bold hover:bg-muted/50 rounded-none">
                            Contact {sortConfig?.key === 'company' ? (sortConfig.direction === 'asc' ? <ArrowUpZA className="ml-2 h-4 w-4" /> : <ArrowDownAZ className="ml-2 h-4 w-4" />) : <ArrowUpDown className="ml-2 h-4 w-4 opacity-30" />}
                        </Button>
                    </TableHead>
                    <TableHead className="p-0">
                        <Button variant="ghost" onClick={() => setSortConfig({ key: 'category', direction: sortConfig?.direction === 'asc' ? 'desc' : 'asc' })} className="h-full w-full justify-start px-4 font-bold hover:bg-muted/50 rounded-none">
                            Category {sortConfig?.key === 'category' ? (sortConfig.direction === 'asc' ? <ArrowUpZA className="ml-2 h-4 w-4" /> : <ArrowDownAZ className="ml-2 h-4 w-4" />) : <ArrowUpDown className="ml-2 h-4 w-4 opacity-30" />}
                        </Button>
                    </TableHead>
                    <TableHead className="text-xs font-semibold text-muted-foreground">Document</TableHead>
                    <TableHead className="text-xs font-semibold text-muted-foreground">Custom ID</TableHead>
                    {type === 'all' && <TableHead className="text-center">Type</TableHead>}
                    <TableHead className="p-0 text-right">
                        <Button variant="ghost" onClick={() => setSortConfig({ key: 'totalAmount', direction: sortConfig?.direction === 'asc' ? 'desc' : 'asc' })} className="h-full w-full justify-end px-4 font-bold hover:bg-muted/50 rounded-none">
                            Amount {sortConfig?.key === 'totalAmount' ? (sortConfig.direction === 'asc' ? <ArrowUpZA className="ml-2 h-4 w-4" /> : <ArrowDownAZ className="ml-2 h-4 w-4" />) : <ArrowUpDown className="ml-2 h-4 w-4 opacity-30" />}
                        </Button>
                    </TableHead>
                    <TableHead className="text-center print:hidden">Audit Rationale</TableHead>
                    <TableHead className="w-12 print:hidden"><span className="sr-only">Actions</span></TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {data.map(item => {
                    const isDupe = duplicateMap.has(item.id);
                    return (
                        <TableRow 
                            id={`row-${item.id}`} 
                            key={item.id} 
                            onClick={() => setTransactionToInspect(item)}
                            className={cn(
                                "cursor-pointer hover:bg-muted/40",
                                highlightedId === item.id && "bg-primary/10 animate-pulse ring-2 ring-primary ring-inset",
                                isDupe && !showDuplicatesOnly && "bg-amber-50/30"
                            )}
                        >
                            <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                                <Checkbox 
                                    checked={selectedIds.includes(item.id)} 
                                    onCheckedChange={() => handleToggleSelect(item.id)} 
                                />
                            </TableCell>
                            <TableCell className="text-xs">{item.date}</TableCell>
                            <TableCell className="font-medium">{item.company}</TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                                {getCategoryName(item.transactionType === 'income' ? (item as IncomeTransaction).incomeCategory : (item as ExpenseTransaction).category, item.transactionType)}
                            </TableCell>
                            <TableCell className="text-xs font-mono text-muted-foreground whitespace-nowrap">
                                {receiptIdFor(item) && item.documentNumber ? (
                                    <button
                                        type="button"
                                        className="font-mono text-primary underline-offset-2 hover:underline"
                                        title="Open the scanned receipt"
                                        onClick={(e) => { e.stopPropagation(); setReceiptToView({ receiptId: receiptIdFor(item) as string, documentNumber: item.documentNumber }); }}
                                    >
                                        {item.documentNumber}
                                    </button>
                                ) : (item.documentNumber || '—')}
                            </TableCell>
                            <TableCell className="text-xs font-mono text-muted-foreground whitespace-nowrap">{(item.documentNumber && customIdByDocumentNumber.get(item.documentNumber.trim().toLowerCase())) || '—'}</TableCell>
                            {type === 'all' && <TableCell className="text-center"><Badge variant={item.transactionType === 'income' ? 'default' : 'destructive'} className="text-[10px] h-4 uppercase">{item.transactionType}</Badge></TableCell>}
                            <TableCell className={cn("text-right font-mono font-semibold", item.transactionType === 'income' ? "text-green-600" : "text-red-600")}>
                                {formatCurrency(item.totalAmount)}
                            </TableCell>
                            <TableCell className="text-center print:hidden">
                                <div className="flex items-center justify-center gap-2">
                                    {isDupe && (
                                        <TooltipProvider>
                                            <Tooltip>
                                                <TooltipTrigger asChild>
                                                    <AlertTriangle className="h-4 w-4 text-amber-500" />
                                                </TooltipTrigger>
                                                <TooltipContent><p className="text-xs">Potential duplicate found.</p></TooltipContent>
                                            </Tooltip>
                                        </TooltipProvider>
                                    )}
                                    {item.isReconciled && (
                                        <TooltipProvider>
                                            <Tooltip>
                                                <TooltipTrigger asChild>
                                                    <ShieldCheck className="h-4 w-4 text-green-600" />
                                                </TooltipTrigger>
                                                <TooltipContent><p className="text-xs">Reconciled against bank record.</p></TooltipContent>
                                            </Tooltip>
                                        </TooltipProvider>
                                    )}
                                    {/* A scanned receipt opens from its document number, so only other attachments get a link icon. */}
                                    {item.documentUrl && !receiptIdFor(item) ? (
                                        <a href={item.documentUrl} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="text-primary hover:text-primary/80">
                                            <LinkIcon className="h-4 w-4" />
                                        </a>
                                    ) : (receiptIdFor(item) ? null : '-')}
                                </div>
                            </TableCell>
                            <TableCell className="print:hidden" onClick={(e) => e.stopPropagation()}>
                                <div className="flex justify-end">
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <Button variant="ghost" size="icon" className="h-8 w-8"><MoreVertical className="h-4 w-4"/></Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end">
                                            <DropdownMenuItem onSelect={() => setTransactionToInspect(item)}><Eye className="mr-2 h-4 w-4"/>View Original</DropdownMenuItem>
                                            <DropdownMenuItem onSelect={() => handleEdit(item)}><Pencil className="mr-2 h-4 w-4"/>Edit Details</DropdownMenuItem>
                                            <DropdownMenuItem onSelect={() => setTransactionToDelete(item)} className="text-destructive"><Trash2 className="mr-2 h-4 w-4"/>Delete</DropdownMenuItem>
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                </div>
                            </TableCell>
                        </TableRow>
                    );
                })}
                {data.length === 0 && (
                    <TableRow>
                        <TableCell colSpan={type === 'all' ? 10 : 9} className="h-32 text-center text-muted-foreground italic">No transactions found for the selected criteria.</TableCell>
                    </TableRow>
                )}
            </TableBody>
            <TableFooter className="bg-muted/10 border-t border-black">
                <TableRow>
                    <TableCell colSpan={type === 'all' ? 7 : 6} className="text-right font-bold">Total</TableCell>
                    <TableCell className={cn("text-right font-bold font-mono", type === 'expense' ? "text-red-600" : type === 'income' ? "text-green-600" : (netIncome >= 0 ? "text-green-600" : "text-red-600"))}>
                        {formatCurrency(type === 'income' ? incomeTotal : type === 'expense' ? expenseTotal : netIncome)}
                    </TableCell>
                    <TableCell className="print:hidden" colSpan={2}/>
                </TableRow>
            </TableFooter>
        </Table>
    </div>
  );

  return (
    <div className="p-4 sm:p-6 space-y-6 text-black">
        <AccountingPageHeader pageTitle="BKS Ledger" hubPath="/accounting" hubLabel="Accounting Hub" />
        
        <header className="text-center relative print:hidden">
            <div className="flex items-center justify-center gap-2">
                <h1 className="text-3xl font-bold font-headline text-primary">BKS General Ledger</h1>
                <Button variant="ghost" size="icon" className="mt-1" onClick={() => setIsPhilosophyDialogOpen(true)}>
                    <Info className="h-5 w-5 text-muted-foreground" />
                </Button>
            </div>
            <p className="text-muted-foreground">The Source of Truth for all processed business transactions.</p>
            <div className="absolute top-0 right-0">
                <Button asChild variant="ghost" size="icon">
                    <Link href="/action-manager"><X className="h-5 w-5"/></Link>
                </Button>
            </div>
        </header>

        <Card className="print:hidden border-black shadow-lg">
            <CardHeader className="py-3 px-4 flex flex-row flex-wrap gap-3 items-center justify-between border-b border-black bg-muted/30">
                <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-primary" />
                        <CardTitle className="text-sm font-medium">Batch Actions</CardTitle>
                    </div>
                    {selectedIds.length > 0 && (
                        <div className="flex items-center gap-2 animate-in slide-in-from-left-2">
                            <Badge variant="destructive" className="h-6">{selectedIds.length} Selected</Badge>
                            <Button variant="destructive" size="sm" className="h-8" onClick={() => setIsBulkDeleteAlertOpen(true)}>
                                <Trash2 className="mr-2 h-4 w-4" /> Delete Selected
                            </Button>
                        </div>
                    )}
                </div>
                <div className="flex flex-wrap gap-2">
                    <div className="flex items-center space-x-2 mr-4 border-r pr-4 border-black/10">
                        <Switch id="dupe-audit" checked={showDuplicatesOnly} onCheckedChange={setShowDuplicatesOnly} />
                        <Label htmlFor="dupe-audit" className="text-xs font-bold uppercase tracking-widest text-amber-600 flex items-center gap-1.5">
                            <ScanSearch className="h-3.5 w-3.5" /> Duplicate Audit
                        </Label>
                    </div>
                    <Button variant="outline" size="sm" className="bg-white border-primary text-primary hover:bg-primary/5" onClick={() => setIsReconciliationWizardOpen(true)}>
                        <GitMerge className="mr-2 h-4 w-4" /> Reconcile with Bank
                    </Button>
                    <Button variant="outline" size="sm" className="bg-white" onClick={handleDownloadCSV} disabled={generalLedgerFiltered.length === 0}>
                        <FileSpreadsheet className="mr-2 h-4 w-4" /> Export CSV
                    </Button>
                    <Button variant="outline" size="sm" className="bg-white" onClick={handlePrint} disabled={generalLedgerFiltered.length === 0}>
                        <Printer className="mr-2 h-4 w-4" /> Print
                    </Button>
                    <Button size="sm" onClick={() => handleNewTransaction('income')}>
                        <PlusCircle className="mr-2 h-4 w-4" /> Post Income
                    </Button>
                    <Button size="sm" onClick={() => handleNewTransaction('expense')}>
                        <PlusCircle className="mr-2 h-4 w-4" /> Post Expense
                    </Button>
                </div>
            </CardHeader>
            <CardContent className="p-4 flex flex-wrap items-end justify-center gap-6">
                <div className="flex flex-col items-center space-y-2">
                    <Label className="text-[10px] uppercase font-bold text-muted-foreground tracking-widest">Start Date</Label>
                    <Popover open={isStartFilterOpen} onOpenChange={setIsStartFilterOpen}>
                        <PopoverTrigger asChild>
                            <Button variant="outline" className={cn("w-48 justify-start text-left font-normal px-4 text-sm bg-white", !startDate && "text-muted-foreground")}>
                                <CalendarIcon className="mr-2 h-4 w-4 opacity-50" />
                                {startDate ? format(startDate, "PPP") : <span>Beginning of time</span>}
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                            <CustomCalendar mode="single" selected={startDate} onSelect={(d) => { if(d) { setStartDate(d); setIsStartFilterOpen(false); } }} initialFocus />
                        </PopoverContent>
                    </Popover>
                </div>
                <div className="flex flex-col items-center space-y-2">
                    <Label className="text-[10px] uppercase font-bold text-muted-foreground tracking-widest">End Date</Label>
                    <Popover open={isEndFilterOpen} onOpenChange={setIsEndFilterOpen}>
                        <PopoverTrigger asChild>
                            <Button variant="outline" className={cn("w-48 justify-start text-left font-normal px-4 text-sm bg-white", !endDate && "text-muted-foreground")}>
                                <CalendarIcon className="mr-2 h-4 w-4 opacity-50" />
                                {endDate ? format(endDate, "PPP") : <span>End of time</span>}
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                            <CustomCalendar mode="single" selected={endDate} onSelect={(d) => { if(d) { setEndDate(d); setIsEndFilterOpen(false); } }} initialFocus disabled={(date) => startDate ? date < startDate : false} />
                        </PopoverContent>
                    </Popover>
                </div>
                <Button variant="outline" className="bg-white" onClick={clearFilters} disabled={!startDate && !endDate && !showDuplicatesOnly}>
                    <FilterX className="mr-2 h-4 w-4" /> Clear Filters
                </Button>
            </CardContent>
        </Card>

        <div ref={contentRef}>
            <div className="hidden print:block text-center mb-8 border-b-2 border-black pb-4">
                <h1 className="text-3xl font-bold uppercase tracking-widest">BKS General Ledger</h1>
                <p className="text-gray-600 font-medium">
                    {startDate ? format(startDate, 'PPP') : 'Beginning of time'} - {endDate ? format(endDate, 'PPP') : 'Present'}
                </p>
                <div className="mt-4 grid grid-cols-3 gap-4 max-w-2xl mx-auto">
                    <div className="p-2 border border-black"><p className="text-[10px] uppercase font-bold">Total Income</p><p className="font-mono text-lg">{formatCurrency(incomeTotal)}</p></div>
                    <div className="p-2 border border-black"><p className="text-[10px] uppercase font-bold">Total Expenses</p><p className="font-mono text-lg">{formatCurrency(expenseTotal)}</p></div>
                    <div className="p-2 border-2 border-black bg-muted/10"><p className="text-[10px] uppercase font-bold">Net Profit</p><p className="font-mono text-lg font-bold">{formatCurrency(netIncome)}</p></div>
                </div>
            </div>

            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                <TabsList className="grid w-full grid-cols-3 mb-4 print:hidden border border-black p-1 bg-muted">
                    <TabsTrigger value="all" className="data-[state=active]:bg-primary data-[state=active]:text-white uppercase text-xs font-black tracking-widest">General Ledger</TabsTrigger>
                    <TabsTrigger value="income" className="data-[state=active]:bg-primary data-[state=active]:text-white uppercase text-xs font-black tracking-widest">Income Ledger</TabsTrigger>
                    <TabsTrigger value="expenses" className="data-[state=active]:bg-primary data-[state=active]:text-white uppercase text-xs font-black tracking-widest">Expense Ledger</TabsTrigger>
                </TabsList>
                <TabsContent value="all" className="focus-visible:ring-0">{renderTable(generalLedgerFiltered, 'all')}</TabsContent>
                <TabsContent value="income" className="focus-visible:ring-0">{renderTable(generalLedgerFiltered, 'income')}</TabsContent>
                <TabsContent value="expenses" className="focus-visible:ring-0">{renderTable(generalLedgerFiltered, 'expense')}</TabsContent>
            </Tabs>
        </div>

        <TransactionDialog
            isOpen={isTransactionDialogOpen}
            onOpenChange={(open) => {
                setIsTransactionDialogOpen(open);
                if (!open) setTransactionToEdit(null);
            }}
            initialType={newTransactionType}
            incomeCategories={incomeCategories}
            expenseCategories={expenseCategories}
            companies={companies}
            contacts={contacts}
            taxTypes={taxTypes}
            onSuccess={loadData}
            onLedgerPosted={(entry) => {
                const description = getLedgerPostingNotice(entry, { activeTab, startDate, endDate, showDuplicatesOnly });
                if (description) {
                    toast({
                        title: entry.type === 'income' ? 'Income Posted' : 'Expense Posted',
                        description,
                    });
                }
            }}
            transactionToEdit={transactionToEdit}
        />

        <ReconciliationWizard
            isOpen={isReconciliationWizardOpen}
            onOpenChange={setIsReconciliationWizardOpen}
            incomeLedger={incomeLedger}
            expenseLedger={expenseLedger}
            invoices={invoices.filter(i => i.originalAmount - i.amountPaid > 0.01)}
            payableBills={payableBills}
            incomeCategories={incomeCategories}
            expenseCategories={expenseCategories}
            companies={companies}
            onSuccess={loadData}
        />

        <Dialog open={isPhilosophyDialogOpen} onOpenChange={setIsPhilosophyDialogOpen}>
            <DialogContent className="max-w-none w-screen h-screen flex flex-col p-0 rounded-none overflow-hidden text-black bg-background">
                <DialogHeader className="p-6 bg-primary/5 border-b shrink-0">
                    <div className="flex items-center gap-3 text-primary mb-1">
                        <ShieldCheck className="h-8 w-8" />
                        <div className="space-y-0.5">
                            <DialogTitle className="text-2xl font-headline uppercase tracking-tight">The Philosophy of Evidence</DialogTitle>
                            <DialogDescription className="text-sm font-medium">Reconciliation: Achieving Parity between Activity and Record.</DialogDescription>
                        </div>
                    </div>
                </DialogHeader>
                <ScrollArea className="flex-1 bg-white">
                    <div className="max-w-4xl mx-auto p-12 space-y-12">
                        <section className="space-y-4">
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-primary/10 rounded-lg"><Zap className="h-5 w-5 text-primary" /></div>
                                <h3 className="text-2xl font-bold">1. The Evidence and the Entry</h3>
                            </div>
                            <div className="prose prose-sm dark:prose-invert max-w-none text-muted-foreground leading-relaxed text-base">
                                <p>
                                    In the Ogeemo World, your BKS General Ledger is your <strong>Internal Node Registry</strong>—it is your professional record of *why* money moved. The Bank Statement is <strong>External Bank Evidence</strong>—raw proof that money moved in the physical world.
                                </p>
                                <p className="font-semibold text-foreground border-l-4 border-primary pl-4 my-6">
                                    Reconciliation is the professional act of proving that the Bank Activity and the Ledger Entry match exactly.
                                </p>
                                <p>
                                    Without reconciliation, your books are just a collection of claims. With it, they become a <strong>Black Box of Evidence</strong> that is legally defensible and audit-ready.
                                </p>
                            </div>
                        </section>
                        <Separator />
                        <section className="space-y-8">
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-primary/10 rounded-lg"><Layers className="h-5 w-5 text-primary" /></div>
                                <h3 className="text-2xl font-bold">2. The Audit-Ready Workflow</h3>
                            </div>
                            <div className="space-y-10">
                                {[
                                    { s: "0", t: "Ingest Raw Bank Data", d: "Upload your bank statement (CSV) to the 'Bank Accounts' hub to ingest external bank transactions into the staging area." },
                                    { s: "1", t: "Identify Gaps", d: "The engine highlights unreconciled bank transactions. These are physical events that haven't been linked to a business rationale yet." },
                                    { s: "2", t: "Trigger the Match Engine", d: "Use the Reconciliation Wizard to scan your ledger for matching values and dates across income, expenses, and invoices." },
                                    { s: "3", t: "Verify & Commit", d: "Select the correct match or create a new 'Verified Entry' directly from the bank record to fill the gap in your registry." },
                                    { s: "4", t: "Achieve Parity", d: "Once reconciled, the node is locked with a unique Bank Reference ID, becoming a verified fact in your permanent audit trail." }
                                ].map(step => (
                                    <div key={step.s} className="flex gap-6">
                                        <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center text-primary shrink-0 font-black text-xl border-2 border-primary/20">{step.s}</div>
                                        <div className="space-y-2">
                                            <h4 className="font-bold text-lg">{step.t}</h4>
                                            <p className="text-muted-foreground leading-relaxed">{step.d}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </section>
                        <Separator />
                        <section className="space-y-6">
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-primary/10 rounded-lg"><BookOpen className="h-5 w-5 text-primary" /></div>
                                <h3 className="text-2xl font-bold">3. Ledger Architecture (The 3 Ledgers)</h3>
                            </div>
                            <div className="prose prose-sm dark:prose-invert max-w-none text-muted-foreground leading-relaxed text-base">
                                <p>
                                    To ensure your records are impenetrable, Ogeemo separates your financial truth into three distinct views:
                                </p>
                                <ul className="space-y-4 my-6">
                                    <li>
                                        <strong>1. The Income Ledger:</strong> Records only incoming cash flow. Used specifically to track against your T2125 Part 3A categories and ensure you never under-report or double-count revenue.
                                    </li>
                                    <li>
                                        <strong>2. The Expense Ledger:</strong> Your dedicated defense against tax audits. It records cash out and links directly to standard CRA expense categories, storing the physical rationale for every business deduction.
                                    </li>
                                    <li>
                                        <strong>3. The BKS General Ledger:</strong> Your central hub. It combines your Income and Expense ledgers into a single, unified chronological view. This is where you perform high-level analysis, verify net income, and perform sweeping batch operations.
                                    </li>
                                </ul>
                                <p>
                                    <strong>How to use them:</strong> Enter and categorize individual receipts in the Income and Expense ledgers. Use the General Ledger to run your weekly <strong>Duplicate Audit</strong> and verify your bottom line before closing the books.
                                </p>
                            </div>
                        </section>
                        <Separator />
                        <section className="space-y-6">
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-primary/10 rounded-lg"><ScanSearch className="h-5 w-5 text-primary" /></div>
                                <h3 className="text-2xl font-bold">4. The Duplicate Audit</h3>
                            </div>
                            <div className="prose prose-sm dark:prose-invert max-w-none text-muted-foreground leading-relaxed text-base">
                                <p>
                                    The <strong>Duplicate Audit</strong> toggle acts as an automated error-checker for your ledger. When activated, the system scans through all your transactions looking for entries that have identical details (e.g., the same date, contact, and amount). 
                                </p>
                                <p>
                                    It filters your ledger view to show <strong>only</strong> these potential duplicate transactions. This makes it incredibly easy to quickly spot double-entries (if you accidentally logged the same receipt twice or a bank sync imported an overlapping transaction) and delete the duplicate before it inflates your expenses or income artificially.
                                </p>
                            </div>
                        </section>
                        <Separator />
                        <section className="space-y-6">
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-primary/10 rounded-lg"><BookOpen className="h-5 w-5 text-primary" /></div>
                                <h3 className="text-2xl font-bold">5. The General Journal vs. BKS Ledgers</h3>
                            </div>
                            <div className="prose prose-sm dark:prose-invert max-w-none text-muted-foreground leading-relaxed text-base">
                                <p>
                                    In traditional accounting, a <strong>General Journal</strong> is where chronological entries are first recorded using complex double-entry debits and credits, which are then posted to ledgers. 
                                </p>
                                <p>
                                    In the Ogeemo BKS system, we eliminate this confusing abstraction. Your BKS Ledgers act as a direct, unified, and chronological diary of your business. If a mistake is made, you don't need to post complicated adjusting journal entries with reverse debits and credits—you simply edit or delete the incorrect entry directly. 
                                </p>
                                <p className="font-semibold text-foreground border-l-4 border-primary pl-4 my-6">
                                    Tax law does not mandate GAAP (Generally Accepted Accounting Principles) or complex double-entry methods for small businesses.
                                </p>
                                <p>
                                    The law simply requires that you keep a <em>reasonable, logical, and accurate</em> set of books that proves your income and expenses. The BKS system is designed around this exact standard: focusing on simplicity, truth, and evidence, making it completely logical and easy for business owners to understand.
                                </p>
                            </div>
                        </section>
                        <Separator />
                        <section className="space-y-6">
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-primary/10 rounded-lg"><Info className="h-5 w-5 text-primary" /></div>
                                <h3 className="text-2xl font-bold">6. The Audit Rationale Column</h3>
                            </div>
                            <div className="prose prose-sm dark:prose-invert max-w-none text-muted-foreground leading-relaxed text-base">
                                <p>
                                    You will notice an <strong>Audit Rationale</strong> column in your ledger. This is arguably the most critical piece of your defense. For a business expense to be legally deductible, or for incoming cash (such as a loan or a personal gift) to be deemed non-taxable, you must have a clear, documented rationale.
                                </p>
                                <p className="font-semibold text-foreground border-l-4 border-primary pl-4 my-6">
                                    In the absence of a recorded rationale, the Tax Man has the legal right to make their own assumptions.
                                </p>
                                <p>
                                    When the auditor assumes the worst (e.g. assuming a deposit is taxable income, or an expense is personal), the burden of proof falls entirely on <em>you</em>, the taxpayer, to prove them wrong. By filling out the rationale for your entries as they happen, you eliminate ambiguity and shut down the auditor's ability to make assumptions against you.
                                </p>
                            </div>
                        </section>
                        <Separator />
                        <section className="space-y-6">
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-primary/10 rounded-lg"><Scale className="h-5 w-5 text-primary" /></div>
                                <h3 className="text-2xl font-bold">7. The Result: Total Defense</h3>
                            </div>
                            <div className="prose prose-sm dark:prose-invert max-w-none text-muted-foreground leading-relaxed text-base">
                                <p>
                                    By maintaining a reconciled ledger with clear audit rationales, you build an impenetrable defense against any tax inquiry. Every entry is backed by physical bank evidence and a documented business purpose.
                                </p>
                                <p className="font-semibold text-foreground border-l-4 border-primary pl-4 my-6">
                                    The result is a Black Box of Evidence: a complete, chronological, and legally defensible record of your business financial activity.
                                </p>
                            </div>
                        </section>
                        <div className="bg-muted p-10 rounded-3xl border-2 border-dashed text-center space-y-4">
                            <p className="text-lg font-bold text-primary uppercase tracking-[0.2em]">The Ogeemo Mandate</p>
                            <p className="text-base text-muted-foreground italic leading-relaxed max-w-2xl mx-auto">
                                "Reconcile your ledger against your bank statement at least once a week. It takes 5 minutes but saves 5 days of stress during tax season."
                            </p>
                        </div>
                    </div>
                </ScrollArea>
                <DialogFooter className="p-6 border-t bg-muted/10 shrink-0">
                    <Button onClick={() => setIsPhilosophyDialogOpen(false)} className="w-full sm:w-auto h-14 px-12 font-bold shadow-xl text-lg">Back to General Ledger</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>

        <AlertDialog open={!!transactionToDelete} onOpenChange={(open) => !open && setTransactionToDelete(null)} >
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                    <AlertDialogDescription>This will permanently delete this ledger entry. This action cannot be undone.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={handleConfirmDelete} className="bg-destructive hover:bg-destructive/90">Delete</AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>

        <AlertDialog open={isBulkDeleteAlertOpen} onOpenChange={setIsBulkDeleteAlertOpen}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>Confirm Bulk Deletion</AlertDialogTitle>
                    <AlertDialogDescription>
                        You are about to permanently delete {selectedIds.length} ledger entries. This action will destroy the audit trail for these transactions and cannot be undone.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={handleBulkDelete} className="bg-destructive hover:bg-destructive/90">
                        Delete All Selected
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>

        <Dialog open={!!transactionToInspect} onOpenChange={(open) => { if (!open) setTransactionToInspect(null); }}>
            {transactionToInspect && (() => {
                const source = resolveSource(transactionToInspect);
                const catNum = transactionToInspect.transactionType === 'income'
                    ? (transactionToInspect as IncomeTransaction).incomeCategory
                    : (transactionToInspect as ExpenseTransaction).category;
                return (
                    <DialogContent className="max-w-2xl text-black">
                        <DialogHeader>
                            <DialogTitle className="flex items-center gap-2">
                                <ScanSearch className="h-5 w-5 text-primary" /> Original item
                            </DialogTitle>
                            <DialogDescription>
                                {source.kind === 'invoice' && 'This ledger entry was posted from an invoice payment.'}
                                {source.kind === 'bill' && 'This ledger entry was posted from a bill payment.'}
                                {source.kind === 'attachment' && 'This ledger entry was posted with an attached document.'}
                                {source.kind === 'manual' && 'This ledger entry was posted directly to the ledger.'}
                            </DialogDescription>
                        </DialogHeader>

                        <div className="space-y-4">
                            {source.kind === 'invoice' && (
                                <div className="rounded-md border border-primary/30 bg-primary/5 p-4 space-y-3">
                                    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary">Invoice — original document</p>
                                    <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm">
                                        <span className="text-muted-foreground">Invoice #</span>
                                        <span className="font-semibold">{source.invoice.invoiceNumber}</span>
                                        <span className="text-muted-foreground">Client</span>
                                        <span>{source.invoice.companyName}</span>
                                        <span className="text-muted-foreground">Invoice date</span>
                                        <span>{formatDateValue(source.invoice.invoiceDate)}</span>
                                        <span className="text-muted-foreground">Due date</span>
                                        <span>{formatDateValue(source.invoice.dueDate)}</span>
                                        <span className="text-muted-foreground">Total</span>
                                        <span className="font-mono">{formatCurrency(source.invoice.originalAmount)}</span>
                                        <span className="text-muted-foreground">Balance owing</span>
                                        <span className="font-mono">{formatCurrency(source.invoice.originalAmount - source.invoice.amountPaid)}</span>
                                    </div>
                                    <Button asChild size="sm" variant="outline">
                                        <Link href="/accounting/accounts-receivable">Find it in Accounts Receivable</Link>
                                    </Button>
                                </div>
                            )}

                            {source.kind === 'bill' && (
                                <div className="rounded-md border border-primary/30 bg-primary/5 p-4 space-y-3">
                                    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary">Bill — original document</p>
                                    <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm">
                                        <span className="text-muted-foreground">Bill #</span>
                                        <span className="font-semibold">{source.bill.invoiceNumber || '-'}</span>
                                        <span className="text-muted-foreground">Vendor</span>
                                        <span>{source.bill.vendor}</span>
                                        <span className="text-muted-foreground">Due date</span>
                                        <span>{formatDateValue(source.bill.dueDate)}</span>
                                        <span className="text-muted-foreground">Total</span>
                                        <span className="font-mono">{formatCurrency(source.bill.totalAmount)}</span>
                                        <span className="text-muted-foreground">Description</span>
                                        <span>{source.bill.description || '-'}</span>
                                    </div>
                                    <Button asChild size="sm" variant="outline">
                                        <Link href="/accounting/accounts-payable">Find it in Accounts Payable</Link>
                                    </Button>
                                </div>
                            )}

                            {source.kind === 'manual' && (
                                <div className="rounded-md border bg-muted/40 p-4 text-sm text-muted-foreground">
                                    This transaction was entered straight onto the ledger (Post Income, Post Expense, receipt import or reconciliation) — the posted entry below is the original record.
                                    {transactionToInspect.documentNumber && (
                                        <span> Reference: <span className="font-semibold text-foreground">{transactionToInspect.documentNumber}</span>.</span>
                                    )}
                                </div>
                            )}

                            {/^REC-/i.test(transactionToInspect.documentNumber || '') && !receiptIdFor(transactionToInspect) && (
                                <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-4 text-sm space-y-2" role="status">
                                    <p className="font-medium">No scan is stored for {transactionToInspect.documentNumber}.</p>
                                    <p className="text-muted-foreground">
                                        This receipt was added before scans were kept, or its scan was not stored. Open the original file again in
                                        Receipt Processor with <span className="font-medium">Open File</span>; it will be matched to this number and
                                        stored, and this entry will then show it.
                                    </p>
                                    <Button asChild size="sm" variant="outline">
                                        <Link href="/accounting/receipt-processor">Go to Receipt Processor</Link>
                                    </Button>
                                </div>
                            )}

                            {receiptIdFor(transactionToInspect) && (
                                <div className="rounded-md border border-primary/30 bg-primary/5 p-4 space-y-3 text-sm">
                                    <div className="flex items-center justify-between gap-3">
                                        <span className="flex items-center gap-2"><ScanSearch className="h-4 w-4 text-primary" /> Original scanned receipt</span>
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            onClick={() => setReceiptToView({ receiptId: receiptIdFor(transactionToInspect) as string, documentNumber: transactionToInspect.documentNumber })}
                                        >
                                            View larger
                                        </Button>
                                    </div>
                                    <ReceiptPreview
                                        key={receiptIdFor(transactionToInspect)}
                                        receiptId={receiptIdFor(transactionToInspect) as string}
                                        title={`Receipt ${transactionToInspect.documentNumber || ''}`.trim()}
                                        className="h-[26rem]"
                                    />
                                </div>
                            )}

                            {transactionToInspect.documentUrl && !receiptIdFor(transactionToInspect) && (
                                <div className="rounded-md border p-4 flex items-center justify-between gap-3 text-sm">
                                    <span className="flex items-center gap-2"><LinkIcon className="h-4 w-4 text-primary" /> Attached document</span>
                                    <Button asChild size="sm" variant="outline">
                                        <a href={transactionToInspect.documentUrl} target="_blank" rel="noopener noreferrer">Open attachment</a>
                                    </Button>
                                </div>
                            )}

                            <Separator />

                            <div className="space-y-2">
                                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">Posted ledger entry</p>
                                <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm">
                                    <span className="text-muted-foreground">Date</span>
                                    <span>{formatDateValue(transactionToInspect.date)}</span>
                                    <span className="text-muted-foreground">Type</span>
                                    <span>
                                        <Badge variant={transactionToInspect.transactionType === 'income' ? 'default' : 'destructive'} className="text-[10px] uppercase">{transactionToInspect.transactionType}</Badge>
                                    </span>
                                    <span className="text-muted-foreground">Contact</span>
                                    <span>{transactionToInspect.company}</span>
                                    <span className="text-muted-foreground">Category</span>
                                    <span>{getCategoryName(catNum, transactionToInspect.transactionType)}</span>
                                    {typeof transactionToInspect.preTaxAmount === 'number' && (
                                        <>
                                            <span className="text-muted-foreground">Pre-tax</span>
                                            <span className="font-mono">{formatCurrency(transactionToInspect.preTaxAmount)}</span>
                                            <span className="text-muted-foreground">Tax{transactionToInspect.taxType ? ` (${transactionToInspect.taxType})` : ''}</span>
                                            <span className="font-mono">{formatCurrency(transactionToInspect.taxAmount ?? 0)}</span>
                                        </>
                                    )}
                                    <span className="text-muted-foreground">Total</span>
                                    <span className="font-mono font-semibold">{formatCurrency(transactionToInspect.totalAmount)}</span>
                                    <span className="text-muted-foreground">Payment method</span>
                                    <span>{transactionToInspect.paymentMethod || '-'}</span>
                                    <span className="text-muted-foreground">Reconciled</span>
                                    <span>{transactionToInspect.isReconciled ? 'Yes — matched to bank record' : 'No'}</span>
                                    <span className="text-muted-foreground">Rationale</span>
                                    <span>{[transactionToInspect.description, transactionToInspect.explanation].filter(Boolean).join(' — ') || '-'}</span>
                                </div>
                            </div>
                        </div>

                        <DialogFooter>
                            <Button variant="outline" onClick={() => { const t = transactionToInspect; setTransactionToInspect(null); if (t) handleEdit(t); }}>
                                <Pencil className="mr-2 h-4 w-4" /> Edit Details
                            </Button>
                            <Button onClick={() => setTransactionToInspect(null)}>Close</Button>
                        </DialogFooter>
                    </DialogContent>
                );
            })()}
        </Dialog>

        <ReceiptViewerDialog
            receiptId={receiptToView?.receiptId ?? null}
            documentNumber={receiptToView?.documentNumber}
            onClose={() => setReceiptToView(null)}
        />

        <ContactFormDialog
            isOpen={isContactFormOpen}
            onOpenChange={setIsContactFormOpen}
            contactToEdit={null}
            folders={contactFolders}
            onFoldersChange={setContactFolders}
            onSave={loadData}
            companies={companies}
            onCompaniesChange={setCompanies}
            customIndustries={customIndustries}
            onCustomIndustriesChange={setCustomIndustries}
        />
    </div>
  );
}
