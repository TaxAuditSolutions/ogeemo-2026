'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { formatDistanceToNow } from 'date-fns';
import {
  AlertTriangle,
  BadgeCheck,
  Crown,
  FileText,
  Flag,
  Globe,
  Lock,
  MessageSquare,
  Plus,
  Send,
  ShieldAlert,
  ShieldCheck,
  ThumbsUp,
} from 'lucide-react';
import { MentorDirectoryTab } from '@/components/community/mentor-directory-tab';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { useAuth } from '@/context/auth-context';
import { useUserPreferences } from '@/hooks/use-user-preferences';
import { useToast } from '@/hooks/use-toast';
import { getUserProfile } from '@/core/user-profile-service';
import { resolveDefaultExpanded } from '@/lib/progressive-disclosure';
import { notifyFounderForumPost, notifyFeedbackSubmission } from '@/app/actions/notification-actions';
import { submitFeedback } from '@/services/feedback-service';
import {
  addThreadReply,
  createCommunityThread,
  getUserForumStanding,
  listCommunityThreads,
  listThreadReplies,
  recordConductViolationAsFounder,
  reportDisrespectfulThread,
  toggleThreadUpvote,
  updateThreadStatusAsFounder,
  type CommunityReply,
  type CommunityThread,
  type ForumCategory,
  type ForumChannel,
  type ForumStanding,
  type ForumThreadStatus,
  type ForumVisibility,
} from '@/services/community-service';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';

const CATEGORY_LABELS: Record<ForumCategory, string> = {
  general: 'General Discussion',
  operations: 'Operations & Workflows',
  bookkeeping_tax: 'Bookkeeping & Tax Prep',
  partnerships: 'Partnerships & Referrals',
  roadmap: 'Feature Idea & Roadmap Vote',
  bug_report: 'Bug Report',
  founder_qa: 'Question for Founders',
};

