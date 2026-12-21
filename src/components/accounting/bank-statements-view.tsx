'use client';

import * as React from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { 
    Plus, 
    ShieldCheck, 
    LoaderCircle, 
    Check, 
    MoreVertical, 
    Pencil, 
    Trash2, 
    ArrowRight,
    Landmark,
    X,
    Upload,
    ChevronLeft,
    FileSpreadsheet,
    Search,
    TrendingUp,
    TrendingDown,
    Activity,
    ArrowUpDown,
    ArrowUpZA,
    ArrowDownAZ,
    BookOpen,
    CreditCard,
    Wallet,
    CheckCircle2,
    Clock,
    GitMerge,
    ChevronDown,
    ChevronUp,
    AlertTriangle,
    Scale,
} from 'lucide-react';
import { AccountingPageHeader } from '@/components/accounting/page-header';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn, formatCurrency } from '@/lib/utils';
import { parseBankCsv } from '@/lib/bank-csv';
import { mergeStatementRows, toStatementRow, uploadSummary, type StatementRow } from '@/lib/bank-statement-rows';
import { useToast } from '@/hooks/use-toast';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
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
import { Separator } from '@/components/ui/separator';
import { useAuth } from '@/context/auth-context';
import { 
    getCompanies, 
    getExpenseCategories, 
    getIncomeCategories, 
    getIncomeTransactions,
    getExpenseTransactions,
    getInvoices,
    getPayableBills,
    reconcileLedgerEntry,
    type Company, 
    type ExpenseCategory, 
    type IncomeCategory,
    type IncomeTransaction,
    type ExpenseTransaction,
    type Invoice,
    type PayableBill,
    type TaxType,
    getTaxTypes,
    getInternalAccounts,
    addInternalAccount,
    updateInternalAccount,
    deleteInternalAccount,
    type InternalAccount
} from '@/core/accounting-service';
import { getContacts, type Contact } from '@/services/contact-service';
import { getFolders as getContactFolders, type FolderData } from '@/services/contact-folder-service';
import { getIndustries, type Industry } from '@/services/industry-service';
import { checkOpeningBalance, summarizeCash } from '@/lib/cash-balance';
import { resolveDefaultExpanded, type RolePresetId } from '@/lib/progressive-disclosure';
import { ReconciliationWizard } from '@/components/accounting/reconciliation-wizard';
import { HelcimBankAccountsBanner } from '@/components/accounting/helcim-info-sheet';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const ContactFormDialog = dynamic(() => import('@/components/contacts/contact-form-dialog'), {
  ssr: false,
  loading: () => <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"><LoaderCircle className="h-10 w-10 animate-spin text-white" /></div>,
});

type BankTransaction = StatementRow;



const emptyAccountForm = {
    name: '',
    bankName: '',
    type: 'Bank' as InternalAccount['type'],
    businessType: 'Business' as "Business" | "Personal",
    institutionNumber: '',
    transitNumber: '',
    accountNumber: '',
    openingBalance: '',
    openingBalanceDate: '',
};

