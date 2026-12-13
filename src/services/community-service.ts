'use client';

import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { getFirebaseServices } from '@/firebase';
import {
  addThreadReplyServer,
  createCommunityThreadServer,
  getUserForumStandingServer,
  listCommunityThreadsServer,
  listThreadRepliesServer,
} from '@/app/actions/community-actions';

export type ForumChannel = 'member_to_member' | 'member_to_founders';

export type ForumVisibility = 'community' | 'private_founders';

export type ForumCategory =
  | 'general'
  | 'operations'
  | 'bookkeeping_tax'
  | 'partnerships'
  | 'roadmap'
  | 'bug_report'
  | 'founder_qa';

export type ForumThreadStatus =
  | 'open'
  | 'founder_replied'
  | 'planned'
  | 'resolved'
  | 'pinned'
  | 'removed';

export type ForumStanding = 'good' | 'warned' | 'suspended';

export interface CommunityThread {
  id: string;
  channel: ForumChannel;
  visibility: ForumVisibility;
  category: ForumCategory;
  title: string;
  body: string;
  authorUid: string;
  authorName: string;
  authorCompanyName?: string;
  hideCompanyName?: boolean;
  authorBadge: 'founder' | 'founding_member' | 'mentor' | 'member';
  orgId: string;
  status: ForumThreadStatus;
  upvoteUids: string[];
  upvoteCount: number;
  replyCount: number;
  flaggedByUids?: string[];
  flagReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CommunityReply {
  id: string;
  threadId: string;
  body: string;
  authorUid: string;
  authorName: string;
  authorCompanyName?: string;
  orgId: string;
  isFounderReply: boolean;
  createdAt: string;
}

const THREADS_COLLECTION = 'communityThreads';
const REPLIES_SUBCOLLECTION = 'replies';
export const PARTNERSHIP_COOLDOWN_DAYS = 14;
const PARTNERSHIP_COOLDOWN_MS = PARTNERSHIP_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;

function getDb() {
  const { db } = getFirebaseServices();
  if (!db) throw new Error('Firestore is not initialized');
  return db;
}

function toIsoDate(value: any): string {
  if (!value) return new Date().toISOString();
  if (typeof value === 'string') return value;
  if (typeof value?.toDate === 'function') return value.toDate().toISOString();
  if (typeof value?.seconds === 'number') return new Date(value.seconds * 1000).toISOString();
  return new Date().toISOString();
}

function docToThread(docSnap: any): CommunityThread {
  const data = docSnap.data() || {};
  const upvoteUids = Array.isArray(data.upvoteUids) ? data.upvoteUids : [];
  return {
    id: docSnap.id,
    channel: data.channel === 'member_to_founders' ? 'member_to_founders' : 'member_to_member',
    visibility: data.visibility === 'private_founders' ? 'private_founders' : 'community',
    category: data.category || 'general',
    title: data.title || 'Untitled Discussion',
    body: data.body || '',
    authorUid: data.authorUid || '',
    authorName: data.authorName || 'Ogeemo Member',
    authorCompanyName: data.authorCompanyName || '',
    hideCompanyName: Boolean(data.hideCompanyName),
    authorBadge: data.authorBadge || 'member',
    orgId: data.orgId || '',
    status: data.status || 'open',
    upvoteUids,
    upvoteCount: typeof data.upvoteCount === 'number' ? data.upvoteCount : upvoteUids.length,
    replyCount: typeof data.replyCount === 'number' ? data.replyCount : 0,
    flaggedByUids: Array.isArray(data.flaggedByUids) ? data.flaggedByUids : [],
    flagReason: data.flagReason || undefined,
    createdAt: toIsoDate(data.createdAt),
    updatedAt: toIsoDate(data.updatedAt || data.createdAt),
  };
}

function docToReply(threadId: string, docSnap: any): CommunityReply {
  const data = docSnap.data() || {};
  return {
    id: docSnap.id,
    threadId,
    body: data.body || '',
    authorUid: data.authorUid || '',
    authorName: data.authorName || 'Ogeemo Member',
    authorCompanyName: data.authorCompanyName || '',
    orgId: data.orgId || '',
    isFounderReply: Boolean(data.isFounderReply),
    createdAt: toIsoDate(data.createdAt),
  };
}
export async function getUserForumStanding(uid: string): Promise<{
  standing: ForumStanding;
  offenseCount: number;
  moderationNote?: string;
}> {
  try {
    const serverRes = await getUserForumStandingServer(uid);
    if (serverRes.ok && serverRes.data) return serverRes.data;
  } catch {
    // Fall back to client Firestore
  }
  const db = getDb();
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) {
    return { standing: 'good', offenseCount: 0 };
  }
  const data = snap.data() || {};
  const standing: ForumStanding =
    data.communityForumStanding === 'suspended'
      ? 'suspended'
      : data.communityForumStanding === 'warned'
        ? 'warned'
        : 'good';
  return {
    standing,
    offenseCount: typeof data.communityOffenseCount === 'number' ? data.communityOffenseCount : 0,
    moderationNote: typeof data.communityModerationNote === 'string' ? data.communityModerationNote : undefined,
  };
}

