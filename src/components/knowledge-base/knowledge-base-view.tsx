'use client';

import * as React from 'react';
import Link from 'next/link';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronLeft,
  Copy,
  ExternalLink,
  FileText,
  GraduationCap,
  LoaderCircle,
  MessageSquareText,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { OgeemoIcon, OgeemoInfoIcon } from '@/components/icons/ogeemo-icons';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/context/auth-context';
import { isInternalPath } from '@/lib/ai-input';
import { cn } from '@/lib/utils';
import type { KnowledgeAudience } from '@/ai/knowledge-base/types';

export interface PublicKnowledgeArticle {
  id: string;
  module: string;
  title: string;
  routes: string[];
  intents: string[];
  keywords: string[];
  audiences: KnowledgeAudience[];
  content: string;
}

interface Citation {
  id: string;
  title: string;
  module: string;
  route?: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: Citation[];
}

type ActiveTab = 'ask' | 'browse';

const ROUTE_LABELS: Record<string, string> = {
  '/accounting/accounts-payable': 'Accounts Payable',
  '/accounting/accounts-receivable': 'Accounts Receivable',
  '/accounting/asset-management': 'Asset Management',
  '/accounting/bank-statements': 'Bank Statements',
  '/accounting/financial-snapshot': 'Financial Snapshot',
  '/accounting/invoices/create': 'Create Invoice',
  '/accounting/ledgers': 'General Ledger',
  '/accounting/loan-manager': 'Loan Manager',
  '/accounting/payroll/history': 'Payroll History',
  '/accounting/payroll/run': 'Run Payroll',
  '/accounting/payroll/settings': 'Payroll Settings',
  '/accounting/petty-cash': 'Petty Cash',
  '/accounting/quotes': 'Quote Manager',
  '/accounting/quotes/create': 'Create Quote',
  '/accounting/receipt-archive': 'Receipt Archive',
  '/accounting/receipt-processor': 'Receipt Intake',
  '/accounting/reports/income-statement': 'Income Statement',
  '/accounting/service-items': 'Service Items',
  '/accounting/tax': 'Tax Center',
  '/accounting/tax/categories': 'Tax Categories',
  '/accounting/tax/sales-tax': 'Sales Tax',
  '/accounting/work-orders': 'Work Orders',
  '/action-manager': 'Action Hub',
  '/action-manager/manage': 'Action Chip Library',
  '/calendar': 'Calendar',
  '/co-pilot': 'Operational Co-Pilot',
  '/contacts': 'Contacts Hub',
  '/document-manager': 'Document Manager',
  '/event-manager': 'Activity Manager',
  '/field-app': 'Field App',
  '/field-operations': 'Field Operations Hub',
  '/field-operations/dispatch': 'Dispatch',
  '/idea-board': 'Idea Board',
  '/inventory-manager/track': 'Inventory Tracker',
  '/knowledge-base': 'Knowledge Base',
  '/learn': 'Learn Ogeemo',
  '/project-status': 'Project Status',
  '/projects/all': 'Projects',
  '/reports': 'Reports',
  '/reports/client-time-log': 'Client Time Log',
  '/reports/time-log': 'Time Log Report',
  '/reports/work-activity': 'Work Activity Report',
  '/settings': 'Settings',
  '/to-do': 'To-Do List',
  '/user-manager': 'User Manager',
  '/workers': 'Employees & Contractors',
};

function getRouteLabel(route: string): string {
  if (ROUTE_LABELS[route]) return ROUTE_LABELS[route];
  const segment = route.split('/').filter(Boolean).pop() ?? route;
  return segment
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

const WELCOME: ChatMessage = {
  id: 'welcome',
  role: 'assistant',
  content:
    'Ask me how Ogeemo works and I’ll retrieve verified instructions with clickable source articles. Coverage includes **BKS Accounting**, **Quotes & Invoices**, **Field App & Work Orders**, **Time Tracking & Payroll**, **Activity Manager**, **Projects**, **Contacts**, **Calendar**, **Document Manager**, **Inventory**, **Co-Pilot**, **Settings**, and **Action Chips**.',
};

interface StarterQuestion {
  module: string;
  question: string;
}

const STARTER_QUESTIONS: StarterQuestion[] = [
  { module: 'BKS Accounting', question: 'How does bank statement reconciliation work in BKS Accounting?' },
  { module: 'Quotes & Invoices', question: 'How do I convert an approved quote into an invoice?' },
  { module: 'Time Tracking', question: 'Which logged time is billable and ready to invoice?' },
  { module: 'Calendar', question: 'Why did my unfinished calendar item turn amber?' },
  { module: 'Activity Manager', question: 'How does Next free slot choose an appointment time?' },
  { module: 'Contacts', question: 'How do folders and duplicate checks work when adding a contact?' },
  { module: 'Navigation', question: 'How do I customize My Action Chips in the sidebar?' },
  { module: 'Settings', question: 'What can Viewer, Editor, Admin, and Super Admin roles do?' },
];

function formatArticleExcerpt(content: string, maxLength = 155): string {
  const clean = content.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLength) return clean;
  const cut = clean.slice(0, maxLength);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 80 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}

