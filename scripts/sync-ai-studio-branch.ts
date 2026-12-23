/**
 * Creates or refreshes a dedicated Git branch (default: `ai-studio`) from `main`
 * while staying strictly under Google AI Studio's 999-file GitHub import cap.
 *
 * How it works:
 * - Runs inside an isolated temporary `git worktree` so your working tree on `main`
 *   is never disturbed.
 * - Preserves fast-forward Git history on `ai-studio` (no force-push needed) by
 *   applying `<from>`'s exact tree on top of the existing `ai-studio` branch, then
 *   removing only non-runtime / excluded paths.
 * - Refuses to overwrite unpulled commits made on `ai-studio` after the last
 *   `[ai-studio-sync-base]` commit unless `--allow-unpulled` is passed.
 * - Aborts if the resulting tracked file count exceeds `--max-files` (default 999).
 *
 * Usage:
 *   npm run ai-studio:sync
 *   npm run ai-studio:sync -- --push
 *   npm run ai-studio:sync -- --from main --branch ai-studio --max-files 999
 *   npm run ai-studio:sync -- --allow-unpulled --push
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const SYNC_BASE_MARKER = '[ai-studio-sync-base]';
const DEFAULT_BRANCH = 'ai-studio';
const DEFAULT_FROM = 'main';
const DEFAULT_REMOTE = 'origin';
const DEFAULT_MAX_FILES = 999;
const DEFAULT_WARN_HEADROOM = 20;

/**
 * Paths removed on the `ai-studio` branch (they remain intact on `main`).
 * `functions/src/` (4 files) and `docs/time-billing-model.md` (1 file) are
 * intentionally retained so the full `npm test` suite passes on `ai-studio`.
 */
const EXCLUDED_PATHS = [
    'tests',
    'scripts',
    'docs',
    'dev',
    'tmp',
    'scratch',
    'functions/package.json',
    'functions/package-lock.json',
    'functions/tsconfig.json',
    'functions/lib',
    '.vscode',
    '.idx',
    '.bin',
    '.clinerules',
    '.gitattributes',
    'test.js',
];

/** Specific files restored from `<from>` even though their parent dir is excluded. */
const RETAINED_SUBPATHS = [
    'docs/help-standard.md',
    'docs/time-billing-model.md',
];

interface SyncOptions {
    branch: string;
    from: string;
    remote: string;
    maxFiles: number;
    warnHeadroom: number;
    push: boolean;
    allowUnpulled: boolean;
    skipFetch: boolean;
}

function parseArgs(argv: string[]): SyncOptions {
    const options: SyncOptions = {
        branch: DEFAULT_BRANCH,
        from: DEFAULT_FROM,
        remote: DEFAULT_REMOTE,
        maxFiles: DEFAULT_MAX_FILES,
        warnHeadroom: DEFAULT_WARN_HEADROOM,
        push: false,
        allowUnpulled: false,
        skipFetch: false,
    };

    for (let i = 0; i < argv.length; i += 1) {
        const arg = argv[i];
        if (arg === '--branch' && argv[i + 1]) options.branch = argv[++i];
        else if (arg === '--from' && argv[i + 1]) options.from = argv[++i];
        else if (arg === '--remote' && argv[i + 1]) options.remote = argv[++i];
        else if (arg === '--max-files' && argv[i + 1]) options.maxFiles = Number(argv[++i]);
        else if (arg === '--warn-headroom' && argv[i + 1]) options.warnHeadroom = Number(argv[++i]);
        else if (arg === '--push') options.push = true;
        else if (arg === '--allow-unpulled') options.allowUnpulled = true;
        else if (arg === '--skip-fetch') options.skipFetch = true;
        else if (arg === '--help' || arg === '-h') {
            console.log(
                [
                    'Usage: node --import tsx scripts/sync-ai-studio-branch.ts [options]',
                    '  --branch <name>       Target branch name (default: ai-studio)',
                    '  --from <ref>          Source Git ref to sync from (default: main)',
                    '  --remote <name>       Remote name (default: origin)',
                    '  --max-files <n>       Maximum allowed tracked files (default: 999)',
                    '  --warn-headroom <n>   Warn when remaining headroom is below n (default: 20)',
                    '  --push                Push updated branch to remote',
                    '  --allow-unpulled      Proceed even if target branch has unpulled commits',
                    '  --skip-fetch          Do not fetch remote branch before syncing',
                ].join('\n'),
            );
            process.exit(0);
        }
    }

    if (!Number.isInteger(options.maxFiles) || options.maxFiles < 1) {
        throw new Error(`Invalid --max-files value: ${options.maxFiles}`);
    }
    return options;
}

