'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { format } from 'date-fns';
import {
  Star,
  ExternalLink,
  ArrowUpRight,
  ArrowUpCircle,
  LoaderCircle,
  Trash2,
  Undo2,
  Wand2,
  Folder as FolderIcon,
  Save,
} from 'lucide-react';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import type { Contact } from '@/data/contacts';
import type { DocumentCategory, FileItem, FolderItem } from '@/data/files';
import type { Project } from '@/types/calendar-types';
import type { UnifiedDocumentRow } from '@/lib/generated-documents';
import {
  DOCUMENT_CATEGORIES,
  formatStandardDocumentName,
  getSourceDisplayLabel,
  incrementVersion,
  normalizeVersion,
} from '@/lib/document-naming';
import { safeDriveHref } from '@/lib/drive-links';
import { isArchiveFileName } from '@/lib/task-restore';
import { FileTypeBadgeIcon } from './file-type-badge-icon';
import { cn } from '@/lib/utils';

interface DocumentDetailDrawerProps {
  doc: UnifiedDocumentRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  folders: FolderItem[];
  contacts: Contact[];
  projects: Project[];
  userInitials: string;
  hasGoogleAccessToken: boolean;
  onToggleFavorite: (doc: UnifiedDocumentRow) => void;
  onSaveFileMetadata: (
    file: FileItem,
    updates: Partial<Omit<FileItem, 'id' | 'userId' | 'content'>>
  ) => Promise<void>;
  onRestoreArchive?: (file: FileItem) => void;
  onDeleteFile?: (file: FileItem) => void;
  onTrashInDrive?: (file: FileItem) => void;
}

