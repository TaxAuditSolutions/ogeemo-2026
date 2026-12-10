'use server';

import { FieldValue } from 'firebase-admin/firestore';
import { requireActor } from '@/app/actions/actor';
import {
  buildHelcimHandoffUrl,
  generateConnectedAccountId,
  validateAndBuildHelcimPrefillPayload,
  type HelcimApplicationFormInput,
  type HelcimConnectionStatus,
} from '@/lib/helcim-onboarding';

export interface HelcimIntegrationOverview {
  status: HelcimConnectionStatus;
  connectedAccountId?: string;
  tokenMask?: string;
  businessOperatingName?: string;
  emailAddress?: string;
  country?: 'CA' | 'US';
  currency?: 'CAD' | 'USD';
  handoffUrl?: string;
  prefillDefaults: HelcimApplicationFormInput;
}

export async function getHelcimIntegrationOverview(): Promise<HelcimIntegrationOverview> {
  const { actor, adminDb } = await requireActor();
  if (!actor.orgId) {
    throw new Error('Organization context is required.');
  }

  const [orgSnap, userSnap, integrationSnap] = await Promise.all([
    adminDb.collection('organizations').doc(actor.orgId).get(),
    adminDb.collection('users').doc(actor.uid).get(),
    adminDb.collection('organizations').doc(actor.orgId).collection('integrations').doc('helcim').get(),
  ]);

  const orgData = orgSnap.data() || {};
  const userData = userSnap.data() || {};
  const intData = integrationSnap.data() || {};

  const displayName = typeof userData.displayName === 'string' ? userData.displayName.trim() : '';
  const nameParts = displayName ? displayName.split(/\s+/) : [];
  const firstName = nameParts[0] || '';
  const lastName = nameParts.slice(1).join(' ') || '';

  const address = orgData.businessAddress || userData.businessAddress || {};
  const rawCountry = String(address.country || intData.country || 'CA').toUpperCase();
  const country: 'CA' | 'US' = rawCountry === 'US' || rawCountry === 'USA' || rawCountry === 'UNITED STATES' ? 'US' : 'CA';
  const currency: 'CAD' | 'USD' = intData.currency === 'USD' || country === 'US' ? 'USD' : 'CAD';

  const status: HelcimConnectionStatus =
    intData.status === 'CONNECTED'
      ? 'CONNECTED'
      : intData.status === 'PENDING_REGISTRATION'
        ? 'PENDING_REGISTRATION'
        : 'NOT_CONNECTED';

  const operatingName =
    intData.businessOperatingName ||
    orgData.name ||
    userData.companyName ||
    '';

  const handoff = intData.connectedAccountId
    ? buildHelcimHandoffUrl(intData.connectedAccountId, process.env.HELCIM_PARTNER_PUBLIC_TOKEN)
    : undefined;

  return {
    status,
    connectedAccountId: intData.connectedAccountId,
    tokenMask: intData.tokenMask,
    businessOperatingName: operatingName,
    emailAddress: intData.emailAddress || userData.email || orgData.email || '',
    country,
    currency,
    handoffUrl: handoff?.handoffUrl,
    prefillDefaults: {
      firstName,
      lastName,
      emailAddress: userData.email || orgData.email || '',
      businessPhone: orgData.businessPhone || userData.businessPhone || userData.cellPhone || '',
      businessOperatingName: operatingName,
      legalBusinessName: operatingName,
      businessEntityType: intData.businessEntityType || 'SOLE_PROPRIETORSHIP',
      country,
      currency,
      streetAddress: address.street || '',
      city: address.city || '',
      provinceState: address.state || address.provinceState || '',
      postalCode: address.postalCode || '',
      businessDescription: intData.businessDescription || '',
      estimatedMonthlyVolume: intData.estimatedMonthlyVolume || '$0–$10K',
    },
  };
}
export async function submitHelcimPrefillApplication(input: HelcimApplicationFormInput): Promise<{
  connectedAccountId: string;
  status: HelcimConnectionStatus;
  handoffUrl: string;
  isDirectFallback: boolean;
  submittedToHelcimApi: boolean;
}> {
  const { actor, adminDb } = await requireActor();
  if (!actor.orgId) {
    throw new Error('Organization context is required.');
  }

  const connectedAccountId = generateConnectedAccountId(actor.orgId);
  const validation = validateAndBuildHelcimPrefillPayload(input, connectedAccountId);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const partnerToken = (process.env.HELCIM_PARTNER_TOKEN || '').trim();
  const partnerPublicToken = (process.env.HELCIM_PARTNER_PUBLIC_TOKEN || '').trim();
  let submittedToHelcimApi = false;

  if (partnerToken) {
    try {
      const response = await fetch('https://api.helcim.com/v2/applications/prefill', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'api-token': partnerToken,
        },
        body: JSON.stringify(validation.payload),
        cache: 'no-store',
      });
      if (response.status === 201 || response.ok) {
        submittedToHelcimApi = true;
      }
    } catch (err) {
      console.warn('[Helcim Prefill] Partner API call failed; continuing with fallback handoff URL.', err);
    }
  }

  const { handoffUrl, isDirectFallback } = buildHelcimHandoffUrl(
    connectedAccountId,
    submittedToHelcimApi ? partnerPublicToken : partnerPublicToken || null,
  );

  await adminDb
    .collection('organizations')
    .doc(actor.orgId)
    .collection('integrations')
    .doc('helcim')
    .set(
      {
        provider: 'helcim',
        connectedAccountId,
        status: 'PENDING_REGISTRATION',
        submittedToHelcimApi,
        businessOperatingName: validation.payload.businessOperatingName,
        businessLegalName: validation.payload.businessLegalName,
        businessEntityType: validation.payload.businessEntityType,
        emailAddress: validation.payload.emailAddress,
        businessPhone: validation.payload.businessPhone,
        country: validation.payload.country,
        currency: validation.payload.currency,
        businessDescription: validation.payload.businessDescription || '',
        estimatedMonthlyVolume: validation.payload.estimatedMonthlyVolume || '$0–$10K',
        updatedAt: FieldValue.serverTimestamp(),
        updatedBy: actor.uid,
      },
      { merge: true },
    );

  return {
    connectedAccountId,
    status: 'PENDING_REGISTRATION',
    handoffUrl,
    isDirectFallback,
    submittedToHelcimApi,
  };
}


