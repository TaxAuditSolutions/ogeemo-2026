import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const fieldApp = readFileSync('src/components/field-app/field-app-view.tsx', 'utf8');
const workOrder = readFileSync('src/components/accounting/work-order-detail-view.tsx', 'utf8');

test('opening a job shows the real work order without changing the selected job', () => {
  assert.match(fieldApp, /event\.stopPropagation\(\);\s*handleOpenWorkOrder\(wo\)/);
  assert.match(fieldApp, /const handleOpenWorkOrder = [\s\S]*?!isClockedIn && selectedWorkOrderId !== wo\.id\) handleSelectJob\(wo\);\s*setViewedWorkOrderId\(wo\.id\)/);
  assert.match(fieldApp, /<WorkOrderDetailView[\s\S]*?workOrderId=\{viewedWorkOrderId\}[\s\S]*?onBack=\{\(\) => void handleBackToJobs\(\)\}/);
  assert.match(fieldApp, /!viewedWorkOrderId && selectedWorkOrder/);
  assert.match(fieldApp, /onClick=\{\(\) => setViewedWorkOrderId\(selectedWorkOrder\.id\)\}/);
  assert.match(workOrder, /embeddedWorkOrderId \?\? \(typeof params\.id === 'string'/);
});

test('returning to jobs reloads orders, visits and selected job items before restoring the queue', () => {
  assert.match(fieldApp, /const handleBackToJobs = async \(\) => \{[\s\S]*?getWorkOrders\(user\.uid\)[\s\S]*?getAllOrgJobVisits\(\)[\s\S]*?getWorkOrderLineItems\(user\.uid, selectedWorkOrderId\)[\s\S]*?setWorkOrderItems\(items\)[\s\S]*?setViewedWorkOrderId\(''\)/);
  assert.match(fieldApp, /Could not refresh jobs/);
  assert.match(fieldApp, /onBackDisabled=\{isReturningToJobs\}/);
});

test('refreshes keep the embedded work order mounted and loading allows a return to jobs', () => {
  const loadData = fieldApp.match(/const loadData = useCallback\(async \(\) => \{[\s\S]*?\}, \[user, toast\]\);/);
  assert.ok(loadData);
  assert.doesNotMatch(loadData[0], /setIsLoading\(true\)/);
  assert.match(workOrder, /if \(isLoading\) \{[\s\S]*?\{onBack && \([\s\S]*?Back to Jobs/);
});

test('the timer shows the selected job and its logged time, and the separate sessions list is gone', () => {
  assert.match(fieldApp, /Logged today on this job: \$\{formatTimeDisplay\(jobSecondsToday\)\}/);
  assert.match(fieldApp, /No job selected: location-only shift/);
  assert.match(fieldApp, /const handleChangeJob = \(\) => \{\s*if \(isClockedIn\) return;/);
  assert.match(fieldApp, /No job is selected\. Clock in on a location-only shift/);
  assert.doesNotMatch(fieldApp, /My sessions today|My saved time today|sessionScope/);
});

test('embedded work order preserves the editing interface and respects read-only access', () => {
  assert.match(workOrder, /isEmbedded && !isEditor/);
  assert.match(workOrder, /<fieldset disabled=\{\(isEmbedded && !isEditor\) \|\| onBackDisabled\}/);
  assert.match(workOrder, /Add Service, Labor, or Material Line Item/);
  assert.match(workOrder, /if \(await saveUpdatedLineItems\(nextItems\)\) \{\s*setNewItemDescription\(''\)/);
  assert.match(workOrder, /isEmbedded \? 'Back to Jobs' : 'Back to Work Orders'/);
});
