import { format } from 'date-fns';
import type { DocumentCategory, DocumentSource, FileItem } from '@/data/files';
import { isArchiveFileName } from '@/lib/task-restore';

export const DOCUMENT_CATEGORIES: DocumentCategory[] = [
  'Invoice',
  'Receipt',
  'Contract',
  'Quote',
  'Estimate',
  'Work Order',
  'Photo',
  'Email',
  'Report',
  'Document',
  'Spreadsheet',
  'Presentation',
  'Archive',
  'Other',
];

export type FileTypeBucket =
  | 'PDF'
  | 'Document'
  | 'Spreadsheet'
  | 'Presentation'
  | 'Image'
  | 'Email'
  | 'Other';

export const FILE_TYPE_BUCKETS: FileTypeBucket[] = [
  'PDF',
  'Document',
  'Spreadsheet',
  'Presentation',
  'Image',
  'Email',
  'Other',
];

export function getUserInitials(displayName?: string | null, email?: string | null): string {
  const cleanName = (displayName || '').trim();
  if (cleanName) {
    const parts = cleanName.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    }
    return cleanName.slice(0, 2).toUpperCase();
  }
  const cleanEmail = (email || '').trim();
  if (cleanEmail) {
    const local = cleanEmail.split('@')[0] || '';
    const segments = local.split(/[._-]+/).filter(Boolean);
    if (segments.length >= 2) {
      return `${segments[0][0]}${segments[1][0]}`.toUpperCase();
    }
    return local.slice(0, 2).toUpperCase() || 'OG';
  }
  return 'OG';
}

export function normalizeVersion(version?: string | null): string {
  const raw = (version || '').trim();
  if (!raw) return 'v01';
  const match = raw.match(/v?(\d+)/i);
  if (!match) return raw;
  const num = Math.max(1, parseInt(match[1], 10));
  return `v${String(num).padStart(2, '0')}`;
}

export function incrementVersion(version?: string | null): string {
  const raw = (version || '').trim();
  const match = raw.match(/v?(\d+)/i);
  const next = match ? Math.max(1, parseInt(match[1], 10)) + 1 : 2;
  return `v${String(next).padStart(2, '0')}`;
}

export function formatStandardDocumentName(input: {
  date?: Date | null;
  relatedName?: string | null;
  title: string;
  initials?: string | null;
  version?: string | null;
  extension?: string | null;
}): string {
  const safeDate = input.date instanceof Date && !Number.isNaN(input.date.getTime()) ? input.date : new Date();
  const datePrefix = format(safeDate, 'yyyyMMdd');
  const related = (input.relatedName || '').trim();
  const title = (input.title || 'Untitled').trim();
  const initials = (input.initials || '').trim().toUpperCase();
  const ver = normalizeVersion(input.version);

  const head = related ? `${datePrefix} ${related}` : datePrefix;
  const segments = [head, title];
  if (initials) segments.push(initials);
  if (ver) segments.push(ver);

  const base = segments.join(' – ');
  const ext = (input.extension || '').trim().replace(/^\./, '').toLowerCase();
  if (!ext || base.toLowerCase().endsWith(`.${ext}`)) {
    return base;
  }
  return `${base}.${ext}`;
}

export function inferBadgeAndFileType(input: {
  name?: string;
  mimeType?: string;
  type?: string;
  driveLink?: string;
}): { badge: string; bucket: FileTypeBucket } {
  const mime = (input.mimeType || input.type || '').toLowerCase();
  const name = (input.name || '').toLowerCase();
  const url = (input.driveLink || '').toLowerCase();

  if (mime.includes('pdf') || name.endsWith('.pdf')) {
    return { badge: 'PDF', bucket: 'PDF' };
  }
  if (
    mime.includes('spreadsheet') ||
    mime.includes('excel') ||
    url.includes('/spreadsheets/') ||
    name.endsWith('.xlsx') ||
    name.endsWith('.xls') ||
    name.endsWith('.csv')
  ) {
    return {
      badge: name.endsWith('.csv') ? 'CSV' : mime.includes('google-apps.spreadsheet') || url.includes('/spreadsheets/') ? 'SHEET' : 'XLSX',
      bucket: 'Spreadsheet',
    };
  }
  if (
    mime.includes('presentation') ||
    mime.includes('powerpoint') ||
    url.includes('/presentation/') ||
    name.endsWith('.pptx') ||
    name.endsWith('.ppt')
  ) {
    return {
      badge: mime.includes('google-apps.presentation') || url.includes('/presentation/') ? 'SLIDE' : 'PPTX',
      bucket: 'Presentation',
    };
  }
  if (
    mime.includes('document') ||
    mime.includes('word') ||
    url.includes('/document/') ||
    name.endsWith('.docx') ||
    name.endsWith('.doc') ||
    name.endsWith('.txt')
  ) {
    return {
      badge: name.endsWith('.txt') ? 'TXT' : 'DOC',
      bucket: 'Document',
    };
  }
  if (
    mime.startsWith('image/') ||
    /\.(jpg|jpeg|png|webp|gif|heic)$/i.test(name)
  ) {
    const ext = name.match(/\.(jpg|jpeg|png|webp|gif|heic)$/i)?.[1]?.toUpperCase() || 'IMG';
    return { badge: ext === 'JPEG' ? 'JPG' : ext, bucket: 'Image' };
  }
  if (
    mime.includes('message/rfc822') ||
    name.endsWith('.eml') ||
    name.endsWith('.msg')
  ) {
    return { badge: 'EML', bucket: 'Email' };
  }
  if (name.endsWith('.json') || isArchiveFileName(input.name)) {
    return { badge: 'ARC', bucket: 'Other' };
  }
  if (url.includes('drive.google.com')) {
    return { badge: 'DRIVE', bucket: 'Other' };
  }
  return { badge: 'FILE', bucket: 'Other' };
}

export function inferDocumentCategory(file: FileItem): DocumentCategory {
  if (file.category) return file.category;
  const text = `${file.displayTitle || ''} ${file.name || ''}`.toLowerCase();
  if (isArchiveFileName(file.name)) return 'Archive';
  if (text.includes('invoice')) return 'Invoice';
  if (text.includes('receipt')) return 'Receipt';
  if (text.includes('quote') || text.includes('proposal')) return 'Quote';
  if (text.includes('estimate')) return 'Estimate';
  if (text.includes('contract') || text.includes('agreement') || text.includes('engagement')) return 'Contract';
  if (text.includes('work order')) return 'Work Order';
  if (text.includes('report') || text.includes('time log') || text.includes('summary')) return 'Report';

  const { bucket } = inferBadgeAndFileType(file);
  if (bucket === 'Image') return 'Photo';
  if (bucket === 'Email') return 'Email';
  if (bucket === 'Spreadsheet') return 'Spreadsheet';
  if (bucket === 'Presentation') return 'Presentation';
  return 'Document';
}

export function inferDocumentSource(file: FileItem): DocumentSource {
  if (file.source) return file.source;
  const link = (file.driveLink || '').toLowerCase();
  if (file.googleFileId || link.includes('google.com')) return 'google_drive';
  if (file.storagePath && file.storagePath.trim()) return 'uploaded';
  return 'linked';
}

export function getSourceDisplayLabel(source: DocumentSource): string {
  switch (source) {
    case 'generated':
      return 'Generated';
    case 'google_drive':
      return 'Google Drive';
    case 'uploaded':
      return 'Uploaded';
    case 'linked':
      return 'Linked';
  }
}

export function isStandardizedArchiveName(name: string): boolean {
  return /^\d{8}\s+.+–.+/.test(name.trim());
}
