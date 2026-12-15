import { SUPABASE_ANON_KEY, SUPABASE_URL } from './supabase';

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
 * - If > 500KB (or > 430KB base64 limit), compresses again to 0.5 quality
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

let imageBucketUnavailable = false;

/**
 * Compresses mobile camera/gallery images first so uploads are fast and compact,
 * then attempts Supabase Storage ("product-images") upload with instant compressed data-URL fallback.
 */
export async function uploadProductImage(file: File, productId: string): Promise<string> {
  const { dataUrl, blob } = await compressImage(file, 720, 0.72);
  if (imageBucketUnavailable || !SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return dataUrl;
  }

  try {
    const safeName = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}.jpg`;
    const objectPath = `${productId}/${safeName}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const resp = await fetch(
      `${SUPABASE_URL}/storage/v1/object/product-images/${objectPath}`,
      {
        method: 'POST',
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          'Content-Type': 'image/jpeg',
          'x-upsert': 'true',
        },
        body: blob,
        signal: controller.signal,
      }
    ).finally(() => clearTimeout(timer));

    if (resp.ok) {
      return `${SUPABASE_URL}/storage/v1/object/public/product-images/${objectPath}`;
    }
    if (resp.status === 400 || resp.status === 404) {
      imageBucketUnavailable = true;
    }
    return dataUrl;
  } catch {
    imageBucketUnavailable = true;
    return dataUrl;
  }
}

export const MAX_PRODUCT_VIDEO_BYTES = 50 * 1024 * 1024; // 50MB

/**
 * Uploads a product MP4 video (max 50MB) to Supabase Storage bucket "product-videos".
 */
export async function uploadProductVideo(
  file: File,
  productId: string,
  onProgress?: (percent: number) => void
): Promise<string> {
  if (!file.type.startsWith('video/') && !/\.mp4$/i.test(file.name)) {
    throw new Error('Please choose a valid MP4 video file.');
  }
  if (file.size > MAX_PRODUCT_VIDEO_BYTES) {
    throw new Error('Video exceeds 50MB limit. Please choose a smaller MP4 clip.');
  }

  const cleanExt =
    (file.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4';
  const safeBase =
    file.name
      .replace(/\.[^.]+$/, '')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 40) || 'video';
  const objectPath = `${productId}/${Date.now()}_${safeBase}.${cleanExt}`;

  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new Error('Supabase Storage is not configured. Please paste a YouTube, TikTok, or Instagram link.');
  }

  const uploadEndpoint = `${SUPABASE_URL}/storage/v1/object/product-videos/${objectPath}`;
  onProgress?.(20);
  const resp = await fetch(uploadEndpoint, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      'Content-Type': file.type || 'video/mp4',
      'x-upsert': 'true',
    },
    body: file,
  });

  if (!resp.ok) {
    throw new Error('Could not upload video to Supabase Storage. Please paste a YouTube, TikTok, or Instagram link.');
  }

  onProgress?.(100);
  return `${SUPABASE_URL}/storage/v1/object/public/product-videos/${objectPath}`;
}
