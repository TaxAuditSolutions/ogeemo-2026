
'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import {
    Form,
    FormControl,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
    FormDescription,
} from "@/components/ui/form";
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/context/auth-context';
import { createUserInTenant, updateUserInTenant } from '@/app/actions/user-actions';
import { getUsers } from '@/core/user-profile-service';
import { addWorker, updateWorker } from '@/services/payroll-service';

import type { SidebarAccessConfig, UserProfile } from '@/core/user-profile-service';
import { createTenantWithSuperAdmin } from '@/app/actions/org-actions';
import { getAssignableRoles, ROLE_LABELS } from '@/core/rbac';
import { getContacts, type Contact } from '@/services/contact-service';
import { allMenuItems } from '@/lib/menu-items';
import {
    LoaderCircle,
    Eye,
    EyeOff,
    Search,
    ChevronLeft,
    ChevronsUpDown,
    Check,
    X,
    Save,
    Building2,
    Users,
} from 'lucide-react';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { strongPasswordSchema } from '@/lib/password-policy';

const menuAccessOptions = [
    { value: 'inherit', label: 'Inherit default role visibility' },
    { value: 'allowlist', label: 'Custom app access (checkbox list)' },
] as const;

const userSchema = z.object({
    name: z.string().min(2, { message: 'Name is required.' }),
    email: z.string().email({ message: 'A valid email is required.' }),
    employeeNumber: z.string().optional(),
    password: z.union([z.literal(''), strongPasswordSchema]).optional(),
    notes: z.string().optional(),
    accessLevel: z.enum(['super_admin', 'org_admin', 'editor', 'viewer', 'none']).default('viewer'),
    companyName: z.string().optional(),
    menuAccessMode: z.enum(['inherit', 'allowlist']).default('inherit'),
});

type UserFormData = z.infer<typeof userSchema>;

interface AddUserDialogProps {
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
    onUserAdded: () => void;
    userToEdit: UserProfile | null;
    /** Pre-fill for the mirror "Create sign-in" flow from the Employees list. */
    preset?: { name?: string; email?: string };
}

