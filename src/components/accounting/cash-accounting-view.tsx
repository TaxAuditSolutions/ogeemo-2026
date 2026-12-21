'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  PlusCircle,
  X,
  HandCoins,
  Landmark,
  CheckCircle,
  Trash2,
  LoaderCircle,
  Calendar as CalendarIcon,
  ChevronsUpDown,
  Check,
  UserPlus,
  Plus,
  MoreVertical,
  Eye,
  Pencil,
} from "lucide-react";
import { OgeemoInfoIcon as Info } from '@/components/icons/ogeemo-icons';
import { AccountingPageHeader } from './page-header';
import Link from 'next/link';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import { 
    getPettyCashTransactions, 
    addPettyCashTransaction, 
    updatePettyCashTransaction,
    deletePettyCashTransaction, 
    postPettyCashToGL,
    getIncomeCategories,
    getExpenseCategories,
    getCompanies,
    addIncomeCategory,
    addExpenseCategory,
    type PettyCashTransaction,
    type IncomeCategory,
    type ExpenseCategory,
    type Company
} from '@/core/accounting-service';
import { getContacts, type Contact } from '@/services/contact-service';
import { getFolders as getContactFolders, ensureSystemFolders, type FolderData } from '@/services/contact-folder-service';
import { getIndustries, type Industry } from '@/services/industry-service';
import { format, parseISO, isValid } from 'date-fns';
import { sumCents } from '@/lib/ledger-totals';
import { parseLedgerDate, todayDateKey } from '@/lib/ledger-date';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';
import { Label } from '../ui/label';
import { Input } from '../ui/input';
import { Badge } from '../ui/badge';
import { cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '../ui/command';
import { CustomCalendar } from '../ui/custom-calendar';
import { 
    DropdownMenu, 
    DropdownMenuContent, 
    DropdownMenuItem, 
    DropdownMenuSeparator, 
    DropdownMenuTrigger 
} from '../ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogFooter,
} from "@/components/ui/alert-dialog";
import dynamic from 'next/dynamic';

const ContactFormDialog = dynamic(() => import('@/components/contacts/contact-form-dialog'), {
  ssr: false,
  loading: () => <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"><LoaderCircle className="h-10 w-10 animate-spin text-white" /></div>,
});

const formatCurrency = (amount: number) => {
    return amount.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
};

const formatNumberWithCommas = (value: string | number) => {
  if (value === undefined || value === null || value === "") return "";
  const sValue = String(value).replace(/,/g, "");
  const parts = sValue.split(".");
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return parts.join(".");
};

const emptyTxForm: {
    date: string;
    description: string;
    amount: string;
    contact: string;
    category: string;
    type?: 'in' | 'out';
} = {
    date: '',
    description: '',
    amount: '',
    contact: '',
    category: '',
    type: 'out',
};

