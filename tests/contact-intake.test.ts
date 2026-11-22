import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import {
  EMPTY_INTAKE_FORM,
  applyDraftPatch,
  applyRoleLimits,
  buildContactRecords,
  categoryAfterKindChange,
  categoryForFolderName,
  categoriesFor,
  CATEGORY_FOLDER_NAMES,
  CATEGORY_LABELS,
  emptyPerson,
  isEmployeeForm,
  validateIntake,
  type ContactIntakeForm,
} from '../src/lib/contact-intake';
import { SYSTEM_FOLDERS } from '../src/lib/contact-folder-rules';

const business = (overrides: Partial<ContactIntakeForm> = {}): ContactIntakeForm => ({
  ...EMPTY_INTAKE_FORM,
  kind: 'business',
  legalName: 'Oakridge Property Management',
  ...overrides,
});

const jennifer = { ...emptyPerson('p1'), name: 'Jennifer Collins', position: 'Property Manager', phone: '416-555-0142', email: 'jennifer.collins@oakridgepm.ca' };

test('every category files into a real system contact folder', () => {
  const systemNames = SYSTEM_FOLDERS.map((folder) => folder.name);
  for (const folderName of Object.values(CATEGORY_FOLDER_NAMES)) {
    assert.ok(systemNames.includes(folderName), `${folderName} must be a system folder`);
  }
});

test('categories map to folders and back', () => {
  assert.equal(CATEGORY_FOLDER_NAMES.client, 'Clients');
  assert.equal(categoryForFolderName('Suppliers'), 'supplier');
  assert.equal(categoryForFolderName('  employees '), 'employee');
  assert.equal(categoryForFolderName('Admin'), undefined);
  assert.equal(categoryForFolderName(undefined), undefined);
});

test('a business cannot be an Employee, and the category falls back to Client', () => {
  assert.ok(!categoriesFor('business').includes('employee'));
  assert.ok(categoriesFor('individual').includes('employee'));
  assert.equal(categoryAfterKindChange('business', 'employee'), 'client');
  assert.equal(categoryAfterKindChange('business', 'supplier'), 'supplier');
  assert.equal(categoryAfterKindChange('individual', 'employee'), 'employee');
});

test('a business needs a legal name and at least one named contact person', () => {
  assert.match(validateIntake(business({ legalName: '' }), [jennifer]) ?? '', /Legal Business Name/);
  assert.match(validateIntake(business(), [emptyPerson('p1')]) ?? '', /at least one contact person/);
  assert.equal(validateIntake(business(), [jennifer]), null);
});

test('emails are checked on the business, each person and the individual', () => {
  assert.match(validateIntake(business({ email: 'nope' }), [jennifer]) ?? '', /business email/);
  assert.match(validateIntake(business(), [{ ...jennifer, email: 'bad' }]) ?? '', /Jennifer Collins/);
  assert.match(validateIntake({ ...EMPTY_INTAKE_FORM, kind: 'individual', individualName: 'Michael Turner', email: 'bad' }, []) ?? '', /email/);
  assert.equal(validateIntake({ ...EMPTY_INTAKE_FORM, kind: 'individual', individualName: 'Michael Turner' }, []), null);
});

test('an individual needs a real full name', () => {
  assert.match(validateIntake({ ...EMPTY_INTAKE_FORM, kind: 'individual', individualName: 'M' }, []) ?? '', /Full Name/);
});

test('an individual is saved as one record with the Administrative Notes in notes', () => {
  const [record, ...rest] = buildContactRecords(
    {
      ...EMPTY_INTAKE_FORM,
      kind: 'individual',
      category: 'employee',
      individualName: ' Michael Turner ',
      position: 'Operations Technician',
      street: '78 Maple Ridge Drive',
      city: 'Oshawa',
      province: 'Ontario',
      postalCode: 'L1H 8K9',
      phone: '905-555-0198',
      email: 'michael.turner@example.com',
      notes: 'Starts in March.',
    },
    [],
    'folder-employees',
  );
  assert.equal(rest.length, 0);
  assert.deepEqual(record, {
    name: 'Michael Turner',
    jobRole: 'Operations Technician',
    streetAddress: '78 Maple Ridge Drive',
    city: 'Oshawa',
    provinceState: 'Ontario',
    postalCode: 'L1H 8K9',
    country: 'Canada',
    cellPhone: '905-555-0198',
    email: 'michael.turner@example.com',
    notes: 'Starts in March.',
    // An Employee is saved as a worker, so payroll and the Workers page can see them.
    workerType: 'employee',
    payType: 'hourly',
    payRate: 0,
    hasContract: false,
    folderId: 'folder-employees',
  });
});

