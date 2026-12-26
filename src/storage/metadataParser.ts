import { parseBlob } from 'music-metadata';
import {
  SUPPORTED_EXTENSIONS,
  type AudioFormat,
  type CoverBlobRecord,
  type Track,
} from '../types/library';
import { extractAccentColor, getAccentFromSeed } from '../audio/colorExtractor';
import { generateId } from '../utils/format';
import { compressCoverToWebP } from './coverArt';

export interface ParsedAudioImport {
  track: Track;
  audioBlob: Blob;
  coverRecord: CoverBlobRecord | null;
}

const MIME_BY_EXT: Record<AudioFormat, string> = {
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  flac: 'audio/flac',
  ogg: 'audio/ogg',
  m4a: 'audio/mp4',
  unknown: 'application/octet-stream',
};

export function detectAudioFormat(file: File): AudioFormat {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if ((SUPPORTED_EXTENSIONS as readonly string[]).includes(ext)) {
    return ext as AudioFormat;
  }
  const type = file.type.toLowerCase();
  if (type.includes('mpeg') || type.includes('mp3')) return 'mp3';
  if (type.includes('wav')) return 'wav';
  if (type.includes('flac')) return 'flac';
  if (type.includes('ogg')) return 'ogg';
  if (type.includes('mp4') || type.includes('m4a') || type.includes('aac')) return 'm4a';
  return 'unknown';
}

export function isSupportedAudioFile(file: File): boolean {
  return detectAudioFormat(file) !== 'unknown';
}

function cleanFileNameToTitle(fileName: string): string {
  return fileName
    .replace(/\.[^.]+$/, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function probeDurationWithElement(blob: Blob): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const audio = document.createElement('audio');
    audio.preload = 'metadata';

    const cleanup = () => {
      audio.removeAttribute('src');
      audio.load();
      URL.revokeObjectURL(url);
    };

    const timer = window.setTimeout(() => {
      cleanup();
      resolve(0);
    }, 4500);

    audio.onloadedmetadata = () => {
      window.clearTimeout(timer);
      const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
      cleanup();
      resolve(dur);
    };

    audio.onerror = () => {
      window.clearTimeout(timer);
      cleanup();
      resolve(0);
    };

    audio.src = url;
  });
}

export async function parseAudioFile(file: File): Promise<ParsedAudioImport> {
  const format = detectAudioFormat(file);
  const trackId = generateId();
  const fallbackTitle = cleanFileNameToTitle(file.name) || 'Untitled Track';
  const gradientSeed = `${fallbackTitle}-${format}`;
  const fallbackAccent = getAccentFromSeed(gradientSeed);

  let title = fallbackTitle;
  let artist = 'Unknown Artist';
  let album = 'Local Library';
  let duration = 0;
  let coverRecord: CoverBlobRecord | null = null;
  let accentColor = fallbackAccent;

  try {
    const metadata = await parseBlob(file, { duration: true });
    if (metadata.common.title?.trim()) title = metadata.common.title.trim();
    if (metadata.common.artist?.trim()) artist = metadata.common.artist.trim();
    if (metadata.common.album?.trim()) album = metadata.common.album.trim();
    if (metadata.format.duration && Number.isFinite(metadata.format.duration)) {
      duration = metadata.format.duration;
    }

    const picture = metadata.common.picture?.[0];
    if (picture && picture.data && picture.data.byteLength > 0) {
      const originalMimeType = picture.format || 'image/jpeg';
      const bytes = new Uint8Array(picture.data);
      const rawCoverBlob = new Blob([bytes], { type: originalMimeType });
      accentColor = await extractAccentColor(rawCoverBlob, fallbackAccent);
      const compressedBlob = await compressCoverToWebP(rawCoverBlob, 256, 0.82);
      coverRecord = {
        id: generateId(),
        blob: compressedBlob,
        mimeType: compressedBlob.type || originalMimeType,
        accentColor,
      };
    }
  } catch {
    // Gracefully fall back to filename + HTML5 metadata probe
  }

  if (!duration || duration <= 0) {
    duration = await probeDurationWithElement(file);
  }

  const track: Track = {
    id: trackId,
    title,
    artist,
    album,
    duration,
    mimeType: file.type || MIME_BY_EXT[format],
    fileName: file.name,
    fileSize: file.size,
    format,
    dateAdded: Date.now(),
    coverId: coverRecord ? coverRecord.id : null,
    accentColor,
    gradientSeed,
  };

  return {
    track,
    audioBlob: file,
    coverRecord,
  };
}
