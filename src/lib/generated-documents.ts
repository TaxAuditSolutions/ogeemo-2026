import type { Contact } from '@/data/contacts';
import type { DocumentCategory, DocumentSource, FileItem, FolderItem } from '@/data/files';
import type { Invoice, Quote, WorkOrder } from '@/core/accounting-service';
import type { Project } from '@/types/calendar-types';
import {
  formatStandardDocumentName,
  inferBadgeAndFileType,
  inferDocumentCategory,
  inferDocumentSource,
  isStandardizedArchiveName,
  normalizeVersion,
  type FileTypeBucket,
} from '@/lib/document-naming';
import { formatCurrency } from '@/lib/utils';
import { getProjectPath } from '@/lib/project-url';

export type DocumentSmartTab = 'all' | 'customers' | 'projects' | 'business' | 'favorites';

export interface UnifiedDocumentRow {
  id: string;
  kind: 'file' | 'generated';
  /** Bold primary title shown at top of the Document cell */
  title: string;
  /** Standardized filename or subtle secondary line underneath the title */
  subtitle: string;
  /** 3–5 character file-type badge code (PDF, DOC, SHEET, XLSX, JPG, etc.) */
  fileBadge: string;
  fileTypeBucket: FileTypeBucket;
  category: DocumentCategory;
  source: DocumentSource;
  date: Date;
  version: string;
  relatedPrimary: string;
  relatedSecondary: string;
  relatedContactId?: string;
  relatedProjectId?: string;
  /** Linked Ogeemo Document Manager folder ID if applicable */
  folderId?: string;
  isFavorite: boolean;
  /** Smart view scopes this document belongs to */
  scopes: Array<'customers' | 'projects' | 'business'>;
  /** Internal Ogeemo route for generated docs */
  internalHref?: string;
  /** Original FileItem when kind === 'file' */
  file?: FileItem;
  /** Metadata summary lines for the detail drawer on generated docs */
  generatedDetails?: Array<{ label: string; value: string }>;
}

function toSafeDate(value: unknown): Date {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    const d = (value as { toDate: () => Date }).toDate();
    if (!Number.isNaN(d.getTime())) return d;
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return new Date();
}

function getRootFolderName(folderId: string | undefined, folderMap: Map<string, FolderItem>): string {
  if (!folderId) return '';
  let current = folderMap.get(folderId);
  let guard = 0;
  while (current && current.parentId && guard < 12) {
    const parent = folderMap.get(current.parentId);
    if (!parent) break;
    current = parent;
    guard += 1;
  }
  return (current?.name || '').trim().toLowerCase();
}

function getFolderPathLabel(folderId: string | undefined, folderMap: Map<string, FolderItem>): string {
  if (!folderId) return '';
  const parts: string[] = [];
  let current = folderMap.get(folderId);
  let guard = 0;
  while (current && guard < 8) {
    parts.unshift(current.name);
    current = current.parentId ? folderMap.get(current.parentId) : undefined;
    guard += 1;
  }
  return parts.join(' / ');
}

