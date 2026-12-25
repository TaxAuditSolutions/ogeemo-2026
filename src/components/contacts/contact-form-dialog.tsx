
'use client';

import { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Phone, Mic, Square, FolderPlus, ChevronsUpDown, Check, Plus, Edit, MoreVertical, Trash2, X, WalletCards, ShieldCheck, Landmark, Users, Save, Files, Eye, EyeOff } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from "@/components/ui/form";
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { type Contact } from '@/services/contact-service';
import { buildContactUpdatePayload, isBlankValue } from '@/lib/contact-update';
import { checkContactName, validateSin, findPossibleDuplicates, duplicateMessage } from '@/lib/contact-clean';
import { type FolderData } from '@/services/contact-folder-service';
import { type Company } from '@/core/accounting-service';
import { type Industry } from '@/services/industry-service';
import { ScrollArea } from '@/components/ui/scroll-area';
import { addContact, updateContact } from '@/services/contact-service';
import { addFolder } from '@/services/contact-folder-service';
import { useAuth } from '@/context/auth-context';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { subscribeToCopilotWorkflowEvent } from '@/lib/copilot-workflow-events';
import { resolveDefaultContactFolderId, findMatchingContactFolder, resolveContactFolderId, resolveContactFolderIdOrDefault } from '@/lib/contact-folders';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Checkbox } from '@/components/ui/checkbox';
import { useRouter } from 'next/navigation';

const contactSchema = z.object({
    name: z.string().min(2, { message: "Name must be at least 2 characters." }),
    email: z.string().email({ message: "Please enter a valid email." }).optional().or(z.literal('')),
    birthDate: z.string().optional(),
    website: z.string().optional(),
    businessName: z.string().optional(),
    employeeNumber: z.string().optional(),
    industryCode: z.string().optional(),
    craProgramAccountNumber: z.string().optional(),
    streetAddress: z.string().optional(),
    city: z.string().optional(),
    provinceState: z.string().optional(),
    postalCode: z.string().optional(),
    country: z.string().optional(),
    businessPhone: z.string().optional(),
    cellPhone: z.string().optional(),
    homePhone: z.string().optional(),
    faxNumber: z.string().optional(),
    primaryPhoneType: z.enum(['businessPhone', 'cellPhone', 'homePhone']).nullable().default(null),
    notes: z.string().optional(),
    billingRate: z.coerce.number().min(0).optional().nullable(),
    folderId: z.string().min(1, { message: 'Role Assignment is required.' }),

    sin: z.string().optional(),
    workerType: z.enum(["employee", "contractor"]).optional().nullable(),
    payType: z.enum(["hourly", "salary"]).optional().nullable(),
    payRate: z.coerce.number().min(0).optional().nullable(),
    hireDate: z.string().optional(),
    startDate: z.string().optional(),
    emergencyContactName: z.string().optional(),
    emergencyContactPhone: z.string().optional(),
    hasContract: z.boolean().default(false),
    specialNeeds: z.string().optional(),
});

type ContactFormData = z.infer<typeof contactSchema>;

interface ContactFormDialogProps {
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
    contactToEdit: Contact | null;
    folders: FolderData[];
    onFoldersChange: (folders: FolderData[]) => void;
    onSave: (contact: Contact, isEditing: boolean) => void;
    companies: Company[];
    onCompaniesChange: (companies: Company[]) => void;
    customIndustries: Industry[];
    onCustomIndustriesChange: (industries: Industry[]) => void;
    selectedFolderId?: string;
    initialEmail?: string;
    initialData?: Partial<ContactFormData>;
    forceFolderId?: string;
    /** 'overlay' (default) renders a full-screen modal dialog; 'panel' renders inline, filling the nearest positioned ancestor. */
    displayMode?: 'overlay' | 'panel';
    /** The contacts that already exist, so a possible duplicate can be flagged before saving. */
    existingContacts?: { id: string; name?: string; email?: string }[];
}

