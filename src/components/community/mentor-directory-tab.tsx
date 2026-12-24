'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { formatDistanceToNow } from 'date-fns';
import {
  AlertTriangle,
  BadgeCheck,
  Check,
  ExternalLink,
  LoaderCircle,
  Mail,
  MapPin,
  MessageSquare,
  Plus,
  Scale,
  Search,
  ShieldCheck,
  Star,
  ThumbsUp,
} from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import {
  createApprovedMentor,
  listApprovedMentors,
  listMentorRatings,
  MENTOR_ENGAGEMENT_TYPES,
  MENTOR_RATING_TAGS,
  MENTOR_SPECIALTY_CATEGORIES,
  MIN_REVIEWS_FOR_SCORE,
  replyToMentorRating,
  submitMentorRating,
  summarizeMentorRatings,
  updateMentorRatingStatusAsFounder,
  type ApprovedMentor,
  type MentorEngagementType,
  type MentorRating,
  type MentorRatingTag,
  type MentorSpecialtyCategory,
} from '@/services/mentor-rating-service';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

const STAR_LABELS: Record<number, string> = {
  1: '1 Star — Needs Mediation',
  2: '2 Stars — Below Expectations',
  3: '3 Stars — Solid Experience',
  4: '4 Stars — Very Good',
  5: '5 Stars — Outstanding',
};

function formatTimeAgo(ts: any): string {
  try {
    if (!ts) return 'Just now';
    const date = typeof ts?.toDate === 'function' ? ts.toDate() : new Date(ts);
    if (Number.isNaN(date.getTime())) return 'Recently';
    return formatDistanceToNow(date, { addSuffix: true });
  } catch {
    return 'Recently';
  }
}

interface MentorDirectoryTabProps {
  isFounder: boolean;
  isSuspended: boolean;
}

export function MentorDirectoryTab({ isFounder, isSuspended }: MentorDirectoryTabProps) {
  const { user } = useAuth();
  const { toast } = useToast();

  const [mentors, setMentors] = useState<ApprovedMentor[]>([]);
  const [ratings, setRatings] = useState<MentorRating[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [specialtyFilter, setSpecialtyFilter] = useState<string>('all');

  // Rate Mentor Dialog state
  const [ratingTarget, setRatingTarget] = useState<ApprovedMentor | null>(null);
  const [stars, setStars] = useState<number>(5);
  const [hoverStars, setHoverStars] = useState<number>(0);
  const [selectedTags, setSelectedTags] = useState<MentorRatingTag[]>([]);
  const [engagementType, setEngagementType] = useState<MentorEngagementType>(MENTOR_ENGAGEMENT_TYPES[0]);
  const [engagementReference, setEngagementReference] = useState('');
  const [verifiedConfirmed, setVerifiedConfirmed] = useState(false);
  const [comment, setComment] = useState('');
  const [isSubmittingRating, setIsSubmittingRating] = useState(false);

  // View Reviews Dialog state
  const [viewingMentor, setViewingMentor] = useState<ApprovedMentor | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [isSavingReplyId, setIsSavingReplyId] = useState<string | null>(null);
  const [isUpdatingStatusId, setIsUpdatingStatusId] = useState<string | null>(null);

  // Founder Add Approved Mentor Dialog state
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isCreatingMentor, setIsCreatingMentor] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPractice, setNewPractice] = useState('');
  const [newSpecialty, setNewSpecialty] = useState<MentorSpecialtyCategory>(MENTOR_SPECIALTY_CATEGORIES[0]);
  const [newLocation, setNewLocation] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newWebsite, setNewWebsite] = useState('');
  const [newRateNote, setNewRateNote] = useState('');
  const [newServices, setNewServices] = useState('');
  const [newBio, setNewBio] = useState('');

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [mentorList, ratingList] = await Promise.all([
        listApprovedMentors(),
        listMentorRatings(),
      ]);
      setMentors(mentorList);
      setRatings(ratingList);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Could not load Approved Mentors',
        description: error?.message || 'Please try refreshing the page.',
      });
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const ratingsByMentor = useMemo(() => {
    const map = new Map<string, MentorRating[]>();
    for (const r of ratings) {
      const list = map.get(r.mentorId) || [];
      list.push(r);
      map.set(r.mentorId, list);
    }
    return map;
  }, [ratings]);

  const filteredMentors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return mentors.filter((m) => {
      if (specialtyFilter !== 'all' && m.specialty !== specialtyFilter) return false;
      if (!q) return true;
      const haystack = `${m.displayName} ${m.practiceName} ${m.specialty} ${m.servicesSummary} ${m.bio} ${m.location || ''}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [mentors, searchQuery, specialtyFilter]);

  const openRateDialog = (mentor: ApprovedMentor) => {
    setRatingTarget(mentor);
    setStars(5);
    setHoverStars(0);
    setSelectedTags([]);
    setEngagementType(MENTOR_ENGAGEMENT_TYPES[0]);
    setEngagementReference('');
    setVerifiedConfirmed(false);
    setComment('');
  };

  const toggleTag = (tag: MentorRatingTag) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSubmitRating = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !ratingTarget) return;

    if (!verifiedConfirmed) {
      toast({
        variant: 'destructive',
        title: 'Verification Required',
        description: 'Please confirm that you completed a real working engagement with this mentor.',
      });
      return;
    }

    setIsSubmittingRating(true);
    try {
      const result = await submitMentorRating({
        mentor: ratingTarget,
        reviewerUid: user.uid,
        reviewerName: user.displayName || user.email || 'Ogeemo Member',
        stars,
        tags: selectedTags,
        engagementType,
        engagementReference,
        verifiedEngagementConfirmed: verifiedConfirmed,
        comment,
      });

      toast({
        title:
          result.status === 'pending_mediation'
            ? 'Submitted to Mediation Review'
            : 'Verified Rating Published',
        description:
          result.status === 'pending_mediation'
            ? '1- and 2-star ratings enter Ogeemo’s Mediation buffer first so the Lead Team and Mentor can address your concern fairly.'
            : `Thank you for rating ${ratingTarget.displayName}. Your verified member feedback helps the whole Ogeemo community.`,
      });

      setRatingTarget(null);
      await loadData();
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Could not submit rating',
        description: error?.message || 'Please try again.',
      });
    } finally {
      setIsSubmittingRating(false);
    }
  };

  const handlePostMentorReply = async (ratingId: string) => {
    const draft = (replyDrafts[ratingId] || '').trim();
    if (!draft) return;

    setIsSavingReplyId(ratingId);
    try {
      await replyToMentorRating(ratingId, draft);
      setReplyDrafts((prev) => ({ ...prev, [ratingId]: '' }));
      toast({ title: 'Reply posted', description: 'Your mentor response is now visible on this review.' });
      await loadData();
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Reply failed', description: error?.message });
    } finally {
      setIsSavingReplyId(null);
    }
  };

  const handleFounderStatusChange = async (ratingId: string, status: 'published' | 'dismissed') => {
    setIsUpdatingStatusId(ratingId);
    try {
      await updateMentorRatingStatusAsFounder(ratingId, status);
      toast({
        title: status === 'published' ? 'Review Published' : 'Review Dismissed',
        description:
          status === 'published'
            ? 'The mediated review is now visible on the mentor profile.'
            : 'The review has been dismissed after mediation.',
      });
      await loadData();
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Update failed', description: error?.message });
    } finally {
      setIsUpdatingStatusId(null);
    }
  };

  const handleCreateMentor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newPractice.trim() || !newEmail.trim() || !newBio.trim() || !newServices.trim()) {
      toast({
        variant: 'destructive',
        title: 'Missing details',
        description: 'Please fill in all required mentor fields.',
      });
      return;
    }

    setIsCreatingMentor(true);
    try {
      await createApprovedMentor({
        displayName: newName,
        practiceName: newPractice,
        specialty: newSpecialty,
        location: newLocation,
        contactEmail: newEmail,
        website: newWebsite,
        rateNote: newRateNote,
        servicesSummary: newServices,
        bio: newBio,
      });

      toast({
        title: 'Ogeemo Approved Mentor Added',
        description: `${newName} is now live in the Approved Mentors directory.`,
      });

      setNewName('');
      setNewPractice('');
      setNewSpecialty(MENTOR_SPECIALTY_CATEGORIES[0]);
      setNewLocation('');
      setNewEmail('');
      setNewWebsite('');
      setNewRateNote('');
      setNewServices('');
      setNewBio('');
      setIsAddOpen(false);
      await loadData();
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Could not add mentor',
        description: error?.message || 'Check Firestore permissions and try again.',
      });
    } finally {
      setIsCreatingMentor(false);
    }
  };

  const activeStarValue = hoverStars || stars;
  const viewingMentorRatings = viewingMentor ? ratingsByMentor.get(viewingMentor.id) || [] : [];
  const viewingSummary = summarizeMentorRatings(viewingMentorRatings);

  return (
    <div className="space-y-6">
      {/* Program Summary Banner */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-4 md:p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-bold text-foreground">
            <BadgeCheck className="h-4 w-4 text-amber-500 shrink-0" />
            <span>Ogeemo Approved Mentors · Verified Member Ratings</span>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed max-w-3xl">
            Every mentor below is vetted by Ogeemo, contracts directly with you ($0 marketplace cut), and earns peer ratings only from verified working engagements. Numeric star scores appear once a mentor reaches {MIN_REVIEWS_FOR_SCORE}+ verified reviews; 1- and 2-star ratings go through Ogeemo’s Mediation Protocol first.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button asChild variant="outline" size="sm" className="h-9 text-xs font-semibold">
            <Link href="/support/mentor-mediation">
              <Scale className="h-3.5 w-3.5 mr-1.5" />
              Mediation Protocol
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm" className="h-9 text-xs font-semibold">
            <Link href="/partners#become-a-mentor">
              Become a Mentor
            </Link>
          </Button>
          {isFounder && (
            <Button
              type="button"
              size="sm"
              onClick={() => setIsAddOpen(true)}
              className="h-9 text-xs font-bold"
            >
              <Plus className="h-3.5 w-3.5 mr-1.5" />
              Add Approved Mentor
            </Button>
          )}
        </div>
      </div>

      {/* Search & Specialty Filter */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search mentors by name, firm, service, or city..."
            className="pl-9 h-10 text-sm"
          />
        </div>
        <Select value={specialtyFilter} onValueChange={setSpecialtyFilter}>
          <SelectTrigger className="w-full sm:w-[240px] h-10 text-sm">
            <SelectValue placeholder="All Specialties" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Specialties</SelectItem>
            {MENTOR_SPECIALTY_CATEGORIES.map((spec) => (
              <SelectItem key={spec} value={spec}>
                {spec}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Mentor List */}
      {isLoading ? (
        <Card className="border border-slate-200 dark:border-slate-800 p-10 text-center">
          <LoaderCircle className="h-6 w-6 animate-spin text-primary mx-auto mb-2" />
          <p className="text-sm text-muted-foreground">Loading Ogeemo Approved Mentors...</p>
        </Card>
      ) : filteredMentors.length === 0 ? (
        <Card className="border border-slate-200 dark:border-slate-800 bg-card p-8 md:p-10 text-center space-y-4">
          <div className="h-12 w-12 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
            <BadgeCheck className="h-7 w-7" />
          </div>
          <div className="space-y-1.5 max-w-xl mx-auto">
            <h3 className="text-lg font-bold font-headline text-foreground">
              {mentors.length === 0
                ? 'The Ogeemo Approved Mentor Directory is Ready for Founders & Advisors'
                : 'No mentors match your current filter'}
            </h3>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {mentors.length === 0
                ? 'Approved CPAs, bookkeepers, operations coaches, and consultants appear here with their verified Ogeemo Approved shield, direct service offerings, and member-verified star ratings.'
                : 'Try clearing your search or switching to All Specialties.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            {isFounder && mentors.length === 0 && (
              <Button type="button" onClick={() => setIsAddOpen(true)} className="font-bold">
                <Plus className="h-4 w-4 mr-1.5" />
                Add First Approved Mentor
              </Button>
            )}
            <Button asChild variant="outline">
              <Link href="/partners#become-a-mentor">Apply to Become an Ogeemo Approved Mentor</Link>
            </Button>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filteredMentors.map((mentor) => {
            const mentorRatings = ratingsByMentor.get(mentor.id) || [];
            const summary = summarizeMentorRatings(mentorRatings);
            const isOwnProfile = Boolean(user?.uid && mentor.userId && mentor.userId === user.uid);

            return (
              <Card
                key={mentor.id}
                className="border border-slate-200 dark:border-slate-800 bg-card shadow-sm flex flex-col justify-between"
              >
                <CardHeader className="space-y-3 pb-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                        <BadgeCheck className="h-4 w-4 text-amber-500 shrink-0" />
                        <span>Ogeemo Approved Mentor</span>
                      </div>
                      <CardTitle className="text-xl font-bold font-headline text-foreground">
                        {mentor.displayName}
                      </CardTitle>
                      <CardDescription className="text-xs font-medium flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span>{mentor.practiceName}</span>
                        <span>·</span>
                        <span className="text-primary font-semibold">{mentor.specialty}</span>
                        {mentor.location && (
                          <>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3 w-3" />
                              {mentor.location}
                            </span>
                          </>
                        )}
                      </CardDescription>
                    </div>
                  </div>

                  {/* Verified Member Rating Strip */}
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 p-3 space-y-2.5">
                    {summary.meetsDisplayThreshold && summary.averageStars !== null ? (
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-lg font-bold font-mono tabular-nums text-foreground">
                            {summary.averageStars.toFixed(1)}
                          </span>
                          <div className="flex items-center gap-0.5">
                            {[1, 2, 3, 4, 5].map((n) => (
                              <Star
                                key={n}
                                className={cn(
                                  'h-3.5 w-3.5',
                                  n <= Math.round(summary.averageStars || 0)
                                    ? 'fill-amber-400 text-amber-400'
                                    : 'text-slate-300 dark:text-slate-600'
                                )}
                              />
                            ))}
                          </div>
                          <span className="text-xs text-muted-foreground tabular-nums">
                            ({summary.publishedCount} verified{' '}
                            {summary.publishedCount === 1 ? 'review' : 'reviews'})
                          </span>
                        </div>
                        <ThumbsUp className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-foreground">
                          Ogeemo Approved · New Mentor
                        </span>
                        <span className="text-muted-foreground tabular-nums">
                          {summary.publishedCount}/{MIN_REVIEWS_FOR_SCORE} verified reviews
                        </span>
                      </div>
                    )}

                    {summary.topTags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {summary.topTags.map(({ tag, count }) => (
                          <span
                            key={tag}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 bg-background px-2 py-0.5 text-[11px] font-medium text-foreground"
                          >
                            <span>{tag}</span>
                            <span className="font-mono text-emerald-700 dark:text-emerald-400 font-bold tabular-nums">
                              {count}
                            </span>
                          </span>
                        ))}
                      </div>
                    )}

                    {isFounder && summary.pendingMediationCount > 0 && (
                      <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        {summary.pendingMediationCount} review pending mediation review
                      </p>
                    )}
                  </div>
                </CardHeader>

                <CardContent className="space-y-3 text-sm pb-4">
                  <p className="text-muted-foreground leading-relaxed">{mentor.bio}</p>
                  <div className="space-y-1">
                    <p className="text-xs font-bold uppercase tracking-wider text-foreground">
                      Services Offered
                    </p>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {mentor.servicesSummary}
                    </p>
                  </div>
                  {mentor.rateNote && (
                    <p className="text-xs text-muted-foreground">
                      <strong className="text-foreground">Rates:</strong> {mentor.rateNote}
                    </p>
                  )}
                </CardContent>

                <CardFooter className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 p-4 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      disabled={isSuspended || isOwnProfile}
                      onClick={() => openRateDialog(mentor)}
                      className="h-8 text-xs font-bold"
                    >
                      <Star className="h-3.5 w-3.5 mr-1.5" />
                      {isOwnProfile ? 'Your Profile' : 'Rate Mentor'}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setViewingMentor(mentor)}
                      className="h-8 text-xs font-semibold"
                    >
                      <MessageSquare className="h-3.5 w-3.5 mr-1.5" />
                      Reviews ({summary.publishedCount})
                    </Button>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button asChild variant="ghost" size="sm" className="h-8 px-2.5 text-xs">
                      <a href={`mailto:${mentor.contactEmail}`}>
                        <Mail className="h-3.5 w-3.5 mr-1" />
                        Email
                      </a>
                    </Button>
                    {mentor.website && (
                      <Button asChild variant="ghost" size="sm" className="h-8 px-2.5 text-xs">
                        <a
                          href={
                            mentor.website.startsWith('http')
                              ? mentor.website
                              : `https://${mentor.website}`
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <ExternalLink className="h-3.5 w-3.5 mr-1" />
                          Site
                        </a>
                      </Button>
                    )}
                  </div>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}

      {/* Rate Mentor Dialog (Facebook Marketplace simplicity + Ogeemo guardrails) */}
      <Dialog open={Boolean(ratingTarget)} onOpenChange={(open) => !open && setRatingTarget(null)}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          {ratingTarget && (
            <form onSubmit={handleSubmitRating} className="space-y-5">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 font-headline text-xl">
                  <BadgeCheck className="h-5 w-5 text-amber-500 shrink-0" />
                  Rate {ratingTarget.displayName}
                </DialogTitle>
                <DialogDescription>
                  Share verified feedback from your working engagement with {ratingTarget.practiceName}.
                </DialogDescription>
              </DialogHeader>

              {/* Star Selector */}
              <div className="space-y-2">
                <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  1. Overall Experience
                </Label>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setStars(value)}
                      onMouseEnter={() => setHoverStars(value)}
                      onMouseLeave={() => setHoverStars(0)}
                      aria-label={`Rate ${value} out of 5 stars`}
                      className="p-1 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-transform hover:scale-110"
                    >
                      <Star
                        className={cn(
                          'h-8 w-8 transition-colors',
                          value <= activeStarValue
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-slate-300 dark:text-slate-600'
                        )}
                      />
                    </button>
                  ))}
                  <span className="ml-2 text-sm font-semibold text-foreground">
                    {STAR_LABELS[activeStarValue]}
                  </span>
                </div>
              </div>

              {/* Mediation-First Fairness Buffer for 1–2 Star Ratings */}
              {stars <= 2 && (
                <div className="rounded-xl border border-amber-400/60 bg-amber-50 dark:bg-amber-950/40 p-4 space-y-2.5 text-xs text-amber-950 dark:text-amber-100">
                  <div className="flex items-start gap-2.5">
                    <Scale className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-bold">Mediation-First Fair Dispute Buffer</p>
                      <p className="leading-relaxed">
                        To protect both members and ethical advisors, 1- and 2-star ratings enter Ogeemo’s Mediation review first instead of publishing immediately. You can also open a formal Mediation request right now so our Lead Team can help resolve the issue personally.
                      </p>
                    </div>
                  </div>
                  <Button asChild type="button" variant="outline" size="sm" className="h-8 text-xs font-semibold bg-background">
                    <Link href="/support/mentor-mediation">
                      Open Mentor Mediation Protocol
                    </Link>
                  </Button>
                </div>
              )}

              {/* Quick Feedback Trait Tags */}
              <div className="space-y-2">
                <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  2. What Stood Out? (Optional Tags)
                </Label>
                <div className="flex flex-wrap gap-2">
                  {MENTOR_RATING_TAGS.map((tag) => {
                    const active = selectedTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleTag(tag)}
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors',
                          active
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-slate-200 dark:border-slate-700 bg-background text-foreground hover:bg-slate-100 dark:hover:bg-slate-800'
                        )}
                      >
                        {active && <Check className="h-3 w-3" />}
                        <span>{tag}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Verified Engagement Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="engagement-type" className="text-xs font-semibold">
                    Engagement Type
                  </Label>
                  <Select
                    value={engagementType}
                    onValueChange={(val) => setEngagementType(val as MentorEngagementType)}
                  >
                    <SelectTrigger id="engagement-type" className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {MENTOR_ENGAGEMENT_TYPES.map((type) => (
                        <SelectItem key={type} value={type} className="text-xs">
                          {type}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="engagement-ref" className="text-xs font-semibold">
                    Invoice or Project Ref (Optional)
                  </Label>
                  <Input
                    id="engagement-ref"
                    value={engagementReference}
                    onChange={(e) => setEngagementReference(e.target.value)}
                    placeholder="e.g. INV-1042 or Q4 Review"
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              {/* Comment */}
              <div className="space-y-1.5">
                <Label htmlFor="rating-comment" className="text-xs font-semibold">
                  Brief Feedback (Optional)
                </Label>
                <Textarea
                  id="rating-comment"
                  rows={3}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Focus on responsiveness, pricing clarity, and practical helpfulness..."
                  className="text-sm resize-none"
                />
                <p className="text-[11px] text-muted-foreground">
                  Keep comments focused on communication, clarity, and working experience (not guaranteed tax or legal outcomes).
                </p>
              </div>

              {/* Verified Engagement Confirmation */}
              <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={verifiedConfirmed}
                  onChange={(e) => setVerifiedConfirmed(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary"
                />
                <span className="text-xs text-foreground leading-relaxed">
                  <strong>Verified engagement confirmation:</strong> I confirm I had an actual working engagement or consultation with this mentor (not just an initial inquiry).
                </span>
              </label>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setRatingTarget(null)}
                  disabled={isSubmittingRating}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={isSubmittingRating} className="font-bold">
                  {isSubmittingRating && <LoaderCircle className="h-4 w-4 mr-2 animate-spin" />}
                  {stars <= 2 ? 'Submit for Mediation Review' : 'Publish Verified Rating'}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* View Reviews & Mentor Right-of-Reply Dialog */}
      <Dialog open={Boolean(viewingMentor)} onOpenChange={(open) => !open && setViewingMentor(null)}>
        <DialogContent className="sm:max-w-2xl max-h-[88vh] overflow-y-auto">
          {viewingMentor && (
            <div className="space-y-5">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 font-headline text-xl">
                  <BadgeCheck className="h-5 w-5 text-amber-500 shrink-0" />
                  {viewingMentor.displayName} — Member Reviews
                </DialogTitle>
                <DialogDescription>
                  {viewingSummary.meetsDisplayThreshold && viewingSummary.averageStars !== null
                    ? `${viewingSummary.averageStars.toFixed(1)} out of 5 stars across ${viewingSummary.publishedCount} verified member engagements.`
                    : `Ogeemo Approved · New Mentor (${viewingSummary.publishedCount} of ${MIN_REVIEWS_FOR_SCORE} verified reviews before numeric average displays).`}
                </DialogDescription>
              </DialogHeader>

              {viewingMentorRatings.length === 0 ? (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-8 text-center space-y-2">
                  <p className="text-sm font-semibold text-foreground">No verified reviews yet</p>
                  <p className="text-xs text-muted-foreground">
                    Worked with {viewingMentor.displayName}? Be the first verified member to share your experience.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {viewingMentorRatings.map((review) => {
                    const isRatedMentor = Boolean(
                      user?.uid && viewingMentor.userId && viewingMentor.userId === user.uid
                    );
                    const isPending = review.status === 'pending_mediation';

                    return (
                      <div
                        key={review.id}
                        className={cn(
                          'rounded-xl border p-4 space-y-3',
                          isPending
                            ? 'border-amber-400/60 bg-amber-50/50 dark:bg-amber-950/30'
                            : 'border-slate-200 dark:border-slate-800 bg-card'
                        )}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <div className="flex items-center gap-0.5">
                              {[1, 2, 3, 4, 5].map((n) => (
                                <Star
                                  key={n}
                                  className={cn(
                                    'h-3.5 w-3.5',
                                    n <= review.stars
                                      ? 'fill-amber-400 text-amber-400'
                                      : 'text-slate-300 dark:text-slate-600'
                                  )}
                                />
                              ))}
                            </div>
                            <span className="text-xs font-bold text-foreground">
                              {review.reviewerName}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                              <ShieldCheck className="h-3 w-3" />
                              Verified Engagement
                            </span>
                          </div>
                          <span className="text-[11px] text-muted-foreground">
                            {formatTimeAgo(review.createdAt)}
                          </span>
                        </div>

                        <p className="text-xs text-muted-foreground">
                          <strong className="text-foreground">Engagement:</strong> {review.engagementType}
                          {review.engagementReference ? ` · Ref: ${review.engagementReference}` : ''}
                        </p>

                        {review.tags && review.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {review.tags.map((tag) => (
                              <span
                                key={tag}
                                className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 py-0.5 text-[11px] font-medium text-foreground"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}

                        {review.comment && (
                          <p className="text-sm text-foreground leading-relaxed">{review.comment}</p>
                        )}

                        {isPending && (
                          <div className="rounded-lg border border-amber-400/50 bg-amber-100/60 dark:bg-amber-950/60 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-amber-950 dark:text-amber-200">
                              Held in Mediation Review (not visible to public members yet)
                            </span>
                            {isFounder && (
                              <div className="flex items-center gap-2">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={isUpdatingStatusId === review.id}
                                  onClick={() => handleFounderStatusChange(review.id, 'published')}
                                  className="h-7 text-xs"
                                >
                                  Publish
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="destructive"
                                  disabled={isUpdatingStatusId === review.id}
                                  onClick={() => handleFounderStatusChange(review.id, 'dismissed')}
                                  className="h-7 text-xs"
                                >
                                  Dismiss
                                </Button>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Mentor Right of Reply */}
                        {review.mentorReply ? (
                          <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 p-3 space-y-1">
                            <p className="text-[11px] font-bold text-primary">
                              Mentor Response — {viewingMentor.displayName}
                            </p>
                            <p className="text-xs text-muted-foreground leading-relaxed">
                              {review.mentorReply}
                            </p>
                          </div>
                        ) : (
                          isRatedMentor && (
                            <div className="pt-2 space-y-2 border-t border-slate-200 dark:border-slate-800">
                              <Label className="text-xs font-semibold">
                                Post a Mentor Reply (Right of Reply)
                              </Label>
                              <div className="flex gap-2">
                                <Input
                                  value={replyDrafts[review.id] || ''}
                                  onChange={(e) =>
                                    setReplyDrafts((prev) => ({ ...prev, [review.id]: e.target.value }))
                                  }
                                  placeholder="Write a respectful, transparent response..."
                                  className="h-9 text-xs"
                                />
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={
                                    isSavingReplyId === review.id ||
                                    !(replyDrafts[review.id] || '').trim()
                                  }
                                  onClick={() => handlePostMentorReply(review.id)}
                                  className="h-9 text-xs font-bold shrink-0"
                                >
                                  {isSavingReplyId === review.id ? 'Saving...' : 'Reply'}
                                </Button>
                              </div>
                            </div>
                          )
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Founder Add Approved Mentor Dialog */}
      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <form onSubmit={handleCreateMentor} className="space-y-4">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 font-headline text-xl">
                <BadgeCheck className="h-5 w-5 text-amber-500" />
                Add Ogeemo Approved Mentor
              </DialogTitle>
              <DialogDescription>
                Approve a vetted advisor to display the Ogeemo Approved badge in the Community Mentor Directory.
              </DialogDescription>
            </DialogHeader>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="mentor-name" className="text-xs font-semibold">Full Name *</Label>
                <Input
                  id="mentor-name"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Jane Doe, CPA"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="mentor-practice" className="text-xs font-semibold">Practice / Firm *</Label>
                <Input
                  id="mentor-practice"
                  required
                  value={newPractice}
                  onChange={(e) => setNewPractice(e.target.value)}
                  placeholder="Northstar Advisory Inc."
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="mentor-specialty" className="text-xs font-semibold">Specialty *</Label>
                <Select
                  value={newSpecialty}
                  onValueChange={(v) => setNewSpecialty(v as MentorSpecialtyCategory)}
                >
                  <SelectTrigger id="mentor-specialty">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MENTOR_SPECIALTY_CATEGORIES.map((s) => (
                      <SelectItem key={s} value={s}>{s}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="mentor-location" className="text-xs font-semibold">Location</Label>
                <Input
                  id="mentor-location"
                  value={newLocation}
                  onChange={(e) => setNewLocation(e.target.value)}
                  placeholder="Calgary, AB · Remote across Canada"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="mentor-email" className="text-xs font-semibold">Contact Email *</Label>
                <Input
                  id="mentor-email"
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="jane@firm.ca"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="mentor-website" className="text-xs font-semibold">Website</Label>
                <Input
                  id="mentor-website"
                  value={newWebsite}
                  onChange={(e) => setNewWebsite(e.target.value)}
                  placeholder="https://firm.ca"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="mentor-rates" className="text-xs font-semibold">Rate Transparency Note</Label>
              <Input
                id="mentor-rates"
                value={newRateNote}
                onChange={(e) => setNewRateNote(e.target.value)}
                placeholder="e.g. Fixed-fee BKS cleanup from $450 CAD · Advisory $150/hr"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="mentor-services" className="text-xs font-semibold">Services Offered *</Label>
              <Input
                id="mentor-services"
                required
                value={newServices}
                onChange={(e) => setNewServices(e.target.value)}
                placeholder="BKS General Ledger setup, GST/HST filings, year-end prep"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="mentor-bio" className="text-xs font-semibold">Short Bio *</Label>
              <Textarea
                id="mentor-bio"
                required
                rows={3}
                value={newBio}
                onChange={(e) => setNewBio(e.target.value)}
                placeholder="Practical background and the types of small businesses they love helping..."
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsAddOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isCreatingMentor} className="font-bold">
                {isCreatingMentor && <LoaderCircle className="h-4 w-4 mr-2 animate-spin" />}
                Approve &amp; Publish Mentor
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
