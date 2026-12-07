import assert from 'node:assert/strict';
import test from 'node:test';

import { getMySessionsToday, getWorkOrderSessions } from '../src/lib/field-app-sessions';
import type { TimeLog } from '../src/services/timelog-service';

const today = new Date(2026, 11, 7, 12);

function log(id: string, workerId: string, workOrderId: string | null, startTime = today): TimeLog {
  return {
    id,
    workerId,
    workerName: workerId,
    workOrderId,
    startTime,
    endTime: today,
    durationSeconds: 300,
    notes: '',
    userId: 'current-user',
    status: 'unprocessed',
  };
}

test('my sessions include matching worker identities only and sessions that started today', () => {
  const logs = [
    log('worker', 'worker-id', 'job-a'),
    log('user', 'current-user', 'job-b'),
    log('contact', 'contact-id', null),
    log('another-worker', 'someone-else', 'job-a'),
    log('yesterday', 'worker-id', 'job-a', new Date(2026, 11, 6, 23, 55)),
  ];

  assert.deepEqual(
    getMySessionsToday(logs, ['current-user', 'worker-id', 'contact-id', null], today).map((entry) => entry.id),
    ['worker', 'user', 'contact'],
  );
  assert.deepEqual(getMySessionsToday(logs, [null, undefined, ''], today), []);
});

test('selected-job sessions exclude other jobs and location-only sessions', () => {
  const logs = [
    log('job-a', 'worker-id', 'job-a'),
    log('job-b', 'worker-id', 'job-b'),
    log('location-only', 'worker-id', null),
  ];

  assert.deepEqual(getWorkOrderSessions(logs, 'job-a').map((entry) => entry.id), ['job-a']);
  assert.deepEqual(getWorkOrderSessions(logs, 'missing-job'), []);
});
