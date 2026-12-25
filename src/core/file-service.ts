
'use client';

import {
    getFirestore,
    collection,
    getDocs,
    doc,
    addDoc,
    updateDoc,
    deleteDoc,
    query,
    where,
    writeBatch,
    Timestamp,
    getDoc,
    setDoc,
    deleteField,
} from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { getFirebaseServices } from '@/firebase';
import type { FileItem as FileItemType, FolderItem } from '@/data/files';
import { findOrCreateFileFolder as findOrCreateGenericFolder } from '@/core/file-manager-folders';
import { fetchFileContent } from '@/app/actions/file-actions';
import { chunkItems } from '@/lib/contact-merge';
import { checkOptionalDriveLink } from '@/lib/drive-links';
import { checkFileName, cleanName, fileMoveProblem } from '@/lib/document-folder-rules';

const FILES_COLLECTION = 'files';
const FOLDERS_COLLECTION = 'fileManagerFolders';

function getDb() {
    const { db } = getFirebaseServices();
    return db;
}

function getFunctionsService() {
    const { functions } = getFirebaseServices();
    return functions;
}

function getCurrentAuthContext() {
    const { auth } = getFirebaseServices();
    const currentUser = auth.currentUser;

    if (!currentUser) {
        throw new Error('User must be logged in.');
    }

    return currentUser;
}

async function getCurrentOrgId(): Promise<string> {
    const currentUser = getCurrentAuthContext();
    let tokenResult;
    try {
        tokenResult = await currentUser.getIdTokenResult();
    } catch (error) {
        console.warn('File service: unable to read auth claims; falling back to user profile org lookup.', error);
    }

    const claimedOrgId = tokenResult?.claims?.orgId;

    if (typeof claimedOrgId === 'string' && claimedOrgId.trim()) {
        return claimedOrgId;
    }

    const db = getDb();
    const userProfileRef = doc(db, 'users', currentUser.uid);
    const userProfileSnap = await getDoc(userProfileRef);
    const profileOrgId = userProfileSnap.data()?.orgId;

    if (typeof profileOrgId === 'string' && profileOrgId.trim()) {
        return profileOrgId;
    }

    throw new Error('Authenticated user is missing an orgId claim and profile orgId.');
}

function toDate(value: unknown): Date | undefined {
    if (value instanceof Date) return value;
    if (value && typeof value === 'object' && 'toDate' in value && typeof (value as Timestamp).toDate === 'function') {
        return (value as Timestamp).toDate();
    }
    return undefined;
}

// Re-export FileItem type so it can be used by consumers
export type FileItem = FileItemType;

const docToFile = (doc: any): FileItem => ({
    id: doc.id,
    ...doc.data(),
    createdAt: toDate(doc.data().createdAt) ?? doc.data().createdAt,
    updatedAt: toDate(doc.data().updatedAt) ?? doc.data().updatedAt,
    modifiedAt: (doc.data().modifiedAt as Timestamp)?.toDate() || new Date(),
} as FileItem);

const generateKeywords = (name: string): string[] => {
    const keywords = new Set<string>();
    const lowerCaseName = name.toLowerCase();
    keywords.add(lowerCaseName);
    lowerCaseName.split(/[\s-._]+/).forEach(part => {
        if (part) keywords.add(part);
    });
    return Array.from(keywords);
};


// --- File functions ---
export async function getFiles(userId?: string): Promise<FileItem[]> {
    const db = getDb();
    const orgId = await getCurrentOrgId();
    const q = query(collection(db, FILES_COLLECTION), where("orgId", "==", orgId));
    const snapshot = await getDocs(q);
    return snapshot.docs.map(docToFile);
}

export async function getFileById(fileId: string): Promise<FileItem | null> {
    const db = getDb();
    const orgId = await getCurrentOrgId();
    const fileRef = doc(db, FILES_COLLECTION, fileId);
    const fileSnap = await getDoc(fileRef);
    if (!fileSnap.exists()) {
        return null;
    }
    if (fileSnap.data()?.orgId !== orgId) {
        return null;
    }
    const fileData = docToFile(fileSnap);

    // Server action handles content fetching securely
    const { content, error } = await fetchFileContent(fileId);
    if (error) {
        console.warn(`Could not fetch content for file ${fileId}: ${error}`);
        return fileData; // Return metadata even if content fails
    }

    return { ...fileData, content };
}


export async function getFilesForFolder(userId: string, folderId: string): Promise<FileItem[]> {
    const db = getDb();
    const orgId = await getCurrentOrgId();
    const q = query(collection(db, FILES_COLLECTION), where("orgId", "==", orgId), where("folderId", "==", folderId));
    const snapshot = await getDocs(q);
    return snapshot.docs.map(docToFile);
}

