import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminDb } from '@/core/firebase-admin';
import { verifyHelcimWebhookSignature } from '@/lib/helcim-webhook';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Partner & Payment Settlement Webhook endpoint (`/api/webhooks/payments`).
 * Note: The URL path intentionally excludes any processor brand name so it passes
 * strict webhook URL validation rules.
 */
export async function POST(req: NextRequest) {
  const adminDb = getAdminDb();
  if (!adminDb) {
    return NextResponse.json({ error: 'Server database not initialized.' }, { status: 503 });
  }

  const rawBody = await req.text();
  const signatureHeader = req.headers.get('webhook-signature');
  const webhookId = req.headers.get('webhook-id');
  const webhookTimestamp = req.headers.get('webhook-timestamp');
  const verifierToken = (process.env.HELCIM_WEBHOOK_VERIFIER_TOKEN || '').trim();

  if (
    verifierToken &&
    !verifyHelcimWebhookSignature({
      rawBody,
      signatureHeader,
      verifierToken,
      webhookId,
      webhookTimestamp,
    })
  ) {
    return NextResponse.json({ error: 'Invalid webhook-signature header.' }, { status: 401 });
  }

  let event: Record<string, any> = {};
  try {
    event = rawBody ? JSON.parse(rawBody) : {};
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  // 1. Connected Account Approval Event
  if (event.connectedAccountId && event.apiToken) {
    const cid = String(event.connectedAccountId);
    const match = /^ogeemo_org_([a-zA-Z0-9_-]+)_\d+$/.exec(cid);
    const orgId = event.orgId || (match ? match[1] : '');
    if (orgId) {
      const apiToken = String(event.apiToken);
      await adminDb.collection('org_integrations_secrets').doc(orgId).set(
        {
          helcimApiToken: apiToken,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      await adminDb.collection('organizations').doc(orgId).collection('integrations').doc('helcim').set(
        {
          provider: 'helcim',
          connectedAccountId: cid,
          status: 'CONNECTED',
          tokenMask: `••••${apiToken.slice(-4)}`,
          connectedAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    }
    return NextResponse.json({ received: true, type: 'connected_account' });
  }

  // 2. Card / ACH Invoice Payment Settlement Event
  const invoiceId = typeof event.invoiceId === 'string' ? event.invoiceId : '';
  const orgId = typeof event.orgId === 'string' ? event.orgId : '';
  const amount = Number(event.amount) || 0;
  const transactionId = String(event.id || event.transactionId || `TXN-${Date.now()}`);

  if (invoiceId && orgId && amount > 0) {
    const invRef = adminDb.collection('invoices').doc(invoiceId);
    const invSnap = await invRef.get();
    if (invSnap.exists && invSnap.data()?.orgId === orgId) {
      const inv = invSnap.data()!;
      const prevPaid = Number(inv.amountPaid) || 0;
      const original = Number(inv.originalAmount) || 0;
      const newPaid = Math.min(original, Math.round((prevPaid + amount) * 100) / 100);
      const newStatus = newPaid >= original - 0.005 ? 'paid' : 'partially_paid';
      const today = new Date().toISOString().slice(0, 10);

      const batch = adminDb.batch();
      batch.update(invRef, {
        amountPaid: newPaid,
        status: newStatus,
        lastPaymentTransactionId: transactionId,
      });

      const incomeRef = adminDb.collection('incomeTransactions').doc();
      batch.set(incomeRef, {
        userId: inv.userId || 'system',
        orgId,
        date: today,
        company: inv.companyName || 'Client',
        description: `Online Payment for Invoice #${inv.invoiceNumber || invoiceId} (Ref: ${transactionId})`,
        totalAmount: amount,
        preTaxAmount: amount,
        taxAmount: 0,
        taxRate: 0,
        incomeCategory: 'Part 3A',
        depositedTo: 'Bank Account',
        type: 'business',
        documentNumber: inv.invoiceNumber || '',
        paymentMethod: 'Online Payment (Helcim)',
        masterActionChipAudit: {
          action: 'ONLINE_INVOICE_SETTLEMENT',
          transactionId,
          invoiceId,
          settledAt: new Date().toISOString(),
        },
      });

      await batch.commit();
    }
  }

  return NextResponse.json({ received: true });
}
