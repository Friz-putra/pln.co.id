import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import {
  INITIAL_AUDIT_LOG,
  INITIAL_DETAIL_REKONSILIASI,
  INITIAL_JURNAL,
  INITIAL_KASUS_SELISIH,
  INITIAL_MUTASI_BANK,
  INITIAL_PEMBAYARAN,
  INITIAL_ROLE_PERMISSIONS,
  INITIAL_SETTLEMENT,
  INITIAL_TAGIHAN,
  INITIAL_USERS,
} from '../data/initialData';

export const WORKSPACE_COLLECTION = 'workspace';
export const WORKSPACE_ID = 'main';

export const SHARED_COLLECTIONS = {
  assets: `${WORKSPACE_COLLECTION}/${WORKSPACE_ID}/assets`,
  cashTransactions: `${WORKSPACE_COLLECTION}/${WORKSPACE_ID}/cashTransactions`,
  tagihan: `${WORKSPACE_COLLECTION}/${WORKSPACE_ID}/tagihan`,
  settlements: `${WORKSPACE_COLLECTION}/${WORKSPACE_ID}/settlements`,
  mutasiBank: `${WORKSPACE_COLLECTION}/${WORKSPACE_ID}/mutasiBank`,
  rekonsiliasi: `${WORKSPACE_COLLECTION}/${WORKSPACE_ID}/rekonsiliasi`,
  kasusSelisih: `${WORKSPACE_COLLECTION}/${WORKSPACE_ID}/kasusSelisih`,
  jurnals: `${WORKSPACE_COLLECTION}/${WORKSPACE_ID}/jurnals`,
  auditLogs: `${WORKSPACE_COLLECTION}/${WORKSPACE_ID}/auditLogs`,
  staffUsers: `${WORKSPACE_COLLECTION}/${WORKSPACE_ID}/staffUsers`,
  config: `${WORKSPACE_COLLECTION}/${WORKSPACE_ID}/config`,
} as const;

export function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      clean[key] = value;
    }
  }
  return clean;
}

export function workspaceDocRef(subcollection: keyof typeof SHARED_COLLECTIONS, docId: string) {
  return doc(db, WORKSPACE_COLLECTION, WORKSPACE_ID, subcollection, docId);
}

export function workspaceColRef(subcollection: keyof typeof SHARED_COLLECTIONS) {
  return collection(db, WORKSPACE_COLLECTION, WORKSPACE_ID, subcollection);
}

/**
 * Subscribe to a shared workspace subcollection in real time.
 * Every authenticated team member receives identical updates without manual refresh.
 */
export function subscribeSharedCollection<T>(
  subcollection: keyof typeof SHARED_COLLECTIONS,
  onData: (items: T[]) => void,
  onError?: (err: Error) => void,
  maxItems = 200
): () => void {
  const path = SHARED_COLLECTIONS[subcollection];
  const q = query(workspaceColRef(subcollection), limit(maxItems));

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((docSnap) => docSnap.data() as T);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    }
  );
}

/**
 * One-time seed of initial PPOB PLN data into workspace/main.
 * Guarded by sentinel document workspace/main so it executes at most ONCE for the whole team.
 */
