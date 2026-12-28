import type { Project } from '@/services/project-service';

const STORAGE_PREFIX = 'ogeemo-recent-projects:';
const MAX_STORED_RECENT = 20;

function storageKey(uid?: string | null): string {
  return `${STORAGE_PREFIX}${uid || 'guest'}`;
}

export function readRecentProjectIds(uid?: string | null): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(storageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
      : [];
  } catch {
    return [];
  }
}

export function recordRecentProjectVisit(projectId: string, uid?: string | null): string[] {
  if (typeof window === 'undefined' || !projectId) return [];
  const current = readRecentProjectIds(uid);
  const next = [projectId, ...current.filter((id) => id !== projectId)].slice(0, MAX_STORED_RECENT);
  try {
    window.localStorage.setItem(storageKey(uid), JSON.stringify(next));
  } catch {
    // Ignore storage quota / private-mode errors
  }
  return next;
}

function toTimestamp(value?: Date | string | null): number {
  if (!value) return Number.MAX_SAFE_INTEGER;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? Number.MAX_SAFE_INTEGER : d.getTime();
}

/**
 * Selects up to `limit` projects for the Recent projects launchpad:
 * 1. Most recently opened projects by the current user (pruning deleted IDs).
 * 2. Fallback to open (non-completed) projects sorted by nearest target date.
 * 3. Finally completed projects if fewer than `limit` exist overall.
 */
export function selectRecentProjects(
  projects: readonly Project[],
  recentIds: readonly string[],
  limit = 3,
): Project[] {
  if (projects.length === 0 || limit <= 0) return [];

  const byId = new Map(projects.map((project) => [project.id, project]));
  const picked: Project[] = [];
  const pickedIds = new Set<string>();

  for (const id of recentIds) {
    const match = byId.get(id);
    if (match && !pickedIds.has(match.id)) {
      picked.push(match);
      pickedIds.add(match.id);
      if (picked.length >= limit) return picked;
    }
  }

  const remaining = projects.filter((p) => !pickedIds.has(p.id));
  const openProjects = remaining
    .filter((p) => (p.status || 'planning') !== 'completed')
    .sort((a, b) => {
      const diff = toTimestamp(a.endDate) - toTimestamp(b.endDate);
      if (diff !== 0) return diff;
      return a.name.localeCompare(b.name);
    });

  for (const project of openProjects) {
    picked.push(project);
    pickedIds.add(project.id);
    if (picked.length >= limit) return picked;
  }

  const completedProjects = remaining
    .filter((p) => (p.status || 'planning') === 'completed')
    .sort((a, b) => a.name.localeCompare(b.name));

  for (const project of completedProjects) {
    picked.push(project);
    if (picked.length >= limit) return picked;
  }

  return picked;
}
