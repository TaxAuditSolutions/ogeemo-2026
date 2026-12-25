'use client';

export const GOOGLE_MIME_TYPES = {
  doc: 'application/vnd.google-apps.document',
  sheet: 'application/vnd.google-apps.spreadsheet',
  slide: 'application/vnd.google-apps.presentation',
  folder: 'application/vnd.google-apps.folder',
} as const;

export type WorkspaceCreateKind = keyof typeof GOOGLE_MIME_TYPES;

export type DriveMimeFilter = 'all' | 'folders' | 'docs' | 'sheets' | 'slides' | 'pdfs';

export type DriveFileCategory = 'doc' | 'sheet' | 'slide' | 'folder' | 'pdf' | 'image' | 'other';

export interface GoogleDriveItem {
  id: string;
  name: string;
  mimeType: string;
  webViewLink: string;
  iconLink?: string;
  modifiedTime?: string;
  size?: string;
  parents?: string[];
  trashed?: boolean;
}

export class GoogleWorkspaceAuthError extends Error {
  readonly status: number;

  constructor(message: string, status = 401) {
    super(message);
    this.name = 'GoogleWorkspaceAuthError';
    this.status = status;
  }
}

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3/files';

function escapeDriveQueryValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function buildFallbackWebViewLink(id: string, mimeType: string): string {
  if (mimeType === GOOGLE_MIME_TYPES.folder) {
    return `https://drive.google.com/drive/folders/${id}`;
  }
  if (mimeType === GOOGLE_MIME_TYPES.doc) {
    return `https://docs.google.com/document/d/${id}/edit`;
  }
  if (mimeType === GOOGLE_MIME_TYPES.sheet) {
    return `https://docs.google.com/spreadsheets/d/${id}/edit`;
  }
  if (mimeType === GOOGLE_MIME_TYPES.slide) {
    return `https://docs.google.com/presentation/d/${id}/edit`;
  }
  return `https://drive.google.com/file/d/${id}/view`;
}

function normalizeDriveItem(raw: any): GoogleDriveItem {
  const id = String(raw?.id ?? '');
  const mimeType = String(raw?.mimeType ?? 'application/octet-stream');
  return {
    id,
    name: String(raw?.name ?? 'Untitled'),
    mimeType,
    webViewLink:
      typeof raw?.webViewLink === 'string' && raw.webViewLink.trim()
        ? raw.webViewLink
        : buildFallbackWebViewLink(id, mimeType),
    iconLink: typeof raw?.iconLink === 'string' ? raw.iconLink : undefined,
    modifiedTime: typeof raw?.modifiedTime === 'string' ? raw.modifiedTime : undefined,
    size: typeof raw?.size === 'string' ? raw.size : undefined,
    parents: Array.isArray(raw?.parents) ? raw.parents : undefined,
    trashed: Boolean(raw?.trashed),
  };
}

async function parseDriveError(res: Response): Promise<Error> {
  let message = `Google Drive request failed (${res.status}).`;
  let reason = '';
  try {
    const body = await res.json();
    if (body?.error?.message) {
      message = body.error.message;
    }
    if (Array.isArray(body?.error?.errors) && body.error.errors[0]?.reason) {
      reason = String(body.error.errors[0].reason);
    }
  } catch {
    // Keep default message when response body is not JSON.
  }

  if (res.status === 401 || reason === 'authError' || reason === 'insufficientPermissions') {
    return new GoogleWorkspaceAuthError(
      'Your Google Workspace session expired or needs updated Drive permission. Please reconnect Google Workspace.',
      res.status
    );
  }
  return new Error(message);
}

/**
 * Lists real files and folders from the signed-in user's Google Drive.
 */
