#!/usr/bin/env node
/**
 * One-command script to safely pull app changes from origin/ai-studio into main
 * and push them to the live web app — automatically skipping AI Studio sandbox files.
 *
 * Usage:
 *   npm run ship
 *   npm run ship -- "Upgrade Document Manager"
 *   npm run ship -- --dry-run
 */

import { execFileSync } from 'node:child_process';

const REMOTE = 'origin';
const SOURCE_BRANCH = 'ai-studio';
const TARGET_BRANCH = 'main';

// Only paths matching these prefixes/exact names are pulled into main.
const ALLOWED_PREFIXES = ['src/', 'public/images/'];
const ALLOWED_EXACT = new Set([
  'firestore.rules',
  'storage.rules',
  'public/favicon.ico',
  'public/manifest.json',
  'scripts/ship-from-ai-studio.mjs',
]);

// Explicitly skipped AI Studio sandbox / environment files.
const BLOCKED_PREFIXES = ['.aistudio/'];
const BLOCKED_EXACT = new Set([
  'bun.lock',
  'package.json',
  'package-lock.json',
  'next.config.js',
  'next.config.mjs',
  'next.config.ts',
  'firebase-applet-config.json',
  'metadata.json',
  'AGENTS.md',
  '.env',
  '.env.local',
]);

function git(args, options = {}) {
  return execFileSync('git', args, {
    encoding: 'utf8',
    stdio: options.inherit ? 'inherit' : ['ignore', 'pipe', 'pipe'],
  });
}

/**
 * Reads src/components/icons/ogeemo-icons.tsx from origin/ai-studio and returns
 * the exact set of public/assets/aistudio/* files actually used by the app.
 * This ensures real Precision icons always ship while chat screenshots & PDFs are skipped.
 */
function getReferencedAiStudioAssets() {
  const referenced = new Set();
  try {
    const content = git(['show', `${REMOTE}/${SOURCE_BRANCH}:src/components/icons/ogeemo-icons.tsx`]);
    const regex = /['"]\/assets\/aistudio\/([^'"]+)['"]/g;
    let match;
    while ((match = regex.exec(content)) !== null) {
      referenced.add(`public/assets/aistudio/${match[1]}`);
    }
  } catch {
    // Fallback if file does not exist on source branch
  }
  return referenced;
}

function isAllowedAppFile(filePath, referencedAssets) {
  const normalized = filePath.replace(/\\/g, '/').trim();
  if (!normalized) return false;
  if (BLOCKED_EXACT.has(normalized)) return false;
  if (BLOCKED_PREFIXES.some((prefix) => normalized.startsWith(prefix))) return false;
  if (normalized.startsWith('public/assets/aistudio/')) {
    return referencedAssets.has(normalized);
  }
  if (ALLOWED_EXACT.has(normalized)) return true;
  if (ALLOWED_PREFIXES.some((prefix) => normalized.startsWith(prefix))) return true;
  return false;
}

