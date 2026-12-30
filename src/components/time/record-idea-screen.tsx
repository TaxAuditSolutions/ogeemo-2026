'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ExternalLink } from 'lucide-react';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/context/auth-context';
import { addIdea } from '@/core/ideas-service';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { type Idea } from '@/types/calendar-types';

interface RecordIdeaScreenProps {
  onBack: () => void;
  onSaved: () => void;
}

const IDEA_STATUS_OPTIONS: { value: Idea['status']; label: string; description: string }[] = [
  { value: 'Maybe', label: 'Explore (Maybe)', description: 'Keep on the board to review and flesh out later.' },
  { value: 'Yes', label: 'Pursue (Yes)', description: 'Ready to turn into a project or task soon.' },
  { value: 'No', label: 'Park (Not now)', description: 'Keep on file for reference, not active right now.' },
];

export function RecordIdeaScreen({ onBack, onSaved }: RecordIdeaScreenProps) {
  const { user } = useAuth();
  const { toast } = useToast();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<Idea['status']>('Maybe');
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || isSaving) return;
    if (!title.trim()) {
      toast({ variant: 'destructive', title: 'Missing Idea Title', description: 'Enter a short title for your idea.' });
      return;
    }

    setIsSaving(true);
    try {
      await addIdea({
        title: title.trim(),
        description: description.trim(),
        status,
        position: Date.now(),
        userId: user.uid,
        createdAt: new Date(),
      });
      toast({ title: 'Idea Recorded', description: 'Added to your Idea Board.' });
      onSaved();
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Failed to save idea',
        description: error.message || 'Could not save new idea.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1 text-sm font-medium text-[#0c6b53] dark:text-emerald-400 transition-opacity hover:opacity-80"
        >
          <ChevronLeft className="h-4 w-4" />
          <span>Back to Activity Manager</span>
        </button>

        <Button
          asChild
          variant="outline"
          size="sm"
          className="h-9 rounded-xl border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
        >
          <Link href="/idea-board">
            Open Idea Board
            <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
          </Link>
        </Button>
      </div>

      <header className="flex items-center gap-4">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <OgeemoIcon name="idea-board" className="h-10 w-10" framed={false} />
        </div>
        <div className="space-y-0.5">
          <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
            Record an Idea
          </h1>
          <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400">
            Capture a business, service, or project idea on your Idea Board before scheduling it.
          </p>
        </div>
      </header>

      <section className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
        <form onSubmit={handleSave} className="p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <Label htmlFor="idea-title" className="text-sm font-medium text-slate-700 dark:text-slate-200">
              Idea <span className="text-red-500">*</span>
            </Label>
            <Input
              id="idea-title"
              placeholder="e.g., Offer seasonal maintenance packages to commercial clients..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              autoFocus
              className="h-11 rounded-xl border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="space-y-2.5">
            <Label className="text-sm font-medium text-slate-700 dark:text-slate-200">
              Status on Idea Board
            </Label>
            <RadioGroup
              value={status}
              onValueChange={(val) => setStatus(val as Idea['status'])}
              className="grid grid-cols-1 gap-3 sm:grid-cols-3"
            >
              {IDEA_STATUS_OPTIONS.map((opt) => {
                const isSelected = status === opt.value;
                return (
                  <Label
                    key={opt.value}
                    htmlFor={`idea-status-${opt.value}`}
                    className={cn(
                      'flex cursor-pointer items-start gap-3 rounded-xl border p-4 font-normal transition-all',
                      isSelected
                        ? 'border-[#0c6b53] dark:border-emerald-500 bg-[#eef5f2]/70 dark:bg-emerald-950/35'
                        : 'border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-950 hover:border-slate-300 dark:hover:border-slate-700'
                    )}
                  >
                    <RadioGroupItem value={opt.value} id={`idea-status-${opt.value}`} className="mt-0.5" />
                    <div className="space-y-0.5">
                      <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {opt.label}
                      </span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400 leading-snug">
                        {opt.description}
                      </span>
                    </div>
                  </Label>
                );
              })}
            </RadioGroup>
          </div>

          <div className="space-y-2">
            <Label htmlFor="idea-description" className="text-sm font-medium text-slate-700 dark:text-slate-200">
              Details &amp; notes <span className="font-normal text-slate-400">(optional)</span>
            </Label>
            <Textarea
              id="idea-description"
              rows={5}
              placeholder="Jot down context, potential value, next steps, or questions to explore..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="rounded-xl border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-950 resize-y"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-200/80 dark:border-slate-800 pt-5">
            <Button
              type="button"
              variant="outline"
              onClick={onBack}
              disabled={isSaving}
              className="h-10 rounded-xl border-slate-200/90 dark:border-slate-800"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSaving}
              className="h-10 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-5 font-medium shadow-xs"
            >
              {isSaving ? 'Saving...' : 'Save Idea'}
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}
