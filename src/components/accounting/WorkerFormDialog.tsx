'use client';

import React, { useState, useEffect } from 'react';
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { toDateInputValue } from "@/lib/date-input";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import { type Worker } from '@/services/payroll-service';
import { ScrollArea } from '../ui/scroll-area';

const workerSchema = z.object({
    name: z.string().min(2, "Name is required."),
    email: z.string().email("Invalid email address.").optional().or(z.literal('')),
    employeeNumber: z.string().optional(), // New ID field
    jobRole: z.string().optional(),
    sin: z.string().optional(),
    workerType: z.literal("employee"),
    payType: z.enum(["hourly", "salary"]),
    payRate: z.coerce.number().min(0, "Pay rate must be positive."),
    address: z.string().optional(),
    homePhone: z.string().optional(),
    cellPhone: z.string().optional(),
    birthDate: z.string().optional(),
    hireDate: z.string().optional(),
    startDate: z.string().optional(),
    emergencyContactName: z.string().optional(),
    emergencyContactPhone: z.string().optional(),
    hasContract: z.boolean().default(false),
    specialNeeds: z.string().optional(),
    notes: z.string().optional(),
});

type WorkerFormData = z.infer<typeof workerSchema>;

const defaultFormValues: WorkerFormData = {
    name: "",
    email: "",
    employeeNumber: "",
    jobRole: "",
    sin: "",
    workerType: "employee",
    payType: "hourly",
    payRate: 0,
    hasContract: false,
    address: "",
    homePhone: "",
    cellPhone: "",
    birthDate: "",
    hireDate: "",
    startDate: "",
    emergencyContactName: "",
    emergencyContactPhone: "",
    specialNeeds: "",
    notes: "",
};

interface WorkerFormDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  workerToEdit?: Worker | null;
  onWorkerSave: (workerData: Omit<Worker, 'id' | 'userId'>) => void;
  onWorkerUpdate: (workerId: string, workerData: Partial<Omit<Worker, 'id' | 'userId'>>) => void;
}

