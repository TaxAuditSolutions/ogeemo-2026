'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Archive,
  ArchiveRestore,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronLeft,
  CircleAlert,
  Copy,
  ExternalLink,
  Eye,
  Globe,
  LoaderCircle,
  Lock,
  Mail,
  MessageSquareText,
  RefreshCw,
  Reply,
  Save,
  Search,
  StickyNote,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { OgeemoIcon, OgeemoInfoIcon } from '@/components/icons/ogeemo-icons';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import {
  getInquiries,
  linkInquiryContact,
  markInquiriesAsRead,
  setInquiryStatus,
  updateInquiryNotes,
  type InquiryRecord,
  type InquiryStatus,
} from '@/services/inquiry-service';
import { addContact } from '@/services/contact-service';
import { ensureSystemFolders } from '@/services/contact-folder-service';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';

type StatusFilter = 'active' | InquiryStatus | 'all';
type TypeFilter = 'all' | 'contact' | 'partnership' | 'mentor';

function displayName(inquiry: InquiryRecord): string {
  if (inquiry.firstName || inquiry.lastName) {
    return `${inquiry.firstName || ''} ${inquiry.lastName || ''}`.trim();
  }
  return inquiry.name || 'Unknown sender';
}

function isMentorApplication(inquiry: InquiryRecord): boolean {
  return inquiry.type === 'partnership' && Boolean(inquiry.focus?.toLowerCase().includes('mentor'));
}

function inquiryCategoryLabel(inquiry: InquiryRecord): string {
  if (isMentorApplication(inquiry)) return 'Mentor Application';
  if (inquiry.type === 'partnership') return 'Partnership';
  return 'Contact';
}

function inquirySubject(inquiry: InquiryRecord): string {
  if (inquiry.type === 'partnership') {
    return inquiry.focus ? `${inquiryCategoryLabel(inquiry)} — ${inquiry.focus}` : inquiryCategoryLabel(inquiry);
  }
  return inquiry.subject?.trim() || '(No subject)';
}

