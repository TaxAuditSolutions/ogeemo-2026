'use client';

import { useEffect, useState } from 'react';
import { LoaderCircle, Plus } from 'lucide-react';

import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import { createDirectWorkOrder } from '@/core/accounting-service';
import { getContacts, type Contact } from '@/services/contact-service';
import { getWorkers, type Worker } from '@/services/payroll-service';

interface CreateWorkOrderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (workOrderId: string) => void;
}

export function CreateWorkOrderDialog({ open, onOpenChange, onCreated }: CreateWorkOrderDialogProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [employees, setEmployees] = useState<Worker[]>([]);
  const [contactId, setContactId] = useState('');
  const [title, setTitle] = useState('');
  const [locationName, setLocationName] = useState('');
  const [accessNotes, setAccessNotes] = useState('');
  const [notes, setNotes] = useState('');
  const [scheduledDate, setScheduledDate] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('11:00');
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<string[]>([]);
  const [initialItemDescription, setInitialItemDescription] = useState('');
  const [initialItemQty, setInitialItemQty] = useState('1');
  const [initialItemPrice, setInitialItemPrice] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!open || !user) return;
    setIsLoading(true);
    Promise.all([getContacts(user.uid), getWorkers(user.uid)]).then(([loadedContacts, loadedEmployees]) => {
      setContacts(loadedContacts);
      setEmployees(loadedEmployees);
    }).catch((error: any) => {
      toast({ variant: 'destructive', title: 'Setup data could not be loaded', description: error.message });
    }).finally(() => setIsLoading(false));
  }, [open, user, toast]);

  function reset() {
    setContactId('');
    setTitle('');
    setLocationName('');
    setAccessNotes('');
    setNotes('');
    setScheduledDate('');
    setStartTime('09:00');
    setEndTime('11:00');
    setSelectedEmployeeIds([]);
    setInitialItemDescription('');
    setInitialItemQty('1');
    setInitialItemPrice('');
  }

  async function handleCreate() {
    if (!contactId) {
      toast({ variant: 'destructive', title: 'Select a client', description: 'A work order must belong to a client.' });
      return;
    }
    if (!title.trim()) {
      toast({ variant: 'destructive', title: 'Enter a job title', description: 'Describe the work to be performed.' });
      return;
    }
    const contact = contacts.find((item) => item.id === contactId);
    let scheduledStart: Date | null = null;
    let scheduledEnd: Date | null = null;
    if (scheduledDate) {
      scheduledStart = new Date(`${scheduledDate}T${startTime}`);
      scheduledEnd = new Date(`${scheduledDate}T${endTime}`);
      if (!Number.isFinite(scheduledStart.getTime()) || !Number.isFinite(scheduledEnd.getTime()) || scheduledEnd <= scheduledStart) {
        toast({ variant: 'destructive', title: 'Check the visit time', description: 'End time must be after start time.' });
        return;
      }
      if (selectedEmployeeIds.length === 0) {
        toast({ variant: 'destructive', title: 'Assign an employee', description: 'Scheduled work needs at least one assigned employee.' });
        return;
      }
    }

    const parsedQty = Number(initialItemQty) > 0 ? Number(initialItemQty) : 1;
    const parsedPrice = Number(initialItemPrice) >= 0 ? Number(initialItemPrice) : 0;
    const initialLineItems =
      initialItemDescription.trim() || parsedPrice > 0
        ? [
            {
              description: initialItemDescription.trim() || title.trim(),
              quantity: parsedQty,
              price: parsedPrice,
              totalAmount: parsedQty * parsedPrice,
              preTaxAmount: parsedQty * parsedPrice,
              taxAmount: 0,
              itemType: 'service' as const,
            },
          ]
        : [];

    setIsSaving(true);
    try {
      const workOrder = await createDirectWorkOrder({
        contactId,
        title: title.trim(),
        companyName: contact?.businessName || contact?.name || 'Client',
        notes,
        accessNotes,
        locationName,
        scheduledStart,
        scheduledEnd,
        assignedEmployeeIds: selectedEmployeeIds,
        assignedWorkerName: employees.filter((employee) => selectedEmployeeIds.includes(employee.id)).map((employee) => employee.name).join(', '),
        totalAmount: initialLineItems.reduce((sum, item) => sum + (item.totalAmount || 0), 0),
        lineItems: initialLineItems,
      });
      reset();
      onOpenChange(false);
      onCreated(workOrder.id);
      toast({
        title: 'Work Order Created',
        description: scheduledStart
          ? `${workOrder.workOrderNumber} has been scheduled and added to Job Visits.`
          : `${workOrder.workOrderNumber} is ready for dispatch.`,
      });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Work order could not be created', description: error.message });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!isSaving) onOpenChange(nextOpen); }}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create Work Order</DialogTitle>
          <DialogDescription>Set up the client, location, first visit, and assigned employees.</DialogDescription>
        </DialogHeader>
        {isLoading ? (
          <div className="flex h-40 items-center justify-center"><LoaderCircle className="h-7 w-7 animate-spin" /></div>
        ) : (
          <div className="space-y-5">
            <div className="space-y-2">
              <Label>Client *</Label>
              <Select value={contactId} onValueChange={setContactId}>
                <SelectTrigger><SelectValue placeholder="Select a client" /></SelectTrigger>
                <SelectContent>
                  {contacts.map((contact) => (
                    <SelectItem key={contact.id} value={contact.id}>
                      {contact.businessName || contact.name}{contact.name !== contact.businessName && contact.businessName ? ` - ${contact.name}` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="work-order-title">Job title *</Label>
              <Input id="work-order-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Replace kitchen faucet" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="work-order-location">Work location</Label>
                <Input id="work-order-location" value={locationName} onChange={(event) => setLocationName(event.target.value)} placeholder="Street address or site name" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="work-order-access">Site access / gate notes</Label>
                <Input id="work-order-access" value={accessNotes} onChange={(event) => setAccessNotes(event.target.value)} placeholder="Gate code, key, parking, on-site contact" />
              </div>
            </div>
            <div className="rounded-lg border bg-muted/20 p-3 space-y-3">
              <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Initial Billable Line Item (Optional)</Label>
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="sm:col-span-2 space-y-1">
                  <Label htmlFor="wo-item-desc" className="text-xs">Service / Material Description</Label>
                  <Input id="wo-item-desc" value={initialItemDescription} onChange={(e) => setInitialItemDescription(e.target.value)} placeholder="Defaults to job title if price is set" />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="wo-item-qty" className="text-xs">Qty / Hrs</Label>
                  <Input id="wo-item-qty" type="number" min="0.25" step="0.25" value={initialItemQty} onChange={(e) => setInitialItemQty(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="wo-item-price" className="text-xs">Unit Price ($)</Label>
                  <Input id="wo-item-price" type="number" min="0" step="0.01" value={initialItemPrice} onChange={(e) => setInitialItemPrice(e.target.value)} placeholder="0.00" />
                </div>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="work-order-date">First visit date</Label>
                <Input id="work-order-date" type="date" value={scheduledDate} onChange={(event) => setScheduledDate(event.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="work-order-start">Start time</Label>
                <Input id="work-order-start" type="time" value={startTime} onChange={(event) => setStartTime(event.target.value)} disabled={!scheduledDate} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="work-order-end">End time</Label>
                <Input id="work-order-end" type="time" value={endTime} onChange={(event) => setEndTime(event.target.value)} disabled={!scheduledDate} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Employees</Label>
              {employees.length === 0 ? (
                <p className="rounded-md border p-3 text-sm text-muted-foreground">No employees are configured yet.</p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {employees.map((employee) => (
                    <label key={employee.id} className="flex items-center gap-2 rounded-md border p-3 text-sm">
                      <Checkbox
                        checked={selectedEmployeeIds.includes(employee.id)}
                        onCheckedChange={(checked) => setSelectedEmployeeIds((current) => checked ? [...current, employee.id] : current.filter((id) => id !== employee.id))}
                      />
                      <span>{employee.name}{employee.jobRole ? ` — ${employee.jobRole}` : ''}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="work-order-notes">Instructions</Label>
              <Textarea id="work-order-notes" value={notes} onChange={(event) => setNotes(event.target.value)} rows={4} placeholder="Scope, access notes, client instructions, and priorities" />
            </div>
          </div>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSaving}>Cancel</Button>
          <Button type="button" onClick={handleCreate} disabled={isSaving || isLoading}>
            {isSaving ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
            Create Work Order
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
