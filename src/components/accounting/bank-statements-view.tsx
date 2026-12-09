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
import { 
    Plus, 
    Link2, 
    ShieldCheck, 
    LoaderCircle, 
    ChevronsUpDown, 
    Check, 
    MoreVertical, 
    Pencil, 
    Trash2, 
    Info,
    ArrowRight,
    Landmark,
    Calendar as CalendarIcon,
    X,
    Zap,
    Upload,
    Layers,
    Scale,
    ChevronLeft,
    FileSpreadsheet,
    Bot,
    Search,
    TrendingUp,
    TrendingDown,
    Activity,
    ArrowUpDown,
    ArrowUpZA,
    ArrowDownAZ,
    BookOpen,
    CreditCard,
    Wallet
} from 'lucide-react';
import { AccountingPageHeader } from '@/components/accounting/page-header';
import { Badge } from '@/components/ui/badge';
import { cn, formatCurrency } from '@/lib/utils';
import { parseBankCsv } from '@/lib/bank-csv';
import { mergeStatementRows, toStatementRow, uploadSummary, type StatementRow } from '@/lib/bank-statement-rows';
import type { PlaidInstitution } from '@/lib/plaid-institutions';
import { fetchWithSession } from '@/lib/server-session';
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
    type Company, 
    type ExpenseCategory, 
    type IncomeCategory,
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
import { checkOpeningBalance } from '@/lib/cash-balance';
import { format, parseISO, isValid } from 'date-fns';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { ScrollArea } from '@/components/ui/scroll-area';
import { CustomCalendar } from '../ui/custom-calendar';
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

