import { getPaletteFromSeed } from '../audio/colorExtractor';

export function buildCoverGradientStyle(seed: string): string {
  const [accent, mid, deep] = getPaletteFromSeed(seed);
  return `radial-gradient(circle at 22% 18%, ${accent}cc 0%, transparent 56%), linear-gradient(145deg, ${mid} 0%, ${deep} 100%)`;
}
