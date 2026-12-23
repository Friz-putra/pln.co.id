import {
  Timestamp,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import {
  AssetInput,
  AssetKondisi,
  AssetRecord,
  validateAssetInput,
} from '../utils/assetValidation';
import {
  SHARED_COLLECTIONS,
  WORKSPACE_COLLECTION,
  WORKSPACE_ID,
  workspaceColRef,
  workspaceDocRef,
} from './workspaceService';

const ASSETS_PATH = SHARED_COLLECTIONS.assets;

function mapTimestamp(value: unknown): Date | null {
  if (value instanceof Timestamp) {
    return value.toDate();
  }
  return null;
}

/**
 * Subscribe in real time to ALL shared team assets under workspace/main/assets.
 * Every authenticated user sees the exact same dataset instantaneously without manual refresh.
 */
export function subscribeSharedAssets(
  onData: (assets: AssetRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  const q = query(workspaceColRef('assets'), limit(200));

  return onSnapshot(
    q,
    (snapshot) => {
      const records: AssetRecord[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          namaAset: String(data.namaAset ?? ''),
          kodeAset: String(data.kodeAset ?? ''),
          ruangan: String(data.ruangan ?? ''),
          kondisi: (data.kondisi as AssetKondisi) || 'Baik',
          tanggal: String(data.tanggal ?? ''),
          catatan: typeof data.catatan === 'string' ? data.catatan : '',
          ownerId: String(data.ownerId ?? ''),
          createdAt: mapTimestamp(data.createdAt),
          updatedAt: mapTimestamp(data.updatedAt),
        };
      });

      // Sort client-side by tanggal DESC then updatedAt DESC
      records.sort((a, b) => {
        const dateCmp = b.tanggal.localeCompare(a.tanggal);
        if (dateCmp !== 0) return dateCmp;
        const aTime = a.updatedAt?.getTime() ?? a.createdAt?.getTime() ?? 0;
        const bTime = b.updatedAt?.getTime() ?? b.createdAt?.getTime() ?? 0;
        return bTime - aTime;
      });

      onData(records);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, ASSETS_PATH);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createAsset(uid: string, raw: AssetInput): Promise<string> {
  const { valid, errors, sanitized } = validateAssetInput(raw);
  if (!valid) {
    const firstMsg = Object.values(errors)[0] || 'Data aset tidak valid.';
    throw new Error(firstMsg);
  }

  const newDocRef = doc(workspaceColRef('assets'));
  const path = `${ASSETS_PATH}/${newDocRef.id}`;

  const payload: Record<string, unknown> = {
    namaAset: sanitized.namaAset,
    kodeAset: sanitized.kodeAset,
    ruangan: sanitized.ruangan,
    kondisi: sanitized.kondisi,
    tanggal: sanitized.tanggal,
    ownerId: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (sanitized.catatan && sanitized.catatan.length > 0) {
    payload.catatan = sanitized.catatan;
  }

  try {
    await setDoc(newDocRef, payload);
    return newDocRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAsset(
  assetId: string,
  raw: AssetInput
): Promise<void> {
  const { valid, errors, sanitized } = validateAssetInput(raw);
  if (!valid) {
    const firstMsg = Object.values(errors)[0] || 'Data aset tidak valid.';
    throw new Error(firstMsg);
  }

  const path = `${ASSETS_PATH}/${assetId}`;
  const docRef = workspaceDocRef('assets', assetId);

  const patch: Record<string, unknown> = {
    namaAset: sanitized.namaAset,
    kodeAset: sanitized.kodeAset,
    ruangan: sanitized.ruangan,
    kondisi: sanitized.kondisi,
    tanggal: sanitized.tanggal,
    catatan: sanitized.catatan ?? '',
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(docRef, patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAsset(assetId: string): Promise<void> {
  const path = `${ASSETS_PATH}/${assetId}`;
  const docRef = doc(db, WORKSPACE_COLLECTION, WORKSPACE_ID, 'assets', assetId);

  try {
    await deleteDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
