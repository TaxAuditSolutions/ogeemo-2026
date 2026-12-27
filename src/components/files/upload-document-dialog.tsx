'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Upload,
  LoaderCircle,
  HardDrive,
  CloudUpload,
  Folder as FolderIcon,
  Wand2,
  X,
  AlertCircle,
  CheckCircle2,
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
import { FileTypeBadgeIcon } from './file-type-badge-icon';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import { addFileRecord, uploadDocumentToOgeemoStorage } from '@/core/file-service';
import type { Contact } from '@/data/contacts';
import type { DocumentCategory, FileItem, FolderItem } from '@/data/files';
import type { Project } from '@/types/calendar-types';
import {
  extractDriveFolderIdFromUrl,
  formatDriveFileSize,
  GoogleWorkspaceAuthError,
  uploadDriveFile,
} from '@/lib/google-drive-api';
import {
  DOCUMENT_CATEGORIES,
  formatStandardDocumentName,
  getUserInitials,
  inferBadgeAndFileType,
  normalizeVersion,
} from '@/lib/document-naming';
import { cn } from '@/lib/utils';

type UploadDestination = 'ogeemo' | 'google_drive';

interface UploadDocumentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  folders: FolderItem[];
  defaultFolderId: string;
  contacts?: Contact[];
  projects?: Project[];
  defaultContactId?: string;
  defaultProjectId?: string;
  onFileUploaded: (file: FileItem) => void;
}

function guessCategoryFromFile(file: File): DocumentCategory {
  const lower = file.name.toLowerCase();
  if (lower.includes('invoice')) return 'Invoice';
  if (lower.includes('receipt')) return 'Receipt';
  if (lower.includes('contract') || lower.includes('agreement')) return 'Contract';
  if (lower.includes('quote') || lower.includes('proposal')) return 'Quote';
  if (lower.includes('estimate')) return 'Estimate';
  if (lower.includes('work order')) return 'Work Order';
  if (lower.includes('report') || lower.includes('time log')) return 'Report';

  const { bucket } = inferBadgeAndFileType({ name: file.name, mimeType: file.type });
  if (bucket === 'Image') return 'Photo';
  if (bucket === 'Email') return 'Email';
  if (bucket === 'Spreadsheet') return 'Spreadsheet';
  if (bucket === 'Presentation') return 'Presentation';
  return 'Document';
}

function getFileExtension(fileName: string): string {
  const match = fileName.match(/\.([a-zA-Z0-9]{1,8})$/);
  return match ? match[1].toLowerCase() : '';
}

function stripFileExtension(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, '').trim() || fileName;
}

