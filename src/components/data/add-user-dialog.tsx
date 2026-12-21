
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
import { LoaderCircle, Eye, EyeOff, Search, UserPlus, ChevronsUpDown, Check, X, Save, Building2, Users } from 'lucide-react';
import { OgeemoInfoIcon as Info } from '@/components/icons/ogeemo-icons';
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
            <DialogContent className="w-full h-full max-w-none top-0 left-0 translate-x-0 translate-y-0 rounded-none sm:rounded-none flex flex-col p-0 overflow-hidden text-black">
                <DialogHeader className="p-6 shrink-0 border-b bg-muted/10 text-center sm:text-center">
                    <div className="flex items-center justify-center gap-3 text-primary mb-1">
                        <UserPlus className="h-6 w-6" />
                        <DialogTitle className="text-2xl font-headline uppercase tracking-tight">
                            {userToEdit ? 'Edit User Node' : 'Add New User Node'}
                        </DialogTitle>
                    </div>
                    <DialogDescription>
                        {userToEdit ? 'Update the identity and authority levels for this user.' : 'Link a contact from your directory or create a new system identity.'}
                    </DialogDescription>
                </DialogHeader>

                <ScrollArea className="flex-1">
                    <div className="max-w-4xl mx-auto w-full">
                        {canCreateNewTenant && (
                            <div className="px-6 py-4 bg-muted/30 border-b flex items-center justify-between gap-4">
                                <div className="flex items-center gap-3">
                                    <Building2 className="h-5 w-5 text-primary" />
                                    <div>
                                        <Label className="font-semibold">Create a New Tenant</Label>
                                        <p className="text-xs text-muted-foreground">Provision a brand-new, fully isolated company with this person as its super admin, instead of adding them to your own organization.</p>
                                    </div>
                                </div>
                                <Switch checked={isCreatingNewTenant} onCheckedChange={setIsCreatingNewTenant} />
                            </div>
                        )}
                        {!userToEdit && !isCreatingNewTenant && (
                            <div className="px-6 py-6 bg-primary/5 border-b space-y-3">
                                <Label className="text-xs font-bold uppercase tracking-widest text-primary flex items-center gap-2">
                                    <Search className="h-3.5 w-3.5" /> 1. Select from Contact Directory (All Contacts)
                                </Label>
                                <div className="flex gap-2">
                                    <Popover open={isContactPopoverOpen} onOpenChange={setIsContactPopoverOpen}>
                                        <PopoverTrigger asChild>
                                            <Button variant="outline" role="combobox" className="w-full justify-between bg-white h-12">
                                                <span className="truncate">
                                                    {selectedContact ? selectedContact.name : "Search existing contacts..."}
                                                </span>
                                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                            </Button>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                                            <Command>
                                                <CommandInput placeholder="Search name or email..." />
                                                <CommandList>
                                                    <CommandEmpty>
                                                        {isLoadingContacts ? <LoaderCircle className="h-4 w-4 animate-spin mx-auto" /> : "No contact found."}
                                                    </CommandEmpty>
                                                    <CommandGroup>
                                                        {contacts.map((contact) => (
                                                            <CommandItem
                                                                key={contact.id}
                                                                value={`${contact.name} ${contact.email} ${contact.workerType ? 'worker' : ''} ${signInEmails.has((contact.email || '').toLowerCase()) ? 'signed in' : ''}`}
                                                                onSelect={() => handleSelectContact(contact)}
                                                            >
                                                                <Check className={cn("mr-2 h-4 w-4", selectedContactId === contact.id ? "opacity-100" : "opacity-0")} />
                                                                <div className="flex flex-col">
                                                                    <span className="font-medium">{contact.name}</span>
                                                                    <span className="text-[10px] text-muted-foreground">{contact.email}</span>
                                                                    {(contact.workerType || signInEmails.has((contact.email || '').toLowerCase())) && (
                                                                        <span className="mt-0.5 flex gap-1">
                                                                            {contact.workerType && (
                                                                                <span className="rounded border px-1 text-[9px] uppercase tracking-wide text-muted-foreground">Employee</span>
                                                                            )}
                                                                            {signInEmails.has((contact.email || '').toLowerCase()) && (
                                                                                <span className="rounded border bg-muted px-1 text-[9px] uppercase tracking-wide text-muted-foreground">Signed in</span>
                                                                            )}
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
                                        <Button variant="ghost" size="icon" className="h-12 w-12" onClick={handleClearSelection} title="Clear Selection">
                                            <X className="h-5 w-5" />
                                        </Button>
                                    )}
                                </div>
                            </div>
                        )}

                        {!userToEdit && !isCreatingNewTenant && (
                            <div className="px-6 py-4 bg-primary/5 border-b flex items-center justify-between gap-4">
                                <div className="flex items-center gap-3">
                                    <Users className="h-5 w-5 shrink-0 text-primary" />
                                    <div>
                                        <Label className="font-semibold">Add to Employees (team member)</Label>
                                        <p className="text-xs text-muted-foreground">
                                            Files this person as an Employee so they can be assigned work in the Activity Manager, tracked in the Time Log, and included in payroll. Uses the selected contact (or a matching email) when one exists.
                                        </p>
                                    </div>
                                </div>
                                <Switch checked={addToWorkforce} onCheckedChange={setAddToWorkforce} />
                            </div>
                        )}

                        <Form {...formMethods}>
                            <form id="add-user-form" onSubmit={handleSubmit(onSubmit)} className="p-8 space-y-8" autoComplete="off">
                                <div className="space-y-6">
                                    <h3 className="text-sm font-bold uppercase tracking-widest text-muted-foreground flex items-center gap-2 border-b pb-2">
                                        {userToEdit ? "User Details" : isCreatingNewTenant ? "2. New Tenant & Founding Super Admin" : "2. Identity Credentials"}
                                    </h3>
                                    {isCreatingNewTenant && (
                                        <FormField control={formMethods.control} name="companyName" render={({ field }) => (<FormItem><FormLabel>Company Name <span className="text-destructive">*</span></FormLabel><FormControl><Input placeholder="Acme Inc." {...field} className="h-11" /></FormControl><FormMessage /></FormItem>)} />
                                    )}
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                        <FormField control={formMethods.control} name="name" render={({ field }) => (<FormItem><FormLabel>Full Legal Name <span className="text-destructive">*</span></FormLabel><FormControl><Input placeholder="John Doe" {...field} className="h-11" autoComplete="off" /></FormControl><FormMessage /></FormItem>)} />
                                        <FormField control={formMethods.control} name="email" render={({ field }) => (<FormItem><FormLabel>Email Identity <span className="text-destructive">*</span></FormLabel><FormControl><Input type="email" placeholder="email@example.com" {...field} readOnly={!!userToEdit} className={cn("h-11", userToEdit && "bg-muted/50")} autoComplete="off" /></FormControl><FormMessage /></FormItem>)} />
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                        <FormField control={formMethods.control} name="employeeNumber" render={({ field }) => (<FormItem><FormLabel>Original ID / Employee #</FormLabel><FormControl><Input placeholder="e.g. 1001" {...field} className="h-11" /></FormControl><FormMessage /></FormItem>)} />
                                        {!userToEdit && (
                                            <FormField control={formMethods.control} name="password" render={({ field }) => (
                                                <FormItem><FormLabel>Access Password {!isCreatingNewTenant && <span className="text-destructive">*</span>}</FormLabel><FormControl><div className="relative"><Input type={showPassword ? 'text' : 'password'} placeholder={isCreatingNewTenant ? 'Leave blank to send a reset link' : '••••••••'} {...field} className="h-11" autoComplete="new-password" /><Button type="button" variant="ghost" size="icon" className="absolute right-1 top-1/2 -translate-y-1/2 h-8 w-8" onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button></div></FormControl><FormDescription className="text-xs">Minimum 6 characters for cloud security.</FormDescription><FormMessage /></FormItem>
                                            )} />
                                        )}
                                    </div>
                                </div>

                                {!isCreatingNewTenant && (
                                    <div className="space-y-6">
                                        <h3 className="text-sm font-bold uppercase tracking-widest text-muted-foreground border-b pb-2">Authority & Configuration</h3>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                            <FormField control={formMethods.control} name="accessLevel" render={({ field }) => (
                                                <FormItem><FormLabel>Authority Level (Access)</FormLabel><Select onValueChange={field.onChange} defaultValue={field.value} value={field.value} disabled={isEditingSuperAdmin}><FormControl><SelectTrigger className={cn("h-11", isEditingSuperAdmin && "bg-muted/50")}><SelectValue placeholder="Select an access level" /></SelectTrigger></FormControl><SelectContent>{isEditingSuperAdmin ? (<SelectItem value="super_admin">{ROLE_LABELS.super_admin}</SelectItem>) : (<>{assignableRoles.map((role) => (<SelectItem key={role} value={role}>{ROLE_LABELS[role]}</SelectItem>))}<SelectItem value="none">No Access (Revoked Node)</SelectItem></>)}</SelectContent></Select>{isEditingSuperAdmin && <FormDescription className="text-xs">Super Admin authority is locked. Every tenant must keep at least one Super Admin.</FormDescription>}<FormMessage /></FormItem>
                                            )} />
                                            <FormItem>
                                                <FormLabel>Sidebar Access Mode</FormLabel>
                                                <Select value={sidebarAccessMode} onValueChange={(value) => setSidebarAccessMode(value as 'inherit' | 'allowlist')}>
                                                    <FormControl><SelectTrigger className="h-11"><SelectValue placeholder="Select visibility mode" /></SelectTrigger></FormControl>
                                                    <SelectContent>
                                                        {menuAccessOptions.map((option) => (
                                                            <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                                <FormDescription className="text-xs">Inherit keeps the normal role-based menu. Custom app access lets you choose exactly which apps this user can see.</FormDescription>
                                            </FormItem>
                                        </div>

                                        {sidebarAccessMode !== 'inherit' && (
                                            <div className="space-y-4">
                                                <div className="flex items-center justify-between gap-3 rounded-md border bg-muted/30 p-3">
                                                    <div className="text-sm font-medium">Visible Apps</div>
                                                    <div className="flex gap-2">
                                                        <Button type="button" variant="outline" size="sm" onClick={selectAllSidebarTargets}>Select All</Button>
                                                        <Button type="button" variant="ghost" size="sm" onClick={() => setSelectedSidebarTargets(new Set())}>Clear All</Button>
                                                    </div>
                                                </div>
                                                <div className="grid max-h-96 grid-cols-1 gap-2 overflow-auto rounded-md border bg-background p-3 md:grid-cols-2">
                                                    {allMenuItems.map((item) => (
                                                        <label key={item.href} className="flex cursor-pointer items-center gap-2 rounded-md border p-2 hover:bg-muted/50">
                                                            <input
                                                                type="checkbox"
                                                                checked={selectedSidebarTargets.has(item.href)}
                                                                onChange={() => toggleSidebarTarget(item.href)}
                                                                className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                                                            />
                                                            <span className="text-sm">{item.label}</span>
                                                        </label>
                                                    ))}
                                                </div>
                                            </div>
                                        )}

                                        <FormField control={formMethods.control} name="notes" render={({ field }) => (<FormItem><FormLabel>Administrative Notes</FormLabel><FormControl><Textarea placeholder="Background info or specific permission rationale..." rows={5} className="resize-none" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                    </div>
                                )}
                            </form>
                        </Form>
                    </div>
                </ScrollArea>

                <DialogFooter className="p-6 border-t bg-muted/10 shrink-0 sm:justify-between items-center">
                    <div className="hidden md:flex items-center gap-2 text-xs text-muted-foreground italic font-medium">
                        <Info className="h-4 w-4 text-primary" />
                        <span>Provisioning a new user node establishes a secure identity in the Ogeemo Cloud.</span>
                    </div>
                    <div className="flex gap-3 w-full sm:w-auto">
                        <Button type="button" variant="ghost" size="lg" onClick={() => onOpenChange(false)} disabled={isSaving} className="h-12 px-8">Cancel</Button>
                        <Button type="submit" form="add-user-form" size="lg" className="px-12 font-bold shadow-xl" disabled={isSaving}>
                            {isSaving ? <LoaderCircle className="mr-2 h-5 w-5 animate-spin" /> : <Save className="mr-2 h-5 w-5" />}
                            {userToEdit ? 'Save Changes' : isCreatingNewTenant ? 'Create Tenant' : 'Provision User'}
                        </Button>
                    </div>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