export function DocumentDetailDrawer({
  doc,
  open,
  onOpenChange,
  folders,
  contacts,
  projects,
  userInitials,
  hasGoogleAccessToken,
  onToggleFavorite,
  onSaveFileMetadata,
  onRestoreArchive,
  onDeleteFile,
  onTrashInDrive,
}: DocumentDetailDrawerProps) {
  const [displayTitle, setDisplayTitle] = useState('');
  const [archiveName, setArchiveName] = useState('');
  const [category, setCategory] = useState<DocumentCategory>('Document');
  const [folderId, setFolderId] = useState('');
  const [relatedContactId, setRelatedContactId] = useState<string>('none');
  const [relatedProjectId, setRelatedProjectId] = useState<string>('none');
  const [version, setVersion] = useState('v01');
  const [driveLink, setDriveLink] = useState('');
  const [notes, setNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!doc) return;
    setDisplayTitle(doc.file?.displayTitle || doc.title);
    setArchiveName(doc.file?.name || doc.subtitle);
    setCategory(doc.category);
    setFolderId(doc.file?.folderId || doc.folderId || '');
    setRelatedContactId(doc.file?.relatedContactId || doc.relatedContactId || 'none');
    setRelatedProjectId(doc.file?.relatedProjectId || doc.relatedProjectId || 'none');
    setVersion(normalizeVersion(doc.file?.version || doc.version));
    setDriveLink(doc.file?.driveLink || '');
    setNotes(doc.file?.notes || '');
  }, [doc]);

  const selectedContact = useMemo(
    () => (relatedContactId !== 'none' ? contacts.find((c) => c.id === relatedContactId) : undefined),
    [contacts, relatedContactId]
  );

  const selectedProject = useMemo(
    () => (relatedProjectId !== 'none' ? projects.find((p) => p.id === relatedProjectId) : undefined),
    [projects, relatedProjectId]
  );

  const standardizedPreview = useMemo(() => {
    const ext =
      doc?.fileBadge && !['DRIVE', 'FILE'].includes(doc.fileBadge.toUpperCase())
        ? doc.fileBadge.toLowerCase()
        : undefined;
    return formatStandardDocumentName({
      date: doc?.date || new Date(),
      relatedName: selectedContact?.name || doc?.relatedPrimary || 'Business records',
      title: displayTitle.trim() || doc?.title || 'Untitled',
      initials: userInitials,
      version,
      extension: ext,
    });
  }, [doc, selectedContact, displayTitle, userInitials, version]);

  if (!doc) return null;

  const isStoredFile = doc.kind === 'file' && !!doc.file;
  const externalHref = isStoredFile ? safeDriveHref(doc.file?.driveLink) : null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!doc.file) return;
    setIsSaving(true);
    try {
      await onSaveFileMetadata(doc.file, {
        name: archiveName.trim() || doc.file.name,
        displayTitle: displayTitle.trim() || undefined,
        category,
        folderId: folderId || doc.file.folderId,
        relatedContactId: selectedContact ? selectedContact.id : '',
        relatedContactName: selectedContact ? selectedContact.name : '',
        relatedProjectId: selectedProject ? selectedProject.id : '',
        relatedProjectName: selectedProject ? selectedProject.name : '',
        version: normalizeVersion(version),
        driveLink: driveLink.trim(),
        notes: notes.trim(),
      });
      onOpenChange(false);
    } finally {
      setIsSaving(false);
    }
  };

  const handleBumpVersion = () => {
    const nextVer = incrementVersion(version);
    setVersion(nextVer);
    const ext =
      doc.fileBadge && !['DRIVE', 'FILE'].includes(doc.fileBadge.toUpperCase())
        ? doc.fileBadge.toLowerCase()
        : undefined;
    if (/^\d{8}\s+/.test(archiveName)) {
      setArchiveName(
        formatStandardDocumentName({
          date: new Date(),
          relatedName: selectedContact?.name || doc.relatedPrimary || 'Business records',
          title: displayTitle.trim() || doc.title,
          initials: userInitials,
          version: nextVer,
          extension: ext,
        })
      );
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-lg flex flex-col p-0 border-slate-200 dark:border-slate-800">
        <SheetHeader className="px-6 pt-6 pb-4 border-b border-slate-200 dark:border-slate-800 text-left">
          <div className="flex items-start gap-3 pr-8">
            <FileTypeBadgeIcon badge={doc.fileBadge} />
            <div className="min-w-0 flex-1">
              <SheetTitle className="text-base font-semibold leading-snug text-foreground break-words">
                {doc.title}
              </SheetTitle>
              <SheetDescription className="text-xs text-muted-foreground break-all mt-1">
                {doc.subtitle}
              </SheetDescription>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0"
              onClick={() => onToggleFavorite(doc)}
              title={doc.isFavorite ? 'Remove from Favourites' : 'Add to Favourites'}
            >
              <Star
                className={cn(
                  'h-4 w-4 transition-colors',
                  doc.isFavorite ? 'fill-amber-400 text-amber-500' : 'text-slate-400 hover:text-amber-500'
                )}
              />
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-3 text-xs text-muted-foreground">
            <span
              className={cn(
                'font-medium',
                doc.source === 'generated'
                  ? 'text-teal-700 dark:text-teal-400'
                  : doc.source === 'google_drive'
                    ? 'text-blue-700 dark:text-blue-400'
                    : 'text-slate-600 dark:text-slate-300'
              )}
            >
              {getSourceDisplayLabel(doc.source)}
            </span>
            <span aria-hidden="true">·</span>
            <span>{doc.category}</span>
            <span aria-hidden="true">·</span>
            <span>{format(doc.date, 'MMM d, yyyy')}</span>
            <span aria-hidden="true">·</span>
            <span>{doc.version}</span>
          </div>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {!isStoredFile ? (
            <div className="space-y-5">
              <div className="rounded-lg border border-teal-200/80 bg-teal-50/50 p-4 dark:border-teal-900 dark:bg-teal-950/30">
                <p className="text-xs font-semibold text-teal-800 dark:text-teal-300">
                  Live Ogeemo Generated Record
                </p>
                <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                  This document is surfaced directly from your live Ogeemo data—no duplicate file needed. Open the live record to edit, print, email, or download a PDF.
                </p>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-b border-slate-100 dark:border-slate-800">
                {(doc.generatedDetails || []).map((item) => (
                  <div key={item.label} className="flex items-center justify-between gap-4 py-2.5 text-sm">
                    <span className="text-muted-foreground">{item.label}</span>
                    <span className="font-medium text-foreground text-right">{item.value}</span>
                  </div>
                ))}
              </div>

              <div className="space-y-2 pt-2">
                {doc.internalHref && (
                  <Button asChild className="w-full bg-teal-700 hover:bg-teal-800 text-white">
                    <Link href={doc.internalHref}>
                      Open Live {doc.category} in Ogeemo
                      <ArrowUpRight className="ml-2 h-4 w-4" />
                    </Link>
                  </Button>
                )}
                {doc.relatedContactId && (
                  <Button asChild variant="outline" className="w-full">
                    <Link href={`/contacts/${doc.relatedContactId}`}>
                      Open {doc.relatedPrimary} Contact Record
                      <ArrowUpRight className="ml-2 h-4 w-4" />
                    </Link>
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <form id="doc-detail-form" onSubmit={handleSave} className="space-y-4">
              {externalHref && (
                <Button
                  type="button"
                  className="w-full bg-teal-700 hover:bg-teal-800 text-white"
                  onClick={() => window.open(externalHref, '_blank', 'noopener,noreferrer')}
                >
                  <ExternalLink className="mr-2 h-4 w-4" />
                  Open Document
                </Button>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="detail-display-title">Document Title</Label>
                <Input
                  id="detail-display-title"
                  value={displayTitle}
                  onChange={(e) => setDisplayTitle(e.target.value)}
                  placeholder="e.g., Snow Removal Contract"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="detail-archive-name">Standardized Filename</Label>
                  <button
                    type="button"
                    onClick={() => setArchiveName(standardizedPreview)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 dark:text-teal-400"
                  >
                    <Wand2 className="h-3 w-3" />
                    Apply format
                  </button>
                </div>
                <Input
                  id="detail-archive-name"
                  value={archiveName}
                  onChange={(e) => setArchiveName(e.target.value)}
                  className="text-xs"
                />
                <p className="text-[11px] text-muted-foreground break-all">
                  Suggested: {standardizedPreview}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Category</Label>
                  <Select value={category} onValueChange={(v) => setCategory(v as DocumentCategory)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {DOCUMENT_CATEGORIES.map((cat) => (
                        <SelectItem key={cat} value={cat}>
                          {cat}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="detail-version">Version</Label>
                  <div className="flex items-center gap-1.5">
                    <Input
                      id="detail-version"
                      value={version}
                      onChange={(e) => setVersion(e.target.value)}
                      className="w-20 text-center font-medium"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="flex-1 text-xs"
                      onClick={handleBumpVersion}
                      title="Increment version number"
                    >
                      <ArrowUpCircle className="mr-1 h-3.5 w-3.5 text-teal-700" />
                      Bump
                    </Button>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Related Contact / Customer</Label>
                <Select value={relatedContactId} onValueChange={setRelatedContactId}>
                  <SelectTrigger>
                    <SelectValue placeholder="None (Business records)" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None (Business records)</SelectItem>
                    {contacts.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Related Project</Label>
                <Select value={relatedProjectId} onValueChange={setRelatedProjectId}>
                  <SelectTrigger>
                    <SelectValue placeholder="None" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    {projects.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="flex items-center gap-1.5">
                  <FolderIcon className="h-3.5 w-3.5 text-muted-foreground" />
                  Document Manager Folder
                </Label>
                <Select value={folderId} onValueChange={setFolderId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select folder..." />
                  </SelectTrigger>
                  <SelectContent>
                    {folders.map((f) => (
                      <SelectItem key={f.id} value={f.id}>
                        {f.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="detail-link">Google Drive / Document URL</Label>
                <Input
                  id="detail-link"
                  value={driveLink}
                  onChange={(e) => setDriveLink(e.target.value)}
                  placeholder="https://docs.google.com/..."
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="detail-notes">Notes</Label>
                <Textarea
                  id="detail-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional internal filing notes..."
                  rows={3}
                />
              </div>

              <Separator className="my-2" />

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {doc.file && isArchiveFileName(doc.file.name) && onRestoreArchive && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      onRestoreArchive(doc.file!);
                      onOpenChange(false);
                    }}
                  >
                    <Undo2 className="mr-1.5 h-3.5 w-3.5" />
                    Restore Archive
                  </Button>
                )}
                {doc.file && onDeleteFile && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-destructive hover:text-destructive hover:bg-destructive/10"
                    onClick={() => {
                      onDeleteFile(doc.file!);
                      onOpenChange(false);
                    }}
                  >
                    <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                    Remove from Ogeemo
                  </Button>
                )}
                {doc.file?.googleFileId && hasGoogleAccessToken && onTrashInDrive && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-destructive hover:text-destructive hover:bg-destructive/10"
                    onClick={() => {
                      onTrashInDrive(doc.file!);
                      onOpenChange(false);
                    }}
                  >
                    <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                    Move to Drive Trash
                  </Button>
                )}
              </div>
            </form>
          )}
        </div>

        {isStoredFile && (
          <div className="border-t border-slate-200 dark:border-slate-800 px-6 py-4 flex items-center justify-end gap-2 bg-slate-50/60 dark:bg-slate-900/40">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={isSaving}>
              Cancel
            </Button>
            <Button type="submit" form="doc-detail-form" disabled={isSaving} className="bg-teal-700 hover:bg-teal-800 text-white">
              {isSaving ? (
                <>
                  <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="mr-2 h-4 w-4" />
                  Save Changes
                </>
              )}
            </Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
