'use client';

import React, { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { LoaderCircle, Save } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { updateProject, type Project, type ProjectStatus } from '@/services/project-service';
import type { Contact } from '@/data/contacts';
import type { Worker } from '@/services/payroll-service';
import type { ProjectImportance, ProjectUrgency } from '@/types/calendar-types';

interface EditProjectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: Project;
  contacts: Contact[];
  workers: Worker[];
  onSaved: (updated: Project) => void;
}

function toInputDateValue(value?: Date | string | null): string {
  if (!value) return '';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return format(d, 'yyyy-MM-dd');
}

function fromInputDateValue(value: string): Date | null {
  if (!value.trim()) return null;
  const [y, m, d] = value.split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d, 12, 0, 0);
}

export function EditProjectDialog({
  open,
  onOpenChange,
  project,
  contacts,
  workers,
  onSaved,
}: EditProjectDialogProps) {
  const { toast } = useToast();
  const [name, setName] = useState(project.name || '');
  const [description, setDescription] = useState(project.description || '');
  const [contactId, setContactId] = useState<string>(project.contactId || project.clientId || 'none');
  const [projectManagerId, setProjectManagerId] = useState<string>(project.projectManagerId || 'none');
  const [status, setStatus] = useState<ProjectStatus>(project.status || 'active');
  const [startDate, setStartDate] = useState(toInputDateValue(project.startDate));
  const [endDate, setEndDate] = useState(toInputDateValue(project.endDate));
  const [importance, setImportance] = useState<ProjectImportance>(project.importance || 'B');
  const [urgency, setUrgency] = useState<ProjectUrgency>(project.urgency || 'important');
  const [projectValue, setProjectValue] = useState(
    project.projectValue != null && !Number.isNaN(project.projectValue) ? String(project.projectValue) : '',
  );
  const [location, setLocation] = useState(project.location || '');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(project.name || '');
    setDescription(project.description || '');
    setContactId(project.contactId || project.clientId || 'none');
    setProjectManagerId(project.projectManagerId || 'none');
    setStatus(project.status || 'active');
    setStartDate(toInputDateValue(project.startDate));
    setEndDate(toInputDateValue(project.endDate));
    setImportance(project.importance || 'B');
    setUrgency(project.urgency || 'important');
    setProjectValue(
      project.projectValue != null && !Number.isNaN(project.projectValue) ? String(project.projectValue) : '',
    );
    setLocation(project.location || '');
  }, [open, project]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      toast({ variant: 'destructive', title: 'Project name is required' });
      return;
    }

    const parsedStart = fromInputDateValue(startDate);
    const parsedEnd = fromInputDateValue(endDate);
    if (parsedStart && parsedEnd && parsedEnd < parsedStart) {
      toast({
        variant: 'destructive',
        title: 'Check project dates',
        description: 'Target completion date cannot be earlier than the start date.',
      });
      return;
    }

    const parsedValue = projectValue.trim() === '' ? null : Number(projectValue);
    if (parsedValue !== null && Number.isNaN(parsedValue)) {
      toast({ variant: 'destructive', title: 'Enter a valid numeric project value.' });
      return;
    }

    const resolvedContactId = contactId === 'none' ? null : contactId;
    const resolvedManagerId = projectManagerId === 'none' ? null : projectManagerId;

    setIsSaving(true);
    try {
      const updates: Partial<Omit<Project, 'id' | 'userId'>> = {
        name: cleanName,
        description: description.trim(),
        contactId: resolvedContactId,
        clientId: resolvedContactId,
        projectManagerId: resolvedManagerId,
        status,
        startDate: parsedStart,
        endDate: parsedEnd,
        importance,
        urgency,
        projectValue: parsedValue,
        location: location.trim(),
      };
      await updateProject(project.id, updates);
      onSaved({ ...project, ...updates });
      toast({ title: 'Project updated', description: `"${cleanName}" details have been saved.` });
      onOpenChange(false);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Could not update project',
        description: error?.message || 'Please try again.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border-slate-200/85 dark:border-slate-800">
        <DialogHeader className="border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <OgeemoIcon name="projects" framed={false} className="h-8 w-8" />
            </div>
            <div>
              <DialogTitle className="font-headline text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                Edit project
              </DialogTitle>
              <DialogDescription className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Update project details, lead, schedule dates, and status.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-1">
          <div className="space-y-1.5">
            <Label htmlFor="edit-project-name">Project name</Label>
            <Input
              id="edit-project-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Winter maintenance mobilization"
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="edit-project-client">Client / Contact</Label>
              <Select value={contactId} onValueChange={setContactId}>
                <SelectTrigger id="edit-project-client">
                  <SelectValue placeholder="Select a client" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No client assigned</SelectItem>
                  {contacts.map((contact) => {
                    const label = contact.businessName?.trim()
                      ? contact.name?.trim() && contact.name.toLowerCase() !== contact.businessName.toLowerCase()
                        ? `${contact.businessName} (${contact.name})`
                        : contact.businessName
                      : contact.name;
                    return (
                      <SelectItem key={contact.id} value={contact.id}>
                        {label}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-project-lead">Project lead</Label>
              <Select value={projectManagerId} onValueChange={setProjectManagerId}>
                <SelectTrigger id="edit-project-lead">
                  <SelectValue placeholder="Assign project lead" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Unassigned</SelectItem>
                  {workers.map((worker) => (
                    <SelectItem key={worker.id} value={worker.id}>
                      {worker.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="edit-project-start">Start date</Label>
              <Input
                id="edit-project-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-project-end">Target completion</Label>
              <Input
                id="edit-project-end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-project-status">Status</Label>
              <Select value={status} onValueChange={(v) => setStatus(v as ProjectStatus)}>
                <SelectTrigger id="edit-project-status">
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
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="edit-project-importance">Importance</Label>
              <Select value={importance} onValueChange={(v) => setImportance(v as ProjectImportance)}>
                <SelectTrigger id="edit-project-importance">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="A">A — High</SelectItem>
                  <SelectItem value="B">B — Standard</SelectItem>
                  <SelectItem value="C">C — Low</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-project-urgency">Urgency</Label>
              <Select value={urgency} onValueChange={(v) => setUrgency(v as ProjectUrgency)}>
                <SelectTrigger id="edit-project-urgency">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="urgent">Urgent</SelectItem>
                  <SelectItem value="important">Important</SelectItem>
                  <SelectItem value="optional">Optional</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-project-value">Project value ($)</Label>
              <Input
                id="edit-project-value"
                type="number"
                step="0.01"
                min="0"
                value={projectValue}
                onChange={(e) => setProjectValue(e.target.value)}
                placeholder="0.00"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-project-location">Location</Label>
            <Input
              id="edit-project-location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Enter a project location"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-project-description">Description</Label>
            <Textarea
              id="edit-project-description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Scope, key deliverables, and operational details..."
            />
          </div>

          <DialogFooter className="border-t border-slate-100 dark:border-slate-800 pt-4">
            <Button type="button" variant="outline" className="h-10 rounded-xl border-slate-200/90 dark:border-slate-700" onClick={() => onOpenChange(false)} disabled={isSaving}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSaving} className="h-10 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white font-semibold shadow-xs">
              {isSaving ? (
                <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-2 h-4 w-4" />
              )}
              Save changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
