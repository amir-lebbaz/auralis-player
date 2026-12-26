import { describe, expect, it } from 'vitest';
import {
  fuzzyFilterTracks,
  fuzzyScore,
  normalizeArabicAndLatin,
  type SearchableTrack,
} from '../utils/fuzzySearch';

describe('normalizeArabicAndLatin', () => {
  it('normalizes Alef variants (أ/إ/آ/ٱ) to ا', () => {
    expect(normalizeArabicAndLatin('أحمد إبراهيم آمال ٱلله')).toBe('احمد ابراهيم امال الله');
  });

  it('normalizes ta marbuta (ة) to ه and alef maqsura (ى) to ي', () => {
    expect(normalizeArabicAndLatin('أغنية جميلة على هدى')).toBe('اغنيه جميله علي هدي');
  });

  it('strips Arabic tashkeel (diacritics) and tatweel', () => {
    expect(normalizeArabicAndLatin('مُـحَـمَّـدٌ يَـقْـرَأُ')).toBe('محمد يقرا');
  });

  it('lowercases Latin text and collapses whitespace', () => {
    expect(normalizeArabicAndLatin('  Hello   WORLD \t Mix ')).toBe('hello world mix');
    expect(normalizeArabicAndLatin('')).toBe('');
  });
});

describe('fuzzyScore', () => {
  it('ranks exact > prefix > word boundary > substring > subsequence > no match', () => {
    const exact = fuzzyScore('echo', 'echo');
    const prefix = fuzzyScore('echo', 'echoes of night');
    const wordStart = fuzzyScore('echo', 'the echo chamber');
    const substring = fuzzyScore('echo', 'reechoed');
    const subsequence = fuzzyScore('echo', 'e_c_h_o');
    const miss = fuzzyScore('xyz', 'midnight drive');

    expect(exact).toBe(1000);
    expect(exact).toBeGreaterThan(prefix);
    expect(prefix).toBeGreaterThan(wordStart);
    expect(wordStart).toBeGreaterThan(substring);
    expect(substring).toBeGreaterThan(subsequence);
    expect(subsequence).toBeGreaterThan(0);
    expect(miss).toBe(0);
  });

  it('matches Arabic queries across diacritics and letter variants', () => {
    expect(fuzzyScore('أغنية الليل', 'اغنيه الليل')).toBe(1000);
    expect(fuzzyScore('احمد', 'أَحْمَد')).toBe(1000);
    expect(fuzzyScore('علي', 'على')).toBe(1000);
  });

  it('returns 0 for empty query or empty target', () => {
    expect(fuzzyScore('', 'hello')).toBe(0);
    expect(fuzzyScore('hello', '')).toBe(0);
  });
});

describe('fuzzyFilterTracks', () => {
  const sampleTracks: SearchableTrack[] = [
    {
      title: 'Midnight Echo',
      artist: 'Nova Pulse',
      album: 'Neon Horizons',
      fileName: '01_midnight_echo.mp3',
      folderName: 'Synthwave',
    },
    {
      title: 'أَغْنِيَةُ المَسَاءِ',
      artist: 'فيروز',
      album: 'كلاسيكيات',
      fileName: 'masaa.flac',
      folderName: 'Arabic Classics',
    },
    {
      title: 'Desert Wind',
      artist: 'Omar Khaled',
      album: 'Mirage',
      fileName: 'desert_wind.wav',
    },
  ];

  it('returns all tracks unchanged when query is empty or whitespace', () => {
    expect(fuzzyFilterTracks(sampleTracks, '')).toEqual(sampleTracks);
    expect(fuzzyFilterTracks(sampleTracks, '   ')).toEqual(sampleTracks);
  });

  it('filters and ranks English queries including multi-word cross-field search', () => {
    const byTitle = fuzzyFilterTracks(sampleTracks, 'midnight');
    expect(byTitle).toHaveLength(1);
    expect(byTitle[0].title).toBe('Midnight Echo');

    const crossField = fuzzyFilterTracks(sampleTracks, 'omar mirage');
    expect(crossField).toHaveLength(1);
    expect(crossField[0].title).toBe('Desert Wind');
  });

  it('filters Arabic tracks ignoring tashkeel, alef variants, and ta marbuta', () => {
    const byNormalizedTitle = fuzzyFilterTracks(sampleTracks, 'اغنيه المساء');
    expect(byNormalizedTitle).toHaveLength(1);
    expect(byNormalizedTitle[0].artist).toBe('فيروز');

    const byArtist = fuzzyFilterTracks(sampleTracks, 'فيروز');
    expect(byArtist).toHaveLength(1);
    expect(byArtist[0].fileName).toBe('masaa.flac');
  });
});
