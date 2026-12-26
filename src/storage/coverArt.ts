import { getPaletteFromSeed } from '../audio/colorExtractor';

export function buildCoverGradientStyle(seed: string): string {
  const [accent, mid, deep] = getPaletteFromSeed(seed);
  return `radial-gradient(circle at 22% 18%, ${accent}cc 0%, transparent 56%), linear-gradient(145deg, ${mid} 0%, ${deep} 100%)`;
}

function fitDimensions(width: number, height: number, maxSize: number): { width: number; height: number } {
  if (width <= 0 || height <= 0) {
    return { width: maxSize, height: maxSize };
  }
  if (width <= maxSize && height <= maxSize) {
    return { width, height };
  }
  const scale = maxSize / Math.max(width, height);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/**
 * Downscales and compresses an image blob to WebP using OffscreenCanvas when
 * available or HTMLCanvasElement otherwise. Gracefully returns the original
 * blob if decoding or WebP encoding is unsupported in the current runtime.
 */
export async function compressCoverToWebP(
  blob: Blob,
  maxSize = 256,
  quality = 0.82
): Promise<Blob> {
  if (typeof window === 'undefined' && typeof OffscreenCanvas === 'undefined') {
    return blob;
  }

  const clampedQuality = Math.max(0.1, Math.min(1, quality));

  try {
    // Preferred path: OffscreenCanvas + createImageBitmap
    if (typeof createImageBitmap === 'function' && typeof OffscreenCanvas !== 'undefined') {
      const bitmap = await createImageBitmap(blob);
      try {
        const target = fitDimensions(bitmap.width, bitmap.height, maxSize);
        const canvas = new OffscreenCanvas(target.width, target.height);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(bitmap, 0, 0, target.width, target.height);
          const webp = await canvas.convertToBlob({ type: 'image/webp', quality: clampedQuality });
          if (webp && webp.type === 'image/webp' && webp.size > 0) {
            return webp;
          }
        }
      } finally {
        bitmap.close();
      }
    }

    // Fallback path: HTMLCanvasElement
    if (typeof document !== 'undefined') {
      const url = URL.createObjectURL(blob);
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('Failed to decode cover image'));
          el.src = url;
        });

        const target = fitDimensions(img.naturalWidth || img.width, img.naturalHeight || img.height, maxSize);
        const canvas = document.createElement('canvas');
        canvas.width = target.width;
        canvas.height = target.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return blob;

        ctx.drawImage(img, 0, 0, target.width, target.height);
        const webp = await new Promise<Blob | null>((resolve) => {
          canvas.toBlob((result) => resolve(result), 'image/webp', clampedQuality);
        });

        if (webp && webp.type === 'image/webp' && webp.size > 0) {
          return webp;
        }
      } finally {
        URL.revokeObjectURL(url);
      }
    }
  } catch {
    // Graceful fallback: keep original blob unchanged
  }

  return blob;
}
