import { z } from 'zod';

const pageSchema = z.object({
  total: z.number().int().nonnegative(),
  institutions: z.array(z.object({
    institution_id: z.string().min(1),
    name: z.string().min(1),
  })),
});

export interface PlaidInstitution {
  id: string;
  name: string;
}

export interface PlaidInstitutionConfig {
  clientId: string;
  secret: string;
  environment: 'sandbox' | 'production';
}

export async function listCanadianTransactionInstitutions(
  config: PlaidInstitutionConfig,
  request: typeof fetch = fetch,
): Promise<PlaidInstitution[]> {
  if (!config.clientId || !config.secret) throw new Error('Plaid is not configured.');

  const institutions = new Map<string, PlaidInstitution>();
  const count = 500;
  let total = 0;
  for (let offset = 0; ; offset += count) {
    if (offset >= 25000) throw new Error('Plaid returned too many institution pages.');
    const response = await request(`https://${config.environment}.plaid.com/institutions/get`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: config.clientId,
        secret: config.secret,
        country_codes: ['CA'],
        options: { products: ['transactions'] },
        count,
        offset,
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error(`Plaid institution lookup failed (HTTP ${response.status}).`);
    const page = pageSchema.parse(await response.json());
    total = page.total;
    for (const institution of page.institutions) {
      institutions.set(institution.institution_id, { id: institution.institution_id, name: institution.name });
    }
    if (offset + count >= total) break;
  }
  return [...institutions.values()].sort((a, b) => a.name.localeCompare(b.name));
}
