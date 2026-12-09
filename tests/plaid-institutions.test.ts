import assert from 'node:assert/strict';
import test from 'node:test';
import { listCanadianTransactionInstitutions } from '../src/lib/plaid-institutions';

const config = { clientId: 'test-client', secret: 'test-secret', environment: 'sandbox' as const };

test('loads every page of Canadian transaction institutions, even when a page is short', async () => {
  const requests: Array<{ url: string; body: Record<string, unknown> }> = [];
  const mockFetch: typeof fetch = async (input, init) => {
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    requests.push({ url: String(input), body });
    const institutions = body.offset === 0
      ? [{ institution_id: 'b', name: 'Zeta Credit Union' }]
      : [{ institution_id: 'a', name: 'Alpha Bank' }, { institution_id: 'b', name: 'Zeta Credit Union' }];
    return Response.json({ total: 501, institutions });
  };
  assert.deepEqual(await listCanadianTransactionInstitutions(config, mockFetch), [
    { id: 'a', name: 'Alpha Bank' },
    { id: 'b', name: 'Zeta Credit Union' },
  ]);
  assert.deepEqual(requests.map(r => r.body.offset), [0, 500]);
  assert.deepEqual(requests[0].body.country_codes, ['CA']);
  assert.deepEqual(requests[0].body.options, { products: ['transactions'] });
  assert.equal(requests[0].url, 'https://sandbox.plaid.com/institutions/get');
});

test('reports provider failures rather than returning an incomplete list', async () => {
  const mockFetch: typeof fetch = async (_input, init) => {
    const body = JSON.parse(String(init?.body)) as { offset: number };
    return body.offset === 0
      ? Response.json({ total: 501, institutions: [] })
      : new Response('private provider response', { status: 500 });
  };
  await assert.rejects(listCanadianTransactionInstitutions(config, mockFetch), /HTTP 500/);
});

test('rejects invalid provider data and missing credentials', async () => {
  const mockFetch: typeof fetch = async () => Response.json({ institutions: [{ name: 'Bad record' }], total: 1 });
  await assert.rejects(listCanadianTransactionInstitutions(config, mockFetch));
  await assert.rejects(listCanadianTransactionInstitutions({ ...config, secret: '' }, mockFetch), /not configured/);
});
