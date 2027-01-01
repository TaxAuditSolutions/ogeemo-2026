'use client';

import { doc, getDoc, setDoc, updateDoc, serverTimestamp, collection, getDocs, query, deleteDoc, where, writeBatch } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { getFirebaseServices } from '@/firebase';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError, type SecurityRuleContext } from '@/firebase/errors';
import { ensureSystemFolders } from '@/services/contact-folder-service';
import { addContact, updateContact, getContacts } from '@/services/contact-service';
import { resolveDefaultContactFolderId } from '@/lib/contact-folders';
import { updateSelfProfileServer } from '@/app/actions/profile-actions';

function getDb() {
    const { db } = getFirebaseServices();
    return db;
}

function getCurrentAuthContext() {
    const { auth } = getFirebaseServices();
    const currentUser = auth.currentUser;

    if (!currentUser) {
        throw new Error('User must be logged in.');
    }

    return currentUser;
}

/** Resolves the caller's active workspace (org) id from claims, then profile. */
export async function getCurrentOrgId(): Promise<string> {
    const currentUser = getCurrentAuthContext();
    let tokenResult;
    try {
        tokenResult = await currentUser.getIdTokenResult();
    } catch (error) {
        console.warn('User profile: unable to read auth claims; falling back to user profile org lookup.', error);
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

function getFunctionsService() {
    const { functions } = getFirebaseServices();
    return functions;
}

// super_admin only ever applies to users belonging to the master ("Ogeemo") tenant.
export type AccessLevel = 'super_admin' | 'org_admin' | 'editor' | 'viewer';
export type MentorshipRole = 'Apprentice' | 'Mentor_Apprentice' | 'Certified_Mentor';
export type SidebarAccessMode = 'inherit' | 'allowlist' | 'blocklist';
export type FieldAppViewMode = 'management' | 'employee';

export function resolveFieldAppView(
    profile?: { fieldAppView?: FieldAppViewMode | null; accessLevel?: AccessLevel | null } | null,
    fallbackAccessLevel?: AccessLevel | null,
): FieldAppViewMode {
    if (profile?.fieldAppView === 'management' || profile?.fieldAppView === 'employee') {
        return profile.fieldAppView;
    }
    const level = profile?.accessLevel ?? fallbackAccessLevel;
    return level === 'super_admin' || level === 'org_admin' ? 'management' : 'employee';
}

export interface SidebarAccessConfig {
    mode?: SidebarAccessMode;
    allowedMenuItems?: string[];
    hiddenMenuItems?: string[];
}

export interface Organization {
    id: string;
    name: string;
    createdAt: any;
    ownerUid: string;
}

export interface PlanningRitual {
    time: string;
    day?: 'Sunday' | 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday';
    duration: number;
    repeatEnabled?: boolean;
    repeatCount?: number;
}

export interface UserProfile {
    id: string;
    email: string;
    displayName?: string;
    employeeNumber?: string;
    businessNumber?: string;
    companyName?: string;
    businessAddress?: {
        street?: string;
        city?: string;
        state?: string;
        postalCode?: string;
        country?: string;
        [key: string]: any;
    };
    netEquity?: number;
    website?: string;
    businessPhone?: string;
    cellPhone?: string;
    bestPhone?: 'business' | 'cell';

    // Organization & Access
    orgId?: string;
    accessLevel?: AccessLevel;
    sidebarAccess?: SidebarAccessConfig;
    fieldAppView?: FieldAppViewMode;

    // Legacy / Business Logic Roles
    role?: MentorshipRole;
    mentorshipRole?: MentorshipRole;

    contactId?: string; // Linked ID in the Contact Hub
    preferences?: any;
    createdAt?: any;
    updatedAt?: any;
    notes?: string;
    is_mentor_certified?: boolean;
    mentor_shield_issued_date?: any;
    price_lock_status?: boolean;
    is_founder?: boolean;
    organizationId?: string;
}

const PROFILES_COLLECTION = 'users';
const CONTACTS_COLLECTION = 'contacts';

const docToUserProfile = (doc: any): UserProfile => ({ id: doc.id, ...doc.data() } as UserProfile);

export async function getUsers(orgId?: string): Promise<UserProfile[]> {
    const db = getDb();
    const resolvedOrgId = orgId || await getCurrentOrgId();

    const q = query(collection(db, PROFILES_COLLECTION), where('orgId', '==', resolvedOrgId));
    const snapshot = await getDocs(q);
    const directMatches = snapshot.docs.map(docToUserProfile);

    if (directMatches.length > 0) {
        return directMatches;
    }

    const allUsersSnapshot = await getDocs(collection(db, PROFILES_COLLECTION));
    const matches = new Map<string, UserProfile>();

    for (const userDoc of allUsersSnapshot.docs) {
        const data = userDoc.data();
        const userProfile = docToUserProfile(userDoc);

        if (data?.orgId === resolvedOrgId) {
            matches.set(userProfile.id, userProfile);
            continue;
        }

        const membershipRef = doc(db, PROFILES_COLLECTION, userDoc.id, 'orgMemberships', resolvedOrgId);
        const membershipSnap = await getDoc(membershipRef);
        if (membershipSnap.exists()) {
            matches.set(userProfile.id, {
                ...userProfile,
                orgId: resolvedOrgId,
                accessLevel: membershipSnap.data()?.accessLevel || userProfile.accessLevel || 'viewer',
            });
        }
    }

    return Array.from(matches.values());
}

export async function getUserProfile(userId: string): Promise<UserProfile | null> {
    const db = getDb();
    const docRef = doc(db, PROFILES_COLLECTION, userId);
    const docSnap = await getDoc(docRef);
    return docSnap.exists() ? docToUserProfile(docSnap) : null;
}

/**
 * Synchronizes a User Profile with a Contact Hub record.
 * Every user must have a searchable identity in the Contact Hub.
 */
export async function updateUserProfile(
    userId: string,
    email: string,
    data: Partial<Omit<UserProfile, 'id' | 'createdAt' | 'updatedAt'>>
): Promise<void> {
    const db = getDb();
    const docRef = doc(db, PROFILES_COLLECTION, userId);
    const docSnap = await getDoc(docRef);

    const dataWithTimestamp: { [key: string]: any } = { ...data, updatedAt: serverTimestamp() };

    const profileIdentityFields = [
        'displayName',
        'employeeNumber',
        'businessNumber',
        'companyName',
        'businessAddress',
        'website',
        'businessPhone',
        'cellPhone',
        'bestPhone',
        'notes',
    ] as const;
    const shouldSyncContactProfile = profileIdentityFields.some((field) => data[field] !== undefined);

    // Only sync Contact Hub identity data when the update is actually changing a user identity field.
    // Preference-only updates (like sidebar ordering) should not require editor permissions on contacts.
    if (shouldSyncContactProfile) {
        try {
            const allFolders = await ensureSystemFolders(userId);
            const employeesFolder = allFolders.find(f => f.name === 'Employees' && f.isSystem);
            const contactId = docSnap.exists() ? docSnap.data().contactId : null;

            if (contactId) {
                // Mirror only into the ACTIVE workspace. Querying via getContacts() (which is
                // scoped by where('orgId', '==', activeOrgId)) avoids a direct getDoc() on a
                // deleted or cross-tenant contactId, which Firestore rules reject with
                // "Missing or insufficient permissions" because resource.data is null or in another org.
                const orgContacts = await getContacts(userId);
                const matchingContact = orgContacts.find((c) => c.id === contactId);
                if (!matchingContact) {
                    console.info('[User Profile] Linked contact is not in the active workspace; skipping Contact Hub mirror.');
                } else {
                    await updateContact(contactId, {
                        name: data.displayName,
                        email: email,
                        employeeNumber: data.employeeNumber,
                    });
                }
            } else {
                const contactFolderId = employeesFolder?.id ?? resolveDefaultContactFolderId(allFolders);
                if (!contactFolderId) {
                    throw new Error('Cannot create the profile contact without an assigned folder.');
                }
                const newContact = await addContact({
                    name: data.displayName || email,
                    email: email,
                    employeeNumber: data.employeeNumber,
                    folderId: contactFolderId,
                    userId: userId,
                } as any);
                dataWithTimestamp.contactId = newContact.id;
            }
        } catch (syncError) {
            // The Contact Hub mirror must never block the profile save itself:
            // contact/folder docs can predate orgId (legacy) or sit in a different
            // tenant, which their tenant-scoped rules then deny. Use console.warn
            // so Next.js 16 dev overlay does not treat a skipped mirror as a fatal error.
            console.warn('[User Profile] Contact Hub sync skipped - profile save continues:', syncError);
        }
    }

    // 2. Update the Profile registry (prefer server action to avoid stale token claim mismatches)
    try {
        const serverPayload = dataWithTimestamp.contactId
            ? { ...data, contactId: dataWithTimestamp.contactId }
            : { ...data };
        const serverRes = await updateSelfProfileServer(userId, email, serverPayload);
        if (serverRes.ok) return;
    } catch {
        // Fall back to client Firestore
    }

    if (docSnap.exists()) {
        await updateDoc(docRef, dataWithTimestamp);
    } else {
        dataWithTimestamp.email = email.toLowerCase();
        dataWithTimestamp.createdAt = serverTimestamp();
        // Access control is now enforced exclusively by accessLevel.
        dataWithTimestamp.accessLevel = data.accessLevel || 'viewer';
        // Keep legacy mentorship fields for compatibility only.
        dataWithTimestamp.role = data.role || data.mentorshipRole || 'Apprentice';
        dataWithTimestamp.mentorshipRole = data.mentorshipRole || data.role || 'Apprentice';
        dataWithTimestamp.is_mentor_certified = data.is_mentor_certified ?? false;
        dataWithTimestamp.mentor_shield_issued_date = data.mentor_shield_issued_date ?? null;
        dataWithTimestamp.price_lock_status = data.price_lock_status ?? true;
        dataWithTimestamp.is_founder = data.is_founder ?? false;
        dataWithTimestamp.organizationId = data.organizationId ?? null;
        await setDoc(docRef, dataWithTimestamp);
    }
}

export async function deleteUserProfile(userId: string): Promise<void> {
    const db = getDb();
    const docSnap = await getDoc(doc(db, PROFILES_COLLECTION, userId));
    if (docSnap.exists()) {
        const contactId = docSnap.data().contactId;
        if (contactId) await deleteDoc(doc(db, CONTACTS_COLLECTION, contactId));
    }
    await deleteDoc(doc(db, PROFILES_COLLECTION, userId));
}

export async function updateUserAuth(uid: string, data: any): Promise<any> {
    const functions = getFunctionsService();
    const updateUserAuthFn = httpsCallable(functions, 'updateUserAuth');
    const result = await updateUserAuthFn({ uid, ...data });
    return result.data;
}
