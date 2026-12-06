'use client';

import { useEffect, useState } from 'react';
import {
  Briefcase,
  Calendar,
  Check,
  ChevronDown,
  ClipboardList,
  Clock,
  DollarSign,
  LoaderCircle,
  MapPin,
  Package,
  Plus,
  Search,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';

import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import { createDirectWorkOrder, getServiceItems, type ServiceItem } from '@/core/accounting-service';
import { resolveDefaultExpanded, type RolePresetId } from '@/lib/progressive-disclosure';
import { cn } from '@/lib/utils';
import { getContacts, type Contact } from '@/services/contact-service';
import { getWorkers, type Worker } from '@/services/payroll-service';

interface CreateWorkOrderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (workOrderId: string) => void;
  rolePreset?: RolePresetId;
}

function formatContactAddress(contact?: Contact): string {
  if (!contact) return '';
  const street = contact.streetAddress || contact.homeAddress?.street || '';
  const city = contact.city || contact.homeAddress?.city || '';
  const province = contact.provinceState || contact.homeAddress?.provinceState || '';
  return [street, city, province].map((part) => part.trim()).filter(Boolean).join(', ');
}

function addHoursToTime(startTime: string, hoursToAdd: number): string {
  const [hStr, mStr] = startTime.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return '11:00';
  const totalMinutes = Math.min(23 * 60 + 59, h * 60 + m + Math.round(hoursToAdd * 60));
  const nextH = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
  const nextM = String(totalMinutes % 60).padStart(2, '0');
  return `${nextH}:${nextM}`;
}

function nextDateString(dateStr: string): string {
  if (!dateStr) return '';
  const parsed = new Date(`${dateStr}T12:00:00`);
  if (!Number.isFinite(parsed.getTime())) return '';
  parsed.setDate(parsed.getDate() + 1);
  return parsed.toISOString().slice(0, 10);
}

interface PlannedVisitSlot {
  id: string;
  label: string;
  date: string;
  startTime: string;
  endTime: string;
}

const createInitialVisitSlot = (): PlannedVisitSlot => ({
  id: 'visit-1',
  label: '',
  date: '',
  startTime: '09:00',
  endTime: '11:00',
});

