import assert from 'node:assert/strict';
import test from 'node:test';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';

import {
  buildHelcimHandoffUrl,
  generateConnectedAccountId,
  normalizePostalOrZip,
  normalizeTenDigitPhone,
  validateAndBuildHelcimPrefillPayload,
} from '../src/lib/helcim-onboarding';
import { verifyHelcimWebhookSignature } from '../src/lib/helcim-webhook';
import { resolveDefaultExpanded } from '../src/lib/progressive-disclosure';

test('normalizeTenDigitPhone strips +1 and formats 10-digit North American phone numbers', () => {
  assert.deepEqual(normalizeTenDigitPhone('+1 (403) 123-4567'), {
    formatted: '403-123-4567',
    digits: '4031234567',
    valid: true,
  });
  assert.deepEqual(normalizeTenDigitPhone('4031234567'), {
    formatted: '403-123-4567',
    digits: '4031234567',
    valid: true,
  });
  assert.equal(normalizeTenDigitPhone('12345').valid, false);
});

test('normalizePostalOrZip validates 6-character Canadian postal codes and 5-digit US ZIP codes', () => {
  const caValid = normalizePostalOrZip('t2p1j9', 'CA');
  assert.equal(caValid.valid, true);
  assert.equal(caValid.normalized, 'T2P 1J9');

  const caInvalid = normalizePostalOrZip('90210', 'CA');
  assert.equal(caInvalid.valid, false);

  const usValid = normalizePostalOrZip('90210-1234', 'US');
  assert.equal(usValid.valid, true);
  assert.equal(usValid.normalized, '90210');

  const usInvalid = normalizePostalOrZip('T2P 1J9', 'US');
  assert.equal(usInvalid.valid, false);
});

test('validateAndBuildHelcimPrefillPayload builds a valid Helcim pre-fill body and defaults legal name to DBA name', () => {
  const cid = generateConnectedAccountId('org_abc', 1700000000000);
  assert.equal(cid, 'ogeemo_org_org_abc_1700000000000');

  const res = validateAndBuildHelcimPrefillPayload(
    {
      firstName: 'Sarah',
      lastName: 'Connor',
      emailAddress: 'sarah@example.com',
      businessPhone: '+1 403 555 0199',
      businessOperatingName: 'Connor Consulting',
      legalBusinessName: '',
      businessEntityType: 'INCORPORATED',
      country: 'CA',
      currency: 'CAD',
      streetAddress: '100 Stephen Ave SW',
      city: 'Calgary',
      provinceState: 'AB',
      postalCode: 't2p 1j9',
      businessDescription: 'Management consulting',
      estimatedMonthlyVolume: '$10K–$50K',
    },
    cid,
  );

  assert.equal(res.valid, true);
  if (res.valid) {
    assert.equal(res.payload.connectedAccountId, cid);
    assert.equal(res.payload.businessLegalName, 'Connor Consulting');
    assert.equal(res.payload.businessPhone, '403-555-0199');
    assert.equal(res.payload.address.postalCode, 'T2P 1J9');
    assert.equal(res.payload.businessEntityType, 'INCORPORATED');
  }
});

test('buildHelcimHandoffUrl returns co-branded signup URL when partner public token is present and direct fallback otherwise', () => {
  const withToken = buildHelcimHandoffUrl('ogeemo_org_123_999', 'pub_tok_abc');
  assert.equal(withToken.isDirectFallback, false);
  assert.equal(
    withToken.handoffUrl,
    'https://hub.helcim.com/signup/register?pt=pub_tok_abc&cid=ogeemo_org_123_999',
  );

  const fallback = buildHelcimHandoffUrl('ogeemo_org_123_999', '');
  assert.equal(fallback.isDirectFallback, true);
  assert.equal(fallback.handoffUrl, 'https://hub.helcim.com/signup/');
});

test('verifyHelcimWebhookSignature verifies authentic HMAC-SHA256 signatures and rejects tampered payloads', () => {
  const rawBody = JSON.stringify({ id: 'txn_1001', invoiceId: 'inv_1', orgId: 'org_1', amount: 250 });
  const verifierToken = 'secret_verifier_key_2026';
  const validHexSig = createHmac('sha256', verifierToken).update(rawBody, 'utf8').digest('hex');

  assert.equal(
    verifyHelcimWebhookSignature({
      rawBody,
      signatureHeader: validHexSig,
      verifierToken,
    }),
    true,
  );

  assert.equal(
    verifyHelcimWebhookSignature({
      rawBody: rawBody + 'tampered',
      signatureHeader: validHexSig,
      verifierToken,
    }),
    false,
  );
});

test('security and progressive disclosure guardrails are enforced', () => {
  const rules = readFileSync('firestore.rules', 'utf8');
  assert.match(rules, /match \/org_integrations_secrets\/\{orgId\}/);
  assert.match(rules, /allow read, write: if false;/);

  const envExample = readFileSync('.env.example', 'utf8');
  assert.match(envExample, /HELCIM_PARTNER_TOKEN=/);
  assert.match(envExample, /HELCIM_PARTNER_PUBLIC_TOKEN=/);
  assert.match(envExample, /HELCIM_WEBHOOK_VERIFIER_TOKEN=/);

  assert.equal(resolveDefaultExpanded('helcimProcessingProfile', 'default'), false);
  assert.equal(resolveDefaultExpanded('helcimManualToken', 'default'), false);
});
