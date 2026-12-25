'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useDrag, useDrop } from 'react-dnd';
import { format, isToday, subDays, startOfYear } from 'date-fns';
import {
  Folder,
  LoaderCircle,
  FolderPlus,
  ChevronRight,
  ChevronDown,
  MoreVertical,
  Trash2,
  Pencil,
  FilePlus,
  FileText,
  Sheet,
  Presentation,
  ArrowDownAZ,
  ArrowUpZA,
  Link as LinkIcon,
  Undo2,
  HardDrive,
  ExternalLink,
  CheckCircle2,
  LogOut,
  Plus,
  AlertCircle,
  Search,
  Star,
  PanelLeft,
  X,
  SlidersHorizontal,
  Wand2,
  Upload,
  Download,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { OgeemoIcon, OgeemoInfoIcon as Info } from '@/components/icons/ogeemo-icons';
import { ScrollArea } from '@/components/ui/scroll-area';
import { type DocumentCategory, type DocumentSource, type FileItem, type FolderItem } from '@/data/files';
import { type Contact } from '@/data/contacts';
import { type Project } from '@/types/calendar-types';
import { useToast } from '@/hooks/use-toast';
import { getFolders, addFolder, updateFolder, deleteFolders, ensureDocumentSystemFolders } from '@/core/file-manager-folders';
import { getFiles, deleteFiles, updateFile, addFileRecord } from '@/core/file-service';
import { getContacts } from '@/services/contact-service';
import { getProjects } from '@/services/project-service';
import { getInvoices, getQuotes, getWorkOrders, type Invoice, type Quote, type WorkOrder } from '@/core/accounting-service';
import { restoreArchive } from '@/services/restore-service';
import { safeDriveHref } from '@/lib/drive-links';
import { pathToFolder } from '@/lib/document-folder-delete';
import { isArchiveFileName } from '@/lib/task-restore';
import { useAuth } from '@/context/auth-context';
import { cn } from '@/lib/utils';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '../ui/label';
import { Input } from '../ui/input';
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Checkbox } from '../ui/checkbox';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { GoogleSignInButton } from '@/components/google/google-sign-in-button';
import { CreateWorkspaceDocDialog } from './create-workspace-doc-dialog';
import { GoogleWorkspaceBrowserDialog } from './google-workspace-browser-dialog';
import { FileTypeBadgeIcon } from './file-type-badge-icon';
import { DocumentDetailDrawer } from './document-detail-drawer';
import { UploadDocumentDialog } from './upload-document-dialog';
import { BackupExportDialog } from './backup-export-dialog';
import {
  createDriveWorkspaceItem,
  extractDriveFileIdFromUrl,
  extractDriveFolderIdFromUrl,
  GoogleWorkspaceAuthError,
  renameDriveItem,
  trashDriveItem,
  type GoogleDriveItem,
  type WorkspaceCreateKind,
} from '@/lib/google-drive-api';
import {
  DOCUMENT_CATEGORIES,
  FILE_TYPE_BUCKETS,
  formatStandardDocumentName,
  getSourceDisplayLabel,
  getUserInitials,
  type FileTypeBucket,
} from '@/lib/document-naming';
import {
  buildFileDocumentRow,
  buildGeneratedDocumentRows,
  type DocumentSmartTab,
  type UnifiedDocumentRow,
} from '@/lib/generated-documents';

const ItemTypes = {
  FILE: 'file',
  FOLDER: 'folder',
};

type DroppableItem = (FileItem & { type?: string }) | (FolderItem & { type: 'folder' });
type DateRangeFilter = 'all' | 'today' | '7d' | '30d' | 'year';
type SortMode = 'newest' | 'oldest' | 'title_asc';

const newFileSchema = z.object({
  fileName: z.string().min(1, 'Document title is required.'),
  fileUrl: z.string().min(1, 'A URL is required.').url('Please enter a valid URL.'),
  targetFolderId: z.string().min(1, 'Please select a folder.'),
  category: z.string().optional(),
  relatedContactId: z.string().optional(),
  useStandardizedNaming: z.boolean().optional(),
});

type NewFileFormData = z.infer<typeof newFileSchema>;

const SMART_TABS: Array<{ id: DocumentSmartTab; label: string; hasStar?: boolean }> = [
  { id: 'all', label: 'All documents' },
  { id: 'customers', label: 'Customers' },
  { id: 'projects', label: 'Projects' },
  { id: 'business', label: 'Business records' },
  { id: 'favorites', label: 'Favourites', hasStar: true },
];

const DraggableFileRow = ({
  file,
  isHighlighted,
  children,
}: {
  file?: FileItem;
  isHighlighted?: boolean;
  children: React.ReactNode;
}) => {
  const [{ isDragging }, drag] = useDrag(
    () => ({
      type: ItemTypes.FILE,
      item: file ?? { id: '' },
      canDrag: Boolean(file),
      collect: (monitor) => ({
        isDragging: !!monitor.isDragging(),
      }),
    }),
    [file]
  );

  return (
    <div
      ref={(node) => {
        if (file) drag(node);
      }}
      className={cn(
        isDragging && 'opacity-50',
        isHighlighted && 'bg-teal-50/70 ring-2 ring-teal-600 ring-inset dark:bg-teal-950/40'
      )}
    >
      {children}
    </div>
  );
};