export function UploadDocumentDialog({
  open,
  onOpenChange,
  folders,
  defaultFolderId,
  contacts = [],
  projects = [],
  defaultContactId,
  defaultProjectId,
  onFileUploaded,
}: UploadDocumentDialogProps) {
  const { user, accessToken, connectGoogleWorkspace, clearGoogleAccessToken } = useAuth();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [destination, setDestination] = useState<UploadDestination>('ogeemo');
  const [displayTitle, setDisplayTitle] = useState('');
  const [category, setCategory] = useState<DocumentCategory>('Document');
  const [targetFolderId, setTargetFolderId] = useState<string>(defaultFolderId || 'all');
  const [relatedContactId, setRelatedContactId] = useState<string>(defaultContactId || 'none');
  const [relatedProjectId, setRelatedProjectId] = useState<string>(defaultProjectId || 'none');
  const [version, setVersion] = useState('v01');
  const [useStandardizedNaming, setUseStandardizedNaming] = useState(true);
  const [placeInLinkedDriveFolder, setPlaceInLinkedDriveFolder] = useState(true);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const userInitials = useMemo(
    () => getUserInitials(user?.displayName, user?.email),
    [user?.displayName, user?.email]
  );

  useEffect(() => {
    if (open) {
      setSelectedFile(null);
      setIsDraggingOver(false);
      setDestination(accessToken ? 'google_drive' : 'ogeemo');
      setDisplayTitle('');
      setCategory('Document');
      setTargetFolderId(defaultFolderId || 'all');
      const inferredContact =
        defaultContactId ||
        contacts.find((c) => c.documentFolderId && c.documentFolderId === defaultFolderId)?.id ||
        'none';
      setRelatedContactId(inferredContact);
      setRelatedProjectId(defaultProjectId || 'none');
      setVersion('v01');
      setUseStandardizedNaming(true);
      setPlaceInLinkedDriveFolder(true);
      setNotice(null);
    }
  }, [open, accessToken, defaultFolderId, defaultContactId, defaultProjectId, contacts]);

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

  const selectedContact = useMemo(
    () => (relatedContactId !== 'none' ? contacts.find((c) => c.id === relatedContactId) : undefined),
    [contacts, relatedContactId]
  );

  const selectedProject = useMemo(
    () => (relatedProjectId !== 'none' ? projects.find((p) => p.id === relatedProjectId) : undefined),
    [projects, relatedProjectId]
  );

  const fileExtension = useMemo(
    () => (selectedFile ? getFileExtension(selectedFile.name) : ''),
    [selectedFile]
  );

  const fileBadge = useMemo(() => {
    if (!selectedFile) return 'FILE';
    return inferBadgeAndFileType({ name: selectedFile.name, mimeType: selectedFile.type }).badge;
  }, [selectedFile]);

  const standardizedPreview = useMemo(() => {
    const title = displayTitle.trim() || (selectedFile ? stripFileExtension(selectedFile.name) : 'Untitled');
    return formatStandardDocumentName({
      date: new Date(),
      relatedName:
        selectedContact?.name ||
        (resolvedOgeemoFolder && resolvedOgeemoFolder.name !== 'Miscellaneous'
          ? resolvedOgeemoFolder.name
          : 'Business records'),
      title,
      initials: userInitials,
      version: normalizeVersion(version),
      extension: fileExtension || undefined,
    });
  }, [displayTitle, selectedFile, selectedContact, resolvedOgeemoFolder, userInitials, version, fileExtension]);

  const handlePickedFile = (file: File | null | undefined) => {
    if (!file) return;
    setSelectedFile(file);
    setDisplayTitle(stripFileExtension(file.name));
    setCategory(guessCategoryFromFile(file));
    setNotice(null);
  };

  const handleConnectGoogle = async () => {
    if (isConnecting) return;
    setIsConnecting(true);
    setNotice(null);
    try {
      const token = await connectGoogleWorkspace();
      if (!token) {
        setNotice('Google sign-in was closed before finishing. You can try again or upload to Ogeemo Storage instead.');
        return;
      }
      setDestination('google_drive');
      toast({
        title: 'Google Workspace Connected',
        description: 'You can now upload files directly into your Google Drive.',
      });
    } catch (error: any) {
      setNotice(error?.message || 'Could not connect Google Workspace.');
    } finally {
      setIsConnecting(false);
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !selectedFile) return;

    const folderIdForFile = resolvedOgeemoFolder?.id;
    if (!folderIdForFile) {
      toast({
        variant: 'destructive',
        title: 'Folder required',
        description: 'Please select a destination folder in Ogeemo.',
      });
      return;
    }

    const cleanTitle = displayTitle.trim() || stripFileExtension(selectedFile.name);
    const finalArchiveName = useStandardizedNaming ? standardizedPreview : selectedFile.name;
    const cleanVer = normalizeVersion(version);

    setIsUploading(true);
    setNotice(null);

    try {
      if (destination === 'google_drive') {
        if (!accessToken) {
          setNotice('Connect Google Workspace first, or switch destination to Ogeemo Storage.');
          return;
        }
        const parentDriveFolderId =
          placeInLinkedDriveFolder && linkedDriveFolderId ? linkedDriveFolderId : undefined;

        const uploadedDrive = await uploadDriveFile(accessToken, {
          file: selectedFile,
          name: finalArchiveName,
          parentDriveFolderId,
        });

        const saved = await addFileRecord({
          name: uploadedDrive.name,
          displayTitle: cleanTitle,
          userId: user.uid,
          folderId: folderIdForFile,
          type: uploadedDrive.mimeType || selectedFile.type || 'application/octet-stream',
          mimeType: uploadedDrive.mimeType || selectedFile.type || 'application/octet-stream',
          googleFileId: uploadedDrive.id,
          size: Number(uploadedDrive.size || selectedFile.size || 0),
          modifiedAt: uploadedDrive.modifiedTime ? new Date(uploadedDrive.modifiedTime) : new Date(),
          storagePath: '',
          driveLink: uploadedDrive.webViewLink,
          category,
          source: 'uploaded',
          relatedContactId: selectedContact?.id,
          relatedContactName: selectedContact?.name,
          relatedProjectId: selectedProject?.id,
          relatedProjectName: selectedProject?.name,
          version: cleanVer,
        });

        onFileUploaded(saved);
        toast({
          title: 'Uploaded to Google Drive',
          description: `"${cleanTitle}" was uploaded to Google Drive and filed in "${resolvedOgeemoFolder.name}".`,
        });
        onOpenChange(false);
        return;
      }

      // Direct upload to Ogeemo Firebase Storage
      const saved = await uploadDocumentToOgeemoStorage({
        file: selectedFile,
        folderId: folderIdForFile,
        archiveName: finalArchiveName,
        displayTitle: cleanTitle,
        category,
        relatedContactId: selectedContact?.id,
        relatedContactName: selectedContact?.name,
        relatedProjectId: selectedProject?.id,
        relatedProjectName: selectedProject?.name,
        version: cleanVer,
      });

      onFileUploaded(saved);
      toast({
        title: 'Document Uploaded',
        description: `"${cleanTitle}" is stored securely and filed in "${resolvedOgeemoFolder.name}".`,
      });
      onOpenChange(false);
    } catch (error: any) {
      if (error instanceof GoogleWorkspaceAuthError) {
        clearGoogleAccessToken();
        setNotice(error.message);
      } else {
        toast({
          variant: 'destructive',
          title: 'Upload failed',
          description: error?.message || 'Could not upload this file. Please try again.',
        });
      }
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto border-slate-200 dark:border-slate-800">
        <DialogHeader>
          <DialogTitle>Upload Document</DialogTitle>
          <DialogDescription>
            Upload a PDF, spreadsheet, photo, contract, or email from your device and organize it with Ogeemo naming and filing.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleUpload} className="space-y-4 py-1">
          {notice && (
            <div className="flex items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {/* File Dropzone */}
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            onChange={(e) => handlePickedFile(e.target.files?.[0])}
          />

          {!selectedFile ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingOver(true);
              }}
              onDragLeave={() => setIsDraggingOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingOver(false);
                handlePickedFile(e.dataTransfer.files?.[0]);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={cn(
                'flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-7 text-center cursor-pointer transition-colors',
                isDraggingOver
                  ? 'border-teal-600 bg-teal-50/70 dark:bg-teal-950/30'
                  : 'border-slate-300 hover:border-teal-600/70 hover:bg-slate-50/80 dark:border-slate-700 dark:hover:bg-slate-900/50'
              )}
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-400 mb-2.5">
                <Upload className="h-5 w-5" />
              </div>
              <p className="text-sm font-semibold text-foreground">
                Drop a file here, or click to choose
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                PDF, Word, Excel, CSV, JPG/PNG photos, EML emails, and more
              </p>
            </div>
          ) : (
            <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-900/50">
              <FileTypeBadgeIcon badge={fileBadge} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-foreground truncate">{selectedFile.name}</p>
                <p className="text-xs text-muted-foreground">
                  {formatDriveFileSize(selectedFile.size) || 'Ready to upload'}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-slate-400 hover:text-slate-700"
                onClick={() => {
                  setSelectedFile(null);
                  if (fileInputRef.current) fileInputRef.current.value = '';
                }}
                disabled={isUploading}
                aria-label="Remove chosen file"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          )}

          {/* Storage Destination */}
          <div className="space-y-2">
            <Label>Where should this file be stored?</Label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDestination('ogeemo')}
                disabled={isUploading}
                className={cn(
                  'flex items-start gap-2.5 rounded-lg border p-3 text-left transition-all',
                  destination === 'ogeemo'
                    ? 'border-teal-700 bg-teal-50/50 ring-1 ring-teal-700 dark:bg-teal-950/30'
                    : 'border-slate-200 hover:border-slate-300 dark:border-slate-800'
                )}
              >
                <CloudUpload className="h-4 w-4 text-teal-700 shrink-0 mt-0.5" />
                <span className="min-w-0">
                  <span className="block text-xs font-semibold text-foreground">Ogeemo Storage</span>
                  <span className="block text-[11px] text-muted-foreground mt-0.5">
                    Instant upload (up to 25 MB)
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => setDestination('google_drive')}
                disabled={isUploading}
                className={cn(
                  'flex items-start gap-2.5 rounded-lg border p-3 text-left transition-all',
                  destination === 'google_drive'
                    ? 'border-blue-600 bg-blue-50/50 ring-1 ring-blue-600 dark:bg-blue-950/30'
                    : 'border-slate-200 hover:border-slate-300 dark:border-slate-800'
                )}
              >
                <HardDrive className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
                <span className="min-w-0">
                  <span className="flex items-center gap-1 text-xs font-semibold text-foreground">
                    Google Drive
                    {accessToken && <CheckCircle2 className="h-3 w-3 text-emerald-600" />}
                  </span>
                  <span className="block text-[11px] text-muted-foreground mt-0.5">
                    {accessToken ? 'Save directly in your Drive' : 'Connect Google to save in Drive'}
                  </span>
                </span>
              </button>
            </div>

            {destination === 'google_drive' && !accessToken && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/50">
                <span className="text-xs text-muted-foreground">
                  Sign in with Google to upload straight to Drive:
                </span>
                <GoogleSignInButton
                  onClick={handleConnectGoogle}
                  isLoading={isConnecting}
                  label="Connect Google"
                  className="py-1.5 px-3 text-xs"
                />
              </div>
            )}
          </div>

          {/* Document Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 space-y-1.5">
              <Label htmlFor="upload-display-title">Document Title</Label>
              <Input
                id="upload-display-title"
                value={displayTitle}
                onChange={(e) => setDisplayTitle(e.target.value)}
                placeholder="e.g., Snow Removal Contract"
                disabled={isUploading}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="upload-version">Version</Label>
              <Input
                id="upload-version"
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                placeholder="v01"
                disabled={isUploading}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Category</Label>
              <Select value={category} onValueChange={(v) => setCategory(v as DocumentCategory)} disabled={isUploading}>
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

            {contacts.length > 0 && (
              <div className="space-y-1.5">
                <Label>Related Contact</Label>
                <Select
                  value={relatedContactId}
                  onValueChange={(val) => {
                    setRelatedContactId(val);
                    const matched = contacts.find((c) => c.id === val);
                    if (matched?.documentFolderId) {
                      setTargetFolderId(matched.documentFolderId);
                    }
                  }}
                  disabled={isUploading}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Business records" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Business records</SelectItem>
                    {contacts.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {projects.length > 0 && (
              <div className="space-y-1.5">
                <Label>Related Project (Optional)</Label>
                <Select value={relatedProjectId} onValueChange={setRelatedProjectId} disabled={isUploading}>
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
            )}

            <div className={cn('space-y-1.5', projects.length === 0 && 'sm:col-span-2')}>
              <Label>Destination Folder</Label>
              <Select value={targetFolderId} onValueChange={setTargetFolderId} disabled={isUploading}>
                <SelectTrigger>
                  <SelectValue placeholder="Select folder..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Miscellaneous (Default)</SelectItem>
                  {folders.map((f) => (
                    <SelectItem key={f.id} value={f.id}>
                      {f.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Standardized Naming Preview */}
          <div className="rounded-md border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/50">
            <div className="flex items-start gap-2">
              <Checkbox
                id="upload-standard-naming"
                checked={useStandardizedNaming}
                onCheckedChange={(checked) => setUseStandardizedNaming(Boolean(checked))}
                className="mt-0.5"
              />
              <label htmlFor="upload-standard-naming" className="text-xs cursor-pointer leading-snug">
                <span className="font-medium text-foreground inline-flex items-center gap-1">
                  <Wand2 className="h-3 w-3 text-teal-700" />
                  Use standardized Ogeemo file naming
                </span>
                <span className="block text-muted-foreground mt-0.5 break-all">
                  Stored filename: {useStandardizedNaming ? standardizedPreview : selectedFile?.name || 'Original filename'}
                </span>
              </label>
            </div>
          </div>

          {destination === 'google_drive' && accessToken && linkedDriveFolderId && resolvedOgeemoFolder && (
            <div className="flex items-start gap-2.5 rounded-md border border-blue-200 bg-blue-50/60 p-3 dark:border-blue-900 dark:bg-blue-950/30">
              <Checkbox
                id="upload-to-linked-drive-folder"
                checked={placeInLinkedDriveFolder}
                onCheckedChange={(checked) => setPlaceInLinkedDriveFolder(Boolean(checked))}
                className="mt-0.5"
              />
              <label htmlFor="upload-to-linked-drive-folder" className="text-xs leading-relaxed cursor-pointer">
                <span className="font-medium text-foreground flex items-center gap-1">
                  <FolderIcon className="h-3.5 w-3.5 text-blue-600" />
                  Upload inside linked Google Drive folder for &ldquo;{resolvedOgeemoFolder.name}&rdquo;
                </span>
                <span className="text-muted-foreground block mt-0.5">
                  Uncheck to upload into your top-level My Drive instead.
                </span>
              </label>
            </div>
          )}

          <DialogFooter className="pt-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={isUploading}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isUploading || !selectedFile || (destination === 'google_drive' && !accessToken)}
              className="bg-teal-700 hover:bg-teal-800 text-white"
            >
              {isUploading ? (
                <>
                  <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
                  Uploading...
                </>
              ) : (
                <>
                  <Upload className="mr-2 h-4 w-4" />
                  Upload Document
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
