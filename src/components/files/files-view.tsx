'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useDrag, useDrop } from 'react-dnd';
import {
  Folder,
  LoaderCircle,
  FolderPlus,
  ChevronRight,
  MoreVertical,
  Trash2,
  Pencil,
  FilePlus,
  FileText,
  Sheet,
  Presentation,
  ArrowDownAZ,
  ArrowUpZA,
  ArrowDownUp,
  Link as LinkIcon,
  Undo2,
  HardDrive,
  ExternalLink,
  CheckCircle2,
  LogOut,
  Plus,
  AlertCircle,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { OgeemoIcon, OgeemoInfoIcon as Info } from '@/components/icons/ogeemo-icons';
import { Card, CardHeader } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { type FileItem, type FolderItem } from '@/data/files';
import { useToast } from '@/hooks/use-toast';
import { getFolders, addFolder, updateFolder, deleteFolders, ensureDocumentSystemFolders } from '@/core/file-manager-folders';
import { getFiles, deleteFiles, updateFile, addFileRecord } from '@/core/file-service';
import { restoreArchive } from '@/services/restore-service';
import { safeDriveHref } from '@/lib/drive-links';
import { pathToFolder, sortFiles } from '@/lib/document-folder-delete';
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
} from "@/components/ui/dialog";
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
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Checkbox } from '../ui/checkbox';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import Link from 'next/link';
import { GoogleSignInButton } from '@/components/google/google-sign-in-button';
import { CreateWorkspaceDocDialog } from './create-workspace-doc-dialog';
import { DriveTypeIcon, GoogleWorkspaceBrowserDialog } from './google-workspace-browser-dialog';
import {
  createDriveWorkspaceItem,
  extractDriveFileIdFromUrl,
  extractDriveFolderIdFromUrl,
  getDriveFileTypeLabel,
  GoogleWorkspaceAuthError,
  renameDriveItem,
  trashDriveItem,
  type GoogleDriveItem,
  type WorkspaceCreateKind,
} from '@/lib/google-drive-api';

const ItemTypes = {
  FILE: 'file',
  FOLDER: 'folder',
};

type DroppableItem = (FileItem & { type?: string }) | (FolderItem & { type: 'folder' });

const newFileSchema = z.object({
  fileName: z.string().min(1, 'File name is required.'),
  fileUrl: z.string().min(1, 'A URL is required.').url('Please enter a valid URL.'),
  targetFolderId: z.string().min(1, 'Please select a folder.'),
});

type NewFileFormData = z.infer<typeof newFileSchema>;

const DraggableFileRow = ({ file, isHighlighted, children }: { file: FileItem; isHighlighted?: boolean; children: React.ReactNode }) => {
  const [{ isDragging }, drag] = useDrag(
    () => ({
      type: ItemTypes.FILE,
      item: file,
      collect: (monitor) => ({
        isDragging: !!monitor.isDragging(),
      }),
    }),
    [file]
  );

  return (
    <div ref={(node) => { drag(node); }} className={cn(isDragging && 'opacity-50', isHighlighted && 'bg-primary/10 animate-pulse ring-2 ring-primary ring-inset')}>
      {children}
    </div>
  );
};

