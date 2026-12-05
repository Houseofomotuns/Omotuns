import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import { getDownloadURL, getStorage, ref, uploadBytes } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = initializeFirestore(
  app,
  {
    experimentalAutoDetectLongPolling: true,
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager(),
    }),
  },
  firebaseConfig.firestoreDatabaseId
);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
export const storage = getStorage(app);

export function isFirestoreQuotaError(error: unknown): boolean {
  const code = (error as { code?: string })?.code;
  const msg = error instanceof Error ? error.message : String(error || '');
  const lower = msg.toLowerCase();
  return (
    code === 'resource-exhausted' ||
    lower.includes('quota') ||
    lower.includes('resource_exhausted') ||
    lower.includes('free daily read units')
  );
}

export function isFirestoreTransientOrQuotaError(error: unknown): boolean {
  const code = (error as { code?: string })?.code;
  const msg = error instanceof Error ? error.message : String(error || '');
  const lower = msg.toLowerCase();
  return code === 'unavailable' || lower.includes('offline') || isFirestoreQuotaError(error);
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

/**
 * Decodes an image safely with minimal RAM using createImageBitmap resize when supported,
 * falling back cleanly to HTMLImageElement + objectURL without holding extra base64 copies.
 */
async function decodeImageDownscaled(file: File, maxDim: number): Promise<HTMLCanvasElement> {
  let width = 0;
  let height = 0;
  const canvas = document.createElement('canvas');

  if (typeof createImageBitmap === 'function') {
    try {
      let bitmap: ImageBitmap;
      try {
        bitmap = await createImageBitmap(file, {
          resizeWidth: maxDim,
          resizeQuality: 'medium',
        } as ImageBitmapOptions);
      } catch {
        bitmap = await createImageBitmap(file);
      }
      try {
        const longest = Math.max(bitmap.width, bitmap.height) || maxDim;
        const scale = Math.min(1, maxDim / longest);
        width = Math.max(1, Math.round(bitmap.width * scale));
        height = Math.max(1, Math.round(bitmap.height * scale));
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas context unavailable');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(bitmap, 0, 0, width, height);
        return canvas;
      } finally {
        bitmap.close();
      }
    } catch {
      // Fall through cleanly to HTMLImageElement loader
    }
  }

  const objectUrl =
    typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
      ? URL.createObjectURL(file)
      : '';

  if (!objectUrl) {
    throw new Error('Unable to load image in this browser');
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Invalid image file'));
    el.src = objectUrl;
  }).finally(() => {
    URL.revokeObjectURL(objectUrl);
  });

  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;
  const longest = Math.max(naturalW, naturalH) || maxDim;
  const scale = Math.min(1, maxDim / longest);
  width = Math.max(1, Math.round(naturalW * scale));
  height = Math.max(1, Math.round(naturalH * scale));

  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas context unavailable');
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  img.src = '';
  return canvas;
}

function dataUrlByteSize(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  const base64Length = dataUrl.length - commaIdx - 1;
  return Math.ceil((base64Length * 3) / 4);
}

/**
 * Compresses an image file in the browser using Canvas so mobile camera/gallery uploads stay fast and compact.
 */
async function compressImage(
  file: File,
  maxDim = 720,
  quality = 0.72
): Promise<{ dataUrl: string; blob: Blob }> {
  const canvas = await decodeImageDownscaled(file, maxDim);
  try {
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    const blob = await new Promise<Blob>((resolve) => {
      canvas.toBlob(
        (b) => {
          if (b) {
            resolve(b);
          } else {
            const byteString = atob(dataUrl.split(',')[1] || '');
            const bytes = new Uint8Array(byteString.length);
            for (let i = 0; i < byteString.length; i++) {
              bytes[i] = byteString.charCodeAt(i);
            }
            resolve(new Blob([bytes], { type: 'image/jpeg' }));
          }
        },
        'image/jpeg',
        quality
      );
    });
    return { dataUrl, blob };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

export async function compressImageToDataUrl(
  file: File,
  maxDim = 720,
  quality = 0.72
): Promise<string> {
  const { dataUrl } = await compressImage(file, maxDim, quality);
  return dataUrl;
}

/**
 * Compresses a customer payment receipt image safely in a single memory-efficient pass:
 * - Max dimensions: 1000x1000px
 * - Initial quality: 0.7 (70%)
 * - If > 500KB (or > 430KB Firestore doc field limit), compresses again to 0.5 quality
 */
export async function compressReceiptImage(
  file: File
): Promise<{ dataUrl: string; compressedBytes: number }> {
  const canvas = await decodeImageDownscaled(file, 1000);
  try {
    let dataUrl = canvas.toDataURL('image/jpeg', 0.7);
    let bytes = dataUrlByteSize(dataUrl);

    if (bytes > 500 * 1024 || dataUrl.length > 430000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.5);
      bytes = dataUrlByteSize(dataUrl);
    }

    if (bytes > 500 * 1024 || dataUrl.length > 430000) {
      const smallerCanvas = document.createElement('canvas');
      const scale = Math.min(1, 760 / Math.max(canvas.width, canvas.height, 1));
      smallerCanvas.width = Math.max(1, Math.round(canvas.width * scale));
      smallerCanvas.height = Math.max(1, Math.round(canvas.height * scale));
      const sctx = smallerCanvas.getContext('2d');
      if (sctx) {
        sctx.fillStyle = '#FFFFFF';
        sctx.fillRect(0, 0, smallerCanvas.width, smallerCanvas.height);
        sctx.drawImage(canvas, 0, 0, smallerCanvas.width, smallerCanvas.height);
        dataUrl = smallerCanvas.toDataURL('image/jpeg', 0.5);
        bytes = dataUrlByteSize(dataUrl);
      }
      smallerCanvas.width = 0;
      smallerCanvas.height = 0;
    }

    return { dataUrl, compressedBytes: bytes };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

let storageTimedOutThisSession = false;

/**
 * Compresses mobile camera/gallery images first so uploads are fast and compact,
 * then attempts Firebase Storage upload with a short timeout and instant compressed data-URL fallback.
 */
export async function uploadProductImage(file: File, productId: string): Promise<string> {
  const { dataUrl, blob } = await compressImage(file, 720, 0.72);
  if (storageTimedOutThisSession) {
    return dataUrl;
  }
  try {
    const safeName = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}.jpg`;
    const storageRef = ref(storage, `product-images/${productId}/${safeName}`);
    const snapshot = await Promise.race([
      uploadBytes(storageRef, blob, { contentType: 'image/jpeg' }),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Storage timeout')), 2200)),
    ]);
    return await getDownloadURL(snapshot.ref);
  } catch {
    storageTimedOutThisSession = true;
    return dataUrl;
  }
}
