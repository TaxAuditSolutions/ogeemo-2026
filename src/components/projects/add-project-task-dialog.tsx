'use client';

import React, { useEffect, useState } from 'react';
import { LoaderCircle, Plus } from 'lucide-react';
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
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { addTask, type Project } from '@/services/project-service';
import type { Worker } from '@/services/payroll-service';
import type { ProjectImportance } from '@/types/calendar-types';

interface AddProjectTaskDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: Project;
  workers: Worker[];
  nextPosition: number;
  defaultPhaseId?: string | null;
  onCreated: () => Promise<void> | void;
}

function parseLocalDate(dateStr: string, timeStr?: string): Date | null {
  if (!dateStr.trim()) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return null;
  if (timeStr && timeStr.includes(':')) {
    const [hh, mm] = timeStr.split(':').map(Number);
    return new Date(y, m - 1, d, Number.isFinite(hh) ? hh : 9, Number.isFinite(mm) ? mm : 0, 0);
  }
  return new Date(y, m - 1, d, 12, 0, 0);
}

export function AddProjectTaskDialog({
  open,
  onOpenChange,
  project,
  workers,
  nextPosition,
  defaultPhaseId,
  onCreated,
}: AddProjectTaskDialogProps) {
  const { user } = useAuth();
  const { toast } = useToast();

  const phases = project.phases || [];

  const [title, setTitle] = useState('');
  const [workerId, setWorkerId] = useState<string>(project.projectManagerId || 'none');
  const [phaseId, setPhaseId] = useState<string>(defaultPhaseId || phases[0]?.id || 'none');
  const [priority, setPriority] = useState<ProjectImportance>('B');
  const [dueDate, setDueDate] = useState('');
  const [scheduleDate, setScheduleDate] = useState('');
  const [scheduleTime, setScheduleTime] = useState('09:00');
  const [description, setDescription] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle('');
    setWorkerId(project.projectManagerId || 'none');
    setPhaseId(defaultPhaseId || (project.phases && project.phases[0]?.id) || 'none');
    setPriority('B');
    setDueDate('');
    setScheduleDate('');
    setScheduleTime('09:00');
    setDescription('');
  }, [open, project.projectManagerId, project.phases, defaultPhaseId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      toast({ variant: 'destructive', title: 'Task title is required' });
      return;
    }
    if (!user?.uid) {
      toast({ variant: 'destructive', title: 'Please sign in to add a task' });
      return;
    }

    const parsedDue = parseLocalDate(dueDate);
    const parsedStart = parseLocalDate(scheduleDate, scheduleTime);
    const parsedEnd = parsedStart ? new Date(parsedStart.getTime() + 2 * 60 * 60 * 1000) : undefined;

    setIsSaving(true);
    try {
      await addTask({
        title: cleanTitle,
        description: description.trim(),
        status: 'todo',
        position: nextPosition,
        projectId: project.id,
        phaseId: phaseId === 'none' ? null : phaseId,
        contactId: project.contactId || project.clientId || null,
        workerId: workerId === 'none' ? null : workerId,
        userId: user.uid,
        dueDate: parsedDue,
        start: parsedStart ?? undefined,
        end: parsedEnd,
        isScheduled: Boolean(parsedStart),
        isTodoItem: true,
        importance: priority,
        urgency: priority === 'A' ? 'urgent' : priority === 'C' ? 'optional' : 'important',
        activityType: 'task',
      });

      toast({
        title: 'Task added',
        description: `"${cleanTitle}" has been added to ${project.name}.`,
      });
      await onCreated();
      onOpenChange(false);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Could not add task',
        description: error?.message || 'Please try again.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg rounded-2xl border-slate-200/85 dark:border-slate-800">
        <DialogHeader className="border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <OgeemoIcon name="to-do-list" framed={false} className="h-8 w-8" />
            </div>
            <div className="min-w-0">
              <DialogTitle className="font-headline text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                Add task
              </DialogTitle>
              <DialogDescription className="truncate text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Create a new task for {project.name} and optionally assign or schedule it.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-1">
          <div className="space-y-1.5">
            <Label htmlFor="quick-task-title">Task title</Label>
            <Input
              id="quick-task-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Confirm equipment readiness"
              autoFocus
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="quick-task-assignee">Assigned to</Label>
              <Select value={workerId} onValueChange={setWorkerId}>
                <SelectTrigger id="quick-task-assignee">
                  <SelectValue placeholder="Unassigned" />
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

            <div className="space-y-1.5">
              <Label htmlFor="quick-task-priority">Priority</Label>
              <Select value={priority} onValueChange={(v) => setPriority(v as ProjectImportance)}>
                <SelectTrigger id="quick-task-priority">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="A">High</SelectItem>
                  <SelectItem value="B">Normal</SelectItem>
                  <SelectItem value="C">Low</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {phases.length > 0 && (
              <div className="space-y-1.5">
                <Label htmlFor="quick-task-phase">Phase</Label>
                <Select value={phaseId} onValueChange={setPhaseId}>
                  <SelectTrigger id="quick-task-phase">
                    <SelectValue placeholder="No phase" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">General tasks</SelectItem>
                    {phases
                      .slice()
                      .sort((a, b) => a.order - b.order)
                      .map((phase) => (
                        <SelectItem key={phase.id} value={phase.id}>
                          {phase.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className={phases.length > 0 ? 'space-y-1.5' : 'space-y-1.5 sm:col-span-2'}>
              <Label htmlFor="quick-task-due">Due date</Label>
              <Input
                id="quick-task-due"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="quick-task-schedule-date">Scheduled date (optional)</Label>
              <Input
                id="quick-task-schedule-date"
                type="date"
                value={scheduleDate}
                onChange={(e) => setScheduleDate(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="quick-task-schedule-time">Start time</Label>
              <Input
                id="quick-task-schedule-time"
                type="time"
                value={scheduleTime}
                onChange={(e) => setScheduleTime(e.target.value)}
                disabled={!scheduleDate}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="quick-task-notes">Notes (optional)</Label>
            <Textarea
              id="quick-task-notes"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add instructions or context for this task..."
            />
          </div>

          <DialogFooter className="border-t border-slate-100 dark:border-slate-800 pt-4">
            <Button
              type="button"
              variant="outline"
              className="h-10 rounded-xl border-slate-200/90 dark:border-slate-700"
              onClick={() => onOpenChange(false)}
              disabled={isSaving}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSaving}
              className="h-10 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white font-semibold shadow-xs"
            >
              {isSaving ? (
                <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Plus className="mr-1.5 h-4 w-4" />
              )}
              Add task
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