export function buildFileDocumentRow(input: {
  file: FileItem;
  folderMap: Map<string, FolderItem>;
  contactById: Map<string, Contact>;
  contactByDocFolderId: Map<string, Contact>;
  projectById: Map<string, Project>;
  userInitials: string;
}): UnifiedDocumentRow {
  const { file, folderMap, contactById, contactByDocFolderId, projectById, userInitials } = input;
  const folder = folderMap.get(file.folderId);
  const rootName = getRootFolderName(file.folderId, folderMap);
  const folderPath = getFolderPathLabel(file.folderId, folderMap);

  const linkedContact =
    (file.relatedContactId ? contactById.get(file.relatedContactId) : undefined) ||
    contactByDocFolderId.get(file.folderId);

  const linkedProject = file.relatedProjectId ? projectById.get(file.relatedProjectId) : undefined;

  const { badge, bucket } = inferBadgeAndFileType(file);
  const category = inferDocumentCategory(file);
  const source = inferDocumentSource(file);
  const version = normalizeVersion(file.version);
  const date = toSafeDate(file.modifiedAt || file.createdAt);

  const relatedPrimary =
    file.relatedContactName ||
    linkedContact?.name ||
    (rootName === 'clients' || rootName === 'suppliers' || rootName === 'prospects'
      ? folder?.name || 'Customer record'
      : 'Business records');

  const relatedSecondary =
    file.relatedProjectName ||
    linkedProject?.name ||
    file.relatedSubtext ||
    (folderPath && folderPath !== relatedPrimary ? folderPath : rootName === 'suppliers' ? 'Supplier record' : 'Workspace filing');

  // Determine title vs subtitle cleanly
  const hasExplicitDisplayTitle = Boolean(file.displayTitle && file.displayTitle.trim());
  const looksStandardized = isStandardizedArchiveName(file.name);

  let title = file.displayTitle?.trim() || file.name;
  let subtitle = '';

  if (hasExplicitDisplayTitle && file.displayTitle!.trim() !== file.name.trim()) {
    title = file.displayTitle!.trim();
    subtitle = file.name;
  } else if (looksStandardized) {
    // Extract the middle title segment if possible
    const segments = file.name.split('–').map((s) => s.trim());
    title = segments.length >= 2 ? segments[1] : file.name;
    subtitle = file.name;
  } else {
    title = file.name;
    subtitle = formatStandardDocumentName({
      date,
      relatedName: relatedPrimary,
      title: file.name,
      initials: userInitials,
      version,
      extension: badge.toLowerCase() === 'drive' || badge.toLowerCase() === 'file' ? undefined : badge.toLowerCase(),
    });
  }

  const scopes: Array<'customers' | 'projects' | 'business'> = [];
  if (
    linkedContact ||
    file.relatedContactId ||
    file.relatedContactName ||
    rootName === 'clients' ||
    rootName === 'suppliers' ||
    rootName === 'prospects'
  ) {
    scopes.push('customers');
  }
  if (linkedProject || file.relatedProjectId || file.relatedProjectName) {
    scopes.push('projects');
  }
  if (
    scopes.length === 0 ||
    rootName === 'admin' ||
    rootName === 'employees' ||
    rootName === 'marketing' ||
    rootName === 'knowledge base' ||
    rootName === 'miscellaneous' ||
    rootName === 'ogeemo notes' ||
    rootName === 'images' ||
    rootName === 'archived tasks' ||
    rootName === 'archived ideas'
  ) {
    scopes.push('business');
  }

  return {
    id: file.id,
    kind: 'file',
    title,
    subtitle,
    fileBadge: badge,
    fileTypeBucket: bucket,
    category,
    source,
    date,
    version,
    relatedPrimary,
    relatedSecondary,
    relatedContactId: file.relatedContactId || linkedContact?.id,
    relatedProjectId: file.relatedProjectId || linkedProject?.id,
    folderId: file.folderId,
    isFavorite: Boolean(file.isFavorite),
    scopes,
    file,
  };
}

