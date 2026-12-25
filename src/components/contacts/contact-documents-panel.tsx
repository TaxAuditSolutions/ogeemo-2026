'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  FileText,
  Sheet,
  Presentation,
  HardDrive,
  ExternalLink,
  Plus,
  Link as LinkIcon,
  FolderOpen,
  MoreVertical,
  Pencil,
  Trash2,
  CheckCircle2,
  LoaderCircle,
  AlertCircle,
  FolderPlus,
  RefreshCw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import { Upload } from 'lucide-react';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { GoogleSignInButton } from '@/components/google/google-sign-in-button';
import { CreateWorkspaceDocDialog } from '@/components/files/create-workspace-doc-dialog';
import { DriveTypeIcon, GoogleWorkspaceBrowserDialog } from '@/components/files/google-workspace-browser-dialog';
import { UploadDocumentDialog } from '@/components/files/upload-document-dialog';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import type { Contact } from '@/data/contacts';
import type { FileItem, FolderItem } from '@/data/files';
import { ensureContactDocumentFolder } from '@/services/contact-service';
import { getFolders, updateFolder } from '@/core/file-manager-folders';
import { addFileRecord, deleteFiles, getFilesForFolder, updateFile } from '@/core/file-service';
import { safeDriveHref } from '@/lib/drive-links';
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

interface ContactDocumentsPanelProps {
  contact: Contact;
  /** When true, renders without an outer Card wrapper (ideal inside a Dialog). */
  embedded?: boolean;
  onDocumentFolderReady?: (folderId: string) => void;
}

function buildFolderPathLabel(folders: FolderItem[], folderId: string | null): string {
  if (!folderId) return '';
  const byId = new Map(folders.map((f) => [f.id, f]));
  const parts: string[] = [];
  const seen = new Set<string>();
  let cursor = byId.get(folderId);
  while (cursor && !seen.has(cursor.id)) {
    seen.add(cursor.id);
    parts.unshift(cursor.name);
    cursor = cursor.parentId ? byId.get(cursor.parentId) : undefined;
  }
  return parts.join(' / ');
}

