'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import dynamic from 'next/dynamic';
import { useRouter, useSearchParams } from 'next/navigation';
import { useDrag as useDragDnd, useDrop as useDropDnd } from 'react-dnd';
import {
  Folder,
  LoaderCircle,
  FolderPlus,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  MoreHorizontal,
  Trash2,
  Users,
  Plus,
  GitMerge,
  Pencil,
  Files,
  Calendar,
  FileDigit,
  Briefcase,
  Clock,
  ClipboardList,
  CheckSquare,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { OgeemoIcon, type OgeemoIconName } from '@/components/icons/ogeemo-icons';
import type { AssistantContactDraft } from '@/ai/assistant-actions';
import { type Contact } from '@/data/contacts';
import { useToast } from '@/hooks/use-toast';
import { getContacts, getContactById, deleteContacts, updateContact, mergeContacts } from '@/services/contact-service';
import { summarizeReassignments } from '@/lib/contact-merge';
import {
  descendantFolderIds,
  isProtectedSystemFolder,
  sortContactFolders,
  wouldCreateCycle,
} from '@/lib/contact-folder-rules';
import { filterContacts } from '@/lib/contact-search';
import { ContactInUseDialog, blockedContactsFrom } from '@/components/contacts/contact-in-use-dialog';
import type { BlockedContact } from '@/lib/contact-links';
import MergeContactsDialog from '@/components/contacts/MergeContactsDialog';
import { ContactDocumentsPanel } from '@/components/contacts/contact-documents-panel';
import { addFolder, updateFolder, deleteFolders, ensureSystemFolders, type FolderData } from '@/services/contact-folder-service';
import { getCompanies, type Company } from '@/core/accounting-service';
import { getIndustries, type Industry } from '@/services/industry-service';
import { useAuth } from '@/context/auth-context';
import { cn } from '@/lib/utils';
import { subscribeToCopilotWorkflowEvent } from '@/lib/copilot-workflow-events';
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
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { LogTimeDialog } from '@/components/reports/log-time-dialog';
import { getWorkers, type Worker } from '@/services/payroll-service';
import { ContactsSkeleton } from '@/components/contacts/contacts-skeleton';

const ContactFormDialog = dynamic(() => import('@/components/contacts/contact-form-dialog'), {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <LoaderCircle className="h-10 w-10 animate-spin text-white" />
    </div>
  ),
});

const NewContactPanel = dynamic(() => import('@/components/contacts/new-contact-panel'), {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <LoaderCircle className="h-10 w-10 animate-spin text-white" />
    </div>
  ),
});

const ItemTypes = {
  CONTACT: 'contact',
  FOLDER: 'folder',
};

type DroppableItem = (Contact & { type?: 'contact' }) | (FolderData & { type: 'folder' });

function getCategoryIconName(folderName: string): OgeemoIconName | null {
  switch (folderName.trim().toLowerCase()) {
    case 'clients':
      return 'contacts-clients';
    case 'suppliers':
      return 'contacts-suppliers';
    case 'employees':
      return 'employees';
    case 'prospects':
      return 'contacts-prospects';
    case 'miscellaneous':
    case 'other':
      return 'contacts-miscellaneous';
    default:
      return null;
  }
}

function getContactDisplayInfo(contact: Contact): { primary: string; secondary: string } {
  const businessName = contact.businessName?.trim() || '';
  const personName = contact.name?.trim() || '';
  if (businessName) {
    const hasDistinctPerson =
      personName.length > 0 && personName.toLowerCase() !== businessName.toLowerCase();
    return {
      primary: businessName,
      secondary: hasDistinctPerson ? `Business · ${personName}` : 'Business',
    };
  }
  return {
    primary: personName || contact.email?.trim() || 'Unnamed contact',
    secondary: 'Individual',
  };
}

function getPrimaryPhone(contact: Contact): string {
  if (contact.primaryPhoneType === 'businessPhone' && contact.businessPhone) return contact.businessPhone;
  if (contact.primaryPhoneType === 'cellPhone' && contact.cellPhone) return contact.cellPhone;
  if (contact.primaryPhoneType === 'homePhone' && contact.homePhone) return contact.homePhone;
  return contact.cellPhone || contact.businessPhone || contact.homePhone || '—';
}

const DraggableTableRowInner = React.forwardRef<HTMLTableRowElement, React.ComponentProps<typeof TableRow>>(
  (props, ref) => <TableRow {...props} ref={ref} />,
);
DraggableTableRowInner.displayName = 'DraggableTableRowInner';

const DraggableTableRow = ({
  contact,
  isHighlighted,
  onClick,
  children,
}: {
  contact: Contact;
  isHighlighted?: boolean;
  onClick?: () => void;
  children: React.ReactNode;
}) => {
  const [{ isDragging }, drag] = useDragDnd(
    () => ({
      type: ItemTypes.CONTACT,
      item: contact,
      collect: (monitor) => ({ isDragging: !!monitor.isDragging() }),
    }),
    [contact],
  );

  return (
    <DraggableTableRowInner
      id={`row-${contact.id}`}
      ref={(node) => {
        drag(node);
      }}
      onClick={onClick}
      className={cn(
        'group cursor-pointer border-b border-slate-100 dark:border-slate-800/80 transition-colors duration-150 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20',
        isDragging && 'opacity-50',
        isHighlighted && 'bg-primary/10 ring-2 ring-primary ring-inset',
      )}
    >
      {children}
    </DraggableTableRowInner>
  );
};

interface CategoryNavItemProps {
  folder: FolderData;
  allFolders: FolderData[];
  countByFolderId: Map<string, number>;
  level?: number;
  selectedFolderId: string;
  expandedFolders: Set<string>;
  onSelectFolder: (id: string) => void;
  onToggleExpand: (id: string) => void;
  onRenameStart: (folder: FolderData) => void;
  onDrop: (item: DroppableItem, targetFolderId: string) => void;
  onAddSubfolder: (parentId: string) => void;
  onDelete: (folder: FolderData) => void;
  renamingFolderId: string | null;
  renameInputValue: string;
  onRenameChange: (val: string) => void;
  onRenameConfirm: () => void;
  onRenameCancel: () => void;
}

