'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  FileText,
  Sheet,
  Presentation,
  FolderPlus,
  LoaderCircle,
  ExternalLink,
  AlertCircle,
  Folder as FolderIcon,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { GoogleSignInButton } from '@/components/google/google-sign-in-button';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import { addFileRecord } from '@/core/file-service';
import { addFolder } from '@/core/file-manager-folders';
import type { FileItem, FolderItem } from '@/data/files';
import {
  createDriveWorkspaceItem,
  extractDriveFolderIdFromUrl,
  GoogleWorkspaceAuthError,
  type WorkspaceCreateKind,
} from '@/lib/google-drive-api';
import { cn } from '@/lib/utils';

interface CreateWorkspaceDocDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  folders: FolderItem[];
  defaultFolderId: string;
  initialKind?: WorkspaceCreateKind;
  onFileCreated: (file: FileItem) => void;
  onFolderCreated?: (folder: FolderItem) => void;
}

const CREATE_OPTIONS: Array<{
  kind: WorkspaceCreateKind;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  accentClass: string;
  placeholder: string;
}> = [
  {
    kind: 'doc',
    label: 'Google Doc',
    description: 'Proposals, letters, SOPs & meeting notes',
    icon: FileText,
    accentClass: 'text-blue-600 bg-blue-50 border-blue-200 dark:bg-blue-950/40 dark:border-blue-800',
    placeholder: 'e.g., Client Engagement Letter',
  },
  {
    kind: 'sheet',
    label: 'Google Sheet',
    description: 'Budgets, trackers, schedules & ledgers',
    icon: Sheet,
    accentClass: 'text-emerald-600 bg-emerald-50 border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-800',
    placeholder: 'e.g., Q2 Project Budget',
  },
  {
    kind: 'slide',
    label: 'Google Slides',
    description: 'Client decks, pitches & workshops',
    icon: Presentation,
    accentClass: 'text-amber-600 bg-amber-50 border-amber-200 dark:bg-amber-950/40 dark:border-amber-800',
    placeholder: 'e.g., Quarterly Review Deck',
  },
  {
    kind: 'folder',
    label: 'Google Drive Folder',
    description: 'Create & link a real Drive folder in Ogeemo',
    icon: FolderPlus,
    accentClass: 'text-slate-700 bg-slate-100 border-slate-200 dark:text-slate-200 dark:bg-slate-800 dark:border-slate-700',
    placeholder: 'e.g., 2026 Tax Documents',
  },
];

