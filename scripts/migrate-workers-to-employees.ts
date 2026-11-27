import dotenv from "dotenv";
import { initializeApp, getApps, cert } from "firebase-admin/app";
import { getFirestore, writeBatch } from "firebase-admin/firestore";

dotenv.config({ path: ".env.local" });

async function main() {
    const key = (process.env.FIREBASE_SERVICE_ACCOUNT_KEY || "").trim();
    let clean = key;
    if ((clean.startsWith("'") && clean.endsWith("'")) || (clean.startsWith('"') && clean.endsWith('"'))) clean = clean.slice(1, -1);
    const sa = JSON.parse(clean);
    if (sa.private_key) sa.private_key = sa.private_key.replace(/\\n/g, "\n");
    const db = getFirestore(getApps().length ? getApps()[0] : initializeApp({ credential: cert(sa) }));

    const foldersSnap = await db.collection("contactFolders").get();
    const contactsSnap = await db.collection("contacts").get();

    const foldersByOrg = new Map<string, any[]>();
    for (const d of foldersSnap.docs) {
        const f = d.data() as any;
        const org = f.orgId || "(none)";
        const list = foldersByOrg.get(org) ?? [];
        list.push({ id: d.id, ...f });
        foldersByOrg.set(org, list);
    }

    let totalMoved = 0;
    let totalDeleted = 0;
    const errors: string[] = [];

    for (const [orgId, folders] of foldersByOrg) {
        const workersFolder = folders.find(f => f.name.toLowerCase() === "workers" && f.isSystem);
        if (!workersFolder) {
            continue;
        }

        const workersChildren = folders.filter(f => f.parentId === workersFolder.id);
        const oldEmployeesChild = workersChildren.find(f => f.name.toLowerCase() === "employees");
        const oldContractorsChild = workersChildren.find(f => f.name.toLowerCase() === "contractors");

        const newEmployeesFolder = folders.find(f => f.name.toLowerCase() === "employees" && f.isSystem && f.id !== workersFolder.id && f.id !== oldEmployeesChild?.id);
        const suppliersFolder = folders.find(f => f.name.toLowerCase() === "suppliers" && f.isSystem);

        if (!newEmployeesFolder) {
            errors.push(`Org ${orgId}: has old "Workers" folder but no new "Employees" system folder.`);
            continue;
        }

        const batch = writeBatch(db);
        let batchOps = 0;

        const workersContacts = contactsSnap.filter(c => {
            const d = c.data() as any;
            return d.orgId === orgId && d.folderId === workersFolder.id;
        });
        for (const c of workersContacts) {
            batch.update(c.ref, { folderId: newEmployeesFolder.id });
            batchOps++;
            totalMoved++;
        }

        if (oldEmployeesChild) {
            const empContacts = contactsSnap.filter(c => {
                const d = c.data() as any;
                return d.orgId === orgId && d.folderId === oldEmployeesChild.id;
            });
            for (const c of empContacts) {
                batch.update(c.ref, { folderId: newEmployeesFolder.id });
                batchOps++;
                totalMoved++;
            }
        }

        if (oldContractorsChild && suppliersFolder) {
            const conContacts = contactsSnap.filter(c => {
                const d = c.data() as any;
                return d.orgId === orgId && d.folderId === oldContractorsChild.id;
            });
            for (const c of conContacts) {
                batch.update(c.ref, { folderId: suppliersFolder.id });
                batchOps++;
                totalMoved++;
            }
        } else if (oldContractorsChild && !suppliersFolder) {
            errors.push(`Org ${orgId}: has old "Contractors" folder but no Suppliers folder.`);
        }

        const otherChildren = workersChildren.filter(f =>
            f.id !== oldEmployeesChild?.id && f.id !== oldContractorsChild?.id
        );
        for (const child of otherChildren) {
            batch.update(db.collection("contactFolders").doc(child.id), { parentId: null });
            batchOps++;
        }

        const toDelete = [workersFolder];
        if (oldEmployeesChild) toDelete.push(oldEmployeesChild);
        if (oldContractorsChild) toDelete.push(oldContractorsChild);
        for (const f of toDelete) {
            batch.delete(db.collection("contactFolders").doc(f.id));
            batchOps++;
            totalDeleted++;
        }

        if (batchOps > 0) {
            await batch.commit();
        }

        console.log(`Org ${orgId}: migrated contacts from Workers to Employees/Suppliers`);
    }

    if (errors.length > 0) {
        console.log("\nERRORS:");
        errors.forEach(e => console.log(`  - ${e}`));
    }

    console.log(`\nMigration complete. Total contacts moved: ${totalMoved}. Total old folders deleted: ${totalDeleted}.`);
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });