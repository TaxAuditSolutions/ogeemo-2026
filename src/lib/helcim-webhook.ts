import { createHmac, timingSafeEqual } from 'crypto';

/**
 * Server-only HMAC-SHA256 webhook signature verifier for Helcim webhooks.
 */
export function verifyHelcimWebhookSignature(params: {
  rawBody: string;
  signatureHeader: string | null | undefined;
  verifierToken: string | null | undefined;
  webhookId?: string | null;
  webhookTimestamp?: string | null;
}): boolean {
  const { rawBody, signatureHeader, verifierToken, webhookId, webhookTimestamp } = params;
  if (!signatureHeader || !verifierToken) return false;

  const cleanedHeader = signatureHeader
    .split(' ')
    .map((part) => part.replace(/^v1,/, '').trim())
    .filter(Boolean);

  const candidates: string[] = [];
  candidates.push(createHmac('sha256', verifierToken).update(rawBody, 'utf8').digest('hex'));
  candidates.push(createHmac('sha256', verifierToken).update(rawBody, 'utf8').digest('base64'));

  if (webhookId && webhookTimestamp) {
    const signedContent = `${webhookId}.${webhookTimestamp}.${rawBody}`;
    candidates.push(createHmac('sha256', verifierToken).update(signedContent, 'utf8').digest('base64'));
    try {
      const keyBytes = Buffer.from(verifierToken, 'base64');
      if (keyBytes.length > 0) {
        candidates.push(createHmac('sha256', keyBytes).update(signedContent, 'utf8').digest('base64'));
        candidates.push(createHmac('sha256', keyBytes).update(rawBody, 'utf8').digest('base64'));
      }
    } catch {
      // ignore non-base64 verifier token
    }
  }

  for (const provided of cleanedHeader) {
    const providedBuf = Buffer.from(provided, 'utf8');
    for (const expected of candidates) {
      const expectedBuf = Buffer.from(expected, 'utf8');
      if (providedBuf.length === expectedBuf.length && timingSafeEqual(providedBuf, expectedBuf)) {
        return true;
      }
    }
  }

  return false;
}