export function CashAccountingView() {
    const { user, isLoading: isAuthLoading } = useAuth();
    const { toast } = useToast();
    
    const [transactions, setTransactions] = useState<PettyCashTransaction[]>([]);
    const [incomeCategories, setIncomeCategories] = useState<IncomeCategory[]>([]);
    const [expenseCategories, setExpenseCategories] = useState<ExpenseCategory[]>([]);
    const [contacts, setContacts] = useState<Contact[]>([]);
    const [contactFolders, setContactFolders] = useState<FolderData[]>([]);
    const [companies, setCompanies] = useState<Company[]>([]);
    const [customIndustries, setCustomIndustries] = useState<Industry[]>([]);
    
    const [isLoading, setIsLoading] = useState(true);
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [isInfoOpen, setIsInfoOpen] = useState(false);
    const [dialogType, setDialogType] = useState<'in' | 'out'>('out');
    const [viewOnly, setViewOnly] = useState(false);
    const [editingTx, setEditingTx] = useState<PettyCashTransaction | null>(null);
    const [formData, setFormData] = useState(emptyTxForm);
    const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
    const [isContactPopoverOpen, setIsContactPopoverOpen] = useState(false);
    const [contactSearchValue, setContactSearchValue] = useState('');
    const [isCategoryPopoverOpen, setIsCategoryPopoverOpen] = useState(false);
    const [categorySearchValue, setCategorySearchValue] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [postingId, setPostingId] = useState<string | null>(null);
    const [isContactFormOpen, setIsContactFormOpen] = useState(false);
    const [txToDelete, setTxToDelete] = useState<PettyCashTransaction | null>(null);
    
    // Category Management State
    const [isCategoryManageDialogOpen, setIsCategoryManageDialogOpen] = useState(false);
    const [categoryManageType, setCategoryManageType] = useState<'in' | 'out'>('out');
    const [newCategoryName, setNewCategoryName] = useState('');
    const [newCategoryNumber, setNewCategoryNumber] = useState('');

    const loadData = useCallback(async () => {
        if (!user) {
            if (!isAuthLoading) setIsLoading(false);
            return;
        }
        setIsLoading(true);
        try {
            const [txs, inc, exp, conts, folds, comps, inds] = await Promise.all([
                getPettyCashTransactions(user.uid),
                getIncomeCategories(user.uid),
                getExpenseCategories(user.uid),
                getContacts(), 
                getContactFolders(user.uid),
                getCompanies(user.uid),
                getIndustries(user.uid)
            ]);
            setTransactions(txs);
            setIncomeCategories(inc);
            setExpenseCategories(exp);
            setContacts(conts);
            setContactFolders(folds);
            setCompanies(comps);
            setCustomIndustries(inds);
        } catch (error: any) {
            console.error("Petty Cash Load Error:", error);
        } finally {
            setIsLoading(false);
        }
    }, [user, isAuthLoading]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const activeCategories = useMemo(() => {
        const raw = dialogType === 'in' ? incomeCategories : expenseCategories;
        const seen = new Set<string>();
        return raw.filter(cat => {
            const key = cat.categoryNumber || cat.name;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });
    }, [dialogType, incomeCategories, expenseCategories]);

    const floatValue = useMemo(() => {
        // Cash in less cash out, exact to the cent (see lib/ledger-totals).
        return sumCents(transactions.map(tx => (tx.type === 'in' ? tx.amount : -tx.amount)));
    }, [transactions]);

    const handleOpenDialog = (type: 'in' | 'out') => {
        setDialogType(type);
        setEditingTx(null);
        setViewOnly(false);
        setFormData({ ...emptyTxForm, date: todayDateKey() });
        setContactSearchValue('');
        setCategorySearchValue('');
        setIsDialogOpen(true);
    };

    const handleView = (tx: PettyCashTransaction) => {
        setDialogType(tx.type);
        setEditingTx(tx);
        setViewOnly(true);
        setFormData({
            date: tx.date,
            description: tx.description || '',
            amount: String(tx.amount),
            contact: tx.contact,
            category: tx.category,
        });
        setIsDialogOpen(true);
    };

    const handleEdit = (tx: PettyCashTransaction) => {
        if (tx.isPosted) {
            toast({ variant: 'destructive', title: 'Action Restricted', description: 'This transaction has already been posted to the General Ledger.' });
            return;
        }
        setDialogType(tx.type);
        setEditingTx(tx);
        setViewOnly(false);
        setFormData({
            date: tx.date,
            description: tx.description || '',
            amount: String(tx.amount),
            contact: tx.contact,
            category: tx.category,
        });
        setIsDialogOpen(true);
    };

    const handleCreateCategory = async (name: string) => {
        if (!user || !name.trim()) return;
        try {
            let newCat: IncomeCategory | ExpenseCategory;
            if (dialogType === 'in') {
                newCat = await addIncomeCategory({ name: name.trim(), userId: user.uid });
                setIncomeCategories(prev => [...prev, newCat]);
            } else {
                newCat = await addExpenseCategory({ name: name.trim(), userId: user.uid });
                setExpenseCategories(prev => [...prev, newCat]);
            }
            setFormData(prev => ({ ...prev, category: newCat.categoryNumber || newCat.id }));
            setIsCategoryPopoverOpen(false);
            setCategorySearchValue('');
            toast({ title: 'Category Created', description: `"${name}" has been added to your tax lines.` });
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Error', description: error.message });
        }
    };

    const handleQuickAddCategory = async () => {
        if (!user || !newCategoryName.trim()) {
            toast({ variant: 'destructive', title: 'Invalid Input', description: 'Category name is required.' });
            return;
        }
        setIsSubmitting(true);
        try {
            let newCat: IncomeCategory | ExpenseCategory;
            if (categoryManageType === 'in') {
                newCat = await addIncomeCategory({ 
                    name: newCategoryName.trim(), 
                    userId: user.uid,
                    categoryNumber: newCategoryNumber.trim() || undefined
                });
                setIncomeCategories(prev => [...prev, newCat].sort((a,b) => a.name.localeCompare(b.name)));
            } else {
                newCat = await addExpenseCategory({ 
                    name: newCategoryName.trim(), 
                    userId: user.uid,
                    categoryNumber: newCategoryNumber.trim() || undefined
                });
                setExpenseCategories(prev => [...prev, newCat].sort((a,b) => a.name.localeCompare(b.name)));
            }
            toast({ title: 'Category Created', description: `"${newCategoryName}" is now available for logging.` });
            setIsCategoryManageDialogOpen(false);
            setNewCategoryName('');
            setNewCategoryNumber('');
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Failed to create category', description: error.message });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleSaveTransaction = async () => {
        if (!user) return;
        const amountNum = parseFloat(formData.amount.replace(/,/g, ''));
        if (!formData.date || !formData.category || isNaN(amountNum) || amountNum <= 0) {
            toast({ variant: 'destructive', title: 'Invalid Input', description: 'Please fill all required fields.' });
            return;
        }

        setIsSubmitting(true);
        try {
            const txData = {
                date: formData.date,
                description: formData.description,
                amount: amountNum,
                type: dialogType,
                contact: formData.contact,
                category: formData.category,
            };

            if (editingTx) {
                await updatePettyCashTransaction(editingTx.id, txData);
                setTransactions(prev => prev.map(t => t.id === editingTx.id ? { ...t, ...txData } : t));
                toast({ title: 'Transaction Updated' });
            } else {
                const newTx = await addPettyCashTransaction({
                    ...txData,
                    isPosted: false,
                    userId: user.uid,
                });
                setTransactions(prev => [newTx, ...prev]);
                toast({ title: 'Transaction Recorded' });
            }
            setIsDialogOpen(false);
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Save Failed', description: error.message });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handlePostToGL = async (tx: PettyCashTransaction) => {
        if (!user || postingId) return;
        setPostingId(tx.id);
        setIsLoading(true);
        try {
            await postPettyCashToGL(user.uid, tx.id);
            setTransactions(prev => prev.map(t => t.id === tx.id ? { ...t, isPosted: true } : t));
            toast({ title: 'Posted to GL', description: 'Transaction successfully synchronized with the General Ledger.' });
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Posting Failed', description: error.message });
            loadData();
        } finally {
            setIsLoading(false);
            setPostingId(null);
        }
    };

    const handleDelete = async () => {
        if (!txToDelete) return;
        try {
            await deletePettyCashTransaction(txToDelete.id);
            setTransactions(prev => prev.filter(t => t.id !== txToDelete.id));
            toast({ title: 'Record Removed' });
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Delete Failed', description: error.message });
        } finally {
            setTxToDelete(null);
        }
    };

    const handleContactSave = (savedContact: Contact, isEditing: boolean) => {
        setContacts(prev => isEditing ? prev.map(c => c.id === savedContact.id ? savedContact : c) : [savedContact, ...prev]);
        setFormData(prev => ({ ...prev, contact: savedContact.name }));
        setIsContactFormOpen(false);
    };

    const formatDateSafe = (dateStr: string) => {
        // A plain day is read as a local day, not UTC, so it never shows a day early.
        const d = parseLedgerDate(dateStr);
        return d ? format(d, 'PP') : dateStr;
    };

    return (
        <div className="p-4 sm:p-6 space-y-6 flex flex-col items-center bg-muted/10 min-h-full text-black">
            <AccountingPageHeader pageTitle="Petty Cash" />
            
            <header className="text-center relative w-full max-w-4xl">
                <div className="flex items-center justify-center gap-2">
                    <h1 className="text-4xl font-bold font-headline text-primary tracking-tight mt-4">Petty Cash Accounting</h1>
                    <Button variant="ghost" size="icon" className="mt-4" onClick={() => setIsInfoOpen(true)}>
                        <Info className="h-5 w-5 text-muted-foreground" />
                    </Button>
                </div>
                <p className="text-lg text-muted-foreground max-w-2xl mx-auto mt-2">
                    The cash box is for small, immediate transactions outside of regular bank processing. 
                    Identify every dollar to maintain your <strong>Black Box of Evidence</strong>.
                </p>
                <div className="absolute top-0 right-0">
                    <Button asChild variant="ghost" size="icon">
                        <Link href="/accounting" aria-label="Close">
                            <X className="h-5 w-5" />
                        </Link>
                    </Button>
                </div>
            </header>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 w-full max-w-6xl">
                <Card className={cn("md:col-span-1 border-2", floatValue < 0 ? "border-destructive/20 bg-destructive/5" : "border-primary/20 bg-primary/5")}>
                    <CardHeader className="text-center pb-2">
                        <CardTitle className="text-sm font-bold uppercase tracking-widest text-muted-foreground">Current Box Float</CardTitle>
                    </CardHeader>
                    <CardContent className="text-center">
                        <p className={cn("text-4xl font-bold font-mono", floatValue < 0 ? "text-destructive" : "text-primary")}>
                            {formatCurrency(floatValue)}
                        </p>
                        <p className="text-xs text-muted-foreground mt-2 italic">Verify this amount against your physical cash box regularly.</p>
                    </CardContent>
                </Card>

                <Card className="md:col-span-2 flex flex-col justify-center p-6 space-y-4">
                    <div className="flex items-center gap-3">
                        <Info className="h-5 w-5 text-primary shrink-0" />
                        <p className="text-sm text-muted-foreground leading-relaxed">
                            Transactions here track the physical float. Use <strong>"Post to GL"</strong> to synchronize these records with your BKS General Ledger for formal reporting and tax compliance.
                        </p>
                    </div>
                    <div className="flex gap-3 pt-2">
                        <Button className="flex-1 h-12 text-lg font-bold shadow-lg" onClick={() => handleOpenDialog('in')}>
                            <PlusCircle className="mr-2 h-5 w-5" /> Cash In
                        </Button>
                        <Button variant="outline" className="flex-1 h-12 text-lg font-bold border-primary text-primary hover:bg-primary/5" onClick={() => handleOpenDialog('out')}>
                            <PlusCircle className="mr-2 h-5 w-5" /> Cash Out
                        </Button>
                    </div>
                </Card>
            </div>

            <Card className="w-full max-w-6xl shadow-xl">
                <CardHeader className="border-b bg-muted/30">
                    <CardTitle>Petty Cash Box Log</CardTitle>
                    <CardDescription>Records of cash flow through the physical box.</CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                    {isLoading ? (
                        <div className="flex flex-col items-center justify-center py-20 gap-4">
                            <LoaderCircle className="h-10 w-10 animate-spin text-primary" />
                            <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground animate-pulse">Counting the coins...</p>
                        </div>
                    ) : (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Date</TableHead>
                                    <TableHead>Contact / Vendor</TableHead>
                                    <TableHead>Category</TableHead>
                                    <TableHead>Description</TableHead>
                                    <TableHead className="text-right">Amount</TableHead>
                                    <TableHead className="text-center">Status</TableHead>
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {transactions.length > 0 ? transactions.map(tx => (
                                    <TableRow key={tx.id} className={cn(tx.isPosted && "opacity-60")}>
                                        <TableCell className="text-xs font-medium">{tx.date}</TableCell>
                                        <TableCell className="font-bold">{tx.contact || 'Generic Cash Customer'}</TableCell>
                                        <TableCell className="text-[10px] uppercase font-bold text-muted-foreground">{tx.category}</TableCell>
                                        <TableCell className="text-xs">{tx.description}</TableCell>
                                        <TableCell className={cn("text-right font-mono font-bold", tx.type === 'in' ? "text-green-600" : "text-red-600")}>
                                            {tx.type === 'in' ? '+' : '-'}{formatCurrency(tx.amount)}
                                        </TableCell>
                                        <TableCell className="text-center">
                                            {tx.isPosted ? (
                                                <Badge variant="secondary" className="bg-green-100 text-green-800 border-green-200">
                                                    <CheckCircle className="h-3 w-3 mr-1" /> Posted to GL
                                                </Badge>
                                            ) : (
                                                <Badge variant="outline">Pending GL</Badge>
                                            )}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <div className="flex justify-end gap-2">
                                                {!tx.isPosted && (
                                                    <Button size="sm" variant="outline" className="h-8 border-primary text-primary font-bold text-[10px] uppercase hover:bg-primary/5" onClick={() => handlePostToGL(tx)} disabled={postingId === tx.id}>
                                                        <Landmark className="mr-1.5 h-3.5 w-3.5" /> Post to GL
                                                    </Button>
                                                )}
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild>
                                                        <Button variant="ghost" size="icon" className="h-8 w-8">
                                                            <MoreVertical className="h-4 w-4" />
                                                        </Button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end">
                                                        <DropdownMenuItem onSelect={() => handleView(tx)}>
                                                            <Eye className="mr-2 h-4 w-4" /> View Details
                                                        </DropdownMenuItem>
                                                        <DropdownMenuItem onSelect={() => handleEdit(tx)} disabled={tx.isPosted}>
                                                            <Pencil className="mr-2 h-4 w-4" /> Edit Record
                                                        </DropdownMenuItem>
                                                        <DropdownMenuSeparator />
                                                        <DropdownMenuItem onSelect={() => setTxToDelete(tx)} className="text-destructive">
                                                            <Trash2 className="mr-2 h-4 w-4" /> Delete Record
                                                        </DropdownMenuItem>
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                )) : (
                                    <TableRow>
                                        <TableCell colSpan={7} className="h-32 text-center text-muted-foreground italic">
                                            No petty cash records found.
                                        </TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    )}
                </CardContent>
                <CardFooter className="bg-muted/30 border-t py-2 justify-center">
                    <p className="text-[10px] uppercase font-bold text-muted-foreground tracking-widest">Secure Cash Management</p>
                </CardFooter>
            </Card>

            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                <DialogContent className="sm:max-w-4xl text-black">
                    <DialogHeader>
                        <div className="flex items-center gap-2 text-primary mb-1">
                            <HandCoins className="h-5 w-5" />
                            <DialogTitle>
                                {viewOnly ? 'Transaction Details' : editingTx ? `Edit Cash ${dialogType === 'in' ? 'In' : 'Out'}` : `Add Cash ${dialogType === 'in' ? 'In' : 'Out'}`}
                            </DialogTitle>
                        </div>
                        <DialogDescription>
                            {viewOnly ? 'Reviewing physical cash record.' : 'Record a physical cash transaction for the petty cash box.'}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label className="text-xs uppercase font-bold text-muted-foreground">Date</Label>
                                <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
                                    <PopoverTrigger asChild>
                                        <Button variant="outline" disabled={viewOnly} className={cn("w-full justify-start text-left font-normal h-10", !formData.date && "text-muted-foreground")}>
                                            <CalendarIcon className="mr-2 h-4 w-4 opacity-50" />
                                            {formData.date ? formatDateSafe(formData.date) : "Pick a date"}
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-auto p-0">
                                        <CustomCalendar mode="single" selected={formData.date ? parseISO(formData.date) : undefined} onSelect={(d) => { if(d) setFormData(p => ({...p, date: format(d, 'yyyy-MM-dd')})); setIsDatePickerOpen(false); }} initialFocus />
                                    </PopoverContent>
                                </Popover>
                            </div>
                            <div className="space-y-2">
                                <Label className="text-xs uppercase font-bold text-muted-foreground">Amount ($)</Label>
                                <div className="relative">
                                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-mono text-sm">$</span>
                                    <Input 
                                        type="text" 
                                        readOnly={viewOnly} 
                                        className="h-10 pl-7 font-mono font-bold" 
                                        placeholder="0.00" 
                                        value={formatNumberWithCommas(formData.amount)} 
                                        onChange={e => {
                                            const val = e.target.value.replace(/,/g, '');
                                            if (val === '' || /^\d*\.?\d*$/.test(val)) {
                                                setFormData(p => ({...p, amount: val}));
                                            }
                                        }} 
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="space-y-2">
                            <Label className="text-xs uppercase font-bold text-muted-foreground">Contact / Entity</Label>
                            <div className="flex gap-2">
                                <Popover open={isContactPopoverOpen} onOpenChange={setIsContactPopoverOpen}>
                                    <PopoverTrigger asChild>
                                        <Button variant="outline" disabled={viewOnly} role="combobox" className="w-full justify-between font-normal h-10">
                                            <span className="truncate">{formData.contact || "Select or search..."}</span>
                                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                                        <Command filter={(value, search) => value.toLowerCase().includes(search.toLowerCase()) ? 1 : 0}>
                                            <CommandInput 
                                                placeholder="Search contacts..." 
                                                value={contactSearchValue}
                                                onValueChange={setContactSearchValue}
                                            />
                                            <CommandList>
                                                <CommandEmpty>
                                                    <Button 
                                                        variant="ghost" 
                                                        className="w-full justify-start text-sm text-primary" 
                                                        onClick={() => { 
                                                            setIsContactPopoverOpen(false); 
                                                            setIsContactFormOpen(true); 
                                                        }}
                                                    >
                                                        <Plus className="mr-2 h-4 w-4" /> Add New Contact
                                                    </Button>
                                                </CommandEmpty>
                                                <CommandGroup>
                                                    {contacts.map(c => (
                                                        <CommandItem 
                                                            key={c.id} 
                                                            value={c.name}
                                                            onSelect={() => { 
                                                                setFormData(p => ({...p, contact: c.name})); 
                                                                setIsContactPopoverOpen(false); 
                                                                setContactSearchValue('');
                                                            }}
                                                        >
                                                            <Check className={cn("mr-2 h-4 w-4", formData.contact === c.name ? "opacity-100" : "opacity-0")} />
                                                            {c.name}
                                                        </CommandItem>
                                                    ))}
                                                </CommandGroup>
                                            </CommandList>
                                        </Command>
                                    </PopoverContent>
                                </Popover>
                                {!viewOnly && (
                                    <Button variant="outline" size="icon" className="h-10 w-10 shrink-0" onClick={() => setIsContactFormOpen(true)}>
                                        <UserPlus className="h-4 w-4" />
                                    </Button>
                                )}
                            </div>
                        </div>

                        <div className="space-y-2">
                            <div className="flex items-center justify-between">
                                <Label className="text-xs uppercase font-bold text-muted-foreground">Category Line Item</Label>
                                <Button 
                                    type="button"
                                    variant="outline" 
                                    size="sm" 
                                    className="h-8 px-4 text-xs font-bold uppercase tracking-wider text-primary border-primary hover:bg-primary/5 shadow-sm"
                                    onClick={() => {
                                        setCategoryManageType(formData.type === 'in' ? 'in' : 'out');
                                        setIsCategoryManageDialogOpen(true);
                                    }}
                                >
                                    <Plus className="mr-2 h-4 w-4" /> Add New Category
                                </Button>
                            </div>
                            <Popover open={isCategoryPopoverOpen} onOpenChange={setIsCategoryPopoverOpen}>
                                <PopoverTrigger asChild>
                                    <Button variant="outline" disabled={viewOnly} role="combobox" className="w-full justify-between font-normal h-10">
                                        {formData.category ? (activeCategories.find(c => (c.categoryNumber || c.id) === formData.category)?.name || formData.category) : "Select Category or enter New category..."}
                                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                                    <Command filter={(value, search) => value.toLowerCase().includes(search.toLowerCase()) ? 1 : 0}>
                                        <CommandInput 
                                            placeholder="Search or type new category..." 
                                            value={categorySearchValue}
                                            onValueChange={setCategorySearchValue}
                                        />
                                        <CommandList className="max-h-[300px]">
                                            <CommandEmpty>
                                                <Button 
                                                    variant="ghost" 
                                                    className="w-full justify-start text-sm text-primary" 
                                                    onClick={() => handleCreateCategory(categorySearchValue)}
                                                >
                                                    <Plus className="mr-2 h-4 w-4" /> Create "{categorySearchValue}"
                                                </Button>
                                            </CommandEmpty>
                                            <CommandGroup>
                                                {activeCategories.map(cat => (
                                                    <CommandItem key={cat.id} onSelect={() => { setFormData(p => ({...p, category: cat.categoryNumber || cat.id})); setIsCategoryPopoverOpen(false); }}>
                                                        <Check className={cn("mr-2 h-4 w-4", formData.category === (cat.categoryNumber || cat.id) ? "opacity-100" : "opacity-0")} />
                                                        <div className="flex flex-col">
                                                            <span className="font-bold text-[10px] text-muted-foreground uppercase tracking-wider">Line {cat.categoryNumber}</span>
                                                            <span className="text-sm">{cat.name}</span>
                                                        </div>
                                                    </CommandItem>
                                                ))}
                                            </CommandGroup>
                                        </CommandList>
                                    </Command>
                                </PopoverContent>
                            </Popover>
                        </div>

                        <div className="space-y-2">
                            <Label className="text-xs uppercase font-bold text-muted-foreground">Description</Label>
                            <Input placeholder="What was this for?" readOnly={viewOnly} value={formData.description} onChange={e => setFormData(p => ({...p, description: e.target.value}))} />
                        </div>
                    </div>
                    <DialogFooter className="bg-muted/10 -mx-6 -mb-6 p-6 rounded-b-lg">
                        <Button variant="ghost" onClick={() => setIsDialogOpen(false)} disabled={isSubmitting}>
                            {viewOnly ? 'Close' : 'Cancel'}
                        </Button>
                        {!viewOnly && (
                            <Button onClick={handleSaveTransaction} disabled={isSubmitting} className="font-bold">
                                {isSubmitting && <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />}
                                {editingTx ? 'Update Entry' : 'Log Cash Transaction'}
                            </Button>
                        )}
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={isCategoryManageDialogOpen} onOpenChange={setIsCategoryManageDialogOpen}>
                <DialogContent className="sm:max-w-md text-black">
                    <DialogHeader>
                        <div className="flex items-center gap-2 text-primary mb-1">
                            <PlusCircle className="h-5 w-5" />
                            <DialogTitle>Add {categoryManageType === 'in' ? 'Income' : 'Expense'} Category</DialogTitle>
                        </div>
                        <DialogDescription>
                            Create a custom account for your BKS financial records.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-4 space-y-4">
                        <div className="space-y-2">
                            <Label className="text-xs uppercase font-bold text-muted-foreground tracking-widest">Category Name</Label>
                            <Input 
                                value={newCategoryName} 
                                onChange={e => setNewCategoryName(e.target.value)} 
                                placeholder="e.g., Office Supplies, Consulting Fees" 
                                className="h-10 font-semibold"
                            />
                        </div>
                        <div className="space-y-2">
                            <Label className="text-xs uppercase font-bold text-muted-foreground tracking-widest">Reference # (Optional)</Label>
                            <Input 
                                value={newCategoryNumber} 
                                onChange={e => setNewCategoryNumber(e.target.value)} 
                                placeholder="e.g., C-101" 
                                className="h-10 font-mono"
                            />
                            <p className="text-[10px] text-muted-foreground italic">
                                Leave blank to automatically assign the next available "C-" reference.
                            </p>
                        </div>
                    </div>
                    <DialogFooter className="bg-muted/10 -mx-6 -mb-6 p-6 rounded-b-lg">
                        <Button variant="ghost" onClick={() => setIsCategoryManageDialogOpen(false)} disabled={isSubmitting}>
                            Cancel
                        </Button>
                        <Button onClick={handleQuickAddCategory} disabled={isSubmitting} className="font-bold">
                            {isSubmitting && <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />}
                            Create Category
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={isInfoOpen} onOpenChange={setIsInfoOpen}>
                <DialogContent className="sm:max-w-xl text-black">
                    <DialogHeader>
                        <div className="flex items-center gap-2 text-primary mb-1">
                            <Info className="h-5 w-5" />
                            <DialogTitle className="text-2xl font-headline">About Petty Cash Accounting</DialogTitle>
                        </div>
                        <DialogDescription>
                            Understanding and managing your business's physical cash float.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-4 space-y-4 text-sm leading-relaxed">
                        <section className="space-y-2">
                            <h4 className="font-bold text-foreground">What is Petty Cash?</h4>
                            <p className="text-muted-foreground">
                                Petty cash is a small amount of physical currency kept on hand for minor business expenses (e.g., office supplies, parking, or coffee) where using a cheque or credit card is impractical.
                            </p>
                        </section>
                        <section className="space-y-2">
                            <h4 className="font-bold text-foreground">How It Works</h4>
                            <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
                                <li><strong>Cash In:</strong> Use this to record adding money to the box (e.g., drawing $100 from the bank to start the "float").</li>
                                <li><strong>Cash Out:</strong> Record every small purchase. Link these to a Contact and a Category Line Item.</li>
                                <li><strong>Post to GL:</strong> This is the most critical step. Transactions here are in a "staging" area. Posting them moves them into your <strong>BKS General Ledger</strong> for formal reporting.</li>
                            </ul>
                        </section>
                        <section className="space-y-2">
                            <h4 className="font-bold text-foreground">Instructions for Audit-Readiness</h4>
                            <ol className="list-decimal pl-5 space-y-1 text-muted-foreground">
                                <li><strong>Keep Receipts:</strong> Always place the physical receipt in your cash box.</li>
                                <li><strong>Record Immediately:</strong> Log the transaction in Ogeemo the moment the cash leaves the box.</li>
                                <li><strong>Verify Float:</strong> Regularly count your physical cash. It should always match the <strong>Current Box Float</strong> shown on this dashboard.</li>
                                <li><strong>Sync Regularly:</strong> Post transactions to the GL at least once a month to keep your financial snapshots accurate.</li>
                            </ol>
                        </section>
                    </div>
                    <DialogFooter>
                        <Button onClick={() => setIsInfoOpen(false)}>Got it!</Button>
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

            <AlertDialog open={!!txToDelete} onOpenChange={(open) => { if (!open) setTxToDelete(null); }}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This will permanently delete the cash record for "{txToDelete?.contact || 'Untitled'}". This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDelete} className="bg-destructive hover:bg-destructive/90">Delete Record</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