export function CreateWorkOrderDialog({
  open,
  onOpenChange,
  onCreated,
  rolePreset = 'default',
}: CreateWorkOrderDialogProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [employees, setEmployees] = useState<Worker[]>([]);
  const [serviceItems, setServiceItems] = useState<ServiceItem[]>([]);
  const [isClientPickerOpen, setIsClientPickerOpen] = useState(false);
  const [contactId, setContactId] = useState('');
  const [selectedServiceItemId, setSelectedServiceItemId] = useState<string>('custom');
  const [title, setTitle] = useState('');
  const [locationName, setLocationName] = useState('');
  const [accessNotes, setAccessNotes] = useState('');
  const [notes, setNotes] = useState('');
  const [visitSlots, setVisitSlots] = useState<PlannedVisitSlot[]>([createInitialVisitSlot()]);
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<string[]>([]);
  const [labourHours, setLabourHours] = useState('1');
  const [labourRate, setLabourRate] = useState('');
  const [materialDescription, setMaterialDescription] = useState('');
  const [materialQty, setMaterialQty] = useState('1');
  const [materialPrice, setMaterialPrice] = useState('');
  const [showAccessNotes, setShowAccessNotes] = useState(() =>
    resolveDefaultExpanded('workOrderAccessNotes', rolePreset),
  );
  const [showEstimate, setShowEstimate] = useState(() =>
    resolveDefaultExpanded('workOrderEstimate', rolePreset),
  );
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!open || !user) return;
    setIsLoading(true);
    Promise.all([
      getContacts(user.uid),
      getWorkers(user.uid),
      getServiceItems(user.uid).catch(() => []),
    ])
      .then(([loadedContacts, loadedEmployees, loadedServices]) => {
        setContacts(loadedContacts);
        setEmployees(loadedEmployees);
        setServiceItems(loadedServices);
      })
      .catch((error: any) => {
        toast({ variant: 'destructive', title: 'Setup data could not be loaded', description: error.message });
      })
      .finally(() => setIsLoading(false));
  }, [open, user, toast]);

  function reset() {
    setContactId('');
    setSelectedServiceItemId('custom');
    setTitle('');
    setLocationName('');
    setAccessNotes('');
    setNotes('');
    setVisitSlots([createInitialVisitSlot()]);
    setSelectedEmployeeIds([]);
    setLabourHours('1');
    setLabourRate('');
    setMaterialDescription('');
    setMaterialQty('1');
    setMaterialPrice('');
    setShowAccessNotes(resolveDefaultExpanded('workOrderAccessNotes', rolePreset));
    setShowEstimate(resolveDefaultExpanded('workOrderEstimate', rolePreset));
  }

  function handleClientChange(nextContactId: string) {
    setContactId(nextContactId);
    const chosen = contacts.find((c) => c.id === nextContactId);
    if (!chosen) return;
    if (!locationName.trim()) {
      const autoAddress = formatContactAddress(chosen);
      if (autoAddress) setLocationName(autoAddress);
    }
    if (!labourRate.trim() && chosen.billingRate && chosen.billingRate > 0) {
      setLabourRate(String(chosen.billingRate));
    }
  }

  function handleServiceItemSelect(itemId: string) {
    setSelectedServiceItemId(itemId);
    if (itemId === 'custom') return;
    const item = serviceItems.find((s) => s.id === itemId);
    if (!item) return;
    setTitle(item.description);
    if (typeof item.price === 'number' && item.price >= 0) {
      setShowEstimate(true);
      if (item.itemType === 'product') {
        setMaterialDescription(item.description);
        setMaterialPrice(String(item.price));
      } else {
        setLabourRate(String(item.price));
      }
    }
  }

  function updateVisitSlot(id: string, patch: Partial<PlannedVisitSlot>) {
    setVisitSlots((current) =>
      current.map((slot) => (slot.id === id ? { ...slot, ...patch } : slot)),
    );
  }

  function handleAddVisitSlot() {
    setVisitSlots((current) => {
      const last = current[current.length - 1];
      return [
        ...current,
        {
          id: `visit-${Date.now()}-${current.length + 1}`,
          label: '',
          date: last?.date ? nextDateString(last.date) : '',
          startTime: last?.startTime || '09:00',
          endTime: last?.endTime || '11:00',
        },
      ];
    });
  }

  function handleRemoveVisitSlot(id: string) {
    setVisitSlots((current) => (current.length <= 1 ? [createInitialVisitSlot()] : current.filter((s) => s.id !== id)));
  }

  function applyDurationPreset(hours: number) {
    setVisitSlots((current) =>
      current.map((slot) => ({
        ...slot,
        endTime: addHoursToTime(slot.startTime, hours),
      })),
    );
    const activeCount = Math.max(1, visitSlots.filter((s) => Boolean(s.date)).length);
    setLabourHours(String(hours * activeCount));
  }

  const activeVisitSlots = visitSlots.filter((slot) => Boolean(slot.date));
  const hasScheduledVisits = activeVisitSlots.length > 0;
  const selectedContact = contacts.find((c) => c.id === contactId);
  const parsedLabourHours = Number(labourHours) > 0 ? Number(labourHours) : 1;
  const parsedLabourRate = Number(labourRate) >= 0 ? Number(labourRate) : 0;
  const labourSubtotal = parsedLabourRate > 0 ? parsedLabourHours * parsedLabourRate : 0;

  const parsedMaterialQty = Number(materialQty) > 0 ? Number(materialQty) : 1;
  const parsedMaterialPrice = Number(materialPrice) >= 0 ? Number(materialPrice) : 0;
  const materialSubtotal = parsedMaterialPrice > 0 ? parsedMaterialQty * parsedMaterialPrice : 0;

  const estimatedSubtotal = labourSubtotal + materialSubtotal;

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
    const parsedVisits: Array<{ title: string; scheduledStart: Date; scheduledEnd: Date; assignedEmployeeIds: string[] }> = [];

    for (let idx = 0; idx < activeVisitSlots.length; idx++) {
      const slot = activeVisitSlots[idx];
      const scheduledStart = new Date(`${slot.date}T${slot.startTime}`);
      const scheduledEnd = new Date(`${slot.date}T${slot.endTime}`);
      if (!Number.isFinite(scheduledStart.getTime()) || !Number.isFinite(scheduledEnd.getTime()) || scheduledEnd <= scheduledStart) {
        toast({
          variant: 'destructive',
          title: `Check Visit #${idx + 1} time`,
          description: 'End time must be after start time.',
        });
        return;
      }
      if (selectedEmployeeIds.length === 0) {
        toast({
          variant: 'destructive',
          title: 'Assign an employee',
          description: 'Scheduled visits require at least one assigned employee.',
        });
        return;
      }
      const visitTitle = slot.label.trim()
        ? `${title.trim()} — ${slot.label.trim()}`
        : activeVisitSlots.length > 1
          ? `${title.trim()} — Visit ${idx + 1} of ${activeVisitSlots.length}`
          : title.trim();
      parsedVisits.push({
        title: visitTitle,
        scheduledStart,
        scheduledEnd,
        assignedEmployeeIds: selectedEmployeeIds,
      });
    }

    const initialLineItems: Array<{
      description: string;
      quantity: number;
      price: number;
      totalAmount: number;
      preTaxAmount: number;
      taxAmount: number;
      itemType: 'service' | 'product';
    }> = [];

    if (parsedLabourRate > 0) {
      initialLineItems.push({
        description: `Labour — ${title.trim()}`,
        quantity: parsedLabourHours,
        price: parsedLabourRate,
        totalAmount: labourSubtotal,
        preTaxAmount: labourSubtotal,
        taxAmount: 0,
        itemType: 'service',
      });
    }

    if (parsedMaterialPrice > 0 || materialDescription.trim()) {
      initialLineItems.push({
        description: materialDescription.trim()
          ? `Materials — ${materialDescription.trim()}`
          : `Materials — ${title.trim()}`,
        quantity: parsedMaterialQty,
        price: parsedMaterialPrice,
        totalAmount: materialSubtotal,
        preTaxAmount: materialSubtotal,
        taxAmount: 0,
        itemType: 'product',
      });
    }

    setIsSaving(true);
    try {
      const firstVisit = parsedVisits[0] ?? null;
      const workOrder = await createDirectWorkOrder({
        contactId,
        title: title.trim(),
        companyName: contact?.businessName || contact?.name || 'Client',
        notes,
        accessNotes,
        locationName,
        scheduledStart: firstVisit?.scheduledStart ?? null,
        scheduledEnd: firstVisit?.scheduledEnd ?? null,
        assignedEmployeeIds: selectedEmployeeIds,
        assignedWorkerName: employees.filter((employee) => selectedEmployeeIds.includes(employee.id)).map((employee) => employee.name).join(', '),
        totalAmount: initialLineItems.reduce((sum, item) => sum + (item.totalAmount || 0), 0),
        lineItems: initialLineItems,
        visits: parsedVisits,
      });
      reset();
      onOpenChange(false);
      onCreated(workOrder.id);
      toast({
        title: 'Work Order Created',
        description:
          parsedVisits.length > 1
            ? `${workOrder.workOrderNumber} has been scheduled with ${parsedVisits.length} Job Visits.`
            : parsedVisits.length === 1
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
      <DialogContent className="max-h-[94vh] w-[95vw] max-w-6xl overflow-y-auto p-6 sm:p-8">
        <DialogHeader className="border-b pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
            <div>
              <DialogTitle className="text-2xl font-bold text-primary">Create Work Order</DialogTitle>
              <DialogDescription className="mt-1 text-sm">
                Set up the client, site location, crew schedule, and full scope of work.
              </DialogDescription>
            </div>
            <Badge
              variant="outline"
              className={
                hasScheduledVisits
                  ? 'border-blue-200 bg-blue-50 text-blue-800 px-3 py-1 text-xs font-semibold'
                  : 'border-yellow-200 bg-yellow-50 text-yellow-800 px-3 py-1 text-xs font-semibold'
              }
            >
              {hasScheduledVisits
                ? activeVisitSlots.length > 1
                  ? `Status: ${activeVisitSlots.length} Visits Scheduled`
                  : 'Status: Scheduled Visit'
                : 'Status: Pending Dispatch'}
            </Badge>
          </div>
        </DialogHeader>

        {isLoading ? (
          <div className="flex h-64 items-center justify-center">
            <LoaderCircle className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 pt-2 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-6">
              <section className="space-y-4 rounded-xl border bg-card p-5 shadow-sm">
                <div className="flex items-center justify-between border-b pb-2.5">
                  <div className="flex items-center gap-2">
                    <Briefcase className="h-4 w-4 text-primary" />
                    <h3 className="text-sm font-bold uppercase tracking-wider text-foreground">
                      1. Client & Job Summary
                    </h3>
                  </div>
                  {selectedContact?.businessPhone || selectedContact?.cellPhone ? (
                    <span className="text-xs text-muted-foreground">
                      Tel: {selectedContact.businessPhone || selectedContact.cellPhone}
                    </span>
                  ) : null}
                </div>

                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <Label>Client *</Label>
                    <Popover open={isClientPickerOpen} onOpenChange={setIsClientPickerOpen}>
                      <PopoverTrigger asChild>
                        <Button
                          type="button"
                          variant="outline"
                          role="combobox"
                          aria-expanded={isClientPickerOpen}
                          className="h-10 w-full justify-start gap-2 font-normal"
                        >
                          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
                          <span className={cn('truncate', selectedContact ? 'text-foreground font-medium' : 'text-muted-foreground')}>
                            {selectedContact
                              ? `${selectedContact.businessName || selectedContact.name}${
                                  selectedContact.name !== selectedContact.businessName && selectedContact.businessName
                                    ? ` — ${selectedContact.name}`
                                    : ''
                                }`
                              : 'Search or select a client...'}
                          </span>
                          <ChevronDown className="ml-auto h-4 w-4 shrink-0 text-muted-foreground" />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-[420px] max-w-[90vw] p-0" align="start">
                        <Command>
                          <CommandInput placeholder="Search client by name, company, city, or phone..." />
                          <CommandList>
                            <CommandEmpty>No matching client found.</CommandEmpty>
                            <CommandGroup>
                              {contacts.map((contact) => {
                                const displayLabel = `${contact.businessName || contact.name}${
                                  contact.name !== contact.businessName && contact.businessName ? ` — ${contact.name}` : ''
                                }`;
                                return (
                                  <CommandItem
                                    key={contact.id}
                                    value={`${displayLabel} ${contact.city || ''} ${contact.businessPhone || ''} ${contact.id}`}
                                    onSelect={() => {
                                      handleClientChange(contact.id);
                                      setIsClientPickerOpen(false);
                                    }}
                                  >
                                    <Check
                                      className={cn(
                                        'mr-2 h-4 w-4 shrink-0',
                                        contactId === contact.id ? 'opacity-100 text-primary' : 'opacity-0',
                                      )}
                                    />
                                    <User className="mr-2 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                                    <div className="min-w-0 flex-1">
                                      <p className="truncate text-sm">{displayLabel}</p>
                                      {contact.city && (
                                        <p className="truncate text-xs text-muted-foreground">{contact.city}</p>
                                      )}
                                    </div>
                                  </CommandItem>
                                );
                              })}
                            </CommandGroup>
                          </CommandList>
                        </Command>
                      </PopoverContent>
                    </Popover>
                  </div>

                  {serviceItems.length > 0 && (
                    <div className="space-y-1.5">
                      <Label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Package className="h-3.5 w-3.5 text-primary" />
                        Quick-Fill from Service / Product Catalogue (Optional)
                      </Label>
                      <Select value={selectedServiceItemId} onValueChange={handleServiceItemSelect}>
                        <SelectTrigger className="h-9 text-xs">
                          <SelectValue placeholder="Custom job or choose a catalogue service..." />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="custom">Custom Job / Service</SelectItem>
                          {serviceItems.map((item) => (
                            <SelectItem key={item.id} value={item.id}>
                              {item.description} (${Number(item.price || 0).toFixed(2)})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <Label htmlFor="work-order-title">Job Title / Service Summary *</Label>
                    <Input
                      id="work-order-title"
                      value={title}
                      onChange={(event) => setTitle(event.target.value)}
                      placeholder="e.g. Replace kitchen faucet & inspect shutoff valves"
                    />
                  </div>
                </div>
              </section>
              <section className="space-y-4 rounded-xl border bg-card p-5 shadow-sm">
                <div className="flex items-center justify-between border-b pb-2.5">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-primary" />
                    <h3 className="text-sm font-bold uppercase tracking-wider text-foreground">
                      Site Location & Optional Estimate
                    </h3>
                  </div>
                  {estimatedSubtotal > 0 && (
                    <Badge variant="secondary" className="font-mono text-xs text-primary">
                      Est. Subtotal: ${estimatedSubtotal.toFixed(2)}
                    </Badge>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="work-order-location">Service Address / Work Location</Label>
                    {!showAccessNotes && !accessNotes.trim() && (
                      <button
                        type="button"
                        onClick={() => setShowAccessNotes(true)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                      >
                        <Plus className="h-3 w-3" /> Add Site Access / Gate Notes
                      </button>
                    )}
                  </div>
                  <Input
                    id="work-order-location"
                    value={locationName}
                    onChange={(event) => setLocationName(event.target.value)}
                    placeholder="Street address, building, or site name"
                  />
                </div>

                {(showAccessNotes || Boolean(accessNotes.trim())) && (
                  <div className="space-y-1.5 rounded-lg border bg-muted/15 p-3">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="work-order-access" className="text-xs font-semibold">
                        Site Access / Entry Notes
                      </Label>
                      {!accessNotes.trim() && (
                        <button
                          type="button"
                          onClick={() => setShowAccessNotes(false)}
                          className="text-xs text-muted-foreground hover:text-foreground"
                        >
                          Hide
                        </button>
                      )}
                    </div>
                    <Input
                      id="work-order-access"
                      value={accessNotes}
                      onChange={(event) => setAccessNotes(event.target.value)}
                      placeholder="Gate code, lockbox/key, parking, pets, or on-site contact"
                      className="bg-background"
                    />
                  </div>
                )}

                {!showEstimate ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full justify-between border-dashed text-xs font-medium"
                    onClick={() => setShowEstimate(true)}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <DollarSign className="h-3.5 w-3.5 text-primary" />
                      + Add Initial Cost Estimate (Labour & Materials)
                    </span>
                    <span className="font-mono text-muted-foreground">
                      {estimatedSubtotal > 0 ? `$${estimatedSubtotal.toFixed(2)}` : 'Optional'}
                    </span>
                  </Button>
                ) : (
                  <div className="rounded-lg border bg-muted/20 p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
                      <Label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        <DollarSign className="h-3.5 w-3.5 text-primary" />
                        Initial Billable Estimate — Labour & Materials
                      </Label>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-primary">
                          Est. Subtotal: ${estimatedSubtotal.toFixed(2)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowEstimate(false)}
                          className="text-xs text-muted-foreground hover:text-foreground underline"
                        >
                          Collapse
                        </button>
                      </div>
                    </div>

                  {/* Labour Row */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-foreground">Labour Estimate</span>
                      {labourSubtotal > 0 && (
                        <span className="font-mono text-[11px] text-muted-foreground">
                          Labour: ${labourSubtotal.toFixed(2)}
                        </span>
                      )}
                    </div>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label htmlFor="wo-labour-hours" className="text-[11px] text-muted-foreground">
                          Est. Hours
                        </Label>
                        <Input
                          id="wo-labour-hours"
                          type="number"
                          min="0.25"
                          step="0.25"
                          className="h-9 bg-background text-xs"
                          value={labourHours}
                          onChange={(e) => setLabourHours(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="wo-labour-rate" className="text-[11px] text-muted-foreground">
                          Hourly Rate ($/hr)
                        </Label>
                        <Input
                          id="wo-labour-rate"
                          type="number"
                          min="0"
                          step="0.01"
                          className="h-9 bg-background text-xs"
                          value={labourRate}
                          onChange={(e) => setLabourRate(e.target.value)}
                          placeholder="0.00"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Materials Row */}
                  <div className="space-y-1.5 border-t pt-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-foreground">Materials / Parts Estimate</span>
                      {materialSubtotal > 0 && (
                        <span className="font-mono text-[11px] text-muted-foreground">
                          Materials: ${materialSubtotal.toFixed(2)}
                        </span>
                      )}
                    </div>
                    <div className="grid gap-2.5 sm:grid-cols-12">
                      <div className="space-y-1 sm:col-span-6">
                        <Label htmlFor="wo-material-desc" className="text-[11px] text-muted-foreground">
                          Material / Part Summary
                        </Label>
                        <Input
                          id="wo-material-desc"
                          className="h-9 bg-background text-xs"
                          value={materialDescription}
                          onChange={(e) => setMaterialDescription(e.target.value)}
                          placeholder="e.g. Replacement faucet & supply lines"
                        />
                      </div>
                      <div className="space-y-1 sm:col-span-3">
                        <Label htmlFor="wo-material-qty" className="text-[11px] text-muted-foreground">
                          Qty
                        </Label>
                        <Input
                          id="wo-material-qty"
                          type="number"
                          min="1"
                          step="1"
                          className="h-9 bg-background text-xs"
                          value={materialQty}
                          onChange={(e) => setMaterialQty(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1 sm:col-span-3">
                        <Label htmlFor="wo-material-price" className="text-[11px] text-muted-foreground">
                          Unit Price ($)
                        </Label>
                        <Input
                          id="wo-material-price"
                          type="number"
                          min="0"
                          step="0.01"
                          className="h-9 bg-background text-xs"
                          value={materialPrice}
                          onChange={(e) => setMaterialPrice(e.target.value)}
                          placeholder="0.00"
                        />
                      </div>
                    </div>
                  </div>
                </div>
                )}
              </section>
            </div>
            <div className="space-y-5 lg:col-span-6">
              <section className="space-y-4 rounded-xl border bg-card p-5 shadow-sm h-full flex flex-col">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2.5">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-primary" />
                    <h3 className="text-sm font-bold uppercase tracking-wider text-foreground">
                      2. Schedule & Assign Crew
                    </h3>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {hasScheduledVisits && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                        onClick={() => setVisitSlots([createInitialVisitSlot()])}
                      >
                        <X className="mr-1 h-3 w-3" />
                        Leave Unscheduled
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 px-2.5 text-xs"
                      onClick={handleAddVisitSlot}
                    >
                      <Plus className="mr-1 h-3 w-3" />
                      Add Another Visit
                    </Button>
                  </div>
                </div>

                <p className="text-xs text-muted-foreground">
                  Pick a date and time now to schedule immediately, or leave the date blank to place this job in <strong>Needs Dispatch</strong>.
                </p>

                {visitSlots.length === 1 && !resolveDefaultExpanded('workOrderMultiVisit', rolePreset) ? (
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="work-order-date" className="text-xs">First Visit Date</Label>
                      <Input
                        id="work-order-date"
                        type="date"
                        className="h-9 bg-background text-xs"
                        value={visitSlots[0].date}
                        onChange={(event) => updateVisitSlot(visitSlots[0].id, { date: event.target.value })}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="work-order-start" className="text-xs">Start Time</Label>
                      <Input
                        id="work-order-start"
                        type="time"
                        className="h-9 bg-background text-xs"
                        value={visitSlots[0].startTime}
                        onChange={(event) => updateVisitSlot(visitSlots[0].id, { startTime: event.target.value })}
                        disabled={!visitSlots[0].date}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="work-order-end" className="text-xs">End Time</Label>
                      <Input
                        id="work-order-end"
                        type="time"
                        className="h-9 bg-background text-xs"
                        value={visitSlots[0].endTime}
                        onChange={(event) => updateVisitSlot(visitSlots[0].id, { endTime: event.target.value })}
                        disabled={!visitSlots[0].date}
                      />
                    </div>
                  </div>
                ) : (

                <div className="max-h-56 space-y-2.5 overflow-y-auto pr-1">
                  {visitSlots.map((slot, index) => (
                    <div key={slot.id} className="rounded-lg border bg-muted/15 p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-primary">
                          Visit #{index + 1}
                        </span>
                        {visitSlots.length > 1 && (
                          <div className="flex items-center gap-2 flex-1 max-w-xs">
                            <Input
                              value={slot.label}
                              onChange={(e) => updateVisitSlot(slot.id, { label: e.target.value })}
                              placeholder={`Stage / purpose (e.g. Day ${index + 1}, Follow-up)`}
                              className="h-7 text-xs bg-background"
                            />
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive"
                              onClick={() => handleRemoveVisitSlot(slot.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        )}
                      </div>

                      <div className="grid gap-2.5 sm:grid-cols-3">
                        <div className="space-y-1">
                          <Label className="text-[11px] text-muted-foreground">Visit Date</Label>
                          <Input
                            type="date"
                            className="h-9 bg-background text-xs"
                            value={slot.date}
                            onChange={(event) => updateVisitSlot(slot.id, { date: event.target.value })}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] text-muted-foreground">Start Time</Label>
                          <Input
                            type="time"
                            className="h-9 bg-background text-xs"
                            value={slot.startTime}
                            onChange={(event) => updateVisitSlot(slot.id, { startTime: event.target.value })}
                            disabled={!slot.date}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] text-muted-foreground">End Time</Label>
                          <Input
                            type="time"
                            className="h-9 bg-background text-xs"
                            value={slot.endTime}
                            onChange={(event) => updateVisitSlot(slot.id, { endTime: event.target.value })}
                            disabled={!slot.date}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Clock className="h-3.5 w-3.5" /> Quick Duration:
                  </span>
                  {[1, 2, 4, 8].map((hrs) => (
                    <Button
                      key={hrs}
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 px-2.5 text-xs"
                      onClick={() => applyDurationPreset(hrs)}
                    >
                      {hrs === 8 ? 'Full Day (8h)' : `${hrs} hr${hrs > 1 ? 's' : ''}`}
                    </Button>
                  ))}
                </div>
                <div className="space-y-2 pt-2 flex-1 flex flex-col">
                  <div className="flex items-center justify-between">
                    <Label className="flex items-center gap-1.5">
                      <Users className="h-4 w-4 text-primary" />
                      Assign Employees {hasScheduledVisits ? '*' : '(Optional)'}
                    </Label>
                    <div className="flex items-center gap-2">
                      {selectedEmployeeIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedEmployeeIds([])}
                          className="text-xs text-muted-foreground hover:text-foreground underline"
                        >
                          Clear ({selectedEmployeeIds.length})
                        </button>
                      )}
                      {employees.length > 1 && selectedEmployeeIds.length < employees.length && (
                        <button
                          type="button"
                          onClick={() => setSelectedEmployeeIds(employees.map((e) => e.id))}
                          className="text-xs font-medium text-primary hover:underline"
                        >
                          Select All
                        </button>
                      )}
                    </div>
                  </div>

                  {employees.length === 0 ? (
                    <p className="rounded-md border p-3 text-sm text-muted-foreground">
                      No employees are configured yet.
                    </p>
                  ) : (
                    <div className="grid max-h-60 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                      {employees.map((employee) => {
                        const isChecked = selectedEmployeeIds.includes(employee.id);
                        return (
                          <label
                            key={employee.id}
                            className={cn(
                              'flex cursor-pointer items-center justify-between gap-2 rounded-lg border p-2.5 text-sm transition-colors',
                              isChecked ? 'border-primary bg-primary/5 font-medium' : 'hover:bg-muted/40',
                            )}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <Checkbox
                                checked={isChecked}
                                onCheckedChange={(checked) =>
                                  setSelectedEmployeeIds((current) =>
                                    checked
                                      ? [...current, employee.id]
                                      : current.filter((id) => id !== employee.id),
                                  )
                                }
                              />
                              <span className="truncate">{employee.name}</span>
                            </div>
                            {employee.jobRole && (
                              <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                                {employee.jobRole}
                              </span>
                            )}
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>
            </div>

            {/* Full-Width Bottom Section: Prominent Scope of Work & Technician Instructions */}
            <div className="lg:col-span-12">
              <section className="space-y-3 rounded-xl border-2 border-primary/20 bg-primary/[0.02] p-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2.5">
                  <div className="flex items-center gap-2">
                    <ClipboardList className="h-5 w-5 text-primary" />
                    <h3 className="text-sm font-bold uppercase tracking-wider text-foreground">
                      3. Scope of Work & Technician Instructions
                    </h3>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    Visible on the Work Order, Dispatch Board, and Field App for assigned technicians
                  </span>
                </div>

                <Textarea
                  id="work-order-notes"
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  rows={5}
                  className="bg-background text-sm leading-relaxed"
                  placeholder="Describe the full scope of work to be completed, step-by-step instructions, required parts/materials/tools to bring, safety considerations, and any special client requests..."
                />
              </section>
            </div>
          </div>
        )}

        <DialogFooter className="border-t pt-4 mt-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSaving}>
            Cancel
          </Button>
          <Button type="button" onClick={handleCreate} disabled={isSaving || isLoading}>
            {isSaving ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
            {hasScheduledVisits
              ? activeVisitSlots.length > 1
                ? `Create & Schedule (${activeVisitSlots.length} Visits)`
                : 'Create & Schedule Work Order'
              : 'Create Work Order'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
