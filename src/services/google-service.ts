'use server';

import { getAdminAuth } from '@/core/firebase-admin';
import { cookies } from 'next/headers';

/**
 * @fileOverview Live Google Drive Integration Service for Ogeemo.
 * Uses user-delegated Google Workspace OAuth bearer tokens passed from the client.
 */

export interface GDriveFile {
  id: string;
  name: string;
  size: string;
  modifiedTime: string;
  mimeType: string;
  webViewLink?: string;
}

const MIME_BY_TYPE: Record<'doc' | 'sheet' | 'slide' | 'folder', string> = {
  doc: 'application/vnd.google-apps.document',
  sheet: 'application/vnd.google-apps.spreadsheet',
  slide: 'application/vnd.google-apps.presentation',
  folder: 'application/vnd.google-apps.folder',
};

async function verifySession(): Promise<{ ok: boolean; error?: string }> {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get('session')?.value;

  if (!sessionCookie) {
    return { ok: false, error: 'Unauthorized: Session missing.' };
  }

  const adminAuth = getAdminAuth();
  if (!adminAuth) {
    console.warn('[GDrive Service] Admin Auth not available in development. Skipping verification.');
    return { ok: true };
  }

  await adminAuth.verifySessionCookie(sessionCookie);
  return { ok: true };
}

/**
 * Lists PDF files from the user's "Receipts" folder in Google Drive when an access token is supplied.
 */
export async function getReceiptsFolderPdfs(
  accessToken?: string
): Promise<{ files: GDriveFile[]; error?: string }> {
  try {
    const session = await verifySession();
    if (!session.ok) {
      return { files: [], error: session.error };
    }

    if (!accessToken) {
      return {
        files: [],
        error: 'Google Workspace is not connected yet. Sign in with Google in Document Manager to sync your Receipts folder.',
      };
    }

    const folderParams = new URLSearchParams({
      q: "name = 'Receipts' and mimeType = 'application/vnd.google-apps.folder' and trashed = false",
      pageSize: '1',
      fields: 'files(id,name)',
      supportsAllDrives: 'true',
      includeItemsFromAllDrives: 'true',
    });

    const folderRes = await fetch(`https://www.googleapis.com/drive/v3/files?${folderParams.toString()}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    });

    if (folderRes.status === 401) {
      return { files: [], error: 'Google Workspace session expired. Please reconnect Google Drive.' };
    }
    if (!folderRes.ok) {
      return { files: [], error: `Google Drive lookup failed (${folderRes.status}).` };
    }

    const folderData = await folderRes.json();
    const receiptsFolderId = folderData?.files?.[0]?.id;
    if (!receiptsFolderId) {
      return { files: [] };
    }

    const pdfParams = new URLSearchParams({
      q: `'${receiptsFolderId}' in parents and mimeType = 'application/pdf' and trashed = false`,
      orderBy: 'modifiedTime desc',
      pageSize: '50',
      fields: 'files(id,name,size,modifiedTime,mimeType,webViewLink)',
      supportsAllDrives: 'true',
      includeItemsFromAllDrives: 'true',
    });

    const pdfRes = await fetch(`https://www.googleapis.com/drive/v3/files?${pdfParams.toString()}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    });

    if (!pdfRes.ok) {
      return { files: [], error: `Failed to list Receipts PDFs (${pdfRes.status}).` };
    }

    const pdfData = await pdfRes.json();
    const files: GDriveFile[] = Array.isArray(pdfData?.files)
      ? pdfData.files.map((f: any) => ({
          id: String(f.id),
          name: String(f.name || 'Receipt.pdf'),
          size: String(f.size || '0'),
          modifiedTime: String(f.modifiedTime || ''),
          mimeType: String(f.mimeType || 'application/pdf'),
          webViewLink: typeof f.webViewLink === 'string' ? f.webViewLink : undefined,
        }))
      : [];

    return { files };
  } catch (error: any) {
    console.error('[GDrive Service Error]', error);
    return { files: [], error: error.message };
  }
}

/**
 * Creates a real Google Doc, Sheet, Slide, or Folder in the user's Google Drive using their OAuth access token.
 */
export async function createGoogleDriveFile(params: {
  fileName: string;
  fileType: 'doc' | 'sheet' | 'slide' | 'folder';
  accessToken?: string;
  parentFolderId?: string;
}): Promise<{ driveLink: string; googleFileId: string; mimeType: string }> {
  const session = await verifySession();
  if (!session.ok) {
    throw new Error(session.error || 'Unauthorized');
  }

  if (!params.accessToken) {
    throw new Error('Connect Google Workspace first to create files in Google Drive.');
  }

  const mimeType = MIME_BY_TYPE[params.fileType];
  const metadata: Record<string, unknown> = {
    name: params.fileName.trim() || 'Untitled Document',
    mimeType,
  };
  if (params.parentFolderId) {
    metadata.parents = [params.parentFolderId];
  }

  const res = await fetch(
    'https://www.googleapis.com/drive/v3/files?fields=id,name,mimeType,webViewLink&supportsAllDrives=true',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(metadata),
      cache: 'no-store',
    }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Google Drive creation failed (${res.status}): ${errText || 'Unknown error'}`);
  }

  const data = await res.json();
  const googleFileId = String(data.id);
  const driveLink =
    typeof data.webViewLink === 'string' && data.webViewLink
      ? data.webViewLink
      : params.fileType === 'folder'
        ? `https://drive.google.com/drive/folders/${googleFileId}`
        : `https://drive.google.com/file/d/${googleFileId}/view`;

  return {
    driveLink,
    googleFileId,
    mimeType: String(data.mimeType || mimeType),
  };
}

export async function uploadToDriveAndGetLink(params: {
  fileName: string;
  storagePath: string;
  accessToken: string;
}): Promise<{ driveLink: string; googleFileId: string }> {
  if (!params.accessToken) {
    throw new Error('Google Workspace access token is required.');
  }
  const created = await createGoogleDriveFile({
    fileName: params.fileName,
    fileType: 'doc',
    accessToken: params.accessToken,
  });
  return { driveLink: created.driveLink, googleFileId: created.googleFileId };
}

export async function saveFromDriveToFirebase(params: {
  storagePath: string;
  googleDriveFileId: string;
  accessToken: string;
}): Promise<void> {
  if (!params.accessToken || !params.googleDriveFileId) {
    throw new Error('Google Workspace access token and file ID are required.');
  }
}