test('a business saves the business record first, then one record per contact person', () => {
  const second = { ...emptyPerson('p2'), name: 'Sam Lee', phone: '416-555-0100' };
  const records = buildContactRecords(
    business({
      category: 'client',
      businessNumber: '123456789',
      street: '1250 Testview Drive, Suite 200',
      city: 'Whitby',
      province: 'Ontario',
      postalCode: 'L1N 0A0',
      phone: '416-555-0142',
      email: 'info@oakridgepm.ca',
      website: 'www.oakridgepm.ca',
      notes: 'Pays on 30 days.',
    }),
    [jennifer, second, emptyPerson('p3')],
    'folder-clients',
  );

  assert.equal(records.length, 3);
  assert.equal(records[0].name, 'Oakridge Property Management');
  assert.equal(records[0].businessName, 'Oakridge Property Management');
  assert.equal(records[0].craProgramAccountNumber, '123456789');
  assert.equal(records[0].businessPhone, '416-555-0142');
  assert.equal(records[0].email, 'info@oakridgepm.ca');
  assert.equal(records[0].notes, 'Pays on 30 days.');

  assert.equal(records[1].name, 'Jennifer Collins');
  assert.equal(records[1].jobRole, 'Property Manager');
  assert.equal(records[1].businessName, 'Oakridge Property Management');
  assert.equal(records[1].businessPhone, '416-555-0142');
  assert.equal(records[1].email, 'jennifer.collins@oakridgepm.ca');
  assert.equal('notes' in records[1], false);

  assert.equal(records[2].name, 'Sam Lee');
  assert.equal('email' in records[2], false);
  assert.ok(records.every((record) => record.folderId === 'folder-clients'));
});

test('blank fields are left out and a province outside the list does not set the country', () => {
  const [record] = buildContactRecords(
    { ...EMPTY_INTAKE_FORM, kind: 'individual', individualName: 'Pat Doe', province: 'Texas' },
    [],
    'f1',
  );
  assert.deepEqual(record, { name: 'Pat Doe', provinceState: 'Texas', folderId: 'f1' });
});

test('a Co-Pilot draft with a business name becomes a Business with the person as its contact', () => {
  const folders = [{ id: 'f-suppliers', name: 'Suppliers' }];
  const start = { form: { ...EMPTY_INTAKE_FORM }, people: [emptyPerson('p0')] };
  const next = applyDraftPatch(
    start,
    { name: 'Jo Park', email: 'jo@acme.ca', businessName: 'Acme Ltd.', folderId: 'Suppliers', notes: 'Net 30' },
    folders,
    () => 'new',
  );
  assert.equal(next.form.kind, 'business');
  assert.equal(next.form.legalName, 'Acme Ltd.');
  assert.equal(next.form.category, 'supplier');
  assert.equal(next.form.notes, 'Net 30');
  assert.equal(next.people[0].name, 'Jo Park');
  assert.equal(next.people[0].email, 'jo@acme.ca');
});

test('a Co-Pilot draft for a person fills the Individual form and never blanks typed values', () => {
  const start = { form: { ...EMPTY_INTAKE_FORM, kind: 'individual' as const, individualName: 'Pat Doe', city: 'Whitby' }, people: [emptyPerson('p0')] };
  const next = applyDraftPatch(start, { name: '', city: '', cellPhone: '905-555-0198', provinceState: 'Ontario' }, [], () => 'new');
  assert.equal(next.form.kind, 'individual');
  assert.equal(next.form.individualName, 'Pat Doe');
  assert.equal(next.form.city, 'Whitby');
  assert.equal(next.form.phone, '905-555-0198');
  assert.equal(next.form.province, 'Ontario');
});

test('a draft that names the Employees folder cannot leave a Business as an Employee', () => {
  const folders = [{ id: 'f-emp', name: 'Employees' }];
  const start = { form: { ...EMPTY_INTAKE_FORM }, people: [emptyPerson('p0')] };
  const next = applyDraftPatch(start, { folderId: 'f-emp' }, folders, () => 'new');
  assert.equal(next.form.kind, 'business');
  assert.equal(next.form.category, 'client');
});
const employee = (overrides: Partial<ContactIntakeForm> = {}): ContactIntakeForm => ({
  ...EMPTY_INTAKE_FORM,
  kind: 'individual',
  category: 'employee',
  individualName: 'Michael Turner',
  ...overrides,
});

