import assert from 'node:assert/strict';
import test from 'node:test';

import { canMoveWorkOrder, isInvoiced, workOrderConversionProblem } from '../src/lib/work-orders';
import { resolveDefaultExpanded } from '../src/lib/progressive-disclosure';
import {
  areAllVisitsDone,
  hasEmployeeVisitConflict,
  resolveVisitStatusForWorkOrder,
  shouldStartWorkOrderFromVisits,
  validateDirectWorkOrder,
  validateJobVisit,
  type JobVisitLike,
} from '../src/lib/work-order-visits';

test('a started visit starts the work order, and finished visits flag it ready to complete', () => {
  assert.equal(shouldStartWorkOrderFromVisits('scheduled', [{ status: 'in_progress' }]), true);
  assert.equal(shouldStartWorkOrderFromVisits('pending', [{ status: 'in_progress' }]), true);
  assert.equal(shouldStartWorkOrderFromVisits('scheduled', [{ status: 'scheduled' }]), false);
  assert.equal(shouldStartWorkOrderFromVisits('completed', [{ status: 'in_progress' }]), false);
  assert.equal(areAllVisitsDone([{ status: 'completed' }, { status: 'cancelled' }]), true);
  assert.equal(areAllVisitsDone([{ status: 'completed' }, { status: 'scheduled' }]), false);
  assert.equal(areAllVisitsDone([]), false);
});

test('only a completed, not-yet-invoiced work order can be invoiced', () => {
  assert.equal(workOrderConversionProblem('completed', null), null);
  assert.equal(workOrderConversionProblem('completed', undefined), null);
  assert.match(workOrderConversionProblem('completed', 'INV-20261108-001') ?? '', /already been invoiced \(INV-20261108-001\)/);
  for (const status of ['pending', 'scheduled', 'in_progress']) {
    assert.match(workOrderConversionProblem(status, null) ?? '', /Mark the work order completed/, status);
  }
  assert.match(workOrderConversionProblem('cancelled', null) ?? '', /cancelled/);
});

test('an invoiced work order is refused even though its status is still completed', () => {
  assert.notEqual(workOrderConversionProblem('completed', 'INV-1'), null);
  assert.equal(isInvoiced({ invoiceNumber: 'INV-1' }), true);
  assert.equal(isInvoiced({ invoiceNumber: null }), false);
  assert.equal(isInvoiced({}), false);
});

test('status moves follow the job: forward, back one step, or cancel; completed is final', () => {
  assert.equal(canMoveWorkOrder('pending', 'scheduled'), true);
  assert.equal(canMoveWorkOrder('scheduled', 'in_progress'), true);
  assert.equal(canMoveWorkOrder('in_progress', 'completed'), true);
  assert.equal(canMoveWorkOrder('in_progress', 'scheduled'), true);
  assert.equal(canMoveWorkOrder('pending', 'cancelled'), true);
  assert.equal(canMoveWorkOrder('cancelled', 'pending'), true);
});

test('nothing can skip straight to completed, leave completed, or move to itself or an unknown status', () => {
  assert.equal(canMoveWorkOrder('pending', 'completed'), false, 'a job cannot finish before it starts');
  assert.equal(canMoveWorkOrder('scheduled', 'completed'), false);
  assert.equal(canMoveWorkOrder('completed', 'in_progress'), false);
  assert.equal(canMoveWorkOrder('completed', 'pending'), false);
  assert.equal(canMoveWorkOrder('pending', 'pending'), false);
  assert.equal(canMoveWorkOrder('pending', 'nonsense'), false);
  assert.equal(canMoveWorkOrder('nonsense', 'pending'), false);
});

test('a visit needs a work order, contact, title, valid time range, and assignment', () => {
  const visit: JobVisitLike = {
    workOrderId: 'wo-1',
    contactId: 'c-1',
    title: 'On-site assessment',
    status: 'scheduled',
    scheduledStart: new Date('2026-12-03T09:00:00Z'),
    scheduledEnd: new Date('2026-12-03T11:00:00Z'),
    assignedEmployeeIds: ['e-1'],
  };
  assert.equal(validateJobVisit(visit), null);
  assert.match(validateJobVisit({ ...visit, scheduledEnd: visit.scheduledStart }) ?? '', /end time/);
  assert.match(validateJobVisit({ ...visit, assignedEmployeeIds: [], crewId: null }) ?? '', /employee or crew/);
});