export function ContactDocumentsPanel({
  contact,
  embedded = false,
  onDocumentFolderReady,
}: ContactDocumentsPanelProps) {
  const { user, accessToken, connectGoogleWorkspace, clearGoogleAccessToken } = useAuth();
  const { toast } = useToast();

  const [docFolderId, setDocFolderId] = useState<string | null>(contact.documentFolderId || null);
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [files, setFiles] = useState<FileItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isConnectingWorkspace, setIsConnectingWorkspace] = useState(false);
  const [workspaceNotice, setWorkspaceNotice] = useState<string | null>(null);

  // Dialog states
  const [isCreateWorkspaceOpen, setIsCreateWorkspaceOpen] = useState(false);
  const [createWorkspaceKind, setCreateWorkspaceKind] = useState<WorkspaceCreateKind>('doc');
  const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false);
  const [isDriveBrowserOpen, setIsDriveBrowserOpen] = useState(false);
  const [isDriveFolderPickerOpen, setIsDriveFolderPickerOpen] = useState(false);
  const [isLinkFolderDialogOpen, setIsLinkFolderDialogOpen] = useState(false);
  const [driveFolderUrlInput, setDriveFolderUrlInput] = useState('');
  const [pickedDriveFolderId, setPickedDriveFolderId] = useState<string | undefined>(undefined);
  const [isCreatingMatchingDriveFolder, setIsCreatingMatchingDriveFolder] = useState(false);

  const [isManualLinkDialogOpen, setIsManualLinkDialogOpen] = useState(false);
  const [manualLinkName, setManualLinkName] = useState('');
  const [manualLinkUrl, setManualLinkUrl] = useState('');
  const [isSavingManualLink, setIsSavingManualLink] = useState(false);

  // Rename & delete states (with mandatory confirmation dialogs for Google Drive mutations)
  const [renamingFile, setRenamingFile] = useState<FileItem | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [pendingDriveRename, setPendingDriveRename] = useState<{ file: FileItem; newName: string } | null>(null);
  const [isSyncingDriveRename, setIsSyncingDriveRename] = useState(false);
  const [fileToDelete, setFileToDelete] = useState<FileItem | null>(null);
  const [fileToTrashInDrive, setFileToTrashInDrive] = useState<FileItem | null>(null);
  const [isTrashingInDrive, setIsTrashingInDrive] = useState(false);

  const loadContactDocuments = useCallback(async () => {
    if (!user) return;
    setIsLoading(true);
    setLoadError(null);
    try {
      const resolvedFolderId = await ensureContactDocumentFolder(contact.id);
      if (resolvedFolderId) {
        setDocFolderId(resolvedFolderId);
        if (resolvedFolderId !== contact.documentFolderId) {
          onDocumentFolderReady?.(resolvedFolderId);
        }
      }

      const allFolders = await getFolders(user.uid);
      setFolders(allFolders);

      if (resolvedFolderId) {
        const folderFiles = await getFilesForFolder(user.uid, resolvedFolderId);
        folderFiles.sort((a, b) => new Date(b.modifiedAt).getTime() - new Date(a.modifiedAt).getTime());
        setFiles(folderFiles);
      } else {
        setFiles([]);
      }
    } catch (error: any) {
      setLoadError(error?.message || 'Could not load documents for this contact.');
    } finally {
      setIsLoading(false);
    }
  }, [user, contact.id, contact.documentFolderId, onDocumentFolderReady]);

  useEffect(() => {
    loadContactDocuments();
  }, [loadContactDocuments]);

  const contactFolderRecord = useMemo(
    () => (docFolderId ? folders.find((f) => f.id === docFolderId) ?? null : null),
    [folders, docFolderId]
  );

  const folderPathLabel = useMemo(
    () => buildFolderPathLabel(folders, docFolderId),
    [folders, docFolderId]
  );

  const existingGoogleFileIds = useMemo(() => {
    const ids = new Set<string>();
    for (const f of files) {
      if (f.googleFileId) ids.add(f.googleFileId);
      const extracted = extractDriveFileIdFromUrl(f.driveLink);
      if (extracted) ids.add(extracted);
    }
    return ids;
  }, [files]);

  const linkedDriveFolderHref = safeDriveHref(contactFolderRecord?.driveLink);

  const handleConnectWorkspace = async () => {
    if (isConnectingWorkspace) return;
    setIsConnectingWorkspace(true);
    setWorkspaceNotice(null);
    try {
      const token = await connectGoogleWorkspace();
      if (!token) {
        setWorkspaceNotice('Google sign-in was closed before finishing. Click Connect whenever you are ready.');
        return;
      }
      toast({
        title: 'Google Workspace Connected',
        description: `Ready to create or attach Google Drive documents for ${contact.name}.`,
      });
    } catch (error: any) {
      if (error?.code === 'auth/popup-blocked') {
        setWorkspaceNotice('Your browser blocked the Google sign-in pop-up. Please allow pop-ups and try again.');
      } else {
        setWorkspaceNotice(error?.message || 'Could not connect Google Workspace.');
      }
    } finally {
      setIsConnectingWorkspace(false);
    }
  };

  const handleOpenCreateWorkspace = (kind: WorkspaceCreateKind) => {
    setCreateWorkspaceKind(kind);
    setIsCreateWorkspaceOpen(true);
  };

  const handleSaveManualLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !docFolderId) return;
    const cleanTitle = manualLinkName.trim();
    const cleanUrl = manualLinkUrl.trim();
    if (!cleanTitle || !cleanUrl) return;

    setIsSavingManualLink(true);
    try {
      const saved = await addFileRecord({
        name: cleanTitle,
        userId: user.uid,
        folderId: docFolderId,
        type: 'google-drive-link',
        googleFileId: extractDriveFileIdFromUrl(cleanUrl) || undefined,
        size: 0,
        modifiedAt: new Date(),
        storagePath: '',
        driveLink: cleanUrl,
      });
      setFiles((prev) => [saved, ...prev]);
      toast({ title: 'Document Link Added', description: `"${cleanTitle}" is now filed under ${contact.name}.` });
      setManualLinkName('');
      setManualLinkUrl('');
      setIsManualLinkDialogOpen(false);
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Could not add link', description: error?.message });
    } finally {
      setIsSavingManualLink(false);
    }
  };

  const handleSaveLinkedDriveFolder = async () => {
    if (!docFolderId) return;
    try {
      const cleanUrl = driveFolderUrlInput.trim() || undefined;
      const googleId = pickedDriveFolderId || extractDriveFolderIdFromUrl(cleanUrl) || undefined;
      await updateFolder(docFolderId, {
        driveLink: cleanUrl,
        googleFolderId: cleanUrl ? googleId : undefined,
      });
      setFolders((prev) =>
        prev.map((f) =>
          f.id === docFolderId ? { ...f, driveLink: cleanUrl, googleFolderId: cleanUrl ? googleId : undefined } : f
        )
      );
      toast({ title: 'Google Drive Folder Linked', description: `Updated Google Drive link for ${contact.name}.` });
      setIsLinkFolderDialogOpen(false);
      setPickedDriveFolderId(undefined);
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Could not save folder link', description: error?.message });
    }
  };

  const handleCreateMatchingDriveFolder = async () => {
    if (!docFolderId || !accessToken) return;
    setIsCreatingMatchingDriveFolder(true);
    try {
      const parentOgeemoFolder = contactFolderRecord?.parentId
        ? folders.find((f) => f.id === contactFolderRecord.parentId)
        : null;
      const parentDriveId =
        parentOgeemoFolder?.googleFolderId ||
        extractDriveFolderIdFromUrl(parentOgeemoFolder?.driveLink) ||
        undefined;

      const created = await createDriveWorkspaceItem(accessToken, {
        name: contact.name,
        kind: 'folder',
        parentDriveFolderId: parentDriveId,
      });

      await updateFolder(docFolderId, {
        driveLink: created.webViewLink,
        googleFolderId: created.id,
      });
      setFolders((prev) =>
        prev.map((f) =>
          f.id === docFolderId ? { ...f, driveLink: created.webViewLink, googleFolderId: created.id } : f
        )
      );
      toast({
        title: 'Google Drive Folder Created & Linked',
        description: `New Google Workspace documents for ${contact.name} will save straight into this Drive folder.`,
      });
      setIsLinkFolderDialogOpen(false);
    } catch (error: any) {
      if (error instanceof GoogleWorkspaceAuthError) {
        clearGoogleAccessToken();
        setWorkspaceNotice(error.message);
      } else {
        toast({ variant: 'destructive', title: 'Could not create Drive folder', description: error?.message });
      }
    } finally {
      setIsCreatingMatchingDriveFolder(false);
    }
  };

  const handleRenameSubmit = async () => {
    if (!renamingFile || !renameValue.trim() || renamingFile.name === renameValue.trim()) {
      setRenamingFile(null);
      return;
    }

    const target = renamingFile;
    const nextName = renameValue.trim();
    setRenamingFile(null);

    if (target.googleFileId && accessToken) {
      setPendingDriveRename({ file: target, newName: nextName });
      return;
    }

    try {
      await updateFile(target.id, { name: nextName });
      setFiles((prev) => prev.map((f) => (f.id === target.id ? { ...f, name: nextName } : f)));
      toast({ title: 'Document Renamed' });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Rename Failed', description: error?.message });
    }
  };

  const handleConfirmOgeemoOnlyRename = async () => {
    if (!pendingDriveRename) return;
    const { file, newName } = pendingDriveRename;
    setIsSyncingDriveRename(true);
    try {
      await updateFile(file.id, { name: newName });
      setFiles((prev) => prev.map((f) => (f.id === file.id ? { ...f, name: newName } : f)));
      toast({ title: 'Renamed in Ogeemo' });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Rename Failed', description: error?.message });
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
      toast({ title: 'Renamed in Google Drive & Ogeemo' });
    } catch (error: any) {
      if (error instanceof GoogleWorkspaceAuthError) {
        clearGoogleAccessToken();
        setWorkspaceNotice(error.message);
      } else {
        toast({
          variant: 'destructive',
          title: 'Google Drive Rename Failed',
          description: error?.message || 'Only files created with Ogeemo can be renamed directly in Google Drive.',
        });
      }
    } finally {
      setIsSyncingDriveRename(false);
      setPendingDriveRename(null);
    }
  };

  const handleConfirmRemoveFile = async () => {
    if (!fileToDelete) return;
    try {
      await deleteFiles([fileToDelete.id]);
      setFiles((prev) => prev.filter((f) => f.id !== fileToDelete.id));
      toast({
        title: 'Removed from Ogeemo',
        description: fileToDelete.driveLink
          ? `"${fileToDelete.name}" was removed from Ogeemo. Your Google Drive file was not touched.`
          : `"${fileToDelete.name}" was removed.`,
      });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Remove Failed', description: error?.message });
    } finally {
      setFileToDelete(null);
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
        description: `"${fileToTrashInDrive.name}" was moved to Google Drive Trash and removed from Ogeemo.`,
      });
    } catch (error: any) {
      if (error instanceof GoogleWorkspaceAuthError) {
        clearGoogleAccessToken();
        setWorkspaceNotice(error.message);
      } else {
        toast({
          variant: 'destructive',
          title: 'Could not trash in Google Drive',
          description: error?.message || 'Only files created through Ogeemo can be moved to Google Drive Trash from here.',
        });
      }
    } finally {
      setIsTrashingInDrive(false);
      setFileToTrashInDrive(null);
    }
  };

  const panelBody = (
    <div className="space-y-4">
      {/* Synced Folder Location & Google Workspace Status Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900/50">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground min-w-0">
          <FolderOpen className="h-4 w-4 text-primary shrink-0" />
          <span className="font-medium text-foreground truncate">
            {folderPathLabel || `${contact.name} Folder`}
          </span>
          {linkedDriveFolderHref ? (
            <button
              type="button"
              onClick={() => window.open(linkedDriveFolderHref, '_blank', 'noopener,noreferrer')}
              className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300"
            >
              <HardDrive className="h-3 w-3" />
              Drive Folder Linked
              <ExternalLink className="h-2.5 w-2.5" />
            </button>
          ) : (
            docFolderId && (
              <button
                type="button"
                onClick={() => {
                  setDriveFolderUrlInput(contactFolderRecord?.driveLink || '');
                  setPickedDriveFolderId(contactFolderRecord?.googleFolderId);
                  setIsLinkFolderDialogOpen(true);
                }}
                className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                <LinkIcon className="h-3 w-3" />
                Link Drive Folder
              </button>
            )
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {accessToken ? (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              Google Workspace Connected
            </span>
          ) : (
            <GoogleSignInButton
              onClick={handleConnectWorkspace}
              isLoading={isConnectingWorkspace}
              label="Connect Google"
              className="py-1 px-2.5 text-xs"
            />
          )}
        </div>
      </div>

      {workspaceNotice && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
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

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          className="bg-teal-700 hover:bg-teal-800 text-white"
          onClick={() => setIsUploadDialogOpen(true)}
          disabled={!docFolderId}
        >
          <Upload className="mr-1.5 h-4 w-4" />
          Upload
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm" className="bg-blue-600 hover:bg-blue-700 text-white" disabled={!docFolderId}>
              <Plus className="mr-1.5 h-4 w-4" />
              New Google File
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-52">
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
          </DropdownMenuContent>
        </DropdownMenu>

        <Button
          size="sm"
          variant="outline"
          className="border-slate-300 dark:border-slate-700"
          onClick={() => setIsDriveBrowserOpen(true)}
          disabled={!docFolderId}
        >
          <HardDrive className="mr-1.5 h-4 w-4 text-blue-600" />
          Browse Google Drive
        </Button>

        <Button
          size="sm"
          variant="outline"
          className="border-slate-300 dark:border-slate-700"
          onClick={() => {
            setManualLinkName('');
            setManualLinkUrl('');
            setIsManualLinkDialogOpen(true);
          }}
          disabled={!docFolderId}
        >
          <LinkIcon className="mr-1.5 h-4 w-4" />
          Add Manual Link
        </Button>

        <Button
          size="sm"
          variant="ghost"
          className="ml-auto text-xs"
          onClick={loadContactDocuments}
          disabled={isLoading}
          title="Refresh files"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
        </Button>

        <Button asChild size="sm" variant="outline" className="border-slate-300 dark:border-slate-700">
          <Link href={docFolderId ? `/document-manager?highlight=${docFolderId}` : '/document-manager'}>
            <OgeemoIcon name="document-manager" className="mr-1.5 h-4 w-4" />
            Open in Document Manager
          </Link>
        </Button>
      </div>

      {/* Live File List */}
      {loadError ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
          {loadError}
        </div>
      ) : isLoading ? (
        <div className="rounded-lg border border-slate-200 divide-y divide-slate-100 dark:border-slate-800 dark:divide-slate-800">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="flex items-center gap-3 px-3 py-3 animate-pulse">
              <div className="h-4 w-4 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-3.5 flex-1 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-3 w-20 rounded bg-slate-200 dark:bg-slate-800" />
            </div>
          ))}
        </div>
      ) : files.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/40 p-8 text-center dark:border-slate-700 dark:bg-slate-900/30 space-y-3">
          <p className="text-sm font-medium text-foreground">No documents filed for {contact.name} yet.</p>
          <p className="text-xs text-muted-foreground max-w-md mx-auto">
            Create a Google Doc, Sheet, or Slides deck right here, or attach existing files from your Google Drive. Everything stays synced with your Document Manager folder.
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            <Button
              size="sm"
              className="bg-teal-700 hover:bg-teal-800 text-white"
              onClick={() => setIsUploadDialogOpen(true)}
              disabled={!docFolderId}
            >
              <Upload className="mr-1.5 h-3.5 w-3.5" />
              Upload Document
            </Button>
            <Button size="sm" variant="outline" onClick={() => handleOpenCreateWorkspace('doc')} disabled={!docFolderId}>
              <FileText className="mr-1.5 h-3.5 w-3.5 text-blue-600" />
              Create Google Doc
            </Button>
            <Button size="sm" variant="outline" onClick={() => setIsDriveBrowserOpen(true)} disabled={!docFolderId}>
              <HardDrive className="mr-1.5 h-3.5 w-3.5 text-blue-600" />
              Attach from Google Drive
            </Button>
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-slate-200 divide-y divide-slate-100 dark:border-slate-800 dark:divide-slate-800 overflow-hidden">
          {files.map((file) => {
            const safeHref = safeDriveHref(file.driveLink);
            const typeLabel = getDriveFileTypeLabel(file.mimeType || file.type, file.driveLink);
            const updatedLabel = file.modifiedAt ? new Date(file.modifiedAt).toLocaleDateString() : '';

            return (
              <div
                key={file.id}
                className="flex items-center justify-between gap-3 px-3 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-900/50 transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <DriveTypeIcon mimeType={file.mimeType || file.type} url={file.driveLink} className="h-4 w-4 shrink-0" />
                  {renamingFile?.id === file.id ? (
                    <Input
                      autoFocus
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      onBlur={handleRenameSubmit}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleRenameSubmit();
                        if (e.key === 'Escape') setRenamingFile(null);
                      }}
                      className="h-7 text-xs flex-1"
                    />
                  ) : (
                    <button
                      type="button"
                      className="min-w-0 flex-1 text-left"
                      onClick={() => {
                        if (safeHref) {
                          window.open(safeHref, '_blank', 'noopener,noreferrer');
                        }
                      }}
                    >
                      <span className="flex items-center gap-1.5 text-sm font-medium text-foreground truncate">
                        <span className="truncate">{file.name}</span>
                        {safeHref && <ExternalLink className="h-3 w-3 text-blue-500 shrink-0 opacity-75" />}
                      </span>
                      <span className="block text-[11px] text-muted-foreground">
                        {typeLabel}
                        {updatedLabel ? ` · Updated ${updatedLabel}` : ''}
                      </span>
                    </button>
                  )}
                </div>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0">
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
                        setRenameValue(file.name);
                      }}
                    >
                      <Pencil className="mr-2 h-4 w-4" />
                      Rename
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={() => setFileToDelete(file)} className="text-destructive">
                      <Trash2 className="mr-2 h-4 w-4" />
                      Remove from Ogeemo
                    </DropdownMenuItem>
                    {file.googleFileId && accessToken && (
                      <DropdownMenuItem onSelect={() => setFileToTrashInDrive(file)} className="text-destructive">
                        <Trash2 className="mr-2 h-4 w-4" />
                        Move to Google Drive Trash
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <>
      {embedded ? (
        panelBody
      ) : (
        <Card className="border-slate-200 dark:border-slate-800">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg">Documents</CardTitle>
          </CardHeader>
          <CardContent>{panelBody}</CardContent>
        </Card>
      )}

      {/* Create Real Google Doc / Sheet / Slide directly into this contact's folder */}
      {docFolderId && (
        <CreateWorkspaceDocDialog
          open={isCreateWorkspaceOpen}
          onOpenChange={setIsCreateWorkspaceOpen}
          folders={folders}
          defaultFolderId={docFolderId}
          initialKind={createWorkspaceKind}
          onFileCreated={(createdFile) => {
            if (createdFile.folderId === docFolderId) {
              setFiles((prev) => [createdFile, ...prev]);
            }
          }}
        />
      )}

      {/* Browse & Attach Existing Google Drive Files directly into this contact's folder */}
      {docFolderId && (
        <GoogleWorkspaceBrowserDialog
          open={isDriveBrowserOpen}
          onOpenChange={setIsDriveBrowserOpen}
          mode="attach-files"
          folders={folders}
          defaultFolderId={docFolderId}
          existingGoogleFileIds={existingGoogleFileIds}
          onFilesAttached={(attached) => {
            const matching = attached.filter((f) => f.folderId === docFolderId);
            if (matching.length > 0) {
              setFiles((prev) => [...matching, ...prev]);
            }
          }}
        />
      )}

      {/* Pick an Existing Google Drive Folder to Link to this Contact */}
      <GoogleWorkspaceBrowserDialog
        open={isDriveFolderPickerOpen}
        onOpenChange={setIsDriveFolderPickerOpen}
        mode="pick-folder"
        onFolderPicked={(driveFolder: GoogleDriveItem) => {
          setDriveFolderUrlInput(driveFolder.webViewLink);
          setPickedDriveFolderId(driveFolder.id);
        }}
      />

      {/* Link or Create Matching Google Drive Folder Dialog */}
      <Dialog open={isLinkFolderDialogOpen} onOpenChange={setIsLinkFolderDialogOpen}>
        <DialogContent className="sm:max-w-md border-slate-200 dark:border-slate-800">
          <DialogHeader>
            <DialogTitle>Link Google Drive Folder for {contact.name}</DialogTitle>
            <DialogDescription>
              Link this contact to an existing Google Drive folder, or create a brand-new matching folder in your Drive.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsDriveFolderPickerOpen(true)}
              >
                <HardDrive className="mr-1.5 h-4 w-4 text-blue-600" />
                Pick from Drive
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={!accessToken || isCreatingMatchingDriveFolder}
                onClick={handleCreateMatchingDriveFolder}
              >
                {isCreatingMatchingDriveFolder ? (
                  <LoaderCircle className="mr-1.5 h-4 w-4 animate-spin" />
                ) : (
                  <FolderPlus className="mr-1.5 h-4 w-4 text-emerald-600" />
                )}
                Create in Drive
              </Button>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="contact-drive-folder-url">Google Drive Folder URL</Label>
              <Input
                id="contact-drive-folder-url"
                value={driveFolderUrlInput}
                onChange={(e) => {
                  setDriveFolderUrlInput(e.target.value);
                  setPickedDriveFolderId(undefined);
                }}
                placeholder="https://drive.google.com/drive/folders/..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setIsLinkFolderDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSaveLinkedDriveFolder}>Save Link</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Manual Document Link Dialog */}
      <Dialog open={isManualLinkDialogOpen} onOpenChange={setIsManualLinkDialogOpen}>
        <DialogContent className="sm:max-w-md border-slate-200 dark:border-slate-800">
          <DialogHeader>
            <DialogTitle>Add Document Link for {contact.name}</DialogTitle>
            <DialogDescription>Paste any Google Drive or web document link to file it under this contact.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveManualLink} className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="manual-doc-name">Document Name</Label>
              <Input
                id="manual-doc-name"
                value={manualLinkName}
                onChange={(e) => setManualLinkName(e.target.value)}
                placeholder="e.g., Signed Agreement"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="manual-doc-url">Document URL</Label>
              <Input
                id="manual-doc-url"
                type="url"
                value={manualLinkUrl}
                onChange={(e) => setManualLinkUrl(e.target.value)}
                placeholder="https://docs.google.com/..."
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setIsManualLinkDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSavingManualLink || !manualLinkName.trim() || !manualLinkUrl.trim()}>
                {isSavingManualLink ? 'Saving...' : 'Add Link'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Mandatory Confirmation Dialog before mutating Google Drive file name */}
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
              Choose whether to rename it only inside Ogeemo, or also rename the actual file in your Google Drive.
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

      {/* Confirmation Dialog for removing entry from Ogeemo */}
      <AlertDialog open={!!fileToDelete} onOpenChange={(open) => setFileToDelete(open ? fileToDelete : null)}>
        <AlertDialogContent className="border-slate-200 dark:border-slate-800">
          <AlertDialogHeader>
            <AlertDialogTitle>Remove Document from Ogeemo?</AlertDialogTitle>
            <AlertDialogDescription>
              Remove &ldquo;{fileToDelete?.name}&rdquo; from {contact.name}&rsquo;s folder?
              {fileToDelete?.driveLink ? ' Your original file in Google Drive will stay untouched.' : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmRemoveFile} className="bg-destructive hover:bg-destructive/90">
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Mandatory Confirmation Dialog before trashing file in Google Drive */}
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
              This will move &ldquo;{fileToTrashInDrive?.name}&rdquo; to your Google Drive Trash AND remove it from Ogeemo.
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
      <UploadDocumentDialog
        open={isUploadDialogOpen}
        onOpenChange={setIsUploadDialogOpen}
        folders={folders}
        defaultFolderId={docFolderId || 'all'}
        contacts={[contact]}
        defaultContactId={contact.id}
        onFileUploaded={(uploaded) => {
          setFiles((prev) => [uploaded, ...prev]);
        }}
      />
    </>
  );
}
