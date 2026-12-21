export interface LyricLine {
  timeSec: number | null;
  text: string;
}

export interface ParsedLyrics {
  lines: LyricLine[];
  isSynced: boolean;
  offsetMs: number;
  metadata: {
    title?: string;
    artist?: string;
    album?: string;
  };
}

const TIMESTAMP_REGEX = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
const HEADER_REGEX = /^\[(ti|ar|al|offset):([^\]]*)\]$/i;

/**
 * Parse standard .lrc lyrics supporting:
 *   - [mm:ss.xx] and [mm:ss.xxx]
 *   - Multiple timestamps per line (e.g. repeated chorus)
 *   - Header metadata tags ([ti:], [ar:], [al:], [offset:])
 *   - Graceful plain-text fallback when no timestamps exist
 */
export function parseLrc(rawText: string): ParsedLyrics {
  const metadata: ParsedLyrics['metadata'] = {};
  let offsetMs = 0;
  const timedLines: LyricLine[] = [];
  const plainLines: LyricLine[] = [];

  const rows = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');

  for (const rawRow of rows) {
    const trimmed = rawRow.trim();
    if (!trimmed) continue;

    const headerMatch = trimmed.match(HEADER_REGEX);
    if (headerMatch) {
      const key = headerMatch[1].toLowerCase();
      const val = headerMatch[2].trim();
      if (key === 'ti') metadata.title = val;
      if (key === 'ar') metadata.artist = val;
      if (key === 'al') metadata.album = val;
      if (key === 'offset') {
        const parsed = parseInt(val, 10);
        if (Number.isFinite(parsed)) offsetMs = parsed;
      }
      continue;
    }

    const matches = Array.from(trimmed.matchAll(TIMESTAMP_REGEX));
    if (matches.length > 0) {
      const text = trimmed.replace(TIMESTAMP_REGEX, '').trim();
      if (!text) continue;
      for (const m of matches) {
        const mins = parseInt(m[1], 10);
        const secs = parseInt(m[2], 10);
        const fracRaw = m[3] ?? '0';
        const fracSec = parseInt(fracRaw, 10) / Math.pow(10, fracRaw.length);
        const timeSec = Math.max(0, mins * 60 + secs + fracSec + offsetMs / 1000);
        timedLines.push({ timeSec, text });
      }
    } else {
      plainLines.push({ timeSec: null, text: trimmed });
    }
  }

  if (timedLines.length > 0) {
    timedLines.sort((a, b) => (a.timeSec ?? 0) - (b.timeSec ?? 0));
    return {
      lines: timedLines,
      isSynced: true,
      offsetMs,
      metadata,
    };
  }

  return {
    lines: plainLines,
    isSynced: false,
    offsetMs,
    metadata,
  };
}

/** Return index of the active lyric line for a given playback time, or -1. */
export function findActiveLyricIndex(lines: LyricLine[], currentTimeSec: number): number {
  let active = -1;
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].timeSec;
    if (t !== null && t <= currentTimeSec + 0.15) {
      active = i;
    } else if (t !== null && t > currentTimeSec + 0.15) {
      break;
    }
  }
  return active;
}

/** Normalize a filename stem for auto-matching batch-imported .lrc files to tracks. */
export function normalizeMatchKey(name: string): string {
  return name
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .replace(/[_\-.]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
