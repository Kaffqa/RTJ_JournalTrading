import type { Id } from '../../../convex/_generated/dataModel';

export interface CompressOptions {
  maxDim?: number;
  quality?: number;
  mimeType?: 'image/jpeg' | 'image/webp';
}

/**
 * Compresses an uploaded/pasted image File into a lightweight Blob in browser
 * before uploading directly to Convex File Storage.
 */
export function compressImageToBlob(
  file: File,
  options: CompressOptions = {}
): Promise<Blob> {
  const { maxDim = 1100, quality = 0.78, mimeType = 'image/jpeg' } = options;

  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('File harus berupa gambar'));
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const largestSide = Math.max(img.width, img.height) || 1;
        const scale = Math.min(1, maxDim / largestSide);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('Canvas context tidak tersedia'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (!blob) {
              reject(new Error('Gagal memproses kompresi gambar'));
              return;
            }
            resolve(blob);
          },
          mimeType,
          quality
        );
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err instanceof Error ? err : new Error('Gagal memproses gambar'));
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Gambar tidak bisa dibaca'));
    };
    img.src = objectUrl;
  });
}

/**
 * Converts a legacy localStorage data:image/* DataURL into a binary Blob for
 * batch upload to Convex File Storage during local-to-cloud migration.
 */
export function dataUrlToBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(',');
  const mimeMatch = parts[0]?.match(/data:([^;]+);base64/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const binary = atob(parts[1] || '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export async function uploadBlobToConvex(
  blob: Blob,
  generateUploadUrl: () => Promise<string>,
  finalizeUpload: (args: {
    storageId: Id<'_storage'>;
  }) => Promise<{ storageId: Id<'_storage'>; url: string }>
): Promise<{ storageId: Id<'_storage'>; url: string }> {
  const postUrl = await generateUploadUrl();
  const res = await fetch(postUrl, {
    method: 'POST',
    headers: { 'Content-Type': blob.type || 'image/jpeg' },
    body: blob,
  });
  if (!res.ok) {
    throw new Error(`Upload gagal (${res.status})`);
  }
  const payload = (await res.json()) as { storageId?: Id<'_storage'> };
  if (!payload.storageId) {
    throw new Error('Server storageId tidak ditemukan setelah upload');
  }
  return await finalizeUpload({ storageId: payload.storageId });
}
