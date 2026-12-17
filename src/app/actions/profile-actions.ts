'use server';

import { FieldValue } from 'firebase-admin/firestore';
import { getAdminDb } from '@/core/firebase-admin';
import { getCurrentSessionContext } from '@/app/actions';
import { isAdminRole } from '@/lib/access-rules';

export async function updateSelfProfileServer(
  userId: string,
  email: string,
  data: Record<string, unknown>
): Promise<{ ok: boolean; error?: string }> {
  const db = getAdminDb();
  const session = await getCurrentSessionContext();
  if (!db || !session?.userId) return { ok: false };
  if (session.userId !== userId && !(session.isMasterTenant && session.accessLevel === 'super_admin')) {
    return { ok: false, error: 'Unauthorized profile update.' };
  }

  const userRef = db.collection('users').doc(userId);
  const snap = await userRef.get();

  // Never allow self-service callers to escalate accessLevel, orgId, or isMasterTenant
  const safeData: Record<string, unknown> = { ...data };
  if (session.userId === userId) {
    delete safeData.accessLevel;
    delete safeData.isMasterTenant;
    if (snap.exists && snap.data()?.orgId) {
      delete safeData.orgId;
    }
  }

  const payload: Record<string, unknown> = {
    ...safeData,
    updatedAt: FieldValue.serverTimestamp(),
  };

  if (!snap.exists) {
    payload.email = email.toLowerCase();
    payload.createdAt = FieldValue.serverTimestamp();
    payload.accessLevel = session.accessLevel || 'viewer';
    if (session.orgId) payload.orgId = session.orgId;
  }

  await userRef.set(payload, { merge: true });
  return { ok: true };
}

export async function getOrganizationServer(orgId: string): Promise<{
  ok: boolean;
  org?: Record<string, unknown> | null;
}> {
  const db = getAdminDb();
  const session = await getCurrentSessionContext();
  if (!db || !session?.userId || !orgId) return { ok: false };

  const isMaster = session.isMasterTenant && session.accessLevel === 'super_admin';
  if (!isMaster && session.orgId !== orgId) {
    return { ok: false };
  }

  const snap = await db.collection('organizations').doc(orgId).get();
  if (!snap.exists) return { ok: true, org: null };
  const d = snap.data() || {};
  return {
    ok: true,
    org: {
      id: snap.id,
      name: (d.name as string) ?? '',
      businessAddress: d.businessAddress ?? undefined,
      businessPhone: d.businessPhone ?? undefined,
      email: d.email ?? undefined,
      businessNumber: d.businessNumber ?? undefined,
      numbering: d.numbering ?? undefined,
      receiptOcrSettings: d.receiptOcrSettings ?? undefined,
      payrollSettings: d.payrollSettings ?? undefined,
    },
  };
}

export async function updateOrganizationNameServer(
  orgId: string,
  name: string
): Promise<{ ok: boolean; error?: string }> {
  const db = getAdminDb();
  const session = await getCurrentSessionContext();
  if (!db || !session?.userId || !orgId) return { ok: false };

  const isMaster = session.isMasterTenant && session.accessLevel === 'super_admin';
  const isTenantAdmin = session.orgId === orgId && isAdminRole(session.accessLevel);
  if (!isMaster && !isTenantAdmin) {
    return { ok: false, error: 'Only workspace administrators can update the company name.' };
  }

  await db.collection('organizations').doc(orgId).set(
    {
      name,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true }
  );
  return { ok: true };
}

export async function updateOrganizationDetailsServer(
  orgId: string,
  details: Record<string, unknown>
): Promise<{ ok: boolean; error?: string }> {
  const db = getAdminDb();
  const session = await getCurrentSessionContext();
  if (!db || !session?.userId || !orgId) return { ok: false };

  const isMaster = session.isMasterTenant && session.accessLevel === 'super_admin';
  const isTenantAdmin = session.orgId === orgId && isAdminRole(session.accessLevel);
  if (!isMaster && !isTenantAdmin) {
    return { ok: false, error: 'Only workspace administrators can update company details.' };
  }

  const payload: Record<string, unknown> = { updatedAt: FieldValue.serverTimestamp() };
  for (const [k, v] of Object.entries(details)) {
    if (v !== undefined) payload[k] = v;
  }

  await db.collection('organizations').doc(orgId).set(payload, { merge: true });
  return { ok: true };
}