const defaultFormValues: ContactFormData = {
    name: "", email: "", birthDate: "", website: "", businessName: "", employeeNumber: "", industryCode: "", craProgramAccountNumber: "",
    streetAddress: "", city: "", provinceState: "", postalCode: "", country: "", businessPhone: "", cellPhone: "", homePhone: "", faxNumber: "", primaryPhoneType: null,
    notes: "", billingRate: null, folderId: "", sin: "", workerType: null, payType: null, payRate: 0, hireDate: "", startDate: "",
    emergencyContactName: "", emergencyContactPhone: "", hasContract: false, specialNeeds: "",
};

function buildEditSeed(
    contact: Contact,
    folders: ReadonlyArray<{ id: string; name: string }>,
    fallbackFolderId: string,
    forceFolderId?: string,
): ContactFormData {
    const storedFolderId = contact.folderId?.trim();
    const folderId = forceFolderId
        ? (resolveContactFolderId(forceFolderId, folders) || forceFolderId)
        : storedFolderId
            ? (resolveContactFolderId(storedFolderId, folders) || storedFolderId)
            : fallbackFolderId;

    return {
        ...defaultFormValues,
        ...contact,
        folderId,
        birthDate: (contact.birthDate as any)?.toDate ? (contact.birthDate as any).toDate().toISOString().split('T')[0] : contact.birthDate,
        hireDate: contact.hireDate?.toDate ? contact.hireDate.toDate().toISOString().split('T')[0] : contact.hireDate,
        startDate: contact.startDate?.toDate ? contact.startDate.toDate().toISOString().split('T')[0] : contact.startDate,
    } as ContactFormData;
}

