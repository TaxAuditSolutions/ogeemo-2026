'use client';

import React, { useMemo, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import {
  OGEEMO_ICON_PATHS,
  OGEEMO_PRECISION_ICON_CATALOG,
  OgeemoIcon,
  type OgeemoIconFamily,
} from '@/components/icons/ogeemo-icons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

const FAMILY_FILTERS: readonly ('All' | OgeemoIconFamily)[] = [
  'All',
  'Workspace & Navigation',
  'Work & Project Management',
  'Relationships & People',
  'Sales & Accounting',
  'Payroll & Tax',
  'Reports & Analysis',
  'Resources & Administration',
  'Precision Utility',
  'Brand & Utility',
];

export function PrecisionIconLibrary() {
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFamily, setSelectedFamily] = useState<'All' | OgeemoIconFamily>('All');
  const [v5Only, setV5Only] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const filteredIcons = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return OGEEMO_PRECISION_ICON_CATALOG.filter((entry) => {
      if (selectedFamily !== 'All' && entry.family !== selectedFamily) return false;
      if (v5Only && !entry.revisedInV5) return false;
      if (!q) return true;
      return (
        entry.label.toLowerCase().includes(q) ||
        entry.key.toLowerCase().includes(q) ||
        entry.family.toLowerCase().includes(q) ||
        (entry.note?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [searchQuery, selectedFamily, v5Only]);

  const groupedIcons = useMemo(() => {
    const map = new Map<OgeemoIconFamily, typeof filteredIcons>();
    for (const entry of filteredIcons) {
      const list = map.get(entry.family) ?? [];
      list.push(entry);
      map.set(entry.family, list);
    }
    return Array.from(map.entries());
  }, [filteredIcons]);

  const handleCopyKey = async (key: string, label: string) => {
    try {
      await navigator.clipboard.writeText(key);
      setCopiedKey(key);
      toast({ title: 'Icon key copied', description: `${label} (${key})` });
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500);
    } catch {
      toast({ title: 'Icon key', description: key });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              OGEEMO Precision Icon Collection — Version 5
            </h2>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
              {OGEEMO_PRECISION_ICON_CATALOG.length} icons across 7 core design families, 8 refined Precision Utility icons, and signature brand marks.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant={v5Only ? 'default' : 'outline'}
              size="sm"
              onClick={() => setV5Only((prev) => !prev)}
              className="whitespace-nowrap"
            >
              V5 Revisions Only ({OGEEMO_PRECISION_ICON_CATALOG.filter((e) => e.revisedInV5).length})
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <OgeemoIcon name="utility-search" framed={false} className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search icons by name, family, or key..."
              className="pl-9"
            />
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
            Showing {filteredIcons.length} of {OGEEMO_PRECISION_ICON_CATALOG.length} icons
          </p>
        </div>

        {/* Family Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {FAMILY_FILTERS.map((family) => {
            const active = selectedFamily === family;
            return (
              <button
                key={family}
                type="button"
                onClick={() => setSelectedFamily(family)}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap',
                  active
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700',
                )}
              >
                {family}
              </button>
            );
          })}
        </div>
      </div>

      {/* Grouped Grid */}
      {groupedIcons.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-12 text-center">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            No icons match your current filter.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={() => {
              setSearchQuery('');
              setSelectedFamily('All');
              setV5Only(false);
            }}
          >
            Clear filters
          </Button>
        </div>
      ) : (
        <div className="space-y-8">
          {groupedIcons.map(([family, items]) => (
            <section key={family} className="space-y-3">
              <div className="flex items-baseline justify-between border-b border-slate-200/80 dark:border-slate-800 pb-2">
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">{family}</h3>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {items.length} {items.length === 1 ? 'icon' : 'icons'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
                {items.map((item) => {
                  const assetUrl = OGEEMO_ICON_PATHS[item.key];
                  const isCopied = copiedKey === item.key;
                  return (
                    <div
                      key={item.key}
                      className="group flex flex-col justify-between rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 transition-colors hover:border-primary/40"
                    >
                      <div className="flex flex-col items-center text-center">
                        <div className="flex h-20 w-20 items-center justify-center rounded-xl bg-white p-2">
                          <OgeemoIcon name={item.key} className="h-16 w-16" framed={false} />
                        </div>
                        <p className="mt-2.5 text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                          {item.label}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-full">
                          {item.key}
                        </p>
                        {(item.revisedInV5 || item.note) && (
                          <p className="mt-1 text-[11px] font-medium text-primary">
                            {[item.revisedInV5 ? 'V5 revised' : null, item.note]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        )}
                      </div>

                      <div className="mt-3 flex items-center justify-center gap-1.5 border-t border-slate-100 dark:border-slate-800 pt-2.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => void handleCopyKey(item.key, item.label)}
                          className="h-7 px-2 text-xs text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                        >
                          {isCopied ? (
                            <>
                              <Check className="mr-1 h-3 w-3 text-primary" /> Copied
                            </>
                          ) : (
                            <>
                              <Copy className="mr-1 h-3 w-3" /> Key
                            </>
                          )}
                        </Button>
                        <Button
                          asChild
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-xs text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                        >
                          <a href={assetUrl} download={`${item.key}.png`}>
                            <Download className="mr-1 h-3 w-3" /> PNG
                          </a>
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