export async function listDriveItems(
  accessToken: string,
  options: {
    query?: string;
    mimeTypeFilter?: DriveMimeFilter;
    parentFolderId?: string;
    pageSize?: number;
    pageToken?: string;
  } = {}
): Promise<{ files: GoogleDriveItem[]; nextPageToken?: string }> {
  const {
    query = '',
    mimeTypeFilter = 'all',
    parentFolderId,
    pageSize = 30,
    pageToken,
  } = options;

  const clauses: string[] = ['trashed = false'];
  const trimmedQuery = query.trim();

  if (trimmedQuery) {
    clauses.push(`name contains '${escapeDriveQueryValue(trimmedQuery)}'`);
  } else if (parentFolderId) {
    clauses.push(`'${escapeDriveQueryValue(parentFolderId)}' in parents`);
  }

  switch (mimeTypeFilter) {
    case 'folders':
      clauses.push(`mimeType = '${GOOGLE_MIME_TYPES.folder}'`);
      break;
    case 'docs':
      clauses.push(`mimeType = '${GOOGLE_MIME_TYPES.doc}'`);
      break;
    case 'sheets':
      clauses.push(`mimeType = '${GOOGLE_MIME_TYPES.sheet}'`);
      break;
    case 'slides':
      clauses.push(`mimeType = '${GOOGLE_MIME_TYPES.slide}'`);
      break;
    case 'pdfs':
      clauses.push(`mimeType = 'application/pdf'`);
      break;
    default:
      break;
  }

  const params = new URLSearchParams({
    q: clauses.join(' and '),
    pageSize: String(Math.min(Math.max(pageSize, 1), 100)),
    orderBy: 'folder,modifiedTime desc',
    fields: 'nextPageToken,files(id,name,mimeType,webViewLink,iconLink,modifiedTime,size,parents)',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
  });

  if (pageToken) {
    params.set('pageToken', pageToken);
  }

  const res = await fetch(`${DRIVE_API_BASE}?${params.toString()}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!res.ok) {
    throw await parseDriveError(res);
  }

  const data = await res.json();
  const files = Array.isArray(data?.files) ? data.files.map(normalizeDriveItem) : [];
  return {
    files,
    nextPageToken: typeof data?.nextPageToken === 'string' ? data.nextPageToken : undefined,
  };
}

/**
 * Creates a real Google Doc, Google Sheet, Google Slide, or Google Drive Folder in the user's Drive.
 */
export async function createDriveWorkspaceItem(
  accessToken: string,
  params: {
    name: string;
    kind: WorkspaceCreateKind;
    parentDriveFolderId?: string;
  }
): Promise<GoogleDriveItem> {
  const cleanName = params.name.trim();
  if (!cleanName) {
    throw new Error('Please enter a name for the new Google Workspace item.');
  }

  const mimeType = GOOGLE_MIME_TYPES[params.kind];
  const metadata: Record<string, unknown> = {
    name: cleanName,
    mimeType,
  };

  if (params.parentDriveFolderId && params.parentDriveFolderId.trim()) {
    metadata.parents = [params.parentDriveFolderId.trim()];
  }

  const queryParams = new URLSearchParams({
    fields: 'id,name,mimeType,webViewLink,iconLink,modifiedTime,size,parents',
    supportsAllDrives: 'true',
  });

  const res = await fetch(`${DRIVE_API_BASE}?${queryParams.toString()}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(metadata),
  });

  if (!res.ok) {
    throw await parseDriveError(res);
  }

  const data = await res.json();
  return normalizeDriveItem(data);
}

const DRIVE_UPLOAD_API_BASE = 'https://www.googleapis.com/upload/drive/v3/files';

/**
 * Uploads a real local file (PDF, XLSX, JPG, EML, DOCX, etc.) directly to the user's Google Drive
 * using multipart/related upload with the drive.file scope.
 */
export async function uploadDriveFile(
  accessToken: string,
  params: {
    file: File;
    name: string;
    parentDriveFolderId?: string;
  }
): Promise<GoogleDriveItem> {
  const cleanName = params.name.trim() || params.file.name;
  const mimeType = params.file.type || 'application/octet-stream';

  const metadata: Record<string, unknown> = {
    name: cleanName,
    mimeType,
  };

  if (params.parentDriveFolderId && params.parentDriveFolderId.trim()) {
    metadata.parents = [params.parentDriveFolderId.trim()];
  }

  const boundary = `ogeemo_drive_boundary_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const metadataPart =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${mimeType}\r\n\r\n`;
  const closingPart = `\r\n--${boundary}--`;

  const body = new Blob([metadataPart, params.file, closingPart], {
    type: `multipart/related; boundary=${boundary}`,
  });

  const queryParams = new URLSearchParams({
    uploadType: 'multipart',
    fields: 'id,name,mimeType,webViewLink,iconLink,modifiedTime,size,parents',
    supportsAllDrives: 'true',
  });

  const res = await fetch(`${DRIVE_UPLOAD_API_BASE}?${queryParams.toString()}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
  });

  if (!res.ok) {
    throw await parseDriveError(res);
  }

  const data = await res.json();
  return normalizeDriveItem(data);
}

/**
 * Fetches live metadata for a specific Google Drive file or folder.
 */
export async function getDriveItemMetadata(
  accessToken: string,
  fileId: string
): Promise<GoogleDriveItem> {
  const queryParams = new URLSearchParams({
    fields: 'id,name,mimeType,webViewLink,iconLink,modifiedTime,size,parents,trashed',
    supportsAllDrives: 'true',
  });

  const res = await fetch(`${DRIVE_API_BASE}/${encodeURIComponent(fileId)}?${queryParams.toString()}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!res.ok) {
    throw await parseDriveError(res);
  }

  const data = await res.json();
  return normalizeDriveItem(data);
}