export function CreateWorkspaceDocDialog({
  open,
  onOpenChange,
  folders,
  defaultFolderId,
  initialKind = 'doc',
  onFileCreated,
  onFolderCreated,
}: CreateWorkspaceDocDialogProps) {
  const { user, accessToken, connectGoogleWorkspace, clearGoogleAccessToken } = useAuth();
  const { toast } = useToast();

  const [kind, setKind] = useState<WorkspaceCreateKind>(initialKind);
  const [itemName, setItemName] = useState('');
  const [targetFolderId, setTargetFolderId] = useState<string>(defaultFolderId);
  const [placeInLinkedDriveFolder, setPlaceInLinkedDriveFolder] = useState(true);
  const [openImmediately, setOpenImmediately] = useState(true);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setKind(initialKind);
      setItemName('');
      setTargetFolderId(defaultFolderId || 'all');
      setPlaceInLinkedDriveFolder(true);
      setOpenImmediately(true);
      setAuthNotice(null);
    }
  }, [open, initialKind, defaultFolderId]);

  const resolvedOgeemoFolder = useMemo(() => {
    if (targetFolderId && targetFolderId !== 'all') {
      return folders.find((f) => f.id === targetFolderId) ?? null;
    }
    return folders.find((f) => f.name === 'Miscellaneous' && f.isSystem) ?? folders[0] ?? null;
  }, [folders, targetFolderId]);

  const linkedDriveFolderId = useMemo(() => {
    if (!resolvedOgeemoFolder) return null;
    return (
      resolvedOgeemoFolder.googleFolderId ||
      extractDriveFolderIdFromUrl(resolvedOgeemoFolder.driveLink)
    );
  }, [resolvedOgeemoFolder]);

  const activeOption = CREATE_OPTIONS.find((opt) => opt.kind === kind) ?? CREATE_OPTIONS[0];

  const handleConnect = async () => {
    if (isConnecting) return;
    setIsConnecting(true);
    setAuthNotice(null);
    try {
      const token = await connectGoogleWorkspace();
      if (!token) {
        setAuthNotice('Google sign-in was closed before finishing. Click Sign in with Google to try again.');
        return;
      }
      toast({
        title: 'Google Workspace Connected',
        description: 'You can now create Google Docs, Sheets, Slides, and Folders directly from Ogeemo.',
      });
    } catch (error: any) {
      const code = error?.code;
      if (code === 'auth/popup-blocked') {
        setAuthNotice('Your browser blocked the Google sign-in pop-up. Please allow pop-ups and try again.');
      } else {
        setAuthNotice(error?.message || 'Could not connect Google Workspace. Please try again.');
      }
    } finally {
      setIsConnecting(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !accessToken) return;

    const cleanName = itemName.trim();
    if (!cleanName) {
      toast({ variant: 'destructive', title: 'Name required', description: 'Please enter a name before creating.' });
      return;
    }

    setIsCreating(true);
    setAuthNotice(null);

    try {
      const parentDriveFolderId =
        placeInLinkedDriveFolder && linkedDriveFolderId ? linkedDriveFolderId : undefined;

      const created = await createDriveWorkspaceItem(accessToken, {
        name: cleanName,
        kind,
        parentDriveFolderId,
      });

      if (kind === 'folder') {
        const parentOgeemoId =
          targetFolderId && targetFolderId !== 'all' ? targetFolderId : null;
        const savedFolder = await addFolder({
          name: created.name,
          userId: user.uid,
          parentId: parentOgeemoId,
          driveLink: created.webViewLink,
          googleFolderId: created.id,
        });
        onFolderCreated?.(savedFolder);
        toast({
          title: 'Google Drive Folder Created',
          description: `"${created.name}" was created in Google Drive and added to Ogeemo.`,
        });
      } else {
        const folderIdForFile = resolvedOgeemoFolder?.id;
        if (!folderIdForFile) {
          throw new Error('Please choose a valid destination folder in Ogeemo.');
        }

        const savedFile = await addFileRecord({
          name: created.name,
          userId: user.uid,
          folderId: folderIdForFile,
          type: created.mimeType,
          mimeType: created.mimeType,
          googleFileId: created.id,
          size: Number(created.size || 0),
          modifiedAt: created.modifiedTime ? new Date(created.modifiedTime) : new Date(),
          storagePath: '',
          driveLink: created.webViewLink,
        });
        onFileCreated(savedFile);
        toast({
          title: `${activeOption.label} Created`,
          description: `"${created.name}" is saved in Google Drive and filed in "${resolvedOgeemoFolder.name}".`,
        });
      }

      if (openImmediately && created.webViewLink) {
        window.open(created.webViewLink, '_blank', 'noopener,noreferrer');
      }

      onOpenChange(false);
    } catch (error: any) {
      if (error instanceof GoogleWorkspaceAuthError) {
        clearGoogleAccessToken();
        setAuthNotice(error.message);
      } else {
        toast({
          variant: 'destructive',
          title: 'Could not create in Google Drive',
          description: error?.message || 'An unexpected error occurred.',
        });
      }
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg border-slate-200 dark:border-slate-800">
        <DialogHeader>
          <DialogTitle>Create in Google Workspace</DialogTitle>
          <DialogDescription>
            Creates a live file or folder in your Google Drive and automatically organizes it inside Ogeemo.
          </DialogDescription>
        </DialogHeader>

        {!accessToken ? (
          <div className="my-2 rounded-lg border border-slate-200 bg-slate-50/70 p-6 text-center dark:border-slate-800 dark:bg-slate-900/50 space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
              <FileText className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-foreground">Connect Google Workspace</h3>
              <p className="text-sm text-muted-foreground max-w-sm mx-auto">
                Sign in with your Google account to create real Google Docs, Sheets, Slides, and Drive folders straight from Ogeemo.
              </p>
            </div>
            {authNotice && (
              <div className="flex items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-left text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{authNotice}</span>
              </div>
            )}
            <div className="flex justify-center pt-1">
              <GoogleSignInButton onClick={handleConnect} isLoading={isConnecting} />
            </div>
          </div>
        ) : (
          <form onSubmit={handleCreate} className="space-y-4 py-1">
            {authNotice && (
              <div className="flex items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{authNotice}</span>
              </div>
            )}

            <div className="space-y-2">
              <Label>Choose what to create</Label>
              <div className="grid grid-cols-2 gap-2">
                {CREATE_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const selected = kind === opt.kind;
                  return (
                    <button
                      key={opt.kind}
                      type="button"
                      onClick={() => setKind(opt.kind)}
                      className={cn(
                        'flex items-start gap-2.5 rounded-lg border p-3 text-left transition-all',
                        selected
                          ? 'border-primary bg-primary/5 ring-1 ring-primary'
                          : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900'
                      )}
                    >
                      <span className={cn('rounded-md border p-1.5 shrink-0', opt.accentClass)}>
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-foreground">{opt.label}</span>
                        <span className="block text-xs text-muted-foreground leading-snug mt-0.5">
                          {opt.description}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="workspace-item-name">
                {kind === 'folder' ? 'Folder Name' : 'Document Name'}
              </Label>
              <Input
                id="workspace-item-name"
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder={activeOption.placeholder}
                autoFocus
                disabled={isCreating}
              />
            </div>

            <div className="space-y-2">
              <Label>{kind === 'folder' ? 'Parent Ogeemo Folder' : 'Save in Ogeemo Folder'}</Label>
              <Select value={targetFolderId} onValueChange={setTargetFolderId} disabled={isCreating}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose folder..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">
                    {kind === 'folder' ? 'Top Level (Root)' : 'Miscellaneous (Default)'}
                  </SelectItem>
                  {folders.map((folder) => (
                    <SelectItem key={folder.id} value={folder.id}>
                      {folder.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {linkedDriveFolderId && resolvedOgeemoFolder && (
              <div className="flex items-start gap-2.5 rounded-md border border-blue-200 bg-blue-50/60 p-3 dark:border-blue-900 dark:bg-blue-950/30">
                <Checkbox
                  id="place-in-drive-folder"
                  checked={placeInLinkedDriveFolder}
                  onCheckedChange={(checked) => setPlaceInLinkedDriveFolder(Boolean(checked))}
                  className="mt-0.5"
                />
                <label htmlFor="place-in-drive-folder" className="text-xs leading-relaxed cursor-pointer">
                  <span className="font-medium text-foreground flex items-center gap-1">
                    <FolderIcon className="h-3.5 w-3.5 text-blue-600" />
                    Place inside linked Google Drive folder for &ldquo;{resolvedOgeemoFolder.name}&rdquo;
                  </span>
                  <span className="text-muted-foreground block mt-0.5">
                    Uncheck to create in your top-level My Drive instead.
                  </span>
                </label>
              </div>
            )}

            <div className="flex items-center gap-2 pt-1">
              <Checkbox
                id="open-immediately"
                checked={openImmediately}
                onCheckedChange={(checked) => setOpenImmediately(Boolean(checked))}
              />
              <label htmlFor="open-immediately" className="text-sm text-muted-foreground cursor-pointer flex items-center gap-1.5">
                Open in Google Workspace immediately after creating
                <ExternalLink className="h-3.5 w-3.5" />
              </label>
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={isCreating}>
                Cancel
              </Button>
              <Button type="submit" disabled={isCreating || !itemName.trim()}>
                {isCreating ? (
                  <>
                    <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
                    Creating...
                  </>
                ) : (
                  `Create ${activeOption.label}`
                )}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
