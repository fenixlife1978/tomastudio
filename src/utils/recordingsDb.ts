import { RecordedClip } from '../types/recorder';

const DB_NAME = 'TomaStudioDB';
const DB_VERSION = 1;
const STORE_NAME = 'clips';

interface StoredClipRecord {
  id: string;
  title: string;
  blob: Blob;
  mimeType: string;
  extension: string;
  durationMs: number;
  sizeBytes: number;
  width: number;
  height: number;
  hasAudio: boolean;
  sourceLabel: string;
  createdAt: number;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveClipToDb(clip: RecordedClip): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const record: StoredClipRecord = {
        id: clip.id,
        title: clip.title,
        blob: clip.blob,
        mimeType: clip.mimeType,
        extension: clip.extension,
        durationMs: clip.durationMs,
        sizeBytes: clip.sizeBytes,
        width: clip.width,
        height: clip.height,
        hasAudio: clip.hasAudio,
        sourceLabel: clip.sourceLabel,
        createdAt: clip.createdAt,
      };
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore storage quota or private-mode IndexedDB failures gracefully
  }
}

export async function loadClipsFromDb(): Promise<RecordedClip[]> {
  try {
    const db = await openDb();
    const records = await new Promise<StoredClipRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const request = store.getAll();
      request.onsuccess = () => resolve((request.result as StoredClipRecord[]) || []);
      request.onerror = () => reject(request.error);
    });
    db.close();

    return records
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((rec) => ({
        ...rec,
        url: URL.createObjectURL(rec.blob),
      }));
  } catch {
    return [];
  }
}

export async function updateClipTitleInDb(id: string, title: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);
      req.onsuccess = () => {
        const existing = req.result as StoredClipRecord | undefined;
        if (existing) {
          store.put({ ...existing, title });
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore
  }
}

export async function deleteClipFromDb(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore
  }
}
