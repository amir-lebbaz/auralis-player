export interface SearchableTrack {
  title: string;
  artist: string;
  album: string;
  fileName: string;
  folderName?: string;
}

const ARABIC_DIACRITICS_RE = /[\u064B-\u065F\u0670]/g;
const ARABIC_TATWEEL_RE = /\u0640/g;
const ARABIC_ALEF_RE = /[أإآٱ]/g;

/**
 * Normalizes Arabic and Latin text for resilient fuzzy matching:
 * - أ/إ/آ/ٱ -> ا
 * - ة -> ه
 * - ى -> ي
 * - strips tashkeel (U+064B..U+065F, U+0670) and tatweel (U+0640)
 * - lowercases and collapses whitespace
 */
export function normalizeArabicAndLatin(text: string): string {
  if (!text) return '';
  return text
    .normalize('NFKC')
    .replace(ARABIC_DIACRITICS_RE, '')
    .replace(ARABIC_TATWEEL_RE, '')
    .replace(ARABIC_ALEF_RE, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Computes a fast fuzzy relevance score (> 0 means match, 0 means no match).
 * Prioritizes exact match > prefix > word boundary > substring > ordered subsequence.
 */
export function fuzzyScore(query: string, target: string): number {
  const q = normalizeArabicAndLatin(query);
  const t = normalizeArabicAndLatin(target);
  if (!q || !t) return 0;

  if (t === q) return 1000;
  if (t.startsWith(q)) return 800 + (q.length / t.length) * 100;

  const subIdx = t.indexOf(q);
  if (subIdx !== -1) {
    const isWordStart = subIdx === 0 || t[subIdx - 1] === ' ' || t[subIdx - 1] === '-' || t[subIdx - 1] === '_';
    const base = isWordStart ? 650 : 450;
    return base + (q.length / t.length) * 100 - Math.min(subIdx, 100) * 0.5;
  }

  // Ordered subsequence match
  let qi = 0;
  let ti = 0;
  let streak = 0;
  let maxStreak = 0;
  let firstMatch = -1;

  while (qi < q.length && ti < t.length) {
    if (q[qi] === t[ti]) {
      if (firstMatch === -1) firstMatch = ti;
      qi += 1;
      streak += 1;
      if (streak > maxStreak) maxStreak = streak;
    } else {
      streak = 0;
    }
    ti += 1;
  }

  if (qi < q.length) return 0;

  const density = q.length / Math.max(1, ti - firstMatch);
  return 100 + density * 150 + maxStreak * 18 - Math.min(firstMatch, 60) * 0.5;
}

export function scoreTrackFields(query: string, track: SearchableTrack): number {
  const q = normalizeArabicAndLatin(query);
  if (!q) return 1;

  const titleScore = fuzzyScore(q, track.title) * 1.4;
  const artistScore = fuzzyScore(q, track.artist) * 1.15;
  const albumScore = fuzzyScore(q, track.album) * 0.9;
  const fileScore = fuzzyScore(q, track.fileName) * 0.75;
  const folderScore = track.folderName ? fuzzyScore(q, track.folderName) * 0.6 : 0;

  const best = Math.max(titleScore, artistScore, albumScore, fileScore, folderScore);
  if (best > 0) return best;

  // Allow multi-word queries spanning across fields (e.g. "artist title")
  const tokens = q.split(' ').filter(Boolean);
  if (tokens.length > 1) {
    const combined = `${track.title} ${track.artist} ${track.album} ${track.fileName} ${track.folderName ?? ''}`;
    let total = 0;
    for (const token of tokens) {
      const s = fuzzyScore(token, combined);
      if (s === 0) return 0;
      total += s;
    }
    return total / tokens.length;
  }

  return 0;
}

export function fuzzyFilterTracks<T extends SearchableTrack>(tracks: T[], query: string): T[] {
  const q = normalizeArabicAndLatin(query);
  if (!q) return tracks;

  const scored: Array<{ track: T; score: number }> = [];
  for (const track of tracks) {
    const score = scoreTrackFields(q, track);
    if (score > 0) {
      scored.push({ track, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.map((entry) => entry.track);
}