export function AddUserDialog({ isOpen, onOpenChange, onUserAdded, userToEdit, preset }: AddUserDialogProps) {
    const [isSaving, setIsSaving] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [contacts, setContacts] = useState<Contact[]>([]);
    const [isLoadingContacts, setIsLoadingContacts] = useState(false);
    const [isContactPopoverOpen, setIsContactPopoverOpen] = useState(false);
    const [selectedContactId, setSelectedContactId] = useState<string | null>(null);
    const [isCreatingNewTenant, setIsCreatingNewTenant] = useState(false);
    // One-onboarding model: creating a user also establishes their Employee
    // record unless the admin opts out (people-model.md).
    const [addToWorkforce, setAddToWorkforce] = useState(true);
    const [signInEmails, setSignInEmails] = useState<Set<string>>(new Set());
    const [sidebarAccessMode, setSidebarAccessMode] = useState<'inherit' | 'allowlist'>('inherit');
    const [selectedSidebarTargets, setSelectedSidebarTargets] = useState<Set<string>>(() => new Set(allMenuItems.map((item) => item.href)));

    const { user: currentUser, accessLevel: actingAccessLevel, isMasterTenant } = useAuth();
    const { toast } = useToast();

    // Only offer roles the acting user is permitted to assign, per the hierarchy matrix.
    const assignableRoles = getAssignableRoles(actingAccessLevel, isMasterTenant);
    const isEditingSuperAdmin = userToEdit?.accessLevel === 'super_admin';
    // Only master-tenant super admins may spin up a brand-new, fully isolated tenant here.
    const canCreateNewTenant = !userToEdit && isMasterTenant && actingAccessLevel === 'super_admin';

    const formMethods = useForm<UserFormData>({
        resolver: zodResolver(userSchema),
        defaultValues: {
            name: '',
            email: '',
            employeeNumber: '',
            password: '',
            notes: '',
            accessLevel: 'viewer',
            menuAccessMode: 'inherit',
        },
    });

    const { reset, handleSubmit, setValue, setError } = formMethods;

    const loadContacts = useCallback(async () => {
        if (!currentUser) return;
        setIsLoadingContacts(true);
        try {
            const [fetchedContacts, fetchedUsers] = await Promise.all([
                getContacts(), // Synchronized Directory
                getUsers().catch(() => []),
            ]);
            setContacts(fetchedContacts);
            setSignInEmails(new Set(fetchedUsers.map((u) => (u.email || '').toLowerCase()).filter(Boolean)));
        } catch (error) {
            // Error is centrally handled by the FirebaseErrorListener
        } finally {
            setIsLoadingContacts(false);
        }
    }, [currentUser]);

    useEffect(() => {
        if (isOpen) {
            loadContacts();
            if (userToEdit) {
                reset({
                    name: userToEdit.displayName || '',
                    email: userToEdit.email || '',
                    employeeNumber: userToEdit.employeeNumber || '',
                    notes: userToEdit.notes || '',
                    password: '',
                    accessLevel: userToEdit.accessLevel || 'viewer',
                    companyName: '',
                    menuAccessMode: userToEdit.sidebarAccess?.mode === 'allowlist' ? 'allowlist' : 'inherit',
                });
                const configuredMenuAccess = userToEdit.sidebarAccess?.mode === 'allowlist' ? userToEdit.sidebarAccess.allowedMenuItems ?? [] : allMenuItems.map((item) => item.href);
                setSidebarAccessMode(userToEdit.sidebarAccess?.mode === 'allowlist' ? 'allowlist' : 'inherit');
                setSelectedSidebarTargets(new Set(configuredMenuAccess));
                setSelectedContactId(null);
            } else {
                setAddToWorkforce(true);
                reset({ name: preset?.name ?? '', email: preset?.email ?? '', employeeNumber: '', password: '', notes: '', accessLevel: 'viewer', companyName: '', menuAccessMode: 'inherit' });
                setSidebarAccessMode('inherit');
                setSelectedSidebarTargets(new Set(allMenuItems.map((item) => item.href)));
                setSelectedContactId(null);
                setIsCreatingNewTenant(false);
            }
        }
    }, [isOpen, userToEdit, reset, loadContacts]);

    const handleSelectContact = (contact: Contact) => {
        setSelectedContactId(contact.id);
        setValue('name', contact.name);
        setValue('email', contact.email || '');
        setValue('employeeNumber', contact.employeeNumber || '');
        setIsContactPopoverOpen(false);
        toast({ title: "Contact Selected", description: `Pre-filled details for ${contact.name}.` });
    };

    const handleClearSelection = () => {
        setSelectedContactId(null);
        setValue('name', '');
        setValue('email', '');
        setValue('employeeNumber', '');
    };

    const toggleSidebarTarget = (href: string) => {
        setSelectedSidebarTargets((previous) => {
            const next = new Set(previous);
            if (next.has(href)) {
                next.delete(href);
            } else {
                next.add(href);
            }
            return next;
        });
    };

    const selectAllSidebarTargets = () => setSelectedSidebarTargets(new Set(allMenuItems.map((item) => item.href)));

    const onSubmit = async (values: UserFormData) => {
        if (!currentUser) return;
        setIsSaving(true);

        const sidebarAccess: SidebarAccessConfig | undefined = sidebarAccessMode === 'inherit'
            ? { mode: 'inherit' }
            : {
                mode: 'allowlist',
                allowedMenuItems: Array.from(selectedSidebarTargets).sort(),
            };

        try {
            if (userToEdit) {
                await updateUserInTenant({
                    targetUid: userToEdit.id,
                    displayName: values.name,
                    employeeNumber: values.employeeNumber,
                    notes: values.notes,
                    newRole: isEditingSuperAdmin ? undefined : (values.accessLevel as any),
                    sidebarAccess,
                });
                toast({ title: 'User Updated' });
            } else if (canCreateNewTenant && isCreatingNewTenant) {
                if (!values.companyName?.trim()) {
                    setError('companyName', { message: 'Company name is required.' });
                    setIsSaving(false);
                    return;
                }
                await createTenantWithSuperAdmin({
                    companyName: values.companyName.trim(),
                    email: values.email,
                    name: values.name,
                    employeeNumber: values.employeeNumber,
                    notes: values.notes,
                    password: values.password || undefined,
                });
                toast({ title: 'Tenant Created', description: `"${values.companyName}" has been provisioned with ${values.email} as its super admin.` });
            } else {
                if (!values.password) {
                    setError('password', { message: 'Password is required.' });
                    setIsSaving(false);
                    return;
                }

                await createUserInTenant({
                    email: values.email,
                    password: values.password,
                    name: values.name,
                    employeeNumber: values.employeeNumber,
                    notes: values.notes,
                    accessLevel: values.accessLevel as any,
                    sidebarAccess,
                });

                if (addToWorkforce) {
                    const emailNorm = (values.email || '').trim().toLowerCase();
                    const existing =
                        (selectedContactId ? contacts.find((c) => c.id === selectedContactId) : undefined) ||
                        contacts.find((c) => c.email && c.email.toLowerCase() === emailNorm);
                    if (existing) {
                        // Same person already in the directory: convert them to a
                        // Worker (updateWorker re-files into the Workers taxonomy).
                        await updateWorker(existing.id, { workerType: 'employee' });
                    } else {
                        await addWorker({
                            name: values.name,
                            email: values.email,
                            employeeNumber: values.employeeNumber,
                            workerType: 'employee',
                            payType: 'salary',
                            payRate: 0,
                            userId: currentUser.uid,
                            folderId: '',
                        });
                    }
                    toast({ title: 'User Created', description: `${values.name} was also added to Employees and can now be assigned work.` });
                } else {
                    toast({ title: 'User Created' });
                }
            }
            onUserAdded();
            onOpenChange(false);
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Action Failed', description: error.message });
        } finally {

            setIsSaving(false);
        }
    };

    const selectedContact = contacts.find(c => c.id === selectedContactId);

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="w-full h-full max-w-none top-0 left-0 translate-x-0 translate-y-0 rounded-none sm:rounded-none border-0 flex flex-col p-0 overflow-hidden bg-slate-50 dark:bg-slate-950">
                <ScrollArea className="flex-1">
                    <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
                        {/* Contextual back action */}
                        <button
                            type="button"
                            onClick={() => onOpenChange(false)}
                            className="inline-flex items-center gap-1 text-sm font-medium text-[#0c6b53] dark:text-emerald-400 transition-opacity hover:opacity-80"
                        >
                            <ChevronLeft className="h-4 w-4" />
                            <span>Back to User Manager</span>
                        </button>

                        {/* Header lockup */}
                        <header className="flex items-center gap-4">
                            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                                <OgeemoIcon name="user-manager" className="h-10 w-10" framed={false} />
                            </div>
                            <div>
                                <DialogTitle className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
                                    {userToEdit ? 'Edit User' : isCreatingNewTenant ? 'Create Tenant & Super Admin' : 'Add User'}
                                </DialogTitle>
                                <DialogDescription className="mt-0.5 text-sm sm:text-base text-slate-500 dark:text-slate-400">
                                    {userToEdit
                                        ? 'Update account details, access level, and visible apps for this user.'
                                        : 'Link a contact from your directory or create a new team account.'}
                                </DialogDescription>
                            </div>
                        </header>

                        {/* Single-Elevation Form Card */}
                        <section className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                            {canCreateNewTenant && (
                                <div className="flex items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 bg-[#eef5f2] dark:bg-emerald-950/35 px-5 py-4 sm:px-7">
                                    <div className="flex items-start gap-3">
                                        <Building2 className="mt-0.5 h-5 w-5 shrink-0 text-[#0c6b53] dark:text-emerald-400" />
                                        <div>
                                            <Label className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                                Create a new tenant instead
                                            </Label>
                                            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                                                Provision a brand-new, isolated company with this person as its super admin rather than adding them to your current organization.
                                            </p>
                                        </div>
                                    </div>
                                    <Switch checked={isCreatingNewTenant} onCheckedChange={setIsCreatingNewTenant} />
                                </div>
                            )}

                            <div className="p-5 sm:p-7 space-y-6">
                                {!userToEdit && !isCreatingNewTenant && (
                                    <div className="space-y-4 rounded-xl border border-slate-200/85 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4">
                                        <div className="space-y-1.5">
                                            <Label className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
                                                Select from contact directory{' '}
                                                <span className="font-normal text-slate-400 dark:text-slate-500">(optional)</span>
                                            </Label>
                                            <div className="flex gap-2">
                                                <Popover open={isContactPopoverOpen} onOpenChange={setIsContactPopoverOpen}>
                                                    <PopoverTrigger asChild>
                                                        <Button
                                                            type="button"
                                                            variant="outline"
                                                            role="combobox"
                                                            className="h-10 w-full justify-start gap-2 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-normal"
                                                        >
                                                            <Search className="h-4 w-4 shrink-0 text-slate-400" />
                                                            <span
                                                                className={cn(
                                                                    'truncate',
                                                                    selectedContact
                                                                        ? 'text-slate-900 dark:text-slate-100'
                                                                        : 'text-slate-400 dark:text-slate-500',
                                                                )}
                                                            >
                                                                {selectedContact ? selectedContact.name : 'Search existing contacts...'}
                                                            </span>
                                                            <ChevronsUpDown className="ml-auto h-4 w-4 shrink-0 text-slate-400" />
                                                        </Button>
                                                    </PopoverTrigger>
                                                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                                                        <Command>
                                                            <CommandInput placeholder="Search name or email..." />
                                                            <CommandList>
                                                                <CommandEmpty>
                                                                    {isLoadingContacts ? (
                                                                        <LoaderCircle className="h-4 w-4 animate-spin mx-auto text-[#0c6b53]" />
                                                                    ) : (
                                                                        'No contact found.'
                                                                    )}
                                                                </CommandEmpty>
                                                                <CommandGroup>
                                                                    {contacts.map((contact) => (
                                                                        <CommandItem
                                                                            key={contact.id}
                                                                            value={`${contact.name} ${contact.email} ${contact.workerType ? 'worker' : ''} ${signInEmails.has((contact.email || '').toLowerCase()) ? 'signed in' : ''}`}
                                                                            onSelect={() => handleSelectContact(contact)}
                                                                        >
                                                                            <Check
                                                                                className={cn(
                                                                                    'mr-2 h-4 w-4 text-[#0c6b53]',
                                                                                    selectedContactId === contact.id ? 'opacity-100' : 'opacity-0',
                                                                                )}
                                                                            />
                                                                            <div className="flex flex-col min-w-0">
                                                                                <span className="font-medium truncate">{contact.name}</span>
                                                                                <span className="text-xs text-slate-500 truncate">{contact.email}</span>
                                                                                {(contact.workerType || signInEmails.has((contact.email || '').toLowerCase())) && (
                                                                                    <span className="mt-0.5 text-[11px] text-[#0c6b53] dark:text-emerald-400">
                                                                                        {[
                                                                                            contact.workerType ? 'Employee' : null,
                                                                                            signInEmails.has((contact.email || '').toLowerCase()) ? 'Has sign-in' : null,
                                                                                        ]
                                                                                            .filter(Boolean)
                                                                                            .join(' · ')}
                                                                                    </span>
                                                                                )}
                                                                            </div>
                                                                        </CommandItem>
                                                                    ))}
                                                                </CommandGroup>
                                                            </CommandList>
                                                        </Command>
                                                    </PopoverContent>
                                                </Popover>
                                                {selectedContactId && (
                                                    <Button
                                                        type="button"
                                                        variant="outline"
                                                        size="icon"
                                                        className="h-10 w-10 shrink-0 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900"
                                                        onClick={handleClearSelection}
                                                        title="Clear selection"
                                                    >
                                                        <X className="h-4 w-4" />
                                                    </Button>
                                                )}
                                            </div>
                                        </div>

                                        <div className="flex items-center justify-between gap-4 border-t border-slate-200/80 dark:border-slate-800 pt-3.5">
                                            <div className="flex items-start gap-2.5">
                                                <Users className="mt-0.5 h-4 w-4 shrink-0 text-[#0c6b53] dark:text-emerald-400" />
                                                <div>
                                                    <Label className="text-sm font-medium text-slate-900 dark:text-slate-100">
                                                        Add to Employees
                                                    </Label>
                                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                                        Makes this person assignable in Activity Manager, Time Logs, and Payroll.
                                                    </p>
                                                </div>
                                            </div>
                                            <Switch checked={addToWorkforce} onCheckedChange={setAddToWorkforce} />
                                        </div>
                                    </div>
                                )}

                                <Form {...formMethods}>
                                    <form id="add-user-form" onSubmit={handleSubmit(onSubmit)} className="space-y-6" autoComplete="off">
                                        <div className="space-y-4">
                                            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 border-b border-slate-100 dark:border-slate-800 pb-2">
                                                {userToEdit
                                                    ? 'Account details'
                                                    : isCreatingNewTenant
                                                        ? 'New tenant & founding super admin'
                                                        : 'Account details'}
                                            </h3>

                                            {isCreatingNewTenant && (
                                                <FormField
                                                    control={formMethods.control}
                                                    name="companyName"
                                                    render={({ field }) => (
                                                        <FormItem>
                                                            <FormLabel className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
                                                                Company name <span className="text-[#0c6b53] dark:text-emerald-400">*</span>
                                                            </FormLabel>
                                                            <FormControl>
                                                                <Input
                                                                    placeholder="Acme Inc."
                                                                    {...field}
                                                                    className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60"
                                                                />
                                                            </FormControl>
                                                            <FormMessage />
                                                        </FormItem>
                                                    )}
                                                />
                                            )}

                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                <FormField
                                                    control={formMethods.control}
                                                    name="name"
                                                    render={({ field }) => (
                                                        <FormItem>
                                                            <FormLabel className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
                                                                Full name <span className="text-[#0c6b53] dark:text-emerald-400">*</span>
                                                            </FormLabel>
                                                            <FormControl>
                                                                <Input
                                                                    placeholder="Jane Doe"
                                                                    {...field}
                                                                    className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60"
                                                                    autoComplete="off"
                                                                />
                                                            </FormControl>
                                                            <FormMessage />
                                                        </FormItem>
                                                    )}
                                                />
                                                <FormField
                                                    control={formMethods.control}
                                                    name="email"
                                                    render={({ field }) => (
                                                        <FormItem>
                                                            <FormLabel className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
                                                                Email address <span className="text-[#0c6b53] dark:text-emerald-400">*</span>
                                                            </FormLabel>
                                                            <FormControl>
                                                                <Input
                                                                    type="email"
                                                                    placeholder="name@company.com"
                                                                    {...field}
                                                                    readOnly={!!userToEdit}
                                                                    className={cn(
                                                                        'h-10 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60',
                                                                        userToEdit && 'bg-slate-100/80 dark:bg-slate-800/60 text-slate-500',
                                                                    )}
                                                                    autoComplete="off"
                                                                />
                                                            </FormControl>
                                                            <FormMessage />
                                                        </FormItem>
                                                    )}
                                                />
                                            </div>

                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                <FormField
                                                    control={formMethods.control}
                                                    name="employeeNumber"
                                                    render={({ field }) => (
                                                        <FormItem>
                                                            <FormLabel className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
                                                                Employee ID{' '}
                                                                <span className="font-normal text-slate-400 dark:text-slate-500">(optional)</span>
                                                            </FormLabel>
                                                            <FormControl>
                                                                <Input
                                                                    placeholder="e.g. 1001"
                                                                    {...field}
                                                                    className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60 tabular-nums"
                                                                />
                                                            </FormControl>
                                                            <FormMessage />
                                                        </FormItem>
                                                    )}
                                                />
                                                {!userToEdit && (
                                                    <FormField
                                                        control={formMethods.control}
                                                        name="password"
                                                        render={({ field }) => (
                                                            <FormItem>
                                                                <FormLabel className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
                                                                    Password{' '}
                                                                    {!isCreatingNewTenant ? (
                                                                        <span className="text-[#0c6b53] dark:text-emerald-400">*</span>
                                                                    ) : (
                                                                        <span className="font-normal text-slate-400 dark:text-slate-500">(optional)</span>
                                                                    )}
                                                                </FormLabel>
                                                                <FormControl>
                                                                    <div className="relative">
                                                                        <Input
                                                                            type={showPassword ? 'text' : 'password'}
                                                                            placeholder={
                                                                                isCreatingNewTenant
                                                                                    ? 'Leave blank to send a reset link'
                                                                                    : '••••••••'
                                                                            }
                                                                            {...field}
                                                                            className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60 pr-10"
                                                                            autoComplete="new-password"
                                                                        />
                                                                        <Button
                                                                            type="button"
                                                                            variant="ghost"
                                                                            size="icon"
                                                                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                                                                            className="absolute right-1 top-1/2 -translate-y-1/2 h-8 w-8 text-slate-400 hover:text-slate-700 hover:bg-transparent"
                                                                            onClick={() => setShowPassword(!showPassword)}
                                                                        >
                                                                            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                                                        </Button>
                                                                    </div>
                                                                </FormControl>
                                                                <FormDescription className="text-xs text-slate-500">
                                                                    Use a strong password to protect workspace access.
                                                                </FormDescription>
                                                                <FormMessage />
                                                            </FormItem>
                                                        )}
                                                    />
                                                )}
                                            </div>
                                        </div>

                                        {!isCreatingNewTenant && (
                                            <div className="space-y-4">
                                                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 border-b border-slate-100 dark:border-slate-800 pb-2">
                                                    Permissions &amp; app visibility
                                                </h3>

                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                    <FormField
                                                        control={formMethods.control}
                                                        name="accessLevel"
                                                        render={({ field }) => (
                                                            <FormItem>
                                                                <FormLabel className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
                                                                    Access level
                                                                </FormLabel>
                                                                <Select
                                                                    onValueChange={field.onChange}
                                                                    defaultValue={field.value}
                                                                    value={field.value}
                                                                    disabled={isEditingSuperAdmin}
                                                                >
                                                                    <FormControl>
                                                                        <SelectTrigger
                                                                            className={cn(
                                                                                'h-10 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60',
                                                                                isEditingSuperAdmin && 'bg-slate-100/80 dark:bg-slate-800/60',
                                                                            )}
                                                                        >
                                                                            <SelectValue placeholder="Select an access level" />
                                                                        </SelectTrigger>
                                                                    </FormControl>
                                                                    <SelectContent>
                                                                        {isEditingSuperAdmin ? (
                                                                            <SelectItem value="super_admin">{ROLE_LABELS.super_admin}</SelectItem>
                                                                        ) : (
                                                                            <>
                                                                                {assignableRoles.map((role) => (
                                                                                    <SelectItem key={role} value={role}>
                                                                                        {ROLE_LABELS[role]}
                                                                                    </SelectItem>
                                                                                ))}
                                                                                <SelectItem value="none">No access (revoked)</SelectItem>
                                                                            </>
                                                                        )}
                                                                    </SelectContent>
                                                                </Select>
                                                                {isEditingSuperAdmin && (
                                                                    <FormDescription className="text-xs text-slate-500">
                                                                        Super Admin access is locked so every tenant keeps at least one Super Admin.
                                                                    </FormDescription>
                                                                )}
                                                                <FormMessage />
                                                            </FormItem>
                                                        )}
                                                    />

                                                    <FormItem>
                                                        <FormLabel className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
                                                            Sidebar access
                                                        </FormLabel>
                                                        <Select
                                                            value={sidebarAccessMode}
                                                            onValueChange={(value) => setSidebarAccessMode(value as 'inherit' | 'allowlist')}
                                                        >
                                                            <FormControl>
                                                                <SelectTrigger className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60">
                                                                    <SelectValue placeholder="Select visibility mode" />
                                                                </SelectTrigger>
                                                            </FormControl>
                                                            <SelectContent>
                                                                {menuAccessOptions.map((option) => (
                                                                    <SelectItem key={option.value} value={option.value}>
                                                                        {option.label}
                                                                    </SelectItem>
                                                                ))}
                                                            </SelectContent>
                                                        </Select>
                                                        <FormDescription className="text-xs text-slate-500">
                                                            Default follows role permissions; custom lets you choose individual apps.
                                                        </FormDescription>
                                                    </FormItem>
                                                </div>

                                                {sidebarAccessMode !== 'inherit' && (
                                                    <div className="space-y-3 rounded-xl border border-slate-200/85 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4">
                                                        <div className="flex items-center justify-between gap-3">
                                                            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                                                Visible apps ({selectedSidebarTargets.size})
                                                            </div>
                                                            <div className="flex gap-2">
                                                                <Button
                                                                    type="button"
                                                                    variant="outline"
                                                                    size="sm"
                                                                    onClick={selectAllSidebarTargets}
                                                                    className="h-8 rounded-lg text-xs"
                                                                >
                                                                    Select all
                                                                </Button>
                                                                <Button
                                                                    type="button"
                                                                    variant="ghost"
                                                                    size="sm"
                                                                    onClick={() => setSelectedSidebarTargets(new Set())}
                                                                    className="h-8 rounded-lg text-xs text-slate-500"
                                                                >
                                                                    Clear all
                                                                </Button>
                                                            </div>
                                                        </div>
                                                        <div className="grid max-h-72 grid-cols-1 gap-2 overflow-auto rounded-lg border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 md:grid-cols-2">
                                                            {allMenuItems.map((item) => (
                                                                <label
                                                                    key={item.href}
                                                                    className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200/70 dark:border-slate-800 px-3 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20"
                                                                >
                                                                    <input
                                                                        type="checkbox"
                                                                        checked={selectedSidebarTargets.has(item.href)}
                                                                        onChange={() => toggleSidebarTarget(item.href)}
                                                                        className="h-4 w-4 rounded border-slate-300 accent-[#0c6b53]"
                                                                    />
                                                                    <span>{item.label}</span>
                                                                </label>
                                                            ))}
                                                        </div>
                                                    </div>
                                                )}

                                                <FormField
                                                    control={formMethods.control}
                                                    name="notes"
                                                    render={({ field }) => (
                                                        <FormItem>
                                                            <FormLabel className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
                                                                Administrative notes{' '}
                                                                <span className="font-normal text-slate-400 dark:text-slate-500">(optional)</span>
                                                            </FormLabel>
                                                            <FormControl>
                                                                <Textarea
                                                                    placeholder="Background details or permission notes..."
                                                                    rows={4}
                                                                    className="rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60 text-sm resize-y"
                                                                    {...field}
                                                                />
                                                            </FormControl>
                                                            <FormMessage />
                                                        </FormItem>
                                                    )}
                                                />
                                            </div>
                                        )}

                                        {/* Footer Actions */}
                                        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 dark:border-slate-800 pt-5">
                                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                                Permissions take effect immediately for this workspace.
                                            </p>
                                            <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    onClick={() => onOpenChange(false)}
                                                    disabled={isSaving}
                                                    className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700 px-5 text-sm font-medium whitespace-nowrap"
                                                >
                                                    Cancel
                                                </Button>
                                                <Button
                                                    type="submit"
                                                    form="add-user-form"
                                                    disabled={isSaving}
                                                    className="h-10 rounded-lg bg-[#0c6b53] hover:bg-[#095542] text-white px-6 text-sm font-semibold whitespace-nowrap"
                                                >
                                                    {isSaving ? (
                                                        <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
                                                    ) : (
                                                        <Save className="mr-2 h-4 w-4" />
                                                    )}
                                                    {userToEdit
                                                        ? 'Save changes'
                                                        : isCreatingNewTenant
                                                            ? 'Create tenant'
                                                            : 'Create user'}
                                                </Button>
                                            </div>
                                        </div>
                                    </form>
                                </Form>
                            </div>
                        </section>
                    </div>
                </ScrollArea>
            </DialogContent>
        </Dialog>
    );
}