export async function ensureWorkspaceInitialized(uid: string): Promise<void> {
  const metaPath = `${WORKSPACE_COLLECTION}/${WORKSPACE_ID}`;
  const metaRef = doc(db, WORKSPACE_COLLECTION, WORKSPACE_ID);

  let metaSnap;
  try {
    metaSnap = await getDoc(metaRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, metaPath);
  }

  if (metaSnap.exists()) {
    return;
  }

  const batch = writeBatch(db);

  batch.set(metaRef, {
    initialized: true,
    initializedBy: uid,
    initializedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  for (const t of INITIAL_TAGIHAN) {
    batch.set(workspaceDocRef('tagihan', t.tagihan_id), stripUndefined({ ...t }));
  }
  for (const p of INITIAL_PEMBAYARAN) {
    batch.set(workspaceDocRef('cashTransactions', p.pembayaran_id), stripUndefined({ ...p }));
  }
  for (const s of INITIAL_SETTLEMENT) {
    batch.set(workspaceDocRef('settlements', s.settlement_id), stripUndefined({ ...s }));
  }
  for (const m of INITIAL_MUTASI_BANK) {
    batch.set(workspaceDocRef('mutasiBank', m.mutasi_id), stripUndefined({ ...m }));
  }
  for (const r of INITIAL_DETAIL_REKONSILIASI) {
    batch.set(workspaceDocRef('rekonsiliasi', r.hasil_id), stripUndefined({ ...r }));
  }
  for (const k of INITIAL_KASUS_SELISIH) {
    batch.set(workspaceDocRef('kasusSelisih', k.kasus_id), stripUndefined({ ...k }));
  }
  for (const j of INITIAL_JURNAL) {
    batch.set(workspaceDocRef('jurnals', j.jurnal_id), stripUndefined({ ...j }));
  }
  for (const l of INITIAL_AUDIT_LOG) {
    batch.set(workspaceDocRef('auditLogs', l.log_id), stripUndefined({ ...l }));
  }
  for (const u of INITIAL_USERS) {
    batch.set(workspaceDocRef('staffUsers', u.user_id), stripUndefined({ ...u }));
  }

  batch.set(workspaceDocRef('config', 'rolePermissions'), {
    permissions: INITIAL_ROLE_PERMISSIONS,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, metaPath);
  }
}

/**
 * One-time automatic migration of any legacy per-user data:
 * 1) Moves documents from top-level /assets (ownerId == uid) into /workspace/main/assets/{id}
 *    preserving existing field names, then deletes the old legacy doc.
 * 2) Removes legacy profile document at /users/{uid} since users/{uid} storage is retired.
 */
export async function migrateLegacyUserData(uid: string): Promise<number> {
  let migratedAssetsCount = 0;

  // 1. Migrate legacy top-level /assets documents owned by this user
  try {
    const legacyAssetsQuery = query(
      collection(db, 'assets'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const legacySnap = await getDocs(legacyAssetsQuery);

    for (const oldDoc of legacySnap.docs) {
      const data = oldDoc.data();
      const targetRef = workspaceDocRef('assets', oldDoc.id);
      const targetSnap = await getDoc(targetRef);

      if (!targetSnap.exists()) {
        const migratedPayload: Record<string, unknown> = {
          namaAset: String(data.namaAset ?? ''),
          kodeAset: String(data.kodeAset ?? ''),
          ruangan: String(data.ruangan ?? ''),
          kondisi: String(data.kondisi ?? 'Baik'),
          tanggal: String(data.tanggal ?? new Date().toISOString().slice(0, 10)),
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (typeof data.catatan === 'string' && data.catatan.length > 0) {
          migratedPayload.catatan = data.catatan;
        }
        await setDoc(targetRef, migratedPayload);
        migratedAssetsCount += 1;
      }

      await deleteDoc(doc(db, 'assets', oldDoc.id));
    }
  } catch (error) {
    // Non-fatal if legacy rules block or no legacy docs exist
    console.warn('Legacy assets migration skipped/failed:', error);
  }

  // 2. Clean up legacy /users/{uid} profile document if present
  try {
    const legacyUserRef = doc(db, 'users', uid);
    const legacyUserSnap = await getDoc(legacyUserRef);
    if (legacyUserSnap.exists()) {
      await deleteDoc(legacyUserRef);
    }
  } catch (error) {
    console.warn('Legacy users/{uid} cleanup skipped/failed:', error);
  }

  return migratedAssetsCount;
}

/**
 * Restore initial PPOB PLN simulation records in workspace/main.
 */
export async function resetWorkspaceSimulationData(): Promise<void> {
  const collectionsToClear: Array<keyof typeof SHARED_COLLECTIONS> = [
    'tagihan',
    'cashTransactions',
    'settlements',
    'mutasiBank',
    'rekonsiliasi',
    'kasusSelisih',
    'jurnals',
    'auditLogs',
    'staffUsers',
  ];

  const batch = writeBatch(db);

  for (const colName of collectionsToClear) {
    const snap = await getDocs(query(workspaceColRef(colName), limit(200)));
    for (const d of snap.docs) {
      batch.delete(d.ref);
    }
  }

  for (const t of INITIAL_TAGIHAN) {
    batch.set(workspaceDocRef('tagihan', t.tagihan_id), stripUndefined({ ...t }));
  }
  for (const p of INITIAL_PEMBAYARAN) {
    batch.set(workspaceDocRef('cashTransactions', p.pembayaran_id), stripUndefined({ ...p }));
  }
  for (const s of INITIAL_SETTLEMENT) {
    batch.set(workspaceDocRef('settlements', s.settlement_id), stripUndefined({ ...s }));
  }
  for (const m of INITIAL_MUTASI_BANK) {
    batch.set(workspaceDocRef('mutasiBank', m.mutasi_id), stripUndefined({ ...m }));
  }
  for (const r of INITIAL_DETAIL_REKONSILIASI) {
    batch.set(workspaceDocRef('rekonsiliasi', r.hasil_id), stripUndefined({ ...r }));
  }
  for (const k of INITIAL_KASUS_SELISIH) {
    batch.set(workspaceDocRef('kasusSelisih', k.kasus_id), stripUndefined({ ...k }));
  }
  for (const j of INITIAL_JURNAL) {
    batch.set(workspaceDocRef('jurnals', j.jurnal_id), stripUndefined({ ...j }));
  }
  for (const l of INITIAL_AUDIT_LOG) {
    batch.set(workspaceDocRef('auditLogs', l.log_id), stripUndefined({ ...l }));
  }
  for (const u of INITIAL_USERS) {
    batch.set(workspaceDocRef('staffUsers', u.user_id), stripUndefined({ ...u }));
  }
  batch.set(workspaceDocRef('config', 'rolePermissions'), {
    permissions: INITIAL_ROLE_PERMISSIONS,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${WORKSPACE_COLLECTION}/${WORKSPACE_ID}`);
  }
}