export function WorkerFormDialog({ isOpen, onOpenChange, workerToEdit, onWorkerSave, onWorkerUpdate }: WorkerFormDialogProps) {
  const { isOrgAdmin } = useAuth();
  const [showSin, setShowSin] = useState(false);
  const [showDob, setShowDob] = useState(false);
  const form = useForm<WorkerFormData>({
    resolver: zodResolver(workerSchema),
    defaultValues: defaultFormValues,
  });

  useEffect(() => {
    if (isOpen) {
        if (workerToEdit) {
            const formValues = {
                ...workerToEdit,
                // Workers are employees. getWorkers no longer returns contractors, so no page can open one
                // here; if a contractor record ever did reach this form, saving would not keep it a contractor.
                workerType: "employee" as const,
                email: workerToEdit.email || "",
                employeeNumber: workerToEdit.employeeNumber || "",
                jobRole: workerToEdit.jobRole || "",
                sin: workerToEdit.sin || "",
                address: workerToEdit.streetAddress || "",
                homePhone: workerToEdit.homePhone || "",
                cellPhone: workerToEdit.cellPhone || "",
                emergencyContactName: workerToEdit.emergencyContactName || "",
                emergencyContactPhone: workerToEdit.emergencyContactPhone || "",
                specialNeeds: workerToEdit.specialNeeds || "",
                notes: workerToEdit.notes || "",
                birthDate: toDateInputValue(workerToEdit.birthDate),
                hireDate: toDateInputValue(workerToEdit.hireDate),
                startDate: toDateInputValue(workerToEdit.startDate),
            };
            form.reset(formValues);
        } else {
            form.reset(defaultFormValues);
        }
    }
  }, [isOpen, workerToEdit, form]);

  const onSubmit = async (data: WorkerFormData, shouldAddAnother = false) => {
    const dataToSave: Partial<Worker> = {};

    Object.keys(data).forEach(key => {
        const formKey = key as keyof WorkerFormData;
        let currentValue = data[formKey];

        const optionalStringFields: (keyof WorkerFormData)[] = ['email', 'employeeNumber', 'jobRole', 'sin', 'address', 'homePhone', 'cellPhone', 'emergencyContactName', 'emergencyContactPhone', 'specialNeeds', 'notes'];
        const dateFields: (keyof WorkerFormData)[] = ['birthDate', 'hireDate', 'startDate'];

        if (optionalStringFields.includes(formKey) && currentValue === '') {
            currentValue = undefined;
        } else if (dateFields.includes(formKey) && !currentValue) {
            currentValue = undefined;
        } else if (dateFields.includes(formKey) && currentValue) {
            currentValue = new Date(currentValue as string) as any;
        }
        
        if (formKey === 'address') {
            (dataToSave as any)['streetAddress'] = currentValue;
        } else {
            (dataToSave as any)[formKey] = currentValue;
        }
    });
    
    if (workerToEdit) {
        const changedData: Partial<Worker> = {};
        for (const key in dataToSave) {
            const formKey = key as keyof Worker;
            if (JSON.stringify(dataToSave[formKey]) !== JSON.stringify(workerToEdit[formKey])) {
                (changedData as any)[formKey] = dataToSave[formKey];
            }
        }
        if (Object.keys(changedData).length > 0) {
            onWorkerUpdate(workerToEdit.id, changedData);
        }
    } else {
        const newWorkerData = {
            ...defaultFormValues,
            ...dataToSave,
            userId: '',
        } as Omit<Worker, 'id'>;
        onWorkerSave(newWorkerData);
        if (shouldAddAnother) {
            form.reset(defaultFormValues);
            return;
        }
    }
    
    onOpenChange(false);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="w-full h-full max-w-none top-0 left-0 translate-x-0 translate-y-0 rounded-none sm:rounded-none flex flex-col p-0">
        <DialogHeader className="p-6 pb-4 border-b text-center sm:text-center">
          <DialogTitle className="text-2xl font-bold text-primary">{workerToEdit ? 'Edit Employee' : 'Add New Employee'}</DialogTitle>
          <DialogDescription>Fill in the details for this individual.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit((data) => onSubmit(data, false))} className="flex-1 flex flex-col min-h-0">
            <ScrollArea className="flex-1">
              <div className="p-6 space-y-6">
                {/* Workers are employees: contractors are Suppliers, so there is no worker type to choose. */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
                  <div className="space-y-4">
                    <FormField control={form.control} name="name" render={({ field }) => ( <FormItem><FormLabel>Full Name</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem> )} />
                    <FormField control={form.control} name="email" render={({ field }) => ( <FormItem><FormLabel>Email</FormLabel><FormControl><Input type="email" {...field} /></FormControl><FormMessage /></FormItem> )} />
                    <FormField control={form.control} name="employeeNumber" render={({ field }) => ( <FormItem><FormLabel>Employee ID Number</FormLabel><FormControl><Input placeholder="e.g. E-1234" {...field} /></FormControl><FormMessage /></FormItem> )} />
                    <FormField control={form.control} name="jobRole" render={({ field }) => ( <FormItem><FormLabel>Job Role</FormLabel><FormControl><Input placeholder="e.g. Crew Lead" {...field} /></FormControl><FormMessage /></FormItem> )} />
                    <FormField control={form.control} name="address" render={({ field }) => ( <FormItem><FormLabel>Address</FormLabel><FormControl><Textarea {...field} rows={2} /></FormControl><FormMessage /></FormItem> )} />
                    <div className="grid grid-cols-2 gap-4">
                      <FormField control={form.control} name="homePhone" render={({ field }) => ( <FormItem><FormLabel>Home Phone</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem> )} />
                      <FormField control={form.control} name="cellPhone" render={({ field }) => ( <FormItem><FormLabel>Cell Phone</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem> )} />
                    </div>
                  </div>
                  <div className="space-y-4">
                    {isOrgAdmin && (
                      <div className="grid grid-cols-2 gap-4">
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
                            <FormMessage />
                          </FormItem>
                        )} />
                        <FormField control={form.control} name="sin" render={({ field }) => (
                          <FormItem>
                            <FormLabel>Social Insurance Number</FormLabel>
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
                            <FormMessage />
                          </FormItem>
                        )} />
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-4">
                      <FormField control={form.control} name="payType" render={({ field }) => ( <FormItem><FormLabel>Pay Type</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger><SelectValue/></SelectTrigger></FormControl><SelectContent><SelectItem value="hourly">Hourly</SelectItem><SelectItem value="salary">Salary</SelectItem></SelectContent></Select><FormMessage /></FormItem> )} />
                      <FormField control={form.control} name="payRate" render={({ field }) => ( <FormItem><FormLabel>Pay Rate</FormLabel><div className="relative"><span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-muted-foreground">$</span><FormControl><Input type="number" className="pl-7" {...field} /></FormControl></div><FormMessage /></FormItem> )} />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <FormField control={form.control} name="hireDate" render={({ field }) => ( <FormItem><FormLabel>Date Hired</FormLabel><FormControl><Input type="date" {...field} /></FormControl><FormMessage /></FormItem> )} />
                      <FormField control={form.control} name="startDate" render={({ field }) => ( <FormItem><FormLabel>Work Started</FormLabel><FormControl><Input type="date" {...field} /></FormControl><FormMessage /></FormItem> )} />
                    </div>
                    <div className="border p-4 rounded-md space-y-4">
                      <h3 className="text-sm font-semibold mb-2">Emergency Contact</h3>
                      <div className="grid grid-cols-2 gap-4">
                        <FormField control={form.control} name="emergencyContactName" render={({ field }) => ( <FormItem><FormLabel>Contact Name</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem> )} />
                        <FormField control={form.control} name="emergencyContactPhone" render={({ field }) => ( <FormItem><FormLabel>Contact Phone</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem> )} />
                      </div>
                    </div>
                    <FormField control={form.control} name="hasContract" render={({ field }) => ( <FormItem className="flex flex-row items-center space-x-3 space-y-0 pt-2"><FormControl><Checkbox checked={field.value} onCheckedChange={field.onChange}/></FormControl><div className="space-y-1 leading-none"><FormLabel>Employment Contract on File?</FormLabel></div></FormItem> )} />
                  </div>
                </div>
                <div className="space-y-4">
                  <FormField control={form.control} name="specialNeeds" render={({ field }) => ( <FormItem><FormLabel>Special Needs or Accommodations</FormLabel><FormControl><Textarea {...field} rows={4} /></FormControl><FormMessage /></FormItem> )} />
                  <FormField control={form.control} name="notes" render={({ field }) => ( <FormItem><FormLabel>Notes Regarding Employee</FormLabel><FormControl><Textarea {...field} rows={4} /></FormControl><FormMessage /></FormItem> )} />
                </div>
              </div>
            </ScrollArea>
            <DialogFooter className="p-6 border-t mt-auto">
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
              {!workerToEdit && (
                  <Button type="button" onClick={form.handleSubmit((data) => onSubmit(data, true))}>
                      Save & Add Another
                  </Button>
              )}
              <Button type="submit">Save</Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
