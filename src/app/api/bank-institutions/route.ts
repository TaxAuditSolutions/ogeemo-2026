import { NextResponse } from 'next/server';
import { getCurrentSessionContext } from '@/app/actions';
import { listCanadianTransactionInstitutions } from '@/lib/plaid-institutions';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await getCurrentSessionContext();
  if (!session?.userId || !session.orgId) {
    return NextResponse.json({ error: 'Please sign in to look up institutions.' }, { status: 401 });
  }
  if (!session.accessLevel) {
    return NextResponse.json({ error: 'You do not have permission to look up institutions.' }, { status: 403 });
  }

  const clientId = process.env.PLAID_CLIENT_ID;
  const secret = process.env.PLAID_SECRET;
  const environment = process.env.PLAID_ENV;
  if (!clientId || !secret || (environment !== 'sandbox' && environment !== 'production')) {
    return NextResponse.json({ error: 'Plaid institution lookup is not configured on the server.' }, { status: 503 });
  }

  try {
    const institutions = await listCanadianTransactionInstitutions({ clientId, secret, environment });
    return NextResponse.json(
      { institutions, environment },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (error) {
    console.error('[Bank institutions] Plaid lookup failed.', error instanceof Error ? error.message : 'Unknown error');
    return NextResponse.json({ error: 'Unable to load institutions from Plaid. Please try again later.' }, { status: 502 });
  }
}
