/** Curated OLED-friendly accent palettes for tracks without embedded artwork. */
const GRADIENT_PALETTES: Array<[string, string, string]> = [
  ['#00E5FF', '#0A4B5C', '#050C10'],
  ['#00C2FF', '#0E3A5D', '#070B12'],
  ['#FF5C8A', '#5C1A35', '#0D070C'],
  ['#10D9A0', '#0A4A3E', '#060D0B'],
  ['#FF9A3C', '#5C2C0A', '#0D0806'],
  ['#A78BFA', '#3B1D7A', '#08070F'],
  ['#38BDF8', '#14385A', '#060A10'],
  ['#F472B6', '#5A1B47', '#0D070C'],
];

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

export function getPaletteFromSeed(seed: string): [string, string, string] {
  const index = hashString(seed) % GRADIENT_PALETTES.length;
  return GRADIENT_PALETTES[index];
}

export function getAccentFromSeed(seed: string): string {
  return getPaletteFromSeed(seed)[0];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Extract a vivid, OLED-friendly dominant accent color from an artwork Blob
 * using a tiny offscreen canvas (32x32). Falls back cleanly if decoding fails.
 */
export async function extractAccentColor(
  blob: Blob,
  fallbackHex: string
): Promise<string> {
  if (typeof document === 'undefined') return fallbackHex;

  let tempUrl: string | null = null;
  try {
    tempUrl = URL.createObjectURL(blob);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode failed'));
      el.src = tempUrl!;
    });

    const size = 32;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return fallbackHex;

    ctx.drawImage(img, 0, 0, size, size);
    const { data } = ctx.getImageData(0, 0, size, size);

    let bestR = 0;
    let bestG = 0;
    let bestB = 0;
    let weightSum = 0;

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];
      if (a < 180) continue;

      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const saturation = max === 0 ? 0 : (max - min) / max;
      const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

      // Ignore near-black and near-white pixels so OLED accent stays vibrant
      if (luminance < 0.12 || luminance > 0.9) continue;

      const weight = 0.25 + saturation * 2.2;
      bestR += r * weight;
      bestG += g * weight;
      bestB += b * weight;
      weightSum += weight;
    }

    if (weightSum < 1) return fallbackHex;

    let r = bestR / weightSum;
    let g = bestG / weightSum;
    let b = bestB / weightSum;

    // Slightly lift very dark extracted colors for legibility on #050507
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    if (lum < 0.42) {
      const lift = 0.52 / Math.max(lum, 0.12);
      r = Math.min(255, r * lift);
      g = Math.min(255, g * lift);
      b = Math.min(255, b * lift);
    }

    return rgbToHex(r, g, b);
  } catch {
    return fallbackHex;
  } finally {
    if (tempUrl) {
      URL.revokeObjectURL(tempUrl);
    }
  }
}
