/**
 * The Contacts page "Add New Contact" flow (pure; see tests/contact-intake.test.ts).
 *
 * The user first chooses Business or Individual, then a contact category. The category decides the
 * contact folder (Client -> Clients, Supplier -> Suppliers, ...). A business is saved as one record
 * for the business plus one record per contact person (linked by the business name), so each person
 * can be found, emailed and invoiced on their own. Administrative Notes is the existing `notes` field.
 */
import { checkContactName, validateSin } from '@/lib/contact-clean';

export type ContactKind = 'business' | 'individual';
export type ContactCategory = 'client' | 'supplier' | 'employee' | 'prospect' | 'personal' | 'other';

export const CATEGORY_LABELS: Record<ContactCategory, string> = {
  client: 'Client',
  supplier: 'Supplier',
  employee: 'Employee',
  prospect: 'Prospect',
  personal: 'Personal',
  other: 'Miscellaneous',
};

/** The system contact folder each category files into. */
export const CATEGORY_FOLDER_NAMES: Record<ContactCategory, string> = {
  client: 'Clients',
  supplier: 'Suppliers',
  employee: 'Employees',
  prospect: 'Prospects',
  personal: 'Personal',
  other: 'Miscellaneous',
};

export const BUSINESS_CATEGORIES: readonly ContactCategory[] = ['client', 'supplier', 'prospect', 'other'];
export const INDIVIDUAL_CATEGORIES: readonly ContactCategory[] = ['client', 'supplier', 'employee', 'prospect', 'personal', 'other'];

export const CANADIAN_PROVINCES: readonly string[] = [
  'Alberta',
  'British Columbia',
  'Manitoba',
  'New Brunswick',
  'Newfoundland and Labrador',
  'Northwest Territories',
  'Nova Scotia',
  'Nunavut',
  'Ontario',
  'Prince Edward Island',
  'Quebec',
  'Saskatchewan',
  'Yukon',
];

const norm = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase();

/** The category a folder name belongs to (so a selected folder can pre-select its category). */
export function categoryForFolderName(folderName: string | undefined | null): ContactCategory | undefined {
  if (!folderName) return undefined;
  const key = norm(folderName);
  if (key === 'other' || key === 'miscellaneous') return 'other';
  return (Object.keys(CATEGORY_FOLDER_NAMES) as ContactCategory[]).find((category) => norm(CATEGORY_FOLDER_NAMES[category]) === key);
}

export function categoriesFor(kind: ContactKind): readonly ContactCategory[] {
  return kind === 'business' ? BUSINESS_CATEGORIES : INDIVIDUAL_CATEGORIES;
}

/** Keeps a category valid when the type changes (a business cannot be an Employee). */
export function categoryAfterKindChange(kind: ContactKind, category: ContactCategory): ContactCategory {
  return categoriesFor(kind).includes(category) ? category : 'client';
}

export interface ContactPersonInput {
  id: string;
  name: string;
  position: string;
  phone: string;
  email: string;
}

export interface ContactIntakeForm {
  kind: ContactKind;
  category: ContactCategory;
  /** Business: Legal Business Name. */
  legalName: string;
  businessNumber: string;
  website: string;
  /** Individual: Full Name. */
  individualName: string;
  /** Individual: Position / Title. */
  position: string;
  street: string;
  city: string;
  province: string;
  postalCode: string;
  phone: string;
  email: string;
  /** Default hourly billing rate ($/hr) for Client contacts. */
  billingRate: string;
  /** Administrative Notes. */
  notes: string;
  // Employee only (the Payroll & HR section). Contractors are Suppliers: they invoice their clients.
  birthDate: string;
  homePhone: string;
  employeeNumber: string;
  payType: 'hourly' | 'salary';
  payRate: string;
  /** Admin only: the form never shows or saves it for anyone else (see applyRoleLimits). */
  sin: string;
  hireDate: string;
  startDate: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  hasContract: boolean;
  specialNeeds: string;
}

export const EMPTY_INTAKE_FORM: ContactIntakeForm = {
  kind: 'business',
  category: 'client',
  legalName: '',
  businessNumber: '',
  website: '',
  individualName: '',
  position: '',
  street: '',
  city: '',
  province: '',
  postalCode: '',
  phone: '',
  email: '',
  billingRate: '',
  notes: '',
  birthDate: '',
  homePhone: '',
  employeeNumber: '',
  payType: 'hourly',
  payRate: '',
  sin: '',
  hireDate: '',
  startDate: '',
  emergencyContactName: '',
  emergencyContactPhone: '',
  hasContract: false,
  specialNeeds: '',
};