export async function addFileRecord(fileData: Omit<FileItem, 'id'>): Promise<FileItem> {
    const db = getDb();
    const orgId = await getCurrentOrgId();
    const currentUser = getCurrentAuthContext();
    const now = new Date();
    const nameProblem = checkFileName(fileData.name ?? '');
    if (nameProblem) throw new Error(nameProblem);
    const folderSnap = fileData.folderId ? await getDoc(doc(db, FOLDERS_COLLECTION, fileData.folderId)) : null;
    if (!folderSnap || !folderSnap.exists() || folderSnap.data()?.orgId !== orgId) throw new Error('Choose a folder that exists.');
    const link = checkOptionalDriveLink(fileData.driveLink);
    if (!link.ok) throw new Error(link.error);
    const name = cleanName(fileData.name);
    const {
        driveLink: _ignored,
        googleFileId,
        mimeType,
        displayTitle,
        category,
        source,
        relatedContactId,
        relatedContactName,
        relatedProjectId,
        relatedProjectName,
        relatedSubtext,
        version,
        isFavorite,
        notes,
        ...rest
    } = fileData;
    const cleanStr = (val: unknown): string | undefined =>
        typeof val === 'string' && val.trim() ? val.trim() : undefined;

    const cleanGoogleFileId = cleanStr(googleFileId);
    const cleanMimeType = cleanStr(mimeType);
    const cleanDisplayTitle = cleanStr(displayTitle);
    const cleanCategory = cleanStr(category) as FileItem['category'];
    const cleanSource = cleanStr(source) as FileItem['source'];
    const cleanRelatedContactId = cleanStr(relatedContactId);
    const cleanRelatedContactName = cleanStr(relatedContactName);
    const cleanRelatedProjectId = cleanStr(relatedProjectId);
    const cleanRelatedProjectName = cleanStr(relatedProjectName);
    const cleanRelatedSubtext = cleanStr(relatedSubtext);
    const cleanVersion = cleanStr(version);
    const cleanNotes = cleanStr(notes);

    const keywordSource = [name, cleanDisplayTitle, cleanRelatedContactName, cleanRelatedProjectName, cleanCategory]
        .filter(Boolean)
        .join(' ');

    const dataWithKeywords = {
        ...rest,
        name,
        ...(link.href ? { driveLink: link.href } : {}),
        ...(cleanGoogleFileId ? { googleFileId: cleanGoogleFileId } : {}),
        ...(cleanMimeType ? { mimeType: cleanMimeType } : {}),
        ...(cleanDisplayTitle ? { displayTitle: cleanDisplayTitle } : {}),
        ...(cleanCategory ? { category: cleanCategory } : {}),
        ...(cleanSource ? { source: cleanSource } : {}),
        ...(cleanRelatedContactId ? { relatedContactId: cleanRelatedContactId } : {}),
        ...(cleanRelatedContactName ? { relatedContactName: cleanRelatedContactName } : {}),
        ...(cleanRelatedProjectId ? { relatedProjectId: cleanRelatedProjectId } : {}),
        ...(cleanRelatedProjectName ? { relatedProjectName: cleanRelatedProjectName } : {}),
        ...(cleanRelatedSubtext ? { relatedSubtext: cleanRelatedSubtext } : {}),
        ...(cleanVersion ? { version: cleanVersion } : {}),
        ...(typeof isFavorite === 'boolean' ? { isFavorite } : {}),
        ...(cleanNotes ? { notes: cleanNotes } : {}),
        orgId,
        createdBy: currentUser.uid,
        updatedBy: currentUser.uid,
        createdAt: fileData.createdAt ?? now,
        updatedAt: now,
        modifiedAt: fileData.modifiedAt ?? now,
        keywords: generateKeywords(keywordSource),
    };
    const docRef = await addDoc(collection(db, FILES_COLLECTION), dataWithKeywords);
    return { id: docRef.id, ...dataWithKeywords };
}

