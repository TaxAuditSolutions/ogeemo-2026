'use client';

/**
 * @fileOverview Firestore service for Ogeemo Approved Mentors & Verified Member-to-Mentor Ratings.
 *
 * Design rules:
 * - Verified engagements only (no drive-by ratings).
 * - Display threshold: numeric star score displays once a mentor reaches 3+ verified published reviews
 *   (before that, displays "Ogeemo Approved · New Mentor").
 * - Mediation-first buffer: 1- and 2-star ratings enter `pending_mediation` so the Lead Mentor Team
 *   and Mentor can review and resolve issues before any low score is published.
 * - Fair right of reply: rated mentors can post a polite public response on any rating.
 */

import {
  addDoc,
  collection,
  doc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { getFirebaseServices } from '@/firebase';

export const MIN_REVIEWS_FOR_SCORE = 3;

export const MENTOR_RATING_TAGS = [
  'Clear Pricing',
  'Responsive',
  'Knows Ogeemo Well',
  'Practical Guidance',
  'On Time',
  'Audit-Ready Rigor',
] as const;

export type MentorRatingTag = (typeof MENTOR_RATING_TAGS)[number];

export const MENTOR_SPECIALTY_CATEGORIES = [
  'CPA & Tax Advisory',
  'Bookkeeping & BKS Ledger',
  'Operations & Ogeemo Setup',
  'Fractional CFO & Coaching',
  'Legal, HR & Compliance',
  'Virtual Assistant & Admin Ops',
] as const;

export type MentorSpecialtyCategory = (typeof MENTOR_SPECIALTY_CATEGORIES)[number];

export const MENTOR_ENGAGEMENT_TYPES = [
  'Bookkeeping & BKS Setup',
  'Tax & CRA Advisory',
  'Ogeemo Onboarding & Workflows',
  'Operations & Growth Coaching',
  'Legal / HR Advisory',
  'Fractional Admin Support',
] as const;

export type MentorEngagementType = (typeof MENTOR_ENGAGEMENT_TYPES)[number];

export type MentorRatingStatus = 'published' | 'pending_mediation' | 'dismissed';

export interface ApprovedMentor {
  id: string;
  userId?: string;
  displayName: string;
  practiceName: string;
  specialty: MentorSpecialtyCategory;
  location?: string;
  bio: string;
  servicesSummary: string;
  rateNote?: string;
  contactEmail: string;
  website?: string;
  isApproved: boolean;
  approvedAt?: any;
  createdAt?: any;
}

export interface MentorRating {
  id: string;
  mentorId: string;
  mentorUserId?: string;
  mentorName: string;
  reviewerUid: string;
  reviewerName: string;
  reviewerBusiness?: string;
  stars: number;
  tags: MentorRatingTag[];
  engagementType: MentorEngagementType;
  engagementReference?: string;
  verifiedEngagementConfirmed: boolean;
  comment: string;
  status: MentorRatingStatus;
  mentorReply?: string;
  mentorRepliedAt?: any;
  mediationNotes?: string;
  createdAt?: any;
}

export interface MentorRatingSummary {
  publishedCount: number;
  pendingMediationCount: number;
  averageStars: number | null;
  meetsDisplayThreshold: boolean;
  topTags: Array<{ tag: MentorRatingTag; count: number }>;
}

const APPROVED_MENTORS_COLLECTION = 'approvedMentors';
const MENTOR_RATINGS_COLLECTION = 'mentorRatings';

function toTimestampMs(val: any): number {
  if (!val) return 0;
  if (typeof val?.toMillis === 'function') return val.toMillis();
  if (typeof val?.seconds === 'number') return val.seconds * 1000;
  if (val instanceof Date) return val.getTime();
  const parsed = Date.parse(String(val));
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function summarizeMentorRatings(ratings: MentorRating[]): MentorRatingSummary {
  const published = ratings.filter((r) => r.status === 'published');
  const pendingMediationCount = ratings.filter((r) => r.status === 'pending_mediation').length;
  const publishedCount = published.length;
  const meetsDisplayThreshold = publishedCount >= MIN_REVIEWS_FOR_SCORE;

  const averageStars =
    publishedCount > 0
      ? Number((published.reduce((sum, r) => sum + r.stars, 0) / publishedCount).toFixed(1))
      : null;

  const tagMap = new Map<MentorRatingTag, number>();
  for (const r of published) {
    for (const tag of r.tags || []) {
      tagMap.set(tag, (tagMap.get(tag) || 0) + 1);
    }
  }

  const topTags = Array.from(tagMap.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 4);

  return {
    publishedCount,
    pendingMediationCount,
    averageStars,
    meetsDisplayThreshold,
    topTags,
  };
}

export async function listApprovedMentors(): Promise<ApprovedMentor[]> {
  const { db } = getFirebaseServices();
  try {
    const q = query(collection(db, APPROVED_MENTORS_COLLECTION), where('isApproved', '==', true));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...d.data() } as ApprovedMentor))
      .sort((a, b) => (a.displayName || '').localeCompare(b.displayName || ''));
  } catch (error: any) {
    if (error?.code === 'permission-denied') {
      return [];
    }
    throw error;
  }
}