/**
 * Renames a Google Drive file/folder created or opened with this app.
 * Call ONLY after explicit user confirmation in the UI.
 */
export async function renameDriveItem(
  accessToken: string,
  fileId: string,
  newName: string
): Promise<GoogleDriveItem> {
  const cleanName = newName.trim();
  if (!cleanName) {
    throw new Error('File name cannot be empty.');
  }

  const queryParams = new URLSearchParams({
    fields: 'id,name,mimeType,webViewLink,iconLink,modifiedTime,size,parents',
    supportsAllDrives: 'true',
  });

  const res = await fetch(`${DRIVE_API_BASE}/${encodeURIComponent(fileId)}?${queryParams.toString()}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ name: cleanName }),
  });

  if (!res.ok) {
    throw await parseDriveError(res);
  }

  const data = await res.json();
  return normalizeDriveItem(data);
}

/**
 * Moves an app-created Google Drive file to the user's Google Drive Trash.
 * Call ONLY after explicit user confirmation in the UI.
 */
export async function trashDriveItem(accessToken: string, fileId: string): Promise<void> {
  const queryParams = new URLSearchParams({
    supportsAllDrives: 'true',
  });

  const res = await fetch(`${DRIVE_API_BASE}/${encodeURIComponent(fileId)}?${queryParams.toString()}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ trashed: true }),
  });

  if (!res.ok) {
    throw await parseDriveError(res);
  }
}

/**
 * Extracts a Google Drive folder ID from standard Drive folder URLs.
 */
export function extractDriveFolderIdFromUrl(url?: string | null): string | null {
  if (!url) return null;
  const folderMatch = url.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (folderMatch?.[1]) return folderMatch[1];
  try {
    const parsed = new URL(url);
    const idParam = parsed.searchParams.get('id');
    if (idParam && /^[a-zA-Z0-9_-]+$/.test(idParam) && parsed.hostname.includes('google.com')) {
      return idParam;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Extracts a Google Drive/Docs/Sheets/Slides file ID from standard Google Workspace URLs.
 */
export function extractDriveFileIdFromUrl(url?: string | null): string | null {
  if (!url) return null;
  const match = url.match(/\/(?:d|folders)\/([a-zA-Z0-9_-]+)/);
  if (match?.[1]) return match[1];
  try {
    const parsed = new URL(url);
    const idParam = parsed.searchParams.get('id');
    if (idParam && /^[a-zA-Z0-9_-]+$/.test(idParam) && parsed.hostname.includes('google.com')) {
      return idParam;
    }
  } catch {
    return null;
  }
  return null;
}

export function getDriveFileCategory(mimeTypeOrType?: string | null, url?: string | null): DriveFileCategory {
  const lower = (mimeTypeOrType || '').toLowerCase();
  const lowerUrl = (url || '').toLowerCase();

  if (lower === GOOGLE_MIME_TYPES.folder || lowerUrl.includes('drive.google.com/drive/folders/')) {
    return 'folder';
  }
  if (lower === GOOGLE_MIME_TYPES.doc || lowerUrl.includes('docs.google.com/document')) {
    return 'doc';
  }
  if (lower === GOOGLE_MIME_TYPES.sheet || lowerUrl.includes('docs.google.com/spreadsheets')) {
    return 'sheet';
  }
  if (lower === GOOGLE_MIME_TYPES.slide || lowerUrl.includes('docs.google.com/presentation')) {
    return 'slide';
  }
  if (lower === 'application/pdf' || lower.endsWith('/pdf')) {
    return 'pdf';
  }
  if (lower.startsWith('image/')) {
    return 'image';
  }
  return 'other';
}

export function getDriveFileTypeLabel(mimeTypeOrType?: string | null, url?: string | null): string {
  const category = getDriveFileCategory(mimeTypeOrType, url);
  switch (category) {
    case 'doc':
      return 'Google Doc';
    case 'sheet':
      return 'Google Sheet';
    case 'slide':
      return 'Google Slide';
    case 'folder':
      return 'Google Folder';
    case 'pdf':
      return 'PDF';
    case 'image':
      return 'Image';
    default:
      return url ? 'Linked File' : 'Document';
  }
}

export function formatDriveFileSize(size?: string | number | null): string {
  const bytes = typeof size === 'string' ? Number(size) : typeof size === 'number' ? size : 0;
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}
