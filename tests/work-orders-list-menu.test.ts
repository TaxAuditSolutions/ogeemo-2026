import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const view = readFileSync('src/components/accounting/work-orders-page-view.tsx', 'utf8');

test('the work order row menu offers edit and mark as complete only where the job allows it', () => {
  assert.match(view, /isEditor && wo\.status !== 'cancelled' && !isInvoiced\(wo\)[\s\S]*?Edit/);
  assert.match(view, /isEditor && canMoveWorkOrder\(wo\.status, 'completed'\)[\s\S]*?Mark as Complete/);
  assert.match(view, /updateWorkOrderStatus\(wo\.id, 'completed', user\.uid\)/);
});
