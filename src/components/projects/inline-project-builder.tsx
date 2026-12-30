'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { format as formatDate } from 'date-fns';
import {
  Calendar as CalendarIcon,
  Check,
  LoaderCircle,
  Pencil,
  Plus,
  Search,
  Settings2,
  Trash2,
  User,
  X,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { getProjectPath } from '@/lib/project-url';
import { CustomCalendar } from '@/components/ui/custom-calendar';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import ContactFormDialog from '@/components/contacts/contact-form-dialog';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import type { ActivityReferenceData } from '@/hooks/use-activity-reference-data';
import { cn } from '@/lib/utils';
import {
  addProject,
  deleteProjectTemplate,
  getProjectById,
  getProjectTemplates,
  updateProject,
  updateProjectTemplate,
  type Project,
  type ProjectStatus,
} from '@/services/project-service';
import type { Contact } from '@/services/contact-service';
import type {
  ProjectImportance,
  ProjectStep,
  ProjectTemplate,
  ProjectUrgency,
} from '@/types/calendar-types';

type ProjectPriorityChoice = 'low' | 'normal' | 'high' | 'urgent';
type ProjectTemplateWithLegacySteps = ProjectTemplate & { steps?: Partial<ProjectStep>[] };

function priorityToProjectFlags(priority: ProjectPriorityChoice): {
  urgency: ProjectUrgency;
  importance: ProjectImportance;
} {
  switch (priority) {
    case 'urgent':
      return { urgency: 'urgent', importance: 'A' };
    case 'high':
      return { urgency: 'important', importance: 'A' };
    case 'low':
      return { urgency: 'optional', importance: 'C' };
    case 'normal':
    default:
      return { urgency: 'important', importance: 'B' };
  }
}

function projectFlagsToPriority(
  urgency?: ProjectUrgency,
  importance?: ProjectImportance,
): ProjectPriorityChoice {
  if (urgency === 'urgent') return 'urgent';
  if (urgency === 'optional') return 'low';
  if (importance === 'A') return 'high';
  return 'normal';
}

function formatContactLabel(contact: Contact): string {
  const business = contact.businessName?.trim();
  const person = contact.name?.trim();
  if (business && person && business.toLowerCase() !== person.toLowerCase()) {
    return `${business} (${person})`;
  }
  return business || person || 'Unnamed contact';
}

export interface InlineProjectBuilderInitialValues {
  name?: string;
  description?: string;
  contactId?: string | null;
  projectManagerId?: string | null;
  startDate?: Date;
  endDate?: Date;
  location?: string;
}

interface InlineProjectBuilderProps {
  data: ActivityReferenceData;
  projectToEditId?: string | null;
  initialValues?: InlineProjectBuilderInitialValues;
  onCancel: () => void;
  onCreated?: (project: Project) => void;
  onUpdated?: (projectId: string) => void;
}

export function InlineProjectBuilder({
  data,
  projectToEditId = null,
  initialValues,
  onCancel,
  onCreated,
  onUpdated,
}: InlineProjectBuilderProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const router = useRouter();

  const [projectName, setProjectName] = useState(initialValues?.name || '');
  const [description, setDescription] = useState(initialValues?.description || '');
  const [selectedContactId, setSelectedContactId] = useState<string | null>(
    initialValues?.contactId ?? null,
  );
  const [projectManagerId, setProjectManagerId] = useState<string | null>(
    initialValues?.projectManagerId ?? null,
  );
  const [startDate, setStartDate] = useState<Date | undefined>(initialValues?.startDate);
  const [endDate, setEndDate] = useState<Date | undefined>(initialValues?.endDate);
  const [priority, setPriority] = useState<ProjectPriorityChoice>('normal');
  const [status, setStatus] = useState<ProjectStatus>('planning');
  const [location, setLocation] = useState(initialValues?.location || '');

  const [templates, setTemplates] = useState<ProjectTemplate[]>([]);
  const [isLoadingTemplates, setIsLoadingTemplates] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('blank');
  const [lastTemplateAppliedName, setLastTemplateAppliedName] = useState<string | null>(null);
  const [isLoadingExistingProject, setIsLoadingExistingProject] = useState(Boolean(projectToEditId));

  // Popover & dialog state
  const [isCustomerOpen, setIsCustomerOpen] = useState(false);
  const [isLeadOpen, setIsLeadOpen] = useState(false);
  const [isStartOpen, setIsStartOpen] = useState(false);
  const [isEndOpen, setIsEndOpen] = useState(false);
  const [isContactFormOpen, setIsContactFormOpen] = useState(false);

  // Template management dialogs
  const [isManageTemplatesOpen, setIsManageTemplatesOpen] = useState(false);
  const [templateToEdit, setTemplateToEdit] = useState<ProjectTemplate | null>(null);
  const [editTemplateName, setEditTemplateName] = useState('');
  const [editTemplateDescription, setEditTemplateDescription] = useState('');
  const [templateToDelete, setTemplateToDelete] = useState<ProjectTemplate | null>(null);
  const [isSavingTemplate, setIsSavingTemplate] = useState(false);

  const [isSaving, setIsSaving] = useState(false);

  const loadTemplates = useCallback(async () => {
    if (!user) return;
    setIsLoadingTemplates(true);
    try {
      const fetched = await getProjectTemplates(user.uid).catch(() => []);
      setTemplates(fetched);
    } finally {
      setIsLoadingTemplates(false);
    }
  }, [user]);

  useEffect(() => {
    void loadTemplates();
  }, [loadTemplates]);

  useEffect(() => {
    if (!projectToEditId || !user) {
      setIsLoadingExistingProject(false);
      return;
    }
    let active = true;
    setIsLoadingExistingProject(true);
    getProjectById(projectToEditId)
      .then((existing) => {
        if (!active || !existing) return;
        setProjectName(existing.name || '');
        setDescription(existing.description || '');
        setSelectedContactId(existing.contactId || existing.clientId || null);
        setProjectManagerId(existing.projectManagerId || null);
        setStartDate(existing.startDate ? new Date(existing.startDate) : undefined);
        setEndDate(existing.endDate ? new Date(existing.endDate) : undefined);
        setStatus(existing.status || 'planning');
        setPriority(projectFlagsToPriority(existing.urgency, existing.importance));
        setLocation(existing.location || '');
      })
      .catch(() => {
        if (active) {
          toast({ variant: 'destructive', title: 'Error', description: 'Failed to load project details.' });
        }
      })
      .finally(() => {
        if (active) setIsLoadingExistingProject(false);
      });
    return () => {
      active = false;
    };
  }, [projectToEditId, user, toast]);

  const selectedContact = useMemo(
    () => data.contacts.find((c) => c.id === selectedContactId) || null,
    [data.contacts, selectedContactId],
  );

  const employeeOptions = useMemo(() => {
    const items: Array<{ id: string; name: string }> = [];
    const seen = new Set<string>();
    for (const w of data.workers) {
      if (!w.id || seen.has(w.id)) continue;
      seen.add(w.id);
      items.push({ id: w.id, name: w.name });
    }
    if (user?.uid && !seen.has(user.uid)) {
      items.unshift({ id: user.uid, name: user.displayName || 'Me (Admin)' });
    }
    return items;
  }, [data.workers, user]);

  const selectedLead = useMemo(
    () => employeeOptions.find((e) => e.id === projectManagerId) || null,
    [employeeOptions, projectManagerId],
  );

  const selectedTemplate = useMemo(
    () => (selectedTemplateId !== 'blank' ? templates.find((t) => t.id === selectedTemplateId) || null : null),
    [templates, selectedTemplateId],
  );

  const selectedTemplateStepsCount = useMemo(() => {
    if (!selectedTemplate) return 0;
    const legacySteps = (selectedTemplate as ProjectTemplateWithLegacySteps).steps;
    return Array.isArray(legacySteps) ? legacySteps.length : 0;
  }, [selectedTemplate]);

  const handleSelectStartFrom = (value: string) => {
    setSelectedTemplateId(value);
    if (value === 'blank') {
      if (lastTemplateAppliedName && projectName === lastTemplateAppliedName) {
        setProjectName('');
      }
      setLastTemplateAppliedName(null);
      return;
    }
    const found = templates.find((t) => t.id === value);
    if (!found) return;
    if (!projectName.trim() || projectName === lastTemplateAppliedName) {
      setProjectName(found.name);
      setLastTemplateAppliedName(found.name);
    }
    if (!description.trim() || lastTemplateAppliedName) {
      setDescription(found.description || '');
    }
  };

  const handleContactSave = (savedContact: Contact, isEditing: boolean) => {
    if (isEditing) {
      data.setContacts((prev) => prev.map((c) => (c.id === savedContact.id ? savedContact : c)));
    } else {
      data.setContacts((prev) => [...prev, savedContact]);
    }
    setSelectedContactId(savedContact.id);
    setIsContactFormOpen(false);
  };

  const handleOpenEditTemplate = (template: ProjectTemplate) => {
    setTemplateToEdit(template);
    setEditTemplateName(template.name);
    setEditTemplateDescription(template.description || '');
  };

  const handleSaveTemplateEdit = async () => {
    if (!user || !templateToEdit || !editTemplateName.trim() || isSavingTemplate) return;
    setIsSavingTemplate(true);
    try {
      const updatedFields = {
        name: editTemplateName.trim(),
        description: editTemplateDescription.trim(),
      };
      await updateProjectTemplate(templateToEdit.id, updatedFields);
      setTemplates((prev) =>
        prev.map((t) => (t.id === templateToEdit.id ? { ...t, ...updatedFields } : t)),
      );
      toast({ title: 'Template updated' });
      setTemplateToEdit(null);
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Update failed', description: error?.message || 'Could not update template.' });
    } finally {
      setIsSavingTemplate(false);
    }
  };

  const handleConfirmDeleteTemplate = async () => {
    if (!templateToDelete) return;
    try {
      await deleteProjectTemplate(templateToDelete.id);
      setTemplates((prev) => prev.filter((t) => t.id !== templateToDelete.id));
      if (selectedTemplateId === templateToDelete.id) {
        setSelectedTemplateId('blank');
        setLastTemplateAppliedName(null);
      }
      toast({ title: 'Template deleted' });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Delete failed', description: error?.message || 'Could not delete template.' });
    } finally {
      setTemplateToDelete(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || isSaving) return;

    const cleanName = projectName.trim();
    if (!cleanName) {
      toast({
        variant: 'destructive',
        title: 'Project name is required',
        description: 'Enter a name for this project before saving.',
      });
      return;
    }

    if (startDate && endDate && endDate < startDate) {
      toast({
        variant: 'destructive',
        title: 'Check project dates',
        description: 'Target completion date cannot be earlier than the start date.',
      });
      return;
    }

    const { urgency, importance } = priorityToProjectFlags(priority);
    setIsSaving(true);
    try {
      if (projectToEditId) {
        await updateProject(projectToEditId, {
          name: cleanName,
          description: description.trim(),
          contactId: selectedContactId,
          clientId: selectedContactId,
          projectManagerId: projectManagerId,
          startDate: startDate ?? null,
          endDate: endDate ?? null,
          status,
          urgency,
          importance,
          location: location.trim(),
        });
        toast({ title: 'Project updated', description: `"${cleanName}" has been saved.` });
        if (onUpdated) {
          onUpdated(projectToEditId);
        } else {
          router.push(`/projects/${projectToEditId}`);
        }
        return;
      }

      const templateSteps =
        (selectedTemplate as ProjectTemplateWithLegacySteps | null)?.steps || [];

      const newProject = await addProject({
        name: cleanName,
        description: description.trim(),
        status,
        urgency,
        importance,
        userId: user.uid,
        createdAt: new Date(),
        contactId: selectedContactId,
        clientId: selectedContactId,
        projectManagerId: projectManagerId,
        startDate: startDate ?? null,
        endDate: endDate ?? null,
        location: location.trim(),
        steps: templateSteps,
      });

      toast({ title: 'Project created', description: `Opening workspace for "${cleanName}".` });
      if (onCreated) {
        onCreated(newProject);
      } else {
        router.push(getProjectPath(newProject));
      }
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Could not save project',
        description: error?.message || 'Please try again.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoadingExistingProject) {
    return (
      <div className="flex items-center justify-center py-16">
        <LoaderCircle className="h-7 w-7 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <>
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Row 1: Project name * + Start from */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className={cn('space-y-1.5', projectToEditId ? 'lg:col-span-12' : 'lg:col-span-8')}>
            <Label htmlFor="project-builder-name" className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
              Project name <span className="text-primary">*</span>
            </Label>
            <Input
              id="project-builder-name"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="Enter a project name"
              className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60"
              autoFocus
            />
          </div>

          {!projectToEditId && (
            <div className="space-y-1.5 lg:col-span-4">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="project-start-from" className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
                  Start from
                </Label>
                <button
                  type="button"
                  onClick={() => setIsManageTemplatesOpen(true)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0c6b53] dark:text-emerald-400 hover:underline whitespace-nowrap"
                >
                  <Settings2 className="h-3 w-3" />
                  Manage templates{templates.length > 0 ? ` (${templates.length})` : ''}
                </button>
              </div>
              <Select value={selectedTemplateId} onValueChange={handleSelectStartFrom}>
                <SelectTrigger
                  id="project-start-from"
                  className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60"
                >
                  <SelectValue placeholder="Blank project" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="blank">Blank project</SelectItem>
                  {templates.map((tpl) => (
                    <SelectItem key={tpl.id} value={tpl.id}>
                      {tpl.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedTemplate && selectedTemplateStepsCount > 0 && (
                <p className="text-xs text-primary tabular-nums">
                  Includes {selectedTemplateStepsCount} saved template {selectedTemplateStepsCount === 1 ? 'step' : 'steps'}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Row 2: Description (optional) */}
        <div className="space-y-1.5">
          <Label htmlFor="project-builder-description" className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
            Description <span className="font-normal text-slate-400 dark:text-slate-500">(optional)</span>
          </Label>
          <Textarea
            id="project-builder-description"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe the project or expected outcome"
            className="rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60 resize-y"
          />
        </div>

        {/* Row 3: Customer (optional) + Project lead (optional) */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {/* Customer picker */}
          <div className="space-y-1.5">
            <Label className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
              Customer <span className="font-normal text-slate-400 dark:text-slate-500">(optional)</span>
            </Label>
            <Popover open={isCustomerOpen} onOpenChange={setIsCustomerOpen}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  role="combobox"
                  aria-expanded={isCustomerOpen}
                  className="h-10 w-full justify-start gap-2.5 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60 px-3 font-normal hover:bg-slate-50 dark:hover:bg-slate-900"
                >
                  <Search className="h-4 w-4 shrink-0 text-primary/80" />
                  <span className={cn('truncate', selectedContact ? 'text-slate-900 dark:text-slate-100' : 'text-slate-400 dark:text-slate-500')}>
                    {selectedContact ? formatContactLabel(selectedContact) : 'Search customers...'}
                  </span>
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-[260px] p-0" align="start">
                <Command>
                  <CommandInput placeholder="Search customers..." />
                  <CommandList>
                    <CommandEmpty>No customer found.</CommandEmpty>
                    <CommandGroup>
                      {data.contacts.map((c) => {
                        const label = formatContactLabel(c);
                        return (
                          <CommandItem
                            key={c.id}
                            value={`${label} ${c.email || ''} ${c.id}`}
                            onSelect={() => {
                              setSelectedContactId(c.id);
                              setIsCustomerOpen(false);
                            }}
                          >
                            <Check className={cn('mr-2 h-4 w-4 text-primary', selectedContactId === c.id ? 'opacity-100' : 'opacity-0')} />
                            <User className="mr-2 h-3.5 w-3.5 text-slate-400" />
                            <span className="truncate">{label}</span>
                          </CommandItem>
                        );
                      })}
                      {selectedContactId && (
                        <CommandItem
                          onSelect={() => {
                            setSelectedContactId(null);
                            setIsCustomerOpen(false);
                          }}
                        >
                          <X className="mr-2 h-4 w-4 text-slate-400" /> Clear customer
                        </CommandItem>
                      )}
                      <CommandItem
                        onSelect={() => {
                          setIsCustomerOpen(false);
                          setIsContactFormOpen(true);
                        }}
                        className="text-primary font-medium"
                      >
                        <Plus className="mr-2 h-4 w-4" /> Add new contact…
                      </CommandItem>
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          </div>

          {/* Project lead picker */}
          <div className="space-y-1.5">
            <Label className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
              Project lead <span className="font-normal text-slate-400 dark:text-slate-500">(optional)</span>
            </Label>
            <Popover open={isLeadOpen} onOpenChange={setIsLeadOpen}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  role="combobox"
                  aria-expanded={isLeadOpen}
                  className="h-10 w-full justify-start gap-2.5 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60 px-3 font-normal hover:bg-slate-50 dark:hover:bg-slate-900"
                >
                  <Search className="h-4 w-4 shrink-0 text-primary/80" />
                  <span className={cn('truncate', selectedLead ? 'text-slate-900 dark:text-slate-100' : 'text-slate-400 dark:text-slate-500')}>
                    {selectedLead ? selectedLead.name : 'Search employees...'}
                  </span>
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-[260px] p-0" align="start">
                <Command>
                  <CommandInput placeholder="Search employees..." />
                  <CommandList>
                    <CommandEmpty>No employee found.</CommandEmpty>
                    <CommandGroup>
                      {employeeOptions.map((emp) => (
                        <CommandItem
                          key={emp.id}
                          value={`${emp.name} ${emp.id}`}
                          onSelect={() => {
                            setProjectManagerId(emp.id);
                            setIsLeadOpen(false);
                          }}
                        >
                          <Check className={cn('mr-2 h-4 w-4 text-primary', projectManagerId === emp.id ? 'opacity-100' : 'opacity-0')} />
                          <span className="truncate">{emp.name}</span>
                        </CommandItem>
                      ))}
                      {projectManagerId && (
                        <CommandItem
                          onSelect={() => {
                            setProjectManagerId(null);
                            setIsLeadOpen(false);
                          }}
                        >
                          <X className="mr-2 h-4 w-4 text-slate-400" /> Clear project lead
                        </CommandItem>
                      )}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          </div>
        </div>

        {/* Row 4: Start date (optional) + Target completion (optional) */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
              Start date <span className="font-normal text-slate-400 dark:text-slate-500">(optional)</span>
            </Label>
            <div className="relative flex items-center">
              <Popover open={isStartOpen} onOpenChange={setIsStartOpen}>
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-10 w-full justify-between rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60 px-3 font-normal hover:bg-slate-50 dark:hover:bg-slate-900"
                  >
                    <span className={cn('tabular-nums', startDate ? 'text-slate-900 dark:text-slate-100' : 'text-slate-400 dark:text-slate-500')}>
                      {startDate ? formatDate(startDate, 'MMM d, yyyy') : 'Select date'}
                    </span>
                    <CalendarIcon className="h-4 w-4 shrink-0 text-primary/80" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <CustomCalendar
                    mode="single"
                    selected={startDate}
                    onSelect={(d) => {
                      setStartDate(d);
                      if (d && endDate && endDate < d) setEndDate(d);
                      setIsStartOpen(false);
                    }}
                    initialFocus
                  />
                  {startDate && (
                    <div className="border-t p-2 flex justify-end">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs text-slate-500"
                        onClick={() => {
                          setStartDate(undefined);
                          setIsStartOpen(false);
                        }}
                      >
                        Clear date
                      </Button>
                    </div>
                  )}
                </PopoverContent>
              </Popover>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
              Target completion <span className="font-normal text-slate-400 dark:text-slate-500">(optional)</span>
            </Label>
            <Popover open={isEndOpen} onOpenChange={setIsEndOpen}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 w-full justify-between rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60 px-3 font-normal hover:bg-slate-50 dark:hover:bg-slate-900"
                >
                  <span className={cn('tabular-nums', endDate ? 'text-slate-900 dark:text-slate-100' : 'text-slate-400 dark:text-slate-500')}>
                    {endDate ? formatDate(endDate, 'MMM d, yyyy') : 'Select date'}
                  </span>
                  <CalendarIcon className="h-4 w-4 shrink-0 text-primary/80" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <CustomCalendar
                  mode="single"
                  selected={endDate}
                  onSelect={(d) => {
                    setEndDate(d);
                    setIsEndOpen(false);
                  }}
                  initialFocus
                />
                {endDate && (
                  <div className="border-t p-2 flex justify-end">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs text-slate-500"
                      onClick={() => {
                        setEndDate(undefined);
                        setIsEndOpen(false);
                      }}
                    >
                      Clear date
                    </Button>
                  </div>
                )}
              </PopoverContent>
            </Popover>
          </div>
        </div>

        {/* Row 5: Priority + Status + Location (optional) */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="space-y-1.5 lg:col-span-3">
            <Label htmlFor="project-builder-priority" className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
              Priority
            </Label>
            <Select value={priority} onValueChange={(v) => setPriority(v as ProjectPriorityChoice)}>
              <SelectTrigger
                id="project-builder-priority"
                className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="low">Low</SelectItem>
                <SelectItem value="normal">Normal</SelectItem>
                <SelectItem value="high">High</SelectItem>
                <SelectItem value="urgent">Urgent</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5 lg:col-span-3">
            <Label htmlFor="project-builder-status" className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
              Status
            </Label>
            <Select value={status} onValueChange={(v) => setStatus(v as ProjectStatus)}>
              <SelectTrigger
                id="project-builder-status"
                className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="planning">Planning</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="on-hold">On Hold</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5 lg:col-span-6">
            <Label htmlFor="project-builder-location" className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
              Location <span className="font-normal text-slate-400 dark:text-slate-500">(optional)</span>
            </Label>
            <Input
              id="project-builder-location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Enter a project location"
              className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60"
            />
          </div>
        </div>

        {/* Footer bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 dark:border-slate-800 pt-5 mt-2">
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
            <span>* Required field</span>
            <span>{projectToEditId ? 'Saves directly to Project Workspace' : 'Opens the Project Workspace'}</span>
          </div>

          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              disabled={isSaving}
              className="h-10 rounded-xl border-slate-200/90 dark:border-slate-700 px-5 text-sm font-medium whitespace-nowrap"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSaving}
              className="h-10 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-6 text-sm font-semibold shadow-xs whitespace-nowrap"
            >
              {isSaving && <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />}
              {projectToEditId ? 'Save changes' : 'Create a Project'}
            </Button>
          </div>
        </div>
      </form>

      {/* Inline Add New Contact modal (preserves quick-create contact from /projects/create) */}
      <ContactFormDialog
        isOpen={isContactFormOpen}
        onOpenChange={setIsContactFormOpen}
        contactToEdit={null}
        folders={data.contactFolders}
        onFoldersChange={data.setContactFolders}
        onSave={handleContactSave}
        companies={data.companies}
        onCompaniesChange={data.setCompanies}
        customIndustries={data.customIndustries}
        onCustomIndustriesChange={data.setCustomIndustries}
      />

      {/* Manage Project Templates dialog (preserves Edit & Delete template capabilities) */}
      <Dialog open={isManageTemplatesOpen} onOpenChange={setIsManageTemplatesOpen}>
        <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Manage project templates</DialogTitle>
            <DialogDescription>
              Edit or remove saved project templates. You can save any project as a template from the Project List menu.
            </DialogDescription>
          </DialogHeader>
          <div className="py-2 space-y-2">
            {isLoadingTemplates ? (
              <div className="flex justify-center py-8">
                <LoaderCircle className="h-6 w-6 animate-spin text-primary" />
              </div>
            ) : templates.length === 0 ? (
              <p className="rounded-xl border border-slate-200/80 dark:border-slate-800 px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No project templates saved yet.
              </p>
            ) : (
              templates.map((tpl) => {
                const stepsCount = Array.isArray((tpl as ProjectTemplateWithLegacySteps).steps)
                  ? ((tpl as ProjectTemplateWithLegacySteps).steps?.length ?? 0)
                  : 0;
                return (
                  <div
                    key={tpl.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/85 dark:border-slate-800 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {tpl.name}
                      </p>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {tpl.description?.trim() ? `${tpl.description.trim()} · ` : ''}
                        {stepsCount} {stepsCount === 1 ? 'step' : 'steps'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 px-2.5 text-xs"
                        onClick={() => handleOpenEditTemplate(tpl)}
                      >
                        <Pencil className="mr-1 h-3.5 w-3.5" /> Edit
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        onClick={() => setTemplateToDelete(tpl)}
                        aria-label={`Delete template ${tpl.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setIsManageTemplatesOpen(false)}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Template modal */}
      <Dialog open={Boolean(templateToEdit)} onOpenChange={(open) => { if (!open) setTemplateToEdit(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit template</DialogTitle>
          </DialogHeader>
          <div className="py-2 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="edit-tpl-name">Template name</Label>
              <Input
                id="edit-tpl-name"
                value={editTemplateName}
                onChange={(e) => setEditTemplateName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-tpl-description">Description</Label>
              <Textarea
                id="edit-tpl-description"
                rows={3}
                value={editTemplateDescription}
                onChange={(e) => setEditTemplateDescription(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setTemplateToEdit(null)} disabled={isSavingTemplate}>
              Cancel
            </Button>
            <Button type="button" onClick={handleSaveTemplateEdit} disabled={isSavingTemplate || !editTemplateName.trim()}>
              {isSavingTemplate && <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />}
              Save changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Template confirmation */}
      <AlertDialog open={Boolean(templateToDelete)} onOpenChange={(open) => { if (!open) setTemplateToDelete(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete template?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the template &ldquo;{templateToDelete?.name}&rdquo;. Existing projects created from it will not be affected.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDeleteTemplate} className="bg-destructive hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