export async function createApprovedMentor(input: {
  displayName: string;
  practiceName: string;
  specialty: MentorSpecialtyCategory;
  location?: string;
  bio: string;
  servicesSummary: string;
  rateNote?: string;
  contactEmail: string;
  website?: string;
  userId?: string;
}): Promise<string> {
  const { db } = getFirebaseServices();
  const docRef = await addDoc(collection(db, APPROVED_MENTORS_COLLECTION), {
    displayName: input.displayName.trim(),
    practiceName: input.practiceName.trim(),
    specialty: input.specialty,
    location: input.location?.trim() || '',
    bio: input.bio.trim(),
    servicesSummary: input.servicesSummary.trim(),
    rateNote: input.rateNote?.trim() || '',
    contactEmail: input.contactEmail.trim(),
    website: input.website?.trim() || '',
    userId: input.userId?.trim() || '',
    isApproved: true,
    approvedAt: serverTimestamp(),
    createdAt: serverTimestamp(),
  });
  return docRef.id;
}

export async function listMentorRatings(): Promise<MentorRating[]> {
  const { db } = getFirebaseServices();
  try {
    const snap = await getDocs(
      query(collection(db, MENTOR_RATINGS_COLLECTION), orderBy('createdAt', 'desc'))
    );
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as MentorRating));
  } catch (error: any) {
    if (error?.code === 'permission-denied') {
      try {
        const publishedSnap = await getDocs(
          query(collection(db, MENTOR_RATINGS_COLLECTION), where('status', '==', 'published'))
        );
        return publishedSnap.docs
          .map((d) => ({ id: d.id, ...d.data() } as MentorRating))
          .sort((a, b) => toTimestampMs(b.createdAt) - toTimestampMs(a.createdAt));
      } catch {
        return [];
      }
    }
    return [];
  }
}

export async function submitMentorRating(input: {
  mentor: ApprovedMentor;
  reviewerUid: string;
  reviewerName: string;
  reviewerBusiness?: string;
  stars: number;
  tags: MentorRatingTag[];
  engagementType: MentorEngagementType;
  engagementReference?: string;
  verifiedEngagementConfirmed: boolean;
  comment: string;
}): Promise<{ id: string; status: MentorRatingStatus }> {
  const { db } = getFirebaseServices();

  if (!input.verifiedEngagementConfirmed) {
    throw new Error('Please confirm that you had a real working engagement with this mentor.');
  }
  if (input.stars < 1 || input.stars > 5) {
    throw new Error('Please select a star rating between 1 and 5.');
  }
  if (input.mentor.userId && input.mentor.userId === input.reviewerUid) {
    throw new Error('Mentors cannot rate their own profile.');
  }

  // Fair Dispute Buffer: 1- and 2-star ratings enter Mediation review before publication.
  const status: MentorRatingStatus = input.stars <= 2 ? 'pending_mediation' : 'published';

  const docRef = await addDoc(collection(db, MENTOR_RATINGS_COLLECTION), {
    mentorId: input.mentor.id,
    mentorUserId: input.mentor.userId || '',
    mentorName: input.mentor.displayName,
    reviewerUid: input.reviewerUid,
    reviewerName: input.reviewerName.trim() || 'Ogeemo Member',
    reviewerBusiness: input.reviewerBusiness?.trim() || '',
    stars: input.stars,
    tags: input.tags,
    engagementType: input.engagementType,
    engagementReference: input.engagementReference?.trim() || '',
    verifiedEngagementConfirmed: true,
    comment: input.comment.trim(),
    status,
    createdAt: serverTimestamp(),
  });

  return { id: docRef.id, status };
}

export async function replyToMentorRating(ratingId: string, replyText: string): Promise<void> {
  const { db } = getFirebaseServices();
  const trimmed = replyText.trim();
  if (!trimmed) {
    throw new Error('Please enter a response before posting.');
  }
  await updateDoc(doc(db, MENTOR_RATINGS_COLLECTION, ratingId), {
    mentorReply: trimmed,
    mentorRepliedAt: serverTimestamp(),
  });
}

export async function updateMentorRatingStatusAsFounder(
  ratingId: string,
  status: MentorRatingStatus,
  mediationNotes?: string
): Promise<void> {
  const { db } = getFirebaseServices();
  await updateDoc(doc(db, MENTOR_RATINGS_COLLECTION, ratingId), {
    status,
    mediationNotes: mediationNotes?.trim() || '',
  });
}
