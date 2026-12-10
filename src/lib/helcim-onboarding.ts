/**
 * Pure client-safe validation and pre-fill payload mapping
 * for Ogeemo's Helcim online invoice payment and merchant onboarding integration.
 */

export type HelcimBusinessEntityType =
  | 'SOLE_PROPRIETORSHIP'
  | 'INCORPORATED'
  | 'REGISTERED_PARTNERSHIP'
  | 'LLC_D'
  | 'LLC_C'
  | 'LLC_P'
  | 'SUB_S'
  | 'NON_PROFIT';

export type HelcimCountryCode = 'CA' | 'US';
export type HelcimCurrencyCode = 'CAD' | 'USD';
export type HelcimVolumeTier = '$0–$10K' | '$10K–$50K' | '$50K+';
export type HelcimConnectionStatus = 'NOT_CONNECTED' | 'PENDING_REGISTRATION' | 'CONNECTED';

export const HELCIM_ENTITY_TYPE_OPTIONS: ReadonlyArray<{
  value: HelcimBusinessEntityType;
  label: string;
  country: 'ALL' | 'CA' | 'US';
}> = [
  { value: 'SOLE_PROPRIETORSHIP', label: 'Sole Proprietorship', country: 'ALL' },
  { value: 'INCORPORATED', label: 'Corporation / Inc.', country: 'ALL' },
  { value: 'REGISTERED_PARTNERSHIP', label: 'Registered Partnership', country: 'ALL' },
  { value: 'LLC_D', label: 'LLC — Disregarded Entity (US)', country: 'US' },
  { value: 'LLC_C', label: 'LLC — C-Corp Taxed (US)', country: 'US' },
  { value: 'LLC_P', label: 'LLC — Partnership Taxed (US)', country: 'US' },
  { value: 'SUB_S', label: 'S-Corporation (US)', country: 'US' },
  { value: 'NON_PROFIT', label: 'Non-Profit / Charity', country: 'ALL' },
];

export interface HelcimApplicationFormInput {
  firstName: string;
  lastName: string;
  emailAddress: string;
  businessPhone: string;
  businessOperatingName: string;
  legalBusinessName: string;
  businessEntityType: HelcimBusinessEntityType;
  country: HelcimCountryCode;
  currency: HelcimCurrencyCode;
  streetAddress: string;
  city: string;
  provinceState: string;
  postalCode: string;
  businessDescription?: string;
  estimatedMonthlyVolume?: HelcimVolumeTier;
}

