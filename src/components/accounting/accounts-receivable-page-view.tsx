
'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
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
} from '@/components/ui/dropdown-menu';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { LoaderCircle, Landmark, CheckCircle, MoreVertical, Pencil, PlusCircle, ReceiptText, Trash2, Mail } from 'lucide-react';
import { format } from "date-fns";
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import {
    getInvoices,
    deleteInvoice,
    type Invoice,
    postInvoicePayment,
    getCompanies,
    type Company,
    getIncomeCategories,
    type IncomeCategory,
    getExpenseCategories,
    type ExpenseCategory,
    getTaxTypes,
    type TaxType
} from '@/core/accounting-service';
import { getContacts, type Contact } from '@/services/contact-service';
import { openInvoiceReceipt, resolveClientEmail } from '@/lib/receipt-handoff';
import { sendReceiptEmail } from '@/app/actions/receipt-actions';
import { getFolders as getContactFolders, type FolderData } from '@/services/contact-folder-service';
import { getIndustries, type Industry } from '@/services/industry-service';
import { addPayment, daysOverdue, invoiceBalance, isInvoiceOverdue, validatePaymentAmount } from '@/lib/invoice-status';
import { AccountingPageHeader } from './page-header';
import ContactFormDialog from '../contacts/contact-form-dialog';
import { TransactionDialog } from './transaction-dialog';

const formatCurrency = (amount: number) => {
    return amount.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
};

