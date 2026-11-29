import assert from 'node:assert/strict';
import test from 'node:test';

import {
  DEFAULT_BILLABLE_RATE,
  buildFileNotePayload,
  priorityToUrgency,
  resolveActivityManagerView,
  resolveClientBillingRate,
  urgencyToPriority,
} from '../src/lib/activity-manager-options';
import { buildContactRecords, EMPTY_INTAKE_FORM } from '../src/lib/contact-intake';

const params = (query: Record<string, string>) => ({
  get(key: string) {
    return key in query ? query[key] : null;
  },
});

test('opening /event-manager with no query params shows the Activity Manager card menu', () => {
  assert.equal(resolveActivityManagerView(params({})), 'menu');
  assert.equal(resolveActivityManagerView(null), 'menu');
});

test('Calendar, Contacts Hub, and Client Record deep links route directly to the new focused screens', () => {
  assert.equal(resolveActivityManagerView(params({ eventId: 'evt-123' })), 'create-task');
  assert.equal(resolveActivityManagerView(params({ eventId: 'evt-123', startTimer: 'true' })), 'timer');
  assert.equal(resolveActivityManagerView(params({ startTimer: 'true', title: 'Client call' })), 'timer');
  assert.equal(resolveActivityManagerView(params({ logTimeFor: 'evt-456' })), 'menu');
  assert.equal(resolveActivityManagerView(params({ start: '2026-12-01T09:00:00.000Z', title: 'Site visit' })), 'create-task');
  assert.equal(resolveActivityManagerView(params({ contactId: 'c-1' })), 'create-task');
  assert.equal(resolveActivityManagerView(params({ projectId: 'p-1' })), 'create-task');
});

test('card menu modes resolve to their dedicated screens', () => {
  assert.equal(resolveActivityManagerView(params({ mode: 'create-task' })), 'create-task');
  assert.equal(resolveActivityManagerView(params({ mode: 'schedule-appointment' })), 'schedule-appointment');
  assert.equal(resolveActivityManagerView(params({ mode: 'meeting-agenda' })), 'meeting-agenda');
  assert.equal(resolveActivityManagerView(params({ mode: 'timer' })), 'timer');
  assert.equal(resolveActivityManagerView(params({ mode: 'file-note' })), 'file-note');
  assert.equal(resolveActivityManagerView(params({ mode: 'record-idea' })), 'record-idea');
});

test('Priority maps cleanly to and from existing urgency values', () => {
  assert.equal(priorityToUrgency('high'), 'urgent');
  assert.equal(priorityToUrgency('medium'), 'important');
  assert.equal(priorityToUrgency('low'), 'optional');

  assert.equal(urgencyToPriority('urgent'), 'high');
  assert.equal(urgencyToPriority('important'), 'medium');
  assert.equal(urgencyToPriority('optional'), 'low');
  assert.equal(urgencyToPriority(undefined), 'medium');
});

test('client billing rate uses the client rate when positive and falls back to default otherwise', () => {
  assert.equal(resolveClientBillingRate({ billingRate: 175 }), 175);
  assert.equal(resolveClientBillingRate({ billingRate: 0 }), DEFAULT_BILLABLE_RATE);
  assert.equal(resolveClientBillingRate({ billingRate: null }), DEFAULT_BILLABLE_RATE);
  assert.equal(resolveClientBillingRate(undefined, 125), 125);
});

test('Client intake saves an optional billingRate only on Client records', () => {
  const [clientRecord] = buildContactRecords(
    {
      ...EMPTY_INTAKE_FORM,
      kind: 'individual',
      category: 'client',
      individualName: 'Sarah Mitchell',
      billingRate: '150',
    },
    [],
    'folder-clients',
  );
  assert.equal(clientRecord.billingRate, 150);

  const [supplierRecord] = buildContactRecords(
    {
      ...EMPTY_INTAKE_FORM,
      kind: 'individual',
      category: 'supplier',
      individualName: 'Vendor Bob',
      billingRate: '150',
    },
    [],
    'folder-suppliers',
  );
  assert.ok(!('billingRate' in supplierRecord), 'non-client contacts do not store a client billingRate');
});

test('a File Note requires a subject, client, and note, and is always non-billable, unscheduled, and marked done', () => {
  const missingSubject = buildFileNotePayload({
    subject: '   ',
    contactId: 'c-1',
    note: 'Prefers morning calls.',
    userId: 'u-1',
  });
  assert.equal(missingSubject.ok, false);

  const missingClient = buildFileNotePayload({
    subject: 'Gate code',
    contactId: null,
    note: 'Code is 4821.',
    userId: 'u-1',
  });
  assert.equal(missingClient.ok, false);

  const missingNote = buildFileNotePayload({
    subject: 'Gate code',
    contactId: 'c-1',
    note: '  ',
    userId: 'u-1',
  });
  assert.equal(missingNote.ok, false);

  const valid = buildFileNotePayload({
    subject: '  Gate access instructions ',
    contactId: 'client-oakridge',
    projectId: 'proj-1',
    note: '  Confirm gate access with property manager 24h prior. ',
    userId: 'user-1',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.payload.title, 'Gate access instructions');
    assert.equal(valid.payload.description, 'Confirm gate access with property manager 24h prior.');
    assert.equal(valid.payload.contactId, 'client-oakridge');
    assert.equal(valid.payload.projectId, 'proj-1');
    assert.equal(valid.payload.activityType, 'note');
    assert.equal(valid.payload.status, 'done');
    assert.equal(valid.payload.isScheduled, false);
    assert.equal(valid.payload.isBillable, false);
    assert.equal(valid.payload.billableRate, 0);
    assert.equal(valid.payload.duration, 0);
  }
});