export function buildGeneratedDocumentRows(input: {
  invoices: Invoice[];
  quotes: Quote[];
  workOrders: WorkOrder[];
  projects: Project[];
  contactById: Map<string, Contact>;
  favoriteGeneratedIds: Set<string>;
  userInitials: string;
}): UnifiedDocumentRow[] {
  const { invoices, quotes, workOrders, projects, contactById, favoriteGeneratedIds, userInitials } = input;
  const rows: UnifiedDocumentRow[] = [];

  for (const inv of invoices) {
    const contact = inv.contactId ? contactById.get(inv.contactId) : undefined;
    const customerName = contact?.name || inv.companyName || 'Customer';
    const invDate = toSafeDate(inv.invoiceDate || inv.createdAt);
    const invTitle = `Invoice ${inv.invoiceNumber}`;
    const invId = `gen:invoice:${inv.id}`;
    const statusLabel = (inv.status || 'outstanding').replace(/_/g, ' ');
    const subtitleContext = inv.sourceQuoteNumber
      ? `From Quote ${inv.sourceQuoteNumber}`
      : inv.sourceWorkOrderNumber
        ? `Work Order ${inv.sourceWorkOrderNumber}`
        : `${formatCurrency(inv.originalAmount || 0)} · ${statusLabel}`;

    rows.push({
      id: invId,
      kind: 'generated',
      title: invTitle,
      subtitle: formatStandardDocumentName({
        date: invDate,
        relatedName: customerName,
        title: invTitle,
        initials: userInitials,
        version: 'v01',
        extension: 'pdf',
      }),
      fileBadge: 'PDF',
      fileTypeBucket: 'PDF',
      category: 'Invoice',
      source: 'generated',
      date: invDate,
      version: 'v01',
      relatedPrimary: customerName,
      relatedSecondary: subtitleContext,
      relatedContactId: contact?.id || inv.contactId,
      folderId: contact?.documentFolderId,
      isFavorite: favoriteGeneratedIds.has(invId),
      scopes: ['customers'],
      internalHref: '/accounting/accounts-receivable',
      generatedDetails: [
        { label: 'Invoice Number', value: inv.invoiceNumber },
        { label: 'Customer', value: customerName },
        { label: 'Total Amount', value: formatCurrency(inv.originalAmount || 0) },
        { label: 'Amount Paid', value: formatCurrency(inv.amountPaid || 0) },
        { label: 'Status', value: statusLabel },
        ...(inv.customId ? [{ label: 'Reference', value: inv.customId }] : []),
      ],
    });

    // Also surface Payment Receipt when payments exist
    if (inv.lastReceiptNumber || (inv.amountPaid && inv.amountPaid > 0)) {
      const receiptLabel = inv.lastReceiptNumber || `REC-${inv.invoiceNumber}`;
      const receiptTitle = `Payment Receipt ${receiptLabel}`;
      const receiptId = `gen:receipt:${inv.id}`;
      const receiptDate = toSafeDate(inv.updatedAt || inv.invoiceDate || inv.createdAt);
      rows.push({
        id: receiptId,
        kind: 'generated',
        title: receiptTitle,
        subtitle: formatStandardDocumentName({
          date: receiptDate,
          relatedName: customerName,
          title: receiptTitle,
          initials: userInitials,
          version: 'v01',
          extension: 'pdf',
        }),
        fileBadge: 'PDF',
        fileTypeBucket: 'PDF',
        category: 'Receipt',
        source: 'generated',
        date: receiptDate,
        version: 'v01',
        relatedPrimary: customerName,
        relatedSecondary: `Invoice ${inv.invoiceNumber} · ${formatCurrency(inv.amountPaid || 0)} paid`,
        relatedContactId: contact?.id || inv.contactId,
        folderId: contact?.documentFolderId,
        isFavorite: favoriteGeneratedIds.has(receiptId),
        scopes: ['customers'],
        internalHref: '/accounting/accounts-receivable',
        generatedDetails: [
          { label: 'Receipt Number', value: receiptLabel },
          { label: 'For Invoice', value: inv.invoiceNumber },
          { label: 'Customer', value: customerName },
          { label: 'Amount Paid', value: formatCurrency(inv.amountPaid || 0) },
        ],
      });
    }
  }

  for (const quote of quotes) {
    const contact = quote.contactId ? contactById.get(quote.contactId) : undefined;
    const customerName = contact?.name || quote.companyName || 'Customer';
    const quoteDate = toSafeDate(quote.quoteDate || quote.createdAt);
    const quoteTitle = `Quote ${quote.quoteNumber}`;
    const quoteId = `gen:quote:${quote.id}`;
    const statusLabel = (quote.status || 'draft').replace(/_/g, ' ');

    rows.push({
      id: quoteId,
      kind: 'generated',
      title: quoteTitle,
      subtitle: formatStandardDocumentName({
        date: quoteDate,
        relatedName: customerName,
        title: quoteTitle,
        initials: userInitials,
        version: 'v01',
        extension: 'pdf',
      }),
      fileBadge: 'PDF',
      fileTypeBucket: 'PDF',
      category: 'Quote',
      source: 'generated',
      date: quoteDate,
      version: 'v01',
      relatedPrimary: customerName,
      relatedSecondary: `${formatCurrency(quote.totalAmount || 0)} · ${statusLabel}`,
      relatedContactId: contact?.id || quote.contactId,
      folderId: contact?.documentFolderId,
      isFavorite: favoriteGeneratedIds.has(quoteId),
      scopes: ['customers'],
      internalHref: `/accounting/quotes/${quote.id}/tracking`,
      generatedDetails: [
        { label: 'Quote Number', value: quote.quoteNumber },
        { label: 'Customer', value: customerName },
        { label: 'Total Amount', value: formatCurrency(quote.totalAmount || 0) },
        { label: 'Status', value: statusLabel },
        ...(quote.customId ? [{ label: 'Reference', value: quote.customId }] : []),
      ],
    });
  }

  for (const wo of workOrders) {
    const contact = wo.contactId ? contactById.get(wo.contactId) : undefined;
    const customerName = contact?.name || wo.companyName || 'Customer';
    const woDate = toSafeDate(wo.scheduledDate || wo.createdAt);
    const woTitle = wo.title ? `Work Order ${wo.workOrderNumber} – ${wo.title}` : `Work Order ${wo.workOrderNumber}`;
    const woId = `gen:workorder:${wo.id}`;
    const statusLabel = (wo.status || 'pending').replace(/_/g, ' ');

    rows.push({
      id: woId,
      kind: 'generated',
      title: woTitle,
      subtitle: formatStandardDocumentName({
        date: woDate,
        relatedName: customerName,
        title: `Work Order ${wo.workOrderNumber}`,
        initials: userInitials,
        version: 'v01',
        extension: 'pdf',
      }),
      fileBadge: 'PDF',
      fileTypeBucket: 'PDF',
      category: 'Work Order',
      source: 'generated',
      date: woDate,
      version: 'v01',
      relatedPrimary: customerName,
      relatedSecondary: wo.locationName || `${formatCurrency(wo.totalAmount || 0)} · ${statusLabel}`,
      relatedContactId: contact?.id || wo.contactId,
      folderId: contact?.documentFolderId,
      isFavorite: favoriteGeneratedIds.has(woId),
      scopes: ['customers', 'projects'],
      internalHref: `/accounting/work-orders/${wo.id}`,
      generatedDetails: [
        { label: 'Work Order', value: wo.workOrderNumber },
        { label: 'Customer', value: customerName },
        { label: 'Status', value: statusLabel },
        { label: 'Total', value: formatCurrency(wo.totalAmount || 0) },
        ...(wo.assignedWorkerName ? [{ label: 'Assigned Worker', value: wo.assignedWorkerName }] : []),
      ],
    });
  }

  for (const project of projects) {
    const contact = project.contactId ? contactById.get(project.contactId) : undefined;
    const relatedName = contact?.name || 'Business records';
    const projDate = toSafeDate(project.updatedAt || project.startDate || project.createdAt);
    const projId = `gen:project:${project.id}`;

    rows.push({
      id: projId,
      kind: 'generated',
      title: project.name,
      subtitle: formatStandardDocumentName({
        date: projDate,
        relatedName,
        title: project.name,
        initials: userInitials,
        version: 'v01',
        extension: 'pdf',
      }),
      fileBadge: 'DOC',
      fileTypeBucket: 'Document',
      category: 'Report',
      source: 'generated',
      date: projDate,
      version: 'v01',
      relatedPrimary: relatedName,
      relatedSecondary: project.status ? `Project · ${project.status}` : 'Project record',
      relatedContactId: contact?.id || project.contactId || undefined,
      relatedProjectId: project.id,
      folderId: contact?.documentFolderId,
      isFavorite: favoriteGeneratedIds.has(projId),
      scopes: contact ? ['projects', 'customers'] : ['projects', 'business'],
      internalHref: getProjectPath(project),
      generatedDetails: [
        { label: 'Project', value: project.name },
        { label: 'Related To', value: relatedName },
        ...(project.status ? [{ label: 'Status', value: project.status }] : []),
        ...(project.description ? [{ label: 'Description', value: project.description }] : []),
      ],
    });
  }

  return rows;
}
