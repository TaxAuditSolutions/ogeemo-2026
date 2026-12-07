import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { ReportsPageHeader } from '../src/components/reports/page-header';

test('work activity retains one Reports Hub button', () => {
  const view = readFileSync('src/components/reports/work-activity-view.tsx', 'utf8');
  assert.match(view, /<ReportsPageHeader pageTitle="Work Activity Summary" showReportsHubButton=\{false\}/);
  const html = renderToStaticMarkup(React.createElement(ReportsPageHeader, {
    pageTitle: 'Work Activity Summary',
    showReportsHubButton: false,
  }));
  assert.equal((html.match(/class="[^"]*inline-flex[^"]*"[^>]*href="\/reports"/g) || []).length, 1);
});

test('other report headers retain their existing navigation buttons', () => {
  const html = renderToStaticMarkup(React.createElement(ReportsPageHeader, {
    pageTitle: 'Time Log Report',
    hubPath: '/hr-manager',
    hubLabel: 'HR Hub',
  }));
  assert.match(html, /href="\/reports"[^>]*>[\s\S]*?Reports Hub<\/a>/);
  assert.match(html, /href="\/hr-manager"[^>]*>[\s\S]*?Quick Navigation<\/a>/);
});
