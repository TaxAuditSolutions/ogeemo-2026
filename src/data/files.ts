export type DocumentCategory =
  | 'Invoice'
  | 'Receipt'
  | 'Contract'
  | 'Quote'
  | 'Estimate'
  | 'Work Order'
  | 'Photo'
  | 'Email'
  | 'Report'
  | 'Document'
  | 'Spreadsheet'
  | 'Presentation'
  | 'Archive'
  | 'Other';

export type DocumentSource = 'generated' | 'uploaded' | 'google_drive' | 'linked';

export interface FolderItem {
  id: string;
  name: string;
  type: 'folder';
  parentId: string | null;
  orgId?: string;
  createdBy?: string;
  updatedBy?: string;
  createdAt: Date;
  updatedAt?: Date;
  userId?: string;
  isSystem?: boolean;
  driveLink?: string;
  googleFolderId?: string;
}

export interface FileItem {
  id: string;
  name: string;
  /** Optional short human-friendly title (e.g., "Snow Removal Contract") when `name` uses standardized naming. */
  displayTitle?: string;
  type: 'file' | string;
  size: number;
  orgId?: string;
  createdBy?: string;
  updatedBy?: string;
  createdAt?: Date;
  updatedAt?: Date;
  modifiedAt: Date;
  folderId: string;
  userId?: string;
  storagePath?: string;
  url?: string;
  driveLink?: string;
  googleFileId?: string;
  mimeType?: string;
  content?: string;
  keywords?: string[];
  category?: DocumentCategory;
  source?: DocumentSource;
  relatedContactId?: string;
  relatedContactName?: string;
  relatedProjectId?: string;
  relatedProjectName?: string;
  relatedSubtext?: string;
  version?: string;
  isFavorite?: boolean;
  notes?: string;
}

export const mockFolders: FolderItem[] = [];
export const mockFiles: FileItem[] = [];
