import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const REPO_ROOT = path.join(import.meta.dirname, '..');
const fields = readFileSync(
  path.join(REPO_ROOT, 'src', 'components', 'time', 'activity-form-fields.tsx'),
  'utf8',
);
const activityManager = readFileSync(
  path.join(REPO_ROOT, 'src', 'components', 'time', 'time-manager-view.tsx'),
  'utf8',
);
const calendarDialog = readFileSync(
  path.join(REPO_ROOT, 'src', 'components', 'calendar', 'activity-form-dialog.tsx'),
  'utf8',
);

test('Activity Manager hides the existing When card behind a Set Time toggle', () => {
  assert.match(fields, /const \[isWhenExpanded, setIsWhenExpanded\] = React\.useState\(false\)/);
  assert.ok(fields.includes('hidden={collapsibleWhen && !isWhenExpanded}'));
  assert.ok(fields.includes("isWhenExpanded ? 'Hide Time' : 'Set Time'"));
  assert.ok(fields.includes('aria-expanded={isWhenExpanded}'));
  assert.ok(fields.includes('aria-controls={whenPanelId}'));
  assert.ok(activityManager.includes('collapsibleWhen />'));
});

test('Calendar entry keeps the existing always-visible When card', () => {
  assert.ok(fields.includes('collapsibleWhen = false'));
  assert.ok(!calendarDialog.includes('collapsibleWhen'));
});