const defaultDepositAccounts = ["Bank Account #1", "Credit Card #1", "Cash Account"];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function AccountsReceivablePageView() {
    const [invoices, setInvoices] = useState<Invoice[]>([]);
    const [companies, setCompanies] = useState<Company[]>([]);
    const [incomeCategories, setIncomeCategories] = useState<IncomeCategory[]>([]);
    const [expenseCategories, setExpenseCategories] = useState<ExpenseCategory[]>([]);
    const [contacts, setContacts] = useState<Contact[]>([]);
    const [contactFolders, setContactFolders] = useState<FolderData[]>([]);
    const [customIndustries, setCustomIndustries] = useState<Industry[]>([]);
    const [taxTypes, setTaxTypes] = useState<TaxType[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    // Dialog Controllers
    const [isContactFormOpen, setIsContactFormOpen] = useState(false);
    const [isPaymentDialogOpen, setIsPaymentDialogOpen] = useState(false);
    const [isTransactionDialogOpen, setIsTransactionDialogOpen] = useState(false);
    const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);

    // Payment form state
    const [paymentAmount, setPaymentAmount] = useState('');
    const [paymentDate, setPaymentDate] = useState(format(new Date(), 'yyyy-MM-dd'));
    const [depositAccount, setDepositAccount] = useState('Bank Account #1');
    const [isSaving, setIsSaving] = useState(false);

    // Receipt emailing: option inside the Post Payment dialog (prefilled per client).
    const [sendReceipt, setSendReceipt] = useState(false);
    const [receiptEmail, setReceiptEmail] = useState('');
    // Row-menu Send Receipt dialog: pending invoice + in-flight flag.
    const [sendInvoice, setSendInvoice] = useState<Invoice | null>(null);
    const [isSendingReceipt, setIsSendingReceipt] = useState(false);

    const { user } = useAuth();
    const { toast } = useToast();
    const router = useRouter();

    const loadData = useCallback(async () => {
        if (!user) {
            setIsLoading(false);
            return;
        }
        setIsLoading(true);
        try {
            const [allInvoices, fetchedCompanies, fetchedIncomeCategories, fetchedExpenseCategories, fetchedTaxTypes] = await Promise.all([
                getInvoices(user.uid),
                getCompanies(user.uid),
                getIncomeCategories(user.uid),
                getExpenseCategories(user.uid),
                getTaxTypes(user.uid)
            ]);
            const fetchedContacts = await getContacts().catch(() => []); // Synchronized Directory (auxiliary)
            const fetchedFolders = await getContactFolders(user.uid).catch(() => []);
            const fetchedIndustries = await getIndustries(user.uid).catch(() => []);
            setInvoices(allInvoices.filter(inv => invoiceBalance(inv.originalAmount, inv.amountPaid) > 0.01));
            setCompanies(fetchedCompanies);
            setIncomeCategories(fetchedIncomeCategories);
            setExpenseCategories(fetchedExpenseCategories);
            setContacts(fetchedContacts);
            setContactFolders(fetchedFolders);
            setCustomIndustries(fetchedIndustries);
            setTaxTypes(fetchedTaxTypes);
        } catch (error: any) {
            // Errors handled by emitter
        } finally {
            setIsLoading(false);
        }
    }, [user]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const handleOpenPaymentDialog = (invoice: Invoice) => {
        setSelectedInvoice(invoice);
        setPaymentAmount(invoiceBalance(invoice.originalAmount, invoice.amountPaid).toFixed(2));
        setPaymentDate(format(new Date(), 'yyyy-MM-dd'));
        const clientEmail = resolveClientEmail(invoice, contacts) || '';
        setReceiptEmail(clientEmail);
        setSendReceipt(Boolean(clientEmail));
        setIsPaymentDialogOpen(true);
    };

    const handlePostPayment = async () => {
        if (!user || !selectedInvoice) return;

        const amount = parseFloat(paymentAmount);
        // Positive, and never more than the balance due (no overpayment reaches the ledger).
        const amountProblem = validatePaymentAmount(amount, selectedInvoice.originalAmount, selectedInvoice.amountPaid);
        if (amountProblem) {
            toast({ variant: 'destructive', title: 'Invalid Amount', description: amountProblem });
            return;
        }

        const recipient = receiptEmail.trim();
        if (sendReceipt && recipient && !EMAIL_PATTERN.test(recipient)) {
            toast({ variant: 'destructive', title: 'Invalid Receipt Email', description: 'Enter a valid recipient email address, or uncheck "Send receipt to client".' });
            return;
        }

        setIsSaving(true);
        try {
            const receiptNumber = await postInvoicePayment(user.uid, selectedInvoice.id, amount, paymentDate, depositAccount);

            const identityLabel = `Payment of ${formatCurrency(amount)} for ${selectedInvoice.companyName} — Invoice #${selectedInvoice.invoiceNumber}.`;
            const receiptLabel = receiptNumber
                ? ` Receipt ${receiptNumber} issued and recorded in the General Ledger.`
                : ' Recorded in the General Ledger.';
            const wantsReceipt = sendReceipt && recipient.length > 0;

            setIsPaymentDialogOpen(false);
            loadData();

            if (wantsReceipt) {
                // "Post & Send Receipt" hands the refreshed receipt to the receipt
                // page instead of auto-emailing: the user confirms the details and
                // clicks Email Receipt there (recipient pre-filled from this dialog).
                const receiptInvoice: Invoice = {
                    ...selectedInvoice,
                    amountPaid: addPayment(selectedInvoice.amountPaid, amount),
                    lastReceiptNumber: receiptNumber || selectedInvoice.lastReceiptNumber,
                };
                toast({
                    title: 'Payment Posted',
                    description: `${identityLabel}${receiptLabel} Review the receipt and click Email Receipt to send it.`,
                });
                openInvoiceReceipt(receiptInvoice, (href) => router.push(href), { clientEmail: recipient });
                return;
            }

            toast({ title: 'Payment Posted', description: identityLabel + receiptLabel });
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Payment Failed', description: error.message });
        } finally {
            setIsSaving(false);
        }
    };

    const handleOpenInvoice = (inv: Invoice) => {
        localStorage.setItem('editInvoiceId', inv.id);
        router.push('/accounting/invoices/create');
    };

    // Reconnects the receipt flow via the shared handoff (see lib/receipt-handoff).
    const handleViewReceipt = (inv: Invoice) => {
        openInvoiceReceipt(inv, (href) => router.push(href), { clientEmail: resolveClientEmail(inv, contacts) });
    };

    // Row-menu "Send Receipt": opens an editable-recipient dialog (defaults to the contact email).
    const handleSendReceipt = (inv: Invoice) => {
        setReceiptEmail(resolveClientEmail(inv, contacts) || '');
        setSendInvoice(inv);
    };

    const handleConfirmSendReceipt = async () => {
        const inv = sendInvoice;
        if (!inv || isSendingReceipt) return;
        const recipient = receiptEmail.trim();
        if (!EMAIL_PATTERN.test(recipient)) {
            toast({ variant: 'destructive', title: 'Invalid Email', description: 'Enter a valid recipient email address.' });
            return;
        }
        setIsSendingReceipt(true);
        try {
            const result = await sendReceiptEmail({
                to: recipient,
                companyName: inv.companyName,
                invoiceNumber: inv.invoiceNumber,
                receiptNumber: inv.lastReceiptNumber || undefined,
                amount: inv.amountPaid,
                originalAmount: inv.originalAmount,
                amountPaid: inv.amountPaid,
            });
            if (result.sent) {
                toast({ title: 'Receipt Sent', description: `Receipt ${inv.lastReceiptNumber || inv.invoiceNumber} emailed to ${recipient}.` });
                setSendInvoice(null);
            } else {
                toast({ variant: 'destructive', title: 'Receipt Email Failed', description: result.error });
            }
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Receipt Email Failed', description: error.message });
        } finally {
            setIsSendingReceipt(false);
        }
    };

    // Deletion policy: invoices with recorded payments are protected - their
    // income ledger entries are real bookkeeping and must be removed from the
    // General Ledger first (deleteInvoice cascades line items + time-entry stamps).
    const handleDeleteInvoice = async (inv: Invoice) => {
        if (!user) return;
        if (inv.amountPaid > 0) {
            toast({
                variant: 'destructive',
                title: 'Invoice has recorded payments',
                description: `Remove the ${inv.invoiceNumber} payment entries from the General Ledger before deleting this invoice.`,
            });
            return;
        }
        if (!window.confirm(`Delete ${inv.invoiceNumber} permanently? Its line items will be removed too. This cannot be undone.`)) return;
        try {
            await deleteInvoice(user.uid, inv.id);
            // If this invoice is the pending edit target, drop the pointer too.
            if (localStorage.getItem('editInvoiceId') === inv.id) localStorage.removeItem('editInvoiceId');
            toast({ title: 'Invoice Deleted', description: `${inv.invoiceNumber} has been permanently removed.` });
            loadData();
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Delete Failed', description: error.message });
        }
    };

    const totalOutstanding = useMemo(() => {
        return invoices.reduce((sum, inv) => sum + invoiceBalance(inv.originalAmount, inv.amountPaid), 0);
    }, [invoices]);

    return (
        <div className="p-4 sm:p-6 space-y-6">
            <AccountingPageHeader pageTitle="Accounts Receivable" />
            <header className="print:hidden flex flex-wrap items-end justify-between gap-4">
                <div className="space-y-1">
                    <h1 className="text-2xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100">
                        Accounts Receivable
                    </h1>
                    <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
                        Registry of all outstanding client invoices. Post a payment to record the deposit in the General Ledger.
                    </p>
                </div>
                <Button variant="outline" size="sm" onClick={() => setIsTransactionDialogOpen(true)} className="whitespace-nowrap">
                    <PlusCircle className="mr-2 h-4 w-4" /> Quick Log Receivable
                </Button>
            </header>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Card className="md:col-span-1 border-slate-200/85 dark:border-slate-800 shadow-none">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Outstanding</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <p className="font-mono tabular-nums text-2xl font-bold tracking-tight text-rose-600 dark:text-rose-400">{formatCurrency(totalOutstanding)}</p>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            {invoices.length} open {invoices.length === 1 ? 'invoice' : 'invoices'}
                        </p>
                    </CardContent>
                </Card>
                <Card className="md:col-span-2 flex flex-col justify-center px-6 py-4 border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-none">
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                        <span className="font-medium text-slate-800 dark:text-slate-200">&ldquo;If it&apos;s not paid, it&apos;s a promise. If it&apos;s paid, it&apos;s a transaction.&rdquo;</span>
                        <br />
                        Fully paid invoices are automatically moved to the BKS General Ledger and generate a REC receipt.
                    </p>
                </Card>
            </div>

            <Card className="border-slate-200/85 dark:border-slate-800 shadow-none overflow-hidden">
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 bg-[#f6faf8] dark:bg-slate-900/90 border-b border-slate-200/80 dark:border-slate-800">
                    <div>
                        <CardTitle className="text-base text-slate-900 dark:text-slate-100">Outstanding Invoices</CardTitle>
                        <CardDescription>Click an invoice row to open and edit it, or Post Payment once money arrives in your bank.</CardDescription>
                    </div>
                </CardHeader>
                <CardContent className="p-0">
                    {isLoading ? (
                        <div className="flex justify-center items-center h-48">
                            <LoaderCircle className="h-8 w-8 animate-spin text-primary" />
                        </div>
                    ) : (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Invoice #</TableHead>
                                    <TableHead>Client</TableHead>
                                    <TableHead>Date</TableHead>
                                    <TableHead>Due</TableHead>
                                    <TableHead className="text-right">Balance Due</TableHead>
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {invoices.length > 0 ? invoices.map((inv) => {
                                    const balance = invoiceBalance(inv.originalAmount, inv.amountPaid);
                                    return (
                                        <TableRow key={inv.id} className="group cursor-pointer" title="Open invoice" onClick={() => handleOpenInvoice(inv)}>
                                            <TableCell className="font-mono tabular-nums font-medium text-[#0c6b53] dark:text-emerald-400 group-hover:underline">{inv.invoiceNumber}</TableCell>
                                            <TableCell className="font-medium text-slate-900 dark:text-slate-100">{inv.companyName}</TableCell>
                                            <TableCell className="tabular-nums text-slate-600 dark:text-slate-400">{format(inv.invoiceDate, 'PP')}</TableCell>
                                            <TableCell className="tabular-nums">
                                                <span>{format(inv.dueDate, 'PP')}</span>
                                                {isInvoiceOverdue(inv) && (
                                                    <span className="ml-2 text-xs font-semibold text-rose-600 dark:text-rose-400">
                                                        · {daysOverdue(inv)} {daysOverdue(inv) === 1 ? 'day' : 'days'} overdue
                                                    </span>
                                                )}
                                            </TableCell>
                                            <TableCell className="text-right font-mono tabular-nums font-semibold text-rose-600 dark:text-rose-400">
                                                {formatCurrency(balance)}
                                            </TableCell>
                                            <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                                                <div className="flex justify-end gap-2">
                                                    <Button size="sm" variant="outline" className="border-primary text-primary hover:bg-primary/5" onClick={() => handleOpenPaymentDialog(inv)}>
                                                        <Landmark className="mr-2 h-4 w-4" /> Post Payment
                                                    </Button>
                                                    {inv.amountPaid > 0 && (
                                                        <Button size="sm" variant="outline" onClick={() => handleViewReceipt(inv)}>
                                                            <ReceiptText className="mr-2 h-4 w-4" /> Receipt
                                                        </Button>
                                                    )}
                                                    <DropdownMenu>
                                                        <DropdownMenuTrigger asChild>
                                                            <Button variant="ghost" size="icon" className="h-8 w-8">
                                                                <MoreVertical className="h-4 w-4" />
                                                            </Button>
                                                        </DropdownMenuTrigger>
                                                        <DropdownMenuContent align="end">
                                                            <DropdownMenuItem onClick={() => handleOpenInvoice(inv)}>
                                                                <Pencil className="mr-2 h-4 w-4" /> Edit Details
                                                            </DropdownMenuItem>
                                                            {inv.amountPaid > 0 && (
                                                                <DropdownMenuItem onClick={() => handleViewReceipt(inv)}>
                                                                    <ReceiptText className="mr-2 h-4 w-4" /> View Receipt
                                                                </DropdownMenuItem>
                                                            )}
                                                            {inv.amountPaid > 0 && (
                                                                <DropdownMenuItem onClick={() => handleSendReceipt(inv)}>
                                                                    <Mail className="mr-2 h-4 w-4" /> Send Receipt
                                                                </DropdownMenuItem>
                                                            )}
                                                            <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => handleDeleteInvoice(inv)}>
                                                                <Trash2 className="mr-2 h-4 w-4" /> Delete Invoice
                                                            </DropdownMenuItem>
                                                        </DropdownMenuContent>
                                                    </DropdownMenu>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    );
                                }) : (
                                    <TableRow>
                                        <TableCell colSpan={6} className="text-center h-24 text-muted-foreground italic">
                                            No outstanding receivables found.
                                        </TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    )}
                </CardContent>
            </Card>

            <TransactionDialog
                isOpen={isTransactionDialogOpen}
                onOpenChange={setIsTransactionDialogOpen}
                initialType="receivable"
            allowedEntryTypes={['income', 'receivable']}
                incomeCategories={incomeCategories}
                expenseCategories={expenseCategories}
                companies={companies}
                contacts={contacts}
                taxTypes={taxTypes}
                onSuccess={loadData}
            />

            <Dialog open={isPaymentDialogOpen} onOpenChange={setIsPaymentDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Post Client Payment</DialogTitle>
                        <DialogDescription>
                            Confirm funds received for ${selectedInvoice?.companyName} — Invoice #${selectedInvoice?.invoiceNumber}. This will move the record to your BKS General Ledger.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-4 space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="p-amount">Payment Amount</Label>
                            <div className="relative">
                                <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-muted-foreground text-xs">$</span>
                                <Input id="p-amount" type="number" step="0.01" value={paymentAmount} onChange={e => setPaymentAmount(e.target.value)} className="pl-7" />
                            </div>
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="p-date">Date Received</Label>
                            <Input id="p-date" type="date" value={paymentDate} onChange={e => setPaymentDate(e.target.value)} />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="p-account">Deposit To</Label>
                            <Select value={depositAccount} onValueChange={setDepositAccount}>
                                <SelectTrigger id="p-account">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {defaultDepositAccounts.map(acc => <SelectItem key={acc} value={acc}>{acc}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2 border-t pt-3">
                            <div className="flex items-center gap-2">
                                <Checkbox
                                    id="p-send-receipt"
                                    checked={sendReceipt}
                                    onCheckedChange={(checked) => setSendReceipt(checked === true)}
                                    disabled={!receiptEmail.trim()}
                                />
                                <Label htmlFor="p-send-receipt" className="cursor-pointer">Send receipt to client</Label>
                            </div>
                            <Input
                                id="p-receipt-email"
                                type="email"
                                placeholder="client@example.com"
                                value={receiptEmail}
                                onChange={(e) => setReceiptEmail(e.target.value)}
                                aria-label="Receipt recipient email"
                            />
                            {!receiptEmail.trim() && (
                                <p className="text-xs text-muted-foreground">
                                    No email on file for this client - add one to email the receipt.
                                </p>
                            )}
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="ghost" onClick={() => setIsPaymentDialogOpen(false)}>Cancel</Button>
                        <Button onClick={handlePostPayment} disabled={isSaving}>
                            {isSaving ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle className="mr-2 h-4 w-4" />}
                            {sendReceipt && receiptEmail.trim() && EMAIL_PATTERN.test(receiptEmail.trim()) ? 'Post & Send Receipt' : 'Post to GL'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={!!sendInvoice} onOpenChange={(open) => { if (!open) setSendInvoice(null); }}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Send Receipt</DialogTitle>
                        <DialogDescription>
                            Email the receipt for invoice #{sendInvoice?.invoiceNumber}. The recipient defaults to the contact's email on file and can be changed here.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-2 py-2">
                        <Label htmlFor="menu-receipt-email">Recipient</Label>
                        <Input
                            id="menu-receipt-email"
                            type="email"
                            placeholder="client@example.com"
                            value={receiptEmail}
                            onChange={(e) => setReceiptEmail(e.target.value)}
                        />
                        {!receiptEmail.trim() && (
                            <p className="text-xs text-muted-foreground">
                                No email on file for this contact - enter an address to send the receipt.
                            </p>
                        )}
                    </div>
                    <DialogFooter>
                        <Button variant="ghost" onClick={() => setSendInvoice(null)}>Cancel</Button>
                        <Button onClick={handleConfirmSendReceipt} disabled={isSendingReceipt}>
                            {isSendingReceipt ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <Mail className="mr-2 h-4 w-4" />}
                            Send Receipt
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <ContactFormDialog
                isOpen={isContactFormOpen}
                onOpenChange={setIsContactFormOpen}
                contactToEdit={null}
                folders={contactFolders}
                onFoldersChange={setContactFolders}
                onSave={() => loadData()}
                companies={companies}
                onCompaniesChange={setCompanies}
                customIndustries={customIndustries}
                onCustomIndustriesChange={setCustomIndustries}
            />
        </div>
    );
}
