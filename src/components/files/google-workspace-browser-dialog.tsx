'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  Folder,
  FileText,
  Sheet,
  Presentation,
  File as FileIcon,
  Image as ImageIcon,
  LoaderCircle,
  RefreshCw,
  ChevronRight,
  ExternalLink,
  AlertCircle,
  Check,
  HardDrive,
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
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { GoogleSignInButton } from '@/components/google/google-sign-in-button';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import { addFileRecord } from '@/core/file-service';
import type { FileItem, FolderItem } from '@/data/files';
import {
  formatDriveFileSize,
  getDriveFileCategory,
  getDriveFileTypeLabel,
  GOOGLE_MIME_TYPES,
  GoogleWorkspaceAuthError,
  listDriveItems,
  type DriveMimeFilter,
  type GoogleDriveItem,
} from '@/lib/google-drive-api';
import { cn } from '@/lib/utils';

interface DriveBreadcrumb {
  id: string | undefined;
  name: string;
}

interface GoogleWorkspaceBrowserDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'attach-files' | 'pick-folder';
  folders?: FolderItem[];
  defaultFolderId?: string;
  existingGoogleFileIds?: Set<string>;
  onFilesAttached?: (files: FileItem[]) => void;
  onFolderPicked?: (driveFolder: GoogleDriveItem) => void;
}

const FILTER_OPTIONS: Array<{ value: DriveMimeFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'docs', label: 'Docs' },
  { value: 'sheets', label: 'Sheets' },
  { value: 'slides', label: 'Slides' },
  { value: 'pdfs', label: 'PDFs' },
  { value: 'folders', label: 'Folders' },
];

export function DriveTypeIcon({
  mimeType,
  url,
  className = 'h-4 w-4',
}: {
  mimeType?: string | null;
  url?: string | null;
  className?: string;
}) {
  const category = getDriveFileCategory(mimeType, url);
  switch (category) {
    case 'folder':
      return <Folder className={cn(className, 'text-slate-600 dark:text-slate-300')} />;
    case 'doc':
      return <FileText className={cn(className, 'text-blue-600 dark:text-blue-400')} />;
    case 'sheet':
      return <Sheet className={cn(className, 'text-emerald-600 dark:text-emerald-400')} />;
    case 'slide':
      return <Presentation className={cn(className, 'text-amber-600 dark:text-amber-400')} />;
    case 'pdf':
      return <FileText className={cn(className, 'text-red-600 dark:text-red-400')} />;
    case 'image':
      return <ImageIcon className={cn(className, 'text-purple-600 dark:text-purple-400')} />;
    default:
      return <FileIcon className={cn(className, 'text-primary')} />;
  }
}