export interface HelcimPrefillApiPayload {
  connectedAccountId: string;
  emailAddress: string;
  contactFirstName: string;
  contactLastName: string;
  businessPhone: string;
  businessOperatingName: string;
  businessLegalName: string;
  businessEntityType: HelcimBusinessEntityType;
  country: HelcimCountryCode;
  currency: HelcimCurrencyCode;
  address: {
    street1: string;
    city: string;
    province: string;
    postalCode: string;
    country: HelcimCountryCode;
  };
  businessDescription?: string;
  estimatedMonthlyVolume?: HelcimVolumeTier;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CA_POSTAL_REGEX = /^[A-Za-z]\d[A-Za-z]\d[A-Za-z]\d$/;
const US_ZIP_REGEX = /^\d{5}$/;

export function normalizeTenDigitPhone(raw: string): { formatted: string; digits: string; valid: boolean } {
  const digitsOnly = (raw || '').replace(/\D/g, '');
  const trimmed = digitsOnly.length === 11 && digitsOnly.startsWith('1') ? digitsOnly.slice(1) : digitsOnly;
  if (trimmed.length !== 10) {
    return { formatted: (raw || '').trim(), digits: trimmed, valid: false };
  }
  return {
    formatted: `${trimmed.slice(0, 3)}-${trimmed.slice(3, 6)}-${trimmed.slice(6)}`,
    digits: trimmed,
    valid: true,
  };
}

export function normalizePostalOrZip(
  raw: string,
  country: HelcimCountryCode,
): { normalized: string; valid: boolean; error?: string } {
  const cleaned = (raw || '').trim().toUpperCase();
  if (country === 'CA') {
    const compact = cleaned.replace(/[\s-]/g, '');
    if (!CA_POSTAL_REGEX.test(compact)) {
      return {
        normalized: cleaned,
        valid: false,
        error: 'Enter a valid 6-character Canadian postal code (e.g., T2P 1J9).',
      };
    }
    return { normalized: `${compact.slice(0, 3)} ${compact.slice(3)}`, valid: true };
  }

  const zip5 = cleaned.replace(/\D/g, '').slice(0, 5);
  if (!US_ZIP_REGEX.test(zip5)) {
    return {
      normalized: cleaned,
      valid: false,
      error: 'Enter a valid 5-digit US ZIP code (e.g., 90210).',
    };
  }
  return { normalized: zip5, valid: true };
}

export function generateConnectedAccountId(orgId: string, nowMs: number = Date.now()): string {
  const safeOrg = (orgId || 'org').replace(/[^a-zA-Z0-9_-]/g, '');
  return `ogeemo_org_${safeOrg}_${nowMs}`;
}

export function buildHelcimHandoffUrl(
  connectedAccountId: string,
  partnerPublicToken?: string | null,
): { handoffUrl: string; isDirectFallback: boolean } {
  const pt = (partnerPublicToken || '').trim();
  if (!pt) {
    return {
      handoffUrl: 'https://hub.helcim.com/signup/',
      isDirectFallback: true,
    };
  }
  const params = new URLSearchParams({
    pt,
    cid: connectedAccountId,
  });
  return {
    handoffUrl: `https://hub.helcim.com/signup/register?${params.toString()}`,
    isDirectFallback: false,
  };
}

export function validateAndBuildHelcimPrefillPayload(
  input: HelcimApplicationFormInput,
  connectedAccountId: string,
): { valid: true; payload: HelcimPrefillApiPayload } | { valid: false; error: string } {
  const firstName = (input.firstName || '').trim();
  const lastName = (input.lastName || '').trim();
  if (!firstName || !lastName) {
    return { valid: false, error: 'First Name and Last Name are required.' };
  }

  const emailAddress = (input.emailAddress || '').trim();
  if (!EMAIL_REGEX.test(emailAddress)) {
    return { valid: false, error: 'A valid Email Address is required.' };
  }

  const phone = normalizeTenDigitPhone(input.businessPhone);
  if (!phone.valid) {
    return {
      valid: false,
      error: 'Enter a valid 10-digit North American business phone number (e.g., 403-123-4567).',
    };
  }

  const operatingName = (input.businessOperatingName || '').trim();
  if (!operatingName) {
    return { valid: false, error: 'Business Operating / DBA Name is required.' };
  }
  const legalName = (input.legalBusinessName || '').trim() || operatingName;

  const street = (input.streetAddress || '').trim();
  const city = (input.city || '').trim();
  const province = (input.provinceState || '').trim();
  if (!street || !city || !province) {
    return { valid: false, error: 'Business street address, city, and province/state are required.' };
  }

  const postal = normalizePostalOrZip(input.postalCode, input.country);
  if (!postal.valid) {
    return { valid: false, error: postal.error || 'Invalid postal/ZIP code.' };
  }

  return {
    valid: true,
    payload: {
      connectedAccountId,
      emailAddress,
      contactFirstName: firstName,
      contactLastName: lastName,
      businessPhone: phone.formatted,
      businessOperatingName: operatingName,
      businessLegalName: legalName,
      businessEntityType: input.businessEntityType,
      country: input.country,
      currency: input.currency,
      address: {
        street1: street,
        city,
        province,
        postalCode: postal.normalized,
        country: input.country,
      },
      ...(input.businessDescription?.trim() ? { businessDescription: input.businessDescription.trim() } : {}),
      ...(input.estimatedMonthlyVolume ? { estimatedMonthlyVolume: input.estimatedMonthlyVolume } : {}),
    },
  };
}