export default function ContactFormDialog({
    isOpen, onOpenChange, contactToEdit, folders, onFoldersChange, onSave, companies, onCompaniesChange, customIndustries, onCustomIndustriesChange, selectedFolderId, initialEmail = '', initialData, forceFolderId, displayMode = 'overlay', existingContacts = [],
}: ContactFormDialogProps) {
    const { toast } = useToast();
    const { user, accessLevel } = useAuth();
    const canViewSensitiveFields = accessLevel === 'super_admin' || accessLevel === 'org_admin';
    const router = useRouter();

    const [isNewFolderDialogOpen, setIsNewFolderDialogOpen] = useState(false);
    const [newFolderName, setNewFolderName] = useState("");
    const [isSaving, setIsSaving] = useState(false);
    const [showSin, setShowSin] = useState(false);
    const [showDob, setShowDob] = useState(false);
    const [duplicatePrompt, setDuplicatePrompt] = useState<{ message: string; values: ContactFormData } | null>(null);

    // Edits start from the stored values on the first render, so the role never depends on a value change after mount.
    const form = useForm<ContactFormData>({
        resolver: zodResolver(contactSchema),
        defaultValues: contactToEdit ? buildEditSeed(contactToEdit, folders, '', forceFolderId) : defaultFormValues,
    });
    const watchFolderId = form.watch('folderId');

    const editedKeysRef = useRef<Set<string>>(new Set());
    const seededEditIdRef = useRef<string | null>(null);
    const seededValuesRef = useRef<Record<string, unknown>>({});
    const appliedInitialDataRef = useRef<Record<string, unknown>>({});
    const onSubmitRef = useRef<(values: ContactFormData, confirmedDuplicate?: boolean) => Promise<void>>(async () => undefined);

    useEffect(() => {
        const subscription = form.watch((_values, { name, type }) => {
            if (name && type === 'change') editedKeysRef.current.add(name);
        });
        return () => subscription.unsubscribe();
    }, [form]);

    const applyDraftPatch = useCallback((patch: Partial<Record<string, unknown>>) => {
        for (const [field, rawValue] of Object.entries(patch)) {
            // The assistant can fill fields but never blank one that already holds data.
            if (isBlankValue(rawValue)) continue;
            let valueToSet = rawValue;
            if (field === 'folderId') {
                const matched = findMatchingContactFolder(rawValue, folders);
                if (matched) {
                    valueToSet = matched.id;
                } else if (folders.length === 0 && typeof rawValue === 'string' && rawValue.trim()) {
                    valueToSet = rawValue.trim();
                } else {
                    continue;
                }
            }

            editedKeysRef.current.add(field);
            form.setValue(field as keyof ContactFormData, valueToSet as never, {
                shouldDirty: true,
                shouldValidate: true,
            });
        }
    }, [form, folders]);

    const showHrSection = useMemo(() => {
        const selectedFolder = folders.find(f => f.id === watchFolderId);
        if (!selectedFolder) return false;
        const name = selectedFolder.name.toLowerCase();
        return name === 'employees';
    }, [watchFolderId, folders]);

    useEffect(() => {
        if (!isOpen) {
            seededEditIdRef.current = null;
            appliedInitialDataRef.current = {};
            return;
        }

        const defaultId = forceFolderId && findMatchingContactFolder(forceFolderId, folders)
            ? resolveContactFolderId(forceFolderId, folders)!
            : selectedFolderId !== 'all' && selectedFolderId && findMatchingContactFolder(selectedFolderId, folders)
                ? resolveContactFolderId(selectedFolderId, folders)!
                : resolveDefaultContactFolderId(folders) ?? '';

        if (contactToEdit) {
            // Seed once per edited contact: re-seeding on folders/initialData changes wiped the role.
            if (seededEditIdRef.current !== contactToEdit.id) {
                const seeded = buildEditSeed(contactToEdit, folders, defaultId, forceFolderId);
                seededEditIdRef.current = contactToEdit.id;
                appliedInitialDataRef.current = {};
                editedKeysRef.current = new Set();
                seededValuesRef.current = seeded;
                form.reset(seeded);
            }

            if (initialData) {
                const newlyChanged = Object.fromEntries(
                    Object.entries(initialData).filter(([key, value]) => appliedInitialDataRef.current[key] !== value),
                );
                appliedInitialDataRef.current = { ...initialData };
                if (Object.keys(newlyChanged).length > 0) applyDraftPatch(newlyChanged);
            }

            // Sync/repair folderId if folders loaded after initial seeding or if value needs name->id resolution
            const currentFolderVal = form.getValues('folderId');
            if (folders.length > 0) {
                const candidate = currentFolderVal || contactToEdit.folderId;
                if (candidate) {
                    const matched = findMatchingContactFolder(candidate, folders);
                    if (matched && matched.id !== currentFolderVal) {
                        form.setValue('folderId', matched.id, { shouldValidate: true });
                        seededValuesRef.current.folderId = matched.id;
                    } else if (!matched && defaultId) {
                        form.setValue('folderId', defaultId, { shouldValidate: true });
                        editedKeysRef.current.add('folderId');
                    }
                } else if (!currentFolderVal && defaultId) {
                    form.setValue('folderId', defaultId, { shouldValidate: true });
                    editedKeysRef.current.add('folderId');
                }
            }
            return;
        }

        seededEditIdRef.current = null;
        const initialFolderId = folders.length > 0
            ? resolveContactFolderIdOrDefault(initialData?.folderId, folders) ?? defaultId
            : resolveContactFolderId(initialData?.folderId, folders) ?? defaultId;
        form.reset(
            { ...defaultFormValues, email: initialEmail, ...initialData, folderId: initialFolderId },
            { keepDirtyValues: true },
        );
        if (folders.length > 0) {
            const currentFolderId = form.getValues('folderId');
            const resolvedFolderId = resolveContactFolderIdOrDefault(currentFolderId, folders);
            if (resolvedFolderId && resolvedFolderId !== currentFolderId) {
                form.setValue('folderId', resolvedFolderId, { shouldValidate: true });
            }
        }
    }, [isOpen, contactToEdit, forceFolderId, selectedFolderId, form, initialEmail, initialData, folders, applyDraftPatch]);

    useEffect(() => {
        if (isOpen && contactToEdit && !watchFolderId) {
            console.warn('[contact-form] folderId is empty while editing', { contactId: contactToEdit.id, folderCount: folders.length });
        }
    }, [isOpen, contactToEdit, watchFolderId, folders.length]);

    onSubmitRef.current = onSubmit;

    useEffect(() => {
        if (!isOpen) return;

        const unsubscribeDraft = subscribeToCopilotWorkflowEvent('copilot:update_contact_draft', ({ patch }) => {
            applyDraftPatch(patch);
        });
        const unsubscribeSubmit = subscribeToCopilotWorkflowEvent('copilot:submit_contact_form', (detail) => {
            if (detail?.patch) applyDraftPatch(detail.patch);
            void form.handleSubmit((values) => onSubmitRef.current(values))();
        });

        return () => {
            unsubscribeDraft();
            unsubscribeSubmit();
        };
    }, [form, isOpen, applyDraftPatch]);

    async function onSubmit(values: ContactFormData, confirmedDuplicate = false) {
        if (!user || isSaving) return;

        const nameProblem = checkContactName(values.name);
        if (nameProblem) {
            toast({ variant: 'destructive', title: 'Check the name', description: nameProblem });
            return;
        }
        const sinCheck = validateSin(values.sin);
        if (!sinCheck.ok) {
            toast({ variant: 'destructive', title: 'Check the SIN', description: sinCheck.error });
            return;
        }
        // The same person twice is how work gets split across two records; ask before creating or renaming into one.
        if (!confirmedDuplicate) {
            const nameOrEmailEdited = !contactToEdit || editedKeysRef.current.has('name') || editedKeysRef.current.has('email');
            const matches = nameOrEmailEdited
                ? findPossibleDuplicates(existingContacts, { name: values.name, email: values.email }, contactToEdit?.id)
                : [];
            if (matches.length > 0) {
                setDuplicatePrompt({ message: duplicateMessage(matches), values });
                return;
            }
        }
        setIsSaving(true);
        try {
            const assignedFolder = findMatchingContactFolder(values.folderId, folders);
            if (!assignedFolder) {
                toast({ variant: 'destructive', title: 'Role Assignment required', description: 'Select a valid folder before saving this contact.' });
                return;
            }
            const valuesWithAssignedFolder = { ...values, sin: sinCheck.sin, folderId: assignedFolder.id };

            if (contactToEdit) {
                const { changes, blocked } = buildContactUpdatePayload({
                    baseline: seededValuesRef.current,
                    values: valuesWithAssignedFolder,
                    editedKeys: editedKeysRef.current,
                });
                if (blocked.length > 0) {
                    const labels = blocked.map((key) => key === 'folderId' ? 'Role Assignment (Folder)' : 'Full Legal Name');
                    toast({ variant: 'destructive', title: 'Save blocked', description: `${labels.join(' and ')} cannot be blank.` });
                    return;
                }
                if (Object.keys(changes).length === 0) {
                    toast({ title: 'No changes to save' });
                    onOpenChange(false);
                    return;
                }
                await updateContact(contactToEdit.id, changes);
                onSave({ ...contactToEdit, ...changes }, true);
                toast({ title: "Contact Updated" });
            } else {
                // HIGH-FIDELITY PAYLOAD SCRUBBING
                // If the contact is not a worker, strip all HR/Payroll metadata to prevent list pollution.
                const scrubbedValues: any = { ...valuesWithAssignedFolder };
                const selectedFolderName = assignedFolder.name.toLowerCase();
                if (!selectedFolderName || !['employees'].includes(selectedFolderName)) {
                    const hrFields = ['birthDate', 'sin', 'workerType', 'payType', 'payRate', 'hireDate', 'startDate', 'emergencyContactName', 'emergencyContactPhone', 'hasContract', 'specialNeeds'];
                    hrFields.forEach(f => delete scrubbedValues[f]);
                    scrubbedValues.workerType = null;
                }

                const created = await addContact({ ...scrubbedValues, userId: user.uid } as any);
                onSave(created, false);
                toast({ title: "Contact Created" });
            }
            onOpenChange(false);
        } catch (error: any) {
            toast({ variant: "destructive", title: "Save Failed", description: error.message });
        } finally {
            setIsSaving(false);
        }
    }

    const handleCreateFolder = async () => {
        if (!user || !newFolderName.trim()) return;
        try {
            const newFolder = await addFolder({ name: newFolderName.trim(), userId: user.uid, parentId: null });
            onFoldersChange([...folders, newFolder]);
            editedKeysRef.current.add('folderId');
            form.setValue('folderId', newFolder.id);
            setIsNewFolderDialogOpen(false);
            setNewFolderName('');
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Could not create the folder', description: error.message });
        }
    };

    if (displayMode === 'panel' && !isOpen) {
        return null;
    }

    const headerTitle = contactToEdit ? "Edit Contact" : "Create Contact";
    const headerDescription = contactToEdit
        ? "Update this registry entry."
        : "Review the prepared details, select the folder, add anything else, then save.";
    const evidenceButton = contactToEdit?.documentFolderId && (
        <div className="absolute top-6 left-6">
            <Button variant="outline" size="sm" className="h-8" onClick={() => router.push(`/document-manager?highlight=${contactToEdit.documentFolderId}`)}>
                <Files className="mr-2 h-4 w-4" /> View Documents
            </Button>
        </div>
    );

    const formBody = (
        <Form {...form}>
            <form onSubmit={form.handleSubmit((values) => onSubmit(values))} className="flex-1 flex flex-col min-h-0">
                <ScrollArea className="flex-1">
                    <div className="max-w-5xl mx-auto w-full p-8 space-y-10">
                        <section className="space-y-6">
                            <h3 className="text-sm font-bold uppercase tracking-widest text-muted-foreground border-b pb-2 flex items-center gap-2">
                                <Users className="h-4 w-4" /> 1. Core Profile
                            </h3>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <FormField control={form.control} name="name" render={({ field }) => (<FormItem><FormLabel>Full Legal Name *</FormLabel><FormControl><Input placeholder="John Doe" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={form.control} name="email" render={({ field }) => (<FormItem><FormLabel>Email Identity</FormLabel><FormControl><Input placeholder="john@example.com" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={form.control} name="folderId" render={({ field }) => {
                                    // Fall back to the record's own role so a blank form value can't hide it.
                                    const roleId = field.value || (contactToEdit ? findMatchingContactFolder(contactToEdit.folderId, folders)?.id ?? '' : '');
                                    const roleName = folders.find(f => f.id === roleId)?.name;
                                    return (
                                        <FormItem><FormLabel>Role Assignment (Folder) *</FormLabel><div className="flex gap-2"><FormControl><Select key={`${contactToEdit?.id ?? 'new'}:${folders.length}`} onValueChange={field.onChange} value={roleId}><SelectTrigger><SelectValue placeholder="Assign role...">{roleName}</SelectValue></SelectTrigger><SelectContent>{folders.map(f => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}</SelectContent></Select></FormControl><Button type="button" variant="outline" size="icon" onClick={() => setIsNewFolderDialogOpen(true)}><FolderPlus className="h-4 w-4" /></Button></div><FormMessage /></FormItem>
                                    );
                                }} />
                                <FormField control={form.control} name="employeeNumber" render={({ field }) => (<FormItem><FormLabel>Employee/User ID Number</FormLabel><FormControl><Input placeholder="e.g., E-1001" {...field} /></FormControl><FormMessage /></FormItem>)} />
                            </div>
                        </section>

                        <section className="space-y-6">
                            <h3 className="text-sm font-bold uppercase tracking-widest text-muted-foreground border-b pb-2 flex items-center gap-2">
                                <Landmark className="h-4 w-4" /> 2. Business & Tax Configuration
                            </h3>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                <FormField control={form.control} name="businessName" render={({ field }) => (<FormItem><FormLabel>Legal Company Name</FormLabel><FormControl><Input placeholder="Acme Operations Ltd." {...field} /></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={form.control} name="craProgramAccountNumber" render={({ field }) => (<FormItem><FormLabel>Business Number (BN / Tax ID)</FormLabel><FormControl><Input placeholder="123456789RP0001" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={form.control} name="billingRate" render={({ field }) => (<FormItem><FormLabel>Client Billing Rate ($/hr)</FormLabel><div className="relative"><span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span><FormControl><Input type="number" min={0} step="0.01" className="pl-7" placeholder="100.00" {...field} value={field.value ?? ''} onChange={(e) => field.onChange(e.target.value === '' ? null : Number(e.target.value))} /></FormControl></div><FormMessage /></FormItem>)} />
                            </div>
                        </section>

                        {showHrSection && (
                            <section className="space-y-6 p-6 border-2 border-primary/20 bg-primary/5 rounded-2xl animate-in fade-in-50 zoom-in-95 duration-300">
                                <h3 className="text-sm font-bold uppercase tracking-widest text-primary border-b border-primary/20 pb-2 flex items-center gap-2">
                                    <ShieldCheck className="h-4 w-4" /> 3. Payroll & HR Details (Confidential)
                                </h3>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                    <FormField control={form.control} name="workerType" render={({ field }) => (<FormItem><FormLabel>Employment Type</FormLabel><Select onValueChange={field.onChange} value={field.value || ""}> <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl><SelectContent><SelectItem value="employee">T4 Employee</SelectItem><SelectItem value="contractor">T4A Contractor</SelectItem></SelectContent></Select></FormItem>)} />
                                    <FormField control={form.control} name="payType" render={({ field }) => (<FormItem><FormLabel>Pay Model</FormLabel><Select onValueChange={field.onChange} value={field.value || ""}> <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl><SelectContent><SelectItem value="hourly">Hourly Rate</SelectItem><SelectItem value="salary">Annual Salary</SelectItem></SelectContent></Select></FormItem>)} />
                                    <FormField control={form.control} name="payRate" render={({ field }) => (<FormItem><FormLabel>Rate ($)</FormLabel><div className="relative"><span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span><FormControl><Input type="number" className="pl-7" {...field} value={field.value ?? 0} /></FormControl></div></FormItem>)} />
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                    {canViewSensitiveFields && (
                                        <FormField control={form.control} name="birthDate" render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>Date of Birth (DOB)</FormLabel>
                                                <div className="relative">
                                                    <FormControl>
                                                        <Input
                                                            type={showDob ? 'date' : 'password'}
                                                            autoComplete="new-password"
                                                            data-lpignore="true"
                                                            data-1p-ignore
                                                            placeholder="••••-••-••"
                                                            className="pr-9"
                                                            {...field}
                                                        />
                                                    </FormControl>
                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="icon"
                                                        className="absolute right-0 top-0 h-full px-2.5 text-muted-foreground hover:text-foreground"
                                                        aria-label={showDob ? 'Hide Date of Birth' : 'Show Date of Birth'}
                                                        onClick={() => setShowDob((prev) => !prev)}
                                                    >
                                                        {showDob ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                                    </Button>
                                                </div>
                                            </FormItem>
                                        )} />
                                    )}
                                    {canViewSensitiveFields && (
                                        <FormField control={form.control} name="sin" render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>SIN (HR Secure)</FormLabel>
                                                <div className="relative">
                                                    <FormControl>
                                                        <Input
                                                            type={showSin ? 'text' : 'password'}
                                                            autoComplete="new-password"
                                                            data-lpignore="true"
                                                            data-1p-ignore
                                                            placeholder="••• ••• •••"
                                                            className="pr-9"
                                                            {...field}
                                                        />
                                                    </FormControl>
                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="icon"
                                                        className="absolute right-0 top-0 h-full px-2.5 text-muted-foreground hover:text-foreground"
                                                        aria-label={showSin ? 'Hide SIN' : 'Show SIN'}
                                                        onClick={() => setShowSin((prev) => !prev)}
                                                    >
                                                        {showSin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                                    </Button>
                                                </div>
                                            </FormItem>
                                        )} />
                                    )}
                                    <FormField control={form.control} name="hireDate" render={({ field }) => (<FormItem><FormLabel>Date Hired</FormLabel><FormControl><Input type="date" {...field} /></FormControl></FormItem>)} />
                                    <FormField control={form.control} name="startDate" render={({ field }) => (<FormItem><FormLabel>Work Started</FormLabel><FormControl><Input type="date" {...field} /></FormControl></FormItem>)} />
                                    <FormField control={form.control} name="emergencyContactName" render={({ field }) => (<FormItem><FormLabel>Emergency Contact Name</FormLabel><FormControl><Input {...field} /></FormControl></FormItem>)} />
                                    <FormField control={form.control} name="emergencyContactPhone" render={({ field }) => (<FormItem><FormLabel>Emergency Contact Phone</FormLabel><FormControl><Input {...field} /></FormControl></FormItem>)} />
                                </div>
                                <FormField control={form.control} name="hasContract" render={({ field }) => (<FormItem className="flex items-center space-x-3 space-y-0 p-4 border rounded-xl bg-white"><FormControl><Checkbox checked={field.value} onCheckedChange={field.onChange} /></FormControl><Label className="font-semibold">Employment / Contractor Agreement on File</Label></FormItem>)} />
                                <FormField control={form.control} name="specialNeeds" render={({ field }) => (<FormItem><FormLabel>Special Needs or Accommodations</FormLabel><FormControl><Textarea rows={2} className="resize-none bg-white" {...field} /></FormControl></FormItem>)} />
                            </section>
                        )}

                        <section className="space-y-6">
                            <h3 className="text-sm font-bold uppercase tracking-widest text-muted-foreground border-b pb-2 flex items-center gap-2">
                                <Phone className="h-4 w-4" /> 4. Contact Intelligence
                            </h3>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                <FormField control={form.control} name="cellPhone" render={({ field }) => (<FormItem><FormLabel>Cell #</FormLabel><FormControl><Input {...field} /></FormControl></FormItem>)} />
                                <FormField control={form.control} name="businessPhone" render={({ field }) => (<FormItem><FormLabel>Work #</FormLabel><FormControl><Input {...field} /></FormControl></FormItem>)} />
                                <FormField control={form.control} name="homePhone" render={({ field }) => (<FormItem><FormLabel>Home #</FormLabel><FormControl><Input {...field} /></FormControl></FormItem>)} />
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div className="space-y-4 p-4 border rounded-xl bg-muted/10">
                                    <Label className="text-xs uppercase font-bold text-muted-foreground">Primary Address</Label>
                                    <FormField control={form.control} name="streetAddress" render={({ field }) => (<Input placeholder="Street" {...field} />)} />
                                    <div className="grid grid-cols-2 gap-2">
                                        <FormField control={form.control} name="city" render={({ field }) => (<Input placeholder="City" {...field} />)} />
                                        <FormField control={form.control} name="provinceState" render={({ field }) => (<Input placeholder="Prov/State" {...field} />)} />
                                    </div>
                                    {/* Beta feedback: mailing code had no input even though the
                                        schema/model (and invoice/quote address blocks) already
                                        support it; Country was missing the same way. */}
                                    <div className="grid grid-cols-2 gap-2">
                                        <FormField control={form.control} name="postalCode" render={({ field }) => (<Input placeholder="Postal / Mailing Code" {...field} />)} />
                                        <FormField control={form.control} name="country" render={({ field }) => (<Input placeholder="Country" {...field} />)} />
                                    </div>
                                </div>
                                <FormField control={form.control} name="notes" render={({ field }) => (<FormItem><FormLabel>Administrative Notes</FormLabel><FormControl><Textarea placeholder="Background info or specific permission rationale..." rows={6} className="resize-none" {...field} /></FormControl></FormItem>)} />
                            </div>
                        </section>
                    </div>
                </ScrollArea>
                <DialogFooter className="p-6 border-t bg-muted/10 shrink-0">
                    <Button type="button" variant="ghost" size="lg" onClick={() => onOpenChange(false)}>Cancel</Button>
                    <Button type="submit" size="lg" className="px-12 font-bold shadow-xl" disabled={isSaving}>
                        <Save className="mr-2 h-5 w-5" /> {isSaving ? "Saving..." : contactToEdit ? "Save Changes" : "Create Identity"}
                    </Button>
                </DialogFooter>
            </form>
        </Form>
    );

    return (
        <>
            {displayMode === 'panel' ? (
                <div className="absolute inset-0 z-40 flex flex-col bg-background text-black">
                    <div className="flex flex-col space-y-1.5 p-6 pb-4 border-b bg-muted/10 shrink-0 relative">
                        <h2 className="text-2xl font-bold font-headline text-primary">{headerTitle}</h2>
                        <p className="text-sm text-muted-foreground">{headerDescription}</p>
                        {evidenceButton}
                        <Button variant="ghost" size="icon" className="absolute right-4 top-4" onClick={() => onOpenChange(false)}>
                            <X className="h-4 w-4" />
                        </Button>
                    </div>
                    {formBody}
                </div>
            ) : (
                <Dialog open={isOpen} onOpenChange={onOpenChange}>
                    <DialogContent className="w-full h-full max-w-none top-0 left-0 translate-x-0 translate-y-0 rounded-none flex flex-col p-0 text-black">
                        <DialogHeader className="p-6 pb-4 border-b bg-muted/10 shrink-0 relative">
                            <DialogTitle className="text-2xl font-bold font-headline text-primary">{headerTitle}</DialogTitle>
                            <DialogDescription>{headerDescription}</DialogDescription>
                            {evidenceButton}
                        </DialogHeader>
                        {formBody}
                    </DialogContent>
                </Dialog>
            )}
            <Dialog open={isNewFolderDialogOpen} onOpenChange={setIsNewFolderDialogOpen}><DialogContent className="sm:max-w-md"><DialogHeader><DialogTitle>Create Identity Folder</DialogTitle></DialogHeader><div className="py-4"><Label>Folder Name</Label><Input value={newFolderName} onChange={e => setNewFolderName(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleCreateFolder()} /></div><DialogFooter><Button onClick={handleCreateFolder}>Create</Button></DialogFooter></DialogContent></Dialog>
            <Dialog open={!!duplicatePrompt} onOpenChange={(open) => { if (!open) setDuplicatePrompt(null); }}>
                <DialogContent className="sm:max-w-md text-black">
                    <DialogHeader>
                        <DialogTitle>Possible duplicate</DialogTitle>
                        <DialogDescription>{duplicatePrompt?.message} Saving it anyway creates two records for what may be the same person, and work can end up split between them.</DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="ghost" onClick={() => setDuplicatePrompt(null)}>Go back</Button>
                        <Button
                            onClick={() => {
                                const pending = duplicatePrompt;
                                setDuplicatePrompt(null);
                                if (pending) void onSubmit(pending.values, true);
                            }}
                        >
                            Save anyway
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