export async function listCommunityThreads(params: {
  currentUid: string;
  currentOrgId: string;
  isFounder: boolean;
}): Promise<CommunityThread[]> {
  try {
    const serverRes = await listCommunityThreadsServer();
    if (serverRes.ok && serverRes.threads) return serverRes.threads;
  } catch {
    // Fall back to client Firestore
  }

  const db = getDb();
  const threadsRef = collection(db, THREADS_COLLECTION);

  // Founders can read the entire collection; regular client users query only the
  // slices they are permitted to read in firestore.rules so a single private_founders
  // document from another company never causes Firestore to reject the query.
  let mergedDocs: CommunityThread[] = [];
  if (params.isFounder) {
    const snap = await getDocs(query(threadsRef, orderBy('createdAt', 'desc')));
    mergedDocs = snap.docs.map(docToThread);
  } else {
    const queries = [
      getDocs(query(threadsRef, where('visibility', '==', 'community'))),
      params.currentUid
        ? getDocs(query(threadsRef, where('authorUid', '==', params.currentUid)))
        : Promise.resolve(null),
      params.currentOrgId
        ? getDocs(query(threadsRef, where('orgId', '==', params.currentOrgId)))
        : Promise.resolve(null),
    ];
    const results = await Promise.all(queries);
    const byId = new Map<string, CommunityThread>();
    for (const snap of results) {
      if (!snap) continue;
      for (const docSnap of snap.docs) {
        byId.set(docSnap.id, docToThread(docSnap));
      }
    }
    mergedDocs = Array.from(byId.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  return mergedDocs.filter((thread) => {
    if (thread.status === 'removed' && !params.isFounder) return false;
    if (thread.visibility === 'community') return true;
    if (params.isFounder) return true;
    if (thread.authorUid === params.currentUid) return true;
    if (params.currentOrgId && thread.orgId === params.currentOrgId) return true;
    return false;
  });
}

export async function createCommunityThread(input: {
  channel: ForumChannel;
  visibility: ForumVisibility;
  category: ForumCategory;
  title: string;
  body: string;
  authorUid: string;
  authorName: string;
  authorCompanyName?: string;
  hideCompanyName?: boolean;
  authorBadge?: 'founder' | 'founding_member' | 'mentor' | 'member';
  orgId: string;
}): Promise<CommunityThread> {
  try {
    const serverRes = await createCommunityThreadServer(input);
    if (serverRes.error) throw new Error(serverRes.error);
    if (serverRes.ok && serverRes.thread) return serverRes.thread;
  } catch (err: any) {
    if (
      err?.message?.includes('Respectful Conduct') ||
      err?.message?.includes('Partnerships & Referrals spotlight')
    ) {
      throw err;
    }
    // Otherwise fall back to client Firestore (now permitted by deployed firestore.rules)
  }

  const standing = await getUserForumStanding(input.authorUid);
  if (standing.standing === 'suspended') {
    throw new Error(
      'Your forum posting access has been suspended due to repeated violations of the Ogeemo Community Respectful Conduct Policy.'
    );
  }

  const db = getDb();

  // Client-side 14-day cooldown check on promotional "Partnerships & Referrals" posts
  if (input.category === 'partnerships' && input.authorBadge !== 'founder') {
    const lookupField = input.orgId ? 'orgId' : 'authorUid';
    const lookupValue = input.orgId || input.authorUid;
    const recentSnap = await getDocs(
      query(collection(db, THREADS_COLLECTION), where(lookupField, '==', lookupValue))
    );
    const nowMs = Date.now();
    for (const d of recentSnap.docs) {
      const data = d.data() || {};
      if (data.category !== 'partnerships' || data.status === 'removed') continue;
      const createdMs = new Date(toIsoDate(data.createdAt)).getTime();
      const elapsedMs = nowMs - createdMs;
      if (elapsedMs >= 0 && elapsedMs < PARTNERSHIP_COOLDOWN_MS) {
        const daysLeft = Math.max(
          1,
          Math.ceil((PARTNERSHIP_COOLDOWN_MS - elapsedMs) / (24 * 60 * 60 * 1000))
        );
        throw new Error(
          `To keep the forum fair for everyone, each company can post one Partnerships & Referrals spotlight every ${PARTNERSHIP_COOLDOWN_DAYS} days. Your company can post its next spotlight in ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} (you can still reply to other members anytime).`
        );
      }
    }
  }
  const effectiveVisibility: ForumVisibility =
    input.channel === 'member_to_member' ? 'community' : input.visibility;

  const payload = {
    channel: input.channel,
    visibility: effectiveVisibility,
    category: input.category,
    title: input.title.trim(),
    body: input.body.trim(),
    authorUid: input.authorUid,
    authorName: input.authorName.trim() || 'Ogeemo Member',
    authorCompanyName: input.hideCompanyName ? '' : (input.authorCompanyName || '').trim(),
    hideCompanyName: Boolean(input.hideCompanyName),
    authorBadge: input.authorBadge || 'member',
    orgId: input.orgId,
    status: 'open' as ForumThreadStatus,
    upvoteUids: [input.authorUid],
    upvoteCount: 1,
    replyCount: 0,
    flaggedByUids: [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const ref = await addDoc(collection(db, THREADS_COLLECTION), payload);
  const nowIso = new Date().toISOString();
  return {
    id: ref.id,
    ...payload,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}



export async function listThreadReplies(threadId: string): Promise<CommunityReply[]> {
  try {
    const serverRes = await listThreadRepliesServer(threadId);
    if (serverRes.ok && serverRes.replies) return serverRes.replies;
  } catch {
    // Fall back to client Firestore
  }
  const db = getDb();
  const q = query(
    collection(db, THREADS_COLLECTION, threadId, REPLIES_SUBCOLLECTION),
    orderBy('createdAt', 'asc')
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => docToReply(threadId, d));
}

export async function addThreadReply(input: {
  threadId: string;
  body: string;
  authorUid: string;
  authorName: string;
  authorCompanyName?: string;
  orgId: string;
  isFounderReply: boolean;
}): Promise<CommunityReply> {
  try {
    const serverRes = await addThreadReplyServer(input);
    if (serverRes.error) throw new Error(serverRes.error);
    if (serverRes.ok && serverRes.reply) return serverRes.reply;
  } catch (err: any) {
    if (err?.message?.includes('Respectful Conduct')) throw err;
    // Fall back to client Firestore
  }
  const standing = await getUserForumStanding(input.authorUid);
  if (standing.standing === 'suspended') {
    throw new Error(
      'Your forum posting access has been suspended due to repeated violations of the Ogeemo Community Respectful Conduct Policy.'
    );
  }

  const db = getDb();
  const replyPayload = {
    body: input.body.trim(),
    authorUid: input.authorUid,
    authorName: input.authorName.trim() || 'Ogeemo Member',
    authorCompanyName: (input.authorCompanyName || '').trim(),
    orgId: input.orgId,
    isFounderReply: input.isFounderReply,
    createdAt: serverTimestamp(),
  };

  const replyRef = await addDoc(
    collection(db, THREADS_COLLECTION, input.threadId, REPLIES_SUBCOLLECTION),
    replyPayload
  );

  const threadUpdates: Record<string, any> = {
    replyCount: increment(1),
    updatedAt: serverTimestamp(),
  };
  if (input.isFounderReply) {
    threadUpdates.status = 'founder_replied';
  }
  await updateDoc(doc(db, THREADS_COLLECTION, input.threadId), threadUpdates);

  return {
    id: replyRef.id,
    threadId: input.threadId,
    ...replyPayload,
    createdAt: new Date().toISOString(),
  };
}

export async function toggleThreadUpvote(params: {
  threadId: string;
  uid: string;
  currentlyUpvoted: boolean;
}): Promise<void> {
  const db = getDb();
  const threadRef = doc(db, THREADS_COLLECTION, params.threadId);
  await updateDoc(threadRef, {
    upvoteUids: params.currentlyUpvoted ? arrayRemove(params.uid) : arrayUnion(params.uid),
    upvoteCount: increment(params.currentlyUpvoted ? -1 : 1),
  });
}

export async function reportDisrespectfulThread(params: {
  threadId: string;
  reporterUid: string;
  reason: string;
}): Promise<void> {
  const db = getDb();
  const threadRef = doc(db, THREADS_COLLECTION, params.threadId);
  await updateDoc(threadRef, {
    flaggedByUids: arrayUnion(params.reporterUid),
    flagReason: params.reason.trim().slice(0, 500),
    updatedAt: serverTimestamp(),
  });
}

export async function updateThreadStatusAsFounder(params: {
  threadId: string;
  status: ForumThreadStatus;
}): Promise<void> {
  const db = getDb();
  await updateDoc(doc(db, THREADS_COLLECTION, params.threadId), {
    status: params.status,
    updatedAt: serverTimestamp(),
  });
}

export async function recordConductViolationAsFounder(params: {
  targetUid: string;
  threadId?: string;
  note: string;
}): Promise<{ newStanding: ForumStanding; offenseCount: number }> {
  const db = getDb();
  const userRef = doc(db, 'users', params.targetUid);
  const current = await getUserForumStanding(params.targetUid);
  const nextOffenseCount = current.offenseCount + 1;
  const newStanding: ForumStanding = nextOffenseCount >= 2 ? 'suspended' : 'warned';

  await updateDoc(userRef, {
    communityForumStanding: newStanding,
    communityOffenseCount: nextOffenseCount,
    communityModerationNote: params.note.trim().slice(0, 500),
    updatedAt: serverTimestamp(),
  });

  if (params.threadId) {
    await updateDoc(doc(db, THREADS_COLLECTION, params.threadId), {
      status: 'removed',
      updatedAt: serverTimestamp(),
    });
  }

  return { newStanding, offenseCount: nextOffenseCount };
}