const FolderTreeItem = ({
  folder,
  allFolders,
  fileCountByFolder,
  level = 0,
  selectedFolderId,
  expandedFolders,
  onSelectFolder,
  onToggleExpand,
  onRenameStart,
  onDrop,
  onAddSubfolder,
  onLinkDrive,
  onDelete,
  renamingFolderId,
  renameInputValue,
  onRenameChange,
  onRenameConfirm,
  onRenameCancel,
  sortDirection,
}: {
  folder: FolderItem;
  allFolders: FolderItem[];
  fileCountByFolder: Map<string, number>;
  level?: number;
  selectedFolderId: string;
  expandedFolders: Set<string>;
  onSelectFolder: (id: string) => void;
  onToggleExpand: (id: string) => void;
  onRenameStart: (folder: FolderItem) => void;
  onDrop: (item: DroppableItem, targetFolderId: string) => void;
  onAddSubfolder: (parentId: string) => void;
  onLinkDrive: (folder: FolderItem) => void;
  onDelete: (folder: FolderItem) => void;
  renamingFolderId: string | null;
  renameInputValue: string;
  onRenameChange: (val: string) => void;
  onRenameConfirm: () => void;
  onRenameCancel: () => void;
  sortDirection: 'asc' | 'desc';
}) => {
  const hasChildren = allFolders.some((f) => f.parentId === folder.id);
  const isExpanded = expandedFolders.has(folder.id);
  const isRenaming = renamingFolderId === folder.id;
  const isSystem = !!folder.isSystem;
  const count = fileCountByFolder.get(folder.id) || 0;

  const [{ isDragging }, drag] = useDrag(
    () => ({
      type: ItemTypes.FOLDER,
      item: { ...folder, type: 'folder' },
      canDrag: !isRenaming && !isSystem,
      collect: (monitor) => ({ isDragging: !!monitor.isDragging() }),
    }),
    [folder, isRenaming, isSystem]
  );

  const [{ canDrop, isOver }, drop] = useDrop(
    () => ({
      accept: [ItemTypes.FILE, ItemTypes.FOLDER],
      drop: (item: DroppableItem) => onDrop(item, folder.id),
      collect: (monitor) => ({
        isOver: monitor.isOver({ shallow: true }),
        canDrop: monitor.canDrop(),
      }),
    }),
    [folder.id, onDrop]
  );

  const handleFolderClick = () => {
    if (isRenaming) return;
    onSelectFolder(folder.id);
  };

  return (
    <div style={{ marginLeft: level > 0 ? '0.85rem' : '0' }} className="my-0.5">
      <div
        ref={(node) => {
          drag(drop(node));
        }}
        className={cn(
          'flex items-center justify-between rounded-md h-8 group px-1 transition-colors',
          isRenaming
            ? 'bg-background ring-1 ring-teal-600'
            : selectedFolderId === folder.id
              ? 'bg-teal-50 text-teal-900 dark:bg-teal-950/60 dark:text-teal-200 font-medium'
              : 'hover:bg-slate-100 dark:hover:bg-slate-800/70 text-slate-700 dark:text-slate-300',
          isOver && canDrop && 'bg-teal-100/80 ring-1 ring-teal-600 dark:bg-teal-900/50',
          isDragging && 'opacity-50'
        )}
      >
        <div className="flex items-center flex-1 min-w-0 h-full cursor-pointer" onClick={handleFolderClick}>
          {hasChildren ? (
            <button
              type="button"
              className="p-0.5 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700/70"
              onClick={(e) => {
                e.stopPropagation();
                onToggleExpand(folder.id);
              }}
              aria-label={isExpanded ? 'Collapse folder' : 'Expand folder'}
            >
              <ChevronRight className={cn('h-3.5 w-3.5 shrink-0 transition-transform text-slate-400', isExpanded && 'rotate-90')} />
            </button>
          ) : (
            <div className="w-4 shrink-0" />
          )}
          <Folder
            className={cn(
              'h-3.5 w-3.5 ml-1 shrink-0',
              selectedFolderId === folder.id
                ? 'text-teal-700 dark:text-teal-400'
                : isSystem
                  ? 'text-slate-500 dark:text-slate-400'
                  : 'text-teal-600/80 dark:text-teal-500'
            )}
          />
          {isRenaming ? (
            <Input
              autoFocus
              value={renameInputValue}
              onChange={(e) => onRenameChange(e.target.value)}
              onBlur={onRenameConfirm}
              onKeyDown={(e) => {
                if (e.key === 'Enter') onRenameConfirm();
                if (e.key === 'Escape') onRenameCancel();
              }}
              className="h-6 py-0 px-1.5 text-xs font-medium bg-transparent ml-1.5"
              onClick={(e) => e.stopPropagation()}
            />
          ) : (
            <span className={cn('text-xs truncate ml-1.5 flex-1', isSystem && 'font-semibold')}>
              {folder.name}
            </span>
          )}
          {!isRenaming && count > 0 && (
            <span className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums pr-1">
              {count}
            </span>
          )}
        </div>
        <div className="flex items-center shrink-0">
          {safeDriveHref(folder.driveLink) && (
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6 shrink-0"
              title="Open linked Google Drive folder"
              onClick={(e) => {
                e.stopPropagation();
                window.open(safeDriveHref(folder.driveLink)!, '_blank', 'noopener,noreferrer');
              }}
            >
              <LinkIcon className="h-3 w-3 text-blue-600" />
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
              <Button variant="ghost" size="icon" className="h-6 w-6 shrink-0 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity">
                <MoreVertical className="h-3.5 w-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
              <DropdownMenuItem onSelect={() => onAddSubfolder(folder.id)}>
                <FolderPlus className="mr-2 h-4 w-4" />
                Create subfolder
              </DropdownMenuItem>
              {!isSystem && (
                <DropdownMenuItem onSelect={() => onRenameStart(folder)}>
                  <Pencil className="mr-2 h-4 w-4" />
                  Rename
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onSelect={() => onLinkDrive(folder)}>
                <LinkIcon className="mr-2 h-4 w-4" />
                Link Google Drive Folder
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {!isSystem ? (
                <DropdownMenuItem
                  className="text-destructive"
                  onSelect={(e) => {
                    e.stopPropagation();
                    onDelete(folder);
                  }}
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Delete
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem disabled className="text-xs text-muted-foreground italic">
                  Protected System Folder
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      {isExpanded &&
        allFolders
          .filter((f) => f.parentId === folder.id)
          .sort((a, b) => (sortDirection === 'asc' ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name)))
          .map((child) => (
            <FolderTreeItem
              key={child.id}
              folder={child}
              allFolders={allFolders}
              fileCountByFolder={fileCountByFolder}
              level={level + 1}
              selectedFolderId={selectedFolderId}
              expandedFolders={expandedFolders}
              onSelectFolder={onSelectFolder}
              onToggleExpand={onToggleExpand}
              onRenameStart={onRenameStart}
              onDrop={onDrop}
              onAddSubfolder={onAddSubfolder}
              onLinkDrive={onLinkDrive}
              onDelete={onDelete}
              renamingFolderId={renamingFolderId}
              renameInputValue={renameInputValue}
              onRenameChange={onRenameChange}
              onRenameConfirm={onRenameConfirm}
              onRenameCancel={onRenameCancel}
              sortDirection={sortDirection}
            />
          ))}
    </div>
  );
};

export function FilesView() {
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [files, setFiles] = useState<FileItem[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Smart view tabs, filters & folder sidebar toggle
  const [activeTab, setActiveTab] = useState<DocumentSmartTab>('all');
  const [showFolderTree, setShowFolderTree] = useState(true);
  const [selectedFolderId, setSelectedFolderId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [fileTypeFilter, setFileTypeFilter] = useState<string>('all');
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<DateRangeFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [favoriteGeneratedIds, setFavoriteGeneratedIds] = useState<Set<string>>(new Set());

  // Detail drawer state
  const [selectedDetailDocId, setSelectedDetailDocId] = useState<string | null>(null);

  // Folder & file action dialogs
  const [isNewFolderDialogOpen, setIsNewFolderDialogOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderParentId, setNewFolderParentId] = useState<string | null>(null);
  const [newFolderDriveLink, setNewFolderDriveLink] = useState('');
  const [alsoCreateInDrive, setAlsoCreateInDrive] = useState(false);
  const [isNewFileDialogOpen, setIsNewFileDialogOpen] = useState(false);
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [folderToDelete, setFolderToDelete] = useState<FolderItem | null>(null);
  const [fileToDelete, setFileToDelete] = useState<FileItem | null>(null);
  const [renamingFolder, setRenamingFolder] = useState<FolderItem | null>(null);
  const [renameInputValue, setRenameInputValue] = useState('');
  const [renamingFile, setRenamingFile] = useState<FileItem | null>(null);
  const [renameFileValue, setRenameFileValue] = useState('');
  const [isDriveLinkDialogOpen, setIsDriveLinkDialogOpen] = useState(false);
  const [folderToLink, setFolderToLink] = useState<FolderItem | null>(null);
  const [driveFolderLink, setDriveFolderLink] = useState('');
  const [driveFolderGoogleId, setDriveFolderGoogleId] = useState<string | undefined>(undefined);
  const [isDriveFileLinkDialogOpen, setIsDriveFileLinkDialogOpen] = useState(false);
  const [driveFileLink, setDriveFileLink] = useState('');
  const [fileToLink, setFileToLink] = useState<FileItem | null>(null);
  const [selectedFileIds, setSelectedFileIds] = useState<string[]>([]);
  const [isBulkDeleteAlertOpen, setIsBulkDeleteAlertOpen] = useState(false);
  const [folderSortDirection, setFolderSortDirection] = useState<'asc' | 'desc'>('asc');
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());

  const [isConnectingWorkspace, setIsConnectingWorkspace] = useState(false);
  const [workspaceNotice, setWorkspaceNotice] = useState<string | null>(null);
  const [isCreateWorkspaceOpen, setIsCreateWorkspaceOpen] = useState(false);
  const [createWorkspaceKind, setCreateWorkspaceKind] = useState<WorkspaceCreateKind>('doc');
  const [isDriveBrowserOpen, setIsDriveBrowserOpen] = useState(false);
  const [isDriveFolderPickerOpen, setIsDriveFolderPickerOpen] = useState(false);
  const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false);
  const [isBackupExportOpen, setIsBackupExportOpen] = useState(false);

  const [pendingDriveRename, setPendingDriveRename] = useState<{ file: FileItem; newName: string } | null>(null);
  const [isSyncingDriveRename, setIsSyncingDriveRename] = useState(false);
  const [fileToTrashInDrive, setFileToTrashInDrive] = useState<FileItem | null>(null);
  const [isTrashingInDrive, setIsTrashingInDrive] = useState(false);

  const { user, accessToken, connectGoogleWorkspace, clearGoogleAccessToken } = useAuth();
  const { toast } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();
  const highlightedId = searchParams ? searchParams.get('highlight') : null;
  const fileRefs = useRef<Map<string, HTMLDivElement | null>>(new Map());
  const appliedHighlight = useRef<string | null>(null);

  const userInitials = useMemo(
    () => getUserInitials(user?.displayName, user?.email),
    [user?.displayName, user?.email]
  );

  const form = useForm<NewFileFormData>({
    resolver: zodResolver(newFileSchema),
    defaultValues: {
      fileName: '',
      fileUrl: '',
      targetFolderId: 'all',
      category: 'Document',
      relatedContactId: 'none',
      useStandardizedNaming: true,
    },
  });

  // Load persisted generated-doc favourites per user
  useEffect(() => {
    if (!user) return;
    try {
      const raw = window.localStorage.getItem(`ogeemo_fav_generated_docs_${user.uid}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setFavoriteGeneratedIds(new Set(parsed.filter((v): v is string => typeof v === 'string')));
        }
      }
    } catch {
      // Ignore storage read errors
    }
  }, [user]);

  const loadData = useCallback(async () => {
    if (!user) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const [allFolders, fetchedFiles, fetchedContacts, fetchedProjects, fetchedInvoices, fetchedQuotes, fetchedWorkOrders] =
        await Promise.all([
          ensureDocumentSystemFolders(user.uid),
          getFiles(user.uid),
          getContacts(user.uid).catch(() => [] as Contact[]),
          getProjects(user.uid).catch(() => [] as Project[]),
          getInvoices(user.uid).catch(() => [] as Invoice[]),
          getQuotes(user.uid).catch(() => [] as Quote[]),
          getWorkOrders(user.uid).catch(() => [] as WorkOrder[]),
        ]);

      setFolders(allFolders);
      setFiles(fetchedFiles);
      setContacts(fetchedContacts);
      setProjects(fetchedProjects);
      setInvoices(fetchedInvoices);
      setQuotes(fetchedQuotes);
      setWorkOrders(fetchedWorkOrders);

      if (allFolders.length > 0) {
        const rootFolder = allFolders.find((f) => !f.parentId);
        if (rootFolder) setExpandedFolders((prev) => (prev.size > 0 ? prev : new Set([rootFolder.id])));
      }
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Error', description: error.message });
    } finally {
      setIsLoading(false);
    }
  }, [user, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Lookup maps for unified rows
  const folderMap = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders]);
  const contactById = useMemo(() => new Map(contacts.map((c) => [c.id, c])), [contacts]);
  const contactByDocFolderId = useMemo(() => {
    const map = new Map<string, Contact>();
    for (const c of contacts) {
      if (c.documentFolderId) map.set(c.documentFolderId, c);
    }
    return map;
  }, [contacts]);
  const projectById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  // Descendant folder IDs so selecting a parent folder (e.g., Clients) shows files in nested contact folders too
  const selectedFolderSubtreeIds = useMemo(() => {
    if (selectedFolderId === 'all') return null;
    const set = new Set<string>([selectedFolderId]);
    let added = true;
    while (added) {
      added = false;
      for (const f of folders) {
        if (f.parentId && set.has(f.parentId) && !set.has(f.id)) {
          set.add(f.id);
          added = true;
        }
      }
    }
    return set;
  }, [folders, selectedFolderId]);

  const fileCountByFolder = useMemo(() => {
    const counts = new Map<string, number>();
    for (const f of files) {
      if (!f.folderId) continue;
      counts.set(f.folderId, (counts.get(f.folderId) || 0) + 1);
    }
    return counts;
  }, [files]);

  // Combine stored files + live Ogeemo generated records
  const allUnifiedRows = useMemo<UnifiedDocumentRow[]>(() => {
    const fileRows = files.map((file) =>
      buildFileDocumentRow({
        file,
        folderMap,
        contactById,
        contactByDocFolderId,
        projectById,
        userInitials,
      })
    );

    const generatedRows = buildGeneratedDocumentRows({
      invoices,
      quotes,
      workOrders,
      projects,
      contactById,
      favoriteGeneratedIds,
      userInitials,
    });

    return [...fileRows, ...generatedRows];
  }, [
    files,
    folderMap,
    contactById,
    contactByDocFolderId,
    projectById,
    userInitials,
    invoices,
    quotes,
    workOrders,
    projects,
    favoriteGeneratedIds,
  ]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const now = new Date();
    const sevenDaysAgo = subDays(now, 7);
    const thirtyDaysAgo = subDays(now, 30);
    const yearStart = startOfYear(now);

    const filtered = allUnifiedRows.filter((row) => {
      // Folder tree filter
      if (selectedFolderSubtreeIds) {
        if (!row.folderId || !selectedFolderSubtreeIds.has(row.folderId)) return false;
      }

      // Smart view tab filter
      if (activeTab === 'favorites') {
        if (!row.isFavorite) return false;
      } else if (activeTab !== 'all') {
        if (!row.scopes.includes(activeTab)) return false;
      }

      // Category filter
      if (categoryFilter !== 'all' && row.category !== categoryFilter) return false;

      // File type filter
      if (fileTypeFilter !== 'all' && row.fileTypeBucket !== fileTypeFilter) return false;

      // Source filter
      if (sourceFilter !== 'all' && row.source !== sourceFilter) return false;

      // Date range filter
      if (dateFilter !== 'all') {
        if (dateFilter === 'today' && !isToday(row.date)) return false;
        if (dateFilter === '7d' && row.date < sevenDaysAgo) return false;
        if (dateFilter === '30d' && row.date < thirtyDaysAgo) return false;
        if (dateFilter === 'year' && row.date < yearStart) return false;
      }

      // Search query across title, archive name, related customer/project, category
      if (q) {
        const haystack = `${row.title} ${row.subtitle} ${row.relatedPrimary} ${row.relatedSecondary} ${row.category} ${row.fileBadge}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });

    return filtered.sort((a, b) => {
      if (sortMode === 'title_asc') return a.title.localeCompare(b.title);
      if (sortMode === 'oldest') return a.date.getTime() - b.date.getTime();
      return b.date.getTime() - a.date.getTime();
    });
  }, [
    allUnifiedRows,
    selectedFolderSubtreeIds,
    activeTab,
    categoryFilter,
    fileTypeFilter,
    sourceFilter,
    dateFilter,
    searchQuery,
    sortMode,
  ]);

  const selectedDetailDoc = useMemo(
    () => (selectedDetailDocId ? allUnifiedRows.find((r) => r.id === selectedDetailDocId) ?? null : null),
    [allUnifiedRows, selectedDetailDocId]
  );

  const visibleStoredFileIds = useMemo(
    () => filteredRows.filter((r) => r.kind === 'file').map((r) => r.id),
    [filteredRows]
  );

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    categoryFilter !== 'all' ||
    fileTypeFilter !== 'all' ||
    sourceFilter !== 'all' ||
    dateFilter !== 'all' ||
    selectedFolderId !== 'all';

  const existingGoogleFileIds = useMemo(() => {
    const ids = new Set<string>();
    for (const f of files) {
      if (f.googleFileId) ids.add(f.googleFileId);
      const extracted = extractDriveFileIdFromUrl(f.driveLink);
      if (extracted) ids.add(extracted);
    }
    return ids;
  }, [files]);

  const selectedFolderRecord = useMemo(
    () => (selectedFolderId === 'all' ? null : folders.find((f) => f.id === selectedFolderId) ?? null),
    [folders, selectedFolderId]
  );

  useEffect(() => {
    if (!highlightedId || isLoading || appliedHighlight.current === highlightedId) return;
    const folder = folders.find((f) => f.id === highlightedId);
    if (folder) {
      appliedHighlight.current = highlightedId;
      setShowFolderTree(true);
      setActiveTab('all');
      setSelectedFolderId(folder.id);
      setSelectedFileIds([]);
      setExpandedFolders((p) => new Set([...p, ...pathToFolder(folders, folder.id)]));
      return;
    }
    const file = files.find((f) => f.id === highlightedId);
    if (file) {
      appliedHighlight.current = highlightedId;
      setShowFolderTree(true);
      setActiveTab('all');
      setSelectedFolderId(file.folderId);
      setExpandedFolders((p) => new Set([...p, ...pathToFolder(folders, file.folderId)]));
      const timeoutId = setTimeout(() => {
        const rowElement = fileRefs.current.get(highlightedId);
        if (rowElement) rowElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 300);
      return () => clearTimeout(timeoutId);
    }
    appliedHighlight.current = highlightedId;
    toast({ variant: 'destructive', title: 'Folder not found', description: 'The folder this link points to no longer exists.' });
  }, [highlightedId, isLoading, files, folders, toast]);

  const handleToggleFavorite = useCallback(
    async (row: UnifiedDocumentRow) => {
      if (row.kind === 'generated') {
        setFavoriteGeneratedIds((prev) => {
          const next = new Set(prev);
          if (next.has(row.id)) next.delete(row.id);
          else next.add(row.id);
          if (user) {
            try {
              window.localStorage.setItem(
                `ogeemo_fav_generated_docs_${user.uid}`,
                JSON.stringify(Array.from(next))
              );
            } catch {
              // Ignore storage quota errors
            }
          }
          return next;
        });
        return;
      }

      if (!row.file) return;
      const nextFav = !row.file.isFavorite;
      setFiles((prev) => prev.map((f) => (f.id === row.file!.id ? { ...f, isFavorite: nextFav } : f)));
      try {
        await updateFile(row.file.id, { isFavorite: nextFav });
      } catch (error: any) {
        setFiles((prev) => prev.map((f) => (f.id === row.file!.id ? { ...f, isFavorite: !nextFav } : f)));
        toast({ variant: 'destructive', title: 'Could not update favourite', description: error?.message });
      }
    },
    [user, toast]
  );

  const handleSaveDetailMetadata = useCallback(
    async (file: FileItem, updates: Partial<Omit<FileItem, 'id' | 'userId' | 'content'>>) => {
      try {
        await updateFile(file.id, updates);
        setFiles((prev) =>
          prev.map((f) =>
            f.id === file.id
              ? {
                  ...f,
                  ...updates,
                  modifiedAt: new Date(),
                }
              : f
          )
        );
        toast({ title: 'Document Updated', description: `Saved details for "${updates.displayTitle || updates.name || file.name}".` });
      } catch (error: any) {
        toast({ variant: 'destructive', title: 'Could not save document', description: error?.message });
        throw error;
      }
    },
    [toast]
  );

  const handleOpenDocumentRow = useCallback(
    (row: UnifiedDocumentRow) => {
      if (row.kind === 'generated' && row.internalHref) {
        router.push(row.internalHref);
        return;
      }
      if (row.file) {
        const href = safeDriveHref(row.file.driveLink);
        if (href) {
          window.open(href, '_blank', 'noopener,noreferrer');
        } else {
          setSelectedDetailDocId(row.id);
        }
      }
    },
    [router]
  );

  const handleConnectWorkspace = async () => {
    if (isConnectingWorkspace) return;
    setIsConnectingWorkspace(true);
    setWorkspaceNotice(null);
    try {
      const token = await connectGoogleWorkspace();
      if (!token) {
        setWorkspaceNotice('Google sign-in was closed before finishing. Click Connect Google Workspace whenever you are ready.');
        return;
      }
      toast({
        title: 'Google Workspace Connected',
        description: 'You can now create Google Docs, Sheets, and Slides and browse Drive files right from Ogeemo.',
      });
    } catch (error: any) {
      const code = error?.code;
      if (code === 'auth/popup-blocked') {
        setWorkspaceNotice('Your browser blocked the Google sign-in pop-up. Please allow pop-ups for this site and try again.');
      } else {
        setWorkspaceNotice(error?.message || 'Could not connect Google Workspace. Please try again.');
      }
    } finally {
      setIsConnectingWorkspace(false);
    }
  };

  const handleOpenCreateWorkspace = (kind: WorkspaceCreateKind = 'doc') => {
    setCreateWorkspaceKind(kind);
    setIsCreateWorkspaceOpen(true);
  };

  const handleSelectFolder = useCallback((folderId: string) => {
    setSelectedFolderId(folderId);
    setSelectedFileIds([]);
  }, []);

  const handleToggleExpand = useCallback((folderId: string) => {
    setExpandedFolders((p) => {
      const n = new Set(p);
      if (n.has(folderId)) n.delete(folderId);
      else n.add(folderId);
      return n;
    });
  }, []);

  const handleDrop = useCallback(
    async (item: DroppableItem, newFolderId: string | null) => {
      if (!user) return;
      if (item.id === newFolderId) return;

      if ('type' in item && item.type === 'folder') {
        try {
          await updateFolder(item.id, { parentId: newFolderId });
          setFolders((prev) => prev.map((f) => (f.id === item.id ? { ...f, parentId: newFolderId } : f)));
          toast({ title: 'Folder Moved' });
        } catch (e: any) {
          toast({ variant: 'destructive', title: 'Error', description: e.message });
        }
      } else {
        const movedFile = item as FileItem;
        if (!newFolderId || movedFile.folderId === newFolderId) return;

        try {
          await updateFile(movedFile.id, { folderId: newFolderId });
          setFiles((prev) => prev.map((f) => (f.id === movedFile.id ? { ...f, folderId: newFolderId } : f)));
          toast({
            title: 'Document Moved',
            description: `Moved to ${folders.find((f) => f.id === newFolderId)?.name || 'folder'}.`,
          });
          setSelectedFileIds([]);
        } catch (e: any) {
          toast({ variant: 'destructive', title: 'Move Failed', description: e.message });
        }
      }
    },
    [user, toast, folders]
  );

  const [{ isOver: isOverRoot, canDrop: canDropRoot }, dropRoot] = useDrop(
    () => ({
      accept: [ItemTypes.FILE, ItemTypes.FOLDER],
      drop: (item: DroppableItem) => handleDrop(item, null),
      collect: (monitor) => ({
        isOver: monitor.isOver({ shallow: true }),
        canDrop: monitor.canDrop(),
      }),
    }),
    [handleDrop]
  );

  const handleRenameConfirm = useCallback(async () => {
    if (!renamingFolder || !renameInputValue.trim() || renamingFolder.name === renameInputValue.trim()) {
      setRenamingFolder(null);
      return;
    }
    try {
      await updateFolder(renamingFolder.id, { name: renameInputValue.trim() });
      setFolders((prev) => prev.map((f) => (f.id === renamingFolder.id ? { ...f, name: renameInputValue.trim() } : f)));
      toast({ title: 'Folder Renamed' });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message });
    } finally {
      setRenamingFolder(null);
    }
  }, [renamingFolder, renameInputValue, toast]);

  const handleFileRenameConfirm = useCallback(async () => {
    if (!renamingFile || !renameFileValue.trim() || renamingFile.name === renameFileValue.trim()) {
      setRenamingFile(null);
      return;
    }

    const targetFile = renamingFile;
    const nextName = renameFileValue.trim();
    setRenamingFile(null);

    if (targetFile.googleFileId && accessToken) {
      setPendingDriveRename({ file: targetFile, newName: nextName });
      return;
    }

    try {
      await updateFile(targetFile.id, { name: nextName, displayTitle: nextName });
      setFiles((prev) => prev.map((f) => (f.id === targetFile.id ? { ...f, name: nextName, displayTitle: nextName } : f)));
      toast({ title: 'Document Renamed' });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message });
    }
  }, [renamingFile, renameFileValue, accessToken, toast]);

  const handleConfirmOgeemoOnlyRename = async () => {
    if (!pendingDriveRename) return;
    const { file, newName } = pendingDriveRename;
    setIsSyncingDriveRename(true);
    try {
      await updateFile(file.id, { name: newName, displayTitle: newName });
      setFiles((prev) => prev.map((f) => (f.id === file.id ? { ...f, name: newName, displayTitle: newName } : f)));
      toast({ title: 'Renamed in Ogeemo', description: `Updated "${newName}" in Ogeemo only.` });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Rename Failed', description: e.message });
    } finally {
      setIsSyncingDriveRename(false);
      setPendingDriveRename(null);
    }
  };

  const handleConfirmDriveAndOgeemoRename = async () => {
    if (!pendingDriveRename || !accessToken) return;
    const { file, newName } = pendingDriveRename;
    setIsSyncingDriveRename(true);
    try {
      if (file.googleFileId) {
        await renameDriveItem(accessToken, file.googleFileId, newName);
      }
      await updateFile(file.id, { name: newName, displayTitle: newName });
      setFiles((prev) => prev.map((f) => (f.id === file.id ? { ...f, name: newName, displayTitle: newName } : f)));
      toast({
        title: 'Renamed in Google Drive & Ogeemo',
        description: `"${newName}" has been updated in both places.`,
      });
    } catch (error: any) {
      if (error instanceof GoogleWorkspaceAuthError) {
        clearGoogleAccessToken();
        setWorkspaceNotice(error.message);
      } else {
        toast({
          variant: 'destructive',
          title: 'Google Drive Rename Failed',
          description:
            error?.message ||
            'Could not rename this file in Google Drive. Only files created with Ogeemo can be renamed in Drive.',
        });
      }
    } finally {
      setIsSyncingDriveRename(false);
      setPendingDriveRename(null);
    }
  };

  const handleConfirmTrashInDrive = async () => {
    if (!fileToTrashInDrive || !accessToken || !fileToTrashInDrive.googleFileId) return;
    setIsTrashingInDrive(true);
    try {
      await trashDriveItem(accessToken, fileToTrashInDrive.googleFileId);
      await deleteFiles([fileToTrashInDrive.id]);
      setFiles((prev) => prev.filter((f) => f.id !== fileToTrashInDrive.id));
      toast({
        title: 'Moved to Google Drive Trash',
        description: `"${fileToTrashInDrive.name}" was moved to your Google Drive Trash and removed from Ogeemo.`,
      });
    } catch (error: any) {
      if (error instanceof GoogleWorkspaceAuthError) {
        clearGoogleAccessToken();
        setWorkspaceNotice(error.message);
      } else {
        toast({
          variant: 'destructive',
          title: 'Could not trash in Google Drive',
          description:
            error?.message ||
            'Only files created through Ogeemo can be moved to Google Drive Trash from here. You can still remove the Ogeemo link.',
        });
      }
    } finally {
      setIsTrashingInDrive(false);
      setFileToTrashInDrive(null);
    }
  };

  const handleOpenNewFolderDialog = (parentId: string | null) => {
    setNewFolderParentId(parentId);
    setNewFolderName('');
    setNewFolderDriveLink('');
    setAlsoCreateInDrive(false);
    setIsNewFolderDialogOpen(true);
  };

  const handleOpenNewFileDialog = () => {
    const inferredContact =
      selectedFolderId !== 'all' ? contactByDocFolderId.get(selectedFolderId)?.id || 'none' : 'none';
    form.reset({
      fileName: '',
      fileUrl: '',
      targetFolderId: selectedFolderId,
      category: 'Document',
      relatedContactId: inferredContact,
      useStandardizedNaming: true,
    });
    setIsNewFileDialogOpen(true);
  };

  const handleCreateFolder = async () => {
    if (!user || !newFolderName.trim()) return;
    setIsCreatingFolder(true);
    try {
      let resolvedDriveLink = newFolderDriveLink.trim() || undefined;
      let resolvedGoogleFolderId: string | undefined = extractDriveFolderIdFromUrl(resolvedDriveLink) ?? undefined;

      if (alsoCreateInDrive && accessToken && !resolvedDriveLink) {
        const parentOgeemoFolder = newFolderParentId
          ? folders.find((f) => f.id === newFolderParentId)
          : null;
        const parentDriveId =
          parentOgeemoFolder?.googleFolderId ||
          extractDriveFolderIdFromUrl(parentOgeemoFolder?.driveLink) ||
          undefined;

        const createdDriveFolder = await createDriveWorkspaceItem(accessToken, {
          name: newFolderName.trim(),
          kind: 'folder',
          parentDriveFolderId: parentDriveId,
        });
        resolvedDriveLink = createdDriveFolder.webViewLink;
        resolvedGoogleFolderId = createdDriveFolder.id;
      }

      const newFolder = await addFolder({
        name: newFolderName.trim(),
        userId: user.uid,
        parentId: newFolderParentId,
        driveLink: resolvedDriveLink,
        googleFolderId: resolvedGoogleFolderId,
      });
      setFolders((prev) => [...prev, newFolder]);
      if (newFolderParentId) {
        setExpandedFolders((prev) => new Set([...prev, newFolderParentId]));
      }
      toast({
        title: resolvedGoogleFolderId ? 'Folder Created & Linked to Google Drive' : 'Folder Created',
      });
      setIsNewFolderDialogOpen(false);
    } catch (e: any) {
      if (e instanceof GoogleWorkspaceAuthError) {
        clearGoogleAccessToken();
        setWorkspaceNotice(e.message);
      }
      toast({ variant: 'destructive', title: 'Error', description: e.message });
    } finally {
      setIsCreatingFolder(false);
    }
  };

  const handleConfirmDeleteFolder = async () => {
    if (!user || !folderToDelete) return;
    try {
      const moved = await deleteFolders([folderToDelete.id]);
      const [allFolders, allFiles] = await Promise.all([getFolders(user.uid), getFiles(user.uid)]);
      setFolders(allFolders);
      setFiles(allFiles);
      if (selectedFolderId === folderToDelete.id) setSelectedFolderId('all');
      toast({
        title: 'Folder Deleted',
        description:
          moved.movedFiles || moved.movedFolders
            ? `${moved.movedFiles} file(s) and ${moved.movedFolders} subfolder(s) moved up one level.`
            : undefined,
      });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message });
    } finally {
      setFolderToDelete(null);
    }
  };

  const handleRestoreArchive = async (file: FileItem) => {
    try {
      const result = await restoreArchive(file.id);
      setFiles((prev) => prev.filter((f) => f.id !== file.id));
      toast({
        title: result.kind === 'task' ? 'Task restored' : 'Idea restored',
        description: `"${result.title}" is back.${result.notes.length ? ' Note: ' + result.notes.join('; ') + '.' : ''}`,
      });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Could not restore', description: e.message });
    }
  };

  const handleConfirmDeleteFile = async () => {
    if (!fileToDelete) return;
    try {
      await deleteFiles([fileToDelete.id]);
      setFiles((prev) => prev.filter((f) => f.id !== fileToDelete.id));
      toast({
        title: 'Removed from Ogeemo',
        description: fileToDelete.driveLink
          ? `"${fileToDelete.name}" was removed from Ogeemo. Your file in Google Drive was not affected.`
          : `"${fileToDelete.name}" was deleted.`,
      });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message });
    } finally {
      setFileToDelete(null);
    }
  };

  const handleConfirmBulkDelete = async () => {
    if (selectedFileIds.length === 0) return;
    try {
      await deleteFiles(selectedFileIds);
      setFiles((prev) => prev.filter((f) => !selectedFileIds.includes(f.id)));
      toast({ title: `${selectedFileIds.length} files removed from Ogeemo.` });
      setSelectedFileIds([]);
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message });
    } finally {
      setIsBulkDeleteAlertOpen(false);
    }
  };

  const handleLinkDriveFolder = async () => {
    if (!folderToLink) return;
    try {
      const cleanUrl = driveFolderLink.trim() || undefined;
      const extractedId = driveFolderGoogleId || extractDriveFolderIdFromUrl(cleanUrl) || undefined;
      await updateFolder(folderToLink.id, {
        driveLink: cleanUrl,
        googleFolderId: cleanUrl ? extractedId : undefined,
      });
      setFolders((prev) =>
        prev.map((f) =>
          f.id === folderToLink.id
            ? { ...f, driveLink: cleanUrl, googleFolderId: cleanUrl ? extractedId : undefined }
            : f
        )
      );
      toast({ title: 'Google Drive Folder Link Updated' });
      setIsDriveLinkDialogOpen(false);
      setFolderToLink(null);
      setDriveFolderGoogleId(undefined);
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Error', description: error.message });
    }
  };

  const handleDriveFolderPicked = async (driveFolder: GoogleDriveItem) => {
    if (!folderToLink) return;
    setDriveFolderLink(driveFolder.webViewLink);
    setDriveFolderGoogleId(driveFolder.id);
  };

  const handleLinkDriveFile = async () => {
    if (!fileToLink) return;
    try {
      const cleanUrl = driveFileLink.trim() || undefined;
      const type = cleanUrl ? 'google-drive-link' : 'text/plain';
      const extractedId = extractDriveFileIdFromUrl(cleanUrl) || undefined;
      await updateFile(fileToLink.id, {
        driveLink: cleanUrl,
        type,
        googleFileId: cleanUrl ? extractedId : undefined,
      });
      setFiles((prev) =>
        prev.map((f) =>
          f.id === fileToLink.id
            ? { ...f, driveLink: cleanUrl, type, googleFileId: cleanUrl ? extractedId : undefined }
            : f
        )
      );
      toast({ title: 'Drive Link Updated' });
      setIsDriveFileLinkDialogOpen(false);
      setFileToLink(null);
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Error', description: error.message });
    }
  };

  async function onNewFileSubmit(values: NewFileFormData) {
    if (!user) return;
    setIsSaving(true);
    try {
      let folderId = values.targetFolderId;
      const matchedContact =
        values.relatedContactId && values.relatedContactId !== 'none'
          ? contacts.find((c) => c.id === values.relatedContactId)
          : undefined;

      if (folderId === 'all') {
        if (matchedContact?.documentFolderId) {
          folderId = matchedContact.documentFolderId;
        } else {
          const miscFolder = folders.find((f) => f.name === 'Miscellaneous' && f.isSystem);
          folderId = miscFolder ? miscFolder.id : folders[0]?.id || '';
        }
      }

      const extractedId = extractDriveFileIdFromUrl(values.fileUrl) || undefined;
      const isGoogleUrl = values.fileUrl.toLowerCase().includes('google.com');
      const finalArchiveName = values.useStandardizedNaming
        ? formatStandardDocumentName({
            date: new Date(),
            relatedName: matchedContact?.name || folders.find((f) => f.id === folderId)?.name || 'Business records',
            title: values.fileName.trim(),
            initials: userInitials,
            version: 'v01',
          })
        : values.fileName.trim();

      const newFile: Omit<FileItem, 'id'> = {
        name: finalArchiveName,
        displayTitle: values.fileName.trim(),
        userId: user.uid,
        folderId,
        type: 'google-drive-link',
        googleFileId: extractedId,
        size: 0,
        modifiedAt: new Date(),
        storagePath: '',
        driveLink: values.fileUrl,
        category: (values.category as DocumentCategory) || 'Document',
        source: isGoogleUrl ? 'google_drive' : 'linked',
        relatedContactId: matchedContact?.id,
        relatedContactName: matchedContact?.name,
        version: 'v01',
      };
      const savedFile = await addFileRecord(newFile);
      setFiles((prev) => [savedFile, ...prev]);
      toast({ title: 'Document Link Added', description: `"${values.fileName}" added to Document Manager.` });
      setIsNewFileDialogOpen(false);
      form.reset();
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message });
    } finally {
      setIsSaving(false);
    }
  }

  const clearAllFilters = () => {
    setSearchQuery('');
    setCategoryFilter('all');
    setFileTypeFilter('all');
    setSourceFilter('all');
    setDateFilter('all');
    setSelectedFolderId('all');
  };

  const watchFileName = form.watch('fileName');
  const watchRelatedContact = form.watch('relatedContactId');
  const watchUseStandardized = form.watch('useStandardizedNaming');
  const manualStandardizedPreview = useMemo(() => {
    const c = watchRelatedContact && watchRelatedContact !== 'none' ? contacts.find((x) => x.id === watchRelatedContact) : undefined;
    return formatStandardDocumentName({
      date: new Date(),
      relatedName: c?.name || 'Business records',
      title: watchFileName?.trim() || 'Untitled',
      initials: userInitials,
      version: 'v01',
    });
  }, [watchFileName, watchRelatedContact, contacts, userInitials]);

  return (
    <>
      <div className="p-4 sm:p-6 lg:px-8 space-y-5 max-w-[1400px] mx-auto">
        {/* Top Header */}
        <header className="print:hidden flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="rounded-xl border border-slate-200 bg-white p-2 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <OgeemoIcon name="document-manager" className="h-9 w-9" framed={false} />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  Document Manager
                </h1>
                <Button asChild variant="ghost" size="icon" className="h-8 w-8 text-slate-400 hover:text-slate-700">
                  <Link href="/learn/guides/document-manager" title="About Document Manager">
                    <Info className="h-4 w-4" />
                  </Link>
                </Button>
              </div>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Unified workspace for generated Ogeemo records, Google Workspace documents, and synced folders
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {accessToken ? (
              <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-xs text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                <span className="font-medium">Google Drive Connected</span>
                <button
                  type="button"
                  className="ml-1 inline-flex items-center gap-1 text-emerald-700 hover:text-emerald-900 dark:text-emerald-300 underline-offset-2 hover:underline"
                  onClick={() => {
                    clearGoogleAccessToken();
                    toast({ title: 'Google Workspace Disconnected', description: 'Your Drive session token was cleared.' });
                  }}
                >
                  <LogOut className="h-3 w-3" />
                  Disconnect
                </button>
              </div>
            ) : (
              <GoogleSignInButton
                onClick={handleConnectWorkspace}
                isLoading={isConnectingWorkspace}
                label="Connect Google Workspace"
              />
            )}

            <Button
              variant="outline"
              className="border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
              onClick={() => setIsBackupExportOpen(true)}
            >
              <Download className="mr-2 h-4 w-4 text-slate-500" />
              Backup &amp; export
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  className="border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
                >
                  <Plus className="mr-1.5 h-4 w-4 text-teal-700" />
                  New
                  <ChevronDown className="ml-1.5 h-3.5 w-3.5 opacity-70" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem onSelect={() => handleOpenCreateWorkspace('doc')}>
                  <FileText className="mr-2 h-4 w-4 text-blue-600" />
                  New Google Doc
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => handleOpenCreateWorkspace('sheet')}>
                  <Sheet className="mr-2 h-4 w-4 text-emerald-600" />
                  New Google Sheet
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => handleOpenCreateWorkspace('slide')}>
                  <Presentation className="mr-2 h-4 w-4 text-amber-600" />
                  New Google Slides
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setIsDriveBrowserOpen(true)}>
                  <HardDrive className="mr-2 h-4 w-4 text-blue-600" />
                  Browse Google Drive
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={handleOpenNewFileDialog}>
                  <FilePlus className="mr-2 h-4 w-4 text-slate-600" />
                  Add Document Link
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => handleOpenNewFolderDialog(selectedFolderId === 'all' ? null : selectedFolderId)}>
                  <FolderPlus className="mr-2 h-4 w-4 text-teal-700" />
                  New Ogeemo Folder
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => handleOpenCreateWorkspace('folder')}>
                  <FolderPlus className="mr-2 h-4 w-4 text-blue-600" />
                  New Google Drive Folder
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <Button
              className="bg-teal-700 hover:bg-teal-800 text-white shadow-sm"
              onClick={() => setIsUploadDialogOpen(true)}
            >
              <Upload className="mr-2 h-4 w-4" />
              Upload document
            </Button>
          </div>
        </header>

        {workspaceNotice && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{workspaceNotice}</span>
            </div>
            <GoogleSignInButton
              onClick={handleConnectWorkspace}
              isLoading={isConnectingWorkspace}
              label="Reconnect Google"
              className="py-1 px-2.5 text-xs"
            />
          </div>
        )}

        {/* Smart View Tabs + Collapsible Folders Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800">
          <nav className="flex items-center gap-1 sm:gap-5 overflow-x-auto" aria-label="Document views">
            {SMART_TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    'relative inline-flex items-center gap-1.5 whitespace-nowrap px-2 pb-3 pt-1 text-sm transition-colors',
                    isActive
                      ? 'font-semibold text-teal-800 dark:text-teal-300'
                      : 'font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  )}
                >
                  {tab.hasStar && (
                    <Star
                      className={cn(
                        'h-3.5 w-3.5',
                        isActive ? 'fill-teal-700 text-teal-700 dark:fill-teal-400 dark:text-teal-400' : 'text-slate-400'
                      )}
                    />
                  )}
                  {tab.label}
                  {isActive && (
                    <span className="absolute inset-x-0 bottom-0 h-[2.5px] rounded-full bg-teal-700 dark:bg-teal-400" />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="pb-2 flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowFolderTree((v) => !v)}
              className={cn(
                'h-8 text-xs border-slate-200 dark:border-slate-800',
                showFolderTree && 'bg-slate-100/80 text-slate-900 dark:bg-slate-800 dark:text-slate-100'
              )}
            >
              <PanelLeft className="mr-1.5 h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
              {showFolderTree ? 'Hide Folders' : 'Show Folders'}
              {selectedFolderRecord && !showFolderTree && (
                <span className="ml-1.5 text-teal-700 dark:text-teal-400 font-semibold">
                  · {selectedFolderRecord.name}
                </span>
              )}
            </Button>
          </div>
        </div>

        {/* Search & Multi-Filter Bar */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search documents..."
              className="pl-9 pr-8 h-9 bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-sm"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="w-[150px] h-9 bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-sm">
              <SelectValue placeholder="All categories" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All categories</SelectItem>
              {DOCUMENT_CATEGORIES.map((cat) => (
                <SelectItem key={cat} value={cat}>
                  {cat}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={fileTypeFilter} onValueChange={setFileTypeFilter}>
            <SelectTrigger className="w-[140px] h-9 bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-sm">
              <SelectValue placeholder="All file types" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All file types</SelectItem>
              {FILE_TYPE_BUCKETS.map((bucket) => (
                <SelectItem key={bucket} value={bucket}>
                  {bucket}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={sourceFilter} onValueChange={setSourceFilter}>
            <SelectTrigger className="w-[140px] h-9 bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-sm">
              <SelectValue placeholder="All sources" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All sources</SelectItem>
              <SelectItem value="generated">Generated</SelectItem>
              <SelectItem value="google_drive">Google Drive</SelectItem>
              <SelectItem value="uploaded">Uploaded</SelectItem>
              <SelectItem value="linked">Linked</SelectItem>
            </SelectContent>
          </Select>

          <Select value={dateFilter} onValueChange={(v) => setDateFilter(v as DateRangeFilter)}>
            <SelectTrigger className="w-[135px] h-9 bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-sm">
              <SelectValue placeholder="All dates" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All dates</SelectItem>
              <SelectItem value="today">Today</SelectItem>
              <SelectItem value="7d">Last 7 days</SelectItem>
              <SelectItem value="30d">Last 30 days</SelectItem>
              <SelectItem value="year">This year</SelectItem>
            </SelectContent>
          </Select>

          {hasActiveFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={clearAllFilters}
              className="h-9 text-xs text-slate-600 hover:text-slate-900"
            >
              <SlidersHorizontal className="mr-1.5 h-3.5 w-3.5" />
              Reset
            </Button>
          )}

          <span className="ml-auto text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
            {filteredRows.length} {filteredRows.length === 1 ? 'result' : 'results'}
          </span>
        </div>

        {/* Main Workspace: Collapsible Folder Tree + Rich Document Table */}
        <div className="flex flex-col lg:flex-row gap-4 items-start">
          {showFolderTree && (
            <aside className="w-full lg:w-64 xl:w-72 shrink-0 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950 overflow-hidden">
              <div className="flex items-center justify-between px-3 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  Folders
                </span>
                <div className="flex items-center gap-0.5">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 text-slate-500 hover:text-teal-700"
                    title="New Folder"
                    onClick={() => handleOpenNewFolderDialog(selectedFolderId === 'all' ? null : selectedFolderId)}
                  >
                    <FolderPlus className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 text-slate-500 hover:text-slate-900"
                    title={folderSortDirection === 'asc' ? 'Sort Z–A' : 'Sort A–Z'}
                    onClick={() => setFolderSortDirection((d) => (d === 'asc' ? 'desc' : 'asc'))}
                  >
                    {folderSortDirection === 'asc' ? (
                      <ArrowDownAZ className="h-3.5 w-3.5" />
                    ) : (
                      <ArrowUpZA className="h-3.5 w-3.5" />
                    )}
                  </Button>
                </div>
              </div>

              <div
                ref={dropRoot as React.RefObject<HTMLDivElement> | ((instance: HTMLDivElement | null) => void) | null}
                className={cn(
                  'px-2 py-1.5 border-b border-slate-100 dark:border-slate-800 cursor-pointer transition-colors',
                  selectedFolderId === 'all' && 'bg-teal-50/70 dark:bg-teal-950/40',
                  isOverRoot && canDropRoot && 'bg-teal-100 ring-1 ring-teal-600'
                )}
                onClick={() => handleSelectFolder('all')}
              >
                <div className="flex items-center justify-between px-1.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <span className="flex items-center gap-2">
                    <OgeemoIcon name="document-manager" className="h-3.5 w-3.5" framed={false} />
                    All Folders
                  </span>
                  <span className="text-[11px] font-normal text-slate-400 tabular-nums">{files.length}</span>
                </div>
              </div>

              <ScrollArea className="h-[460px] lg:h-[calc(100vh-350px)] min-h-[340px] p-2">
                {folders
                  .filter((f) => !f.parentId)
                  .sort((a, b) => (folderSortDirection === 'asc' ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name)))
                  .map((folder) => (
                    <FolderTreeItem
                      key={folder.id}
                      folder={folder}
                      allFolders={folders}
                      fileCountByFolder={fileCountByFolder}
                      level={0}
                      selectedFolderId={selectedFolderId}
                      expandedFolders={expandedFolders}
                      onSelectFolder={handleSelectFolder}
                      onToggleExpand={handleToggleExpand}
                      onRenameStart={(f) => {
                        setRenamingFolder(f);
                        setRenameInputValue(f.name);
                      }}
                      onDrop={handleDrop}
                      onAddSubfolder={handleOpenNewFolderDialog}
                      onLinkDrive={(f) => {
                        setFolderToLink(f);
                        setDriveFolderLink(f.driveLink || '');
                        setDriveFolderGoogleId(f.googleFolderId);
                        setIsDriveLinkDialogOpen(true);
                      }}
                      onDelete={setFolderToDelete}
                      renamingFolderId={renamingFolder?.id || null}
                      renameInputValue={renameInputValue}
                      onRenameChange={setRenameInputValue}
                      onRenameConfirm={handleRenameConfirm}
                      onRenameCancel={() => setRenamingFolder(null)}
                      sortDirection={folderSortDirection}
                    />
                  ))}
              </ScrollArea>
            </aside>
          )}

          {/* Rich Document Table */}
          <section className="flex-1 min-w-0 w-full rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950 overflow-hidden shadow-sm">
            {/* Contextual folder or bulk selection bar */}
            {(selectedFileIds.length > 0 || selectedFolderRecord) && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-teal-50/40 dark:bg-teal-950/20">
                {selectedFileIds.length > 0 ? (
                  <>
                    <span className="text-xs font-semibold text-teal-900 dark:text-teal-200">
                      {selectedFileIds.length} document{selectedFileIds.length === 1 ? '' : 's'} selected
                    </span>
                    <div className="flex items-center gap-2">
                      <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setSelectedFileIds([])}>
                        Clear selection
                      </Button>
                      <Button variant="destructive" size="sm" className="h-7 text-xs" onClick={() => setIsBulkDeleteAlertOpen(true)}>
                        <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                        Remove Selected
                      </Button>
                    </div>
                  </>
                ) : selectedFolderRecord ? (
                  <>
                    <div className="flex items-center gap-2 min-w-0">
                      <Folder className="h-4 w-4 text-teal-700 dark:text-teal-400 shrink-0" />
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        Folder: {selectedFolderRecord.name}
                      </span>
                      {safeDriveHref(selectedFolderRecord.driveLink) && (
                        <button
                          type="button"
                          onClick={() => window.open(safeDriveHref(selectedFolderRecord.driveLink)!, '_blank', 'noopener,noreferrer')}
                          className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
                        >
                          <HardDrive className="h-3 w-3" />
                          Open Drive Folder
                          <ExternalLink className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs text-slate-600 hover:text-slate-900"
                      onClick={() => setSelectedFolderId('all')}
                    >
                      <X className="mr-1 h-3 w-3" />
                      Show all folders
                    </Button>
                  </>
                ) : null}
              </div>
            )}

            {/* Table Column Header */}
            <div className="overflow-x-auto">
              <div className="min-w-[780px]">
                <div className="grid grid-cols-[28px_minmax(260px,2.2fr)_minmax(150px,1.25fr)_105px_100px_112px_60px_82px] items-center gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  <div className="flex items-center justify-center">
                    <Checkbox
                      aria-label="Select all stored files"
                      checked={
                        visibleStoredFileIds.length > 0 &&
                        visibleStoredFileIds.every((id) => selectedFileIds.includes(id))
                      }
                      onCheckedChange={(checked) => {
                        setSelectedFileIds(checked ? visibleStoredFileIds : []);
                      }}
                      disabled={visibleStoredFileIds.length === 0}
                    />
                  </div>
                  <div>Document</div>
                  <div>Related to</div>
                  <div>Category</div>
                  <div>Source</div>
                  <button
                    type="button"
                    onClick={() => setSortMode((m) => (m === 'newest' ? 'oldest' : 'newest'))}
                    className="inline-flex items-center gap-1 text-left hover:text-slate-900 dark:hover:text-slate-100"
                  >
                    Date
                    <ChevronDown
                      className={cn(
                        'h-3.5 w-3.5 transition-transform',
                        sortMode === 'oldest' && 'rotate-180'
                      )}
                    />
                  </button>
                  <div>Version</div>
                  <div className="text-right pr-1">Actions</div>
                </div>

                {/* Rows */}
                <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {isLoading ? (
                    <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
                      <LoaderCircle className="h-4 w-4 animate-spin text-teal-700" />
                      Loading documents...
                    </div>
                  ) : filteredRows.length > 0 ? (
                    filteredRows.map((row) => {
                      const file = row.file;
                      const safeHref = file ? safeDriveHref(file.driveLink) : null;
                      const hasGoogleId = Boolean(file?.googleFileId);

                      return (
                        <DraggableFileRow key={row.id} file={file} isHighlighted={highlightedId === row.id}>
                          <div
                            ref={(el) => {
                              if (el) fileRefs.current.set(row.id, el);
                              else fileRefs.current.delete(row.id);
                            }}
                            className="grid grid-cols-[28px_minmax(260px,2.2fr)_minmax(150px,1.25fr)_105px_100px_112px_60px_82px] items-center gap-3 px-4 py-3 hover:bg-slate-50/90 dark:hover:bg-slate-900/50 transition-colors group"
                          >
                            {/* Checkbox */}
                            <div className="flex items-center justify-center">
                              {file ? (
                                <Checkbox
                                  checked={selectedFileIds.includes(file.id)}
                                  onCheckedChange={(checked) => {
                                    setSelectedFileIds((p) =>
                                      checked ? [...p, file.id] : p.filter((id) => id !== file.id)
                                    );
                                  }}
                                />
                              ) : (
                                <span className="h-4 w-4" aria-hidden="true" />
                              )}
                            </div>

                            {/* Document Title + Standardized Subtitle */}
                            <div className="flex items-center gap-3 min-w-0">
                              <FileTypeBadgeIcon badge={row.fileBadge} />
                              {file && renamingFile?.id === file.id ? (
                                <Input
                                  autoFocus
                                  value={renameFileValue}
                                  onChange={(e) => setRenameFileValue(e.target.value)}
                                  onBlur={handleFileRenameConfirm}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') handleFileRenameConfirm();
                                    if (e.key === 'Escape') setRenamingFile(null);
                                  }}
                                  className="h-8 text-sm font-medium"
                                  onClick={(e) => e.stopPropagation()}
                                />
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleOpenDocumentRow(row)}
                                  className="min-w-0 flex-1 text-left group/doc focus:outline-none"
                                >
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate group-hover/doc:text-teal-700 dark:group-hover/doc:text-teal-400 transition-colors">
                                      {row.title}
                                    </span>
                                    {safeHref && (
                                      <ExternalLink className="h-3 w-3 text-slate-400 shrink-0 opacity-0 group-hover/doc:opacity-100 transition-opacity" />
                                    )}
                                  </div>
                                  <div className="text-xs text-slate-400 dark:text-slate-500 truncate mt-0.5">
                                    {row.subtitle}
                                  </div>
                                </button>
                              )}
                            </div>

                            {/* Related to */}
                            <div className="min-w-0">
                              <div className="text-sm font-medium text-slate-700 dark:text-slate-200 truncate">
                                {row.relatedPrimary}
                              </div>
                              <div className="text-xs text-slate-400 dark:text-slate-500 truncate mt-0.5">
                                {row.relatedSecondary}
                              </div>
                            </div>

                            {/* Category (unboxed clean text) */}
                            <div className="text-sm text-slate-700 dark:text-slate-300 truncate">
                              {row.category}
                            </div>

                            {/* Source (unboxed colored text) */}
                            <div
                              className={cn(
                                'text-sm truncate',
                                row.source === 'generated'
                                  ? 'text-teal-700 dark:text-teal-400 font-medium'
                                  : row.source === 'google_drive'
                                    ? 'text-blue-700 dark:text-blue-400 font-medium'
                                    : 'text-slate-500 dark:text-slate-400'
                              )}
                            >
                              {getSourceDisplayLabel(row.source)}
                            </div>

                            {/* Date */}
                            <div className="text-sm text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                              {format(row.date, 'MMM d, yyyy')}
                            </div>

                            {/* Version */}
                            <div className="text-sm text-slate-500 dark:text-slate-400 tabular-nums">
                              {row.version}
                            </div>

                            {/* Actions: Favourite Star + Detail Chevron + Quick Menu */}
                            <div className="flex items-center justify-end gap-0.5">
                              <button
                                type="button"
                                onClick={() => handleToggleFavorite(row)}
                                className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                title={row.isFavorite ? 'Remove from Favourites' : 'Add to Favourites'}
                                aria-label={row.isFavorite ? 'Remove from Favourites' : 'Add to Favourites'}
                              >
                                <Star
                                  className={cn(
                                    'h-4 w-4 transition-colors',
                                    row.isFavorite
                                      ? 'fill-amber-400 text-amber-500'
                                      : 'text-slate-300 hover:text-amber-500 dark:text-slate-600'
                                  )}
                                />
                              </button>

                              <button
                                type="button"
                                onClick={() => setSelectedDetailDocId(row.id)}
                                className="p-1.5 rounded-md text-teal-700 hover:bg-teal-50 dark:text-teal-400 dark:hover:bg-teal-950/50 transition-colors"
                                title="Inspect document details"
                                aria-label="Inspect document details"
                              >
                                <ChevronRight className="h-4 w-4" />
                              </button>

                              {file && (
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <button
                                      type="button"
                                      className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                      aria-label="More document actions"
                                    >
                                      <MoreVertical className="h-3.5 w-3.5" />
                                    </button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end">
                                    {safeHref && (
                                      <DropdownMenuItem onSelect={() => window.open(safeHref, '_blank', 'noopener,noreferrer')}>
                                        <ExternalLink className="mr-2 h-4 w-4 text-blue-600" />
                                        Open in Google Workspace
                                      </DropdownMenuItem>
                                    )}
                                    <DropdownMenuItem onSelect={() => setSelectedDetailDocId(row.id)}>
                                      <SlidersHorizontal className="mr-2 h-4 w-4" />
                                      Edit Details &amp; Version
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                      onSelect={() => {
                                        setRenamingFile(file);
                                        setRenameFileValue(file.displayTitle || file.name);
                                      }}
                                    >
                                      <Pencil className="mr-2 h-4 w-4" />
                                      Quick Rename
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                      onSelect={() => {
                                        setFileToLink(file);
                                        setDriveFileLink(file.driveLink || '');
                                        setIsDriveFileLinkDialogOpen(true);
                                      }}
                                    >
                                      <LinkIcon className="mr-2 h-4 w-4" />
                                      Edit Drive Link
                                    </DropdownMenuItem>
                                    {isArchiveFileName(file.name) && (
                                      <DropdownMenuItem onSelect={() => handleRestoreArchive(file)}>
                                        <Undo2 className="mr-2 h-4 w-4" />
                                        Restore Archive
                                      </DropdownMenuItem>
                                    )}
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem onSelect={() => setFileToDelete(file)} className="text-destructive">
                                      <Trash2 className="mr-2 h-4 w-4" />
                                      Remove from Ogeemo
                                    </DropdownMenuItem>
                                    {hasGoogleId && accessToken && (
                                      <DropdownMenuItem onSelect={() => setFileToTrashInDrive(file)} className="text-destructive">
                                        <Trash2 className="mr-2 h-4 w-4" />
                                        Move to Google Drive Trash
                                      </DropdownMenuItem>
                                    )}
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              )}
                            </div>
                          </div>
                        </DraggableFileRow>
                      );
                    })
                  ) : (
                    <div className="flex flex-col items-center justify-center text-center py-16 px-6 space-y-3">
                      <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                        {hasActiveFilters
                          ? 'No documents match your current filters.'
                          : activeTab === 'favorites'
                            ? 'No favourite documents yet. Star any document to pin it here.'
                            : 'No documents in this view yet.'}
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                        {hasActiveFilters && (
                          <Button size="sm" variant="outline" onClick={clearAllFilters}>
                            Reset filters
                          </Button>
                        )}
                        <Button size="sm" className="bg-teal-700 hover:bg-teal-800 text-white" onClick={() => setIsUploadDialogOpen(true)}>
                          <Upload className="mr-2 h-3.5 w-3.5" />
                          Upload Document
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => handleOpenCreateWorkspace('doc')}>
                          <FileText className="mr-2 h-3.5 w-3.5 text-blue-600" />
                          Create Google Doc
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => setIsDriveBrowserOpen(true)}>
                          <HardDrive className="mr-2 h-3.5 w-3.5 text-blue-600" />
                          Browse Google Drive
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Footer Status & Sort */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-950 text-xs text-slate-500 dark:text-slate-400">
              <span className="tabular-nums">
                Showing {filteredRows.length} of {allUnifiedRows.length} documents
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setSortMode((prev) =>
                      prev === 'newest' ? 'oldest' : prev === 'oldest' ? 'title_asc' : 'newest'
                    )
                  }
                  className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors font-medium"
                >
                  {sortMode === 'newest'
                    ? 'Newest first'
                    : sortMode === 'oldest'
                      ? 'Oldest first'
                      : 'Title A–Z'}
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Document Detail Slide-Over Drawer */}
      <DocumentDetailDrawer
        doc={selectedDetailDoc}
        open={!!selectedDetailDoc}
        onOpenChange={(open) => {
          if (!open) setSelectedDetailDocId(null);
        }}
        folders={folders}
        contacts={contacts}
        projects={projects}
        userInitials={userInitials}
        hasGoogleAccessToken={Boolean(accessToken)}
        onToggleFavorite={handleToggleFavorite}
        onSaveFileMetadata={handleSaveDetailMetadata}
        onRestoreArchive={handleRestoreArchive}
        onDeleteFile={(f) => setFileToDelete(f)}
        onTrashInDrive={(f) => setFileToTrashInDrive(f)}
      />

      <UploadDocumentDialog
        open={isUploadDialogOpen}
        onOpenChange={setIsUploadDialogOpen}
        folders={folders}
        defaultFolderId={selectedFolderId}
        contacts={contacts}
        projects={projects}
        onFileUploaded={(uploadedFile) => {
          setFiles((prev) => [uploadedFile, ...prev]);
        }}
      />

      <BackupExportDialog
        open={isBackupExportOpen}
        onOpenChange={setIsBackupExportOpen}
        allRows={allUnifiedRows}
        filteredRows={filteredRows}
        folders={folders}
      />

      <CreateWorkspaceDocDialog
        open={isCreateWorkspaceOpen}
        onOpenChange={setIsCreateWorkspaceOpen}
        folders={folders}
        defaultFolderId={selectedFolderId}
        initialKind={createWorkspaceKind}
        contacts={contacts}
        projects={projects}
        onFileCreated={(createdFile) => {
          setFiles((prev) => [createdFile, ...prev]);
        }}
        onFolderCreated={(createdFolder) => {
          setFolders((prev) => [...prev, createdFolder]);
          if (createdFolder.parentId) {
            setExpandedFolders((prev) => new Set([...prev, createdFolder.parentId!]));
          }
        }}
      />

      <GoogleWorkspaceBrowserDialog
        open={isDriveBrowserOpen}
        onOpenChange={setIsDriveBrowserOpen}
        mode="attach-files"
        folders={folders}
        defaultFolderId={selectedFolderId}
        existingGoogleFileIds={existingGoogleFileIds}
        onFilesAttached={(attached) => {
          setFiles((prev) => [...attached, ...prev]);
        }}
      />

      <GoogleWorkspaceBrowserDialog
        open={isDriveFolderPickerOpen}
        onOpenChange={setIsDriveFolderPickerOpen}
        mode="pick-folder"
        onFolderPicked={handleDriveFolderPicked}
      />

      {/* Create New Folder Dialog */}
      <Dialog open={isNewFolderDialogOpen} onOpenChange={setIsNewFolderDialogOpen}>
        <DialogContent className="sm:max-w-md border-slate-200 dark:border-slate-800">
          <DialogHeader>
            <DialogTitle>Create New Folder</DialogTitle>
            <DialogDescription>Add an Ogeemo folder and optionally create or link a matching Google Drive folder.</DialogDescription>
          </DialogHeader>
          <div className="py-2 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="folder-name">Folder Name</Label>
              <Input
                id="folder-name"
                placeholder="Folder Name"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
              />
            </div>

            {accessToken && (
              <div className="flex items-start gap-2.5 rounded-md border border-blue-200 bg-blue-50/60 p-3 dark:border-blue-900 dark:bg-blue-950/30">
                <Checkbox
                  id="also-create-in-drive"
                  checked={alsoCreateInDrive}
                  onCheckedChange={(checked) => setAlsoCreateInDrive(Boolean(checked))}
                  className="mt-0.5"
                />
                <label htmlFor="also-create-in-drive" className="text-xs cursor-pointer leading-relaxed">
                  <span className="font-medium text-foreground block">Also create a real folder in Google Drive</span>
                  <span className="text-muted-foreground">Automatically creates and links this folder in your connected Drive.</span>
                </label>
              </div>
            )}

            {!alsoCreateInDrive && (
              <div className="space-y-2">
                <Label htmlFor="folder-drive">Existing Google Drive Folder URL (Optional)</Label>
                <Input
                  id="folder-drive"
                  placeholder="https://drive.google.com/drive/folders/..."
                  value={newFolderDriveLink}
                  onChange={(e) => setNewFolderDriveLink(e.target.value)}
                />
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setIsNewFolderDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleCreateFolder} disabled={isCreatingFolder || !newFolderName.trim()} className="bg-teal-700 hover:bg-teal-800 text-white">
              {isCreatingFolder ? 'Creating...' : 'Create'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Manual Link Dialog (upgraded with Category, Related Contact & Smart Naming) */}
      <Dialog open={isNewFileDialogOpen} onOpenChange={setIsNewFileDialogOpen}>
        <DialogContent className="sm:max-w-lg border-slate-200 dark:border-slate-800">
          <DialogHeader>
            <DialogTitle>Add Document Link</DialogTitle>
            <DialogDescription>
              Link any Google Drive or web document and organize it with categories and Ogeemo filing metadata.
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onNewFileSubmit)} className="space-y-4 py-2">
              <FormField
                control={form.control}
                name="fileName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Document Title</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g., Snow Removal Contract" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="fileUrl"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Document Link (URL)</FormLabel>
                    <FormControl>
                      <Input placeholder="https://docs.google.com/..." {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FormField
                  control={form.control}
                  name="category"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Category</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value || 'Document'}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {DOCUMENT_CATEGORIES.map((cat) => (
                            <SelectItem key={cat} value={cat}>
                              {cat}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="relatedContactId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Related Contact</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value || 'none'}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Business records" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="none">Business records</SelectItem>
                          {contacts.map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="useStandardizedNaming"
                render={({ field }) => (
                  <FormItem className="rounded-md border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/50 space-y-1">
                    <div className="flex items-start gap-2">
                      <FormControl>
                        <Checkbox
                          checked={Boolean(field.value)}
                          onCheckedChange={(checked) => field.onChange(Boolean(checked))}
                          className="mt-0.5"
                        />
                      </FormControl>
                      <div className="text-xs leading-snug">
                        <FormLabel className="inline-flex items-center gap-1 font-medium text-foreground cursor-pointer">
                          <Wand2 className="h-3 w-3 text-teal-700" />
                          Use standardized Ogeemo archive naming
                        </FormLabel>
                        <p className="text-muted-foreground mt-0.5 break-all">
                          {watchUseStandardized ? manualStandardizedPreview : watchFileName || 'Untitled'}
                        </p>
                      </div>
                    </div>
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="targetFolderId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Destination Folder</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select folder..." />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="all">Auto / Miscellaneous</SelectItem>
                        {folders.map((f) => (
                          <SelectItem key={f.id} value={f.id}>
                            {f.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter className="pt-2">
                <Button type="button" variant="ghost" onClick={() => setIsNewFileDialogOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isSaving} className="bg-teal-700 hover:bg-teal-800 text-white">
                  Add Document Link
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Link Drive Folder Dialog */}
      <Dialog open={isDriveLinkDialogOpen} onOpenChange={setIsDriveLinkDialogOpen}>
        <DialogContent className="border-slate-200 dark:border-slate-800">
          <DialogHeader>
            <DialogTitle>Link to Google Drive Folder</DialogTitle>
            <DialogDescription>
              Pick a folder directly from your Google Drive or paste its Google Drive link below.
            </DialogDescription>
          </DialogHeader>
          <div className="py-3 space-y-3">
            <div>
              <Button
                type="button"
                variant="outline"
                className="w-full justify-center"
                onClick={() => setIsDriveFolderPickerOpen(true)}
              >
                <HardDrive className="mr-2 h-4 w-4 text-blue-600" />
                Browse &amp; Pick from Google Drive
              </Button>
            </div>
            <div className="space-y-2">
              <Label>Folder URL</Label>
              <Input
                value={driveFolderLink}
                onChange={(e) => {
                  setDriveFolderLink(e.target.value);
                  setDriveFolderGoogleId(undefined);
                }}
                placeholder="https://drive.google.com/drive/folders/..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setIsDriveLinkDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleLinkDriveFolder} className="bg-teal-700 hover:bg-teal-800 text-white">
              Save Link
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Link Drive File Dialog */}
      <Dialog open={isDriveFileLinkDialogOpen} onOpenChange={setIsDriveFileLinkDialogOpen}>
        <DialogContent className="border-slate-200 dark:border-slate-800">
          <DialogHeader>
            <DialogTitle>Link to Google Drive File</DialogTitle>
          </DialogHeader>
          <div className="py-4 space-y-2">
            <Label>File URL</Label>
            <Input
              value={driveFileLink}
              onChange={(e) => setDriveFileLink(e.target.value)}
              placeholder="https://docs.google.com/..."
            />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setIsDriveFileLinkDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleLinkDriveFile} className="bg-teal-700 hover:bg-teal-800 text-white">
              Save Link
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Mandatory Google Drive Rename Confirmation */}
      <AlertDialog
        open={!!pendingDriveRename}
        onOpenChange={(open) => {
          if (!open && !isSyncingDriveRename) setPendingDriveRename(null);
        }}
      >
        <AlertDialogContent className="border-slate-200 dark:border-slate-800">
          <AlertDialogHeader>
            <AlertDialogTitle>Rename in Google Drive too?</AlertDialogTitle>
            <AlertDialogDescription>
              You are renaming &ldquo;{pendingDriveRename?.file.name}&rdquo; to &ldquo;{pendingDriveRename?.newName}&rdquo;.
              Choose whether to update the label only inside Ogeemo, or also rename the actual file in your Google Drive.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col sm:flex-row gap-2">
            <AlertDialogCancel disabled={isSyncingDriveRename}>Cancel</AlertDialogCancel>
            <Button variant="outline" onClick={handleConfirmOgeemoOnlyRename} disabled={isSyncingDriveRename}>
              Rename in Ogeemo Only
            </Button>
            <AlertDialogAction onClick={handleConfirmDriveAndOgeemoRename} disabled={isSyncingDriveRename}>
              {isSyncingDriveRename ? 'Renaming...' : 'Rename in Both'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Mandatory Google Drive Trash Confirmation */}
      <AlertDialog
        open={!!fileToTrashInDrive}
        onOpenChange={(open) => {
          if (!open && !isTrashingInDrive) setFileToTrashInDrive(null);
        }}
      >
        <AlertDialogContent className="border-slate-200 dark:border-slate-800">
          <AlertDialogHeader>
            <AlertDialogTitle>Move file to Google Drive Trash?</AlertDialogTitle>
            <AlertDialogDescription>
              This will move &ldquo;{fileToTrashInDrive?.name}&rdquo; into your Google Drive Trash AND remove its entry from Ogeemo Document Manager.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isTrashingInDrive}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmTrashInDrive}
              disabled={isTrashingInDrive}
              className="bg-destructive hover:bg-destructive/90"
            >
              {isTrashingInDrive ? 'Moving to Trash...' : 'Move to Drive Trash'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Folder Confirmation */}
      <AlertDialog open={!!folderToDelete} onOpenChange={(open) => setFolderToDelete(open ? folderToDelete : null)}>
        <AlertDialogContent className="border-slate-200 dark:border-slate-800">
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              Delete &ldquo;{folderToDelete?.name}&rdquo;? Nothing inside is deleted: its files and subfolders move up one level.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDeleteFolder} className="bg-destructive hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Remove File Confirmation */}
      <AlertDialog open={!!fileToDelete} onOpenChange={(open) => setFileToDelete(open ? fileToDelete : null)}>
        <AlertDialogContent className="border-slate-200 dark:border-slate-800">
          <AlertDialogHeader>
            <AlertDialogTitle>Remove File from Ogeemo?</AlertDialogTitle>
            <AlertDialogDescription>
              Remove &ldquo;{fileToDelete?.name}&rdquo; from Ogeemo Document Manager?
              {fileToDelete?.driveLink
                ? ' Your original file in Google Drive will remain untouched.'
                : ''}
              {isArchiveFileName(fileToDelete?.name)
                ? ' This archive holds the task or idea you archived. Once it is deleted it cannot be restored.'
                : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDeleteFile} className="bg-destructive hover:bg-destructive/90">
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Bulk Remove Confirmation */}
      <AlertDialog open={isBulkDeleteAlertOpen} onOpenChange={setIsBulkDeleteAlertOpen}>
        <AlertDialogContent className="border-slate-200 dark:border-slate-800">
          <AlertDialogHeader>
            <AlertDialogTitle>Remove Multiple Files?</AlertDialogTitle>
            <AlertDialogDescription>
              Remove {selectedFileIds.length} selected file(s) from Ogeemo Document Manager? Linked Google Drive files will stay safely in your Google Drive.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmBulkDelete} className="bg-destructive hover:bg-destructive/90">
              Remove All
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