export async function verifyAndSaveHelcimToken(rawToken: string): Promise<{
  status: 'CONNECTED';
  tokenMask: string;
}> {
  const { actor, adminDb } = await requireActor();
  if (!actor.orgId) {
    throw new Error('Organization context is required.');
  }

  const apiToken = (rawToken || '').trim();
  if (!apiToken) {
    throw new Error('Please paste your Helcim Merchant API Token.');
  }

  const response = await fetch('https://api.helcim.com/v2/connection-test', {
    method: 'GET',
    headers: {
      'Accept': 'application/json',
      'api-token': apiToken,
    },
    cache: 'no-store',
  });

  if (!response.ok) {
    throw new Error(
      `Helcim could not verify this API Token (HTTP ${response.status}). Check that the token is active in Helcim -> All Tools -> Integrations -> API Access.`,
    );
  }

  const tokenMask = `••••${apiToken.slice(-4)}`;

  await adminDb.collection('org_integrations_secrets').doc(actor.orgId).set(
    {
      helcimApiToken: apiToken,
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: actor.uid,
    },
    { merge: true },
  );

  await adminDb
    .collection('organizations')
    .doc(actor.orgId)
    .collection('integrations')
    .doc('helcim')
    .set(
      {
        provider: 'helcim',
        status: 'CONNECTED',
        tokenMask,
        connectedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        updatedBy: actor.uid,
      },
      { merge: true },
    );

  return {
    status: 'CONNECTED',
    tokenMask,
  };
}

export async function initializeClientInvoiceHelcimCheckout(params: {
  invoiceId: string;
  currency?: 'CAD' | 'USD';
  paymentMethod?: 'cc' | 'ach';
}): Promise<{
  checkoutToken: string;
  amount: number;
  currency: 'CAD' | 'USD';
}> {
  const { actor, adminDb } = await requireActor();
  if (!actor.orgId) {
    throw new Error('Organization context is required.');
  }

  const invoiceId = (params.invoiceId || '').trim();
  if (!invoiceId) {
    throw new Error('A valid Client Invoice ID is required.');
  }

  const [secretSnap, invoiceSnap] = await Promise.all([
    adminDb.collection('org_integrations_secrets').doc(actor.orgId).get(),
    adminDb.collection('invoices').doc(invoiceId).get(),
  ]);

  const apiToken = secretSnap.data()?.helcimApiToken;
  if (typeof apiToken !== 'string' || !apiToken.trim()) {
    throw new Error('Helcim is not connected yet. Connect your Helcim account first.');
  }

  if (!invoiceSnap.exists || invoiceSnap.data()?.orgId !== actor.orgId) {
    throw new Error('Client Invoice not found for this organization.');
  }

  const inv = invoiceSnap.data()!;
  const originalAmount = Number(inv.originalAmount) || 0;
  const amountPaid = Number(inv.amountPaid) || 0;
  const balanceDue = Math.round((originalAmount - amountPaid) * 100) / 100;

  if (balanceDue <= 0) {
    throw new Error('This Client Invoice is already paid in full.');
  }

  const currency = params.currency === 'USD' ? 'USD' : 'CAD';
  const paymentMethod = params.paymentMethod === 'ach' ? 'ach' : 'cc';

  const initRes = await fetch('https://api.helcim.com/v2/helcim-pay/initialize', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'api-token': apiToken,
    },
    body: JSON.stringify({
      paymentType: 'purchase',
      amount: balanceDue,
      currency,
      paymentMethod,
      invoiceNumber: inv.invoiceNumber || invoiceId,
    }),
    cache: 'no-store',
  });

  if (!initRes.ok) {
    throw new Error(`Unable to initialize HelcimPay.js checkout (HTTP ${initRes.status}).`);
  }

  const data = (await initRes.json()) as { checkoutToken?: string };
  if (!data.checkoutToken) {
    throw new Error('Helcim did not return a checkoutToken.');
  }

  await adminDb.collection('paymentCheckoutSessions').doc(data.checkoutToken).set({
    orgId: actor.orgId,
    invoiceId,
    invoiceNumber: inv.invoiceNumber || '',
    companyName: inv.companyName || 'Client',
    amount: balanceDue,
    currency,
    createdAt: FieldValue.serverTimestamp(),
  });

  return {
    checkoutToken: data.checkoutToken,
    amount: balanceDue,
    currency,
  };
}