export function BankStatementsView({ rolePreset = 'default' }: { rolePreset?: RolePresetId } = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const accountIdParam = searchParams.get('accountId');

  const [accounts, setAccounts] = React.useState<InternalAccount[]>([]);
  const [isAccountDialogOpen, setIsAccountDialogOpen] = React.useState(false);
  const [showRoutingDetails, setShowRoutingDetails] = React.useState(() =>
    resolveDefaultExpanded('bankAccountRoutingDetails', rolePreset),
  );
  const [accountForm, setAccountForm] = React.useState(emptyAccountForm);
  const [editingAccount, setEditingAccount] = React.useState<InternalAccount | null>(null);
  const [accountToDelete, setAccountToDelete] = React.useState<InternalAccount | null>(null);
  const [isDeleteAlertOpen, setIsDeleteAlertOpen] = React.useState(false);
  
  const [companies, setCompanies] = React.useState<Company[]>([]);
  const [expenseCategories, setExpenseCategories] = React.useState<ExpenseCategory[]>([]);
  const [incomeCategories, setIncomeCategories] = React.useState<IncomeCategory[]>([]);
  const [incomeLedger, setIncomeLedger] = React.useState<IncomeTransaction[]>([]);
  const [expenseLedger, setExpenseLedger] = React.useState<ExpenseTransaction[]>([]);
  const [invoices, setInvoices] = React.useState<Invoice[]>([]);
  const [payableBills, setPayableBills] = React.useState<PayableBill[]>([]);
  const [bankTransactions, setBankTransactions] = React.useState<BankTransaction[]>([]);
  const [isLoadingData, setIsLoadingData] = React.useState(true);
  const [activeDetailTab, setActiveDetailTab] = React.useState<'register' | 'statement'>('register');
  const [registerFilter, setRegisterFilter] = React.useState<'all' | 'unreconciled' | 'reconciled'>('all');
  const [isReconcileWizardOpen, setIsReconcileWizardOpen] = React.useState(false);
  const [reconcileWizardAccountId, setReconcileWizardAccountId] = React.useState<string | undefined>(undefined);

  const [isContactFormOpen, setIsContactFormOpen] = React.useState(false);
  const [contactFolders, setContactFolders] = React.useState<FolderData[]>([]);
  const [customIndustries, setCustomIndustries] = React.useState<Industry[]>([]);
  const [contacts, setContacts] = React.useState<Contact[]>([]);
  const [taxTypes, setTaxTypes] = React.useState<TaxType[]>([]);

  const [sortConfig, setSortConfig] = React.useState<{ key: keyof BankTransaction; direction: 'asc' | 'desc' } | null>({ key: 'date', direction: 'desc' });
  const [searchQuery, setSearchQuery] = React.useState("");

  const { user } = useAuth();
  const { toast } = useToast();
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const loadData = React.useCallback(async () => {
    if (!user) {
        setIsLoadingData(false);
        return;
    }
    setIsLoadingData(true);
    try {
        const [
            fetchedAccounts,
            fetchedCompanies,
            fetchedExpenseCategories,
            fetchedIncomeCategories,
            fetchedIncome,
            fetchedExpenses,
            fetchedInvoices,
            fetchedBills,
            fetchedFolders,
            fetchedIndustries,
            fetchedContacts,
            fetchedTaxTypes,
        ] = await Promise.all([
            getInternalAccounts(user.uid),
            getCompanies(user.uid),
            getExpenseCategories(user.uid),
            getIncomeCategories(user.uid),
            getIncomeTransactions(user.uid),
            getExpenseTransactions(user.uid),
            getInvoices(user.uid),
            getPayableBills(user.uid),
            getContactFolders(user.uid),
            getIndustries(user.uid),
            getContacts(),
            getTaxTypes(user.uid)
        ]);
        setAccounts(fetchedAccounts);
        setCompanies(fetchedCompanies);
        setExpenseCategories(fetchedExpenseCategories);
        setIncomeCategories(fetchedIncomeCategories);
        setIncomeLedger(fetchedIncome);
        setExpenseLedger(fetchedExpenses);
        setInvoices(fetchedInvoices);
        setPayableBills(fetchedBills);
        setContactFolders(fetchedFolders);
        setCustomIndustries(fetchedIndustries);
        setContacts(fetchedContacts);
        setTaxTypes(fetchedTaxTypes);
    } catch (error: any) {
        console.error("Bank Hub Load Error:", error);
    } finally {
        setIsLoadingData(false);
    }
  }, [user]);

  React.useEffect(() => {
    loadData();
  }, [loadData]);

  const requestSort = (key: keyof BankTransaction) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const cashSummary = React.useMemo(
    () => summarizeCash(accounts, incomeLedger, expenseLedger),
    [accounts, incomeLedger, expenseLedger],
  );

  const accountBalanceById = React.useMemo(() => {
    const map = new Map<string, (typeof cashSummary.accounts)[number]>();
    for (const item of cashSummary.accounts) {
      map.set(item.account.id, item);
    }
    return map;
  }, [cashSummary]);

  const accountEntriesById = React.useMemo(() => {
    const norm = (v?: string) => (v || '').trim().toLowerCase();
    const map = new Map<
      string,
      Array<{
        id: string;
        date: string;
        direction: 'in' | 'out';
        counterparty: string;
        description: string;
        category: string;
        amount: number;
        isReconciled: boolean;
        bankReferenceId?: string;
      }>
    >();

    for (const acc of accounts) {
      const idKey = norm(acc.id);
      const nameKey = norm(acc.name);
      const rows: Array<{
        id: string;
        date: string;
        direction: 'in' | 'out';
        counterparty: string;
        description: string;
        category: string;
        amount: number;
        isReconciled: boolean;
        bankReferenceId?: string;
      }> = [];

      for (const inc of incomeLedger) {
        const target = norm(inc.depositedTo);
        if (target === idKey || target === nameKey) {
          rows.push({
            id: inc.id,
            date: inc.date,
            direction: 'in',
            counterparty: inc.company || 'Client',
            description: inc.description || inc.documentNumber || 'Deposit / Income',
            category: inc.incomeCategory || 'Income',
            amount: Number(inc.totalAmount) || 0,
            isReconciled: Boolean(inc.isReconciled),
            bankReferenceId: inc.bankReferenceId,
          });
        }
      }

      for (const exp of expenseLedger) {
        const target = norm(exp.paidFrom);
        if (target === idKey || target === nameKey) {
          rows.push({
            id: exp.id,
            date: exp.date,
            direction: 'out',
            counterparty: exp.company || 'Vendor',
            description: exp.description || exp.documentNumber || 'Payment / Expense',
            category: exp.category || 'Expense',
            amount: Number(exp.totalAmount) || 0,
            isReconciled: Boolean(exp.isReconciled),
            bankReferenceId: exp.bankReferenceId,
          });
        }
      }

      rows.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      map.set(acc.id, rows);
    }

    return map;
  }, [accounts, incomeLedger, expenseLedger]);

  const totalReconciliationStats = React.useMemo(() => {
    let reconciled = 0;
    let unreconciled = 0;
    for (const rows of accountEntriesById.values()) {
      for (const r of rows) {
        if (r.isReconciled) reconciled += 1;
        else unreconciled += 1;
      }
    }
    return { reconciled, unreconciled };
  }, [accountEntriesById]);

  const { selectedAccount, transactions, totalDebits, totalCredits, netDifference } = React.useMemo(() => {
    const acc = accounts.find(a => a.id === accountIdParam);
    let txs = bankTransactions.filter(txn => txn.accountId === accountIdParam);
    
    if (searchQuery.trim()) {
        const term = searchQuery.toLowerCase().trim();
        txs = txs.filter(t => 
            t.name.toLowerCase().includes(term) || 
            t.memo.toLowerCase().includes(term) || 
            t.transactionType.toLowerCase().includes(term) ||
            t.amount.toFixed(2).includes(term) ||
            Math.abs(t.amount).toFixed(2).includes(term)
        );
    }

    const debits = txs.filter(t => t.amount < 0).reduce((sum, t) => sum + t.amount, 0);
    const credits = txs.filter(t => t.amount > 0).reduce((sum, t) => sum + t.amount, 0);
    const diff = credits + debits;

    if (sortConfig) {
        txs = [...txs].sort((a, b) => {
            let aValue: any = a[sortConfig.key];
            let bValue: any = b[sortConfig.key];

            if (sortConfig.key === 'date') {
                aValue = new Date(a.date).getTime();
                bValue = new Date(b.date).getTime();
            }

            if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1;
            if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1;
            return 0;
        });
    }
    
    return { 
        selectedAccount: acc,
        transactions: txs, 
        totalDebits: Math.abs(debits),
        totalCredits: credits,
        netDifference: diff
    };
  }, [bankTransactions, accountIdParam, accounts, sortConfig, searchQuery]);

  const selectedAccountEntries = React.useMemo(() => {
    if (!accountIdParam) return [];
    const all = accountEntriesById.get(accountIdParam) || [];
    return all.filter((entry) => {
      if (registerFilter === 'reconciled' && !entry.isReconciled) return false;
      if (registerFilter === 'unreconciled' && entry.isReconciled) return false;
      if (searchQuery.trim()) {
        const term = searchQuery.toLowerCase().trim();
        return (
          entry.counterparty.toLowerCase().includes(term) ||
          entry.description.toLowerCase().includes(term) ||
          entry.category.toLowerCase().includes(term) ||
          entry.amount.toFixed(2).includes(term)
        );
      }
      return true;
    });
  }, [accountEntriesById, accountIdParam, registerFilter, searchQuery]);

  const handleOpenReconcileWizard = (accountId?: string) => {
    setReconcileWizardAccountId(accountId);
    setIsReconcileWizardOpen(true);
  };

  const handleQuickMarkReconciled = async (entryId: string, direction: 'in' | 'out') => {
    if (!selectedAccount) return;
    try {
      await reconcileLedgerEntry(
        entryId,
        direction === 'in' ? 'income' : 'expense',
        `MANUAL-REC-${new Date().toISOString().slice(0, 10)}`,
        selectedAccount.name,
      );
      toast({
        title: 'Entry Marked Reconciled',
        description: `Verified against ${selectedAccount.name}.`,
      });
      await loadData();
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Could Not Reconcile Entry',
        description: error?.message || 'Please try again.',
      });
    }
  };

  const handleOpenAccountDialog = (account?: InternalAccount) => {
      if (account) {
          setEditingAccount(account);
          setAccountForm({
              name: account.name,
              bankName: account.bankName || '',
              type: account.type || 'Bank',
              businessType: account.businessType || 'Business',
              institutionNumber: account.institutionNumber || '',
              transitNumber: account.transitNumber || '',
              accountNumber: account.accountNumber || '',
              openingBalance: account.openingBalance !== undefined ? String(account.openingBalance) : '',
              openingBalanceDate: account.openingBalanceDate || '',
          });
          const hasRouting = Boolean(account.institutionNumber || account.transitNumber || account.accountNumber);
          setShowRoutingDetails(hasRouting || resolveDefaultExpanded('bankAccountRoutingDetails', rolePreset));
      } else {
          setEditingAccount(null);
          setAccountForm(emptyAccountForm);
          setShowRoutingDetails(resolveDefaultExpanded('bankAccountRoutingDetails', rolePreset));
      }
      setIsAccountDialogOpen(true);
  };

  const handleSaveAccount = async () => {
      if (!user) return;
      
      const isBankOrCard = accountForm.type === 'Bank' || accountForm.type === 'Credit Card';
      
      if (!accountForm.name.trim() || (isBankOrCard && !accountForm.bankName.trim())) {
          toast({ variant: 'destructive', title: 'Missing Required Fields', description: 'Please enter an Account Nickname and Bank / Card Issuer name.' });
          return;
      }
      
      // An opening balance needs the day it was true (so earlier ledger entries are not counted twice).
      const opening = checkOpeningBalance(accountForm.openingBalance, accountForm.openingBalanceDate);
      if (opening.error !== null) {
          toast({ variant: 'destructive', title: 'Check the opening balance', description: opening.error });
          return;
      }

      try {
          const accountData: Partial<InternalAccount> = {
              ...(opening.amount !== null ? { openingBalance: opening.amount, openingBalanceDate: opening.date } : {}),
              name: accountForm.name.trim(),
              bankName: accountForm.bankName.trim(),
              businessType: accountForm.businessType,
              type: accountForm.type,
              userId: user.uid,
          };

          if (accountForm.type === 'Bank') {
              if (accountForm.institutionNumber.trim()) accountData.institutionNumber = accountForm.institutionNumber.trim();
              if (accountForm.transitNumber.trim()) accountData.transitNumber = accountForm.transitNumber.trim();
              if (accountForm.accountNumber.trim()) accountData.accountNumber = accountForm.accountNumber.trim();
          } else if (accountForm.type === 'Credit Card') {
              if (accountForm.accountNumber.trim()) accountData.accountNumber = accountForm.accountNumber.trim();
          }

          if (editingAccount) {
              await updateInternalAccount(editingAccount.id, accountData);
              setAccounts(prev => prev.map(a => a.id === editingAccount.id ? { ...a, ...accountData } : a));
              toast({ title: 'Account Updated', description: 'Account details have been saved.' });
          } else {
              const savedAccount = await addInternalAccount(accountData as Omit<InternalAccount, 'id'>);
              setAccounts(prev => [...prev, savedAccount]);
              toast({ title: 'Account Added', description: 'New account is ready for use.' });
          }
          setIsAccountDialogOpen(false);
      } catch (error: any) {
          toast({ variant: 'destructive', title: 'Action Failed', description: error.message });
      }
  };

  const handleConfirmDeleteAccount = async () => {
      if (!accountToDelete) return;
      try {
          await deleteInternalAccount(accountToDelete.id);
          setAccounts(prev => prev.filter(a => a.id !== accountToDelete.id));
          toast({ title: 'Account Deleted', description: 'Financial node removed from registry.' });
      } catch (error: any) {
          toast({ variant: 'destructive', title: 'Deletion Failed', description: error.message });
      } finally {
          setAccountToDelete(null);
          setIsDeleteAlertOpen(false);
      }
  };

  const handleContactSave = (savedContact: Contact, isEditing: boolean) => {
    setContacts(prev => isEditing ? prev.map(c => c.id === savedContact.id ? savedContact : c) : [savedContact, ...prev]);
    setIsContactFormOpen(false);
  };

  const handleCsvUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    const accountId = accountIdParam;
    if (event.target) event.target.value = '';
    if (!file || !accountId) return;

    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            // The same reader the reconciliation wizard uses: a quoted comma does not shift the columns,
            // amounts like 1,250.00 are read, bad rows are reported, and row ids come from the row itself.
            const parsed = parseBankCsv(e.target?.result as string);
            if (parsed.rows.length === 0) {
                throw new Error(parsed.skipped.length > 0
                    ? `No usable rows. First problem: line ${parsed.skipped[0].line}: ${parsed.skipped[0].reason}.`
                    : 'No transactions were found in that file. The columns are Date, Type, Name, Memo and Amount.');
            }
            const result = mergeStatementRows(bankTransactions, parsed.rows.map(row => toStatementRow(row, accountId)));
            setBankTransactions(result.merged);
            toast({ title: 'Statement read', description: uploadSummary(parsed, result) });
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Could not read the statement', description: error.message });
        }
    };
    reader.onerror = () => toast({ variant: 'destructive', title: 'Could not read the file', description: 'Try saving it as a CSV again.' });
    reader.readAsText(file);
  };

  const handleSelectAccount = (id: string) => {
      router.push(`/accounting/bank-statements?accountId=${id}`);
  };

  const handleBackToAccounts = () => {
      router.push(`/accounting/bank-statements`);
  };

  const commonDialogs = (
    <React.Fragment>
        <Dialog open={isAccountDialogOpen} onOpenChange={setIsAccountDialogOpen}>
            <DialogContent className="sm:max-w-lg overflow-hidden flex flex-col p-0 text-black">
                <DialogHeader className="p-6 bg-primary/5 border-b shrink-0">
                    <DialogTitle>{editingAccount ? 'Edit Account Details' : 'Add Bank or Credit Card Account'}</DialogTitle>
                    <DialogDescription>
                        {editingAccount ? 'Update details and opening balance for this account.' : 'Add a business bank account, credit card, or cash fund.'}
                    </DialogDescription>
                </DialogHeader>
                <div className="p-6 space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label>Account Type</Label>
                            <Select value={accountForm.type} onValueChange={(v: any) => setAccountForm(p => ({...p, type: v}))}>
                                <SelectTrigger className="h-11">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="Bank">Bank Account</SelectItem>
                                    <SelectItem value="Credit Card">Credit Card</SelectItem>
                                    <SelectItem value="Cash">Cash / Petty Cash Fund</SelectItem>
                                    <SelectItem value="Other">Other Asset/Liability</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2">
                            <Label>Categorization</Label>
                            <Select value={accountForm.businessType} onValueChange={(v: any) => setAccountForm(p => ({...p, businessType: v}))}>
                                <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="Business">Business Operations</SelectItem>
                                    <SelectItem value="Personal">Personal Account</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label>Account Nickname</Label>
                            <Input value={accountForm.name} onChange={e => setAccountForm(p => ({...p, name: e.target.value}))} placeholder="e.g., Primary Chequing" />
                        </div>
                        {(accountForm.type === 'Bank' || accountForm.type === 'Credit Card') && (
                            <div className="space-y-2">
                                <Label>{accountForm.type === 'Bank' ? 'Bank Name' : 'Card Issuer'}</Label>
                                <Input value={accountForm.bankName} onChange={e => setAccountForm(p => ({...p, bankName: e.target.value}))} placeholder={accountForm.type === 'Bank' ? 'e.g., RBC, TD, BMO' : 'e.g., Visa, Mastercard, Amex'} />
                            </div>
                        )}
                    </div>

                    <Separator />
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label>Opening Balance (Optional)</Label>
                            <Input type="number" step="0.01" value={accountForm.openingBalance} onChange={e => setAccountForm(p => ({...p, openingBalance: e.target.value}))} placeholder="0.00" />
                        </div>
                        <div className="space-y-2">
                            <Label>As Of Date</Label>
                            <Input type="date" value={accountForm.openingBalanceDate} onChange={e => setAccountForm(p => ({...p, openingBalanceDate: e.target.value}))} />
                        </div>
                        <p className="col-span-2 text-xs text-muted-foreground">
                            What the account held on that day. Your book balance adds deposits and subtracts payments recorded on or after this date. For a credit card, enter what was owed as a negative number.
                        </p>
                    </div>

                    {(accountForm.type === 'Bank' || accountForm.type === 'Credit Card') && (
                        <div className="pt-1">
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-8 px-2 text-xs font-semibold text-primary hover:bg-primary/5"
                                onClick={() => setShowRoutingDetails((prev) => !prev)}
                            >
                                {showRoutingDetails ? (
                                    <>
                                        <ChevronUp className="mr-1.5 h-3.5 w-3.5" />
                                        Hide Routing, Transit & Account Numbers
                                    </>
                                ) : (
                                    <>
                                        <ChevronDown className="mr-1.5 h-3.5 w-3.5" />
                                        + Add Routing, Transit & Account Numbers (Optional)
                                    </>
                                )}
                            </Button>

                            {showRoutingDetails && accountForm.type === 'Bank' && (
                                <div className="mt-3 grid grid-cols-3 gap-3 rounded-lg border bg-muted/20 p-3">
                                    <div className="space-y-1.5">
                                        <Label className="text-xs">Institution #</Label>
                                        <Input value={accountForm.institutionNumber} onChange={e => setAccountForm(p => ({...p, institutionNumber: e.target.value}))} placeholder="e.g., 003" />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label className="text-xs">Transit #</Label>
                                        <Input value={accountForm.transitNumber} onChange={e => setAccountForm(p => ({...p, transitNumber: e.target.value}))} placeholder="e.g., 12345" />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label className="text-xs">Account # (or last 4)</Label>
                                        <Input value={accountForm.accountNumber} onChange={e => setAccountForm(p => ({...p, accountNumber: e.target.value}))} placeholder="e.g., 4821" />
                                    </div>
                                </div>
                            )}

                            {showRoutingDetails && accountForm.type === 'Credit Card' && (
                                <div className="mt-3 rounded-lg border bg-muted/20 p-3 space-y-1.5">
                                    <Label className="text-xs">Card Number (Last 4 digits)</Label>
                                    <Input value={accountForm.accountNumber} onChange={e => setAccountForm(p => ({...p, accountNumber: e.target.value}))} placeholder="e.g., 4242" />
                                </div>
                            )}
                        </div>
                    )}
                </div>
                <DialogFooter className="p-6 border-t bg-muted/10">
                    <Button variant="ghost" onClick={() => setIsAccountDialogOpen(false)}>Cancel</Button>
                    <Button onClick={handleSaveAccount}>{editingAccount ? 'Save Changes' : 'Add Account'}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>

        <ReconciliationWizard
            isOpen={isReconcileWizardOpen}
            onOpenChange={setIsReconcileWizardOpen}
            incomeLedger={incomeLedger}
            expenseLedger={expenseLedger}
            invoices={invoices}
            payableBills={payableBills}
            incomeCategories={incomeCategories}
            expenseCategories={expenseCategories}
            companies={companies}
            initialAccountId={reconcileWizardAccountId}
            onSuccess={() => {
                void loadData();
            }}
        />

        <ContactFormDialog
            isOpen={isContactFormOpen}
            onOpenChange={setIsContactFormOpen}
            contactToEdit={null}
            folders={contactFolders}
            onFoldersChange={setContactFolders}
            onSave={handleContactSave}
            companies={companies}
            onCompaniesChange={setCompanies}
            customIndustries={customIndustries}
            onCustomIndustriesChange={setCustomIndustries}
        />

        <AlertDialog open={isDeleteAlertOpen} onOpenChange={setIsDeleteAlertOpen}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                    <AlertDialogDescription>
                        This will permanently delete the account <strong className="font-bold">"{accountToDelete?.name}"</strong> from your registry. This action cannot be undone.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={handleConfirmDeleteAccount} className="bg-destructive hover:bg-destructive/90">Delete Account</AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    </React.Fragment>
  );

  if (!accountIdParam) {
      return (
        <React.Fragment>
            <div className="p-4 sm:p-6 space-y-6 text-black min-h-full bg-muted/5">
                <AccountingPageHeader pageTitle="Bank & Credit Card Accounts" />
                <header className="text-center">
                    <div className="flex items-center justify-center gap-2">
                        <h1 className="text-4xl font-bold font-headline text-primary tracking-tight">Bank & Credit Card Accounts</h1>
                    </div>
                    <p className="text-muted-foreground max-w-2xl mx-auto mt-2">
                        Manage your business bank accounts, credit cards, book balances, and reconcile CSV statements against your books.
                    </p>
                </header>

                <div className="max-w-5xl mx-auto space-y-6">
                    <HelcimBankAccountsBanner />

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        <Card className="border-primary/20 bg-primary/5 shadow-sm">
                            <CardContent className="p-4">
                                <p className="text-[10px] uppercase font-bold text-primary tracking-widest flex items-center gap-1.5">
                                    <Landmark className="h-3.5 w-3.5" /> Total Business Cash
                                </p>
                                <p className="mt-1 font-mono text-2xl font-bold text-foreground">
                                    {formatCurrency(cashSummary.totalCash)}
                                </p>
                                <p className="text-[11px] text-muted-foreground mt-0.5">
                                    Across business bank & cash accounts
                                </p>
                            </CardContent>
                        </Card>

                        <Card className="border-amber-200 bg-amber-50/50 shadow-sm">
                            <CardContent className="p-4">
                                <p className="text-[10px] uppercase font-bold text-amber-800 tracking-widest flex items-center gap-1.5">
                                    <CreditCard className="h-3.5 w-3.5" /> Credit Card Owing
                                </p>
                                <p className="mt-1 font-mono text-2xl font-bold text-amber-900">
                                    {formatCurrency(cashSummary.creditCardOwing)}
                                </p>
                                <p className="text-[11px] text-amber-800/80 mt-0.5">
                                    Current business card balances
                                </p>
                            </CardContent>
                        </Card>

                        <Card className="border-green-200 bg-green-50/50 shadow-sm">
                            <CardContent className="p-4">
                                <p className="text-[10px] uppercase font-bold text-green-800 tracking-widest flex items-center gap-1.5">
                                    <CheckCircle2 className="h-3.5 w-3.5" /> Reconciled Entries
                                </p>
                                <p className="mt-1 font-mono text-2xl font-bold text-green-900">
                                    {totalReconciliationStats.reconciled}
                                    <span className="text-xs font-normal text-muted-foreground ml-1.5">
                                        ({totalReconciliationStats.unreconciled} unreconciled)
                                    </span>
                                </p>
                                <p className="text-[11px] text-green-800/80 mt-0.5">
                                    Matched against statements
                                </p>
                            </CardContent>
                        </Card>

                        <Card className="border-muted bg-background shadow-sm">
                            <CardContent className="p-4 flex flex-col justify-between h-full">
                                <div>
                                    <p className="text-[10px] uppercase font-bold text-muted-foreground tracking-widest flex items-center gap-1.5">
                                        <Scale className="h-3.5 w-3.5 text-primary" /> Statement Reconciliation
                                    </p>
                                    <p className="text-xs text-muted-foreground mt-1">
                                        Match bank CSV rows to Invoices, Bills & Ledger entries.
                                    </p>
                                </div>
                                <Button
                                    size="sm"
                                    className="mt-2 w-full h-8 text-xs font-semibold"
                                    onClick={() => handleOpenReconcileWizard()}
                                >
                                    <GitMerge className="mr-1.5 h-3.5 w-3.5" /> Reconcile CSV Statement
                                </Button>
                            </CardContent>
                        </Card>
                    </div>
                    {cashSummary.unassigned.count > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50/80 px-4 py-3 text-xs text-amber-950">
                            <div className="flex items-center gap-2">
                                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                                <span>
                                    <strong>{cashSummary.unassigned.count} ledger {cashSummary.unassigned.count === 1 ? 'entry' : 'entries'}</strong> ({formatCurrency(cashSummary.unassigned.net)} net) were recorded without a specific account name. Reconciling a statement or editing those entries in the BKS Ledger will assign them to the right account.
                                </span>
                            </div>
                            <Button asChild variant="outline" size="sm" className="h-7 text-xs border-amber-400 bg-white">
                                <Link href="/accounting/ledgers">Review in BKS Ledger</Link>
                            </Button>
                        </div>
                    )}

                    <Card className="shadow-lg border-primary/10">
                        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                                <CardTitle>Your Accounts</CardTitle>
                                <CardDescription>Select an account to view its register, book balance, or reconcile a CSV bank statement</CardDescription>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                <Button asChild variant="outline" size="sm">
                                    <Link href="/accounting/reports/bank-reconciliation">
                                        <Scale className="mr-2 h-4 w-4" /> Reconciliation Report
                                    </Link>
                                </Button>
                                <Button asChild variant="outline" size="sm">
                                    <Link href="/accounting/ledgers">
                                        <BookOpen className="mr-2 h-4 w-4" /> BKS Ledger
                                    </Link>
                                </Button>
                                <Button size="sm" onClick={() => handleOpenAccountDialog()}>
                                    <Plus className="mr-1.5 h-4 w-4" /> Add Account
                                </Button>
                            </div>
                        </CardHeader>
                        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {accounts.map(account => {
                                const Icon = account.type === 'Credit Card' ? CreditCard : account.type === 'Cash' ? Wallet : Landmark;
                                const bal = accountBalanceById.get(account.id);
                                const entries = accountEntriesById.get(account.id) || [];
                                const recCount = entries.filter((e) => e.isReconciled).length;
                                const unrecCount = entries.length - recCount;
                                const bookBalance = bal ? bal.balance : Number(account.openingBalance) || 0;
                                return (
                                    <Card 
                                        key={account.id} 
                                        className="group border-muted hover:border-primary hover:shadow-md transition-all relative overflow-hidden"
                                    >
                                        <CardContent className="p-5 space-y-4">
                                            <div className="flex items-start justify-between gap-2 pr-8">
                                                <div className="space-y-1 cursor-pointer" onClick={() => handleSelectAccount(account.id)}>
                                                    <div className="flex items-center gap-2">
                                                        <Icon className="h-5 w-5 text-primary shrink-0" />
                                                        <h3 className="font-bold text-lg leading-tight">{account.name}</h3>
                                                    </div>
                                                    <p className="text-xs text-muted-foreground">
                                                        {account.bankName || account.type}
                                                        {account.accountNumber ? ` • Ending in ${account.accountNumber.slice(-4)}` : ''}
                                                    </p>
                                                    <div className="flex flex-wrap gap-1.5 pt-1">
                                                        <Badge variant="outline" className="text-[9px] uppercase font-bold tracking-widest">{account.type}</Badge>
                                                        <Badge variant={account.businessType === 'Business' ? 'default' : 'secondary'} className="text-[9px] uppercase font-bold tracking-widest">{account.businessType || 'Business'}</Badge>
                                                        <Badge variant="outline" className={cn("text-[9px] font-semibold", unrecCount > 0 ? "border-amber-300 bg-amber-50 text-amber-900" : "border-green-200 bg-green-50 text-green-800")}>
                                                            {recCount} reconciled • {unrecCount} unreconciled
                                                        </Badge>
                                                    </div>
                                                </div>

                                                <div className="text-right shrink-0">
                                                    <p className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Book Balance</p>
                                                    <p className={cn("font-mono text-xl font-bold", bookBalance < 0 ? "text-amber-700" : "text-foreground")}>
                                                        {formatCurrency(bookBalance)}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t">
                                                <Button type="button" variant="ghost" size="sm" className="h-8 px-2.5 text-xs font-semibold text-primary" onClick={() => handleSelectAccount(account.id)}>
                                                    Open Register & Activity <ArrowRight className="ml-1 h-3.5 w-3.5" />
                                                </Button>
                                                <Button type="button" variant="outline" size="sm" className="h-8 px-2.5 text-xs" onClick={() => handleOpenReconcileWizard(account.id)}>
                                                    <GitMerge className="mr-1.5 h-3.5 w-3.5" /> Reconcile CSV
                                                </Button>
                                            </div>
                                        </CardContent>
                                        <div className="absolute top-2 right-2 transition-opacity">
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button variant="ghost" size="icon" className="h-8 w-8">
                                                        <MoreVertical className="h-4 w-4" />
                                                    </Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="end">
                                                    <DropdownMenuItem onSelect={() => handleOpenAccountDialog(account)}>
                                                        <Pencil className="mr-2 h-4 w-4" /> Edit Details
                                                    </DropdownMenuItem>
                                                    <DropdownMenuSeparator />
                                                    <DropdownMenuItem onSelect={() => { setAccountToDelete(account); setIsDeleteAlertOpen(true); }} className="text-destructive">
                                                        <Trash2 className="mr-2 h-4 w-4" /> Delete Account
                                                    </DropdownMenuItem>
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </div>
                                    </Card>
                                );
                            })}
                            {accounts.length === 0 && !isLoadingData && (
                                <div className="col-span-full py-12 text-center border-2 border-dashed rounded-xl">
                                    <OgeemoIcon name="bank-and-credit-card-accounts" className="h-14 w-14 mx-auto mb-2" />
                                    <p className="font-bold">No bank or credit card accounts added yet.</p>
                                    <p className="text-xs text-muted-foreground mt-1">Click &quot;Add Account&quot; to set up your first business chequing, savings, or credit card account.</p>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>
            </div>
            {commonDialogs}
        </React.Fragment>
      );
  }

  const selectedBalance = selectedAccount ? accountBalanceById.get(selectedAccount.id) : undefined;
  const selectedBookBalance = selectedBalance
    ? selectedBalance.balance
    : Number(selectedAccount?.openingBalance) || 0;

  return (
    <div className="p-4 sm:p-6 space-y-6 text-black bg-background min-screen">
        <AccountingPageHeader pageTitle="Account Activity & Statement Reconciliation" />
        
        <header className="flex flex-col md:flex-row items-center justify-between gap-4 mb-4">
            <div className="flex items-center gap-4">
                <Button variant="outline" size="sm" onClick={handleBackToAccounts} className="h-10">
                    <ChevronLeft className="mr-2 h-4 w-4" /> Back to Accounts
                </Button>
                <div className="text-left">
                    <h1 className="text-3xl font-bold font-headline text-primary leading-none tracking-tight">
                        {selectedAccount?.name || 'Account Activity'}
                    </h1>
                    <p className="text-muted-foreground text-sm font-medium mt-1">
                        {selectedAccount?.bankName || selectedAccount?.type}
                        {selectedAccount?.accountNumber ? ` • Ending in ${selectedAccount.accountNumber.slice(-4)}` : ''}
                        {' • '}Book Balance: <strong className="font-mono text-foreground">{formatCurrency(selectedBookBalance)}</strong>
                    </p>
                </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
                <Button
                    size="sm"
                    className="h-10 font-semibold"
                    onClick={() => handleOpenReconcileWizard(selectedAccount?.id)}
                >
                    <GitMerge className="mr-2 h-4 w-4" /> Reconcile CSV Statement
                </Button>
                <Button asChild variant="outline" size="sm" className="h-10">
                    <Link href="/accounting/reports/bank-reconciliation">
                        <Scale className="mr-2 h-4 w-4" /> Reconciliation Report
                    </Link>
                </Button>
                <Button asChild variant="outline" size="sm" className="h-10">
                    <Link href="/accounting/ledgers">
                        <BookOpen className="mr-2 h-4 w-4" /> BKS Ledger
                    </Link>
                </Button>
                <input type="file" ref={fileInputRef} className="hidden" accept=".csv" onChange={handleCsvUpload} />
            </div>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
            <div className="md:col-span-1 space-y-1">
                <Label className="text-[10px] uppercase font-bold text-muted-foreground tracking-widest ml-1">Search Transactions</Label>
                <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input 
                        placeholder="Search Client, Vendor, memo, or amount..." 
                        className="h-11 pl-10 bg-white focus-visible:ring-primary shadow-sm"
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                    />
                    {searchQuery && (
                        <Button 
                            variant="ghost" 
                            size="icon" 
                            className="absolute right-1 top-1/2 -translate-y-1/2 h-8 w-8 hover:bg-transparent"
                            onClick={() => setSearchQuery('')}
                        >
                            <X className="h-4 w-4 text-muted-foreground" />
                        </Button>
                    )}
                </div>
            </div>
            <div className="md:col-span-3 grid grid-cols-3 gap-3">
                <Card className="bg-green-50/50 border-green-100 shadow-sm py-2 px-4 border-2">
                    <p className="text-[9px] uppercase font-bold text-green-700 tracking-[0.2em] mb-0.5 flex items-center gap-1">
                        <TrendingUp className="h-3 w-3" /> Book Money In
                    </p>
                    <p className="font-mono font-bold text-green-700 text-lg">
                        +{formatCurrency(selectedBalance?.moneyIn || 0)}
                    </p>
                </Card>
                <Card className="bg-red-50/50 border-red-100 shadow-sm py-2 px-4 border-2">
                    <p className="text-[9px] uppercase font-bold text-red-600 tracking-[0.2em] mb-0.5 flex items-center gap-1">
                        <TrendingDown className="h-3 w-3" /> Book Money Out
                    </p>
                    <p className="font-mono font-bold text-red-600 text-lg">
                        ({formatCurrency(selectedBalance?.moneyOut || 0)})
                    </p>
                </Card>
                <Card className="bg-primary/5 border-primary/10 shadow-sm py-2 px-4 border-2">
                    <p className="text-[9px] uppercase font-bold text-primary tracking-[0.2em] mb-0.5 flex items-center gap-1">
                        <Activity className="h-3 w-3" /> Current Book Balance
                    </p>
                    <p className={cn("font-mono font-bold text-lg", selectedBookBalance >= 0 ? "text-primary" : "text-destructive")}>
                        {formatCurrency(selectedBookBalance)}
                    </p>
                </Card>
            </div>
        </div>

        <Tabs value={activeDetailTab} onValueChange={(v) => setActiveDetailTab(v as 'register' | 'statement')} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <TabsList>
                    <TabsTrigger value="register">
                        Account Register ({selectedAccountEntries.length})
                    </TabsTrigger>
                    <TabsTrigger value="statement">
                        CSV Statement Preview ({transactions.length})
                    </TabsTrigger>
                </TabsList>

                {activeDetailTab === 'register' ? (
                    <div className="inline-flex rounded-lg border bg-background p-0.5">
                        <Button
                            type="button"
                            size="sm"
                            variant={registerFilter === 'all' ? 'default' : 'ghost'}
                            className="h-8 px-3 text-xs"
                            onClick={() => setRegisterFilter('all')}
                        >
                            All ({(accountEntriesById.get(accountIdParam) || []).length})
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            variant={registerFilter === 'unreconciled' ? 'default' : 'ghost'}
                            className="h-8 px-3 text-xs"
                            onClick={() => setRegisterFilter('unreconciled')}
                        >
                            <Clock className="mr-1 h-3.5 w-3.5" /> Unreconciled
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            variant={registerFilter === 'reconciled' ? 'default' : 'ghost'}
                            className="h-8 px-3 text-xs"
                            onClick={() => setRegisterFilter('reconciled')}
                        >
                            <CheckCircle2 className="mr-1 h-3.5 w-3.5" /> Reconciled
                        </Button>
                    </div>
                ) : (
                    <div className="flex items-center gap-2">
                        <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()} className="h-8 text-xs font-semibold">
                            <Upload className="mr-1.5 h-3.5 w-3.5" /> Upload CSV File
                        </Button>
                        <Button size="sm" onClick={() => handleOpenReconcileWizard(selectedAccount?.id)} className="h-8 text-xs font-semibold">
                            <GitMerge className="mr-1.5 h-3.5 w-3.5" /> Match & Reconcile with Books
                        </Button>
                    </div>
                )}
            </div>

            <TabsContent value="register" className="mt-0">
                <Card className="shadow-md overflow-hidden border">
                    <CardHeader className="bg-muted/15 border-b py-3 flex flex-row items-center justify-between">
                        <div>
                            <CardTitle className="text-sm font-bold flex items-center gap-2">
                                <BookOpen className="h-4 w-4 text-primary" />
                                Account Register (Recorded in BKS Ledger)
                            </CardTitle>
                            <CardDescription className="text-xs">
                                Deposits and payments recorded against {selectedAccount?.name}. Mark items reconciled or upload a CSV statement to match automatically.
                            </CardDescription>
                        </div>
                    </CardHeader>
                    <CardContent className="p-0">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="w-28">Date</TableHead>
                                    <TableHead>Client / Vendor</TableHead>
                                    <TableHead>Description & Category</TableHead>
                                    <TableHead className="w-36">Status</TableHead>
                                    <TableHead className="text-right w-36">Amount</TableHead>
                                    <TableHead className="text-right w-36">Action</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {selectedAccountEntries.map((entry) => (
                                    <TableRow key={`${entry.direction}-${entry.id}`}>
                                        <TableCell className="text-xs font-mono font-semibold">{entry.date}</TableCell>
                                        <TableCell className="font-bold text-sm">{entry.counterparty}</TableCell>
                                        <TableCell>
                                            <p className="text-xs font-medium">{entry.description}</p>
                                            <p className="text-[10px] uppercase text-muted-foreground">{entry.category}</p>
                                        </TableCell>
                                        <TableCell>
                                            {entry.isReconciled ? (
                                                <Badge variant="outline" className="border-green-300 bg-green-50 text-green-800 text-[10px]">
                                                    <CheckCircle2 className="mr-1 h-3 w-3" /> Reconciled
                                                </Badge>
                                            ) : (
                                                <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-900 text-[10px]">
                                                    <Clock className="mr-1 h-3 w-3" /> Unreconciled
                                                </Badge>
                                            )}
                                        </TableCell>
                                        <TableCell className={cn("text-right font-mono font-bold", entry.direction === 'in' ? "text-green-700" : "text-red-600")}>
                                            {entry.direction === 'in' ? '+' : '-'}{formatCurrency(entry.amount)}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            {!entry.isReconciled ? (
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    className="h-7 px-2.5 text-xs"
                                                    onClick={() => void handleQuickMarkReconciled(entry.id, entry.direction)}
                                                >
                                                    Mark Reconciled
                                                </Button>
                                            ) : (
                                                <span className="text-[11px] text-muted-foreground font-mono">
                                                    {entry.bankReferenceId || 'Verified'}
                                                </span>
                                            )}
                                        </TableCell>
                                    </TableRow>
                                ))}
                                {selectedAccountEntries.length === 0 && (
                                    <TableRow>
                                        <TableCell colSpan={6} className="h-48 text-center">
                                            <div className="flex flex-col items-center justify-center space-y-2 text-muted-foreground">
                                                <BookOpen className="h-8 w-8 opacity-40" />
                                                <p className="font-semibold text-sm text-foreground">No ledger entries found for this filter.</p>
                                                <p className="text-xs">
                                                    Click &quot;Reconcile CSV Statement&quot; above to import a bank statement and match or post transactions to {selectedAccount?.name}.
                                                </p>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>
            </TabsContent>

            <TabsContent value="statement" className="mt-0">
        <Card className="shadow-md overflow-hidden border">
            <CardHeader className="bg-muted/10 border-b py-3">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                    <FileSpreadsheet className="h-4 w-4 text-primary" />
                    Uploaded CSV Statement Preview (Net: {netDifference >= 0 ? '+' : ''}{formatCurrency(netDifference)})
                </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
                <Table>
                    <TableHeader>
                        <TableRow className="hover:bg-transparent border-b-black">
                            <TableHead className="p-0 w-32">
                                <Button variant="ghost" onClick={() => requestSort('date')} className="h-full w-full justify-start px-4 font-bold hover:bg-muted/50 rounded-none">
                                    Date {sortConfig?.key === 'date' ? (sortConfig.direction === 'asc' ? <ArrowUpZA className="ml-2 h-4 w-4" /> : <ArrowDownAZ className="ml-2 h-4 w-4" />) : <ArrowUpDown className="ml-2 h-4 w-4 opacity-30" />}
                                </Button>
                            </TableHead>
                            <TableHead className="p-0 w-32">
                                <Button variant="ghost" onClick={() => requestSort('transactionType')} className="h-full w-full justify-start px-4 font-bold hover:bg-muted/50 rounded-none">
                                    Type {sortConfig?.key === 'transactionType' ? (sortConfig.direction === 'asc' ? <ArrowUpZA className="ml-2 h-4 w-4" /> : <ArrowDownAZ className="ml-2 h-4 w-4" />) : <ArrowUpDown className="ml-2 h-4 w-4 opacity-30" />}
                                </Button>
                            </TableHead>
                            <TableHead className="p-0">
                                <Button variant="ghost" onClick={() => requestSort('name')} className="h-full w-full justify-start px-4 font-bold hover:bg-muted/50 rounded-none">
                                    Counterparty {sortConfig?.key === 'name' ? (sortConfig.direction === 'asc' ? <ArrowUpZA className="ml-2 h-4 w-4" /> : <ArrowDownAZ className="ml-2 h-4 w-4" />) : <ArrowUpDown className="ml-2 h-4 w-4 opacity-30" />}
                                </Button>
                            </TableHead>
                            <TableHead className="p-0">
                                <Button variant="ghost" onClick={() => requestSort('memo')} className="h-full w-full justify-start px-4 font-bold hover:bg-muted/50 rounded-none">
                                    Rationale / Memo {sortConfig?.key === 'memo' ? (sortConfig.direction === 'asc' ? <ArrowUpZA className="ml-2 h-4 w-4" /> : <ArrowDownAZ className="ml-2 h-4 w-4" />) : <ArrowUpDown className="ml-2 h-4 w-4 opacity-30" />}
                                </Button>
                            </TableHead>
                            <TableHead className="p-0 text-right w-40">
                                <Button variant="ghost" onClick={() => requestSort('amount')} className="h-full w-full justify-end px-4 font-bold hover:bg-muted/50 rounded-none pr-8">
                                    Amount {sortConfig?.key === 'amount' ? (sortConfig.direction === 'asc' ? <ArrowUpZA className="ml-2 h-4 w-4" /> : <ArrowDownAZ className="ml-2 h-4 w-4" />) : <ArrowUpDown className="ml-2 h-4 w-4 opacity-30" />}
                                </Button>
                            </TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                      {transactions.map(txn => (
                        <TableRow key={txn.id} className="border-b-black/10 group">
                          <TableCell className="text-xs font-bold font-mono pl-4">{txn.date}</TableCell>
                          <TableCell className="text-[10px] font-black uppercase text-muted-foreground tracking-tighter">{txn.transactionType}</TableCell>
                          <TableCell className="font-bold text-sm">{txn.name}</TableCell>
                          <TableCell className="text-xs italic text-muted-foreground truncate max-w-xs">{txn.memo}</TableCell>
                          <TableCell className={cn("text-right font-mono font-black text-lg pr-8", txn.amount > 0 ? 'text-green-600' : 'text-red-600')}>
                              {txn.amount > 0 ? '+' : ''}{formatCurrency(txn.amount)}
                          </TableCell>
                        </TableRow>
                      ))}
                      {transactions.length === 0 && (
                          <TableRow>
                              <TableCell colSpan={5} className="h-64 text-center">
                                  <div className="flex flex-col items-center justify-center space-y-4 opacity-40">
                                      <Search className="h-12 w-12" />
                                      <div className="space-y-1">
                                          <p className="font-bold">{searchQuery ? 'No matching records found.' : 'No transactions ingested.'}</p>
                                          <p className="text-xs">{searchQuery ? 'Try a different search term or amount.' : 'Upload a CSV statement to begin reviewing activity.'}</p>
                                      </div>
                                  </div>
                              </TableCell>
                          </TableRow>
                      )}
                    </TableBody>
                </Table>
            </CardContent>
            <CardFooter className="bg-muted/10 border-t py-3 justify-between">
                <p className="text-xs text-muted-foreground">
                    Account: <strong>{selectedAccount?.name}</strong>
                </p>
                <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => handleOpenReconcileWizard(selectedAccount?.id)}>
                    <GitMerge className="mr-1.5 h-3.5 w-3.5" /> Match & Reconcile with Books
                </Button>
            </CardFooter>
        </Card>
            </TabsContent>
        </Tabs>
        {commonDialogs}
    </div>
  );
}
