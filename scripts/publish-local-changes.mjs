#!/usr/bin/env node

import { execFileSync } from 'node:child_process';

const REMOTE = 'origin';
const BRANCH = 'main';

function git(args, options = {}) {
  return execFileSync('git', args, {
    encoding: 'utf8',
    stdio: options.inherit ? 'inherit' : ['ignore', 'pipe', 'pipe'],
  });
}

function run(command, args) {
  execFileSync(command, args, {
    stdio: 'inherit',
  });
}

function main() {
  const messageArg = process.argv.slice(2).find((arg) => !arg.startsWith('-'));
  const currentBranch = git(['rev-parse', '--abbrev-ref', 'HEAD']).trim();

  if (currentBranch !== BRANCH) {
    console.error(`Stopped: switch to "${BRANCH}" before publishing.`);
    process.exit(1);
  }

  git(['fetch', REMOTE, BRANCH], { inherit: true });
  const behindCount = Number(
    git(['rev-list', '--count', `HEAD..${REMOTE}/${BRANCH}`]).trim() || '0'
  );

  if (behindCount > 0) {
    console.error(
      `Stopped: local ${BRANCH} is ${behindCount} commit(s) behind ${REMOTE}/${BRANCH}. Pull it first.`
    );
    process.exit(1);
  }

  const status = git(['status', '--porcelain']).trim();
  if (!status) {
    console.log('No local changes to publish.');
    return;
  }

  console.log('\nRunning tests...\n');
  run(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['test']);

  console.log('\nBuilding application...\n');
  run(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'build']);

  git(['add', '--all']);
  const staged = git(['diff', '--cached', '--name-only']).trim();
  if (!staged) {
    console.log('No file differences remained after staging. Nothing to publish.');
    return;
  }

  const today = new Date().toISOString().slice(0, 10);
  const message = messageArg || `Update app (${today})`;

  console.log('\nStaged changes:');
  console.log(staged);
  console.log(`\nCommitting: "${message}"`);
  git(['commit', '-m', message], { inherit: true });

  console.log(`\nPushing to ${REMOTE}/${BRANCH}...`);
  git(['push', REMOTE, BRANCH], { inherit: true });

  console.log(
    '\nPublished to GitHub. Firebase App Hosting will rebuild app.ogeemo.com automatically in about 3–5 minutes.\n'
  );
}

try {
  main();
} catch (error) {
  const message = error?.stderr?.toString?.() || error?.message || String(error);
  console.error(`\nPublish failed: ${message.trim()}`);
  process.exit(1);
}
