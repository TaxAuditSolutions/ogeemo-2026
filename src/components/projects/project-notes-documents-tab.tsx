'use client';

import React, { useMemo, useState } from 'react';
import { format, isAfter, subDays } from 'date-fns';
import {
  ChevronRight,
  Plus,
  Search,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { FileTypeBadgeIcon } from '@/components/files/file-type-badge-icon';
import { UploadDocumentDialog } from '@/components/files/upload-document-dialog';
import { DocumentDetailDrawer } from '@/components/files/document-detail-drawer';
import { ProjectNoteDrawer } from '@/components/projects/project-note-drawer';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import { deleteFiles, updateFile } from '@/core/file-service';
import type { Contact } from '@/data/contacts';
import type { DocumentCategory, DocumentSource, FileItem, FolderItem } from '@/data/files';
import type { Event as TaskEvent, Project } from '@/types/calendar-types';
import type { Worker } from '@/services/payroll-service';
import type { UnifiedDocumentRow } from '@/lib/generated-documents';
import {
  DOCUMENT_CATEGORIES,
  getSourceDisplayLabel,
  getUserInitials,
  type FileTypeBucket,
} from '@/lib/document-naming';
import { cn } from '@/lib/utils';

interface ProjectNotesDocumentsTabProps {
  project: Project;
  notes: TaskEvent[];
  documents: UnifiedDocumentRow[];
  docFolders: FolderItem[];
  contacts: Contact[];
  projects: Project[];
  workers: Worker[];
  favoriteGeneratedIds: Set<string>;
  onToggleGeneratedFavorite: (docId: string) => void;
  onRefreshNotes: () => Promise<void> | void;
  onRefreshDocuments: () => Promise<void> | void;
}

const PREVIEW_NOTES_LIMIT = 6;
const PREVIEW_DOCS_LIMIT = 6;

function toValidDate(value?: Date | string | null): Date {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  if (value) {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return new Date();
}

function formatShortAuthorName(fullName: string): string {
  const clean = fullName.trim();
  if (!clean) return 'Team';
  const parts = clean.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0].toUpperCase()}. ${parts[parts.length - 1]}`;
  }
  return clean;
}

export function ProjectNotesDocumentsTab({
  project,
  notes,
  documents,
  docFolders,
  contacts,
  projects,
  workers,
  favoriteGeneratedIds,
  onToggleGeneratedFavorite,
  onRefreshNotes,
  onRefreshDocuments,
}: ProjectNotesDocumentsTabProps) {
  const { user, accessToken } = useAuth();
  const { toast } = useToast();

  // Notes state
  const [noteSearch, setNoteSearch] = useState('');
  const [noteAuthorFilter, setNoteAuthorFilter] = useState<string>('all');
  const [noteDateFilter, setNoteDateFilter] = useState<'all' | '7d' | '30d'>('all');
  const [noteSort, setNoteSort] = useState<'newest' | 'oldest'>('newest');
  const [showAllNotes, setShowAllNotes] = useState(false);
  const [isNoteDrawerOpen, setIsNoteDrawerOpen] = useState(false);
  const [selectedNote, setSelectedNote] = useState<TaskEvent | null>(null);

  // Documents state
  const [docSearch, setDocSearch] = useState('');
  const [docCategoryFilter, setDocCategoryFilter] = useState<string>('all');
  const [docSourceFilter, setDocSourceFilter] = useState<string>('all');
  const [docFileTypeFilter, setDocFileTypeFilter] = useState<string>('all');
  const [docFavoritesOnly, setDocFavoritesOnly] = useState(false);
  const [docSort, setDocSort] = useState<'newest' | 'oldest' | 'title'>('newest');
  const [showAllDocs, setShowAllDocs] = useState(false);
  const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);

  const workerNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const w of workers) {
      map.set(w.id, w.name);
      if ((w as any).userId) map.set((w as any).userId, w.name);
    }
    if (user?.uid) {
      map.set(user.uid, user.displayName || user.email?.split('@')[0] || 'You');
    }
    return map;
  }, [workers, user]);

  const userInitials = useMemo(
    () => getUserInitials(user?.displayName, user?.email),
    [user?.displayName, user?.email],
  );

  const projectContactId = project.contactId || project.clientId || undefined;
  const linkedContact = useMemo(
    () => (projectContactId ? contacts.find((c) => c.id === projectContactId) : undefined),
    [contacts, projectContactId],
  );

  const defaultUploadFolderId = useMemo(() => {
    if (linkedContact?.documentFolderId && docFolders.some((f) => f.id === linkedContact.documentFolderId)) {
      return linkedContact.documentFolderId;
    }
    const misc = docFolders.find((f) => f.name.toLowerCase() === 'miscellaneous' && f.isSystem);
    return misc?.id || docFolders[0]?.id || 'all';
  }, [linkedContact, docFolders]);

  const noteAuthorOptions = useMemo(() => {
    const authors = new Map<string, string>();
    for (const note of notes) {
      const id = note.workerId || note.userId;
      const fullName = workerNameById.get(id) || 'Team member';
      authors.set(id, fullName);
    }
    return Array.from(authors.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [notes, workerNameById]);

  const filteredNotes = useMemo(() => {
    const query = noteSearch.trim().toLowerCase();
    const cutoff =
      noteDateFilter === '7d'
        ? subDays(new Date(), 7)
        : noteDateFilter === '30d'
          ? subDays(new Date(), 30)
          : null;

    const matching = notes.filter((note) => {
      const noteDate = toValidDate(note.createdAt || note.updatedAt || note.start);
      if (cutoff && !isAfter(noteDate, cutoff)) return false;
      const authorId = note.workerId || note.userId;
      if (noteAuthorFilter !== 'all' && authorId !== noteAuthorFilter) return false;
      if (query) {
        const authorLabel = (workerNameById.get(authorId) || '').toLowerCase();
        const hay = `${note.title || ''} ${note.description || ''} ${note.notes || ''} ${authorLabel}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    matching.sort((a, b) => {
      const aTime = toValidDate(a.createdAt || a.updatedAt || a.start).getTime();
      const bTime = toValidDate(b.createdAt || b.updatedAt || b.start).getTime();
      return noteSort === 'newest' ? bTime - aTime : aTime - bTime;
    });

    return matching;
  }, [notes, noteSearch, noteAuthorFilter, noteDateFilter, noteSort, workerNameById]);

  const visibleNotes = useMemo(
    () => (showAllNotes ? filteredNotes : filteredNotes.slice(0, PREVIEW_NOTES_LIMIT)),
    [filteredNotes, showAllNotes],
  );

  const groupedVisibleNotes = useMemo(() => {
    const groups: Array<{ dateKey: string; dateLabel: string; items: TaskEvent[] }> = [];
    const byKey = new Map<string, { dateKey: string; dateLabel: string; items: TaskEvent[] }>();
    for (const note of visibleNotes) {
      const d = toValidDate(note.createdAt || note.updatedAt || note.start);
      const key = format(d, 'yyyy-MM-dd');
      const label = format(d, 'MMM d, yyyy');
      let group = byKey.get(key);
      if (!group) {
        group = { dateKey: key, dateLabel: label, items: [] };
        byKey.set(key, group);
        groups.push(group);
      }
      group.items.push(note);
    }
    return groups;
  }, [visibleNotes]);

  const activeNoteFilterCount =
    (noteAuthorFilter !== 'all' ? 1 : 0) +
    (noteDateFilter !== 'all' ? 1 : 0) +
    (noteSort !== 'newest' ? 1 : 0);

  const availableCategories = useMemo(() => {
    const set = new Set<DocumentCategory>(DOCUMENT_CATEGORIES);
    for (const d of documents) set.add(d.category);
    return Array.from(set);
  }, [documents]);

  const filteredDocuments = useMemo(() => {
    const query = docSearch.trim().toLowerCase();
    const matching = documents.filter((doc) => {
      if (docCategoryFilter !== 'all' && doc.category !== docCategoryFilter) return false;
      if (docSourceFilter !== 'all' && doc.source !== docSourceFilter) return false;
      if (docFileTypeFilter !== 'all' && doc.fileTypeBucket !== docFileTypeFilter) return false;
      if (docFavoritesOnly) {
        const isFav = doc.kind === 'generated' ? favoriteGeneratedIds.has(doc.id) : doc.isFavorite;
        if (!isFav) return false;
      }
      if (query) {
        const hay = `${doc.title} ${doc.subtitle} ${doc.category} ${doc.version} ${getSourceDisplayLabel(doc.source)}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    matching.sort((a, b) => {
      if (docSort === 'title') return a.title.localeCompare(b.title);
      const diff = a.date.getTime() - b.date.getTime();
      return docSort === 'newest' ? -diff : diff;
    });

    return matching;
  }, [
    documents,
    docSearch,
    docCategoryFilter,
    docSourceFilter,
    docFileTypeFilter,
    docFavoritesOnly,
    docSort,
    favoriteGeneratedIds,
  ]);

  const visibleDocuments = useMemo(
    () => (showAllDocs ? filteredDocuments : filteredDocuments.slice(0, PREVIEW_DOCS_LIMIT)),
    [filteredDocuments, showAllDocs],
  );

  const selectedDoc = useMemo(() => {
    if (!selectedDocId) return null;
    const found = documents.find((d) => d.id === selectedDocId);
    if (!found) return null;
    if (found.kind === 'generated') {
      return { ...found, isFavorite: favoriteGeneratedIds.has(found.id) };
    }
    return found;
  }, [documents, selectedDocId, favoriteGeneratedIds]);

  const activeDocMoreFilterCount =
    (docFileTypeFilter !== 'all' ? 1 : 0) +
    (docFavoritesOnly ? 1 : 0) +
    (docSort !== 'newest' ? 1 : 0);

  const handleToggleFavorite = async (docRow: UnifiedDocumentRow) => {
    if (docRow.kind === 'generated') {
      onToggleGeneratedFavorite(docRow.id);
      return;
    }
    if (!docRow.file) return;
    try {
      await updateFile(docRow.file.id, { isFavorite: !docRow.isFavorite });
      await onRefreshDocuments();
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Could not update favorite', description: error?.message });
    }
  };

  const handleSaveFileMetadata = async (
    file: FileItem,
    updates: Partial<Omit<FileItem, 'id' | 'userId' | 'content'>>,
  ) => {
    await updateFile(file.id, updates);
    await onRefreshDocuments();
    toast({ title: 'Document details saved' });
  };

  const handleDeleteFile = async (file: FileItem) => {
    try {
      await deleteFiles([file.id]);
      setSelectedDocId(null);
      await onRefreshDocuments();
      toast({ title: 'Document deleted' });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Could not delete document', description: error?.message });
    }
  };

  const docSortLabel =
    docSort === 'newest' ? 'Newest first' : docSort === 'oldest' ? 'Oldest first' : 'Name A–Z';

  const cycleDocSort = () => {
    setDocSort((prev) => (prev === 'newest' ? 'oldest' : prev === 'oldest' ? 'title' : 'newest'));
  };

  return (
    <div className="space-y-4">
      {/* Section Heading + Precision Info Popover */}
      <div className="flex items-center gap-2">
        <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Notes &amp; Documents
        </h2>
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label="About Notes & Documents"
              className="inline-flex h-6 w-6 items-center justify-center rounded-md transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <OgeemoIcon name="info" framed={false} className="h-[18px] w-[18px]" />
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-80 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              Synced with Activity &amp; Document Manager
            </p>
            <p className="mt-1">
              File notes recorded here stay linked to this project and its client in Activity Manager. Project documents
              bring together files uploaded for this project alongside generated invoices, quotes, and work orders.
            </p>
          </PopoverContent>
        </Popover>
      </div>

      {/* Two-Card Split Workspace */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* Left Card: Project notes */}
        <section
          aria-label="Project notes"
          className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] lg:col-span-5"
        >
          {/* Card Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4 pb-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <OgeemoIcon name="user-notes" framed={false} className="h-6 w-6 shrink-0" />
              <h3 className="truncate text-[16px] font-bold text-slate-900 dark:text-slate-100">
                Project notes
              </h3>
              <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                {notes.length}
              </span>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setSelectedNote(null);
                setIsNoteDrawerOpen(true);
              }}
              className="h-9 rounded-xl border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-xs font-semibold text-[#0c6b53] dark:text-emerald-300 hover:border-[#0c6b53]/40 hover:bg-emerald-50/70 hover:text-[#095542] dark:hover:bg-emerald-950/30 whitespace-nowrap shrink-0"
            >
              <Plus className="mr-1 h-3.5 w-3.5" />
              Add file note
            </Button>
          </div>

          {/* Search & Filter Bar */}
          <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 px-5 pb-3.5">
            <div className="relative flex-1 min-w-0">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <Input
                type="search"
                value={noteSearch}
                onChange={(e) => setNoteSearch(e.target.value)}
                placeholder="Search notes..."
                aria-label="Search project notes"
                className="h-9 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8.5 text-sm"
              />
            </div>

            <Popover>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className={cn(
                    'h-9 rounded-lg border-slate-200/90 dark:border-slate-700 px-3 text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0',
                    activeNoteFilterCount > 0 && 'border-[#0c6b53]/50 bg-emerald-50/60 text-[#0c6b53] dark:bg-emerald-950/30 dark:text-emerald-300',
                  )}
                >
                  <SlidersHorizontal className="mr-1.5 h-3.5 w-3.5" />
                  Filter{activeNoteFilterCount > 0 ? ` (${activeNoteFilterCount})` : ''}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-64 space-y-3">
                <div className="space-y-1.5">
                  <Label className="text-xs text-slate-500">Author</Label>
                  <Select value={noteAuthorFilter} onValueChange={setNoteAuthorFilter}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All authors</SelectItem>
                      {noteAuthorOptions.map(([id, name]) => (
                        <SelectItem key={id} value={id}>
                          {name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs text-slate-500">Timeframe</Label>
                  <Select value={noteDateFilter} onValueChange={(v) => setNoteDateFilter(v as 'all' | '7d' | '30d')}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All dates</SelectItem>
                      <SelectItem value="7d">Last 7 days</SelectItem>
                      <SelectItem value="30d">Last 30 days</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs text-slate-500">Order</Label>
                  <Select value={noteSort} onValueChange={(v) => setNoteSort(v as 'newest' | 'oldest')}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="newest">Newest first</SelectItem>
                      <SelectItem value="oldest">Oldest first</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {activeNoteFilterCount > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setNoteAuthorFilter('all');
                      setNoteDateFilter('all');
                      setNoteSort('newest');
                    }}
                    className="h-8 w-full text-xs text-slate-500"
                  >
                    Reset filters
                  </Button>
                )}
              </PopoverContent>
            </Popover>
          </div>

          {/* Chronological Date-Grouped Notes List */}
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {groupedVisibleNotes.length === 0 ? (
              <div className="px-5 py-12 text-center">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  {noteSearch.trim() || activeNoteFilterCount > 0
                    ? 'No notes match your search.'
                    : 'No project file notes yet.'}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {noteSearch.trim() || activeNoteFilterCount > 0
                    ? 'Try clearing your search or filters.'
                    : 'Capture client confirmations, field briefings, or supplier updates here.'}
                </p>
                <div className="mt-3 flex justify-center">
                  {noteSearch.trim() || activeNoteFilterCount > 0 ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setNoteSearch('');
                        setNoteAuthorFilter('all');
                        setNoteDateFilter('all');
                        setNoteSort('newest');
                      }}
                    >
                      Clear filters
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setSelectedNote(null);
                        setIsNoteDrawerOpen(true);
                      }}
                    >
                      <Plus className="mr-1.5 h-3.5 w-3.5" />
                      Add first file note
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              groupedVisibleNotes.map((group) => (
                <div key={group.dateKey} className="px-5 py-3">
                  <p className="mb-2 text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                    {group.dateLabel}
                  </p>
                  <div className="space-y-1">
                    {group.items.map((note) => {
                      const noteDate = toValidDate(note.createdAt || note.updatedAt || note.start);
                      const authorFull = workerNameById.get(note.workerId || note.userId) || 'Team';
                      const authorShort = formatShortAuthorName(authorFull);
                      const summary = (note.description || note.notes || '').trim();

                      return (
                        <button
                          key={note.id}
                          type="button"
                          onClick={() => {
                            setSelectedNote(note);
                            setIsNoteDrawerOpen(true);
                          }}
                          className="group flex w-full items-start justify-between gap-3 rounded-xl px-2.5 py-2 text-left transition-colors duration-150 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/25"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[13.5px] font-semibold leading-snug text-slate-900 dark:text-slate-100 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-300 transition-colors">
                              {note.title}
                            </p>
                            {summary && (
                              <p className="mt-0.5 line-clamp-1 text-xs text-slate-600 dark:text-slate-400">
                                {summary}
                              </p>
                            )}
                            <p className="mt-1 text-[11.5px] text-slate-400 dark:text-slate-500 tabular-nums">
                              {authorShort}
                              <span aria-hidden="true"> · </span>
                              {format(noteDate, 'h:mm a')}
                            </p>
                          </div>
                          <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-slate-300 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#0c6b53] dark:text-slate-600 dark:group-hover:text-emerald-300" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Notes Footer */}
          {filteredNotes.length > 0 && (
            <div className="border-t border-slate-100 dark:border-slate-800 px-5 py-3">
              <button
                type="button"
                onClick={() => setShowAllNotes((prev) => !prev)}
                className="flex w-full items-center justify-between text-xs font-semibold text-[#0c6b53] dark:text-emerald-400 transition-opacity hover:opacity-80"
              >
                <span className="tabular-nums">
                  {showAllNotes && filteredNotes.length > PREVIEW_NOTES_LIMIT
                    ? `Show recent notes`
                    : `View all ${filteredNotes.length} ${filteredNotes.length === 1 ? 'note' : 'notes'}`}
                </span>
                <ChevronRight
                  className={cn(
                    'h-4 w-4 transition-transform duration-150',
                    showAllNotes && filteredNotes.length > PREVIEW_NOTES_LIMIT && 'rotate-90',
                  )}
                />
              </button>
            </div>
          )}
        </section>

        {/* Right Card: Project documents */}
        <section
          aria-label="Project documents"
          className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] lg:col-span-7"
        >
          {/* Card Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4 pb-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <OgeemoIcon name="document-manager" framed={false} className="h-6 w-6 shrink-0" />
              <h3 className="truncate text-[16px] font-bold text-slate-900 dark:text-slate-100">
                Project documents
              </h3>
              <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                {documents.length}
              </span>
            </div>

            <Button
              type="button"
              size="sm"
              onClick={() => setIsUploadDialogOpen(true)}
              className="h-9 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-4 text-xs font-semibold shadow-xs whitespace-nowrap shrink-0"
            >
              <Upload className="mr-1.5 h-3.5 w-3.5" />
              Upload document
            </Button>
          </div>

          {/* Search & Composable Filters Toolbar */}
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 dark:border-slate-800 px-5 pb-3.5">
            <div className="relative min-w-[180px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <Input
                type="search"
                value={docSearch}
                onChange={(e) => setDocSearch(e.target.value)}
                placeholder="Search documents..."
                aria-label="Search project documents"
                className="h-9 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8.5 text-sm"
              />
            </div>

            <Select value={docCategoryFilter} onValueChange={setDocCategoryFilter}>
              <SelectTrigger
                aria-label="Filter by document category"
                className="h-9 w-[140px] rounded-lg border-slate-200/90 dark:border-slate-700 text-xs font-medium"
              >
                <SelectValue placeholder="All categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All categories</SelectItem>
                {availableCategories.map((cat) => (
                  <SelectItem key={cat} value={cat}>
                    {cat}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={docSourceFilter} onValueChange={setDocSourceFilter}>
              <SelectTrigger
                aria-label="Filter by document source"
                className="h-9 w-[124px] rounded-lg border-slate-200/90 dark:border-slate-700 text-xs font-medium"
              >
                <SelectValue placeholder="All sources" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All sources</SelectItem>
                <SelectItem value="generated">Generated</SelectItem>
                <SelectItem value="uploaded">Uploaded</SelectItem>
                <SelectItem value="google_drive">Google Drive</SelectItem>
                <SelectItem value="linked">Linked</SelectItem>
              </SelectContent>
            </Select>

            <Popover>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className={cn(
                    'h-9 rounded-lg border-slate-200/90 dark:border-slate-700 px-3 text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0',
                    activeDocMoreFilterCount > 0 &&
                      'border-[#0c6b53]/50 bg-emerald-50/60 text-[#0c6b53] dark:bg-emerald-950/30 dark:text-emerald-300',
                  )}
                >
                  <SlidersHorizontal className="mr-1.5 h-3.5 w-3.5" />
                  More filters{activeDocMoreFilterCount > 0 ? ` (${activeDocMoreFilterCount})` : ''}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-64 space-y-3">
                <div className="space-y-1.5">
                  <Label className="text-xs text-slate-500">File type</Label>
                  <Select value={docFileTypeFilter} onValueChange={setDocFileTypeFilter}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All file types</SelectItem>
                      {(['PDF', 'Image', 'Document', 'Spreadsheet', 'Email', 'Presentation'] as FileTypeBucket[]).map(
                        (bucket) => (
                          <SelectItem key={bucket} value={bucket}>
                            {bucket}
                          </SelectItem>
                        ),
                      )}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs text-slate-500">Sort by</Label>
                  <Select value={docSort} onValueChange={(v) => setDocSort(v as 'newest' | 'oldest' | 'title')}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="newest">Newest first</SelectItem>
                      <SelectItem value="oldest">Oldest first</SelectItem>
                      <SelectItem value="title">Name A–Z</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <label className="flex cursor-pointer items-center gap-2 pt-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <Checkbox
                    checked={docFavoritesOnly}
                    onCheckedChange={(checked) => setDocFavoritesOnly(Boolean(checked))}
                  />
                  Favorites only
                </label>

                {activeDocMoreFilterCount > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setDocFileTypeFilter('all');
                      setDocFavoritesOnly(false);
                      setDocSort('newest');
                    }}
                    className="h-8 w-full text-xs text-slate-500"
                  >
                    Reset more filters
                  </Button>
                )}
              </PopoverContent>
            </Popover>
          </div>

          {/* Documents Table */}
          <div className="overflow-x-auto">
            <Table className="min-w-[540px]">
              <TableHeader>
                <TableRow className="border-b border-slate-200/70 dark:border-slate-800 bg-[#eef5f2] dark:bg-slate-800/60 hover:bg-[#eef5f2] dark:hover:bg-slate-800/60">
                  <TableHead className="h-10 pl-5 text-xs font-semibold text-[#23433a] dark:text-slate-200">
                    Document
                  </TableHead>
                  <TableHead className="h-10 text-xs font-semibold text-[#23433a] dark:text-slate-200">
                    Source
                  </TableHead>
                  <TableHead className="h-10 text-xs font-semibold text-[#23433a] dark:text-slate-200">
                    Date
                  </TableHead>
                  <TableHead className="h-10 text-xs font-semibold text-[#23433a] dark:text-slate-200">
                    Version
                  </TableHead>
                  <TableHead className="h-10 w-10 pr-4">
                    <span className="sr-only">Open</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleDocuments.length === 0 ? (
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={5} className="py-12 text-center">
                      <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                        {docSearch.trim() ||
                        docCategoryFilter !== 'all' ||
                        docSourceFilter !== 'all' ||
                        activeDocMoreFilterCount > 0
                          ? 'No documents match your filters.'
                          : 'No project documents yet.'}
                      </p>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {docSearch.trim() ||
                        docCategoryFilter !== 'all' ||
                        docSourceFilter !== 'all' ||
                        activeDocMoreFilterCount > 0
                          ? 'Try adjusting or clearing your document filters.'
                          : 'Upload contracts, site photos, or approvals — generated invoices and quotes appear automatically.'}
                      </p>
                      <div className="mt-3 flex justify-center gap-2">
                        {docSearch.trim() ||
                        docCategoryFilter !== 'all' ||
                        docSourceFilter !== 'all' ||
                        activeDocMoreFilterCount > 0 ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="rounded-xl"
                            onClick={() => {
                              setDocSearch('');
                              setDocCategoryFilter('all');
                              setDocSourceFilter('all');
                              setDocFileTypeFilter('all');
                              setDocFavoritesOnly(false);
                            }}
                          >
                            Clear filters
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => setIsUploadDialogOpen(true)}
                            className="h-9 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-4 text-xs font-semibold shadow-xs"
                          >
                            <Upload className="mr-1.5 h-3.5 w-3.5" />
                            Upload first document
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  visibleDocuments.map((docRow) => {
                    const sourceLabel = getSourceDisplayLabel(docRow.source);
                    const isGenerated = docRow.source === 'generated';

                    return (
                      <TableRow
                        key={docRow.id}
                        onClick={() => setSelectedDocId(docRow.id)}
                        className="group cursor-pointer border-b border-slate-100 dark:border-slate-800/80 transition-colors duration-150 hover:bg-emerald-50/35 dark:hover:bg-emerald-950/20"
                      >
                        <TableCell className="py-3 pl-5">
                          <div className="flex items-center gap-3 min-w-0">
                            <FileTypeBadgeIcon badge={docRow.fileBadge} />
                            <div className="min-w-0">
                              <p className="truncate text-[14px] font-semibold leading-snug text-slate-900 dark:text-slate-100 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-300 transition-colors">
                                {docRow.title}
                              </p>
                              <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                                {docRow.category}
                              </p>
                            </div>
                          </div>
                        </TableCell>

                        <TableCell className="py-3 text-xs whitespace-nowrap">
                          <span
                            className={cn(
                              isGenerated
                                ? 'font-semibold text-[#0c6b53] dark:text-emerald-400'
                                : 'font-normal text-slate-600 dark:text-slate-400',
                            )}
                          >
                            {sourceLabel}
                          </span>
                        </TableCell>

                        <TableCell className="py-3 text-xs tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-300">
                          {format(docRow.date, 'MMM d, yyyy')}
                        </TableCell>

                        <TableCell className="py-3 text-xs tabular-nums whitespace-nowrap text-slate-600 dark:text-slate-400">
                          {docRow.version}
                        </TableCell>

                        <TableCell className="py-3 pr-4 text-right">
                          <ChevronRight className="inline-block h-4 w-4 text-slate-300 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#0c6b53] dark:text-slate-600 dark:group-hover:text-emerald-300" />
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* Documents Footer */}
          {filteredDocuments.length > 0 && (
            <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 px-5 py-3">
              <button
                type="button"
                onClick={() => setShowAllDocs((prev) => !prev)}
                className="text-xs font-semibold text-[#0c6b53] dark:text-emerald-400 transition-opacity hover:opacity-80 tabular-nums"
              >
                {showAllDocs && filteredDocuments.length > PREVIEW_DOCS_LIMIT
                  ? 'Show recent documents'
                  : `View all ${filteredDocuments.length} ${filteredDocuments.length === 1 ? 'document' : 'documents'}`}
              </button>
              <button
                type="button"
                onClick={cycleDocSort}
                title="Click to change document sort order"
                className="text-xs text-slate-400 transition-colors hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-300"
              >
                {docSortLabel}
              </button>
            </div>
          )}
        </section>
      </div>

      {/* Inline Project File Note Drawer */}
      <ProjectNoteDrawer
        open={isNoteDrawerOpen}
        onOpenChange={setIsNoteDrawerOpen}
        project={project}
        noteToEdit={selectedNote}
        contacts={contacts}
        workers={workers}
        onSaved={onRefreshNotes}
      />

      {/* Project-Linked Upload Document Dialog */}
      <UploadDocumentDialog
        open={isUploadDialogOpen}
        onOpenChange={setIsUploadDialogOpen}
        folders={docFolders}
        defaultFolderId={defaultUploadFolderId}
        contacts={contacts}
        projects={projects}
        defaultContactId={projectContactId}
        defaultProjectId={project.id}
        onFileUploaded={async () => {
          await onRefreshDocuments();
        }}
      />

      {/* Document Detail & Metadata Drawer */}
      <DocumentDetailDrawer
        doc={selectedDoc}
        open={Boolean(selectedDoc)}
        onOpenChange={(open) => {
          if (!open) setSelectedDocId(null);
        }}
        folders={docFolders}
        contacts={contacts}
        projects={projects}
        userInitials={userInitials}
        hasGoogleAccessToken={Boolean(accessToken)}
        onToggleFavorite={handleToggleFavorite}
        onSaveFileMetadata={handleSaveFileMetadata}
        onDeleteFile={handleDeleteFile}
      />
    </div>
  );
}