function git(args: string[], cwd: string): string {
    return execFileSync('git', args, {
        cwd,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
}

function refExists(ref: string, cwd: string): boolean {
    try {
        git(['rev-parse', '--verify', '--quiet', ref], cwd);
        return true;
    } catch {
        return false;
    }
}

function summarizeByTopLevel(files: string[]): Array<[string, number]> {
    const counts = new Map<string, number>();
    for (const file of files) {
        const slash = file.indexOf('/');
        const key = slash === -1 ? '(root)' : file.slice(0, slash);
        counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

function findUnpulledCommits(branchRef: string, cwd: string): string[] {
    const lastSyncBase = git(
        ['log', '-n', '1', `--grep=${SYNC_BASE_MARKER}`, '--fixed-strings', '--format=%H', branchRef],
        cwd,
    );
    if (!lastSyncBase) return [];
    const raw = git(['rev-list', '--reverse', `${lastSyncBase}..${branchRef}`], cwd);
    return raw ? raw.split('\n').filter(Boolean) : [];
}

function main() {
    const options = parseArgs(process.argv.slice(2));
    const repoRoot = git(['rev-parse', '--show-toplevel'], process.cwd());

    const currentBranch = git(['rev-parse', '--abbrev-ref', 'HEAD'], repoRoot);
    if (currentBranch === options.branch) {
        throw new Error(
            `Cannot sync while checked out on "${options.branch}". Switch to "${options.from}" first.`,
        );
    }

    const dirtyStatus = git(['status', '--porcelain'], repoRoot);
    if (dirtyStatus) {
        console.warn(
            `Warning: your working tree has uncommitted changes. Syncing uses committed ref "${options.from}" only.`,
        );
    }

    if (!refExists(options.from, repoRoot)) {
        throw new Error(`Source ref "${options.from}" does not exist.`);
    }

    const remoteRef = `${options.remote}/${options.branch}`;
    if (!options.skipFetch) {
        try {
            git(['fetch', options.remote, options.branch], repoRoot);
        } catch {
            // Remote branch may not exist yet on initial publish.
        }
    }

    const hasLocalBranch = refExists(`refs/heads/${options.branch}`, repoRoot);
    const hasRemoteBranch = refExists(`refs/remotes/${remoteRef}`, repoRoot);

    // Determine the base commit for the ai-studio branch so history stays fast-forwardable.
    let existingBranchRef: string | null = null;
    if (hasLocalBranch && hasRemoteBranch) {
        // Prefer whichever is ahead; abort if they diverged.
        const localAhead = Number(git(['rev-list', '--count', `${remoteRef}..${options.branch}`], repoRoot));
        const remoteAhead = Number(git(['rev-list', '--count', `${options.branch}..${remoteRef}`], repoRoot));
        if (localAhead > 0 && remoteAhead > 0) {
            throw new Error(
                `Local "${options.branch}" and "${remoteRef}" have diverged (${localAhead} local, ${remoteAhead} remote). Reconcile them first.`,
            );
        }
        if (remoteAhead > 0) {
            git(['branch', '-f', options.branch, remoteRef], repoRoot);
        }
        existingBranchRef = options.branch;
    } else if (hasRemoteBranch) {
        git(['branch', options.branch, remoteRef], repoRoot);
        existingBranchRef = options.branch;
    } else if (hasLocalBranch) {
        existingBranchRef = options.branch;
    }

    if (existingBranchRef) {
        const unpulled = findUnpulledCommits(existingBranchRef, repoRoot);
        if (unpulled.length > 0 && !options.allowUnpulled) {
            const logPreview = git(
                ['log', '--oneline', `${unpulled[0]}^..${existingBranchRef}`],
                repoRoot,
            );
            throw new Error(
                [
                    `Refusing to overwrite ${unpulled.length} commit(s) on "${existingBranchRef}" made after the last ${SYNC_BASE_MARKER}:`,
                    logPreview,
                    '',
                    'Run `npm run ai-studio:pull` first to bring those edits into main, or re-run with `--allow-unpulled` if they are already integrated.',
                ].join('\n'),
            );
        }
    }

    const fromFullSha = git(['rev-parse', options.from], repoRoot);
    const fromShortSha = git(['rev-parse', '--short', options.from], repoRoot);

    const worktreeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ogeemo-ai-studio-sync-'));

    try {
        if (existingBranchRef) {
            git(['worktree', 'add', worktreeDir, options.branch], repoRoot);
        } else {
            git(['worktree', 'add', '-b', options.branch, worktreeDir, options.from], repoRoot);
        }

        // Replace the worktree index and files with `<from>`'s exact committed tree.
        git(['read-tree', '--reset', '-u', fromFullSha], worktreeDir);
        git(['clean', '-fd'], worktreeDir);

        // Remove excluded paths from the ai-studio branch.
        git(['rm', '-rf', '--ignore-unmatch', '--', ...EXCLUDED_PATHS], worktreeDir);

        // Restore explicitly retained subpaths required by tests.
        for (const retained of RETAINED_SUBPATHS) {
            git(['checkout', fromFullSha, '--', retained], worktreeDir);
        }

        const trackedFiles = git(['ls-files'], worktreeDir).split('\n').filter(Boolean);
        const totalCount = trackedFiles.length;
        const headroom = options.maxFiles - totalCount;
        const breakdown = summarizeByTopLevel(trackedFiles);

        console.log(`Prepared "${options.branch}" from ${options.from} (${fromShortSha}):`);
        console.log(`- Tracked files: ${totalCount} / ${options.maxFiles} (headroom: ${headroom})`);
        for (const [dir, count] of breakdown) {
            console.log(`  - ${dir}: ${count}`);
        }

        if (totalCount > options.maxFiles) {
            throw new Error(
                `Tracked file count (${totalCount}) exceeds the cap of ${options.maxFiles} by ${totalCount - options.maxFiles} file(s). Aborting without committing.`,
            );
        }

        if (headroom < options.warnHeadroom) {
            console.warn(
                `Warning: only ${headroom} file(s) of headroom left below ${options.maxFiles}.`,
            );
        }

        const stagedChanges = git(['diff', '--cached', '--name-only'], worktreeDir);
        const headSubject = git(['log', '-n', '1', '--format=%s'], worktreeDir);
        const needsCommit = Boolean(stagedChanges) || !headSubject.includes(SYNC_BASE_MARKER);

        if (!needsCommit) {
            console.log(`Branch "${options.branch}" is already up to date with ${options.from} (${fromShortSha}).`);
        } else {
            const message = [
                `chore(ai-studio): sync from ${options.from} (${fromShortSha}) ${SYNC_BASE_MARKER}`,
                '',
                `Synced-From: ${fromFullSha}`,
                `Tracked-Files: ${totalCount}/${options.maxFiles}`,
            ].join('\n');

            git(['commit', '--allow-empty', '-m', message], worktreeDir);
            const newSha = git(['rev-parse', '--short', 'HEAD'], worktreeDir);
            console.log(`Committed sync base ${newSha} on branch "${options.branch}".`);
        }

        if (options.push) {
            git(['push', '-u', options.remote, options.branch], worktreeDir);
            console.log(`Pushed "${options.branch}" to "${options.remote}/${options.branch}".`);
        } else {
            console.log(`Dry local update complete. Push when ready with: git push -u ${options.remote} ${options.branch}`);
        }
    } finally {
        try {
            git(['worktree', 'remove', '--force', worktreeDir], repoRoot);
        } catch {
            fs.rmSync(worktreeDir, { recursive: true, force: true });
            try {
                git(['worktree', 'prune'], repoRoot);
            } catch {
                // Ignore cleanup failure.
            }
        }
    }
}

try {
    main();
} catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
}