export function GoogleWorkspaceBrowserDialog({
  open,
  onOpenChange,
  mode,
  folders = [],
  defaultFolderId = 'all',
  existingGoogleFileIds,
  onFilesAttached,
  onFolderPicked,
}: GoogleWorkspaceBrowserDialogProps) {
  const { user, accessToken, connectGoogleWorkspace, clearGoogleAccessToken } = useAuth();
  const { toast } = useToast();

  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [mimeFilter, setMimeFilter] = useState<DriveMimeFilter>(mode === 'pick-folder' ? 'folders' : 'all');
  const [breadcrumbs, setBreadcrumbs] = useState<DriveBreadcrumb[]>([{ id: undefined, name: 'My Drive' }]);
  const [items, setItems] = useState<GoogleDriveItem[]>([]);
  const [nextPageToken, setNextPageToken] = useState<string | undefined>(undefined);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [needsReauth, setNeedsReauth] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedFolderItem, setSelectedFolderItem] = useState<GoogleDriveItem | null>(null);
  const [targetFolderId, setTargetFolderId] = useState<string>(defaultFolderId);

  const currentFolderId = breadcrumbs[breadcrumbs.length - 1]?.id;

  useEffect(() => {
    if (open) {
      setSearchInput('');
      setAppliedSearch('');
      setMimeFilter(mode === 'pick-folder' ? 'folders' : 'all');
      setBreadcrumbs([{ id: undefined, name: 'My Drive' }]);
      setSelectedIds([]);
      setSelectedFolderItem(null);
      setTargetFolderId(defaultFolderId || 'all');
      setErrorMessage(null);
      setNeedsReauth(false);
    }
  }, [open, mode, defaultFolderId]);

  const fetchItems = useCallback(
    async (opts?: { pageToken?: string; append?: boolean }) => {
      if (!accessToken) return;

      const append = Boolean(opts?.append);
      if (append) {
        setIsLoadingMore(true);
      } else {
        setIsLoading(true);
      }
      setErrorMessage(null);
      setNeedsReauth(false);

      try {
        const effectiveFilter: DriveMimeFilter = mode === 'pick-folder' ? 'folders' : mimeFilter;
        const result = await listDriveItems(accessToken, {
          query: appliedSearch,
          mimeTypeFilter: effectiveFilter,
          parentFolderId: appliedSearch.trim() ? undefined : currentFolderId,
          pageSize: 30,
          pageToken: opts?.pageToken,
        });

        setItems((prev) => (append ? [...prev, ...result.files] : result.files));
        setNextPageToken(result.nextPageToken);
      } catch (error: any) {
        if (error instanceof GoogleWorkspaceAuthError) {
          clearGoogleAccessToken();
          setNeedsReauth(true);
          setErrorMessage(error.message);
        } else {
          setErrorMessage(error?.message || 'Unable to load files from Google Drive.');
        }
      } finally {
        setIsLoading(false);
        setIsLoadingMore(false);
      }
    },
    [accessToken, appliedSearch, clearGoogleAccessToken, currentFolderId, mimeFilter, mode]
  );

  useEffect(() => {
    if (open && accessToken) {
      fetchItems();
    }
  }, [open, accessToken, fetchItems]);

  const handleConnect = async () => {
    if (isConnecting) return;
    setIsConnecting(true);
    setErrorMessage(null);
    setNeedsReauth(false);
    try {
      const token = await connectGoogleWorkspace();
      if (!token) {
        setErrorMessage('Google sign-in was closed before finishing. Click Sign in with Google to try again.');
        return;
      }
      toast({
        title: 'Google Workspace Connected',
        description: 'Your live Google Drive files are ready to browse.',
      });
    } catch (error: any) {
      const code = error?.code;
      if (code === 'auth/popup-blocked') {
        setErrorMessage('Your browser blocked the Google sign-in pop-up. Please allow pop-ups and try again.');
      } else {
        setErrorMessage(error?.message || 'Could not connect Google Workspace. Please try again.');
      }
    } finally {
      setIsConnecting(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedSearch(searchInput.trim());
  };

  const handleOpenDriveFolder = (folder: GoogleDriveItem) => {
    setAppliedSearch('');
    setSearchInput('');
    setBreadcrumbs((prev) => [...prev, { id: folder.id, name: folder.name }]);
  };

  const handleBreadcrumbClick = (index: number) => {
    setBreadcrumbs((prev) => prev.slice(0, index + 1));
  };

  const toggleSelectItem = (item: GoogleDriveItem) => {
    if (mode === 'pick-folder') {
      setSelectedFolderItem((prev) => (prev?.id === item.id ? null : item));
      return;
    }
    setSelectedIds((prev) =>
      prev.includes(item.id) ? prev.filter((id) => id !== item.id) : [...prev, item.id]
    );
  };

  const resolvedOgeemoFolder = useMemo(() => {
    if (targetFolderId && targetFolderId !== 'all') {
      return folders.find((f) => f.id === targetFolderId) ?? null;
    }
    return folders.find((f) => f.name === 'Miscellaneous' && f.isSystem) ?? folders[0] ?? null;
  }, [folders, targetFolderId]);

  const handleConfirm = async () => {
    if (mode === 'pick-folder') {
      if (!selectedFolderItem) return;
      onFolderPicked?.(selectedFolderItem);
      onOpenChange(false);
      return;
    }

    if (!user || selectedIds.length === 0) return;
    if (!resolvedOgeemoFolder) {
      toast({
        variant: 'destructive',
        title: 'Choose a destination folder',
        description: 'Please select an Ogeemo folder to attach these Drive files into.',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const chosenItems = items.filter((item) => selectedIds.includes(item.id));
      const attached: FileItem[] = [];

      for (const item of chosenItems) {
        const saved = await addFileRecord({
          name: item.name,
          userId: user.uid,
          folderId: resolvedOgeemoFolder.id,
          type: item.mimeType || 'google-drive-link',
          mimeType: item.mimeType,
          googleFileId: item.id,
          size: Number(item.size || 0),
          modifiedAt: item.modifiedTime ? new Date(item.modifiedTime) : new Date(),
          storagePath: '',
          driveLink: item.webViewLink,
        });
        attached.push(saved);
      }

      onFilesAttached?.(attached);
      toast({
        title: attached.length === 1 ? 'Google Drive File Attached' : `${attached.length} Google Drive Files Attached`,
        description: `Filed into "${resolvedOgeemoFolder.name}" in Ogeemo Document Manager.`,
      });
      onOpenChange(false);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Attachment Failed',
        description: error?.message || 'Could not attach selected Google Drive files.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl border-slate-200 dark:border-slate-800">
        <DialogHeader>
          <DialogTitle>
            {mode === 'pick-folder' ? 'Select a Google Drive Folder' : 'Browse & Attach from Google Drive'}
          </DialogTitle>
          <DialogDescription>
            {mode === 'pick-folder'
              ? 'Choose a real folder from your Google Drive to link directly to this Ogeemo folder.'
              : 'Search or browse your live Google Drive files and attach them to any Ogeemo folder—no manual URL copy-pasting needed.'}
          </DialogDescription>
        </DialogHeader>

        {!accessToken ? (
          <div className="my-2 rounded-lg border border-slate-200 bg-slate-50/70 p-8 text-center dark:border-slate-800 dark:bg-slate-900/50 space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
              <HardDrive className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-foreground">Connect Google Drive</h3>
              <p className="text-sm text-muted-foreground max-w-md mx-auto">
                Sign in with your Google account to browse your Google Drive folders, Docs, Sheets, Slides, and PDFs directly inside Ogeemo.
              </p>
            </div>
            {errorMessage && (
              <div className="mx-auto max-w-md flex items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-left text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}
            <div className="flex justify-center pt-1">
              <GoogleSignInButton onClick={handleConnect} isLoading={isConnecting} />
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder={mode === 'pick-folder' ? 'Search your Google Drive folders...' : 'Search files by name in Google Drive...'}
                  className="pl-8"
                />
              </div>
              <Button type="submit" variant="secondary" size="sm" disabled={isLoading}>
                Search
              </Button>
              {appliedSearch && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSearchInput('');
                    setAppliedSearch('');
                  }}
                >
                  Clear
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-9 w-9 shrink-0"
                onClick={() => fetchItems()}
                disabled={isLoading}
                title="Refresh Google Drive list"
              >
                <RefreshCw className={cn('h-4 w-4', isLoading && 'animate-spin')} />
              </Button>
            </form>

            {mode === 'attach-files' && (
              <div className="flex flex-wrap items-center gap-1.5">
                {FILTER_OPTIONS.map((opt) => (
                  <Button
                    key={opt.value}
                    type="button"
                    size="sm"
                    variant={mimeFilter === opt.value ? 'default' : 'outline'}
                    className="h-7 px-2.5 text-xs"
                    onClick={() => setMimeFilter(opt.value)}
                  >
                    {opt.label}
                  </Button>
                ))}
              </div>
            )}

            {!appliedSearch && (
              <div className="flex items-center gap-1 text-xs text-muted-foreground overflow-x-auto pb-0.5">
                {breadcrumbs.map((crumb, idx) => (
                  <React.Fragment key={`${crumb.id ?? 'root'}-${idx}`}>
                    {idx > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0" />}
                    <button
                      type="button"
                      onClick={() => handleBreadcrumbClick(idx)}
                      className={cn(
                        'rounded px-1.5 py-0.5 hover:bg-accent hover:text-foreground transition-colors whitespace-nowrap',
                        idx === breadcrumbs.length - 1 && 'font-semibold text-foreground'
                      )}
                    >
                      {crumb.name}
                    </button>
                  </React.Fragment>
                ))}
              </div>
            )}

            {errorMessage && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
                {needsReauth ? (
                  <GoogleSignInButton
                    onClick={handleConnect}
                    isLoading={isConnecting}
                    label="Reconnect Google"
                    className="py-1 px-2.5 text-xs"
                  />
                ) : (
                  <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => fetchItems()}>
                    Retry
                  </Button>
                )}
              </div>
            )}

            <div className="rounded-lg border border-slate-200 dark:border-slate-800">
              <ScrollArea className="h-72">
                {isLoading ? (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {Array.from({ length: 6 }).map((_, idx) => (
                      <div key={idx} className="flex items-center gap-3 px-3 py-2.5 animate-pulse">
                        <div className="h-4 w-4 rounded bg-slate-200 dark:bg-slate-800" />
                        <div className="h-4 w-4 rounded bg-slate-200 dark:bg-slate-800" />
                        <div className="h-3.5 flex-1 rounded bg-slate-200 dark:bg-slate-800" />
                        <div className="h-3 w-20 rounded bg-slate-200 dark:bg-slate-800" />
                      </div>
                    ))}
                  </div>
                ) : items.length === 0 ? (
                  <div className="flex h-72 flex-col items-center justify-center p-6 text-center text-sm text-muted-foreground">
                    <Folder className="mb-2 h-8 w-8 opacity-40" />
                    <p className="font-medium text-foreground">
                      {appliedSearch ? `No Google Drive items matched "${appliedSearch}".` : 'No items found in this Drive view.'}
                    </p>
                    <p className="mt-1 text-xs">
                      {appliedSearch
                        ? 'Try another search term or switch the file filter back to All.'
                        : 'Files and folders from your Google Drive will appear here.'}
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {items.map((item) => {
                      const isFolder = item.mimeType === GOOGLE_MIME_TYPES.folder;
                      const isChecked =
                        mode === 'pick-folder'
                          ? selectedFolderItem?.id === item.id
                          : selectedIds.includes(item.id);
                      const alreadyLinked = Boolean(existingGoogleFileIds?.has(item.id));
                      const typeLabel = getDriveFileTypeLabel(item.mimeType, item.webViewLink);
                      const formattedSize = formatDriveFileSize(item.size);
                      const formattedDate = item.modifiedTime
                        ? new Date(item.modifiedTime).toLocaleDateString()
                        : '';

                      return (
                        <div
                          key={item.id}
                          className={cn(
                            'flex items-center gap-2.5 px-3 py-2 text-sm transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/60',
                            isChecked && 'bg-primary/5'
                          )}
                        >
                          <Checkbox
                            checked={isChecked}
                            onCheckedChange={() => toggleSelectItem(item)}
                            aria-label={`Select ${item.name}`}
                          />

                          <button
                            type="button"
                            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                            onClick={() => {
                              if (isFolder) {
                                handleOpenDriveFolder(item);
                              } else {
                                toggleSelectItem(item);
                              }
                            }}
                          >
                            <DriveTypeIcon mimeType={item.mimeType} url={item.webViewLink} className="h-4 w-4 shrink-0" />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="truncate font-medium text-foreground">{item.name}</span>
                                {alreadyLinked && mode === 'attach-files' && (
                                  <span className="inline-flex items-center gap-0.5 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 shrink-0">
                                    <Check className="h-2.5 w-2.5" />
                                    In Ogeemo
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-muted-foreground flex items-center gap-2">
                                <span>{typeLabel}</span>
                                {formattedSize && <span>· {formattedSize}</span>}
                                {formattedDate && <span>· Updated {formattedDate}</span>}
                              </div>
                            </div>
                          </button>

                          {isFolder && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-xs shrink-0"
                              onClick={() => handleOpenDriveFolder(item)}
                            >
                              Open
                              <ChevronRight className="ml-1 h-3.5 w-3.5" />
                            </Button>
                          )}

                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 shrink-0 text-muted-foreground hover:text-foreground"
                            onClick={() => window.open(item.webViewLink, '_blank', 'noopener,noreferrer')}
                            title="Open in Google Drive"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      );
                    })}
                    {nextPageToken && (
                      <div className="p-2 text-center">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => fetchItems({ pageToken: nextPageToken, append: true })}
                          disabled={isLoadingMore}
                        >
                          {isLoadingMore ? (
                            <>
                              <LoaderCircle className="mr-2 h-3.5 w-3.5 animate-spin" />
                              Loading more...
                            </>
                          ) : (
                            'Load more from Google Drive'
                          )}
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </ScrollArea>
            </div>

            {mode === 'attach-files' && (
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
                <Label className="text-xs font-medium whitespace-nowrap">Attach into Ogeemo Folder:</Label>
                <Select value={targetFolderId} onValueChange={setTargetFolderId} disabled={isSubmitting}>
                  <SelectTrigger className="h-8 text-xs flex-1">
                    <SelectValue placeholder="Choose folder..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Miscellaneous (Default)</SelectItem>
                    {folders.map((folder) => (
                      <SelectItem key={folder.id} value={folder.id}>
                        {folder.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <DialogFooter className="pt-1">
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
                Cancel
              </Button>
              {mode === 'pick-folder' ? (
                <Button type="button" onClick={handleConfirm} disabled={!selectedFolderItem}>
                  Link Selected Folder
                </Button>
              ) : (
                <Button type="button" onClick={handleConfirm} disabled={selectedIds.length === 0 || isSubmitting}>
                  {isSubmitting ? (
                    <>
                      <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
                      Attaching...
                    </>
                  ) : (
                    `Attach ${selectedIds.length > 0 ? `(${selectedIds.length})` : ''} to Ogeemo`
                  )}
                </Button>
              )}
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
