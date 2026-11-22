import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { isEmployeeWorker } from '../src/lib/worker-list';

const root = path.join(import.meta.dirname, '..');
const read = (...parts: string[]) => readFileSync(path.join(root, ...parts), 'utf8');

test('only an employee is a worker: contractors, untyped records and blanks are not', () => {
  assert.equal(isEmployeeWorker({ workerType: 'employee' }), true);
  assert.equal(isEmployeeWorker({ workerType: 'contractor' }), false);
  assert.equal(isEmployeeWorker({ workerType: null }), false);
  assert.equal(isEmployeeWorker({}), false);
});

test('the shared worker query returns employees only, so payroll, time logs and activities never offer contractors', () => {
  const service = read('src', 'services', 'payroll-service.ts');
  assert.ok(service.includes('.filter(isEmployeeWorker)'), 'getWorkers must keep employees only');
  // Every list that offers a person to pay, log time against or assign work to reads this one query.
  for (const file of [
    ['src', 'components', 'accounting', 'run-payroll-view.tsx'],
    ['src', 'app', '(app)', 'reports', 'time-log', 'page.tsx'],
    ['src', 'hooks', 'use-activity-reference-data.ts'],
    ['src', 'components', 'hr-manager', 'log-time', 'page.tsx'],
  ]) {
    const source = read(...file);
    assert.ok(/getWorkers\(|getEmployees\(/.test(source), `${file.join('/')} must read the shared worker query`);
  }
});

test('there is no contractor wording or choice left on the worker screens', () => {
  const screens = [
    ['src', 'components', 'accounting', 'payroll-employees-view.tsx'],
    ['src', 'components', 'accounting', 'WorkerFormDialog.tsx'],
    ['src', 'components', 'hr-manager', 'log-time', 'page.tsx'],
    ['src', 'components', 'hr-manager', 'page.tsx'],
  ];
  for (const file of screens) {
    const source = read(...file);
    assert.ok(!/independent contractor/i.test(source), `${file.join('/')} still mentions an independent contractor`);
    assert.ok(!/value="contractor"/.test(source), `${file.join('/')} still offers a contractor choice`);
  }
  assert.ok(!/employees? (and|or) contractors?|employee \/ contractor/i.test(read('src', 'components', 'hr-manager', 'log-time', 'page.tsx')));
  assert.ok(!/<TableHead>Type<\/TableHead>/.test(read('src', 'components', 'accounting', 'payroll-employees-view.tsx')));
});

test('the Activity Manager worker list does not label people with a worker type', () => {
  const fields = read('src', 'components', 'time', 'activity-form-fields.tsx');
  assert.ok(!fields.includes('w.workerType'), 'every worker is an employee, so the type label is noise');
});