export function BankStatementsView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const accountIdParam = searchParams.get('accountId');

  const [accounts, setAccounts] = React.useState<InternalAccount[]>([]);
  const [isLinkDialogOpen, setIsLinkDialogOpen] = React.useState(false);
  const [institutions, setInstitutions] = React.useState<PlaidInstitution[]>([]);
  const [institutionEnvironment, setInstitutionEnvironment] = React.useState<'sandbox' | 'production' | null>(null);
  const [institutionLookupError, setInstitutionLookupError] = React.useState<string | null>(null);
  const [isLoadingInstitutions, setIsLoadingInstitutions] = React.useState(false);
  const [institutionPickerOpen, setInstitutionPickerOpen] = React.useState(false);
  const [selectedInstitutionId, setSelectedInstitutionId] = React.useState('');
  const [isAccountDialogOpen, setIsAccountDialogOpen] = React.useState(false);
  const [accountForm, setAccountForm] = React.useState(emptyAccountForm);
  const [editingAccount, setEditingAccount] = React.useState<InternalAccount | null>(null);
  const [accountToDelete, setAccountToDelete] = React.useState<InternalAccount | null>(null);
  const [isDeleteAlertOpen, setIsDeleteAlertOpen] = React.useState(false);
  
  const [companies, setCompanies] = React.useState<Company[]>([]);
  const [expenseCategories, setExpenseCategories] = React.useState<ExpenseCategory[]>([]);
  const [incomeCategories, setIncomeCategories] = React.useState<IncomeCategory[]>([]);
  // Uploaded rows live on this screen only for now; the reconciliation wizard is what writes to the ledger.
  const [bankTransactions, setBankTransactions] = React.useState<BankTransaction[]>([]);
  const [isLoadingData, setIsLoadingData] = React.useState(true);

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
        const [fetchedAccounts, fetchedCompanies, fetchedExpenseCategories, fetchedIncomeCategories, fetchedFolders, fetchedIndustries, fetchedContacts, fetchedTaxTypes] = await Promise.all([
            getInternalAccounts(user.uid),
            getCompanies(user.uid),
            getExpenseCategories(user.uid),
            getIncomeCategories(user.uid),
            getContactFolders(user.uid),
            getIndustries(user.uid),
            getContacts(),
            getTaxTypes(user.uid)
        ]);
        setAccounts(fetchedAccounts);
        setCompanies(fetchedCompanies);
        setExpenseCategories(fetchedExpenseCategories);
        setIncomeCategories(fetchedIncomeCategories);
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

  // There is no live bank connection yet; saying "connecting" would be false.
  const handlePlaidContinue = () => {
    setIsLinkDialogOpen(false);
    toast({
        title: 'Bank link is not available yet',
        description: 'Upload a CSV statement for the account instead. Open an account and choose Upload CSV Statement.',
    });
  };

  const handleInstitutionLookup = async () => {
    setIsLoadingInstitutions(true);
    setInstitutionLookupError(null);
    setInstitutions([]);
    setSelectedInstitutionId('');
    setInstitutionEnvironment(null);
    try {
      const response = await fetchWithSession('/api/bank-institutions');
      const data = await response.json();
      if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Could not load institutions.');
      setInstitutions(data.institutions);
      setInstitutionEnvironment(data.environment);
    } catch (error) {
      setInstitutionLookupError(error instanceof Error ? error.message : 'Could not load institutions.');
    } finally {
      setIsLoadingInstitutions(false);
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
      } else {
          setEditingAccount(null);
          setAccountForm(emptyAccountForm);
      }
      setIsAccountDialogOpen(true);
  };

  const handleSaveAccount = async () => {
      if (!user) return;
      
      const isBankOrCard = accountForm.type === 'Bank' || accountForm.type === 'Credit Card';
      
      if (!accountForm.name || (isBankOrCard && !accountForm.bankName) || (accountForm.type === 'Bank' && (!accountForm.institutionNumber || !accountForm.transitNumber || !accountForm.accountNumber))) {
          toast({ variant: 'destructive', title: 'Invalid Input', description: 'Please fill out all identification fields for this account type.' });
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
              name: accountForm.name,
              bankName: accountForm.bankName,
              businessType: accountForm.businessType,
              type: accountForm.type,
              userId: user.uid,
          };

          if (accountForm.type === 'Bank') {
              accountData.institutionNumber = accountForm.institutionNumber;
              accountData.transitNumber = accountForm.transitNumber;
              accountData.accountNumber = accountForm.accountNumber;
          } else if (accountForm.type === 'Credit Card') {
              accountData.accountNumber = accountForm.accountNumber; // Used for card number / last 4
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
        <Dialog open={isLinkDialogOpen} onOpenChange={setIsLinkDialogOpen}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <div className="flex items-center gap-2 text-primary mb-1">
                        <Link2 className="h-6 w-6" />
                        <DialogTitle>Canadian Bank and Credit Union Lookup</DialogTitle>
                    </div>
                    <DialogDescription>Check Plaid&apos;s available Canadian institutions. Bank connections are not available yet.</DialogDescription>
                </DialogHeader>
                <div className="py-6 space-y-4">
                    <div className="flex items-start gap-4 p-4 border rounded-xl bg-primary/5">
                        <ShieldCheck className="h-6 w-6 text-primary shrink-0" />
                        <p className="text-xs text-muted-foreground leading-relaxed">
                            Use a CSV statement until bank connections are available. Do not enter your banking credentials into Ogeemo.
                        </p>
                    </div>
                    <Button type="button" variant="outline" className="w-full" onClick={handleInstitutionLookup} disabled={isLoadingInstitutions}>
                        {isLoadingInstitutions && <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />}
                        {institutionEnvironment ? 'Refresh institution list' : 'Load institutions'}
                    </Button>
                    {institutionLookupError && <p role="alert" className="text-sm text-destructive">{institutionLookupError}</p>}
                    {institutionEnvironment && (
                        <div className="space-y-2">
                            <p className="text-xs text-muted-foreground">
                                {institutionEnvironment === 'sandbox'
                                    ? 'Sandbox results are test data and do not confirm real bank coverage.'
                                    : 'Only institutions Plaid lists as supporting transactions are shown. Coverage may change.'}
                            </p>
                            <Popover open={institutionPickerOpen} onOpenChange={setInstitutionPickerOpen}>
                                <PopoverTrigger asChild>
                                    <Button type="button" variant="outline" role="combobox" aria-expanded={institutionPickerOpen} className="w-full justify-between">
                                        <span className="truncate">{institutions.find(i => i.id === selectedInstitutionId)?.name || 'Search banks and credit unions'}</span>
                                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0" />
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-[min(90vw,28rem)] p-0" align="start">
                                    <Command>
                                        <CommandInput placeholder="Search by institution name" />
                                        <CommandList>
                                            <CommandEmpty>No matching institutions found.</CommandEmpty>
                                            <CommandGroup>
                                                {institutions.map(institution => (
                                                    <CommandItem key={institution.id} value={`${institution.name} ${institution.id}`} onSelect={() => {
                                                        setSelectedInstitutionId(institution.id);
                                                        setInstitutionPickerOpen(false);
                                                    }}>
                                                        <Check className={cn('mr-2 h-4 w-4', selectedInstitutionId === institution.id ? 'opacity-100' : 'opacity-0')} />
                                                        {institution.name}
                                                    </CommandItem>
                                                ))}
                                            </CommandGroup>
                                        </CommandList>
                                    </Command>
                                </PopoverContent>
                            </Popover>
                            <p className="text-xs text-muted-foreground">Selecting an institution does not connect an account. Use CSV if it is not listed.</p>
                        </div>
                    )}
                </div>
                <DialogFooter>
                    <Button onClick={handlePlaidContinue} className="w-full h-12 text-lg font-bold">Use CSV instead</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>

        <Dialog open={isAccountDialogOpen} onOpenChange={setIsAccountDialogOpen}>
            <DialogContent className="sm:max-w-lg overflow-hidden flex flex-col p-0 text-black">
                <DialogHeader className="p-6 bg-primary/5 border-b shrink-0">
                    <DialogTitle>{editingAccount ? 'Edit Account Details' : 'Add New Account'}</DialogTitle>
                    <DialogDescription>
                        {editingAccount ? 'Update identification for this financial node.' : 'Add a new financial account to your workspace.'}
                    </DialogDescription>
                </DialogHeader>
                <div className="p-6 space-y-4">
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

                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2"><Label>Account Nickname</Label><Input value={accountForm.name} onChange={e => setAccountForm(p => ({...p, name: e.target.value}))} placeholder="e.g., Primary Chequing" /></div>
                        {(accountForm.type === 'Bank' || accountForm.type === 'Credit Card') && (
                            <div className="space-y-2"><Label>{accountForm.type === 'Bank' ? 'Bank Name' : 'Card Issuer'}</Label><Input value={accountForm.bankName} onChange={e => setAccountForm(p => ({...p, bankName: e.target.value}))} /></div>
                        )}
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label>Categorization</Label>
                            <Select value={accountForm.businessType} onValueChange={(v: any) => setAccountForm(p => ({...p, businessType: v}))}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="Business">Business Operations</SelectItem>
                                    <SelectItem value="Personal">Personal Identity</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                    
                    {accountForm.type === 'Bank' && (
                        <React.Fragment>
                            <Separator />
                            <div className="grid grid-cols-3 gap-4">
                                <div className="space-y-2"><Label>Inst. #</Label><Input value={accountForm.institutionNumber} onChange={e => setAccountForm(p => ({...p, institutionNumber: e.target.value}))} /></div>
                                <div className="space-y-2"><Label>Transit #</Label><Input value={accountForm.transitNumber} onChange={e => setAccountForm(p => ({...p, transitNumber: e.target.value}))} /></div>
                                <div className="space-y-2"><Label>Account #</Label><Input value={accountForm.accountNumber} onChange={e => setAccountForm(p => ({...p, accountNumber: e.target.value}))} /></div>
                            </div>
                        </React.Fragment>
                    )}

                    <Separator />
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label>Opening Balance</Label>
                            <Input type="number" step="0.01" value={accountForm.openingBalance} onChange={e => setAccountForm(p => ({...p, openingBalance: e.target.value}))} placeholder="0.00" />
                        </div>
                        <div className="space-y-2">
                            <Label>As Of Date</Label>
                            <Input type="date" value={accountForm.openingBalanceDate} onChange={e => setAccountForm(p => ({...p, openingBalanceDate: e.target.value}))} />
                        </div>
                        <p className="col-span-2 text-xs text-muted-foreground">What the account held on that day. The balance sheet adds the deposits and payments recorded after it. For a credit card enter what was owed as a negative number.</p>
                    </div>

                    {accountForm.type === 'Credit Card' && (
                        <div className="space-y-2">
                            <Label>Card Number (Last 4 digits)</Label>
                            <Input value={accountForm.accountNumber} onChange={e => setAccountForm(p => ({...p, accountNumber: e.target.value}))} placeholder="e.g., 4242" />
                        </div>
                    )}
                </div>
                <DialogFooter className="p-6 border-t bg-muted/10">
                    <Button variant="ghost" onClick={() => setIsAccountDialogOpen(false)}>Cancel</Button>
                    <Button onClick={handleSaveAccount}>{editingAccount ? 'Save Changes' : 'Add Account'}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>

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
                <AccountingPageHeader pageTitle="Bank Accounts" />
                <header className="text-center">
                    <div className="flex items-center justify-center gap-2">
                        <h1 className="text-4xl font-bold font-headline text-primary tracking-tight">Bank Accounts</h1>
                    </div>
                    <p className="text-muted-foreground max-w-2xl mx-auto mt-2">
                        Select an account to download and review a statement
                    </p>
                </header>

                <div className="max-w-4xl mx-auto space-y-6">
                    <Card className="shadow-lg border-primary/10">
                        <CardHeader className="flex flex-row items-center justify-between">
                            <div>
                                <CardTitle>Connected Accounts</CardTitle>
                                <CardDescription>Use this page to manage your bank and credit card accounts</CardDescription>
                            </div>
                            <div className="flex gap-2">
                                <Button asChild variant="outline">
                                    <Link href="/accounting/ledgers">
                                        <BookOpen className="mr-2 h-4 w-4" /> BKS Ledger
                                    </Link>
                                </Button>
                                <Button variant="outline" onClick={() => handleOpenAccountDialog()}>
                                    <Plus className="mr-2 h-4 w-4" /> Add An Account
                                </Button>
                                <Button onClick={() => setIsLinkDialogOpen(true)}>
                                    <Link2 className="mr-2 h-4 w-4" /> Find a Canadian Bank
                                </Button>
                            </div>
                        </CardHeader>
                        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {accounts.map(account => {
                                const Icon = account.type === 'Credit Card' ? CreditCard : account.type === 'Cash' ? Wallet : Landmark;
                                return (
                                    <Card 
                                        key={account.id} 
                                        className="group border-muted hover:border-primary hover:shadow-md transition-all relative overflow-hidden"
                                    >
                                        <CardContent className="p-6 flex justify-between items-center cursor-pointer" onClick={() => handleSelectAccount(account.id)}>
                                            <div className="space-y-1">
                                                <div className="flex items-center gap-2">
                                                    <Icon className="h-5 w-5 text-primary" />
                                                    <h3 className="font-bold text-lg">{account.name}</h3>
                                                </div>
                                                <p className="text-xs text-muted-foreground">
                                                    {account.bankName} 
                                                    {account.accountNumber ? ` • Ending in: ${account.accountNumber.slice(-4)}` : ''}
                                                </p>
                                                <div className="flex gap-1.5 mt-1">
                                                    <Badge variant="outline" className="text-[9px] uppercase font-bold tracking-widest">{account.type}</Badge>
                                                    <Badge variant={account.businessType === 'Business' ? 'default' : 'secondary'} className="text-[9px] uppercase font-bold tracking-widest">{account.businessType || 'N/A'}</Badge>
                                                </div>
                                            </div>
                                            <div className="text-right space-y-1">
                                                <p className="text-[10px] uppercase font-black text-primary transition-opacity flex items-center gap-1 justify-end">
                                                    View Activity <ArrowRight className="h-3 w-3" />
                                                </p>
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
                                <div className="col-span-full py-12 text-center border-2 border-dashed rounded-xl opacity-40">
                                    <Landmark className="h-12 w-12 mx-auto mb-2" />
                                    <p className="font-bold">No accounts registered.</p>
                                    <p className="text-xs">Click "Add An Account" to establish your first connection.</p>
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <Card className="bg-primary/5 border-dashed">
                            <CardHeader className="pb-2">
                                <CardTitle className="text-xs font-black uppercase tracking-widest text-primary flex items-center gap-2">
                                    <Zap className="h-4 w-4" /> Automatic Sync
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                <p className="text-xs text-muted-foreground leading-relaxed">
                                    Review external bank and credit card transactions directly in Ogeemo. These records provide the physical world proof for your audit trail.
                                </p>
                            </CardContent>
                        </Card>
                        <Card className="bg-primary/5 border-dashed">
                            <CardHeader className="pb-2">
                                <CardTitle className="text-xs font-black uppercase tracking-widest text-primary flex items-center gap-2">
                                    <ShieldCheck className="h-4 w-4" /> GL-First Workflow
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                <p className="text-xs text-muted-foreground leading-relaxed">
                                    Use this hub for information only. The act of reconciliation occurs in the General Ledger to ensure professional node parity.
                                </p>
                            </CardContent>
                        </Card>
                        <Card className="bg-primary/5 border-dashed">
                            <CardHeader className="pb-2">
                                <CardTitle className="text-xs font-black uppercase tracking-widest text-primary flex items-center gap-2">
                                    <Bot className="h-4 w-4" /> Data Triage
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                <p className="text-xs text-muted-foreground leading-relaxed">
                                    Upload CSV transactions to review your bank activity. Bank connections are not available yet.
                                </p>
                            </CardContent>
                        </Card>
                    </div>
                </div>
            </div>
            {commonDialogs}
        </React.Fragment>
      );
  }

  return (
    <div className="p-4 sm:p-6 space-y-6 text-black bg-background min-screen">
        <AccountingPageHeader pageTitle="Bank Statement" />
        
        <header className="flex flex-col md:flex-row items-center justify-between gap-4 mb-4">
            <div className="flex items-center gap-4">
                <Button variant="outline" size="sm" onClick={handleBackToAccounts} className="h-10">
                    <ChevronLeft className="mr-2 h-4 w-4" /> Back
                </Button>
                <div className="text-left">
                    <h1 className="text-3xl font-bold font-headline text-primary leading-none uppercase tracking-tight">Statement Review</h1>
                    <p className="text-muted-foreground text-sm font-medium mt-1">
                        {selectedAccount?.name} • {selectedAccount?.bankName} 
                        {selectedAccount?.accountNumber ? ` • Ending in: ${selectedAccount.accountNumber.slice(-4)}` : ''}
                    </p>
                </div>
            </div>
            <div className="flex items-center gap-2">
                <Button asChild variant="outline" size="sm" className="h-10">
                    <Link href="/accounting/ledgers">
                        <BookOpen className="mr-2 h-4 w-4" /> BKS Ledger
                    </Link>
                </Button>
                <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()} className="h-10 font-bold border-primary text-primary hover:bg-primary/5">
                    <Upload className="mr-2 h-4 w-4" /> Upload CSV Statement
                </Button>
                <input type="file" ref={fileInputRef} className="hidden" accept=".csv" onChange={handleCsvUpload} />
                <Button asChild variant="ghost" size="icon" className="h-10 w-10">
                    <Link href="/action-manager"><X className="h-5 w-5" /></Link>
                </Button>
            </div>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
            <div className="md:col-span-1 space-y-1">
                <Label className="text-[10px] uppercase font-bold text-muted-foreground tracking-widest ml-1">Discovery Terminal</Label>
                <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input 
                        placeholder="Search names, amounts, or rationale..." 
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
                <Card className="bg-red-50/50 border-red-100 shadow-sm py-2 px-4 border-2">
                    <p className="text-[9px] uppercase font-bold text-red-600 tracking-[0.2em] mb-0.5 flex items-center gap-1">
                        <TrendingDown className="h-3 w-3" /> Total Debits
                    </p>
                    <p className="font-mono font-bold text-red-600 text-lg">({formatCurrency(totalDebits)})</p>
                </Card>
                <Card className="bg-green-50/50 border-green-100 shadow-sm py-2 px-4 border-2">
                    <p className="text-[9px] uppercase font-bold text-green-600 tracking-[0.2em] mb-0.5 flex items-center gap-1">
                        <TrendingUp className="h-3 w-3" /> Total Credits
                    </p>
                    <p className="font-mono font-bold text-green-600 text-lg">{formatCurrency(totalCredits)}</p>
                </Card>
                <Card className="bg-primary/5 border-primary/10 shadow-sm py-2 px-4 border-2">
                    <p className="text-[9px] uppercase font-bold text-primary tracking-[0.2em] mb-0.5 flex items-center gap-1">
                        <Activity className="h-3 w-3" /> Net Activity
                    </p>
                    <p className={cn("font-mono font-bold text-lg", netDifference >= 0 ? "text-primary" : "text-destructive")}>
                        {netDifference >= 0 ? '+' : ''}{formatCurrency(netDifference)}
                    </p>
                </Card>
            </div>
        </div>

        <Card className="shadow-2xl overflow-hidden border-black">
            <CardHeader className="bg-muted/10 border-b py-3">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                    <FileSpreadsheet className="h-4 w-4 text-primary" />
                    External Transaction Mirror (Information Only)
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
            <CardFooter className="bg-muted/10 border-t py-3 justify-center">
                <p className="text-[10px] uppercase font-bold text-muted-foreground tracking-[0.3em]">Operational Node: {selectedAccount?.id} • Evidence Mirror</p>
            </CardFooter>
        </Card>
        {commonDialogs}
    </div>
  );
}
