'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { allMenuItems } from '@/lib/menu-items';

/**
 * The universal "last page visited" back link, rendered by the app layout at
 * the top of every page's content (beta feedback: keep one consistent style
 * and have every page show where the user just came from). The trail lives in
 * sessionStorage so it survives the full-page reloads used by workspace
 * switches, auth redirects and post-save jumps. Hidden when there is no
 * previous page in this tab (first landing / brand-new tab), and hidden while
 * the page itself offers a "Back to" link to the same destination — checked
 * with a MutationObserver because page-level headers often render after async
 * data loads, so a one-shot check would miss them.
 */

const NAV_TRAIL_KEY = 'ogeemo-nav-trail';
const NAV_LABELS_KEY = 'ogeemo-nav-labels';
const MAX_LABEL_LENGTH = 48;

const STATIC_ROUTE_LABELS: Record<string, string> = {
  '/projects': 'Projects',
  '/projects/list': 'Projects List',
  '/projects/all': 'Projects List',
  '/projects/create': 'New Project',
  '/projects/inbox/tasks': 'Action Items',
  '/project-plan': 'Project Planner',
  '/tasks': 'Tasks',
};

function readTrail(): string[] {
  try {
    const raw = window.sessionStorage.getItem(NAV_TRAIL_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    return Array.isArray(parsed)
      ? parsed.filter((entry): entry is string => typeof entry === 'string')
      : [];
  } catch {
    return [];
  }
}

function writeTrail(trail: string[]): void {
  try {
    window.sessionStorage.setItem(NAV_TRAIL_KEY, JSON.stringify(trail.slice(-25)));
  } catch {
    // Storage unavailable — the link simply hides until the next soft navigation.
  }
}

function readLabelMap(): Record<string, string> {
  try {
    const raw = window.sessionStorage.getItem(NAV_LABELS_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, string>;
    }
    return {};
  } catch {
    return {};
  }
}

function writeLabelMap(map: Record<string, string>): void {
  try {
    const entries = Object.entries(map).slice(-60);
    window.sessionStorage.setItem(NAV_LABELS_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Ignore storage quota errors.
  }
}

function normalizeLabel(label: string): string {
  const clean = label.replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  if (clean.length <= MAX_LABEL_LENGTH) return clean;
  return `${clean.slice(0, MAX_LABEL_LENGTH - 1).trimEnd()}…`;
}

/**
 * Registers a human-readable title for a route (e.g. "Audit Prep" for
 * "/projects/audit-prep") so subsequent pages display "Back to Audit Prep"
 * instead of guessing from the URL path.
 */
export function registerPageTrailLabel(pathname: string, label: string): void {
  if (typeof window === 'undefined' || !pathname) return;
  const clean = normalizeLabel(label);
  if (!clean) return;
  const labels = readLabelMap();
  if (labels[pathname] === clean) return;
  labels[pathname] = clean;
  writeLabelMap(labels);
}

/**
 * Replaces the latest trail entry when a canonical redirect upgrades an old
 * URL (e.g. "/projects/HEGxKXRQDO4uxSkz8WwA" -> "/projects/audit-prep") so the
 * Back button never points back to the pre-redirect ID URL.
 */
export function replaceTrailPath(oldPath: string, newPath: string, label?: string): void {
  if (typeof window === 'undefined' || !oldPath || !newPath) return;
  const trail = readTrail();
  const updated = trail.map((entry) => (entry === oldPath ? newPath : entry));
  // Deduplicate adjacent identical entries created by the replacement.
  const compacted: string[] = [];
  for (const entry of updated) {
    if (compacted[compacted.length - 1] !== entry) {
      compacted.push(entry);
    }
  }
  writeTrail(compacted);
  if (label) {
    registerPageTrailLabel(newPath, label);
  }
}

/**
 * Detects opaque database document IDs (Firestore 20-char auto-IDs, UUIDs,
 * long random tokens) so they never leak into user-facing "Back to ..." buttons.
 */
function isLikelyOpaqueId(segment: string): boolean {
  if (!segment) return false;
  // Standard UUID
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(segment)) {
    return true;
  }
  // No hyphens/spaces, 14+ alphanumeric chars containing mixed case or digits (Firestore IDs are 20 chars)
  if (
    /^[A-Za-z0-9_-]{14,}$/.test(segment) &&
    !segment.includes('-') &&
    ((/[A-Z]/.test(segment) && /[a-z]/.test(segment)) || /\d/.test(segment))
  ) {
    return true;
  }
  // Purely numeric ID
  if (/^\d{4,}$/.test(segment)) {
    return true;
  }
  return false;
}

function titleCaseSegment(segment: string): string {
  let decoded = segment;
  try {
    decoded = decodeURIComponent(segment);
  } catch {
    decoded = segment;
  }
  return decoded
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function fallbackLabelForDynamicRoute(pathname: string): string | null {
  const segments = pathname.split('/').filter(Boolean);
  if (segments.length === 0) return 'Home';

  // /projects/<slug-or-id> and sub-pages
  if (segments[0] === 'projects') {
    if (segments.length === 1 || segments[1] === 'all') return 'Projects';
    if (segments[1] === 'create') return 'New Project';
    if (segments[2] === 'tasks') return 'Project Board';
    if (segments[2] === 'edit') return 'Edit Project';
    if (segments.length === 2) {
      return isLikelyOpaqueId(segments[1]) ? 'Project' : titleCaseSegment(segments[1]);
    }
  }

  // /contacts/<id>
  if (segments[0] === 'contacts' && segments.length >= 2) {
    return isLikelyOpaqueId(segments[1]) ? 'Contact' : titleCaseSegment(segments[1]);
  }

  // /accounting/quotes/<id>, /accounting/work-orders/<id>, /accounting/invoices/<id>
  if (segments[0] === 'accounting' && segments.length >= 3) {
    if (segments[1] === 'quotes' && isLikelyOpaqueId(segments[2])) return 'Quote';
    if (segments[1] === 'work-orders' && isLikelyOpaqueId(segments[2])) return 'Work Order';
    if (segments[1] === 'invoices' && isLikelyOpaqueId(segments[2])) return 'Invoice';
  }

  // /user-notes/<id>
  if (segments[0] === 'user-notes' && segments.length >= 2) {
    return isLikelyOpaqueId(segments[1]) ? 'Note' : titleCaseSegment(segments[1]);
  }

  return null;
}

function labelForPath(pathname: string, storedLabels?: Record<string, string>): string {
  const staticLabel = STATIC_ROUTE_LABELS[pathname];
  if (staticLabel) return staticLabel;

  const known = allMenuItems.find((item) => item.href === pathname);
  if (known) return known.label;

  const labels = storedLabels ?? (typeof window !== 'undefined' ? readLabelMap() : {});
  if (labels[pathname]) return labels[pathname];

  const dynamicFallback = fallbackLabelForDynamicRoute(pathname);
  if (dynamicFallback) return dynamicFallback;

  const segments = pathname.split('/').filter(Boolean);
  const lastSegment = segments[segments.length - 1];
  if (!lastSegment) return 'Home';

  if (isLikelyOpaqueId(lastSegment)) {
    const parentSegment = segments[segments.length - 2];
    return parentSegment ? titleCaseSegment(parentSegment) : 'Previous Page';
  }

  return titleCaseSegment(lastSegment);
}

export function LastPageBack() {
  const pathname = usePathname();
  const [previousPath, setPreviousPath] = useState<string | null>(null);
  const [previousLabel, setPreviousLabel] = useState<string>('');
  const [isDuplicated, setIsDuplicated] = useState(false);

  useEffect(() => {
    const trail = readTrail();
    const last = trail[trail.length - 1] ?? null;
    let resolvedPrev: string | null = null;
    if (last === pathname) {
      // Same page after a reload or re-render — the entry before it is the previous page.
      resolvedPrev = trail.length >= 2 ? trail[trail.length - 2] : null;
    } else {
      // New page via soft or hard navigation — remember where we came from.
      if (last) resolvedPrev = last;
      writeTrail([...trail, pathname]);
    }
    setPreviousPath(resolvedPrev);
    setPreviousLabel(resolvedPrev ? labelForPath(resolvedPrev) : '');
  }, [pathname]);

  // Capture the current page's real human heading (e.g. "Audit Prep",
  // "Maple Ridge Properties", "Quote #104") once async data renders so the
  // next page's "Back to ..." button shows the real record name instead of an ID.
  useEffect(() => {
    if (!pathname) return;
    if (STATIC_ROUTE_LABELS[pathname] || allMenuItems.some((item) => item.href === pathname)) {
      return;
    }

    const captureTitle = () => {
      const heading = document.querySelector('main h1');
      const text = normalizeLabel(heading?.textContent || '');
      if (!text || text.toLowerCase().startsWith('loading')) return;
      registerPageTrailLabel(pathname, text);
    };

    captureTitle();
    const observer = new MutationObserver(captureTitle);
    const mainElement = document.querySelector('main');
    if (mainElement) {
      observer.observe(mainElement, { childList: true, subtree: true, characterData: true });
    }
    return () => observer.disconnect();
  }, [pathname]);

  // Defer to the page: while the current page offers its own "Back to <same
  // destination>" link, do not repeat it here. Re-checked on DOM mutations
  // because page headers frequently render only after async data arrives.
  useEffect(() => {
    if (!previousPath) {
      setIsDuplicated(false);
      return;
    }
    const check = () => {
      const container = document.getElementById('last-page-back');
      const resolvedLabel = labelForPath(previousPath);
      setPreviousLabel(resolvedLabel);
      const ownLabel = `Back to ${resolvedLabel}`.toLowerCase();
      const candidates = Array.from(document.querySelectorAll('main a[href], main button'));
      const found = candidates.some((element) => {
        if (container?.contains(element)) return false;
        const text = (element.textContent || '').trim().toLowerCase();
        if (!text.startsWith('back to ')) return false;
        const href = element.getAttribute('href');
        if (href && href === previousPath) return true;
        return text === ownLabel;
      });
      setIsDuplicated(found);
    };
    check();
    const observer = new MutationObserver(check);
    const mainElement = document.querySelector('main');
    if (mainElement) {
      observer.observe(mainElement, { childList: true, subtree: true, characterData: true });
    }
    return () => observer.disconnect();
  }, [previousPath, pathname]);

  if (!previousPath || previousPath === pathname || isDuplicated) return null;

  const displayLabel = previousLabel || labelForPath(previousPath);

  return (
    <div id="last-page-back" className="print:hidden">
      <Button asChild variant="outline" size="sm">
        <Link href={previousPath} aria-label={`Back to ${displayLabel}`}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to {displayLabel}
        </Link>
      </Button>
    </div>
  );
}
