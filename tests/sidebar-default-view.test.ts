import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(__dirname, '..');
const read = (...p: string[]) => readFileSync(path.join(root, ...p), 'utf8');

test('the sidebar has a Save button that stores the shown view as the default (regression: it was removed)', () => {
  const menu = read('src', 'components', 'layout', 'main-menu.tsx');
  // Saves the same preference Settings > Sidebar Layout writes and the
  // SidebarViewProvider reads on the next visit.
  assert.match(menu, /updatePreferences\(\{ defaultSidebarView: view \}\)/);
  assert.match(menu, /onClick=\{handleSetDefaultView\}/);
  // It sits in the top row beside the view buttons, before the pin control.
  assert.ok(menu.indexOf('onClick={handleSetDefaultView}') < menu.indexOf('onClick={togglePinned}'));
  // The provider restores the saved default.
  const ctx = read('src', 'context', 'sidebar-view-context.tsx');
  assert.match(ctx, /setView\(preferences\.defaultSidebarView \|\| 'grouped'\)/);
  const settings = read('src', 'app', '(app)', 'settings', 'page.tsx');
  assert.match(settings, /updatePreferences\(\{ defaultSidebarView: value \}\)/);
});

test('shortcut names connect the page, sidebar, settings, and Activity Manager', () => {
  const dashboard = read('src', 'app', '(app)', 'action-manager', 'page.tsx');
  assert.match(dashboard, /<h1[^>]*>\s*My Menu\s*<\/h1>/);
  assert.match(dashboard, /title="My Menu"/);
  assert.equal((dashboard.match(/Manage My Menu/g) || []).length, 2);

  const menu = read('src', 'components', 'layout', 'main-menu.tsx');
  assert.ok(menu.includes("{ value: 'dashboard', label: 'Shortcuts', Icon: Star }"));
  assert.ok(menu.includes('<span>Shortcuts</span>'));

  const menuItems = read('src', 'lib', 'menu-items.ts');
  assert.match(menuItems, /\{ href: "\/action-manager\/manage", label: "Manage My Menu"/);

  const managePage = read('src', 'components', 'dashboard', 'manage-dashboard-view.tsx');
  assert.match(managePage, /<h1[^>]*>Manage my menu<\/h1>/);
  assert.match(managePage, /title="Manage my menu"/);
  assert.match(managePage, /<CardTitle[^>]*>My Chosen menu items<\/CardTitle>/);
  assert.match(managePage, /<CardTitle[^>]*>Available menu items<\/CardTitle>/);

  const settings = read('src', 'app', '(app)', 'settings', 'page.tsx');
  assert.ok(settings.includes("['dashboard', 'Shortcuts']"));
  assert.ok(!settings.includes("['dashboard', 'Favorites']"));

  const quickActions = read('src', 'components', 'time', 'favorite-actions-menu.tsx');
  assert.ok(quickActions.includes('<DropdownMenuLabel>Shortcuts</DropdownMenuLabel>'));
  assert.ok(quickActions.includes('Manage Shortcuts'));
});
