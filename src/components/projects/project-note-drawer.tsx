'use client';

import React, { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { LoaderCircle, Save, Trash2 } from 'lucide-react';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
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
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import { buildFileNotePayload } from '@/lib/activity-manager-options';
import { addTask, deleteTask, updateTask, type Project } from '@/services/project-service';
import type { Event as TaskEvent } from '@/types/calendar-types';
import type { Contact } from '@/data/contacts';
import type { Worker } from '@/services/payroll-service';

interface ProjectNoteDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: Project;
  noteToEdit: TaskEvent | null;
  contacts: Contact[];
  workers: Worker[];
  onSaved: () => Promise<void> | void;
}

export function ProjectNoteDrawer({
  open,
  onOpenChange,
  project,
  noteToEdit,
  contacts,
  workers,
  onSaved,
}: ProjectNoteDrawerProps) {
  const { user } = useAuth();
  const { toast } = useToast();

  const defaultContactId = project.contactId || project.clientId || 'none';
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [contactId, setContactId] = useState<string>(defaultContactId);
  const [workerId, setWorkerId] = useState<string>(user?.uid || 'self');
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (noteToEdit) {
      setSubject(noteToEdit.title || '');
      setBody(noteToEdit.description || noteToEdit.notes || '');
      setContactId(noteToEdit.contactId || defaultContactId);
      setWorkerId(noteToEdit.workerId || user?.uid || 'self');
    } else {
      setSubject('');
      setBody('');
      setContactId(defaultContactId);
      setWorkerId(project.projectManagerId || user?.uid || 'self');
    }
  }, [open, noteToEdit, defaultContactId, project.projectManagerId, user?.uid]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || isSaving) return;

    const resolvedContactId = contactId === 'none' ? null : contactId;
    const resolvedWorkerId = workerId === 'self' ? user.uid : workerId;

    const built = buildFileNotePayload({
      subject,
      contactId: resolvedContactId,
      projectId: project.id,
      note: body,
      userId: user.uid,
      workerId: resolvedWorkerId,
    });

    if (!built.ok) {
      toast({ variant: 'destructive', title: 'Check the file note', description: built.error });
      return;
    }

    setIsSaving(true);
    try {
      if (noteToEdit) {
        await updateTask(noteToEdit.id, built.payload);
        toast({ title: 'File note updated' });
      } else {
        await addTask(built.payload);
        toast({ title: 'File note saved', description: `Added to ${project.name}.` });
      }
      await onSaved();
      onOpenChange(false);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Could not save file note',
        description: error?.message || 'Please try again.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!noteToEdit || isSaving) return;
    setIsSaving(true);
    try {
      await deleteTask(noteToEdit.id);
      toast({ title: 'File note deleted' });
      setIsDeleteConfirmOpen(false);
      await onSaved();
      onOpenChange(false);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Could not delete file note',
        description: error?.message || 'Please try again.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const createdTimestamp = noteToEdit?.createdAt
    ? format(
        noteToEdit.createdAt instanceof Date ? noteToEdit.createdAt : new Date(noteToEdit.createdAt),
        "MMM d, yyyy 'at' h:mm a",
      )
    : null;

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="right" className="flex w-full flex-col sm:max-w-lg">
          <SheetHeader className="border-b border-slate-100 dark:border-slate-800 pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-1.5">
                <OgeemoIcon name="user-notes" framed={false} className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <SheetTitle className="truncate text-lg">
                  {noteToEdit ? 'Project file note' : 'Add file note'}
                </SheetTitle>
                <SheetDescription className="truncate text-xs">
                  {createdTimestamp ? `Recorded ${createdTimestamp}` : `Saved to ${project.name} and Activity Manager`}
                </SheetDescription>
              </div>
            </div>
          </SheetHeader>

          <form onSubmit={handleSave} className="flex flex-1 flex-col justify-between overflow-y-auto pt-4">
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="project-note-subject">Subject</Label>
                <Input
                  id="project-note-subject"
                  autoFocus
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g., Site access confirmed"
                  required
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="project-note-author">Recorded by</Label>
                  <Select value={workerId} onValueChange={setWorkerId}>
                    <SelectTrigger id="project-note-author">
                      <SelectValue placeholder="Select team member" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="self">{user?.displayName || user?.email || 'Current user'}</SelectItem>
                      {workers.map((w) => (
                        <SelectItem key={w.id} value={w.id}>
                          {w.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="project-note-contact">Client record</Label>
                  <Select value={contactId} onValueChange={setContactId}>
                    <SelectTrigger id="project-note-contact">
                      <SelectValue placeholder="Optional client link" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Project only</SelectItem>
                      {contacts.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.businessName?.trim() || c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="project-note-body">Note details</Label>
                <Textarea
                  id="project-note-body"
                  rows={8}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Record instructions, confirmations, supplier updates, or field observations..."
                  required
                />
              </div>
            </div>

            <SheetFooter className="mt-6 flex flex-row items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800 pt-4">
              {noteToEdit ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsDeleteConfirmOpen(true)}
                  disabled={isSaving}
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 className="mr-1.5 h-4 w-4" />
                  Delete
                </Button>
              ) : (
                <div />
              )}

              <div className="flex items-center gap-2">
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
                  disabled={isSaving || !subject.trim() || !body.trim()}
                  className="h-10 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white font-semibold shadow-xs"
                >
                  {isSaving ? (
                    <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="mr-2 h-4 w-4" />
                  )}
                  {noteToEdit ? 'Save changes' : 'Save file note'}
                </Button>
              </div>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      <AlertDialog open={isDeleteConfirmOpen} onOpenChange={setIsDeleteConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete file note?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove &ldquo;{noteToEdit?.title}&rdquo; from {project.name} and Activity Manager.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              className="bg-destructive hover:bg-destructive/90"
            >
              Delete note
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
