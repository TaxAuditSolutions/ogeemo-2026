'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
      toast({ variant: 'destructive', title: 'Failed to save idea', description: error.message || 'Could not save new idea.' });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-4xl space-y-4 p-4 sm:p-6 text-black">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-primary transition-colors"
        >
          <ArrowLeft className="h-4 w-4" /> Activity Manager
        </button>
        <Button asChild variant="outline" size="sm">
          <Link href="/idea-board">
            Open Idea Board <ExternalLink className="ml-2 h-3.5 w-3.5" />
          </Link>
        </Button>
      </div>

      <Card className="shadow-md border-black/10">
        <CardContent className="p-6 sm:p-8">
          <form onSubmit={handleSave} className="space-y-6">
            <div className="flex items-start gap-4 border-b pb-5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border bg-white p-1.5 shadow-xs">
                <OgeemoIcon name="idea-board" className="h-9 w-9" framed={false} />
              </div>
              <div>
                <h1 className="text-2xl font-bold font-headline text-primary">Record an Idea</h1>
                <p className="text-sm text-muted-foreground mt-0.5">
                  Capture a business, service, or project idea on your Idea Board before it becomes a scheduled task or project.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="idea-title" className="text-sm font-semibold">
                Idea <span className="text-destructive">*</span>
              </Label>
              <Input
                id="idea-title"
                placeholder="e.g. Offer seasonal maintenance packages to commercial clients..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                autoFocus
              />
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-semibold">Status on Idea Board</Label>
              <RadioGroup
                value={status}
                onValueChange={(val) => setStatus(val as Idea['status'])}
                className="grid grid-cols-1 gap-3 sm:grid-cols-3"
              >
                {IDEA_STATUS_OPTIONS.map((opt) => (
                  <Label
                    key={opt.value}
                    htmlFor={`idea-status-${opt.value}`}
                    className={cn(
                      'flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 font-normal transition-colors',
                      status === opt.value ? 'border-primary bg-primary/10' : 'hover:bg-muted/40',
                    )}
                  >
                    <RadioGroupItem value={opt.value} id={`idea-status-${opt.value}`} className="mt-0.5" />
                    <div>
                      <span className="block text-sm font-bold">{opt.label}</span>
                      <span className="block text-xs text-muted-foreground mt-0.5">{opt.description}</span>
                    </div>
                  </Label>
                ))}
              </RadioGroup>
            </div>

            <div className="space-y-2">
              <Label htmlFor="idea-description" className="text-sm font-semibold">
                Details &amp; Notes <span className="font-normal text-muted-foreground">(optional)</span>
              </Label>
              <Textarea
                id="idea-description"
                rows={5}
                placeholder="Jot down the context, potential value, next steps, or questions to explore..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="flex items-center justify-end gap-3 border-t pt-5">
              <Button type="button" variant="outline" onClick={onBack} disabled={isSaving}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSaving}>
                {isSaving ? 'Saving...' : 'Save Idea'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