const FolderTreeItem = ({
  folder,
  allFolders,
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
    <div style={{ marginLeft: level > 0 ? '1rem' : '0' }} className="my-0.5">
      <div
        ref={(node) => { drag(drop(node)); }}
        className={cn(
          'flex items-center justify-between border border-black rounded-md h-8 group',
          isRenaming ? 'bg-background' : 'hover:bg-accent',
          isOver && canDrop && 'bg-primary/20 ring-1 ring-primary',
          isDragging && 'opacity-50',
          selectedFolderId === folder.id && !isRenaming && 'bg-accent'
        )}
      >
        <div className="flex items-center flex-1 min-w-0 h-full pl-1 cursor-pointer" onClick={handleFolderClick}>
          {hasChildren ? (
            <ChevronRight
              className={cn('h-4 w-4 shrink-0 transition-transform', isExpanded && 'rotate-90')}
              onClick={(e) => {
                e.stopPropagation();
                onToggleExpand(folder.id);
              }}
            />
          ) : (
            <div className="w-4" />
          )}
          <Folder className={cn('h-4 w-4 ml-1 shrink-0', isSystem ? 'text-primary/70' : 'text-primary')} />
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
              className="h-full py-0 px-2 text-xs font-medium bg-transparent"
              onClick={(e) => e.stopPropagation()}
            />
          ) : (
            <span className={cn('text-sm truncate ml-2 flex-1 flex items-center gap-1', isSystem && 'font-bold')}>
              {folder.name}
            </span>
          )}
        </div>
        <div className="flex items-center">
          {safeDriveHref(folder.driveLink) && (
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0"
              title="Open linked Google Drive folder"
              onClick={(e) => {
                e.stopPropagation();
                window.open(safeDriveHref(folder.driveLink)!, '_blank', 'noopener,noreferrer');
              }}
            >
              <LinkIcon className="h-4 w-4 text-blue-500" />
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
              <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0">
                <MoreVertical className="h-4 w-4" />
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
  const [isLoading, setIsLoading] = useState(true);
  const [selectedFolderId, setSelectedFolderId] = useState<string>('all');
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
  const [fileSortConfig, setFileSortConfig] = useState<{ key: 'name' | 'modifiedAt'; direction: 'asc' | 'desc' }>({
    key: 'modifiedAt',
    direction: 'desc',
  });
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());

  const [isConnectingWorkspace, setIsConnectingWorkspace] = useState(false);
  const [workspaceNotice, setWorkspaceNotice] = useState<string | null>(null);
  const [isCreateWorkspaceOpen, setIsCreateWorkspaceOpen] = useState(false);
  const [createWorkspaceKind, setCreateWorkspaceKind] = useState<WorkspaceCreateKind>('doc');
  const [isDriveBrowserOpen, setIsDriveBrowserOpen] = useState(false);
  const [isDriveFolderPickerOpen, setIsDriveFolderPickerOpen] = useState(false);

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

  const form = useForm<NewFileFormData>({
    resolver: zodResolver(newFileSchema),
    defaultValues: { fileName: '', fileUrl: '', targetFolderId: 'all' },
  });

  const loadData = useCallback(async () => {
    if (!user) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const allFolders = await ensureDocumentSystemFolders(user.uid);
      const fetchedFiles = await getFiles(user.uid);
      setFolders(allFolders);
      setFiles(fetchedFiles);
      if (allFolders.length > 0) {
        const rootFolder = allFolders.find((f) => !f.parentId);
        if (rootFolder) setExpandedFolders(new Set([rootFolder.id]));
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

  const filesInSelectedFolder = useMemo(() => {
    const list = selectedFolderId === 'all' ? files : files.filter((f) => f.folderId === selectedFolderId);
    return sortFiles(list, fileSortConfig.key, fileSortConfig.direction);
  }, [files, selectedFolderId, fileSortConfig]);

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
      setSelectedFolderId(folder.id);
      setSelectedFileIds([]);
      setExpandedFolders((p) => new Set([...p, ...pathToFolder(folders, folder.id)]));
      return;
    }
    const file = files.find((f) => f.id === highlightedId);
    if (file) {
      appliedHighlight.current = highlightedId;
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
        if (movedFile.folderId === newFolderId) return;

        try {
          await updateFile(movedFile.id, { folderId: newFolderId! });
          setFiles((prev) => prev.map((f) => (f.id === movedFile.id ? { ...f, folderId: newFolderId! } : f)));
          toast({
            title: 'File Moved',
            description: `Moved to ${newFolderId ? folders.find((f) => f.id === newFolderId)?.name || 'folder' : 'root'}.`,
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
      await updateFile(targetFile.id, { name: nextName });
      setFiles((prev) => prev.map((f) => (f.id === targetFile.id ? { ...f, name: nextName } : f)));
      toast({ title: 'File Renamed' });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message });
    }
  }, [renamingFile, renameFileValue, accessToken, toast]);

  const handleConfirmOgeemoOnlyRename = async () => {
    if (!pendingDriveRename) return;
    const { file, newName } = pendingDriveRename;
    setIsSyncingDriveRename(true);
    try {
      await updateFile(file.id, { name: newName });
      setFiles((prev) => prev.map((f) => (f.id === file.id ? { ...f, name: newName } : f)));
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
      await updateFile(file.id, { name: newName });
      setFiles((prev) => prev.map((f) => (f.id === file.id ? { ...f, name: newName } : f)));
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
    form.reset({
      fileName: '',
      fileUrl: '',
      targetFolderId: selectedFolderId,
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
      if (folderId === 'all') {
        const miscFolder = folders.find((f) => f.name === 'Miscellaneous' && f.isSystem);
        folderId = miscFolder ? miscFolder.id : folders[0]?.id || '';
      }

      const extractedId = extractDriveFileIdFromUrl(values.fileUrl) || undefined;
      const newFile: Omit<FileItem, 'id'> = {
        name: values.fileName,
        userId: user.uid,
        folderId,
        type: 'google-drive-link',
        googleFileId: extractedId,
        size: 0,
        modifiedAt: new Date(),
        storagePath: '',
        driveLink: values.fileUrl,
      };
      const savedFile = await addFileRecord(newFile);
      setFiles((prev) => [...prev, savedFile]);
      toast({ title: 'File Link Created', description: `"${values.fileName}" added to Document Manager.` });
      setIsNewFileDialogOpen(false);
      form.reset();
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <>
      <div className="p-4 sm:p-6 space-y-4 max-w-6xl mx-auto">
        <header className="print:hidden flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm dark:border-slate-800">
              <OgeemoIcon name="document-manager" className="h-9 w-9" framed={false} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-3xl font-bold font-headline text-primary">Document Manager</h1>
                <Button asChild variant="ghost" size="icon">
                  <Link href="/learn/guides/document-manager">
                    <Info className="h-5 w-5 text-muted-foreground" />
                  </Link>
                </Button>
              </div>
              <p className="text-muted-foreground max-w-2xl">
                Organize Ogeemo folders and create, browse, or link live Google Workspace documents
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {accessToken ? (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-xs text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                <div className="leading-tight">
                  <span className="font-semibold block">Google Workspace Connected</span>
                  {user?.email && <span className="text-[11px] opacity-80">{user.email}</span>}
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 px-2 text-xs text-emerald-800 hover:bg-emerald-100 dark:text-emerald-200 dark:hover:bg-emerald-900/50"
                  onClick={() => {
                    clearGoogleAccessToken();
                    toast({ title: 'Google Workspace Disconnected', description: 'Your Drive session token was cleared.' });
                  }}
                >
                  <LogOut className="h-3 w-3 mr-1" />
                  Disconnect
                </Button>
              </div>
            ) : (
              <GoogleSignInButton
                onClick={handleConnectWorkspace}
                isLoading={isConnectingWorkspace}
                label="Connect Google Workspace"
              />
            )}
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

        <Card className="border-slate-200 dark:border-slate-800">
          <CardHeader className="p-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              <Button className="flex-1" onClick={() => handleOpenNewFolderDialog(selectedFolderId === 'all' ? null : selectedFolderId)}>
                <FolderPlus className="mr-2 h-4 w-4" />
                New Folder
              </Button>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button className="flex-1 bg-blue-600 hover:bg-blue-700 text-white">
                    <Plus className="mr-2 h-4 w-4" />
                    New Google File
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-56">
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
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => handleOpenCreateWorkspace('folder')}>
                    <FolderPlus className="mr-2 h-4 w-4 text-slate-600" />
                    New Google Drive Folder
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              <Button variant="outline" className="flex-1 border-slate-300 dark:border-slate-700" onClick={() => setIsDriveBrowserOpen(true)}>
                <HardDrive className="mr-2 h-4 w-4 text-blue-600" />
                Browse Google Drive
              </Button>

              <Button variant="outline" className="flex-1 border-slate-300 dark:border-slate-700" onClick={handleOpenNewFileDialog}>
                <FilePlus className="mr-2 h-4 w-4" />
                Add Manual Link
              </Button>
            </div>
          </CardHeader>
        </Card>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <div className="md:col-span-1 flex flex-col gap-2">
            <div className="h-8 flex items-center p-1 border border-black bg-primary/10 rounded-md text-primary">
              <p className="flex-1 text-center font-semibold text-sm">Folders</p>
              <div className="flex items-center">
                <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setFolderSortDirection('asc')}>
                  <ArrowDownAZ className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setFolderSortDirection('desc')}>
                  <ArrowUpZA className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <div className="flex flex-col border border-black rounded-lg h-[calc(100vh-380px)] min-h-[360px]">
              <div
                ref={dropRoot as React.RefObject<HTMLDivElement> | ((instance: HTMLDivElement | null) => void) | null}
                className={cn(
                  'p-2 border-b cursor-pointer transition-colors',
                  selectedFolderId === 'all' && 'bg-primary/20',
                  isOverRoot && canDropRoot && 'bg-primary/30 ring-1 ring-primary'
                )}
                onClick={() => handleSelectFolder('all')}
              >
                <Button variant="ghost" className="w-full justify-start gap-2 h-7">
                  <OgeemoIcon name="document-manager" className="h-4 w-4" />
                  All Files
                </Button>
              </div>
              <ScrollArea className="flex-1 rounded-md p-2">
                {folders
                  .filter((f) => !f.parentId)
                  .sort((a, b) => (folderSortDirection === 'asc' ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name)))
                  .map((folder) => (
                    <FolderTreeItem
                      key={folder.id}
                      folder={folder}
                      allFolders={folders}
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
            </div>
          </div>

          <div className="md:col-span-2 flex flex-col gap-2">
            <div className="h-8 flex items-center p-1 border border-black bg-primary/10 rounded-md text-primary">
              {selectedFileIds.length > 0 ? (
                <div className="flex justify-between items-center w-full px-2">
                  <p className="font-semibold text-sm">{selectedFileIds.length} file(s) selected</p>
                  <Button variant="destructive" size="sm" className="h-6" onClick={() => setIsBulkDeleteAlertOpen(true)}>
                    <Trash2 className="mr-2 h-3 w-3" /> Delete Selected
                  </Button>
                </div>
              ) : (
                <div className="flex items-center justify-center gap-2 flex-1 min-w-0 px-2">
                  <p className="font-semibold text-sm truncate">
                    {selectedFolderRecord ? selectedFolderRecord.name : 'All Files'}
                  </p>
                  {selectedFolderRecord && safeDriveHref(selectedFolderRecord.driveLink) && (
                    <button
                      type="button"
                      onClick={() => window.open(safeDriveHref(selectedFolderRecord.driveLink)!, '_blank', 'noopener,noreferrer')}
                      className="inline-flex items-center gap-1 rounded bg-white/80 px-1.5 py-0.5 text-[11px] font-medium text-blue-700 hover:bg-white transition-colors"
                      title="Open linked Google Drive folder"
                    >
                      <HardDrive className="h-3 w-3" />
                      Open Drive Folder
                      <ExternalLink className="h-2.5 w-2.5" />
                    </button>
                  )}
                </div>
              )}
              <div className="flex items-center">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6"
                  title="Sort by name"
                  onClick={() =>
                    setFileSortConfig({ key: 'name', direction: fileSortConfig.direction === 'asc' ? 'desc' : 'asc' })
                  }
                >
                  <ArrowDownAZ className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6"
                  title="Sort by modified date"
                  onClick={() =>
                    setFileSortConfig({ key: 'modifiedAt', direction: fileSortConfig.direction === 'asc' ? 'desc' : 'asc' })
                  }
                >
                  <ArrowDownUp className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <div className="flex flex-col border border-black rounded-lg h-[calc(100vh-380px)] min-h-[360px]">
              <ScrollArea className="flex-1">
                <div className="p-0">
                  {isLoading ? (
                    <div className="flex items-center justify-center gap-2 p-8 text-sm text-muted-foreground">
                      <LoaderCircle className="h-4 w-4 animate-spin" />
                      Loading documents...
                    </div>
                  ) : filesInSelectedFolder.length > 0 ? (
                    filesInSelectedFolder.map((file) => {
                      const safeHref = safeDriveHref(file.driveLink);
                      const typeLabel = getDriveFileTypeLabel(file.mimeType || file.type, file.driveLink);
                      const hasGoogleId = Boolean(file.googleFileId);

                      return (
                        <DraggableFileRow key={file.id} file={file} isHighlighted={highlightedId === file.id}>
                          <div
                            className="flex items-center border-b min-h-[36px] group px-2 py-1 hover:bg-accent/40 transition-colors"
                            ref={(el) => {
                              if (el) {
                                fileRefs.current.set(file.id, el);
                              } else {
                                fileRefs.current.delete(file.id);
                              }
                            }}
                          >
                            <Checkbox
                              checked={selectedFileIds.includes(file.id)}
                              onCheckedChange={(checked) => {
                                setSelectedFileIds((p) => (checked ? [...p, file.id] : p.filter((id) => id !== file.id)));
                              }}
                              className="mr-2"
                            />
                            <div className="flex items-center flex-1 min-w-0 h-full">
                              <div
                                className="flex items-center flex-1 min-w-0 cursor-pointer"
                                onClick={() => {
                                  if (safeHref) {
                                    window.open(safeHref, '_blank', 'noopener,noreferrer');
                                  } else {
                                    setFileToLink(file);
                                    setDriveFileLink('');
                                    setIsDriveFileLinkDialogOpen(true);
                                  }
                                }}
                              >
                                <DriveTypeIcon mimeType={file.mimeType || file.type} url={file.driveLink} className="h-4 w-4 shrink-0" />
                                {renamingFile?.id === file.id ? (
                                  <Input
                                    autoFocus
                                    value={renameFileValue}
                                    onChange={(e) => setRenameFileValue(e.target.value)}
                                    onBlur={handleFileRenameConfirm}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') handleFileRenameConfirm();
                                      if (e.key === 'Escape') setRenamingFile(null);
                                    }}
                                    className="h-7 py-0 px-2 text-xs font-medium ml-2"
                                    onClick={(e) => e.stopPropagation()}
                                  />
                                ) : (
                                  <div className="flex items-center gap-2 min-w-0 ml-2 flex-1">
                                    <span className="text-xs font-medium truncate">{file.name}</span>
                                    <span className="hidden sm:inline-block text-[10px] text-muted-foreground shrink-0">
                                      {typeLabel}
                                    </span>
                                    {safeHref && <ExternalLink className="h-3 w-3 text-blue-500 shrink-0 opacity-75" />}
                                  </div>
                                )}
                              </div>
                            </div>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" className="h-8 w-8">
                                  <MoreVertical className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                {safeHref && (
                                  <DropdownMenuItem onSelect={() => window.open(safeHref, '_blank', 'noopener,noreferrer')}>
                                    <ExternalLink className="mr-2 h-4 w-4 text-blue-600" />
                                    Open in Google Workspace
                                  </DropdownMenuItem>
                                )}
                                <DropdownMenuItem
                                  onSelect={() => {
                                    setRenamingFile(file);
                                    setRenameFileValue(file.name);
                                  }}
                                >
                                  <Pencil className="mr-2 h-4 w-4" />
                                  Rename
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onSelect={() => {
                                    setFileToLink(file);
                                    setDriveFileLink(file.driveLink || '');
                                    setIsDriveFileLinkDialogOpen(true);
                                  }}
                                >
                                  <LinkIcon className="mr-2 h-4 w-4" />
                                  Edit Google Drive Link
                                </DropdownMenuItem>
                                {isArchiveFileName(file.name) && (
                                  <DropdownMenuItem onSelect={() => handleRestoreArchive(file)}>
                                    <Undo2 className="mr-2 h-4 w-4" />
                                    Restore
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
                          </div>
                        </DraggableFileRow>
                      );
                    })
                  ) : (
                    <div className="flex flex-col items-center justify-center text-center text-sm text-muted-foreground p-10 space-y-3">
                      <p>No files in this folder yet.</p>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <Button size="sm" onClick={() => handleOpenCreateWorkspace('doc')}>
                          <FileText className="mr-2 h-3.5 w-3.5" />
                          Create Google Doc
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => setIsDriveBrowserOpen(true)}>
                          <HardDrive className="mr-2 h-3.5 w-3.5" />
                          Browse Google Drive
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              </ScrollArea>
            </div>
          </div>
        </div>
      </div>

      <CreateWorkspaceDocDialog
        open={isCreateWorkspaceOpen}
        onOpenChange={setIsCreateWorkspaceOpen}
        folders={folders}
        defaultFolderId={selectedFolderId}
        initialKind={createWorkspaceKind}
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
            <Button onClick={handleCreateFolder} disabled={isCreatingFolder || !newFolderName.trim()}>
              {isCreatingFolder ? 'Creating...' : 'Create'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isNewFileDialogOpen} onOpenChange={setIsNewFileDialogOpen}>
        <DialogContent className="sm:max-w-md border-slate-200 dark:border-slate-800">
          <DialogHeader>
            <DialogTitle>Add Manual File Link</DialogTitle>
            <DialogDescription>
              Paste any Google Drive or web document link to file it inside Ogeemo.
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onNewFileSubmit)} className="space-y-4 py-2">
              <FormField
                control={form.control}
                name="fileName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>File Label / Name</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g., Marketing Strategy" {...field} />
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
                        <SelectItem value="all">Unassigned (Miscellaneous)</SelectItem>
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
              <DialogFooter className="pt-4">
                <Button type="button" variant="ghost" onClick={() => setIsNewFileDialogOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isSaving}>
                  Add File Link
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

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
            <Button onClick={handleLinkDriveFolder}>Save Link</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
            <Button onClick={handleLinkDriveFile}>Save Link</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
