import assert from 'node:assert/strict';
import test from 'node:test';

import { OWNED_REFERENCES, isNonEmployeeWorker, isOwnedReference, planPurge } from '../src/lib/non-employee-workers';
import { CONTACT_REFERENCES } from '../src/lib/contact-merge';

const contractorFolders = new Set(['f-con']);

test('a contractor is found by worker type or by the Contractors folder', () => {
  assert.equal(isNonEmployeeWorker({ id: 'a', workerType: 'contractor' }, contractorFolders), true);
  assert.equal(isNonEmployeeWorker({ id: 'b', workerType: ' Contractor ' }, contractorFolders), true);
  assert.equal(isNonEmployeeWorker({ id: 'c', folderId: 'f-con' }, contractorFolders), true);
  assert.equal(isNonEmployeeWorker({ id: 'd', workerType: null, folderId: 'f-con' }, contractorFolders), true);
});

test('employees and ordinary contacts are never selected', () => {
  assert.equal(isNonEmployeeWorker({ id: 'e', workerType: 'employee', folderId: 'f-emp' }, contractorFolders), false);
  assert.equal(isNonEmployeeWorker({ id: 'f', workerType: 'Employee' }, contractorFolders), false);
  assert.equal(isNonEmployeeWorker({ id: 'g', folderId: 'f-clients' }, contractorFolders), false);
  assert.equal(isNonEmployeeWorker({ id: 'h' }, contractorFolders), false);
  assert.equal(isNonEmployeeWorker({ id: 'i', workerType: '', folderId: null }, contractorFolders), false);
});

test('only hours, leave and assigned tasks are treated as the worker\'s own records', () => {
  assert.deepEqual(OWNED_REFERENCES.map((ref) => `${ref.collection}.${ref.field}`).sort(), ['leaveRequests.workerId', 'tasks.workerId', 'timeLogs.workerId']);
  assert.equal(isOwnedReference('timeLogs', 'workerId'), true);
  // The same collections can also name the contact as a client: that is someone else's record.
  assert.equal(isOwnedReference('timeLogs', 'contactId'), false);
  assert.equal(isOwnedReference('tasks', 'contactId'), false);
  assert.equal(isOwnedReference('invoices', 'supplierId'), false);
  assert.equal(isOwnedReference('projects', 'projectManagerId'), false);
});

test('every owned reference is a real contact reference', () => {
  for (const owned of OWNED_REFERENCES) {
    assert.ok(CONTACT_REFERENCES.some((ref) => ref.collection === owned.collection && ref.field === owned.field), `${owned.collection}.${owned.field}`);
  }
});

test('a contact still named by an invoice, project or work order is held back, not deleted', () => {
  const plan = planPurge(
    [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
    { b: { 'invoices.supplierId': 2 }, c: { 'projects.projectManagerId': 1, 'workOrders.supplierId': 1 } },
  );
  assert.deepEqual(plan.deletable, ['a']);
  assert.deepEqual(plan.heldBack.map((held) => held.id), ['b', 'c']);
  assert.deepEqual(plan.heldBack[0].keptLinks, { 'invoices.supplierId': 2 });
});

test('with nothing else linked, everything selected can be deleted', () => {
  assert.deepEqual(planPurge([{ id: 'a' }, { id: 'b' }], {}).deletable, ['a', 'b']);
  assert.deepEqual(planPurge([], {}), { deletable: [], heldBack: [] });
  assert.deepEqual(planPurge([{ id: 'a' }], { a: {} }).deletable, ['a']);
});