export function emptyPerson(id: string): ContactPersonInput {
  return { id, name: '', position: '', phone: '', email: '' };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function trimmed(value: string): string {
  return value.trim();
}

/** The first problem that stops this form being saved, or null. */
export function validateIntake(form: ContactIntakeForm, people: readonly ContactPersonInput[]): string | null {
  if (form.kind === 'business') {
    if (checkContactName(form.legalName)) return 'Enter the Legal Business Name (at least 2 characters).';
    if (trimmed(form.email) && !EMAIL.test(trimmed(form.email))) return 'The business email does not look like an email address.';
    if (form.category === 'client' && trimmed(form.billingRate) && (!Number.isFinite(Number(form.billingRate)) || Number(form.billingRate) < 0)) {
      return 'Enter the billing rate as a number, zero or more.';
    }
    const named = people.filter((person) => trimmed(person.name));
    if (named.length === 0) return 'Add at least one contact person with a Full Name.';
    for (const person of named) {
      if (checkContactName(person.name)) return `Enter the full name of the contact person "${trimmed(person.name)}" (at least 2 characters).`;
      if (trimmed(person.email) && !EMAIL.test(trimmed(person.email))) return `The email for ${trimmed(person.name)} does not look like an email address.`;
    }
    return null;
  }
  if (checkContactName(form.individualName)) return 'Enter the contact\'s Full Name (at least 2 characters).';
  if (trimmed(form.email) && !EMAIL.test(trimmed(form.email))) return 'The email does not look like an email address.';
  if (form.category === 'client' && trimmed(form.billingRate) && (!Number.isFinite(Number(form.billingRate)) || Number(form.billingRate) < 0)) {
    return 'Enter the billing rate as a number, zero or more.';
  }
  if (form.category === 'employee') {
    if (trimmed(form.payRate) && (!Number.isFinite(Number(form.payRate)) || Number(form.payRate) < 0)) return 'Enter the pay rate as a number, zero or more.';
    const sin = validateSin(form.sin);
    if (!sin.ok) return sin.error;
  }
  return null;
}

/** Only an Employee carries pay and HR details. */
export const isEmployeeForm = (form: ContactIntakeForm): boolean => form.kind === 'individual' && form.category === 'employee';

/**
 * Admin-only fields. A non-admin never sees or saves SIN or DOB
 * (so a Co-Pilot draft or an earlier admin session can never leave one behind).
 */
export function applyRoleLimits(form: ContactIntakeForm, isAdmin: boolean): ContactIntakeForm {
  return isAdmin ? form : { ...form, sin: '', birthDate: '' };
}

function employeeFields(form: ContactIntakeForm): Record<string, unknown> {
  const rate = Number(form.payRate);
  const sin = validateSin(form.sin);
  return {
    workerType: 'employee',
    payType: form.payType,
    payRate: trimmed(form.payRate) && Number.isFinite(rate) ? rate : 0,
    birthDate: form.birthDate,
    homePhone: form.homePhone,
    employeeNumber: form.employeeNumber,
    sin: sin.ok ? sin.sin : '',
    hireDate: form.hireDate,
    startDate: form.startDate,
    emergencyContactName: form.emergencyContactName,
    emergencyContactPhone: form.emergencyContactPhone,
    hasContract: form.hasContract,
    specialNeeds: form.specialNeeds,
  };
}

/** Drops blank values, so a record only carries what the user actually entered. */
function compact(values: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined || value === null) continue;
    if (typeof value === 'string' && !value.trim()) continue;
    out[key] = typeof value === 'string' ? value.trim() : value;
  }
  return out;
}

function addressFields(form: ContactIntakeForm): Record<string, unknown> {
  return {
    streetAddress: form.street,
    city: form.city,
    provinceState: form.province,
    postalCode: form.postalCode,
    // The province list is Canadian, so choosing one also fills the country.
    country: CANADIAN_PROVINCES.includes(form.province) ? 'Canada' : undefined,
  };
}

/**
 * The contact records to save, in order: the business first (when a business), then each contact person.
 * Every record carries the same folderId and the Administrative Notes go on the main record only.
 */