test('only an Individual Employee carries pay and HR details', () => {
  assert.equal(isEmployeeForm(employee()), true);
  assert.equal(isEmployeeForm(employee({ category: 'supplier' })), false);
  assert.equal(isEmployeeForm(business()), false);
  const [supplier] = buildContactRecords(employee({ category: 'supplier', payRate: '25', birthDate: '1990-01-01' }), [], 'f-sup');
  for (const key of ['workerType', 'payType', 'payRate', 'birthDate', 'sin', 'hireDate']) assert.ok(!(key in supplier), `${key} must not be saved for a supplier`);
});

test('an Employee is saved as a worker with DOB, both phones and pay details', () => {
  const [record] = buildContactRecords(
    employee({
      phone: '905-555-0198',
      homePhone: '905-555-0100',
      birthDate: '1990-04-12',
      payType: 'salary',
      payRate: '52000',
      employeeNumber: 'W-1001',
      hireDate: '2026-03-01',
      emergencyContactName: 'Ann Turner',
      emergencyContactPhone: '905-555-0111',
      hasContract: true,
      sin: '046 454 286',
    }),
    [],
    'f-emp',
  );
  assert.equal(record.workerType, 'employee');
  assert.equal(record.payType, 'salary');
  assert.equal(record.payRate, 52000);
  assert.equal(record.birthDate, '1990-04-12');
  assert.equal(record.cellPhone, '905-555-0198');
  assert.equal(record.homePhone, '905-555-0100');
  assert.equal(record.employeeNumber, 'W-1001');
  assert.equal(record.sin, '046454286');
  assert.equal(record.hasContract, true);
  assert.equal(record.folderId, 'f-emp');
});

test('the SIN is removed for anyone who is not an admin, and kept for an admin', () => {
  const form = employee({ sin: '046454286' });
  assert.equal(applyRoleLimits(form, false).sin, '');
  assert.equal(applyRoleLimits(form, true).sin, '046454286');
  const [record] = buildContactRecords(applyRoleLimits(form, false), [], 'f-emp');
  assert.ok(!('sin' in record), 'a non-admin save must not carry a SIN');
});

test('an Employee needs a valid SIN (when given) and a numeric pay rate', () => {
  assert.match(validateIntake(employee({ sin: '123' }), []) ?? '', /SIN/);
  assert.match(validateIntake(employee({ payRate: 'abc' }), []) ?? '', /pay rate/);
  assert.match(validateIntake(employee({ payRate: '-5' }), []) ?? '', /pay rate/);
  assert.equal(validateIntake(employee({ sin: '046454286', payRate: '25.5' }), []), null);
  assert.equal(validateIntake(employee(), []), null);
});

test('a Contractor is a Supplier and invoices their clients: no worker record is made', () => {
  assert.ok(!categoriesFor('individual').includes('contractor' as never));
  const [record] = buildContactRecords(employee({ category: 'supplier' }), [], 'f-sup');
  assert.ok(!('workerType' in record));
});
test('the category is Client, not Customer, on the form', () => {
  assert.equal(CATEGORY_LABELS.client, 'Client');
  assert.ok(!('customer' in CATEGORY_LABELS));
  assert.equal(CATEGORY_FOLDER_NAMES.client, 'Clients');
  assert.deepEqual(Object.values(CATEGORY_LABELS).filter((label) => /customer/i.test(label)), []);
});

test('the three Add Worker buttons open the new Individual -> Employee form', () => {
  const root = path.join(import.meta.dirname, '..');
  const read = (...parts: string[]) => readFileSync(path.join(root, ...parts), 'utf8');
  const dialog = read('src', 'components', 'contacts', 'new-worker-dialog.tsx');
  assert.ok(dialog.includes("preset={{ kind: 'individual', category: 'employee' }}"));

  const pages = [
    read('src', 'components', 'accounting', 'payroll-employees-view.tsx'),
    read('src', 'components', 'accounting', 'run-payroll-view.tsx'),
    read('src', 'app', '(app)', 'reports', 'time-log', 'page.tsx'),
  ];
  for (const source of pages) {
    assert.ok(source.includes('<NewWorkerDialog'), 'expected the page to render the new worker dialog');
  }
  // The old form is no longer used to ADD a worker from any of the three pages (the Time Log page has no edit use at all).
  assert.ok(!pages[2].includes('WorkerFormDialog'));
  assert.ok(pages[0].includes('onClick={() => setIsNewWorkerOpen(true)}'));
  assert.ok(pages[1].includes('onClick={() => setIsNewWorkerOpen(true)}'));
});