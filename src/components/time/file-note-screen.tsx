'use client';

import React, { useEffect, useState } from 'react';
import { ChevronLeft, LoaderCircle, Save, Trash2 } from 'lucide-react';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ClientPickerField, ProjectPickerField } from '@/components/time/activity-entity-pickers';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import { type ActivityReferenceData } from '@/hooks/use-activity-reference-data';
import { buildFileNotePayload } from '@/lib/activity-manager-options';
import { addTask, deleteTask, updateTask } from '@/services/project-service';
import { type Event as TaskEvent } from '@/types/calendar-types';

interface FileNoteScreenProps {
  data: ActivityReferenceData;
  eventToEdit?: TaskEvent | null;
  initialContactId?: string | null;
  onBack: () => void;
  onSaved: () => void;
}

export function FileNoteScreen({ data, eventToEdit = null, initialContactId = null, onBack, onSaved }: FileNoteScreenProps) {
  const { user } = useAuth();
  const { toast } = useToast();

  const [subject, setSubject] = useState(eventToEdit?.title || '');
  const [selectedContactId, setSelectedContactId] = useState<string | null>(eventToEdit?.contactId || initialContactId);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(eventToEdit?.projectId || null);
  const [note, setNote] = useState(eventToEdit?.description || '');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (eventToEdit) {
      setSubject(eventToEdit.title || '');
      setSelectedContactId(eventToEdit.contactId || null);
      setSelectedProjectId(eventToEdit.projectId || null);
      setNote(eventToEdit.description || '');
    }
  }, [eventToEdit]);

  const selectedContact = data.contacts.find((c) => c.id === selectedContactId);

  const handleDelete = async () => {
    if (!eventToEdit || isSaving) return;
    setIsSaving(true);
    try {
      await deleteTask(eventToEdit.id);
      await data.reloadEvents();
      toast({ title: 'File Note Deleted' });
      onSaved();
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Failed to delete file note', description: error.message });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || isSaving) return;

    const built = buildFileNotePayload({
      subject,
      contactId: selectedContactId,
      projectId: selectedProjectId,
      note,
      userId: user.uid,
      workerId: user.uid,
    });

    if (!built.ok) {
      toast({ variant: 'destructive', title: 'Check the file note', description: built.error });
      return;
    }

    setIsSaving(true);
    try {
      if (eventToEdit) {
        await updateTask(eventToEdit.id, built.payload);
        toast({ title: 'File Note Updated' });
      } else {
        await addTask(built.payload);
        toast({
          title: 'File Note Saved',
          description: `Saved to ${selectedContact?.name ?? 'client'}'s record.`,
        });
      }
      await data.reloadEvents();
      onSaved();
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Failed to save file note', description: error.message });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
      {/* Contextual back breadcrumb */}
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1 text-sm font-medium text-[#0c6b53] dark:text-emerald-400 transition-opacity hover:opacity-80"
      >
        <ChevronLeft className="h-4 w-4" />
        <span>Back to Activity Manager</span>
      </button>

      {/* Header lockup matching Ogeemo Projects, Create Work, Live Timer & Log Time */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <OgeemoIcon name="user-notes" className="h-10 w-10" framed={false} />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
              {eventToEdit ? 'Edit File Note' : 'Add a File Note'}
            </h1>
            <p className="mt-0.5 text-sm sm:text-base text-slate-500 dark:text-slate-400">
              Keep client preferences, instructions, conversations, and key details on file.
            </p>
          </div>
        </div>

        {selectedContact && (
          <div className="text-sm text-slate-500 dark:text-slate-400">
            <span>Filing under</span>
            <span className="mx-2 text-slate-400" aria-hidden="true">
              ·
            </span>
            <span className="font-semibold text-[#0c6b53] dark:text-emerald-400">
              {selectedContact.name}
            </span>
          </div>
        )}
      </header>

      {/* Main Single-Elevation Form Card */}
      <section className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-7 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <form onSubmit={handleSave} className="space-y-5">
          <div className="space-y-1.5">
            <Label
              htmlFor="file-note-subject"
              className="text-[13px] font-medium text-slate-700 dark:text-slate-200"
            >
              Subject <span className="text-[#0c6b53] dark:text-emerald-400">*</span>
            </Label>
            <Input
              id="file-note-subject"
              placeholder="e.g. Gate access instructions, Billing preference, Call summary..."
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60"
              autoFocus
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <ClientPickerField
              data={data}
              selectedContactId={selectedContactId}
              onSelectContact={(id) => setSelectedContactId(id)}
              required
            />
            <ProjectPickerField
              data={data}
              selectedProjectId={selectedProjectId}
              onSelectProject={setSelectedProjectId}
              optionalLabel
            />
          </div>

          <div className="space-y-1.5">
            <Label
              htmlFor="file-note-body"
              className="text-[13px] font-medium text-slate-700 dark:text-slate-200"
            >
              Note <span className="text-[#0c6b53] dark:text-emerald-400">*</span>
            </Label>
            <Textarea
              id="file-note-body"
              rows={7}
              placeholder="Enter the client details, instructions, preferences, or conversation notes to keep on file..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60 text-sm leading-relaxed resize-y"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 dark:border-slate-800 pt-5">
            <div>
              {eventToEdit ? (
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700 text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-950/40 whitespace-nowrap"
                  onClick={() => void handleDelete()}
                  disabled={isSaving}
                >
                  <Trash2 className="mr-1.5 h-4 w-4" /> Delete note
                </Button>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Saved as a non-billable reference record on the client&apos;s file.
                </p>
              )}
            </div>

            <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={onBack}
                disabled={isSaving}
                className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700 px-5 text-sm font-medium whitespace-nowrap"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSaving}
                className="h-10 rounded-lg bg-[#0c6b53] hover:bg-[#095542] text-white px-6 text-sm font-semibold whitespace-nowrap"
              >
                {isSaving ? (
                  <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Save className="mr-2 h-4 w-4" />
                )}
                {isSaving ? 'Saving...' : eventToEdit ? 'Save changes' : 'Save file note'}
              </Button>
            </div>
          </div>
        </form>
      </section>
    </div>
  );
}
