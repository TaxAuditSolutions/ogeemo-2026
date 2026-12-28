const RESERVED_PROJECT_SLUGS = new Set([
  'all',
  'list',
  'create',
  'inbox',
  'new',
  'edit',
  'tasks',
]);

/**
 * Converts a human-readable project name (e.g. "Audit Prep") into a clean,
 * lowercase URL slug (e.g. "audit-prep"). Never produces reserved route segments.
 */
export function slugifyProjectName(name?: string | null): string {
  const raw = (name || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '');

  if (!raw) return 'project';
  if (RESERVED_PROJECT_SLUGS.has(raw)) return `${raw}-project`;
  return raw;
}

/**
 * Computes a unique URL slug for a project name against a set of already-used slugs.
 * Duplicate names receive clean numeric suffixes: "audit-prep", "audit-prep-2", etc.
 */
export function buildUniqueProjectSlug(
  name: string,
  existingSlugs: Iterable<string>,
): string {
  const used = new Set<string>();
  for (const slug of existingSlugs) {
    if (slug) used.add(slug.toLowerCase());
  }

  const base = slugifyProjectName(name);
  if (!used.has(base) && !RESERVED_PROJECT_SLUGS.has(base)) {
    return base;
  }

  let counter = 2;
  while (used.has(`${base}-${counter}`)) {
    counter += 1;
  }
  return `${base}-${counter}`;
}

/**
 * Ensures every project in a list has a deterministic, collision-free URL slug
 * (even legacy Firestore documents created before slugs were persisted).
 * Uses oldest-first creation order so slugs stay stable across sessions.
 */
export function assignDeterministicProjectSlugs<
  T extends { id: string; name?: string; slug?: string; createdAt?: Date },
>(projects: T[]): T[] {
  const used = new Set<string>();

  // First reserve any explicitly persisted valid slugs.
  for (const project of projects) {
    const saved = project.slug?.trim().toLowerCase();
    if (saved && !RESERVED_PROJECT_SLUGS.has(saved) && !used.has(saved)) {
      used.add(saved);
    }
  }

  // Sort deterministically (oldest first, then ID) when deriving slugs for legacy docs.
  const orderedForAssignment = [...projects].sort((a, b) => {
    const timeDiff = (a.createdAt?.getTime() || 0) - (b.createdAt?.getTime() || 0);
    if (timeDiff !== 0) return timeDiff;
    return a.id.localeCompare(b.id);
  });

  const slugById = new Map<string, string>();
  for (const project of orderedForAssignment) {
    const saved = project.slug?.trim().toLowerCase();
    if (saved && !RESERVED_PROJECT_SLUGS.has(saved)) {
      slugById.set(project.id, saved);
      continue;
    }
    const derived = buildUniqueProjectSlug(project.name || 'project', used);
    used.add(derived);
    slugById.set(project.id, derived);
  }

  return projects.map((project) => ({
    ...project,
    slug: slugById.get(project.id) || slugifyProjectName(project.name),
  }));
}

/**
 * Returns the canonical clean path for a project, e.g. "/projects/audit-prep"
 * or "/projects/audit-prep/tasks".
 */
export function getProjectPath(
  project: { id: string; name?: string; slug?: string } | null | undefined,
  subPath?: string,
): string {
  if (!project) return '/projects';
  if (project.id === 'inbox') {
    return subPath ? `/projects/inbox/${subPath.replace(/^\/+/, '')}` : '/projects/inbox/tasks';
  }
  const segment =
    project.slug?.trim() ||
    (project.name ? slugifyProjectName(project.name) : project.id);
  const cleanSub = subPath ? `/${subPath.replace(/^\/+/, '')}` : '';
  return `/projects/${encodeURIComponent(segment)}${cleanSub}`;
}