async function main() {
  const rawArgs = process.argv.slice(2);
  const isDryRun = rawArgs.includes('--dry-run');
  const messageArg = rawArgs.find((arg) => !arg.startsWith('-'));

  console.log('\n=== Ogeemo Easy Ship (AI Studio -> Live Main) ===\n');

  // 1. Verify current branch is main
  const currentBranch = git(['rev-parse', '--abbrev-ref', 'HEAD']).trim();
  if (currentBranch !== TARGET_BRANCH) {
    console.error(
      `Stopped: You are currently on branch "${currentBranch}". Switch to "${TARGET_BRANCH}" first (git checkout ${TARGET_BRANCH}).`
    );
    process.exit(1);
  }

  // 2. Ensure working tree has no unrelated uncommitted changes (ignore auto-generated Next.js files & first-time bootstrap)
  const IGNORED_LOCAL_DIRTY = [
    'scripts/ship-from-ai-studio.mjs',
    'next-env.d.ts',
    'tsconfig.tsbuildinfo',
  ];
  const dirtyLines = git(['status', '--porcelain'])
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter(Boolean)
    .filter((line) => !IGNORED_LOCAL_DIRTY.some((f) => line.endsWith(f)));
  if (dirtyLines.length > 0) {
    console.error('Stopped: You have uncommitted local changes on main:');
    console.error(dirtyLines.join('\n'));
    console.error('\nPlease commit or stash them before running this script.');
    process.exit(1);
  }

  // 3. Fetch latest main and ai-studio from GitHub, and fast-forward local main if needed
  console.log(`Fetching latest updates from ${REMOTE}/${TARGET_BRANCH} and ${REMOTE}/${SOURCE_BRANCH}...`);
  git(['fetch', REMOTE, TARGET_BRANCH, SOURCE_BRANCH], { inherit: true });

  const behindCount = Number(
    git(['rev-list', '--count', `HEAD..${REMOTE}/${TARGET_BRANCH}`]).trim() || '0'
  );
  if (behindCount > 0) {
    console.log(`Local ${TARGET_BRANCH} is ${behindCount} commit(s) behind ${REMOTE}/${TARGET_BRANCH}; fast-forwarding...`);
    git(['merge', '--ff-only', `${REMOTE}/${TARGET_BRANCH}`], { inherit: true });
  }

  // 4. Compare main against origin/ai-studio
  const referencedAssets = getReferencedAiStudioAssets();
  const diffOutput = git([
    'diff',
    '--name-only',
    '--diff-filter=ACMR',
    'HEAD',
    `${REMOTE}/${SOURCE_BRANCH}`,
  ]).trim();

  const allChanged = diffOutput ? diffOutput.split(/\r?\n/).filter(Boolean) : [];
  const filesToPull = allChanged.filter((f) => isAllowedAppFile(f, referencedAssets));
  const skippedFiles = allChanged.filter((f) => !isAllowedAppFile(f, referencedAssets));

  if (filesToPull.length === 0) {
    console.log('\nYour live main branch already has all app changes from AI Studio. Nothing new to commit!');
    if (skippedFiles.length > 0) {
      console.log(`(Safely ignored ${skippedFiles.length} AI Studio sandbox/attachment file(s).)`);
    }
    const aheadCount = Number(
      git(['rev-list', '--count', `${REMOTE}/${TARGET_BRANCH}..HEAD`]).trim() || '0'
    );
    if (aheadCount > 0 && !isDryRun) {
      console.log(`\nPushing ${aheadCount} unpushed local commit(s) to ${REMOTE}/${TARGET_BRANCH}...`);
      git(['push', REMOTE, TARGET_BRANCH], { inherit: true });
    }
    console.log('\nReminder: If your live web app deploys via Firebase Hosting (not App Hosting auto-deploy), run: npm run deploy:app\n');
    return;
  }

  console.log(`\nReady to pull ${filesToPull.length} app file(s) from ${REMOTE}/${SOURCE_BRANCH}:`);
  for (const file of filesToPull) {
    console.log(`  + ${file}`);
  }

  if (skippedFiles.length > 0) {
    console.log(`\nSafely skipping ${skippedFiles.length} AI Studio sandbox/attachment file(s):`);
    for (const file of skippedFiles) {
      console.log(`  - ${file}`);
    }
  }

  if (isDryRun) {
    console.log('\nDry run complete. Run without --dry-run to commit and push these changes.');
    return;
  }

  const today = new Date().toISOString().slice(0, 10);
  const commitMessage = messageArg || `Update app from AI Studio (${today})`;

  // 5. Checkout ONLY the safe app files from origin/ai-studio
  console.log('\nPulling files into main...');
  git(['checkout', `${REMOTE}/${SOURCE_BRANCH}`, '--', ...filesToPull]);
  git(['add', '--', ...filesToPull]);

  // Verify something is actually staged
  const staged = git(['diff', '--cached', '--name-only']).trim();
  if (!staged) {
    console.log('No file differences remained after staging. Nothing to commit.');
    return;
  }

  // 6. Commit & push to origin main
  console.log(`\nCommitting: "${commitMessage}"`);
  git(['commit', '-m', commitMessage], { inherit: true });

  console.log(`\nPushing to ${REMOTE}/${TARGET_BRANCH}...`);
  git(['push', REMOTE, TARGET_BRANCH], { inherit: true });

  console.log('\nDone! Your changes are now pushed to GitHub main.');
  console.log('Note: If your live site uses Firebase App Hosting, allow 3–5 minutes for rollout.');
  console.log('      If your live site uses Firebase Hosting instead, run: npm run deploy:app\n');
}

main().catch((err) => {
  const msg = err?.stderr?.toString?.() || err?.message || String(err);
  console.error('\nShip failed:', msg.trim());
  process.exit(1);
});