test('employee visit conflicts include overlap for a shared employee and ignore cancelled or unrelated visits', () => {
  const existing: JobVisitLike = {
    id: 'v-1',
    workOrderId: 'wo-1',
    contactId: 'c-1',
    title: 'Existing visit',
    status: 'scheduled',
    scheduledStart: new Date('2026-12-03T10:00:00Z'),
    scheduledEnd: new Date('2026-12-03T12:00:00Z'),
    assignedEmployeeIds: ['e-1', 'e-2'],
  };
  const candidate: JobVisitLike = {
    workOrderId: 'wo-2',
    contactId: 'c-2',
    title: 'Candidate visit',
    status: 'scheduled',
    scheduledStart: new Date('2026-12-03T11:00:00Z'),
    scheduledEnd: new Date('2026-12-03T13:00:00Z'),
    assignedEmployeeIds: ['e-2'],
  };
  assert.equal(hasEmployeeVisitConflict([existing], candidate), true);
  assert.equal(hasEmployeeVisitConflict([{ ...existing, status: 'cancelled' }], candidate), false);
  assert.equal(hasEmployeeVisitConflict([existing], { ...candidate, assignedEmployeeIds: ['e-9'] }), false);
  assert.equal(hasEmployeeVisitConflict([existing], candidate, 'v-1'), false);
});

test('direct work orders require a client and title, and scheduled jobs require a valid employee-assigned time range', () => {
  assert.equal(validateDirectWorkOrder({ contactId: 'c-1', title: 'Replace faucet' }), null);
  assert.match(validateDirectWorkOrder({ contactId: '', title: 'Replace faucet' }) ?? '', /client/);
  assert.match(validateDirectWorkOrder({ contactId: 'c-1', title: '' }) ?? '', /job title/);
  const start = new Date('2026-12-03T09:00:00Z');
  const end = new Date('2026-12-03T11:00:00Z');
  assert.equal(validateDirectWorkOrder({ contactId: 'c-1', title: 'Replace faucet', scheduledStart: start, scheduledEnd: end, assignedEmployeeIds: ['e-1'] }), null);
  assert.match(validateDirectWorkOrder({ contactId: 'c-1', title: 'Replace faucet', scheduledStart: start, scheduledEnd: end }) ?? '', /employee/);
  assert.match(validateDirectWorkOrder({ contactId: 'c-1', title: 'Replace faucet', scheduledStart: end, scheduledEnd: start, assignedEmployeeIds: ['e-1'] }) ?? '', /after start/);
});

test('visit status stays synchronized with work order transitions without reviving cancelled visits unless reopened', () => {
  assert.equal(resolveVisitStatusForWorkOrder('in_progress', 'scheduled'), 'in_progress');
  assert.equal(resolveVisitStatusForWorkOrder('in_progress', 'dispatched'), 'in_progress');
  assert.equal(resolveVisitStatusForWorkOrder('in_progress', 'cancelled'), null);
  assert.equal(resolveVisitStatusForWorkOrder('completed', 'in_progress'), 'completed');
  assert.equal(resolveVisitStatusForWorkOrder('completed', 'scheduled'), 'completed');
  assert.equal(resolveVisitStatusForWorkOrder('completed', 'cancelled'), null);
  assert.equal(resolveVisitStatusForWorkOrder('cancelled', 'scheduled'), 'cancelled');
  assert.equal(resolveVisitStatusForWorkOrder('pending', 'cancelled'), 'scheduled');
});

test('progressive disclosure toggles start collapsed by default and auto-expand for matching role presets', () => {
  assert.equal(resolveDefaultExpanded('workOrderEstimate'), false);
  assert.equal(resolveDefaultExpanded('workOrderAccessNotes'), false);
  assert.equal(resolveDefaultExpanded('workOrderMultiVisit'), false);
  assert.equal(resolveDefaultExpanded('fieldAppMaterials'), false);

  assert.equal(resolveDefaultExpanded('workOrderEstimate', 'consultant'), false);
  assert.equal(resolveDefaultExpanded('fieldAppMaterials', 'consultant'), false);

  assert.equal(resolveDefaultExpanded('workOrderEstimate', 'field_trades'), true);
  assert.equal(resolveDefaultExpanded('workOrderAccessNotes', 'field_trades'), true);
  assert.equal(resolveDefaultExpanded('fieldAppMaterials', 'field_trades'), true);

  assert.equal(resolveDefaultExpanded('workOrderMultiVisit', 'office_dispatcher'), true);
  assert.equal(resolveDefaultExpanded('workOrderEstimate', 'unknown_preset'), false);
});