const CategoryNavItem = ({
  folder,
  allFolders,
  countByFolderId,
  level = 0,
  selectedFolderId,
  expandedFolders,
  onSelectFolder,
  onToggleExpand,
  onRenameStart,
  onDrop,
  onAddSubfolder,
  onDelete,
  renamingFolderId,
  renameInputValue,
  onRenameChange,
  onRenameConfirm,
  onRenameCancel,
}: CategoryNavItemProps) => {
  const childFolders = useMemo(
    () => sortContactFolders(allFolders.filter((f) => f.parentId === folder.id)),
    [allFolders, folder.id],
  );
  const hasChildren = childFolders.length > 0;
  const isExpanded = expandedFolders.has(folder.id);
  const isRenaming = renamingFolderId === folder.id;
  const isSystem = isProtectedSystemFolder(folder);
  const isSelected = selectedFolderId === folder.id && !isRenaming;
  const iconName = level === 0 ? getCategoryIconName(folder.name) : null;
  const count = countByFolderId.get(folder.id) ?? 0;

  const [{ isDragging }, drag] = useDragDnd(
    () => ({
      type: ItemTypes.FOLDER,
      item: { ...folder, type: 'folder' },
      canDrag: !isRenaming && !isSystem,
      collect: (monitor) => ({ isDragging: !!monitor.isDragging() }),
    }),
    [folder, isRenaming, isSystem],
  );

  const [{ canDrop, isOver }, drop] = useDropDnd(
    () => ({
      accept: [ItemTypes.CONTACT, ItemTypes.FOLDER],
      drop: (item: DroppableItem) => onDrop(item, folder.id),
      collect: (monitor) => ({ isOver: !!monitor.isOver(), canDrop: !!monitor.canDrop() }),
    }),
    [folder.id, onDrop],
  );

  return (
    <div style={{ paddingLeft: level > 0 ? `${level * 0.875}rem` : undefined }}>
      <div
        ref={(node) => {
          drop(node);
          drag(node);
        }}
        className={cn(
          'group/nav flex items-center justify-between gap-1.5 rounded-lg px-2.5 h-10 transition-colors duration-150',
          isRenaming
            ? 'bg-background'
            : isSelected
              ? 'bg-emerald-50/90 dark:bg-emerald-950/40 text-primary font-semibold'
              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60',
          isOver && canDrop && 'bg-emerald-100/80 dark:bg-emerald-900/40 ring-1 ring-primary',
          isDragging && 'opacity-50',
        )}
      >
        <div
          className="flex min-w-0 flex-1 items-center gap-2.5 h-full cursor-pointer"
          onClick={() => !isRenaming && onSelectFolder(folder.id)}
        >
          {hasChildren && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleExpand(folder.id);
              }}
              aria-label={isExpanded ? `Collapse ${folder.name}` : `Expand ${folder.name}`}
              className="flex h-4 w-4 shrink-0 items-center justify-center rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <ChevronRight className={cn('h-3.5 w-3.5 transition-transform duration-150', isExpanded && 'rotate-90')} />
            </button>
          )}
          {iconName ? (
            <OgeemoIcon name={iconName} framed={false} className="h-5 w-5 shrink-0" />
          ) : (
            <Folder
              className={cn(
                'h-4 w-4 shrink-0',
                isSelected ? 'text-primary' : 'text-slate-400 dark:text-slate-500',
              )}
            />
          )}
          {isRenaming ? (
            <Input
              autoFocus
              value={renameInputValue}
              onChange={(e) => onRenameChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') onRenameConfirm();
                if (e.key === 'Escape') onRenameCancel();
              }}
              onBlur={onRenameConfirm}
              className="h-7 text-sm"
              onClick={(e) => e.stopPropagation()}
            />
          ) : (
            <span className="truncate text-[13.5px] leading-none">{folder.name}</span>
          )}
        </div>

        {!isRenaming && (
          <div className="flex items-center gap-1 shrink-0">
            <span
              className={cn(
                'text-xs tabular-nums',
                isSelected ? 'text-primary font-semibold' : 'text-slate-400 dark:text-slate-500',
              )}
            >
              {count}
            </span>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  onClick={(e) => e.stopPropagation()}
                  aria-label={`Folder options for ${folder.name}`}
                  title={`Folder options for ${folder.name}`}
                  className={cn(
                    'flex h-6 w-6 items-center justify-center rounded transition-colors hover:bg-slate-200/70 hover:text-slate-800 dark:hover:bg-slate-700 dark:hover:text-slate-100',
                    isSelected
                      ? 'text-primary/80 hover:text-primary'
                      : 'text-slate-400 dark:text-slate-500',
                  )}
                >
                  <MoreHorizontal className="h-3.5 w-3.5" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                <DropdownMenuItem onSelect={() => onAddSubfolder(folder.id)}>
                  <FolderPlus className="mr-2 h-4 w-4" />
                  Create subfolder
                </DropdownMenuItem>
                {isSystem ? (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel className="text-[11px] font-normal text-slate-400 dark:text-slate-500">
                      Core category (protected)
                    </DropdownMenuLabel>
                  </>
                ) : (
                  <>
                    <DropdownMenuItem onSelect={() => onRenameStart(folder)}>
                      <Pencil className="mr-2 h-4 w-4" />
                      Rename
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="text-destructive focus:text-destructive"
                      onSelect={() => onDelete(folder)}
                    >
                      <Trash2 className="mr-2 h-4 w-4" />
                      Delete folder
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </div>

      {isExpanded &&
        childFolders.map((child) => (
          <CategoryNavItem
            key={child.id}
            folder={child}
            allFolders={allFolders}
            countByFolderId={countByFolderId}
            level={level + 1}
            selectedFolderId={selectedFolderId}
            expandedFolders={expandedFolders}
            onSelectFolder={onSelectFolder}
            onToggleExpand={onToggleExpand}
            onRenameStart={onRenameStart}
            onDrop={onDrop}
            onAddSubfolder={onAddSubfolder}
            onDelete={onDelete}
            renamingFolderId={renamingFolderId}
            renameInputValue={renameInputValue}
            onRenameChange={onRenameChange}
            onRenameConfirm={onRenameConfirm}
            onRenameCancel={onRenameCancel}
          />
        ))}
    </div>
  );
};

export function ContactsView() {
  const [folders, setFolders] = useState<FolderData[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [customIndustries, setCustomIndustries] = useState<Industry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedFolderId, setSelectedFolderId] = useState<string>('all');
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedContactIds, setSelectedContactIds] = useState<string[]>([]);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [customFoldersOpen, setCustomFoldersOpen] = useState(false);
  const [renamingFolder, setRenamingFolder] = useState<FolderData | null>(null);
  const [renameInputValue, setRenameInputValue] = useState('');
  const [isContactFormOpen, setIsContactFormOpen] = useState(false);
  const [contactToEdit, setContactToEdit] = useState<Contact | null>(null);
  const [contactToDelete, setContactToDelete] = useState<Contact | null>(null);
  const [contactToMerge, setContactToMerge] = useState<Contact | null>(null);
  const [folderToDelete, setFolderToDelete] = useState<FolderData | null>(null);
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
  const [isNewFolderDialogOpen, setIsNewFolderDialogOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderParentId, setNewFolderParentId] = useState<string | null>(null);
  const [isBulkDeleteAlertOpen, setIsBulkDeleteAlertOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [blockedContacts, setBlockedContacts] = useState<BlockedContact[] | null>(null);
  const [isLogTimeDialogOpen, setIsLogTimeDialogOpen] = useState(false);
  const [preselectedContactId, setPreselectedContactId] = useState<string | null>(null);
  const [workersForDialog, setWorkersForSelection] = useState<Worker[]>([]);
  const [documentsDialogContact, setDocumentsDialogContact] = useState<Contact | null>(null);

  const { toast } = useToast();
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const highlightedId = searchParams ? searchParams.get('highlight') : null;
  const actionIntent = searchParams ? searchParams.get('action') : null;
  const prefillName = searchParams ? searchParams.get('name') : null;
  const editContactId = searchParams ? searchParams.get('contactId') : null;
  const [prefillContactData, setPrefillContactData] = useState<Partial<AssistantContactDraft> | undefined>(undefined);
  const handledEditIntentRef = useRef<string | null>(null);

  useEffect(() => {
    if (actionIntent === 'new') {
      setContactToEdit(null);
      setPrefillContactData(prefillName ? { name: decodeURIComponent(prefillName) } : {});
      setIsContactFormOpen(true);
    }
  }, [actionIntent, prefillName]);

  useEffect(() => {
    if (actionIntent !== 'edit' || !editContactId) {
      handledEditIntentRef.current = null;
      return;
    }
    if (isLoading || handledEditIntentRef.current === editContactId) return;
    const contact = contacts.find((c) => c.id === editContactId);
    if (!contact) return;
    handledEditIntentRef.current = editContactId;
    setContactToEdit(contact);
    setPrefillContactData(undefined);
    setIsContactFormOpen(true);
  }, [actionIntent, editContactId, isLoading, contacts]);

  useEffect(
    () =>
      subscribeToCopilotWorkflowEvent('copilot:open_contact_form', ({ draft }) => {
        setContactToEdit(null);
        setPrefillContactData(draft);
        setIsContactFormOpen(true);
      }),
    [],
  );

  useEffect(
    () =>
      subscribeToCopilotWorkflowEvent('copilot:update_contact_draft', ({ patch }) => {
        setPrefillContactData((prev) => ({ ...(prev || {}), ...patch }));
      }),
    [],
  );

  useEffect(
    () =>
      subscribeToCopilotWorkflowEvent('copilot:open_contact', ({ contactId, patch }) => {
        const openContact = async () => {
          let contact: Contact | null | undefined = user
            ? await getContactById(contactId).catch(() => null)
            : null;
          contact = contact ?? contacts.find((c) => c.id === contactId);
          if (!contact) {
            toast({
              variant: 'destructive',
              title: 'Contact not found',
              description: "I couldn't find that record in your local database.",
            });
            return;
          }
          const freshContact = contact;
          setContacts((prev) =>
            prev.some((c) => c.id === freshContact.id)
              ? prev.map((c) => (c.id === freshContact.id ? freshContact : c))
              : [freshContact, ...prev],
          );
          setContactToEdit(freshContact);
          setPrefillContactData(patch);
          setIsContactFormOpen(true);
        };
        void openContact();
      }),
    [contacts, toast, user],
  );

  const loadData = useCallback(async () => {
    if (!user) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      try {
        const allFolders = await ensureSystemFolders(user.uid);
        setFolders(allFolders);
      } catch (error: any) {
        console.warn('Contacts bootstrap: folder load failed, keeping the folders already loaded.', error);
      }

      const [fetchedContacts, fetchedCompanies, fetchedIndustries, fetchedWorkers] = await Promise.all([
        getContacts(user.uid),
        getCompanies(user.uid),
        getIndustries(user.uid),
        getWorkers(user.uid),
      ]);
      setContacts(fetchedContacts);
      setCompanies(fetchedCompanies);
      setCustomIndustries(fetchedIndustries);
      setWorkersForSelection(fetchedWorkers);
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Error', description: error.message });
    } finally {
      setIsLoading(false);
    }
  }, [user, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(
    () =>
      subscribeToCopilotWorkflowEvent('copilot:data_changed', ({ areas }) => {
        if (areas.includes('contacts')) void loadData();
      }),
    [loadData],
  );

  const folderById = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders]);
  const folderIdSet = useMemo(() => new Set(folders.map((f) => f.id)), [folders]);
  const folderNameById = useMemo(() => new Map(folders.map((f) => [f.id, f.name])), [folders]);

  const folderPathById = useMemo(() => {
    const paths = new Map<string, string>();
    for (const folder of folders) {
      const segments: string[] = [];
      let cursor: FolderData | undefined = folder;
      const seen = new Set<string>();
      while (cursor && !seen.has(cursor.id)) {
        seen.add(cursor.id);
        segments.unshift(cursor.name);
        cursor = cursor.parentId ? folderById.get(cursor.parentId) : undefined;
      }
      paths.set(folder.id, segments.join(' / '));
    }
    return paths;
  }, [folders, folderById]);

  const { coreCategoryFolders, customRootFolders } = useMemo(() => {
    const roots = sortContactFolders(folders.filter((f) => !f.parentId));
    const core: FolderData[] = [];
    const custom: FolderData[] = [];
    for (const folder of roots) {
      if (isProtectedSystemFolder(folder)) {
        core.push(folder);
      } else {
        custom.push(folder);
      }
    }
    return { coreCategoryFolders: core, customRootFolders: custom };
  }, [folders]);

  const { coreFolderOptions, customFolderOptions } = useMemo(() => {
    const childrenByParent = new Map<string, FolderData[]>();
    for (const folder of folders) {
      if (!folder.parentId) continue;
      const list = childrenByParent.get(folder.parentId) ?? [];
      list.push(folder);
      childrenByParent.set(folder.parentId, list);
    }

    const flattenTree = (roots: FolderData[]) => {
      const result: { folder: FolderData; depth: number; pathLabel: string }[] = [];
      const visited = new Set<string>();
      const walk = (node: FolderData, depth: number) => {
        if (visited.has(node.id)) return;
        visited.add(node.id);
        result.push({
          folder: node,
          depth,
          pathLabel: folderPathById.get(node.id) ?? node.name,
        });
        const children = sortContactFolders(childrenByParent.get(node.id) ?? []);
        for (const child of children) {
          walk(child, depth + 1);
        }
      };
      for (const root of roots) {
        walk(root, 0);
      }
      return result;
    };

    return {
      coreFolderOptions: flattenTree(coreCategoryFolders),
      customFolderOptions: flattenTree(customRootFolders),
    };
  }, [folders, coreCategoryFolders, customRootFolders, folderPathById]);

  const countByFolderId = useMemo(() => {
    const counts = new Map<string, number>();
    for (const folder of folders) {
      const descendants = new Set(descendantFolderIds(folders, folder.id));
      let count = 0;
      for (const c of contacts) {
        if (c.folderId && descendants.has(c.folderId)) count += 1;
      }
      counts.set(folder.id, count);
    }
    return counts;
  }, [folders, contacts]);

  const unassignedCount = useMemo(
    () => contacts.filter((c) => !c.folderId || !folderIdSet.has(c.folderId)).length,
    [contacts, folderIdSet],
  );

  const displayedContacts = useMemo(() => {
    let scoped: Contact[];
    if (selectedFolderId === 'all') {
      scoped = contacts;
    } else if (selectedFolderId === 'unassigned') {
      scoped = contacts.filter((c) => !c.folderId || !folderIdSet.has(c.folderId));
    } else {
      const allowed = new Set(descendantFolderIds(folders, selectedFolderId));
      scoped = contacts.filter((c) => c.folderId && allowed.has(c.folderId));
    }
    const filtered = filterContacts(scoped, searchQuery);
    return filtered.sort((a, b) => {
      const aLabel = getContactDisplayInfo(a).primary.toLowerCase();
      const bLabel = getContactDisplayInfo(b).primary.toLowerCase();
      const cmp = aLabel.localeCompare(bLabel);
      return sortDirection === 'asc' ? cmp : -cmp;
    });
  }, [contacts, folders, folderIdSet, selectedFolderId, searchQuery, sortDirection]);

  const selectedFolder = useMemo(() => {
    if (selectedFolderId === 'all' || selectedFolderId === 'unassigned') return null;
    return folderById.get(selectedFolderId) ?? null;
  }, [selectedFolderId, folderById]);

  const selectedFolderAncestors = useMemo(() => {
    if (!selectedFolder?.parentId) return [];
    const ancestors: FolderData[] = [];
    let cursor = folderById.get(selectedFolder.parentId);
    const seen = new Set<string>([selectedFolder.id]);
    while (cursor && !seen.has(cursor.id)) {
      seen.add(cursor.id);
      ancestors.unshift(cursor);
      cursor = cursor.parentId ? folderById.get(cursor.parentId) : undefined;
    }
    return ancestors;
  }, [selectedFolder, folderById]);

  const selectedFolderHasChildren = useMemo(() => {
    if (!selectedFolder) return false;
    return folders.some((f) => f.parentId === selectedFolder.id);
  }, [selectedFolder, folders]);

  const activeCategoryTitle = useMemo(() => {
    if (selectedFolderId === 'all') return 'All Contacts';
    if (selectedFolderId === 'unassigned') return 'Unassigned';
    return folderNameById.get(selectedFolderId) ?? 'Contacts';
  }, [selectedFolderId, folderNameById]);

  const visibleIds = useMemo(() => new Set(displayedContacts.map((c) => c.id)), [displayedContacts]);
  const allVisibleSelected =
    displayedContacts.length > 0 && displayedContacts.every((c) => selectedContactIds.includes(c.id));

  useEffect(() => {
    setSelectedContactIds((prev) =>
      prev.every((id) => visibleIds.has(id)) ? prev : prev.filter((id) => visibleIds.has(id)),
    );
  }, [visibleIds]);

  const handleContactSave = (savedContact: Contact, isEditing: boolean) => {
    if (isEditing) {
      setContacts((prev) => prev.map((c) => (c.id === savedContact.id ? savedContact : c)));
      setContactToEdit(savedContact);
    } else {
      setContacts((prev) => [savedContact, ...prev]);
    }
    setPrefillContactData(undefined);
    setIsContactFormOpen(false);
    if (searchParams?.get('action') === 'new' || searchParams?.get('action') === 'edit') {
      router.replace('/contacts');
    }
  };

  const handleEditSelectedContact = () => {
    if (selectedContactIds.length !== 1) return;
    const contact = contacts.find((c) => c.id === selectedContactIds[0]);
    if (!contact) return;
    setContactToEdit(contact);
    setPrefillContactData(undefined);
    setIsContactFormOpen(true);
  };

  const handleSelectFolder = useCallback((folderId: string) => {
    setSelectedFolderId(folderId);
    setSelectedContactIds([]);
    setIsSelectionMode(false);
  }, []);

  const handleToggleExpand = useCallback((folderId: string) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderId)) next.delete(folderId);
      else next.add(folderId);
      return next;
    });
  }, []);

  const expandFolderChain = useCallback(
    (targetParentId: string | null) => {
      if (!targetParentId) {
        setCustomFoldersOpen(true);
        return;
      }
      const chain: string[] = [];
      let cursor = folderById.get(targetParentId);
      let root: FolderData | undefined = cursor;
      const seen = new Set<string>();
      while (cursor && !seen.has(cursor.id)) {
        seen.add(cursor.id);
        chain.push(cursor.id);
        root = cursor;
        cursor = cursor.parentId ? folderById.get(cursor.parentId) : undefined;
      }
      if (chain.length > 0) {
        setExpandedFolders((prev) => {
          const next = new Set(prev);
          for (const id of chain) next.add(id);
          return next;
        });
      }
      if (root && !isProtectedSystemFolder(root)) {
        setCustomFoldersOpen(true);
      }
    },
    [folderById],
  );

  const openNewFolderDialog = useCallback((parentId: string | null) => {
    setNewFolderParentId(parentId);
    setNewFolderName('');
    setIsNewFolderDialogOpen(true);
  }, []);

  const handleDrop = useCallback(
    async (item: DroppableItem, newFolderId: string | null) => {
      if (!user) return;
      if (item.id === newFolderId) return;
      if ('email' in item || !('type' in item && item.type === 'folder')) {
        const contact = item as Contact;
        if (contact.folderId === newFolderId || !newFolderId) return;
        try {
          await updateContact(contact.id, { folderId: newFolderId });
          setContacts((prev) => prev.map((c) => (c.id === contact.id ? { ...c, folderId: newFolderId } : c)));
          toast({ title: 'Contact moved', description: `Moved to ${folderNameById.get(newFolderId) ?? 'folder'}.` });
        } catch (error: any) {
          toast({ variant: 'destructive', title: 'Move Failed', description: error.message });
        }
      } else {
        if (item.parentId === newFolderId) return;
        if (newFolderId && wouldCreateCycle(folders, item.id, newFolderId)) {
          toast({
            variant: 'destructive',
            title: 'Cannot move here',
            description: 'A folder cannot be moved into itself or one of its own subfolders.',
          });
          return;
        }
        const folder = folders.find((f) => f.id === item.id);
        if (folder && isProtectedSystemFolder(folder)) {
          toast({ variant: 'destructive', title: 'Protected Category', description: 'Core categories cannot be moved.' });
          return;
        }
        try {
          await updateFolder(item.id, { parentId: newFolderId });
          setFolders((prev) => prev.map((f) => (f.id === item.id ? { ...f, parentId: newFolderId } : f)));
          expandFolderChain(newFolderId);
          toast({ title: 'Folder moved' });
        } catch (error: any) {
          toast({ variant: 'destructive', title: 'Move Failed', description: error.message });
        }
      }
    },
    [user, toast, folders, folderNameById, expandFolderChain],
  );

  const handleRenameConfirm = useCallback(async () => {
    if (!renamingFolder || !renameInputValue.trim() || renamingFolder.name === renameInputValue.trim()) {
      setRenamingFolder(null);
      return;
    }
    try {
      await updateFolder(renamingFolder.id, { name: renameInputValue.trim() });
      setFolders((prev) =>
        prev.map((f) => (f.id === renamingFolder.id ? { ...f, name: renameInputValue.trim() } : f)),
      );
      toast({ title: 'Folder renamed' });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Rename Failed', description: error.message });
    } finally {
      setRenamingFolder(null);
    }
  }, [renamingFolder, renameInputValue, toast]);

  const handleConfirmDeleteFolder = async () => {
    if (!user || !folderToDelete) return;
    try {
      await deleteFolders([folderToDelete.id]);
      if (selectedFolderId === folderToDelete.id) setSelectedFolderId('all');
      await loadData();
      toast({
        title: 'Folder deleted',
        description: 'Its contacts and subfolders were safely moved up to the parent category.',
      });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Delete Failed', description: error.message });
    } finally {
      setFolderToDelete(null);
    }
  };

  const handleConfirmDeleteContact = async () => {
    if (!contactToDelete) return;
    try {
      await deleteContacts([contactToDelete.id]);
      setContacts((prev) => prev.filter((c) => c.id !== contactToDelete.id));
      toast({ title: 'Contact deleted' });
    } catch (error: any) {
      const blocked = blockedContactsFrom(error);
      if (blocked) setBlockedContacts(blocked);
      else toast({ variant: 'destructive', title: 'Delete Failed', description: error.message });
    } finally {
      setContactToDelete(null);
    }
  };

  const handleMergeConfirm = async (sourceContactId: string, masterContactId: string) => {
    try {
      const result = await mergeContacts(sourceContactId, masterContactId);
      setContacts((prev) => prev.filter((c) => c.id !== sourceContactId));
      setSelectedContactIds((prev) => prev.filter((id) => id !== sourceContactId));
      loadData();
      toast({
        title: 'Merge successful',
        description: `The duplicate was removed. Moved to the master contact: ${summarizeReassignments(result.reassigned)}.`,
      });
    } catch (error: any) {
      loadData();
      toast({
        variant: 'destructive',
        title: 'Merge Failed',
        description: `${error.message} The duplicate was not deleted; you can safely try again.`,
      });
    } finally {
      setContactToMerge(null);
    }
  };

  const handleConfirmBulkDelete = async () => {
    if (selectedContactIds.length === 0) return;
    try {
      await deleteContacts(selectedContactIds);
      setContacts((prev) => prev.filter((c) => !selectedContactIds.includes(c.id)));
      toast({ title: `${selectedContactIds.length} contacts deleted` });
      setSelectedContactIds([]);
      setIsSelectionMode(false);
    } catch (error: any) {
      const blocked = blockedContactsFrom(error);
      if (blocked) setBlockedContacts(blocked);
      else toast({ variant: 'destructive', title: 'Delete Failed', description: error.message });
    } finally {
      setIsBulkDeleteAlertOpen(false);
    }
  };

  const handleCreateFolder = async () => {
    if (!user || !newFolderName.trim()) return;
    try {
      const newFolder = await addFolder({
        name: newFolderName.trim(),
        userId: user.uid,
        parentId: newFolderParentId,
      });
      setFolders((prev) => [...prev, newFolder]);
      expandFolderChain(newFolderParentId);
      toast({
        title: newFolderParentId ? 'Subfolder created' : 'Folder created',
        description: newFolderParentId
          ? `Added "${newFolder.name}" inside ${folderNameById.get(newFolderParentId) ?? 'folder'}.`
          : `Added "${newFolder.name}" under Custom folders.`,
      });
      setIsNewFolderDialogOpen(false);
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Error', description: error.message });
    }
  };

  useEffect(() => {
    if (highlightedId && !isLoading && contacts.length > 0) {
      const contact = contacts.find((c) => c.id === highlightedId);
      if (contact) {
        const timeoutId = setTimeout(() => {
          const rowElement = document.getElementById(`row-${highlightedId}`);
          if (rowElement) {
            rowElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }, 300);
        return () => clearTimeout(timeoutId);
      }
    }
  }, [highlightedId, isLoading, contacts]);

  if (isLoading) return <ContactsSkeleton />;

  const showCategoryColumn =
    selectedFolderId === 'all' || selectedFolderId === 'unassigned' || selectedFolderHasChildren;
  const totalColSpan = (isSelectionMode ? 1 : 0) + (showCategoryColumn ? 5 : 4);

  return (
    <>
      <div className="relative mx-auto flex min-h-full w-full max-w-[1320px] flex-col px-4 py-6 sm:px-6 lg:px-8">
        {/* Clean Page Header */}
        <header className="print:hidden mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-1.5 shadow-xs">
              <OgeemoIcon name="contacts-hub" className="h-9 w-9" framed={false} />
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight font-headline text-slate-900 dark:text-slate-100">
              Contacts
            </h1>
          </div>
          <Button
            onClick={() => {
              setContactToEdit(null);
              setIsContactFormOpen(true);
            }}
            className="h-10 rounded-xl px-5 font-medium whitespace-nowrap"
          >
            <Plus className="mr-1.5 h-4 w-4" />
            New contact
          </Button>
        </header>

        {/* Two-Card Workspace */}
        <div className="flex flex-1 flex-col items-start gap-5 lg:flex-row">
          {/* Left Categories Card */}
          <aside
            aria-label="Contact categories"
            className="w-full shrink-0 rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 lg:w-[264px]"
          >
            <div className="mb-2 border-b border-slate-100 dark:border-slate-800 px-2 pb-2.5">
              <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Categories
              </h2>
            </div>

            <nav className="flex flex-col gap-0.5">
              {/* All Contacts */}
              <button
                type="button"
                onClick={() => handleSelectFolder('all')}
                className={cn(
                  'flex h-10 w-full items-center justify-between gap-2 rounded-lg px-2.5 text-left transition-colors duration-150',
                  selectedFolderId === 'all'
                    ? 'bg-emerald-50/90 dark:bg-emerald-950/40 text-primary font-semibold'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60',
                )}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <OgeemoIcon name="contacts-hub" framed={false} className="h-5 w-5 shrink-0" />
                  <span className="truncate text-[13.5px] leading-none">All Contacts</span>
                </span>
                <span
                  className={cn(
                    'mr-7 text-xs tabular-nums',
                    selectedFolderId === 'all' ? 'text-primary font-semibold' : 'text-slate-400 dark:text-slate-500',
                  )}
                >
                  {contacts.length}
                </span>
              </button>

              {/* 5 Core System Categories */}
              {coreCategoryFolders.map((folder) => (
                <CategoryNavItem
                  key={folder.id}
                  folder={folder}
                  allFolders={folders}
                  countByFolderId={countByFolderId}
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
                  onAddSubfolder={openNewFolderDialog}
                  onDelete={setFolderToDelete}
                  renamingFolderId={renamingFolder?.id || null}
                  renameInputValue={renameInputValue}
                  onRenameChange={setRenameInputValue}
                  onRenameConfirm={handleRenameConfirm}
                  onRenameCancel={() => setRenamingFolder(null)}
                />
              ))}

              {/* Divider + Unassigned */}
              <div className="my-2 border-t border-slate-100 dark:border-slate-800" />
              <button
                type="button"
                onClick={() => handleSelectFolder('unassigned')}
                className={cn(
                  'flex h-10 w-full items-center justify-between gap-2 rounded-lg px-2.5 text-left transition-colors duration-150',
                  selectedFolderId === 'unassigned'
                    ? 'bg-emerald-50/90 dark:bg-emerald-950/40 text-primary font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60',
                )}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <Folder
                    className={cn(
                      'h-4 w-4 shrink-0',
                      selectedFolderId === 'unassigned' ? 'text-primary' : 'text-slate-400 dark:text-slate-500',
                    )}
                  />
                  <span className="truncate text-[13.5px] leading-none">Unassigned</span>
                </span>
                <span
                  className={cn(
                    'mr-7 text-xs tabular-nums',
                    selectedFolderId === 'unassigned'
                      ? 'text-primary font-semibold'
                      : 'text-slate-400 dark:text-slate-500',
                  )}
                >
                  {unassignedCount}
                </span>
              </button>

              {/* Collapsible Custom Folders */}
              <div className="mt-1">
                <button
                  type="button"
                  onClick={() => setCustomFoldersOpen((prev) => !prev)}
                  aria-expanded={customFoldersOpen}
                  className="flex h-9 w-full items-center justify-between rounded-lg px-2.5 text-left text-xs font-semibold text-slate-600 dark:text-slate-400 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60"
                >
                  <span className="flex items-center gap-1.5">
                    <span>Custom folders</span>
                    {customRootFolders.length > 0 && (
                      <span className="text-[11px] font-normal text-slate-400 tabular-nums">
                        ({customRootFolders.length})
                      </span>
                    )}
                  </span>
                  <ChevronRight
                    className={cn(
                      'h-3.5 w-3.5 text-slate-400 transition-transform duration-150',
                      customFoldersOpen && 'rotate-90',
                    )}
                  />
                </button>

                {customFoldersOpen && (
                  <div className="mt-1 space-y-0.5">
                    {customRootFolders.length === 0 ? (
                      <p className="px-2.5 py-2 text-xs text-slate-400 dark:text-slate-500">
                        No custom folders yet.
                      </p>
                    ) : (
                      customRootFolders.map((folder) => (
                        <CategoryNavItem
                          key={folder.id}
                          folder={folder}
                          allFolders={folders}
                          countByFolderId={countByFolderId}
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
                          onAddSubfolder={openNewFolderDialog}
                          onDelete={setFolderToDelete}
                          renamingFolderId={renamingFolder?.id || null}
                          renameInputValue={renameInputValue}
                          onRenameChange={setRenameInputValue}
                          onRenameConfirm={handleRenameConfirm}
                          onRenameCancel={() => setRenamingFolder(null)}
                        />
                      ))
                    )}
                  </div>
                )}
              </div>
            </nav>

            <Button
              type="button"
              variant="outline"
              onClick={() => openNewFolderDialog(selectedFolder ? selectedFolder.id : null)}
              className="mt-3 h-9 w-full rounded-lg border-slate-200 dark:border-slate-700 text-xs font-medium text-primary hover:bg-emerald-50/70 hover:text-primary dark:hover:bg-emerald-950/30"
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              New folder
            </Button>
          </aside>

          {/* Right Contacts Directory Card */}
          <section
            aria-label="Contacts list"
            className="min-w-0 flex-1 w-full overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900"
          >
            {/* Directory Toolbar */}
            <div className="flex flex-col gap-3 border-b border-slate-100 dark:border-slate-800 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                {selectedFolderAncestors.length > 0 && (
                  <div className="mb-0.5 flex flex-wrap items-center gap-1 text-xs text-slate-400 dark:text-slate-500">
                    {selectedFolderAncestors.map((ancestor) => (
                      <React.Fragment key={ancestor.id}>
                        <button
                          type="button"
                          onClick={() => handleSelectFolder(ancestor.id)}
                          className="transition-colors hover:text-primary"
                        >
                          {ancestor.name}
                        </button>
                        <ChevronRight className="h-3 w-3 shrink-0" />
                      </React.Fragment>
                    ))}
                  </div>
                )}
                <h2 className="truncate text-lg font-bold text-slate-900 dark:text-slate-100">
                  {activeCategoryTitle}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {searchQuery.trim()
                    ? `${displayedContacts.length} matching ${displayedContacts.length === 1 ? 'contact' : 'contacts'}`
                    : `${displayedContacts.length} ${displayedContacts.length === 1 ? 'contact' : 'contacts'}`}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isSelectionMode ? (
                  <>
                    {selectedContactIds.length > 0 && (
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() => setIsBulkDeleteAlertOpen(true)}
                        className="h-9 rounded-lg whitespace-nowrap"
                      >
                        <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                        Delete ({selectedContactIds.length})
                      </Button>
                    )}
                    {selectedContactIds.length === 1 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleEditSelectedContact}
                        className="h-9 rounded-lg whitespace-nowrap"
                      >
                        <Pencil className="mr-1.5 h-3.5 w-3.5" />
                        Edit
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setIsSelectionMode(false);
                        setSelectedContactIds([]);
                      }}
                      className="h-9 rounded-lg text-slate-600 dark:text-slate-300 whitespace-nowrap"
                    >
                      Done
                    </Button>
                  </>
                ) : (
                  <>
                    {selectedFolder && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => openNewFolderDialog(selectedFolder.id)}
                        className="h-9 rounded-lg border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 hover:border-primary/40 hover:bg-emerald-50/70 hover:text-primary dark:text-slate-300 dark:hover:bg-emerald-950/30 whitespace-nowrap"
                      >
                        <FolderPlus className="mr-1.5 h-3.5 w-3.5" />
                        Subfolder
                      </Button>
                    )}
                    {displayedContacts.length > 0 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setIsSelectionMode(true)}
                        className="h-9 rounded-lg text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 whitespace-nowrap"
                      >
                        <CheckSquare className="mr-1.5 h-3.5 w-3.5" />
                        Select
                      </Button>
                    )}
                  </>
                )}

                <div className="relative w-full sm:w-72 md:w-80">
                  <OgeemoIcon
                    name="utility-search"
                    framed={false}
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
                  />
                  <Input
                    type="search"
                    name="contacts-hub-search"
                    autoComplete="off"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search name, company, email or phone..."
                    aria-label="Search contacts"
                    className="h-9 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950 pl-9 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                  />
                </div>
              </div>
            </div>

            {/* Contacts Table */}
            <div className="overflow-x-auto">
              <Table className="min-w-[680px]">
                <TableHeader>
                  <TableRow className="border-b border-slate-200/70 dark:border-slate-800 bg-[#f4f7f5] dark:bg-slate-800/60 hover:bg-[#f4f7f5] dark:hover:bg-slate-800/60">
                    {isSelectionMode && (
                      <TableHead className="w-[44px] pl-5 pr-0">
                        <Checkbox
                          aria-label="Select all visible contacts"
                          onCheckedChange={(checked) =>
                            setSelectedContactIds(checked ? displayedContacts.map((c) => c.id) : [])
                          }
                          checked={allVisibleSelected}
                        />
                      </TableHead>
                    )}
                    <TableHead className={cn('h-10 text-xs font-semibold text-slate-600 dark:text-slate-300', !isSelectionMode && 'pl-5')}>
                      <button
                        type="button"
                        onClick={() => setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
                        className="inline-flex items-center gap-1.5 font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100 whitespace-nowrap"
                      >
                        <span>Name / Primary contact</span>
                        {sortDirection === 'asc' ? (
                          <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                        ) : (
                          <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
                        )}
                      </button>
                    </TableHead>
                    <TableHead className="h-10 text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Email
                    </TableHead>
                    <TableHead className="h-10 text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Phone
                    </TableHead>
                    {showCategoryColumn && (
                      <TableHead className="h-10 text-xs font-semibold text-slate-600 dark:text-slate-300">
                        Category
                      </TableHead>
                    )}
                    <TableHead className="h-10 w-[84px] pr-5 text-right">
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {displayedContacts.map((contact) => {
                    const { primary, secondary } = getContactDisplayInfo(contact);
                    const email = contact.email?.trim() || '—';
                    const phone = getPrimaryPhone(contact);
                    const categoryLabel =
                      (contact.folderId &&
                        (selectedFolderId === 'all'
                          ? folderPathById.get(contact.folderId)
                          : folderNameById.get(contact.folderId))) ||
                      'Unassigned';

                    return (
                      <DraggableTableRow
                        key={contact.id}
                        contact={contact}
                        isHighlighted={highlightedId === contact.id}
                        onClick={() => {
                          if (isSelectionMode) {
                            setSelectedContactIds((prev) =>
                              prev.includes(contact.id)
                                ? prev.filter((id) => id !== contact.id)
                                : [...prev, contact.id],
                            );
                          } else {
                            router.push(`/contacts/${contact.id}`);
                          }
                        }}
                      >
                        {isSelectionMode && (
                          <TableCell className="pl-5 pr-0" onClick={(e) => e.stopPropagation()}>
                            <Checkbox
                              aria-label={`Select ${primary}`}
                              checked={selectedContactIds.includes(contact.id)}
                              onCheckedChange={(checked) =>
                                setSelectedContactIds((prev) =>
                                  checked ? [...prev, contact.id] : prev.filter((id) => id !== contact.id),
                                )
                              }
                            />
                          </TableCell>
                        )}

                        <TableCell className={cn('py-3.5', !isSelectionMode && 'pl-5')}>
                          <div className="min-w-0">
                            <p className="truncate text-[14px] font-semibold leading-snug text-slate-900 dark:text-slate-100">
                              {primary}
                            </p>
                            <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                              {secondary}
                            </p>
                          </div>
                        </TableCell>

                        <TableCell className="py-3.5 text-sm text-slate-700 dark:text-slate-300">
                          <span className={cn(email === '—' && 'text-slate-400 dark:text-slate-500')}>{email}</span>
                        </TableCell>

                        <TableCell className="py-3.5 text-sm tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-300">
                          <span className={cn(phone === '—' && 'text-slate-400 dark:text-slate-500')}>{phone}</span>
                        </TableCell>

                        {showCategoryColumn && (
                          <TableCell className="py-3.5 text-sm text-slate-600 dark:text-slate-400 whitespace-nowrap">
                            {categoryLabel}
                          </TableCell>
                        )}

                        <TableCell className="py-3.5 pr-4 text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="inline-flex items-center justify-end gap-0.5">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  aria-label={`Actions for ${primary}`}
                                  className="h-8 w-8 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                                >
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem
                                  onSelect={() => {
                                    setContactToEdit(contact);
                                    setIsContactFormOpen(true);
                                  }}
                                >
                                  <Pencil className="mr-2 h-4 w-4" /> Edit Details
                                </DropdownMenuItem>
                                <DropdownMenuItem onSelect={() => router.push(`/contacts/${contact.id}`)}>
                                  <Users className="mr-2 h-4 w-4" /> Open Client Record
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  onClick={() => {
                                    setPreselectedContactId(contact.id);
                                    setIsLogTimeDialogOpen(true);
                                  }}
                                >
                                  <Clock className="mr-2 h-4 w-4" /> Log Time
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => router.push(`/event-manager?contactId=${contact.id}`)}>
                                  <Calendar className="mr-2 h-4 w-4" /> Schedule Task
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => router.push(`/reports/work-activity?contactId=${contact.id}`)}
                                >
                                  <ClipboardList className="mr-2 h-4 w-4" /> Generate Work Report
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => router.push(`/accounting/invoices/create?contactId=${contact.id}`)}
                                >
                                  <FileDigit className="mr-2 h-4 w-4" /> Create Invoice
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => router.push(`/projects/create?contactId=${contact.id}`)}
                                >
                                  <Briefcase className="mr-2 h-4 w-4" /> Start Project
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onSelect={() => setDocumentsDialogContact(contact)}>
                                  <Files className="mr-2 h-4 w-4" /> View Documents
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  onSelect={(e) => {
                                    e.stopPropagation();
                                    setContactToMerge(contact);
                                  }}
                                >
                                  <GitMerge className="mr-2 h-4 w-4" /> Merge Duplicate
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  className="text-destructive focus:text-destructive"
                                  onSelect={(e) => {
                                    e.stopPropagation();
                                    setContactToDelete(contact);
                                  }}
                                >
                                  <Trash2 className="mr-2 h-4 w-4" /> Delete
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>

                            <button
                              type="button"
                              onClick={() => router.push(`/contacts/${contact.id}`)}
                              aria-label={`Open ${primary}`}
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-primary/75 transition-transform duration-150 group-hover:translate-x-0.5 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                            >
                              <ChevronRight className="h-4 w-4" />
                            </button>
                          </div>
                        </TableCell>
                      </DraggableTableRow>
                    );
                  })}

                  {displayedContacts.length === 0 && (
                    <TableRow className="hover:bg-transparent">
                      <TableCell colSpan={totalColSpan} className="py-14 text-center">
                        <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                          {searchQuery.trim()
                            ? 'No contacts match your search.'
                            : `No contacts in ${activeCategoryTitle} yet.`}
                        </p>
                        <div className="mt-3 flex items-center justify-center gap-2">
                          {searchQuery.trim() ? (
                            <Button type="button" variant="outline" size="sm" onClick={() => setSearchQuery('')}>
                              Clear search
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => {
                                setContactToEdit(null);
                                setIsContactFormOpen(true);
                              }}
                            >
                              <Plus className="mr-1.5 h-3.5 w-3.5" />
                              New contact
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Quiet Directory Footer */}
            {displayedContacts.length > 0 && (
              <div className="border-t border-slate-100 dark:border-slate-800 px-5 py-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Showing 1–{displayedContacts.length} of {displayedContacts.length}{' '}
                {displayedContacts.length === 1 ? 'contact' : 'contacts'}
              </div>
            )}
          </section>
        </div>

        {/* Contact Intake / Edit Panels */}
        {isContactFormOpen && !contactToEdit && (
          <NewContactPanel
            onOpenChange={(open) => {
              setIsContactFormOpen(open);
              if (!open) {
                setPrefillContactData(undefined);
                if (searchParams?.get('action') === 'new' || searchParams?.get('action') === 'edit') {
                  router.replace('/contacts');
                }
              }
            }}
            selectedFolderId={selectedFolderId === 'unassigned' ? 'all' : selectedFolderId}
            folders={folders}
            onSave={handleContactSave}
            existingContacts={contacts}
            initialData={prefillContactData}
          />
        )}

        {isContactFormOpen && contactToEdit && (
          <ContactFormDialog
            isOpen={isContactFormOpen}
            displayMode="panel"
            onOpenChange={(open) => {
              setIsContactFormOpen(open);
              if (!open) {
                setPrefillContactData(undefined);
                if (searchParams?.get('action') === 'new' || searchParams?.get('action') === 'edit') {
                  router.replace('/contacts');
                }
              }
            }}
            contactToEdit={contactToEdit}
            selectedFolderId={selectedFolderId === 'unassigned' ? 'all' : selectedFolderId}
            folders={folders}
            onFoldersChange={setFolders}
            onSave={handleContactSave}
            companies={companies}
            onCompaniesChange={setCompanies}
            existingContacts={contacts}
            customIndustries={customIndustries}
            onCustomIndustriesChange={setCustomIndustries}
            initialData={prefillContactData}
            initialEmail={prefillContactData?.email ?? ''}
          />
        )}
      </div>

      {/* Create New Folder Dialog */}
      <Dialog open={isNewFolderDialogOpen} onOpenChange={setIsNewFolderDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{newFolderParentId ? 'New Subfolder' : 'New Folder'}</DialogTitle>
            <DialogDescription>
              {newFolderParentId
                ? `Create a subfolder inside ${folderPathById.get(newFolderParentId) ?? 'this folder'}.`
                : 'Create a custom folder or choose any category or folder to nest it inside.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-3">
            <div className="space-y-2">
              <Label htmlFor="new-contact-folder-parent">Place inside</Label>
              <Select
                value={newFolderParentId ?? '__root__'}
                onValueChange={(value) => setNewFolderParentId(value === '__root__' ? null : value)}
              >
                <SelectTrigger id="new-contact-folder-parent">
                  <SelectValue placeholder="Top level (Custom folders)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__root__">Top level (Custom folders)</SelectItem>
                  {coreFolderOptions.length > 0 && (
                    <>
                      <SelectSeparator />
                      <SelectGroup>
                        <SelectLabel className="text-xs text-slate-500">Categories</SelectLabel>
                        {coreFolderOptions.map(({ folder, depth }) => (
                          <SelectItem key={folder.id} value={folder.id}>
                            <span style={{ paddingLeft: depth > 0 ? `${depth * 0.75}rem` : undefined }}>
                              {depth > 0 ? `↳ ${folder.name}` : folder.name}
                            </span>
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </>
                  )}
                  {customFolderOptions.length > 0 && (
                    <>
                      <SelectSeparator />
                      <SelectGroup>
                        <SelectLabel className="text-xs text-slate-500">Custom folders</SelectLabel>
                        {customFolderOptions.map(({ folder, depth }) => (
                          <SelectItem key={folder.id} value={folder.id}>
                            <span style={{ paddingLeft: depth > 0 ? `${depth * 0.75}rem` : undefined }}>
                              {depth > 0 ? `↳ ${folder.name}` : folder.name}
                            </span>
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </>
                  )}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-contact-folder-name">Folder name</Label>
              <Input
                id="new-contact-folder-name"
                autoFocus
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleCreateFolder();
                }}
                placeholder={newFolderParentId ? 'e.g., Corporate, VIP, Regional' : 'e.g., Referral Partners'}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setIsNewFolderDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleCreateFolder} disabled={!newFolderName.trim()}>
              {newFolderParentId ? 'Create subfolder' : 'Create folder'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Folder Confirmation */}
      <AlertDialog open={!!folderToDelete} onOpenChange={(open) => !open && setFolderToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Folder?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove &ldquo;{folderToDelete?.name}&rdquo;. Contacts inside it will not be deleted and will be
              moved up safely.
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

      {/* Delete Single Contact Confirmation */}
      <AlertDialog open={!!contactToDelete} onOpenChange={(open) => !open && setContactToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Contact?</AlertDialogTitle>
            <AlertDialogDescription>
              Permanently remove &ldquo;{contactToDelete ? getContactDisplayInfo(contactToDelete).primary : ''}&rdquo;?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDeleteContact} className="bg-destructive hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Bulk Delete Confirmation */}
      <AlertDialog open={isBulkDeleteAlertOpen} onOpenChange={setIsBulkDeleteAlertOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Selected?</AlertDialogTitle>
            <AlertDialogDescription>
              Permanently delete {selectedContactIds.length} contact{selectedContactIds.length === 1 ? '' : 's'}? This
              cannot be undone. Contacts referenced by tasks, invoices, or time logs cannot be deleted; merge duplicates
              instead.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmBulkDelete} className="bg-destructive hover:bg-destructive/90">
              Delete All
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ContactInUseDialog
        blocked={blockedContacts}
        onClose={() => setBlockedContacts(null)}
        onMerge={(contactId) => {
          const target = contacts.find((c) => c.id === contactId);
          setBlockedContacts(null);
          if (target) setContactToMerge(target);
        }}
      />

      {contactToMerge && (
        <MergeContactsDialog
          isOpen={!!contactToMerge}
          onOpenChange={(open) => {
            if (!open) setContactToMerge(null);
          }}
          sourceContact={contactToMerge}
          allContacts={contacts}
          onMergeConfirm={handleMergeConfirm}
        />
      )}

      {isLogTimeDialogOpen && (
        <LogTimeDialog
          isOpen={isLogTimeDialogOpen}
          onOpenChange={setIsLogTimeDialogOpen}
          workers={workersForDialog}
          onTimeLogged={loadData}
          preselectedContactId={preselectedContactId}
        />
      )}

      <Dialog
        open={!!documentsDialogContact}
        onOpenChange={(open) => {
          if (!open) setDocumentsDialogContact(null);
        }}
      >
        <DialogContent className="sm:max-w-3xl max-h-[85vh] flex flex-col border-slate-200 dark:border-slate-800">
          <DialogHeader>
            <DialogTitle>{documentsDialogContact?.name} — Documents</DialogTitle>
            <DialogDescription>
              View, create, or attach Google Workspace files synced automatically with Document Manager.
            </DialogDescription>
          </DialogHeader>
          <div className="flex-1 min-h-0 overflow-y-auto pr-1">
            {documentsDialogContact && (
              <ContactDocumentsPanel
                contact={documentsDialogContact}
                embedded
                onDocumentFolderReady={(folderId) => {
                  setDocumentsDialogContact((prev) => (prev ? { ...prev, documentFolderId: folderId } : prev));
                  setContacts((prev) =>
                    prev.map((c) => (c.id === documentsDialogContact.id ? { ...c, documentFolderId: folderId } : c)),
                  );
                }}
              />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
