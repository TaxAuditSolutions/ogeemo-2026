'use server';

import { FieldValue } from 'firebase-admin/firestore';
import { getAdminDb } from '@/core/firebase-admin';
import { getCurrentSessionContext } from '@/app/actions';
import type {
  CommunityReply,
  CommunityThread,
  ForumCategory,
  ForumChannel,
  ForumStanding,
  ForumThreadStatus,
  ForumVisibility,
} from '@/services/community-service';

const THREADS_COLLECTION = 'communityThreads';
const REPLIES_SUBCOLLECTION = 'replies';
const PARTNERSHIP_COOLDOWN_DAYS = 14;
const PARTNERSHIP_COOLDOWN_MS = PARTNERSHIP_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;

function toIsoDate(value: any): string {
  if (!value) return new Date().toISOString();
  if (typeof value === 'string') return value;
  if (typeof value?.toDate === 'function') return value.toDate().toISOString();
  if (typeof value?._seconds === 'number') return new Date(value._seconds * 1000).toISOString();
  if (typeof value?.seconds === 'number') return new Date(value.seconds * 1000).toISOString();
  return new Date().toISOString();
}

function docToThread(docSnap: FirebaseFirestore.DocumentSnapshot): CommunityThread {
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

function docToReply(threadId: string, docSnap: FirebaseFirestore.DocumentSnapshot): CommunityReply {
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

async function getStandingFromAdminDb(
  db: FirebaseFirestore.Firestore,
  uid: string
): Promise<{ standing: ForumStanding; offenseCount: number; moderationNote?: string }> {
  const snap = await db.collection('users').doc(uid).get();
  if (!snap.exists) return { standing: 'good', offenseCount: 0 };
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

export async function getUserForumStandingServer(uid?: string): Promise<{
  ok: boolean;
  data?: { standing: ForumStanding; offenseCount: number; moderationNote?: string };
}> {
  const db = getAdminDb();
  const session = await getCurrentSessionContext();
  const targetUid = uid || session?.userId;
  if (!db || !targetUid) return { ok: false };
  const data = await getStandingFromAdminDb(db, targetUid);
  return { ok: true, data };
}

export async function listCommunityThreadsServer(): Promise<{
  ok: boolean;
  threads?: CommunityThread[];
}> {
  const db = getAdminDb();
  const session = await getCurrentSessionContext();
  if (!db || !session?.userId) return { ok: false };

  const isFounder = Boolean(session.isMasterTenant && session.accessLevel === 'super_admin');
  const snapshot = await db
    .collection(THREADS_COLLECTION)
    .orderBy('createdAt', 'desc')
    .get();

  const all = snapshot.docs.map(docToThread);
  const filtered = all.filter((thread) => {
    if (thread.status === 'removed' && !isFounder) return false;
    if (thread.visibility === 'community') return true;
    if (isFounder) return true;
    if (thread.authorUid === session.userId) return true;
    if (session.orgId && thread.orgId === session.orgId) return true;
    return false;
  });

  return { ok: true, threads: filtered };
}

export async function createCommunityThreadServer(input: {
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
}): Promise<{ ok: boolean; thread?: CommunityThread; error?: string }> {
  const db = getAdminDb();
  const session = await getCurrentSessionContext();
  const uid = session?.userId || input.authorUid;
  if (!db || !uid) return { ok: false };

  const standing = await getStandingFromAdminDb(db, uid);
  if (standing.standing === 'suspended') {
    return {
      ok: false,
      error:
        'Your forum posting access has been suspended due to repeated violations of the Ogeemo Community Respectful Conduct Policy.',
    };
  }

  const isFounder = Boolean(session?.isMasterTenant && session?.accessLevel === 'super_admin');
  const resolvedOrgId = session?.orgId || input.orgId || '';

  // 14-day cooldown per company (or author if no orgId) on promotional "Partnerships & Referrals" posts
  if (input.category === 'partnerships' && !isFounder) {
    const lookupField = resolvedOrgId ? 'orgId' : 'authorUid';
    const lookupValue = resolvedOrgId || uid;
    const recentSnap = await db
      .collection(THREADS_COLLECTION)
      .where(lookupField, '==', lookupValue)
      .get();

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
        return {
          ok: false,
          error: `To keep the forum fair for everyone, each company can post one Partnerships & Referrals spotlight every ${PARTNERSHIP_COOLDOWN_DAYS} days. Your company can post its next spotlight in ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} (you can still reply to other members anytime).`,
        };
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
    authorUid: uid,
    authorName: input.authorName.trim() || 'Ogeemo Member',
    authorCompanyName: input.hideCompanyName ? '' : (input.authorCompanyName || '').trim(),
    hideCompanyName: Boolean(input.hideCompanyName),
    authorBadge: input.authorBadge || 'member',
    orgId: session?.orgId || input.orgId || '',
    status: 'open' as ForumThreadStatus,
    upvoteUids: [uid],
    upvoteCount: 1,
    replyCount: 0,
    flaggedByUids: [] as string[],
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };

  const ref = await db.collection(THREADS_COLLECTION).add(payload);
  const nowIso = new Date().toISOString();
  return {
    ok: true,
    thread: {
      id: ref.id,
      ...payload,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  };
}

export async function listThreadRepliesServer(threadId: string): Promise<{
  ok: boolean;
  replies?: CommunityReply[];
}> {
  const db = getAdminDb();
  const session = await getCurrentSessionContext();
  if (!db || !session?.userId) return { ok: false };

  const snapshot = await db
    .collection(THREADS_COLLECTION)
    .doc(threadId)
    .collection(REPLIES_SUBCOLLECTION)
    .orderBy('createdAt', 'asc')
    .get();

  return {
    ok: true,
    replies: snapshot.docs.map((d) => docToReply(threadId, d)),
  };
}

export async function addThreadReplyServer(input: {
  threadId: string;
  body: string;
  authorUid: string;
  authorName: string;
  authorCompanyName?: string;
  orgId: string;
  isFounderReply: boolean;
}): Promise<{ ok: boolean; reply?: CommunityReply; error?: string }> {
  const db = getAdminDb();
  const session = await getCurrentSessionContext();
  const uid = session?.userId || input.authorUid;
  if (!db || !uid) return { ok: false };

  const standing = await getStandingFromAdminDb(db, uid);
  if (standing.standing === 'suspended') {
    return {
      ok: false,
      error:
        'Your forum posting access has been suspended due to repeated violations of the Ogeemo Community Respectful Conduct Policy.',
    };
  }

  const isFounder = Boolean(
    (session?.isMasterTenant && session?.accessLevel === 'super_admin') || input.isFounderReply
  );

  const replyPayload = {
    body: input.body.trim(),
    authorUid: uid,
    authorName: input.authorName.trim() || 'Ogeemo Member',
    authorCompanyName: (input.authorCompanyName || '').trim(),
    orgId: session?.orgId || input.orgId || '',
    isFounderReply: isFounder,
    createdAt: FieldValue.serverTimestamp(),
  };

  const replyRef = await db
    .collection(THREADS_COLLECTION)
    .doc(input.threadId)
    .collection(REPLIES_SUBCOLLECTION)
    .add(replyPayload);

  const threadUpdates: Record<string, any> = {
    replyCount: FieldValue.increment(1),
    updatedAt: FieldValue.serverTimestamp(),
  };
  if (isFounder) {
    threadUpdates.status = 'founder_replied';
  }
  await db.collection(THREADS_COLLECTION).doc(input.threadId).update(threadUpdates);

  return {
    ok: true,
    reply: {
      id: replyRef.id,
      threadId: input.threadId,
      ...replyPayload,
      createdAt: new Date().toISOString(),
    },
  };
}

