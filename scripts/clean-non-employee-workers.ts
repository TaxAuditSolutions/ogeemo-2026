// Removes workers who are not employees (contractors) and the records that belong only to them.
//
//   npm run workers:non-employees                          report only, every workspace (read-only)
//   npm run workers:non-employees -- --org <orgId> --apply delete in ONE workspace
//
// Who: a contact whose workerType is anything but "employee", or that is filed under the Contractors folder.
// Employees, and contacts with no worker type, are never touched (rules: src/lib/non-employee-workers.ts).
//
// Deleted with the contact: its time logs, leave requests and tasks assigned to it (workerId), and its
// Document Manager folder record (the folder document only; files stay in Google Drive).
//
// Held back and reported, never deleted: a contact that invoices, quotes, work orders, projects, inventory
// or a client/supplier link still name, because those are other business records. Payroll runs are not
// touched (each keeps its own name snapshot). A linked sign-in account is not deleted either.
//
// Everything deleted is first written to scratch/non-employee-workers-backup-<time>.json.
import fs from 'node:fs';
import path from 'node:path';
import { getAdminDb } from '../src/core/firebase-admin';
import { CONTACT_REFERENCES, chunkItems } from '../src/lib/contact-merge';
import { isNonEmployeeWorker, isOwnedReference, planPurge } from '../src/lib/non-employee-workers';

const repoRoot = path.join(import.meta.dirname, '..');
const envPath = path.join(repoRoot, '.env.local');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)$/);
    if (match && !(match[1] in process.env)) process.env[match[1]] = match[2].trim().replace(/^["']|["']$/g, '');
  }
}

const argValue = (flag: string) => {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
};

type Doc = { collection: string; id: string; data: Record<string, any> };

async function main() {
  const db = getAdminDb();
  if (!db) throw new Error('Firebase Admin is unavailable. Configure service-account credentials first.');
  const apply = process.argv.includes('--apply');
  const onlyOrg = argValue('--org');
  if (apply && !onlyOrg) throw new Error('--apply needs --org <orgId>, so one workspace is cleaned at a time.');

  const [folderSnap, contactSnap, userSnap] = await Promise.all([
    db.collection('contactFolders').get(),
    db.collection('contacts').get(),
    db.collection('users').get(),
  ]);
  const contractorFolderIds = new Set(
    folderSnap.docs.filter((d) => String(d.data().name || '').trim().toLowerCase() === 'contractors').map((d) => d.id),
  );
  const signIns = new Map<string, string>();
  userSnap.forEach((u) => {
    const contactId = u.data().contactId;
    if (contactId) signIns.set(contactId, u.data().displayName || u.data().email || u.id);
  });

  const targets = contactSnap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Record<string, any>) }))
    .filter((c) => isNonEmployeeWorker(c, contractorFolderIds))
    .filter((c) => !onlyOrg || c.orgId === onlyOrg);
  console.log(`Scanned ${contactSnap.size} contacts: ${targets.length} non-employee worker(s)${onlyOrg ? ` in ${onlyOrg}` : ''}.`);
  if (targets.length === 0) return;
  const targetIds = new Set(targets.map((t) => t.id));

  const owned = new Map<string, Doc>();
  const keptLinks: Record<string, Record<string, number>> = {};
  for (const ref of CONTACT_REFERENCES) {
    const snap = await db.collection(ref.collection).get();
    snap.forEach((doc) => {
      const value = doc.data()[ref.field];
      if (typeof value !== 'string' || !targetIds.has(value)) return;
      if (isOwnedReference(ref.collection, ref.field)) {
        owned.set(`${ref.collection}/${doc.id}`, { collection: ref.collection, id: doc.id, data: doc.data() });
      } else {
        const counts = (keptLinks[value] ??= {});
        const key = `${ref.collection}.${ref.field}`;
        counts[key] = (counts[key] ?? 0) + 1;
      }
    });
  }
  const docFolders = (await Promise.all(
    targets.map((t) => (t.documentFolderId ? db.collection('fileManagerFolders').doc(String(t.documentFolderId)).get() : null)),
  )).filter((s): s is NonNullable<typeof s> => !!s && s.exists);

  const plan = planPurge(targets, keptLinks);
  const held = new Set(plan.heldBack.map((h) => h.id));
  console.log('');
  for (const t of targets) {
    const own = [...owned.values()].filter((o) => o.data.workerId === t.id);
    const count = (c: string) => own.filter((o) => o.collection === c).length;
    console.log(`${held.has(t.id) ? 'HELD BACK' : 'DELETE   '} ${(t.name || '(no name)').padEnd(26)} [${t.id}] org ${t.orgId}  type ${t.workerType ?? '-'}`);
    console.log(`           goes with it: ${count('timeLogs')} timeLogs, ${count('leaveRequests')} leaveRequests, ${count('tasks')} tasks${t.documentFolderId ? ', 1 document folder' : ''}`);
    if (keptLinks[t.id]) console.log(`           still named by: ${Object.entries(keptLinks[t.id]).map(([k, n]) => `${n} ${k}`).join(', ')}`);
    if (signIns.has(t.id)) console.log(`           a sign-in account is linked (${signIns.get(t.id)}); it is NOT deleted.`);
  }
  console.log(`\n${plan.deletable.length} contact(s) can be deleted, ${plan.heldBack.length} held back.`);
  if (!apply) { console.log('Report only. Nothing was changed.'); return; }
  if (plan.deletable.length === 0) { console.log('Nothing is safe to delete.'); return; }

  const ids = new Set(plan.deletable);
  const ownedOut = [...owned.values()].filter((o) => ids.has(o.data.workerId));
  const foldersOut = docFolders.filter((s) => targets.some((t) => ids.has(t.id) && t.documentFolderId === s.id));
  const backupPath = path.join(repoRoot, 'scratch', `non-employee-workers-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  fs.mkdirSync(path.dirname(backupPath), { recursive: true });
  fs.writeFileSync(backupPath, JSON.stringify({
    contacts: targets.filter((t) => ids.has(t.id)),
    owned: ownedOut,
    documentFolders: foldersOut.map((s) => ({ id: s.id, data: s.data() })),
  }, null, 2));
  console.log(`Backup written: ${backupPath}`);

  const refs = [
    ...ownedOut.map((o) => db.collection(o.collection).doc(o.id)),
    ...foldersOut.map((s) => s.ref),
    ...plan.deletable.map((id) => db.collection('contacts').doc(id)),
  ];
  for (const chunk of chunkItems(refs)) {
    const batch = db.batch();
    chunk.forEach((ref) => batch.delete(ref));
    await batch.commit();
  }
  console.log(`Deleted ${plan.deletable.length} contact(s), ${ownedOut.length} owned record(s) and ${foldersOut.length} document folder(s) from ${onlyOrg}.`);
}

main().then(() => process.exit(0)).catch((error) => { console.error(error); process.exit(1); });