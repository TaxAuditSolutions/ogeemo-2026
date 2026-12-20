/**
 * Safely integrates edits pushed from Google AI Studio on the `ai-studio` branch
 * back into `main` WITHOUT replaying the folder-trim commit.
 *
 * How it works:
 * - Finds the latest `[ai-studio-sync-base]` commit on `origin/ai-studio` (or `--local`).
 * - Lists all commits strictly after that sync base (`<syncBase>..<ref>`).
 * - Guards against accidental deletions inside excluded folders (`scripts/`, `docs/`,
 *   `dev/`, `tmp/`, `scratch/`, `functions/`).
 * - Defaults to a dry-run preview; pass `--apply` to cherry-pick the post-sync
 *   commits onto a fresh integration branch off your current HEAD (or `--into-current`
 *   to cherry-pick directly onto the current branch).
 *
 * Usage:
 *   npm run ai-studio:pull
 *   npm run ai-studio:pull -- --apply
 *   npm run ai-studio:pull -- --local --apply
 *   npm run ai-studio:pull -- --apply --into-current
 */
import { execFileSync } from 'node:child_process';

const SYNC_BASE_MARKER = '[ai-studio-sync-base]';
const DEFAULT_BRANCH = 'ai-studio';
const DEFAULT_REMOTE = 'origin';

const PROTECTED_PREFIXES = [
    'scripts/',
    'docs/',
    'dev/',
    'tmp/',
    'scratch/',
    'functions/',
];

interface PullOptions {
    branch: string;
    remote: string;
    local: boolean;
    apply: boolean;
    intoCurrent: boolean;
    allowProtectedDeletes: boolean;
}

function parseArgs(argv: string[]): PullOptions {
    const options: PullOptions = {
        branch: DEFAULT_BRANCH,
        remote: DEFAULT_REMOTE,
        local: false,
        apply: false,
        intoCurrent: false,
        allowProtectedDeletes: false,
    };

    for (let i = 0; i < argv.length; i += 1) {
        const arg = argv[i];
        if (arg === '--branch' && argv[i + 1]) options.branch = argv[++i];
        else if (arg === '--remote' && argv[i + 1]) options.remote = argv[++i];
        else if (arg === '--local') options.local = true;
        else if (arg === '--apply') options.apply = true;
        else if (arg === '--into-current') options.intoCurrent = true;
        else if (arg === '--allow-protected-deletes') options.allowProtectedDeletes = true;
        else if (arg === '--help' || arg === '-h') {
            console.log(
                [
                    'Usage: node --import tsx scripts/pull-ai-studio-edits.ts [options]',
                    '  --branch <name>            Source AI Studio branch (default: ai-studio)',
                    '  --remote <name>            Remote name (default: origin)',
                    '  --local                    Read local <branch> instead of fetching <remote>/<branch>',
                    '  --apply                    Cherry-pick post-sync commits (default: dry-run preview)',
                    '  --into-current             With --apply, cherry-pick directly onto current branch',
                    '  --allow-protected-deletes  Allow commits that delete files in excluded folders',
                ].join('\n'),
            );
            process.exit(0);
        }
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

function timestampSlug(): string {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
}

function main() {
    const options = parseArgs(process.argv.slice(2));
    const repoRoot = git(['rev-parse', '--show-toplevel'], process.cwd());

    const currentBranch = git(['rev-parse', '--abbrev-ref', 'HEAD'], repoRoot);
    if (currentBranch === options.branch) {
        throw new Error(
            `Switch away from "${options.branch}" (for example to "main") before pulling AI Studio edits.`,
        );
    }

    let targetRef: string;
    if (options.local) {
        targetRef = options.branch;
        if (!refExists(targetRef, repoRoot)) {
            throw new Error(`Local branch "${targetRef}" does not exist.`);
        }
    } else {
        git(['fetch', options.remote, options.branch], repoRoot);
        targetRef = `${options.remote}/${options.branch}`;
        if (!refExists(targetRef, repoRoot)) {
            throw new Error(`Remote ref "${targetRef}" does not exist.`);
        }
    }

    const syncBase = git(
        ['log', '-n', '1', `--grep=${SYNC_BASE_MARKER}`, '--fixed-strings', '--format=%H', targetRef],
        repoRoot,
    );
    if (!syncBase) {
        throw new Error(
            `Could not find a ${SYNC_BASE_MARKER} commit on "${targetRef}". Aborting to avoid replaying folder deletions.`,
        );
    }

    const syncBaseShort = git(['rev-parse', '--short', syncBase], repoRoot);
    const rawCommits = git(['rev-list', '--reverse', `${syncBase}..${targetRef}`], repoRoot);
    const commits = rawCommits ? rawCommits.split('\n').filter(Boolean) : [];

    if (commits.length === 0) {
        console.log(`No new commits on "${targetRef}" since sync base ${syncBaseShort}.`);
        return;
    }

    const diffLines = git(['diff', '--name-status', `${syncBase}..${targetRef}`], repoRoot)
        .split('\n')
        .filter(Boolean);

    const protectedDeletes: string[] = [];
    for (const line of diffLines) {
        const [status, filePath] = line.split('\t');
        if (status === 'D' && filePath && PROTECTED_PREFIXES.some((prefix) => filePath.startsWith(prefix))) {
            protectedDeletes.push(filePath);
        }
    }

    console.log(`Found ${commits.length} commit(s) on "${targetRef}" after sync base ${syncBaseShort}:`);
    const commitSummary = git(['log', '--oneline', '--reverse', `${syncBase}..${targetRef}`], repoRoot);
    console.log(commitSummary);
    console.log('\nChanged files:');
    for (const line of diffLines) {
        console.log(`  ${line}`);
    }

    if (protectedDeletes.length > 0 && !options.allowProtectedDeletes) {
        throw new Error(
            [
                '\nBlocked: the post-sync commits delete protected excluded paths:',
                ...protectedDeletes.map((p) => `  - ${p}`),
                'Inspect those commits or re-run with `--allow-protected-deletes` if intentional.',
            ].join('\n'),
        );
    }

    if (!options.apply) {
        const localFlag = options.local ? ' --local' : '';
        console.log(
            `\nDry run only. To cherry-pick these ${commits.length} commit(s) onto a fresh integration branch off "${currentBranch}", run:\n  npm run ai-studio:pull --${localFlag} --apply`,
        );
        return;
    }

    const dirty = git(['status', '--porcelain'], repoRoot);
    if (dirty) {
        throw new Error('Working tree must be clean before running with `--apply`.');
    }

    let destinationBranch = currentBranch;
    if (!options.intoCurrent) {
        destinationBranch = `ai-studio-import-${timestampSlug()}`;
        git(['checkout', '-b', destinationBranch], repoRoot);
        console.log(`\nCreated integration branch "${destinationBranch}" off "${currentBranch}".`);
    }

    try {
        git(['cherry-pick', ...commits], repoRoot);
    } catch (error) {
        console.error('\nCherry-pick paused due to a conflict or error.');
        console.error('Resolve conflicts, then run `git cherry-pick --continue`, or cancel with `git cherry-pick --abort`.');
        throw error;
    }

    console.log(`\nSuccessfully cherry-picked ${commits.length} commit(s) onto "${destinationBranch}".`);
    console.log('Next steps:');
    console.log('  1. Run `npm test` to verify everything passes.');
    if (!options.intoCurrent) {
        console.log(`  2. Merge "${destinationBranch}" into "${currentBranch}" when ready.`);
    }
    console.log('  3. Run `npm run ai-studio:sync -- --allow-unpulled --push` to refresh the ai-studio sync base.');
}

try {
    main();
} catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
}
