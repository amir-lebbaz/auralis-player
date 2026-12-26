import { describe, expect, it } from 'vitest';
import {
  findActiveLyricIndex,
  normalizeMatchKey,
  parseLrc,
  type LyricLine,
} from '../lyrics/lrcParser';

describe('parseLrc', () => {
  it('parses standard [mm:ss.xx] timestamps in order', () => {
    const raw = `[00:05.50]First line
[00:12.25]Second line
[01:02.00]Third line`;
    const result = parseLrc(raw);

    expect(result.isSynced).toBe(true);
    expect(result.offsetMs).toBe(0);
    expect(result.lines).toHaveLength(3);
    expect(result.lines[0]).toEqual({ timeSec: 5.5, text: 'First line' });
    expect(result.lines[1]).toEqual({ timeSec: 12.25, text: 'Second line' });
    expect(result.lines[2]).toEqual({ timeSec: 62, text: 'Third line' });
  });

  it('parses [mm:ss.xxx] millisecond timestamps', () => {
    const raw = `[00:01.250]Alpha
[00:03.005]Beta`;
    const result = parseLrc(raw);

    expect(result.isSynced).toBe(true);
    expect(result.lines[0].timeSec).toBeCloseTo(1.25, 3);
    expect(result.lines[0].text).toBe('Alpha');
    expect(result.lines[1].timeSec).toBeCloseTo(3.005, 3);
    expect(result.lines[1].text).toBe('Beta');
  });

  it('expands multi-timestamp chorus lines and sorts chronologically', () => {
    const raw = `[00:10.00]Verse 1
[00:20.00][01:00.00][01:40.00]Repeated chorus
[00:40.00]Verse 2`;
    const result = parseLrc(raw);

    expect(result.isSynced).toBe(true);
    expect(result.lines.map((l) => l.timeSec)).toEqual([10, 20, 40, 60, 100]);
    expect(result.lines[1].text).toBe('Repeated chorus');
    expect(result.lines[3].text).toBe('Repeated chorus');
    expect(result.lines[4].text).toBe('Repeated chorus');
  });

  it('parses header metadata tags [ti:], [ar:], [al:], and [offset:]', () => {
    const raw = `[ti:Midnight Drive]
[ar:Auralis Band]
[al:Echoes]
[offset:500]
[00:02.00]Starting now
[00:05.00]Keep going`;
    const result = parseLrc(raw);

    expect(result.metadata).toEqual({
      title: 'Midnight Drive',
      artist: 'Auralis Band',
      album: 'Echoes',
    });
    expect(result.offsetMs).toBe(500);
    expect(result.lines[0].timeSec).toBeCloseTo(2.5, 3);
    expect(result.lines[1].timeSec).toBeCloseTo(5.5, 3);
  });

  it('clamps negative adjusted times to 0 when offset is negative', () => {
    const raw = `[offset:-5000]
[00:02.00]Clamped line`;
    const result = parseLrc(raw);

    expect(result.offsetMs).toBe(-5000);
    expect(result.lines[0].timeSec).toBe(0);
  });

  it('handles Arabic/RTL lyrics accurately and preserves text', () => {
    const raw = `[ti:أغنية المساء]
[ar:فيروز]
[00:04.20]يا ليل يا عين على السهر
[00:09.80]والقمر ضاوي فوق الشجر`;
    const result = parseLrc(raw);

    expect(result.isSynced).toBe(true);
    expect(result.metadata.title).toBe('أغنية المساء');
    expect(result.metadata.artist).toBe('فيروز');
    expect(result.lines).toHaveLength(2);
    expect(result.lines[0].text).toBe('يا ليل يا عين على السهر');
    expect(result.lines[1].text).toBe('والقمر ضاوي فوق الشجر');
  });

  it('falls back to plain-text mode when no timestamps are present', () => {
    const raw = `Line one\r\n\r\nLine two\rLine three`;
    const result = parseLrc(raw);

    expect(result.isSynced).toBe(false);
    expect(result.lines).toEqual([
      { timeSec: null, text: 'Line one' },
      { timeSec: null, text: 'Line two' },
      { timeSec: null, text: 'Line three' },
    ]);
  });

  it('skips empty timestamp-only lines', () => {
    const raw = `[00:01.00]
[00:05.00]   
[00:10.00]Valid line`;
    const result = parseLrc(raw);

    expect(result.lines).toEqual([{ timeSec: 10, text: 'Valid line' }]);
  });
});

describe('findActiveLyricIndex', () => {
  const lines: LyricLine[] = [
    { timeSec: 2, text: 'Line 1' },
    { timeSec: 6, text: 'Line 2' },
    { timeSec: 10, text: 'Line 3' },
  ];

  it('returns -1 before the first lyric line', () => {
    expect(findActiveLyricIndex(lines, 0)).toBe(-1);
    expect(findActiveLyricIndex(lines, 1.8)).toBe(-1);
  });

  it('applies the 0.15s look-ahead lead tolerance', () => {
    expect(findActiveLyricIndex(lines, 1.85)).toBe(0);
    expect(findActiveLyricIndex(lines, 5.86)).toBe(1);
  });

  it('returns the last line after playback passes its timestamp', () => {
    expect(findActiveLyricIndex(lines, 9.9)).toBe(2);
    expect(findActiveLyricIndex(lines, 99)).toBe(2);
  });

  it('returns -1 for unsynced plain lines', () => {
    expect(findActiveLyricIndex([{ timeSec: null, text: 'Plain' }], 10)).toBe(-1);
  });
});

describe('normalizeMatchKey', () => {
  it('strips file extensions, lowercases, and normalizes separators', () => {
    expect(normalizeMatchKey('01_Midnight-Drive.v2.lrc')).toBe('01 midnight drive v2');
    expect(normalizeMatchKey('Artist - Song   Name.mp3')).toBe('artist song name');
    expect(normalizeMatchKey('  My_Track..Name.FLAC ')).toBe('my track name');
  });
});
