'use client';

import React, { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { Download, FileSpreadsheet, FileJson, CheckCircle2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import type { FolderItem } from '@/data/files';
import type { UnifiedDocumentRow } from '@/lib/generated-documents';
import { getSourceDisplayLabel } from '@/lib/document-naming';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

interface BackupExportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  allRows: UnifiedDocumentRow[];
  filteredRows: UnifiedDocumentRow[];
  folders: FolderItem[];
}

function escapeCsvCell(value: unknown): string {
  const str = value == null ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function triggerBrowserDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function BackupExportDialog({
  open,
  onOpenChange,
  allRows,
  filteredRows,
  folders,
}: BackupExportDialogProps) {
  const { toast } = useToast();
  const [scope, setScope] = useState<'all' | 'filtered'>('all');
  const [includeGenerated, setIncludeGenerated] = useState(true);
  const [lastExportedLabel, setLastExportedLabel] = useState<string | null>(null);

  const folderNameById = useMemo(() => new Map(folders.map((f) => [f.id, f.name])), [folders]);

  const rowsToExport = useMemo(() => {
    const base = scope === 'filtered' ? filteredRows : allRows;
    return includeGenerated ? base : base.filter((r) => r.kind === 'file');
  }, [scope, filteredRows, allRows, includeGenerated]);

  const counts = useMemo(() => {
    let generated = 0;
    let googleDrive = 0;
    let uploaded = 0;
    for (const r of rowsToExport) {
      if (r.source === 'generated') generated += 1;
      else if (r.source === 'google_drive') googleDrive += 1;
      else uploaded += 1;
    }
    return { total: rowsToExport.length, generated, googleDrive, uploaded };
  }, [rowsToExport]);

  const dateStamp = format(new Date(), 'yyyyMMdd');

  const handleExportCsv = () => {
    const headers = [
      'Title',
      'Standardized Filename',
      'Category',
      'File Type',
      'Source',
      'Related To',
      'Context',
      'Folder',
      'Date',
      'Version',
      'Favourite',
      'Link / Route',
    ];

    const lines = [headers.map(escapeCsvCell).join(',')];

    for (const row of rowsToExport) {
      const folderName = row.folderId ? folderNameById.get(row.folderId) || '' : '';
      const linkValue = row.file?.driveLink || row.file?.url || row.internalHref || '';
      lines.push(
        [
          row.title,
          row.subtitle,
          row.category,
          row.fileBadge,
          getSourceDisplayLabel(row.source),
          row.relatedPrimary,
          row.relatedSecondary,
          folderName,
          format(row.date, 'yyyy-MM-dd'),
          row.version,
          row.isFavorite ? 'Yes' : 'No',
          linkValue,
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }

    const filename = `ogeemo-document-register-${dateStamp}.csv`;
    triggerBrowserDownload(filename, `\uFEFF${lines.join('\r\n')}`, 'text/csv;charset=utf-8;');
    setLastExportedLabel(filename);
    toast({
      title: 'Document Register Exported',
      description: `Downloaded ${rowsToExport.length} document records as CSV.`,
    });
  };

  const handleExportJsonBackup = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'Ogeemo Document Manager',
      scope,
      includeGenerated,
      summary: {
        folderCount: folders.length,
        documentCount: rowsToExport.length,
        generatedCount: counts.generated,
        googleDriveCount: counts.googleDrive,
        uploadedOrLinkedCount: counts.uploaded,
      },
      folders: folders.map((f) => ({
        id: f.id,
        name: f.name,
        parentId: f.parentId,
        isSystem: Boolean(f.isSystem),
        driveLink: f.driveLink || null,
        googleFolderId: f.googleFolderId || null,
      })),
      documents: rowsToExport.map((row) => ({
        id: row.id,
        kind: row.kind,
        title: row.title,
        standardizedName: row.subtitle,
        category: row.category,
        fileType: row.fileBadge,
        source: row.source,
        relatedPrimary: row.relatedPrimary,
        relatedSecondary: row.relatedSecondary,
        folderId: row.folderId || null,
        folderName: row.folderId ? folderNameById.get(row.folderId) || null : null,
        date: row.date.toISOString(),
        version: row.version,
        isFavorite: row.isFavorite,
        url: row.file?.driveLink || row.file?.url || row.internalHref || null,
        googleFileId: row.file?.googleFileId || null,
        notes: row.file?.notes || null,
      })),
    };

    const filename = `ogeemo-document-backup-${dateStamp}.json`;
    triggerBrowserDownload(filename, JSON.stringify(payload, null, 2), 'application/json;charset=utf-8;');
    setLastExportedLabel(filename);
    toast({
      title: 'Full Backup Downloaded',
      description: `Saved ${folders.length} folders and ${rowsToExport.length} documents to JSON.`,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md border-slate-200 dark:border-slate-800">
        <DialogHeader>
          <DialogTitle>Backup &amp; Export</DialogTitle>
          <DialogDescription>
            Export your document register for accounting or audits, or download a complete JSON archive of your folders and links.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-1">
          {/* Scope Selector */}
          <div className="space-y-2">
            <Label>Export Scope</Label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setScope('all')}
                className={cn(
                  'rounded-lg border p-3 text-left transition-all',
                  scope === 'all'
                    ? 'border-teal-700 bg-teal-50/50 ring-1 ring-teal-700 dark:bg-teal-950/30'
                    : 'border-slate-200 hover:border-slate-300 dark:border-slate-800'
                )}
              >
                <span className="block text-xs font-semibold text-foreground">All Documents</span>
                <span className="block text-[11px] text-muted-foreground mt-0.5 tabular-nums">
                  {allRows.length} total records
                </span>
              </button>

              <button
                type="button"
                onClick={() => setScope('filtered')}
                className={cn(
                  'rounded-lg border p-3 text-left transition-all',
                  scope === 'filtered'
                    ? 'border-teal-700 bg-teal-50/50 ring-1 ring-teal-700 dark:bg-teal-950/30'
                    : 'border-slate-200 hover:border-slate-300 dark:border-slate-800'
                )}
              >
                <span className="block text-xs font-semibold text-foreground">Current Filtered View</span>
                <span className="block text-[11px] text-muted-foreground mt-0.5 tabular-nums">
                  {filteredRows.length} matching records
                </span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Checkbox
              id="export-include-generated"
              checked={includeGenerated}
              onCheckedChange={(checked) => setIncludeGenerated(Boolean(checked))}
            />
            <label htmlFor="export-include-generated" className="text-xs text-muted-foreground cursor-pointer">
              Include live Generated Ogeemo records (invoices, receipts, quotes, work orders, projects)
            </label>
          </div>

          {/* Clean Unboxed Summary Strip */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-3 dark:border-slate-800 dark:bg-slate-900/40">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
              <span className="font-semibold text-foreground">{counts.total} documents</span>
              <span aria-hidden="true">·</span>
              <span>{counts.uploaded} uploaded/linked</span>
              <span aria-hidden="true">·</span>
              <span>{counts.googleDrive} Google Drive</span>
              {includeGenerated && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-teal-700 dark:text-teal-400 font-medium">{counts.generated} generated</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>{folders.length} folders</span>
            </div>
          </div>

          {/* Export Format Actions */}
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={counts.total === 0}
              className="w-full flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3.5 text-left hover:border-teal-600 hover:bg-teal-50/30 transition-colors disabled:opacity-50 dark:border-slate-800 dark:bg-slate-950"
            >
              <div className="flex items-center gap-3 min-w-0">
                <FileSpreadsheet className="h-5 w-5 text-emerald-600 shrink-0" />
                <div className="min-w-0">
                  <span className="block text-sm font-semibold text-foreground">
                    Export Document Register (CSV)
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    Spreadsheet-ready index for Excel or Google Sheets
                  </span>
                </div>
              </div>
              <Download className="h-4 w-4 text-teal-700 shrink-0" />
            </button>

            <button
              type="button"
              onClick={handleExportJsonBackup}
              className="w-full flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3.5 text-left hover:border-teal-600 hover:bg-teal-50/30 transition-colors dark:border-slate-800 dark:bg-slate-950"
            >
              <div className="flex items-center gap-3 min-w-0">
                <FileJson className="h-5 w-5 text-blue-600 shrink-0" />
                <div className="min-w-0">
                  <span className="block text-sm font-semibold text-foreground">
                    Download Full Archive Backup (JSON)
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    Complete folder tree, metadata, versions, and document links
                  </span>
                </div>
              </div>
              <Download className="h-4 w-4 text-teal-700 shrink-0" />
            </button>
          </div>

          {lastExportedLabel && (
            <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Downloaded {lastExportedLabel}</span>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
