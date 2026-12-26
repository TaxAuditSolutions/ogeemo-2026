'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Check, RotateCcw, X } from 'lucide-react';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  ACTIVITY_QUICK_SHORTCUT_CATALOG,
  DEFAULT_ACTIVITY_QUICK_SHORTCUT_IDS,
  MAX_QUICK_SHORTCUTS,
  resolveQuickShortcuts,
  type ActivityQuickShortcut,
} from '@/lib/activity-quick-shortcuts';
import { cn } from '@/lib/utils';

interface CustomizeShortcutsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedIds: string[];
  onSave: (nextIds: string[]) => Promise<void> | void;
}

const CATEGORIES: readonly ActivityQuickShortcut['category'][] = [
  'Core',
  'Work & Field',
  'Records & Finance',
];

export function CustomizeShortcutsDialog({
  open,
  onOpenChange,
  selectedIds,
  onSave,
}: CustomizeShortcutsDialogProps) {
  const [draftIds, setDraftIds] = useState<string[]>(selectedIds);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setDraftIds(selectedIds);
    }
  }, [open, selectedIds]);

  const selectedItems = useMemo(() => resolveQuickShortcuts(draftIds), [draftIds]);
  const selectedSet = useMemo(() => new Set(draftIds), [draftIds]);
  const atLimit = draftIds.length >= MAX_QUICK_SHORTCUTS;

  const toggleShortcut = (id: string) => {
    setDraftIds((prev) => {
      if (prev.includes(id)) {
        if (prev.length <= 1) return prev;
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= MAX_QUICK_SHORTCUTS) return prev;
      return [...prev, id];
    });
  };

  const moveShortcut = (index: number, direction: -1 | 1) => {
    setDraftIds((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const handleReset = () => {
    setDraftIds([...DEFAULT_ACTIVITY_QUICK_SHORTCUT_IDS]);
  };

  const handleSave = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      await onSave(draftIds);
      onOpenChange(false);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col gap-0 p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-6 pb-4 border-b border-slate-200 dark:border-slate-800">
          <DialogTitle className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Customize Quick Access Shortcuts
          </DialogTitle>
          <DialogDescription className="text-sm text-slate-600 dark:text-slate-400">
            Choose up to {MAX_QUICK_SHORTCUTS} shortcuts for the bottom of Activity Manager and arrange their order.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Active order list */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Active bar ({draftIds.length} of {MAX_QUICK_SHORTCUTS})
              </h3>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleReset}
                className="h-8 text-xs text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              >
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                Reset to defaults
              </Button>
            </div>

            <div className="space-y-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-2.5">
              {selectedItems.map((item, idx) => (
                <div
                  key={item.id}
                  className="flex items-center gap-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 px-3 py-2"
                >
                  <OgeemoIcon name={item.icon} className="h-6 w-6 shrink-0" framed={false} />
                  <span className="text-sm font-medium text-slate-900 dark:text-slate-100 flex-1 truncate">
                    {item.label}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={idx === 0}
                      onClick={() => moveShortcut(idx, -1)}
                      className="h-7 w-7 text-slate-500 hover:text-slate-900"
                      aria-label={`Move ${item.label} up`}
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={idx === selectedItems.length - 1}
                      onClick={() => moveShortcut(idx, 1)}
                      className="h-7 w-7 text-slate-500 hover:text-slate-900"
                      aria-label={`Move ${item.label} down`}
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={draftIds.length <= 1}
                      onClick={() => toggleShortcut(item.id)}
                      className="h-7 w-7 text-slate-500 hover:text-destructive"
                      aria-label={`Remove ${item.label}`}
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Catalog picker */}
          <section className="space-y-4">
            {CATEGORIES.map((category) => {
              const items = ACTIVITY_QUICK_SHORTCUT_CATALOG.filter((c) => c.category === category);
              return (
                <div key={category} className="space-y-2">
                  <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {category}
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {items.map((item) => {
                      const isSelected = selectedSet.has(item.id);
                      const disabled = !isSelected && atLimit;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          disabled={disabled}
                          onClick={() => toggleShortcut(item.id)}
                          className={cn(
                            'flex items-start gap-3 rounded-xl border p-3 text-left transition-colors',
                            isSelected
                              ? 'border-primary/50 bg-primary/[0.06] dark:bg-primary/15'
                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700',
                            disabled && 'opacity-45 cursor-not-allowed',
                          )}
                        >
                          <OgeemoIcon name={item.icon} className="h-7 w-7 shrink-0 mt-0.5" framed={false} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                                {item.label}
                              </span>
                              <span
                                className={cn(
                                  'flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-xs',
                                  isSelected
                                    ? 'border-primary bg-primary text-primary-foreground'
                                    : 'border-slate-300 dark:border-slate-700 bg-transparent',
                                )}
                              >
                                {isSelected && <Check className="h-3.5 w-3.5" />}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                              {item.description}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </section>
        </div>

        <DialogFooter className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSaving}>
            Cancel
          </Button>
          <Button type="button" onClick={handleSave} disabled={isSaving}>
            {isSaving ? 'Saving...' : 'Save Shortcuts'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