export async function updateFile(fileId: string, data: Partial<Omit<FileItem, 'id' | 'userId' | 'content'>> & { content?: string, keywords?: string[] }): Promise<void> {
    const db = getDb();
    const fileRef = doc(db, FILES_COLLECTION, fileId);
    const orgId = await getCurrentOrgId();
    const currentUser = getCurrentAuthContext();
    const snapshot = await getDoc(fileRef);

    if (!snapshot.exists() || snapshot.data()?.orgId !== orgId) {
        throw new Error('File not found for the current organization.');
    }

    const metadataToUpdate: { [key: string]: any } = { ...data, updatedBy: currentUser.uid, updatedAt: new Date() };

    if (data.name !== undefined) {
        const nameProblem = checkFileName(data.name);
        if (nameProblem) throw new Error(nameProblem);
        metadataToUpdate.name = cleanName(data.name);
        if (!data.keywords) metadataToUpdate.keywords = generateKeywords(metadataToUpdate.name);
    }

    // A file must always sit in a folder that exists in this workspace, or it can never be found again.
    if ('folderId' in data) {
        const folderId = data.folderId ?? null;
        const folderSnap = folderId ? await getDoc(doc(db, FOLDERS_COLLECTION, folderId)) : null;
        const problem = fileMoveProblem(folderSnap && folderSnap.exists() && folderSnap.data()?.orgId === orgId ? [{ id: folderId as string, name: '' }] : [], folderId);
        if (problem) throw new Error(problem);
    }

    // Firestore refuses undefined, so removing a link or Google metadata deletes the field.
    if ('driveLink' in data) {
        const link = checkOptionalDriveLink(data.driveLink);
        if (!link.ok) throw new Error(link.error);
        metadataToUpdate.driveLink = link.href ?? deleteField();
    }
    if ('googleFileId' in data) {
        const cleanGoogleId = typeof data.googleFileId === 'string' ? data.googleFileId.trim() : '';
        metadataToUpdate.googleFileId = cleanGoogleId || deleteField();
    }
    if ('mimeType' in data) {
        const cleanMime = typeof data.mimeType === 'string' ? data.mimeType.trim() : '';
        metadataToUpdate.mimeType = cleanMime || deleteField();
    }

    const optionalStringFields = [
        'displayTitle',
        'category',
        'source',
        'relatedContactId',
        'relatedContactName',
        'relatedProjectId',
        'relatedProjectName',
        'relatedSubtext',
        'version',
        'notes',
    ] as const;

    for (const field of optionalStringFields) {
        if (field in data) {
            const raw = (data as Record<string, unknown>)[field];
            const cleaned = typeof raw === 'string' ? raw.trim() : '';
            metadataToUpdate[field] = cleaned || deleteField();
        }
    }

    if ('isFavorite' in data) {
        metadataToUpdate.isFavorite = Boolean(data.isFavorite);
    }

    // Only bump modifiedAt if something more substantive than starring changed
    const changedKeys = Object.keys(data);
    const isFavoriteOnly = changedKeys.length === 1 && changedKeys[0] === 'isFavorite';
    if (!isFavoriteOnly) {
        metadataToUpdate.modifiedAt = new Date();
    }
    delete metadataToUpdate.content;

    await updateDoc(fileRef, metadataToUpdate);
}


export async function addTextFileClient(userId: string, folderId: string, fileName: string, content: string = ''): Promise<FileItem> {
    // This function can now be simplified as it won't handle storage directly
    const newFileRecord: Omit<FileItem, 'id'> = {
        name: fileName,
        type: 'text/plain',
        size: content.length,
        modifiedAt: new Date(),
        folderId,
        userId,
        storagePath: `userFiles/${userId}/${folderId}/${Date.now()}-${fileName}.txt`, // Path for potential future content
        content: content, // Initially we might keep it client-side
    };
    return addFileRecord(newFileRecord);
}

const MAX_DIRECT_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB

export async function uploadDocumentToOgeemoStorage(params: {
    file: File;
    folderId: string;
    archiveName: string;
    displayTitle?: string;
    category?: FileItem['category'];
    relatedContactId?: string;
    relatedContactName?: string;
    relatedProjectId?: string;
    relatedProjectName?: string;
    version?: string;
    notes?: string;
}): Promise<FileItem> {
    const currentUser = getCurrentAuthContext();
    const { storage } = getFirebaseServices();

    if (params.file.size > MAX_DIRECT_UPLOAD_BYTES) {
        throw new Error('File exceeds the 25 MB direct upload limit. Upload larger files to Google Drive instead.');
    }

    const sanitizedSegment = (params.archiveName || params.file.name)
        .replace(/[^\w.\-–\s]/g, '_')
        .replace(/\s+/g, '_')
        .slice(0, 140);
    const storagePath = `userFiles/${currentUser.uid}/${params.folderId}/${Date.now()}-${sanitizedSegment}`;
    const storageRef = ref(storage, storagePath);

    await uploadBytes(storageRef, params.file, {
        contentType: params.file.type || 'application/octet-stream',
    });
    const downloadURL = await getDownloadURL(storageRef);

    return addFileRecord({
        name: params.archiveName.trim() || params.file.name,
        displayTitle: params.displayTitle?.trim() || params.file.name.replace(/\.[^.]+$/, ''),
        userId: currentUser.uid,
        folderId: params.folderId,
        type: params.file.type || 'application/octet-stream',
        mimeType: params.file.type || 'application/octet-stream',
        size: params.file.size,
        modifiedAt: params.file.lastModified ? new Date(params.file.lastModified) : new Date(),
        storagePath,
        url: downloadURL,
        driveLink: downloadURL,
        category: params.category,
        source: 'uploaded',
        relatedContactId: params.relatedContactId,
        relatedContactName: params.relatedContactName,
        relatedProjectId: params.relatedProjectId,
        relatedProjectName: params.relatedProjectName,
        version: params.version || 'v01',
        notes: params.notes,
    });
}