function safeExternalUrl(raw?: string): string | null {
  if (!raw || !raw.trim()) return null;
  const trimmed = raw.trim();
  try {
    const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(withProtocol);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

const STATUS_META: Record<
  InquiryStatus,
  { label: string; dotClass: string; textClass: string }
> = {
  new: {
    label: 'New',
    dotClass: 'bg-[#0c6b53] dark:bg-emerald-400',
    textClass: 'font-semibold text-[#0c6b53] dark:text-emerald-400',
  },
  read: {
    label: 'Read',
    dotClass: 'bg-slate-400 dark:bg-slate-500',
    textClass: 'font-medium text-slate-600 dark:text-slate-300',
  },
  replied: {
    label: 'Replied',
    dotClass: 'bg-sky-600 dark:bg-sky-400',
    textClass: 'font-medium text-sky-700 dark:text-sky-300',
  },
  archived: {
    label: 'Archived',
    dotClass: 'bg-slate-300 dark:bg-slate-600',
    textClass: 'text-slate-500 dark:text-slate-400',
  },
};

export default function InquiriesPage() {
  const { user, isLoading: isAuthLoading } = useAuth();
  const { toast } = useToast();

  const [inquiries, setInquiries] = useState<InquiryRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');

  const [selectedInquiry, setSelectedInquiry] = useState<InquiryRecord | null>(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [isSavingNotes, setIsSavingNotes] = useState(false);
  const [isUpdatingStatusId, setIsUpdatingStatusId] = useState<string | null>(null);
  const [isBulkMarking, setIsBulkMarking] = useState(false);
  const [isCreatingContact, setIsCreatingContact] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);

  const loadInquiries = useCallback(async () => {
    setIsLoading(true);
    setAccessDenied(false);
    try {
      const data = await getInquiries();
      setInquiries(data);
    } catch (error: any) {
      const code = String(error?.code || '');
      const msg = String(error?.message || '');
      if (code === 'permission-denied' || /insufficient permissions/i.test(msg)) {
        setAccessDenied(true);
        setInquiries([]);
      } else {
        toast({
          variant: 'destructive',
          title: 'Failed to load inquiries',
          description: error?.message || 'Unable to fetch inquiries right now.',
        });
      }
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    if (!isAuthLoading && user) {
      loadInquiries();
    }
  }, [isAuthLoading, user, loadInquiries]);

  useEffect(() => {
    setNotesDraft(selectedInquiry?.internalNotes || '');
    setCopiedEmail(false);
  }, [selectedInquiry?.id, selectedInquiry?.internalNotes]);

  const counts = useMemo(() => {
    let newCount = 0;
    let readCount = 0;
    let repliedCount = 0;
    let archivedCount = 0;
    for (const item of inquiries) {
      if (item.status === 'new') newCount++;
      else if (item.status === 'read') readCount++;
      else if (item.status === 'replied') repliedCount++;
      else if (item.status === 'archived') archivedCount++;
    }
    return {
      newCount,
      readCount,
      repliedCount,
      archivedCount,
      activeCount: newCount + readCount + repliedCount,
      totalCount: inquiries.length,
    };
  }, [inquiries]);

  const filteredInquiries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return inquiries.filter((inquiry) => {
      if (statusFilter === 'active' && inquiry.status === 'archived') return false;
      if (statusFilter !== 'active' && statusFilter !== 'all' && inquiry.status !== statusFilter) {
        return false;
      }

      if (typeFilter === 'contact' && inquiry.type === 'partnership') return false;
      if (typeFilter === 'partnership' && (inquiry.type !== 'partnership' || isMentorApplication(inquiry))) {
        return false;
      }
      if (typeFilter === 'mentor' && !isMentorApplication(inquiry)) return false;

      if (!q) return true;
      const haystack = [
        displayName(inquiry),
        inquiry.email,
        inquiry.company,
        inquiry.subject,
        inquiry.focus,
        inquiry.message,
        inquiry.internalNotes,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [inquiries, searchQuery, statusFilter, typeFilter]);

  const handleUpdateStatus = async (inquiry: InquiryRecord, nextStatus: InquiryStatus) => {
    if (inquiry.status === nextStatus) return;
    setIsUpdatingStatusId(inquiry.id);
    try {
      await setInquiryStatus(inquiry.id, nextStatus);
      const repliedAt = nextStatus === 'replied' ? new Date() : inquiry.repliedAt;
      setInquiries((prev) =>
        prev.map((item) =>
          item.id === inquiry.id ? { ...item, status: nextStatus, repliedAt } : item
        )
      );
      setSelectedInquiry((prev) =>
        prev && prev.id === inquiry.id ? { ...prev, status: nextStatus, repliedAt } : prev
      );
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Could not update status',
        description: error?.message || 'Please try again.',
      });
    } finally {
      setIsUpdatingStatusId(null);
    }
  };

  const handleOpenInquiry = (inquiry: InquiryRecord) => {
    setSelectedInquiry(inquiry);
    if (inquiry.status === 'new') {
      void handleUpdateStatus(inquiry, 'read');
    }
  };

  const handleMarkAllRead = async () => {
    const unreadIds = inquiries.filter((i) => i.status === 'new').map((i) => i.id);
    if (unreadIds.length === 0 || isBulkMarking) return;
    setIsBulkMarking(true);
    try {
      await markInquiriesAsRead(unreadIds);
      setInquiries((prev) =>
        prev.map((item) => (item.status === 'new' ? { ...item, status: 'read' } : item))
      );
      toast({
        title: 'All caught up',
        description: `Marked ${unreadIds.length} ${unreadIds.length === 1 ? 'inquiry' : 'inquiries'} as read.`,
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Could not mark inquiries as read',
        description: error?.message || 'Please try again.',
      });
    } finally {
      setIsBulkMarking(false);
    }
  };

  const handleSaveNotes = async () => {
    if (!selectedInquiry || isSavingNotes) return;
    setIsSavingNotes(true);
    try {
      const cleaned = notesDraft.trim();
      await updateInquiryNotes(selectedInquiry.id, cleaned);
      setInquiries((prev) =>
        prev.map((item) =>
          item.id === selectedInquiry.id ? { ...item, internalNotes: cleaned } : item
        )
      );
      setSelectedInquiry((prev) => (prev ? { ...prev, internalNotes: cleaned } : prev));
      toast({ title: 'Follow-up notes saved' });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Could not save notes',
        description: error?.message || 'Please try again.',
      });
    } finally {
      setIsSavingNotes(false);
    }
  };

  const handleCopyEmail = async (email: string) => {
    try {
      await navigator.clipboard.writeText(email);
      setCopiedEmail(true);
      toast({ title: 'Email copied', description: email });
      window.setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      toast({ variant: 'destructive', title: 'Could not copy email' });
    }
  };

  const handleAddToContacts = async (inquiry: InquiryRecord) => {
    if (!user || isCreatingContact || inquiry.linkedContactId) return;
    setIsCreatingContact(true);
    try {
      const folders = await ensureSystemFolders(user.uid);
      const prospectsFolder =
        folders.find((f) => f.name === 'Prospects' && f.isSystem) ||
        folders.find((f) => f.name === 'Prospects') ||
        folders[0];

      if (!prospectsFolder) {
        throw new Error('No Contacts folder is available yet. Open Contacts Hub once to initialize folders.');
      }

      const fullName = displayName(inquiry);
      const noteParts = [
        `Source: Website ${inquiryCategoryLabel(inquiry)} Inquiry`,
        inquiry.focus ? `Focus: ${inquiry.focus}` : null,
        inquiry.subject ? `Subject: ${inquiry.subject}` : null,
        inquiry.message ? `\nOriginal Message:\n${inquiry.message}` : null,
        inquiry.internalNotes ? `\nFollow-up Notes:\n${inquiry.internalNotes}` : null,
      ].filter(Boolean);

      const created = await addContact({
        name: fullName,
        email: inquiry.email || '',
        company: inquiry.company || '',
        website: inquiry.website || '',
        folderId: prospectsFolder.id,
        userId: user.uid,
        isLead: true,
        leadStatus: 'Unscheduled Leads',
        notes: noteParts.join('\n'),
      });

      await linkInquiryContact(inquiry.id, created.id);
      setInquiries((prev) =>
        prev.map((item) =>
          item.id === inquiry.id ? { ...item, linkedContactId: created.id } : item
        )
      );
      setSelectedInquiry((prev) =>
        prev && prev.id === inquiry.id ? { ...prev, linkedContactId: created.id } : prev
      );

      toast({
        title: 'Added to Contacts & CRM',
        description: `${fullName} was added to Prospects in Contacts Hub.`,
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Could not create contact',
        description: error?.message || 'Please try again.',
      });
    } finally {
      setIsCreatingContact(false);
    }
  };

  const hasUnsavedNotes =
    selectedInquiry !== null && notesDraft.trim() !== (selectedInquiry.internalNotes || '').trim();

  const selectedWebsiteUrl = selectedInquiry ? safeExternalUrl(selectedInquiry.website) : null;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
      {/* Back navigation */}
      <div>
        <Link
          href="/event-manager"
          className="inline-flex items-center gap-1 text-sm font-medium text-[#0c6b53] dark:text-emerald-400 transition-opacity hover:opacity-80"
        >
          <ChevronLeft className="h-4 w-4" />
          Back to Activity Manager
        </Link>
      </div>

      {/* Standalone Header Lockup with Info Guide */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-4 min-w-0">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <OgeemoIcon name="inquiries" className="h-10 w-10" framed={false} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
                Inquiries
              </h1>
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    aria-label="What is the Inquiries page and how to use it"
                    title="About Inquiries & how to use this page"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0c6b53]/50"
                  >
                    <OgeemoInfoIcon className="h-5 w-5" />
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  align="start"
                  className="w-96 max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-lg space-y-3.5 text-sm"
                >
                  <div className="flex items-center gap-2.5 border-b border-slate-100 dark:border-slate-800 pb-2.5">
                    <OgeemoInfoIcon className="h-5 w-5 shrink-0" />
                    <h2 className="font-semibold text-slate-900 dark:text-slate-100">
                      About Inquiries
                    </h2>
                  </div>

                  <div className="space-y-1">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#0c6b53] dark:text-emerald-400">
                      What this page is
                    </p>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                      Inquiries is your admin inbox for every submission from Ogeemo&apos;s public{' '}
                      <strong className="font-medium text-slate-800 dark:text-slate-100">Contact</strong>,{' '}
                      <strong className="font-medium text-slate-800 dark:text-slate-100">Partnership</strong>, and{' '}
                      <strong className="font-medium text-slate-800 dark:text-slate-100">Approved Mentor</strong>{' '}
                      forms. Email notifications act as a backup alert while every submission stays tracked here.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#0c6b53] dark:text-emerald-400">
                      How to use it
                    </p>
                    <ol className="list-decimal space-y-1.5 pl-4 text-slate-600 dark:text-slate-300 leading-relaxed">
                      <li>
                        <strong className="font-medium text-slate-800 dark:text-slate-100">Review:</strong>{' '}
                        Click any row to open the full message. Unread items are automatically marked <em>Read</em>.
                      </li>
                      <li>
                        <strong className="font-medium text-slate-800 dark:text-slate-100">Reply &amp; Track:</strong>{' '}
                        Copy the sender&apos;s email or click <em>Reply</em>, then switch the status to <em>Replied</em> and save private follow-up notes.
                      </li>
                      <li>
                        <strong className="font-medium text-slate-800 dark:text-slate-100">Add to CRM:</strong>{' '}
                        Use <em>Add to Contacts</em> inside any inquiry to save the sender as a Prospect in Contacts Hub.
                      </li>
                      <li>
                        <strong className="font-medium text-slate-800 dark:text-slate-100">Archive:</strong>{' '}
                        Archive completed submissions to keep your active queue uncluttered.
                      </li>
                    </ol>
                  </div>
                </PopoverContent>
              </Popover>
            </div>
            <p className="mt-1 text-sm sm:text-base text-slate-500 dark:text-slate-400">
              Review, respond to, and track public Contact, Partnership, and Approved Mentor form submissions.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={loadInquiries}
            disabled={isLoading}
            className="h-9 rounded-lg border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 whitespace-nowrap"
          >
            {isLoading ? (
              <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="mr-2 h-4 w-4" />
            )}
            Refresh
          </Button>
        </div>
      </header>

      {accessDenied ? (
        <section className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
            <Lock className="h-5 w-5" />
          </div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Administrator Access Required
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">
            The Inquiries inbox is available to organization administrators. Ask your workspace admin if you need access to incoming website form submissions.
          </p>
        </section>
      ) : (
        <>
          {/* Clickable Summary Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              {
                key: 'new' as StatusFilter,
                label: 'Unread (New)',
                value: counts.newCount,
                highlight: counts.newCount > 0,
              },
              {
                key: 'active' as StatusFilter,
                label: 'Active Queue',
                value: counts.activeCount,
                highlight: false,
              },
              {
                key: 'replied' as StatusFilter,
                label: 'Replied',
                value: counts.repliedCount,
                highlight: false,
              },
              {
                key: 'archived' as StatusFilter,
                label: 'Archived',
                value: counts.archivedCount,
                highlight: false,
              },
            ].map((stat) => {
              const isSelected = statusFilter === stat.key;
              return (
                <button
                  key={stat.key}
                  type="button"
                  onClick={() => setStatusFilter(stat.key)}
                  className={cn(
                    'rounded-2xl border p-4 text-left transition-colors shadow-[0_1px_2px_rgba(15,23,42,0.03)]',
                    isSelected
                      ? 'border-[#0c6b53] bg-[#eef5f2]/65 dark:border-emerald-500 dark:bg-emerald-950/35'
                      : 'border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                  )}
                >
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {stat.label}
                  </div>
                  <div
                    className={cn(
                      'mt-1 text-2xl font-bold tabular-nums',
                      stat.highlight
                        ? 'text-[#0c6b53] dark:text-emerald-400'
                        : 'text-slate-900 dark:text-slate-100'
                    )}
                  >
                    {stat.value}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Main Inbox Container */}
          <section className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            {/* Mint Header Bar */}
            <div className="flex flex-col gap-3 border-b border-slate-200/80 dark:border-slate-800 bg-[#eef5f2] dark:bg-emerald-950/35 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-bold text-[#23433a] dark:text-emerald-200">
                  Form Submissions
                </h2>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                  {counts.newCount > 0
                    ? `${counts.newCount} unread ${counts.newCount === 1 ? 'inquiry' : 'inquiries'} · Showing ${filteredInquiries.length} of ${counts.totalCount}`
                    : `All caught up · Showing ${filteredInquiries.length} of ${counts.totalCount}`}
                </p>
              </div>
              {counts.newCount > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleMarkAllRead}
                  disabled={isBulkMarking}
                  className="h-8 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap w-fit"
                >
                  {isBulkMarking ? (
                    <LoaderCircle className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCheck className="mr-1.5 h-3.5 w-3.5 text-[#0c6b53] dark:text-emerald-400" />
                  )}
                  Mark all read
                </Button>
              )}
            </div>

            {/* Filter & Search Toolbar */}
            <div className="flex flex-col gap-3 border-b border-slate-100 dark:border-slate-800/80 px-5 py-3.5 lg:flex-row lg:items-center lg:justify-between">
              {/* Status filter tabs */}
              <div
                role="tablist"
                aria-label="Filter inquiries by status"
                className="flex flex-wrap items-center gap-1"
              >
                {(
                  [
                    { key: 'active', label: `Active (${counts.activeCount})` },
                    { key: 'new', label: `New (${counts.newCount})` },
                    { key: 'read', label: `Read (${counts.readCount})` },
                    { key: 'replied', label: `Replied (${counts.repliedCount})` },
                    { key: 'archived', label: `Archived (${counts.archivedCount})` },
                    { key: 'all', label: `All (${counts.totalCount})` },
                  ] as const
                ).map((tab) => {
                  const active = statusFilter === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setStatusFilter(tab.key)}
                      className={cn(
                        'rounded-lg px-2.5 py-1.5 text-xs transition-colors whitespace-nowrap tabular-nums',
                        active
                          ? 'bg-[#0c6b53] font-semibold text-white'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
                      )}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {/* Type filter + Search */}
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value as TypeFilter)}
                  aria-label="Filter inquiries by form type"
                  className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#0c6b53]/30"
                >
                  <option value="all">All Form Types</option>
                  <option value="contact">Contact Form</option>
                  <option value="partnership">Partnership</option>
                  <option value="mentor">Mentor Application</option>
                </select>

                <div className="relative w-full sm:w-64">
                  <Search
                    className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setSearchQuery('');
                    }}
                    placeholder="Search sender, subject, notes..."
                    aria-label="Search inquiries"
                    className="h-9 rounded-lg border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-8 text-xs"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                      className="absolute right-2 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Table / Loading / Empty states */}
            <div>
              {isLoading ? (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {Array.from({ length: 5 }).map((_, idx) => (
                    <div key={idx} className="flex items-center gap-4 px-5 py-3.5 animate-pulse">
                      <div className="h-4 w-28 rounded bg-slate-200 dark:bg-slate-800" />
                      <div className="h-4 w-24 rounded bg-slate-200 dark:bg-slate-800" />
                      <div className="h-4 flex-1 rounded bg-slate-200 dark:bg-slate-800" />
                      <div className="h-4 w-16 rounded bg-slate-200 dark:bg-slate-800" />
                    </div>
                  ))}
                </div>
              ) : inquiries.length === 0 ? (
                <div className="px-6 py-14 text-center">
                  <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-xs">
                    <OgeemoIcon name="inquiries" className="h-10 w-10" framed={false} />
                  </div>
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    No inquiries yet
                  </p>
                  <p className="mx-auto mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
                    Submissions from your public Contact, Partnership, and Approved Mentor forms will automatically land here for review and follow-up.
                  </p>
                </div>
              ) : filteredInquiries.length === 0 ? (
                <div className="px-6 py-12 text-center">
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    No inquiries match your current filter.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setStatusFilter('all');
                      setTypeFilter('all');
                    }}
                    className="mt-2 text-xs font-semibold text-[#0c6b53] dark:text-emerald-400 hover:underline"
                  >
                    Clear filters and show all
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 hover:bg-slate-50/70">
                        <TableHead className="pl-5 text-xs font-semibold text-slate-600 dark:text-slate-400">
                          Submitted
                        </TableHead>
                        <TableHead className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                          Type
                        </TableHead>
                        <TableHead className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                          Sender
                        </TableHead>
                        <TableHead className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                          Subject &amp; Message
                        </TableHead>
                        <TableHead className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                          Status
                        </TableHead>
                        <TableHead className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                          Alert
                        </TableHead>
                        <TableHead className="pr-5 text-right text-xs font-semibold text-slate-600 dark:text-slate-400">
                          Actions
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredInquiries.map((inquiry) => {
                        const statusMeta = STATUS_META[inquiry.status];
                        const isUnread = inquiry.status === 'new';
                        const busy = isUpdatingStatusId === inquiry.id;
                        return (
                          <TableRow
                            key={inquiry.id}
                            onClick={() => handleOpenInquiry(inquiry)}
                            className={cn(
                              'cursor-pointer border-slate-100 dark:border-slate-800/80 transition-colors',
                              isUnread
                                ? 'bg-[#eef5f2]/45 dark:bg-emerald-950/20 hover:bg-[#eef5f2]/80 dark:hover:bg-emerald-950/35'
                                : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                            )}
                          >
                            <TableCell className="pl-5 whitespace-nowrap text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                              {inquiry.createdAt ? format(inquiry.createdAt, 'MMM d, yyyy · p') : '—'}
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-xs font-medium text-slate-700 dark:text-slate-300">
                              {inquiryCategoryLabel(inquiry)}
                            </TableCell>
                            <TableCell>
                              <div
                                className={cn(
                                  'text-sm text-slate-900 dark:text-slate-100',
                                  isUnread ? 'font-semibold' : 'font-medium'
                                )}
                              >
                                {displayName(inquiry)}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400">
                                {inquiry.company ? `${inquiry.company} · ` : ''}
                                {inquiry.email || '—'}
                              </div>
                            </TableCell>
                            <TableCell className="max-w-[280px]">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={cn(
                                    'truncate text-sm text-slate-900 dark:text-slate-100',
                                    isUnread ? 'font-semibold' : 'font-medium'
                                  )}
                                >
                                  {inquirySubject(inquiry)}
                                </span>
                                {inquiry.internalNotes && (
                                  <span title="Has internal follow-up notes">
                                    <StickyNote className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                                  </span>
                                )}
                                {inquiry.linkedContactId && (
                                  <span title="Added to Contacts Hub">
                                    <UserCheck className="h-3.5 w-3.5 shrink-0 text-[#0c6b53] dark:text-emerald-400" />
                                  </span>
                                )}
                              </div>
                              <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                                {inquiry.message || ''}
                              </div>
                            </TableCell>
                            <TableCell className="whitespace-nowrap">
                              <span className={cn('inline-flex items-center gap-1.5 text-xs', statusMeta.textClass)}>
                                <span className={cn('h-2 w-2 rounded-full', statusMeta.dotClass)} />
                                {statusMeta.label}
                              </span>
                            </TableCell>
                            <TableCell className="whitespace-nowrap">
                              {inquiry.notified === true ? (
                                <span
                                  className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400"
                                  title={`Notification sent to ${inquiry.targetEmail || 'the team'}`}
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" /> Sent
                                </span>
                              ) : inquiry.notified === false ? (
                                <span
                                  className="inline-flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400"
                                  title={inquiry.notifyError || 'Notification email was not sent'}
                                >
                                  <CircleAlert className="h-3.5 w-3.5" /> Failed
                                </span>
                              ) : (
                                <span className="text-xs text-slate-400">—</span>
                              )}
                            </TableCell>
                            <TableCell
                              className="pr-5 text-right whitespace-nowrap"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="inline-flex items-center gap-0.5">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                                  onClick={() => handleOpenInquiry(inquiry)}
                                  title="Open details"
                                >
                                  <Eye className="h-4 w-4" />
                                </Button>
                                {inquiry.status !== 'replied' && inquiry.status !== 'archived' && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    disabled={busy}
                                    className="h-8 w-8 text-slate-500 hover:text-sky-700 dark:text-slate-400 dark:hover:text-sky-300"
                                    onClick={() => handleUpdateStatus(inquiry, 'replied')}
                                    title="Mark as replied"
                                  >
                                    <Reply className="h-4 w-4" />
                                  </Button>
                                )}
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  disabled={busy}
                                  className="h-8 w-8 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                                  onClick={() =>
                                    handleUpdateStatus(
                                      inquiry,
                                      inquiry.status === 'archived' ? 'read' : 'archived'
                                    )
                                  }
                                  title={inquiry.status === 'archived' ? 'Restore to active queue' : 'Archive'}
                                >
                                  {inquiry.status === 'archived' ? (
                                    <ArchiveRestore className="h-4 w-4" />
                                  ) : (
                                    <Archive className="h-4 w-4" />
                                  )}
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>
          </section>
        </>
      )}

      {/* Rich Inquiry Detail & Follow-up Modal */}
      <Dialog open={!!selectedInquiry} onOpenChange={(open) => !open && setSelectedInquiry(null)}>
        <DialogContent className="sm:max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl">
          {selectedInquiry && (
            <>
              <DialogHeader className="space-y-1.5 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-[#0c6b53] dark:text-emerald-400">
                    {inquiryCategoryLabel(selectedInquiry)}
                  </span>
                  <span>·</span>
                  <span className="tabular-nums">
                    Received {selectedInquiry.createdAt ? format(selectedInquiry.createdAt, 'PPP p') : '—'}
                  </span>
                </div>
                <DialogTitle className="text-xl font-bold text-slate-900 dark:text-slate-100">
                  {inquirySubject(selectedInquiry)}
                </DialogTitle>
                <DialogDescription className="sr-only">
                  Full details, status controls, follow-up notes, and CRM actions for this inquiry.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-5 py-2">
                {/* Sender & Metadata Card */}
                <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4 sm:grid-cols-2 text-sm">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      From
                    </div>
                    <div className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                      {displayName(selectedInquiry)}
                    </div>
                    {selectedInquiry.company && (
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {selectedInquiry.company}
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      Email
                    </div>
                    {selectedInquiry.email ? (
                      <div className="mt-0.5 flex items-center gap-1.5">
                        <a
                          href={`mailto:${selectedInquiry.email}`}
                          className="truncate font-medium text-[#0c6b53] dark:text-emerald-400 hover:underline"
                        >
                          {selectedInquiry.email}
                        </a>
                        <button
                          type="button"
                          onClick={() => handleCopyEmail(selectedInquiry.email!)}
                          title="Copy email address"
                          aria-label="Copy email address"
                          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                        >
                          {copiedEmail ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    ) : (
                      <div className="mt-0.5 text-slate-400">—</div>
                    )}
                  </div>

                  {selectedInquiry.type === 'partnership' && (
                    <>
                      <div>
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                          Program / Focus
                        </div>
                        <div className="mt-0.5 text-slate-800 dark:text-slate-200">
                          {selectedInquiry.focus || 'General Partnership'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                          Website
                        </div>
                        {selectedWebsiteUrl ? (
                          <a
                            href={selectedWebsiteUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-0.5 inline-flex items-center gap-1 text-[#0c6b53] dark:text-emerald-400 hover:underline break-all"
                          >
                            <Globe className="h-3.5 w-3.5 shrink-0" />
                            <span>{selectedInquiry.website}</span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        ) : (
                          <div className="mt-0.5 text-slate-400">Not provided</div>
                        )}
                      </div>
                    </>
                  )}

                  <div className="sm:col-span-2 pt-2 border-t border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500 dark:text-slate-400">Email Alert Backup:</span>
                    {selectedInquiry.notified === true ? (
                      <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Sent to {selectedInquiry.targetEmail || 'the team'}
                      </span>
                    ) : selectedInquiry.notified === false ? (
                      <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400">
                        <CircleAlert className="h-3.5 w-3.5" />
                        Not delivered{selectedInquiry.notifyError ? ` (${selectedInquiry.notifyError})` : ''}
                      </span>
                    ) : (
                      <span className="text-slate-400">Recorded before email alerts were enabled</span>
                    )}
                  </div>
                </div>

                {/* Full Message */}
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    <MessageSquareText className="h-3.5 w-3.5" />
                    Message
                  </div>
                  <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-sm leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words">
                    {selectedInquiry.message || 'No message provided.'}
                  </div>
                </div>

                {/* Status Workflow Selector */}
                <div className="space-y-2">
                  <Label className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Status
                  </Label>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {(['new', 'read', 'replied', 'archived'] as InquiryStatus[]).map((statusOption) => {
                      const active = selectedInquiry.status === statusOption;
                      const meta = STATUS_META[statusOption];
                      return (
                        <button
                          key={statusOption}
                          type="button"
                          disabled={isUpdatingStatusId === selectedInquiry.id}
                          onClick={() => handleUpdateStatus(selectedInquiry, statusOption)}
                          className={cn(
                            'flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors',
                            active
                              ? 'border-[#0c6b53] bg-[#eef5f2] text-[#0c6b53] font-semibold dark:border-emerald-500 dark:bg-emerald-950/40 dark:text-emerald-300'
                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                          )}
                        >
                          <span className={cn('h-2 w-2 rounded-full', meta.dotClass)} />
                          {meta.label}
                        </button>
                      );
                    })}
                  </div>
                  {selectedInquiry.repliedAt && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      Marked replied on {format(selectedInquiry.repliedAt, 'PPP p')}
                    </p>
                  )}
                </div>

                {/* Internal Follow-up Notes */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label
                      htmlFor="inquiry-internal-notes"
                      className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"
                    >
                      Internal Follow-up Notes (Private)
                    </Label>
                    {hasUnsavedNotes && (
                      <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                        Unsaved changes
                      </span>
                    )}
                  </div>
                  <Textarea
                    id="inquiry-internal-notes"
                    rows={3}
                    value={notesDraft}
                    onChange={(e) => setNotesDraft(e.target.value)}
                    placeholder="Record call outcomes, next steps, or who is following up..."
                    className="rounded-xl border-slate-200 dark:border-slate-700 text-sm"
                  />
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleSaveNotes}
                      disabled={isSavingNotes || !hasUnsavedNotes}
                      className="h-8 rounded-lg text-xs"
                    >
                      {isSavingNotes ? (
                        <LoaderCircle className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Save className="mr-1.5 h-3.5 w-3.5" />
                      )}
                      Save Notes
                    </Button>
                  </div>
                </div>
              </div>

              <DialogFooter className="flex-col-reverse gap-2 border-t border-slate-100 dark:border-slate-800 pt-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  {selectedInquiry.linkedContactId ? (
                    <Button asChild variant="outline" size="sm" className="w-full sm:w-auto rounded-lg">
                      <Link href={`/contacts/${selectedInquiry.linkedContactId}`}>
                        <UserCheck className="mr-1.5 h-4 w-4 text-[#0c6b53] dark:text-emerald-400" />
                        Open in Contacts
                      </Link>
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isCreatingContact || !user}
                      onClick={() => handleAddToContacts(selectedInquiry)}
                      className="w-full sm:w-auto rounded-lg"
                    >
                      {isCreatingContact ? (
                        <LoaderCircle className="mr-1.5 h-4 w-4 animate-spin" />
                      ) : (
                        <UserPlus className="mr-1.5 h-4 w-4 text-[#0c6b53] dark:text-emerald-400" />
                      )}
                      Add to Contacts (Prospect)
                    </Button>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  {selectedInquiry.email && (
                    <Button
                      asChild
                      size="sm"
                      className="w-full sm:w-auto rounded-lg bg-[#0c6b53] hover:bg-[#095542] text-white"
                    >
                      <a
                        href={`mailto:${selectedInquiry.email}?subject=${encodeURIComponent(
                          `Re: ${inquirySubject(selectedInquiry)}`
                        )}`}
                      >
                        <Mail className="mr-1.5 h-4 w-4" />
                        Reply via Email
                      </a>
                    </Button>
                  )}
                </div>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