function linkifyInternalPaths(text: string): string {
  // Turn standalone internal Ogeemo routes like /event-manager into safe markdown links if not already inside markdown link syntax.
  return text.replace(
    /(^|[\s(])(\/(?:accounting|action-manager|calendar|co-pilot|contacts|document-manager|event-manager|field-app|field-operations|idea-board|inventory-manager|knowledge-base|learn|project-status|projects|reports|settings|to-do|user-manager|workers)(?:\/[a-z0-9-]+)*)/g,
    (match, prefix: string, route: string) => {
      if (!isInternalPath(route)) return match;
      return `${prefix}[${getRouteLabel(route)}](${route})`;
    },
  );
}

export function KnowledgeBaseView({ articles = [] }: { articles?: PublicKnowledgeArticle[] }) {
  const { accessLevel } = useAuth();

  const [activeTab, setActiveTab] = React.useState<ActiveTab>('ask');
  const [messages, setMessages] = React.useState<ChatMessage[]>([WELCOME]);
  const [input, setInput] = React.useState('');
  const [isThinking, setIsThinking] = React.useState(false);
  const [showStarters, setShowStarters] = React.useState(false);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);

  const [searchQuery, setSearchQuery] = React.useState('');
  const [selectedModule, setSelectedModule] = React.useState<string>('All');
  const [activeArticle, setActiveArticle] = React.useState<PublicKnowledgeArticle | null>(null);

  const endRef = React.useRef<HTMLDivElement>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);

  React.useEffect(() => {
    if (activeTab === 'ask') {
      endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages, isThinking, activeTab]);

  // Respect audience rules client-side while preserving static prerendering.
  const visibleArticles = React.useMemo(() => {
    return articles.filter((article) => {
      if (article.audiences.includes('all')) return true;
      return Boolean(accessLevel && article.audiences.includes(accessLevel));
    });
  }, [articles, accessLevel]);

  const articleById = React.useMemo(() => {
    const map = new Map<string, PublicKnowledgeArticle>();
    for (const article of visibleArticles) {
      map.set(article.id, article);
    }
    return map;
  }, [visibleArticles]);

  const moduleCounts = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const article of visibleArticles) {
      counts.set(article.module, (counts.get(article.module) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [visibleArticles]);

  const filteredArticles = React.useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const tokens = query
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
      .split(' ')
      .filter((t) => t.length > 0);

    const byModule =
      selectedModule === 'All'
        ? visibleArticles
        : visibleArticles.filter((article) => article.module === selectedModule);

    if (tokens.length === 0) {
      return [...byModule].sort(
        (a, b) => a.module.localeCompare(b.module) || a.title.localeCompare(b.title),
      );
    }

    const scored: { article: PublicKnowledgeArticle; score: number }[] = [];
    for (const article of byModule) {
      const titleLower = article.title.toLowerCase();
      const moduleLower = article.module.toLowerCase();
      const keywordsLower = article.keywords.join(' ').toLowerCase();
      const routesLower = article.routes.join(' ').toLowerCase();
      const contentLower = article.content.toLowerCase();

      let score = 0;
      if (titleLower.includes(query)) score += 30;
      if (moduleLower.includes(query)) score += 16;
      if (keywordsLower.includes(query)) score += 18;
      if (contentLower.includes(query)) score += 8;

      let matchedTokens = 0;
      for (const token of tokens) {
        let tokenHit = false;
        if (titleLower.includes(token)) {
          score += 10;
          tokenHit = true;
        }
        if (keywordsLower.includes(token)) {
          score += 7;
          tokenHit = true;
        }
        if (moduleLower.includes(token)) {
          score += 5;
          tokenHit = true;
        }
        if (routesLower.includes(token)) {
          score += 4;
          tokenHit = true;
        }
        if (contentLower.includes(token)) {
          score += 2;
          tokenHit = true;
        }
        if (tokenHit) matchedTokens += 1;
      }

      if (score > 0 && matchedTokens === tokens.length) {
        scored.push({ article, score });
      }
    }

    return scored
      .sort((a, b) => b.score - a.score || a.article.title.localeCompare(b.article.title))
      .map((item) => item.article);
  }, [visibleArticles, selectedModule, searchQuery]);

  const copyText = React.useCallback(async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === id ? null : current));
      }, 1800);
    } catch {
      // Clipboard unavailable in restricted context
    }
  }, []);

  const ask = async (question: string) => {
    const message = question.trim();
    if (!message || isThinking) return;
    setActiveTab('ask');
    setShowStarters(false);
    const history = messages
      .filter((item) => item.id !== 'welcome')
      .map((item) => ({ role: item.role, content: item.content }));
    setMessages((current) => [...current, { id: `user-${Date.now()}`, role: 'user', content: message }]);
    setInput('');
    setIsThinking(true);
    try {
      const response = await fetch('/api/knowledge-base/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, history, currentPath: '/knowledge-base' }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'The Knowledge Base could not answer.');
      setMessages((current) => [
        ...current,
        {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          content: data.reply,
          citations: data.citations,
        },
      ]);
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'Please try again.';
      setMessages((current) => [
        ...current,
        {
          id: `error-${Date.now()}`,
          role: 'assistant',
          content: `**I couldn’t complete that request.** ${errorMessage}`,
        },
      ]);
    } finally {
      setIsThinking(false);
    }
  };

  const handleFollowUpFromArticle = (article: PublicKnowledgeArticle) => {
    setActiveArticle(null);
    setActiveTab('ask');
    setInput(`Explain "${article.title}" step by step`);
    window.setTimeout(() => {
      textareaRef.current?.focus();
    }, 60);
  };

  const hasConversation = messages.length > 1;

  return (
    <div className="mx-auto flex h-full w-full max-w-6xl flex-col gap-5 overflow-y-auto px-4 py-6 sm:px-8 sm:py-8">
      {/* Back navigation */}
      <div>
        <Link
          href="/event-manager"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-[#0c6b53] dark:hover:text-emerald-400 transition-colors"
        >
          <ChevronLeft className="h-4 w-4" />
          Back to Activity Manager
        </Link>
      </div>

      {/* Page Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <OgeemoIcon name="knowledge-base" className="h-10 w-10" framed={false} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
                Ogeemo Knowledge Base
              </h1>
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    aria-label="What is Ogeemo Knowledge Base and how to use it"
                    title="About Ogeemo Knowledge Base & how to use this page"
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
                      About Ogeemo Knowledge Base
                    </h2>
                  </div>

                  <div className="space-y-1">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#0c6b53] dark:text-emerald-400">
                      What this page is
                    </p>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                      Ogeemo Knowledge Base is your{' '}
                      <strong className="font-medium text-slate-800 dark:text-slate-100">read-only reference library and Q&amp;A hub</strong>{' '}
                      covering how Ogeemo works — business rules, step-by-step workflows, and navigation across{' '}
                      <span className="tabular-nums font-medium text-slate-800 dark:text-slate-100">{visibleArticles.length}</span>{' '}
                      verified articles. It never changes records or looks inside your private account data.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#0c6b53] dark:text-emerald-400">
                      How to use it
                    </p>
                    <ol className="list-decimal space-y-1.5 pl-4 text-slate-600 dark:text-slate-300 leading-relaxed">
                      <li>
                        <strong className="font-medium text-slate-800 dark:text-slate-100">Ask Ogeemo:</strong>{' '}
                        Type any &ldquo;how do I&hellip;&rdquo; or &ldquo;why did&hellip;&rdquo; question. Every answer cites the exact source articles used—click any citation to read the full guide or open that screen.
                      </li>
                      <li>
                        <strong className="font-medium text-slate-800 dark:text-slate-100">Browse Articles:</strong>{' '}
                        Switch to the <em>Browse Articles</em> tab to filter by module or search across every verified guide instantly with no wait.
                      </li>
                      <li>
                        <strong className="font-medium text-slate-800 dark:text-slate-100">Jump Straight to Work:</strong>{' '}
                        Open any article to launch its linked Ogeemo screens directly or click <em>Ask a follow-up</em> for a step-by-step breakdown.
                      </li>
                      <li>
                        <strong className="font-medium text-slate-800 dark:text-slate-100">Need Live Account Data?</strong>{' '}
                        Use <em>Operational Co-Pilot</em> to check your schedule, overdue invoices, or unbilled hours, or visit <em>Learn Ogeemo</em> for guided walkthroughs.
                      </li>
                    </ol>
                  </div>
                </PopoverContent>
              </Popover>
            </div>
            <p className="mt-1 text-sm sm:text-base text-slate-500 dark:text-slate-400">
              Verified guides and source-backed answers on how Ogeemo works across every module.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            asChild
            variant="outline"
            size="sm"
            className="h-9 rounded-lg border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 whitespace-nowrap"
          >
            <Link href="/learn">
              <GraduationCap className="mr-2 h-4 w-4 text-[#0c6b53] dark:text-emerald-400" />
              Learn Ogeemo
            </Link>
          </Button>
          <Button
            asChild
            variant="outline"
            size="sm"
            className="h-9 rounded-lg border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 whitespace-nowrap"
          >
            <Link href="/co-pilot">
              Operational Co-Pilot
              <ExternalLink className="ml-2 h-3.5 w-3.5 text-slate-400" />
            </Link>
          </Button>
        </div>
      </header>

      {/* Mode Switcher & Read-Only Guardrail */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label="Knowledge Base views"
          className="inline-flex w-full sm:w-auto items-center rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-100/75 dark:bg-slate-900/80 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'ask'}
            onClick={() => setActiveTab('ask')}
            className={cn(
              'flex flex-1 sm:flex-initial items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all',
              activeTab === 'ask'
                ? 'bg-white dark:bg-slate-800 text-[#0c6b53] dark:text-emerald-300 shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200',
            )}
          >
            <MessageSquareText className="h-4 w-4" />
            Ask Ogeemo
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'browse'}
            onClick={() => setActiveTab('browse')}
            className={cn(
              'flex flex-1 sm:flex-initial items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all',
              activeTab === 'browse'
                ? 'bg-white dark:bg-slate-800 text-[#0c6b53] dark:text-emerald-300 shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200',
            )}
          >
            <BookOpen className="h-4 w-4" />
            Browse Articles
            <span className="tabular-nums text-xs text-slate-500 dark:text-slate-400">
              ({visibleArticles.length})
            </span>
          </button>
        </div>

        <div className="inline-flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#0c6b53] dark:text-emerald-400" />
          <span>Ogeemo-only · Read-only · Never changes records or inspects private workspace data</span>
        </div>
      </div>

      {/* TAB 1: ASK OGEEMO */}
      {activeTab === 'ask' && (
        <Card className="flex min-h-[540px] flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200/70 dark:border-slate-800 bg-[#eef5f2] dark:bg-emerald-950/35 px-6 py-4">
            <div>
              <CardTitle className="text-base font-semibold text-[#23433a] dark:text-emerald-200">
                Ask Ogeemo
              </CardTitle>
              <CardDescription className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Answers are grounded strictly in verified Ogeemo documentation with clickable source articles.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {hasConversation && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowStarters((prev) => !prev)}
                  className="h-8 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white/90 dark:bg-slate-900/90 text-xs text-slate-700 dark:text-slate-200"
                >
                  <Sparkles className="mr-1.5 h-3.5 w-3.5 text-[#0c6b53] dark:text-emerald-400" />
                  {showStarters ? 'Hide ideas' : 'Topic ideas'}
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setMessages([WELCOME]);
                  setInput('');
                  setShowStarters(false);
                }}
                disabled={isThinking || !hasConversation}
                className="h-8 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white/90 dark:bg-slate-900/90 text-xs text-slate-700 dark:text-slate-200"
              >
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                New conversation
              </Button>
            </div>
          </CardHeader>

          <CardContent className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
            {messages.map((message) => {
              const isAssistant = message.role === 'assistant';
              const isWelcome = message.id === 'welcome';
              return (
                <article
                  key={message.id}
                  className={cn('flex', isAssistant ? 'justify-start' : 'justify-end')}
                >
                  <div
                    className={cn(
                      'max-w-[92%] sm:max-w-[85%] rounded-2xl px-4 py-3.5 text-sm',
                      isAssistant
                        ? 'border border-slate-200/85 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 text-slate-800 dark:text-slate-100'
                        : 'bg-[#0c6b53] text-white',
                    )}
                  >
                    <div
                      className={cn(
                        'prose prose-sm max-w-none [&_p]:mb-3 [&_p:last-child]:mb-0 [&_ol]:my-2 [&_ul]:my-2',
                        isAssistant
                          ? 'dark:prose-invert [&_a]:text-[#0c6b53] dark:[&_a]:text-emerald-400 [&_a]:underline [&_a]:font-medium'
                          : 'prose-invert [&_a]:text-emerald-100 [&_a]:underline',
                      )}
                    >
                      <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                        urlTransform={(url) => (isInternalPath(url) ? url : '')}
                      >
                        {message.content}
                      </ReactMarkdown>
                    </div>

                    {isAssistant && !isWelcome && (
                      <div className="mt-2.5 flex items-center justify-end">
                        <button
                          type="button"
                          onClick={() => void copyText(message.id, message.content)}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
                        >
                          {copiedId === message.id ? (
                            <>
                              <Check className="h-3 w-3 text-[#0c6b53] dark:text-emerald-400" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              Copy answer
                            </>
                          )}
                        </button>
                      </div>
                    )}

                    {message.citations && message.citations.length > 0 && (
                      <div className="mt-3 border-t border-slate-200/75 dark:border-slate-800 pt-3">
                        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                          Sources used
                        </p>
                        <div className="space-y-1.5">
                          {message.citations.map((citation) => {
                            const matchedArticle = articleById.get(citation.id);
                            const safeRoute =
                              citation.route && isInternalPath(citation.route)
                                ? citation.route
                                : undefined;
                            return (
                              <div
                                key={citation.id}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                              >
                                <div className="min-w-0 flex-1">
                                  <span className="text-[11px] font-semibold text-[#0c6b53] dark:text-emerald-400 mr-1.5">
                                    {citation.module}
                                  </span>
                                  {matchedArticle ? (
                                    <button
                                      type="button"
                                      onClick={() => setActiveArticle(matchedArticle)}
                                      className="text-left font-medium text-slate-800 dark:text-slate-100 hover:text-[#0c6b53] dark:hover:text-emerald-300 underline-offset-2 hover:underline"
                                    >
                                      {citation.title}
                                    </button>
                                  ) : (
                                    <span className="font-medium text-slate-800 dark:text-slate-100">
                                      {citation.title}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {matchedArticle && (
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => setActiveArticle(matchedArticle)}
                                      className="h-7 rounded-md px-2 text-xs text-slate-600 dark:text-slate-300 hover:text-[#0c6b53] dark:hover:text-emerald-300"
                                    >
                                      <FileText className="mr-1 h-3 w-3" />
                                      Read
                                    </Button>
                                  )}
                                  {safeRoute && (
                                    <Button
                                      asChild
                                      variant="outline"
                                      size="sm"
                                      className="h-7 rounded-md border-slate-200/90 dark:border-slate-700 px-2 text-xs text-slate-700 dark:text-slate-200"
                                    >
                                      <Link href={safeRoute}>
                                        Open {getRouteLabel(safeRoute)}
                                        <ExternalLink className="ml-1 h-3 w-3 text-slate-400" />
                                      </Link>
                                    </Button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}

            {(!hasConversation || showStarters) && (
              <div className="space-y-2.5 pt-1">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Popular questions across Ogeemo
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('browse')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#0c6b53] dark:text-emerald-400 hover:underline"
                  >
                    Browse all {visibleArticles.length} articles
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {STARTER_QUESTIONS.map((item) => (
                    <button
                      key={item.question}
                      type="button"
                      disabled={isThinking}
                      onClick={() => void ask(item.question)}
                      className="group flex flex-col items-start gap-0.5 rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900/60 px-3.5 py-2.5 text-left transition-colors hover:border-[#0c6b53]/45 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/25 disabled:opacity-50"
                    >
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-[#0c6b53] dark:text-emerald-400">
                        {item.module}
                      </span>
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-200 group-hover:text-slate-900 dark:group-hover:text-white leading-snug">
                        {item.question}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {isThinking && (
              <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                <LoaderCircle className="h-4 w-4 animate-spin text-[#0c6b53] dark:text-emerald-400" />
                Searching verified documentation and drafting an answer…
              </div>
            )}
            <div ref={endRef} />
          </CardContent>

          <div className="border-t border-slate-200/70 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 p-4">
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void ask(input);
              }}
              className="flex items-end gap-2"
            >
              <Textarea
                ref={textareaRef}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault();
                    void ask(input);
                  }
                }}
                placeholder="Ask how an Ogeemo feature, rule, or workflow works…"
                aria-label="Ask the Knowledge Base"
                rows={2}
                maxLength={2000}
                disabled={isThinking}
                className="min-h-[52px] resize-none rounded-xl border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
              <Button
                type="submit"
                disabled={isThinking || !input.trim()}
                className="h-[52px] rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-4 shadow-xs"
              >
                {isThinking ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span className="sr-only">Send question</span>
              </Button>
            </form>
            <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Enter to send · Shift+Enter for a new line</span>
              {input.length > 1500 && (
                <span className="tabular-nums">{input.length}/2000</span>
              )}
            </div>
          </div>
        </Card>
      )}

      {/* TAB 2: BROWSE VERIFIED ARTICLES */}
      {activeTab === 'browse' && (
        <section className="flex flex-1 flex-col gap-4">
          {/* Search & Module Filter Container */}
          <div className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  type="search"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Search articles by feature, keyword, or question (e.g., payroll, reconciliation, amber, roles)…"
                  aria-label="Search Knowledge Base articles"
                  className="h-10 rounded-xl border-slate-200/90 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-950/50 pl-10 pr-9"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                Showing {filteredArticles.length} of {visibleArticles.length} articles
              </p>
            </div>

            {/* Module Filter Row */}
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by module">
              <button
                type="button"
                onClick={() => setSelectedModule('All')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors',
                  selectedModule === 'All'
                    ? 'border-[#0c6b53] bg-[#0c6b53] text-white'
                    : 'border-slate-200/90 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700 hover:text-slate-900 dark:hover:text-white',
                )}
              >
                All Modules
                <span
                  className={cn(
                    'tabular-nums text-[11px]',
                    selectedModule === 'All' ? 'text-emerald-100' : 'text-slate-400',
                  )}
                >
                  {visibleArticles.length}
                </span>
              </button>
              {moduleCounts.map(([moduleName, count]) => {
                const isSelected = selectedModule === moduleName;
                return (
                  <button
                    key={moduleName}
                    type="button"
                    onClick={() => setSelectedModule(moduleName)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors',
                      isSelected
                        ? 'border-[#0c6b53] bg-[#0c6b53] text-white'
                        : 'border-slate-200/90 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700 hover:text-slate-900 dark:hover:text-white',
                    )}
                  >
                    {moduleName}
                    <span
                      className={cn(
                        'tabular-nums text-[11px]',
                        isSelected ? 'text-emerald-100' : 'text-slate-400',
                      )}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Article Results Grid */}
          {filteredArticles.length === 0 ? (
            <div className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                <Search className="h-5 w-5" />
              </div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                No matching articles found
              </h2>
              <p className="mx-auto mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">
                Try broader keywords, switch the module filter back to All Modules, or ask Ogeemo directly in plain language.
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {(searchQuery || selectedModule !== 'All') && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedModule('All');
                    }}
                    className="rounded-lg"
                  >
                    Reset filters
                  </Button>
                )}
                {searchQuery.trim() && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => void ask(searchQuery.trim())}
                    className="rounded-lg bg-[#0c6b53] hover:bg-[#095542] text-white"
                  >
                    <MessageSquareText className="mr-1.5 h-3.5 w-3.5" />
                    Ask Ogeemo about &ldquo;{searchQuery.trim().slice(0, 36)}
                    {searchQuery.trim().length > 36 ? '…' : ''}&rdquo;
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {filteredArticles.map((article) => {
                const safeRoutes = article.routes.filter(isInternalPath);
                return (
                  <button
                    key={article.id}
                    type="button"
                    onClick={() => setActiveArticle(article)}
                    className="group flex flex-col justify-between gap-3 rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 text-left shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all hover:border-[#0c6b53]/50 hover:shadow-[0_4px_12px_rgba(15,23,42,0.06)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0c6b53]/50"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-[#0c6b53] dark:text-emerald-400">
                          {article.module}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 text-slate-300 dark:text-slate-600 transition-transform group-hover:translate-x-0.5 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-400" />
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug group-hover:text-[#0c6b53] dark:group-hover:text-emerald-300">
                        {article.title}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2">
                        {formatArticleExcerpt(article.content)}
                      </p>
                    </div>

                    {safeRoutes.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 dark:border-slate-800/80 pt-2.5 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-medium text-slate-400 dark:text-slate-500">Screen:</span>
                        <span className="truncate font-medium text-slate-600 dark:text-slate-300">
                          {safeRoutes.slice(0, 2).map(getRouteLabel).join(' · ')}
                          {safeRoutes.length > 2 ? ` +${safeRoutes.length - 2}` : ''}
                        </span>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* VERIFIED ARTICLE READER DIALOG */}
      <Dialog
        open={Boolean(activeArticle)}
        onOpenChange={(open) => {
          if (!open) setActiveArticle(null);
        }}
      >
        <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col gap-0 overflow-hidden rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-0">
          {activeArticle && (
            <>
              <DialogHeader className="border-b border-slate-200/75 dark:border-slate-800 bg-[#eef5f2] dark:bg-emerald-950/35 px-6 py-4 text-left">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#0c6b53] dark:text-emerald-400">
                  {activeArticle.module}
                </p>
                <DialogTitle className="mt-1 text-lg font-bold text-slate-900 dark:text-slate-100 leading-snug pr-6">
                  {activeArticle.title}
                </DialogTitle>
                <DialogDescription className="sr-only">
                  Verified Ogeemo Knowledge Base documentation for {activeArticle.module}
                </DialogDescription>
              </DialogHeader>

              <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
                <div className="prose prose-sm max-w-none dark:prose-invert text-slate-700 dark:text-slate-200 leading-relaxed [&_a]:text-[#0c6b53] dark:[&_a]:text-emerald-400 [&_a]:underline [&_a]:font-medium">
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    urlTransform={(url) => (isInternalPath(url) ? url : '')}
                  >
                    {linkifyInternalPaths(activeArticle.content)}
                  </ReactMarkdown>
                </div>

                {activeArticle.routes.filter(isInternalPath).length > 0 && (
                  <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-3.5">
                    <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Related Ogeemo screens
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {activeArticle.routes.filter(isInternalPath).map((route) => (
                        <Button
                          key={route}
                          asChild
                          variant="outline"
                          size="sm"
                          className="h-8 rounded-lg border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200"
                        >
                          <Link href={route}>
                            Open {getRouteLabel(route)}
                            <ExternalLink className="ml-1.5 h-3 w-3 text-slate-400" />
                          </Link>
                        </Button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <DialogFooter className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2 border-t border-slate-200/75 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 px-6 py-3.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    void copyText(
                      `article-${activeArticle.id}`,
                      `${activeArticle.title}\n\n${activeArticle.content}`,
                    )
                  }
                  className="h-9 rounded-lg border-slate-200 dark:border-slate-700"
                >
                  {copiedId === `article-${activeArticle.id}` ? (
                    <>
                      <Check className="mr-1.5 h-3.5 w-3.5 text-[#0c6b53] dark:text-emerald-400" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="mr-1.5 h-3.5 w-3.5" />
                      Copy guide
                    </>
                  )}
                </Button>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setActiveArticle(null)}
                    className="h-9 rounded-lg border-slate-200 dark:border-slate-700"
                  >
                    Close
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => handleFollowUpFromArticle(activeArticle)}
                    className="h-9 rounded-lg bg-[#0c6b53] hover:bg-[#095542] text-white"
                  >
                    <MessageSquareText className="mr-1.5 h-3.5 w-3.5" />
                    Ask a follow-up
                  </Button>
                </div>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