export function buildContactRecords(
  form: ContactIntakeForm,
  people: readonly ContactPersonInput[],
  folderId: string,
): Record<string, unknown>[] {
  const clientBillingFields =
    form.category === 'client' && trimmed(form.billingRate) && Number.isFinite(Number(form.billingRate)) && Number(form.billingRate) > 0
      ? { billingRate: Number(form.billingRate) }
      : {};

  if (form.kind === 'individual') {
    return [
      compact({
        name: form.individualName,
        jobRole: form.position,
        ...addressFields(form),
        cellPhone: form.phone,
        email: form.email,
        notes: form.notes,
        ...clientBillingFields,
        ...(isEmployeeForm(form) ? employeeFields(form) : {}),
        folderId,
      }),
    ];
  }

  const business = compact({
    name: form.legalName,
    businessName: form.legalName,
    craProgramAccountNumber: form.businessNumber,
    website: form.website,
    ...addressFields(form),
    businessPhone: form.phone,
    email: form.email,
    notes: form.notes,
    ...clientBillingFields,
    folderId,
  });

  const persons = people
    .filter((person) => trimmed(person.name))
    .map((person) =>
      compact({
        name: person.name,
        jobRole: person.position,
        businessName: form.legalName,
        businessPhone: person.phone,
        email: person.email,
        folderId,
      }),
    );

  return [business, ...persons];
}

export interface IntakeState {
  form: ContactIntakeForm;
  people: ContactPersonInput[];
}

/** The fields the Co-Pilot can put in a contact draft that this form has a place for. */
export interface IntakeDraftPatch {
  name?: string;
  folderId?: string;
  email?: string;
  website?: string;
  businessName?: string;
  craProgramAccountNumber?: string;
  streetAddress?: string;
  city?: string;
  provinceState?: string;
  postalCode?: string;
  businessPhone?: string;
  cellPhone?: string;
  homePhone?: string;
  notes?: string;
}

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/**
 * Applies a Co-Pilot draft (or a later patch) to the form. Blank values never overwrite what is there.
 * A draft with a business name makes it a Business whose contact person is the named person.
 */
export function applyDraftPatch(
  state: IntakeState,
  patch: IntakeDraftPatch,
  folders: ReadonlyArray<{ id: string; name: string }>,
  newPersonId: () => string,
): IntakeState {
  const form: ContactIntakeForm = { ...state.form };
  const people: ContactPersonInput[] = state.people.length > 0 ? state.people.map((p) => ({ ...p })) : [emptyPerson(newPersonId())];

  const businessName = text(patch.businessName);
  if (businessName) {
    if (form.kind !== 'business') {
      form.kind = 'business';
      if (form.individualName && !people[0].name) people[0].name = form.individualName;
      if (form.email && !people[0].email) {
        people[0].email = form.email;
        form.email = '';
      }
    }
    form.legalName = businessName;
  }

  const name = text(patch.name);
  if (name) {
    if (form.kind === 'business') people[0].name = name;
    else form.individualName = name;
  }

  const email = text(patch.email);
  if (email) {
    if (form.kind === 'business') people[0].email = email;
    else form.email = email;
  }

  const cell = text(patch.cellPhone);
  const work = text(patch.businessPhone);
  const home = text(patch.homePhone);
  if (form.kind === 'business') {
    if (work) form.phone = work;
    if (cell) people[0].phone = cell;
  } else if (cell || work || home) {
    form.phone = cell || work || home;
  }

  if (text(patch.website)) form.website = text(patch.website);
  if (text(patch.craProgramAccountNumber)) form.businessNumber = text(patch.craProgramAccountNumber);
  if (text(patch.streetAddress)) form.street = text(patch.streetAddress);
  if (text(patch.city)) form.city = text(patch.city);
  if (text(patch.provinceState)) form.province = text(patch.provinceState);
  if (text(patch.postalCode)) form.postalCode = text(patch.postalCode);
  if (text(patch.notes)) form.notes = text(patch.notes);

  const wantedFolder = text(patch.folderId);
  if (wantedFolder) {
    const key = norm(wantedFolder);
    const folder = folders.find((f) => f.id === wantedFolder || norm(f.name) === key);
    const category = categoryForFolderName(folder?.name);
    if (category) form.category = category;
  }

  form.category = categoryAfterKindChange(form.kind, form.category);
  return { form, people };
}