export async function deleteFiles(fileIds: string[]): Promise<void> {
    const db = getDb();
    const orgId = await getCurrentOrgId();
    const refs: ReturnType<typeof doc>[] = [];
    for (const fileId of Array.from(new Set(fileIds))) {
        const fileRef = doc(db, FILES_COLLECTION, fileId);
        const snapshot = await getDoc(fileRef);
        if (!snapshot.exists() || snapshot.data()?.orgId !== orgId) {
            continue;
        }
        refs.push(fileRef);
    }
    for (const chunk of chunkItems(refs, 400)) {
        const batch = writeBatch(db);
        chunk.forEach((ref) => batch.delete(ref));
        await batch.commit();
    }
}
export async function findOrCreateFileFolder(userId: string, folderName: string): Promise<FolderItem> {
    return findOrCreateGenericFolder(userId, folderName);
}

// --- NEW SITE IMAGE FUNCTIONS (CALLING CLOUD FUNCTIONS) ---

export async function uploadSiteImage(data: { fileDataUrl: string, fileName: string, imageId: string; hint: string; }): Promise<any> {
    const functions = getFunctionsService();
    const func = httpsCallable(functions, 'uploadSiteImage');
    return func(data);
}

// Client-side alternative to uploadSiteImage
export async function uploadSiteImageClient(file: File, imageId: string, hint: string): Promise<void> {
    const { storage, db, auth } = getFirebaseServices();
    if (!auth.currentUser) throw new Error("User must be logged in.");

    const storagePath = `siteimages/${imageId}/${file.name}`;
    const storageRef = ref(storage, storagePath);

    // Upload file
    await uploadBytes(storageRef, file);
    const downloadURL = await getDownloadURL(storageRef);

    // Update Firestore
    await setDoc(doc(db, 'siteImages', imageId), {
        url: downloadURL,
        storagePath: storagePath,
        hint: hint,
        updatedAt: new Date(),
        updatedBy: auth.currentUser.uid
    }, { merge: true });
}


export async function replaceSiteImage(data: { fileDataUrl: string, fileName: string, imageId: string; storagePathToOverwrite: string; }): Promise<any> {
    const functions = getFunctionsService();
    const func = httpsCallable(functions, 'replaceSiteImage');
    return func(data);
}

export async function deleteSiteImage(data: { imageId: string; storagePath?: string; }): Promise<any> {
    const functions = getFunctionsService();
    const func = httpsCallable(functions, 'deleteSiteImage');
    return func(data);
}

export async function deleteSiteImageClient(data: { imageId: string; storagePath?: string; }): Promise<void> {
    const { storage, db, auth } = getFirebaseServices();
    if (!auth.currentUser) throw new Error("User must be logged in.");

    const { imageId, storagePath } = data;

    // Delete from Storage if path exists
    if (storagePath) {
        try {
            const storageRef = ref(storage, storagePath);
            await deleteObject(storageRef);
        } catch (error: any) {
            if (error.code !== 'storage/object-not-found') {
                console.error("Error deleting file from storage:", error);
                // We continue to delete the firestore doc even if storage delete fails (unless it's a permission error that implies we shouldn't)
            }
        }
    }

    // Delete from Firestore
    await deleteDoc(doc(db, 'siteImages', imageId));
}

export async function updateSiteImageLink(imageId: string, sourceImage: { url: string, storagePath: string, hint?: string }): Promise<void> {
    const { db, auth } = getFirebaseServices();
    if (!auth.currentUser) throw new Error("Unauthorized");

    await setDoc(doc(db, 'siteImages', imageId), {
        url: sourceImage.url,
        storagePath: sourceImage.storagePath,
        hint: sourceImage.hint || '',
        updatedAt: new Date(),
        updatedBy: auth.currentUser.uid
    }, { merge: true });
}

export async function importFromGoogleDriveUrl(url: string): Promise<{ message: string }> {
    // Placeholder implementation
    console.log("Importing from Google Drive URL:", url);
    return { message: "File imported successfully (placeholder)" };
}