const STATUS_LABELS: Record<ForumThreadStatus, { label: string; className: string }> = {
  open: { label: 'Open', className: 'bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/20' },
  founder_replied: { label: 'Founder Replied', className: 'bg-primary/15 text-primary border-primary/30' },
  planned: { label: 'Planned on Roadmap', className: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' },
  resolved: { label: 'Resolved', className: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30' },
  pinned: { label: 'Pinned', className: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' },
  removed: { label: 'Removed (Conduct Policy)', className: 'bg-destructive/15 text-destructive border-destructive/30' },
};

export function CommunityForumView() {
  const { user, accessLevel, isMasterTenant } = useAuth();
  const { preferences } = useUserPreferences();
  const { toast } = useToast();

  const isFounder = Boolean(isMasterTenant && accessLevel === 'super_admin');
  const rolePreset = (preferences as any)?.rolePreset ?? 'default';

  const [activeChannel, setActiveChannel] = useState<ForumChannel>('member_to_member');
  const [showMentorsTab, setShowMentorsTab] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [myPostsOnly, setMyPostsOnly] = useState(false);
  const [founderInboxOnly, setFounderInboxOnly] = useState(false);

  const [threads, setThreads] = useState<CommunityThread[]>([]);
  const [isLoadingThreads, setIsLoadingThreads] = useState(true);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [repliesByThread, setRepliesByThread] = useState<Record<string, CommunityReply[]>>({});
  const [replyDraftsByThread, setReplyDraftsByThread] = useState<Record<string, string>>({});
  const [isSubmittingReply, setIsSubmittingReply] = useState(false);
  const [confirmingReportId, setConfirmingReportId] = useState<string | null>(null);
  const [confirmingStrikeId, setConfirmingStrikeId] = useState<string | null>(null);

  const [displayName, setDisplayName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [orgId, setOrgId] = useState('');
  const [authorBadge, setAuthorBadge] = useState<'founder' | 'founding_member' | 'mentor' | 'member'>('member');
  const [standing, setStanding] = useState<ForumStanding>('good');
  const [offenseCount, setOffenseCount] = useState(0);
  const [moderationNote, setModerationNote] = useState<string | undefined>(undefined);

  const [composerOpen, setComposerOpen] = useState(false);
  const [postChannel, setPostChannel] = useState<ForumChannel>('member_to_member');
  const [postTitle, setPostTitle] = useState('');
  const [postBody, setPostBody] = useState('');
  const [showAdvancedOptions, setShowAdvancedOptions] = useState(() =>
    resolveDefaultExpanded('communityPostTopicAndPrivacy', rolePreset)
  );
  const [postCategory, setPostCategory] = useState<ForumCategory>('general');
  const [postVisibility, setPostVisibility] = useState<ForumVisibility>('private_founders');
  const [hideCompanyName, setHideCompanyName] = useState(false);
  const [isSubmittingPost, setIsSubmittingPost] = useState(false);
  const [showRulesCard, setShowRulesCard] = useState(false);


  const loadContextAndThreads = useCallback(async () => {
    if (!user?.uid) return;
    setIsLoadingThreads(true);
    try {
      const [profile, standingInfo] = await Promise.all([
        getUserProfile(user.uid).catch(() => null),
        getUserForumStanding(user.uid).catch(() => ({
          standing: 'good' as ForumStanding,
          offenseCount: 0,
          moderationNote: undefined,
        })),
      ]);

      const resolvedName =
        profile?.displayName || user.displayName || user.email?.split('@')[0] || 'Ogeemo Member';
      const resolvedCompany = profile?.companyName || '';
      const resolvedOrgId = profile?.orgId || '';
      const resolvedBadge: 'founder' | 'founding_member' | 'mentor' | 'member' = isFounder
        ? 'founder'
        : profile?.is_mentor_certified
          ? 'mentor'
          : profile?.is_founder
            ? 'founding_member'
            : 'member';

      setDisplayName(resolvedName);
      setCompanyName(resolvedCompany);
      setOrgId(resolvedOrgId);
      setAuthorBadge(resolvedBadge);
      setStanding(standingInfo.standing);
      setOffenseCount(standingInfo.offenseCount);
      setModerationNote(standingInfo.moderationNote);

      const loaded = await listCommunityThreads({
        currentUid: user.uid,
        currentOrgId: resolvedOrgId,
        isFounder,
      });
      setThreads(loaded);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Could not load Community Forum',
        description: err?.message || 'Please try refreshing the page.',
      });
    } finally {
      setIsLoadingThreads(false);
    }
  }, [user, isFounder, toast]);

  useEffect(() => {
    loadContextAndThreads();
  }, [loadContextAndThreads]);

  const handleSwitchChannel = (nextChannel: ForumChannel) => {
    setActiveChannel(nextChannel);
    setCategoryFilter('all');
    if (composerOpen) {
      setPostChannel(nextChannel);
      setPostCategory(nextChannel === 'member_to_founders' ? 'founder_qa' : 'general');
      setPostVisibility(nextChannel === 'member_to_founders' ? 'private_founders' : 'community');
    }
  };

  const handleOpenComposer = (channel: ForumChannel) => {
    setActiveChannel(channel);
    setPostChannel(channel);
    setPostCategory(channel === 'member_to_founders' ? 'founder_qa' : 'general');
    setPostVisibility(channel === 'member_to_founders' ? 'private_founders' : 'community');
    setComposerOpen(true);
  };

  const loadRepliesForThread = async (threadId: string) => {
    try {
      const list = await listThreadReplies(threadId);
      setRepliesByThread((prev) => ({ ...prev, [threadId]: list }));
    } catch {
      // ignore
    }
  };

  const handleSelectThread = (threadId: string) => {
    const next = selectedThreadId === threadId ? null : threadId;
    setSelectedThreadId(next);
    if (next && !repliesByThread[next]) {
      loadRepliesForThread(next);
    }
  };

  const filteredThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return threads.filter((t) => {
      if (t.channel !== activeChannel) return false;
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      if (myPostsOnly && t.authorUid !== user?.uid) return false;
      if (founderInboxOnly && t.status !== 'open') return false;
      if (q) {
        const haystack = `${t.title} ${t.body} ${t.authorName} ${t.authorCompanyName || ''}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [threads, activeChannel, categoryFilter, myPostsOnly, founderInboxOnly, searchQuery, user?.uid]);

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.uid) return;
    if (postTitle.trim().length < 3 || postBody.trim().length < 10) {
      toast({
        variant: 'destructive',
        title: 'Please complete your post',
        description: 'Enter a clear title (at least 3 characters) and message (at least 10 characters).',
      });
      return;
    }

    setIsSubmittingPost(true);
    try {
      const effectiveVisibility: ForumVisibility =
        postChannel === 'member_to_member' ? 'community' : postVisibility;

      const created = await createCommunityThread({
        channel: postChannel,
        visibility: effectiveVisibility,
        category: postCategory,
        title: postTitle,
        body: postBody,
        authorUid: user.uid,
        authorName: displayName || 'Ogeemo Member',
        authorCompanyName: companyName,
        hideCompanyName,
        authorBadge,
        orgId,
      });

      if (postChannel === 'member_to_founders') {
        const legacyType: 'bug' | 'feature' | 'general' =
          postCategory === 'bug_report'
            ? 'bug'
            : postCategory === 'roadmap'
              ? 'feature'
              : 'general';
        submitFeedback({
          reporterName: displayName || 'Ogeemo Member',
          topic: postTitle.trim(),
          type: legacyType,
          feedback: postBody.trim(),
          date: new Date().toISOString(),
          userId: user.uid,
        }).catch(() => {});

        notifyFounderForumPost({
          authorName: displayName || 'Ogeemo Member',
          companyName: hideCompanyName ? undefined : companyName,
          category: CATEGORY_LABELS[postCategory],
          visibility: effectiveVisibility,
          title: postTitle.trim(),
          body: postBody.trim(),
          submittedAt: new Date().toISOString(),
        }).catch(() => {
          notifyFeedbackSubmission({
            reporterName: displayName || 'Ogeemo Member',
            topic: postTitle.trim(),
            type: legacyType,
            feedback: postBody.trim(),
            submittedAt: new Date().toISOString(),
          }).catch(() => {});
        });
      }

      setThreads((prev) => [created, ...prev]);
      setActiveChannel(postChannel);
      setPostTitle('');
      setPostBody('');
      setComposerOpen(false);
      toast({
        title: postChannel === 'member_to_founders' ? 'Sent to Founders' : 'Posted to Community',
        description:
          postChannel === 'member_to_founders' && effectiveVisibility === 'private_founders'
            ? 'Your private thread is visible only to you, your organization, and the Ogeemo Founders.'
            : 'Your discussion is now live in the forum.',
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Unable to publish post',
        description: err?.message || 'An unexpected error occurred.',
      });
    } finally {
      setIsSubmittingPost(false);
    }
  };

  const handleAddReply = async (thread: CommunityThread) => {
    const draft = (replyDraftsByThread[thread.id] || '').trim();
    if (!user?.uid || !draft) return;
    setIsSubmittingReply(true);
    try {
      const reply = await addThreadReply({
        threadId: thread.id,
        body: draft,
        authorUid: user.uid,
        authorName: displayName || 'Ogeemo Member',
        authorCompanyName: companyName,
        orgId,
        isFounderReply: isFounder,
      });
      setRepliesByThread((prev) => ({
        ...prev,
        [thread.id]: [...(prev[thread.id] || []), reply],
      }));
      setThreads((prev) =>
        prev.map((t) =>
          t.id === thread.id
            ? {
                ...t,
                replyCount: t.replyCount + 1,
                status: isFounder ? 'founder_replied' : t.status,
              }
            : t
        )
      );
      setReplyDraftsByThread((prev) => ({ ...prev, [thread.id]: '' }));
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Reply failed',
        description: err?.message || 'Could not post reply.',
      });
    } finally {
      setIsSubmittingReply(false);
    }
  };

  const handleToggleUpvote = async (thread: CommunityThread) => {
    if (!user?.uid) return;
    const currentlyUpvoted = thread.upvoteUids.includes(user.uid);
    try {
      await toggleThreadUpvote({
        threadId: thread.id,
        uid: user.uid,
        currentlyUpvoted,
      });
      setThreads((prev) =>
        prev.map((t) =>
          t.id === thread.id
            ? {
                ...t,
                upvoteUids: currentlyUpvoted
                  ? t.upvoteUids.filter((id) => id !== user.uid)
                  : [...t.upvoteUids, user.uid],
                upvoteCount: Math.max(0, t.upvoteCount + (currentlyUpvoted ? -1 : 1)),
              }
            : t
        )
      );
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Could not update vote',
        description: err?.message || 'Please try again.',
      });
    }
  };

  const handleReportThread = async (thread: CommunityThread) => {
    if (!user?.uid) return;
    try {
      await reportDisrespectfulThread({
        threadId: thread.id,
        reporterUid: user.uid,
        reason: 'Reported for review under the Respectful Conduct Policy',
      });
      toast({
        title: 'Post reported to Founders',
        description: 'Thank you for helping keep the Ogeemo Community respectful.',
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Could not report post',
        description: err?.message || 'Please try again.',
      });
    }
  };

  const handleFounderModerationStrike = async (thread: CommunityThread) => {
    if (!isFounder) return;
    try {
      const result = await recordConductViolationAsFounder({
        targetUid: thread.authorUid,
        threadId: thread.id,
        note: `Post "${thread.title}" removed for violating the Ogeemo Community Respectful Conduct Policy.`,
      });
      setThreads((prev) => prev.map((t) => (t.id === thread.id ? { ...t, status: 'removed' } : t)));
      toast({
        title:
          result.newStanding === 'suspended'
            ? 'Member Forum Access Suspended (Repeated Offense)'
            : 'Warning Issued & Post Removed (1st Offense)',
        description: `Offense #${result.offenseCount} recorded for ${thread.authorName}.`,
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Moderation action failed',
        description: err?.message || 'Please try again.',
      });
    }
  };

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b pb-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <Badge className="bg-primary/15 text-primary border-primary/30 uppercase tracking-widest text-[10px] font-bold">
              Free for All Active Ogeemo Users
            </Badge>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-6 px-2 text-xs text-muted-foreground hover:text-primary"
              onClick={() => setShowRulesCard((v) => !v)}
            >
              <ShieldCheck className="h-3.5 w-3.5 mr-1 text-primary" />
              {showRulesCard ? 'Hide Community Rules' : 'Respectful Conduct Rules'}
            </Button>
          </div>
          <h1 className="flex items-center gap-3 text-3xl font-bold font-headline text-primary tracking-tight">
            <OgeemoIcon name="ogeemo-community" className="h-10 w-10" />
            <span>Ogeemo Community &amp; Founders Forum</span>
          </h1>
          <p className="text-sm text-muted-foreground">
            One unified hub for <strong>Member to Member</strong> peer discussions, <strong>Member to Founders</strong> feedback, and the <strong>Ogeemo Approved Mentors</strong> directory with verified member ratings. Every user on an active Ogeemo client account has full access.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isFounder && (
            <Button asChild variant="outline" size="sm">
              <Link href="/reports/feedback">
                <FileText className="mr-1.5 h-4 w-4" /> Legacy Feedback Log
              </Link>
            </Button>
          )}
          {standing !== 'suspended' && (
            <Button
              type="button"
              onClick={() => {
                setShowMentorsTab(false);
                handleOpenComposer(activeChannel);
              }}
              className="font-bold"
            >
              <Plus className="mr-1.5 h-4 w-4" />
              {activeChannel === 'member_to_founders' ? 'Message the Founders' : 'New Community Post'}
            </Button>
          )}
        </div>
      </header>

      {/* Standing Alert if Warned or Suspended */}
      {standing === 'suspended' && (
        <Card className="border-2 border-destructive bg-destructive/5">
          <CardContent className="p-4 flex items-start gap-3">
            <ShieldAlert className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
            <div className="space-y-1 text-sm">
              <p className="font-bold text-destructive">
                Your Community Forum posting privileges have been suspended due to repeated violations of the Respectful Conduct Policy.
              </p>
              {moderationNote && <p className="text-muted-foreground">{moderationNote}</p>}
            </div>
          </CardContent>
        </Card>
      )}

      {standing === 'warned' && (
        <Card className="border border-amber-500/40 bg-amber-500/10">
          <CardContent className="p-4 flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1 text-sm">
              <p className="font-bold text-amber-900 dark:text-amber-200">
                Respectful Conduct Reminder (1 prior warning on record)
              </p>
              <p className="text-muted-foreground">
                All postings must remain respectful and constructive. Repeated offenses result in loss of access to the Community Forum.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Always-visible compact Respectful Conduct bar + expandable full rules */}
      <div className="rounded-2xl border border-primary/15 bg-primary/5 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-foreground">
          <ShieldCheck className="h-4 w-4 text-primary shrink-0" />
          <span>
            <strong>Community Rule:</strong> All postings must be respectful and constructive. Repeated offenses will result in losing the ability to participate in the forum.
          </span>
        </div>
        <button
          type="button"
          onClick={() => setShowRulesCard((v) => !v)}
          className="text-primary font-semibold hover:underline shrink-0 text-left sm:text-right"
        >
          {showRulesCard ? 'Close details' : 'Read full policy'}
        </button>
      </div>

      {showRulesCard && (
        <Card className="border border-primary/20 bg-card shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" /> Ogeemo Community Respectful Conduct Policy
            </CardTitle>
            <CardDescription>
              Every user on an active Ogeemo client account has full access to all membership forum benefits, subject to these standards:
            </CardDescription>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground space-y-2">
            <p>1. <strong>Treat fellow members and Founders with respect.</strong> Debate ideas and workflows openly, never attack people or businesses.</p>
            <p>2. <strong>Promote your services in the right lane (14-day cooldown).</strong> Promoting your business, services, and referral needs is welcome under <strong>Partnerships &amp; Referrals</strong> (up to 1 spotlight post every 14 days per company) or when replying to a member who asked for a recommendation. Unsolicited sales pitches in unrelated discussion threads, repetitive reposting, or sharing confidential client data are not permitted.</p>
            <p>3. <strong>Enforcement:</strong> A first violation results in post removal and a formal warning. <strong>Repeated offenses result in suspension of your ability to participate in the Community Forum.</strong></p>
          </CardContent>
        </Card>
      )}

      {/* 80/20 Progressive Disclosure Post Composer */}
      {composerOpen && standing !== 'suspended' && (
        <Card className="border-2 border-primary/30 shadow-lg">
          <form onSubmit={handleCreatePost}>
            <CardHeader className="pb-4">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-xl font-bold font-headline">
                  {postChannel === 'member_to_founders'
                    ? 'Message the Founders (Dan, Nick & Julie)'
                    : 'Start a Member-to-Member Discussion'}
                </CardTitle>
                <Button type="button" variant="ghost" size="sm" onClick={() => setComposerOpen(false)}>
                  Cancel
                </Button>
              </div>
              <CardDescription>
                Choose whether you are talking peer-to-peer with fellow Ogeemo members or directly with the Founders.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              {/* Step 1: Visual Channel Cards (synced with the active tab) */}
              <div className="space-y-2">
                <Label>1. Who is this post for?</Label>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => handleSwitchChannel('member_to_member')}
                    className={`text-left p-3.5 rounded-xl border-2 transition-all ${
                      postChannel === 'member_to_member'
                        ? 'border-primary bg-primary/10 shadow-sm'
                        : 'border-border bg-card hover:border-primary/40'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-sm text-foreground">
                      <OgeemoIcon name="ogeemo-community" className="h-5 w-5" />
                      Member to Member (Peer Community)
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      Ask fellow Ogeemo members, share tips, or propose a roadmap feature for voting.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSwitchChannel('member_to_founders')}
                    className={`text-left p-3.5 rounded-xl border-2 transition-all ${
                      postChannel === 'member_to_founders'
                        ? 'border-primary bg-primary/10 shadow-sm'
                        : 'border-border bg-card hover:border-primary/40'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-sm text-foreground">
                      <Crown className="h-4 w-4 text-primary shrink-0" />
                      Member to Founders (Dan, Nick &amp; Julie)
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      Send direct feedback, bug reports, or questions to the Ogeemo Founders.
                    </p>
                  </button>
                </div>
              </div>

              {/* Step 2 (When Member to Founders): Obvious Side-by-Side Privacy Choice Cards */}
              {postChannel === 'member_to_founders' && (
                <div className="space-y-2">
                  <Label>2. Choose who can see this conversation</Label>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setPostVisibility('private_founders')}
                      className={`text-left p-3.5 rounded-xl border-2 transition-all ${
                        postVisibility === 'private_founders'
                          ? 'border-primary bg-primary/10 shadow-sm'
                          : 'border-border bg-card hover:border-primary/40'
                      }`}
                    >
                      <div className="flex items-center gap-2 font-bold text-sm text-foreground">
                        <Lock className="h-4 w-4 text-primary shrink-0" />
                        Private to Founders Only (Default)
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        Only you, your company workspace, and the Ogeemo Founders can read or reply.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPostVisibility('community')}
                      className={`text-left p-3.5 rounded-xl border-2 transition-all ${
                        postVisibility === 'community'
                          ? 'border-primary bg-primary/10 shadow-sm'
                          : 'border-border bg-card hover:border-primary/40'
                      }`}
                    >
                      <div className="flex items-center gap-2 font-bold text-sm text-foreground">
                        <Globe className="h-4 w-4 text-primary shrink-0" />
                        Open Community Q&amp;A
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        Visible to all members so the whole community benefits from the Founders&apos; reply.
                      </p>
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="forum-post-title">Title / Subject</Label>
                <Input
                  id="forum-post-title"
                  placeholder={
                    postChannel === 'member_to_founders'
                      ? 'e.g., Idea for invoice batching, or question for the Founders...'
                      : 'e.g., How is everyone organizing year-end receipt folders?'
                  }
                  value={postTitle}
                  onChange={(e) => setPostTitle(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="forum-post-body">Message</Label>
                <Textarea
                  id="forum-post-body"
                  rows={5}
                  placeholder="Share your question, operational tip, feature request, or feedback respectfully..."
                  value={postBody}
                  onChange={(e) => setPostBody(e.target.value)}
                  required
                />
              </div>

              <div className="pt-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-xs font-semibold text-primary px-2"
                  onClick={() => setShowAdvancedOptions((v) => !v)}
                >
                  {showAdvancedOptions
                    ? '− Hide Topic Tag & Display Options'
                    : `+ Add Topic Tag or Privacy Options (${CATEGORY_LABELS[postCategory]}${hideCompanyName ? ' • Company hidden' : ''})`}
                </Button>

                {showAdvancedOptions && (
                  <div className="mt-3 p-4 rounded-xl border bg-muted/30 grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label>Topic / Category</Label>
                      <Select
                        value={postCategory}
                        onValueChange={(val) => setPostCategory(val as ForumCategory)}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="general">General Discussion</SelectItem>
                          <SelectItem value="operations">Operations &amp; Workflows</SelectItem>
                          <SelectItem value="bookkeeping_tax">Bookkeeping &amp; Tax Prep</SelectItem>
                          <SelectItem value="partnerships">Partnerships &amp; Referrals (1 spotlight / 14 days)</SelectItem>
                          <SelectItem value="roadmap">Feature Idea &amp; Roadmap Vote</SelectItem>
                          <SelectItem value="bug_report">Bug Report</SelectItem>
                          <SelectItem value="founder_qa">Question for Founders</SelectItem>
                        </SelectContent>
                      </Select>
                      {postCategory === 'partnerships' && (
                        <p className="text-[11px] text-primary pt-1">
                          Promoting your services is welcome here! To keep the feed fair, each company may post 1 Partnerships &amp; Referrals spotlight every 14 days.
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5 flex flex-col justify-end">
                      <label className="flex items-center gap-2 text-sm cursor-pointer select-none pt-2">
                        <input
                          type="checkbox"
                          checked={hideCompanyName}
                          onChange={(e) => setHideCompanyName(e.target.checked)}
                          className="h-4 w-4 rounded border-primary text-primary"
                        />
                        <span>Hide my company name on this post (show my name only)</span>
                      </label>
                    </div>
                  </div>
                )}
              </div>
            </CardContent>

            <CardFooter className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-t bg-muted/20 px-6 py-4">
              <p className="text-xs text-muted-foreground">
                Posting as <strong>{displayName}</strong>
                {!hideCompanyName && companyName ? ` (${companyName})` : ''} • Please keep all posts respectful.
              </p>
              <Button type="submit" disabled={isSubmittingPost} className="font-bold">
                <Send className="mr-1.5 h-4 w-4" />
                {isSubmittingPost
                  ? 'Publishing...'
                  : postChannel === 'member_to_founders'
                    ? 'Send to Founders'
                    : 'Publish to Community'}
              </Button>
            </CardFooter>
          </form>
        </Card>
      )}

      {/* Primary Community Tabs: Member to Member, Member to Founders, Approved Mentors */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <Tabs
          value={showMentorsTab ? 'approved_mentors' : activeChannel}
          onValueChange={(val) => {
            if (val === 'approved_mentors') {
              setShowMentorsTab(true);
              setComposerOpen(false);
            } else {
              setShowMentorsTab(false);
              handleSwitchChannel(val as ForumChannel);
            }
          }}
          className="w-full lg:w-auto"
        >
          <TabsList className="grid w-full sm:w-[620px] grid-cols-3 h-12 bg-card border border-primary/15 p-1 rounded-full">
            <TabsTrigger
              value="member_to_member"
              className="rounded-full font-bold text-xs sm:text-sm data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
            >
              <OgeemoIcon name="ogeemo-community" className="h-4 w-4 mr-1.5" /> Member to Member
            </TabsTrigger>
            <TabsTrigger
              value="member_to_founders"
              className="rounded-full font-bold text-xs sm:text-sm data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
            >
              <Crown className="h-4 w-4 mr-1.5" /> Member to Founders
            </TabsTrigger>
            <TabsTrigger
              value="approved_mentors"
              className="rounded-full font-bold text-xs sm:text-sm data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
            >
              <BadgeCheck className="h-4 w-4 mr-1.5" /> Approved Mentors
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {!showMentorsTab && (
          <div className="flex flex-wrap items-center gap-2">
            <Input
              type="search"
              placeholder="Search discussions..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-9 w-full sm:w-[200px] text-xs"
            />

            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger className="w-[190px] h-9 text-xs">
                <SelectValue placeholder="Filter by topic" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Topics</SelectItem>
                <SelectItem value="general">General Discussion</SelectItem>
                <SelectItem value="operations">Operations &amp; Workflows</SelectItem>
                <SelectItem value="bookkeeping_tax">Bookkeeping &amp; Tax Prep</SelectItem>
                <SelectItem value="partnerships">Partnerships &amp; Referrals</SelectItem>
                <SelectItem value="roadmap">Feature Ideas &amp; Roadmap</SelectItem>
                <SelectItem value="bug_report">Bug Reports</SelectItem>
                <SelectItem value="founder_qa">Questions for Founders</SelectItem>
              </SelectContent>
            </Select>

            <Button
              type="button"
              variant={myPostsOnly ? 'default' : 'outline'}
              size="sm"
              onClick={() => setMyPostsOnly((v) => !v)}
              className="h-9 text-xs font-semibold"
            >
              My Posts
            </Button>

            {isFounder && (
              <Button
                type="button"
                variant={founderInboxOnly ? 'default' : 'outline'}
                size="sm"
                onClick={() => setFounderInboxOnly((v) => !v)}
                className="h-9 text-xs font-semibold"
              >
                <Crown className="h-3.5 w-3.5 mr-1" />
                {founderInboxOnly ? 'Unanswered Only' : 'Founder Inbox'}
              </Button>
            )}
          </div>
        )}
      </div>

      {showMentorsTab ? (
        <MentorDirectoryTab isFounder={isFounder} isSuspended={standing === 'suspended'} />
      ) : (
        <>
          {/* Channel Explanation Banner */}
          <div className="rounded-xl border bg-muted/20 p-4 text-xs text-muted-foreground flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            {activeChannel === 'member_to_member' ? (
              <p>
                <strong className="text-foreground">Member to Member (The Commons):</strong> Peer discussions, workflow tips, partnerships, and roadmap voting across all active Ogeemo client accounts.
              </p>
            ) : (
              <p>
                <strong className="text-foreground">Member to Founders (Direct Line):</strong> Share feedback, bug reports, feature requests, or questions directly with the Ogeemo Founders — choose <strong>🔒 Private to Founders</strong> or <strong>🌐 Open Community Q&amp;A</strong> when you post.
              </p>
            )}
          </div>

          {/* Thread List */}
          <div className="space-y-4">
            {isLoadingThreads ? (
              <Card className="p-8 text-center text-sm text-muted-foreground">
                Loading forum discussions...
              </Card>
            ) : filteredThreads.length === 0 ? (
          <Card className="p-10 text-center space-y-3">
            <OgeemoIcon name="ogeemo-community" className="h-12 w-12 mx-auto" />
            <h3 className="text-lg font-bold font-headline">
              {activeChannel === 'member_to_founders'
                ? 'No Member-to-Founders threads here yet'
                : 'No Member-to-Member discussions in this view yet'}
            </h3>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              {activeChannel === 'member_to_founders'
                ? 'Have a question, feature idea, or private message for the Founders? Start a conversation above.'
                : 'Start the first peer discussion, share an operational tip, or propose a roadmap feature.'}
            </p>
            {standing !== 'suspended' && (
              <Button type="button" onClick={() => handleOpenComposer(activeChannel)} className="font-bold">
                <Plus className="mr-1.5 h-4 w-4" />
                {activeChannel === 'member_to_founders' ? 'Message the Founders' : 'Start First Discussion'}
              </Button>
            )}
          </Card>
        ) : (
          filteredThreads.map((thread) => {
            const isExpanded = selectedThreadId === thread.id;
            const replies = repliesByThread[thread.id] || [];
            const hasUpvoted = Boolean(user?.uid && thread.upvoteUids.includes(user.uid));
            const statusMeta = STATUS_LABELS[thread.status] || STATUS_LABELS.open;

            return (
              <Card key={thread.id} className="border border-primary/15 shadow-sm hover:border-primary/30 transition-all">
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className="text-[11px] font-semibold">
                        {CATEGORY_LABELS[thread.category] || 'General'}
                      </Badge>
                      <Badge variant="outline" className={`text-[11px] font-semibold ${statusMeta.className}`}>
                        {statusMeta.label}
                      </Badge>
                      {thread.channel === 'member_to_founders' && (
                        <Badge
                          variant="outline"
                          className="text-[11px] font-semibold border-primary/30 text-primary"
                        >
                          {thread.visibility === 'private_founders' ? (
                            <span className="inline-flex items-center gap-1">
                              <Lock className="h-3 w-3" />
                              {isFounder && thread.authorUid !== user?.uid
                                ? 'Founder View • Private from Member (Hidden from other members)'
                                : 'Private • Visible only to your company & the Founders'}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1">
                              <Globe className="h-3 w-3" /> Open Founder Q&amp;A (Visible to all members)
                            </span>
                          )}
                        </Badge>
                      )}
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {formatDistanceToNow(new Date(thread.createdAt), { addSuffix: true })}
                    </span>
                  </div>

                  {thread.visibility === 'private_founders' && (
                    <div className="mt-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-1.5 text-[11px] text-muted-foreground flex items-center gap-2">
                      <Lock className="h-3.5 w-3.5 text-primary shrink-0" />
                      <span>
                        {isFounder
                          ? 'You are seeing this private thread because you are an Ogeemo Founder (or its author). Other member companies cannot see this post.'
                          : 'Only you, your company workspace, and the Ogeemo Founders can see this private thread. Other member companies cannot see it.'}
                      </span>
                    </div>
                  )}

                  <CardTitle className="text-lg font-bold pt-2">
                    <button
                      type="button"
                      onClick={() => handleSelectThread(thread.id)}
                      className="text-left hover:text-primary transition-colors"
                    >
                      {thread.title}
                    </button>
                  </CardTitle>
                  <div className="text-xs text-muted-foreground flex flex-wrap items-center">
                    <span>
                      Posted by <strong className="text-foreground">{thread.authorName}</strong>
                      {thread.authorCompanyName && !thread.hideCompanyName
                        ? ` • ${thread.authorCompanyName}`
                        : ''}
                    </span>
                    {thread.authorBadge === 'founder' && (
                      <Badge className="ml-2 bg-primary text-primary-foreground text-[10px] py-0">
                        Ogeemo Founder
                      </Badge>
                    )}
                    {thread.authorBadge === 'founding_member' && (
                      <Badge variant="secondary" className="ml-2 text-[10px] py-0">
                        Founding 100
                      </Badge>
                    )}
                    {thread.authorBadge === 'mentor' && (
                      <Badge variant="secondary" className="ml-2 text-[10px] py-0">
                        Certified Mentor
                      </Badge>
                    )}
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  <p className="text-sm text-foreground whitespace-pre-wrap leading-relaxed">
                    {thread.body}
                  </p>

                  {/* Thread Actions: Upvote, Replies, Report, Founder Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t">
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant={hasUpvoted ? 'default' : 'outline'}
                        size="sm"
                        className="h-8 text-xs font-semibold"
                        onClick={() => handleToggleUpvote(thread)}
                      >
                        <ThumbsUp className="h-3.5 w-3.5 mr-1.5" />
                        {thread.category === 'roadmap' ? 'Vote' : 'Helpful'} ({thread.upvoteCount})
                      </Button>

                      <Button
                        type="button"
                        variant={isExpanded ? 'secondary' : 'outline'}
                        size="sm"
                        className="h-8 text-xs font-bold border-primary/30 text-primary hover:bg-primary/10"
                        onClick={() => handleSelectThread(thread.id)}
                      >
                        <MessageSquare className="h-3.5 w-3.5 mr-1.5" />
                        {isExpanded
                          ? `Hide Replies (${thread.replyCount})`
                          : thread.replyCount > 0
                            ? `Reply • View ${thread.replyCount} ${thread.replyCount === 1 ? 'Reply' : 'Replies'}`
                            : 'Reply to Post'}
                      </Button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {confirmingReportId === thread.id ? (
                        <div className="flex items-center gap-1.5 bg-destructive/10 border border-destructive/30 rounded-lg px-2 py-1">
                          <span className="text-xs text-destructive font-semibold">Report as disrespectful?</span>
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            className="h-6 px-2 text-xs"
                            onClick={() => {
                              setConfirmingReportId(null);
                              handleReportThread(thread);
                            }}
                          >
                            Confirm
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-6 px-2 text-xs"
                            onClick={() => setConfirmingReportId(null)}
                          >
                            Cancel
                          </Button>
                        </div>
                      ) : (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-8 text-xs text-muted-foreground hover:text-destructive"
                          onClick={() => setConfirmingReportId(thread.id)}
                          title="Report a violation of the Respectful Conduct Policy"
                        >
                          <Flag className="h-3.5 w-3.5 mr-1" /> Report
                        </Button>
                      )}

                      {isFounder && (
                        <>
                          <Select
                            value={thread.status}
                            onValueChange={(val) => {
                              const nextStatus = val as ForumThreadStatus;
                              updateThreadStatusAsFounder({ threadId: thread.id, status: nextStatus })
                                .then(() => {
                                  setThreads((prev) =>
                                    prev.map((t) => (t.id === thread.id ? { ...t, status: nextStatus } : t))
                                  );
                                })
                                .catch(() => {});
                            }}
                          >
                            <SelectTrigger className="h-8 w-[155px] text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="open">Status: Open</SelectItem>
                              <SelectItem value="founder_replied">Founder Replied</SelectItem>
                              <SelectItem value="planned">Planned on Roadmap</SelectItem>
                              <SelectItem value="resolved">Resolved</SelectItem>
                              <SelectItem value="pinned">Pinned</SelectItem>
                              <SelectItem value="removed">Removed</SelectItem>
                            </SelectContent>
                          </Select>

                          {confirmingStrikeId === thread.id ? (
                            <div className="flex items-center gap-1.5 bg-destructive/10 border border-destructive/30 rounded-lg px-2 py-1">
                              <span className="text-xs text-destructive font-semibold">
                                Remove this post?
                              </span>
                              <Button
                                type="button"
                                variant="destructive"
                                size="sm"
                                className="h-6 px-2 text-xs"
                                onClick={() => {
                                  setConfirmingStrikeId(null);
                                  handleFounderModerationStrike(thread);
                                }}
                              >
                                Remove
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-6 px-2 text-xs"
                                onClick={() => setConfirmingStrikeId(null)}
                              >
                                Cancel
                              </Button>
                            </div>
                          ) : (
                            <Button
                              type="button"
                              variant="destructive"
                              size="sm"
                              className="h-8 text-xs"
                              onClick={() => setConfirmingStrikeId(thread.id)}
                              title="Remove post (repeated violations suspend forum access)"
                            >
                              <ShieldAlert className="h-3.5 w-3.5 mr-1" /> Remove
                            </Button>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {/* Always-visible Reply Box + Expanded Replies */}
                  <div className="mt-3 pt-3 border-t space-y-3 bg-muted/20 p-3.5 rounded-xl">
                    {isExpanded && (
                      <>
                        {replies.length === 0 ? (
                          <p className="text-xs text-muted-foreground italic">
                            No replies yet. Write the first reply below.
                          </p>
                        ) : (
                          <div className="space-y-2.5">
                            {replies.map((reply) => (
                              <div
                                key={reply.id}
                                className={`p-3 rounded-lg border text-sm space-y-1 ${
                                  reply.isFounderReply
                                    ? 'border-primary/40 bg-primary/5'
                                    : 'border-border bg-card'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2 text-xs">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <strong className="text-foreground">{reply.authorName}</strong>
                                    {reply.authorCompanyName && (
                                      <span className="text-muted-foreground">• {reply.authorCompanyName}</span>
                                    )}
                                    {reply.isFounderReply && (
                                      <Badge className="bg-primary text-primary-foreground text-[10px] py-0">
                                        <Crown className="h-2.5 w-2.5 mr-1" /> Official Founder Reply
                                      </Badge>
                                    )}
                                  </div>
                                  <span className="text-muted-foreground">
                                    {formatDistanceToNow(new Date(reply.createdAt), { addSuffix: true })}
                                  </span>
                                </div>
                                <p className="text-sm text-foreground whitespace-pre-wrap leading-relaxed">
                                  {reply.body}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </>
                    )}

                    {standing !== 'suspended' && (
                      <div className="flex flex-col sm:flex-row gap-2">
                        <Textarea
                          rows={isExpanded || (replyDraftsByThread[thread.id] || '').length > 0 ? 2 : 1}
                          placeholder={
                            isFounder
                              ? 'Write an official Founder reply to this post...'
                              : 'Write a respectful reply to this post...'
                          }
                          value={replyDraftsByThread[thread.id] || ''}
                          onFocus={() => {
                            if (selectedThreadId !== thread.id) {
                              handleSelectThread(thread.id);
                            }
                          }}
                          onChange={(e) =>
                            setReplyDraftsByThread((prev) => ({
                              ...prev,
                              [thread.id]: e.target.value,
                            }))
                          }
                          className="flex-1 text-sm min-h-[38px] bg-background"
                        />
                        <Button
                          type="button"
                          disabled={
                            isSubmittingReply || !(replyDraftsByThread[thread.id] || '').trim()
                          }
                          onClick={() => handleAddReply(thread)}
                          className="sm:self-end font-bold shrink-0"
                        >
                          <Send className="h-3.5 w-3.5 mr-1.5" />
                          {isSubmittingReply ? 'Sending...' : 'Post Reply'}
                        </Button>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
          </div>
        </>
      )}
    </div>
  );
}
