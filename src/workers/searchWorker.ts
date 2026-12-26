import { fuzzyScore, normalizeArabicAndLatin } from '../utils/fuzzySearch';

export interface SearchWorkerTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  fileName: string;
  folderName?: string;
}

export type SearchWorkerRequest =
  | { type: 'INDEX'; tracks: SearchWorkerTrack[] }
  | { type: 'SEARCH'; requestId: number; query: string };

export type SearchWorkerResponse = {
  type: 'RESULTS';
  requestId: number;
  trackIds: string[];
};

interface IndexedTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  fileName: string;
  folderName: string;
  combined: string;
}

let indexedTracks: IndexedTrack[] = [];

self.onmessage = (event: MessageEvent<SearchWorkerRequest>) => {
  const msg = event.data;
  if (!msg || typeof msg !== 'object') return;

  if (msg.type === 'INDEX') {
    indexedTracks = msg.tracks.map((track) => {
      const title = normalizeArabicAndLatin(track.title);
      const artist = normalizeArabicAndLatin(track.artist);
      const album = normalizeArabicAndLatin(track.album);
      const fileName = normalizeArabicAndLatin(track.fileName);
      const folderName = normalizeArabicAndLatin(track.folderName ?? '');
      return {
        id: track.id,
        title,
        artist,
        album,
        fileName,
        folderName,
        combined: `${title} ${artist} ${album} ${fileName} ${folderName}`.trim(),
      };
    });
    return;
  }

  if (msg.type === 'SEARCH') {
    const query = normalizeArabicAndLatin(msg.query);
    if (!query) {
      const response: SearchWorkerResponse = {
        type: 'RESULTS',
        requestId: msg.requestId,
        trackIds: indexedTracks.map((t) => t.id),
      };
      self.postMessage(response);
      return;
    }

    const tokens = query.split(' ').filter(Boolean);
    const scored: Array<{ id: string; score: number }> = [];

    for (const track of indexedTracks) {
      let score = Math.max(
        fuzzyScore(query, track.title) * 1.4,
        fuzzyScore(query, track.artist) * 1.15,
        fuzzyScore(query, track.album) * 0.9,
        fuzzyScore(query, track.fileName) * 0.75,
        track.folderName ? fuzzyScore(query, track.folderName) * 0.6 : 0
      );

      if (score === 0 && tokens.length > 1) {
        let total = 0;
        let allMatched = true;
        for (const token of tokens) {
          const s = fuzzyScore(token, track.combined);
          if (s === 0) {
            allMatched = false;
            break;
          }
          total += s;
        }
        if (allMatched) {
          score = total / tokens.length;
        }
      }

      if (score > 0) {
        scored.push({ id: track.id, score });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    const response: SearchWorkerResponse = {
      type: 'RESULTS',
      requestId: msg.requestId,
      trackIds: scored.map((item) => item.id),
    };
    self.postMessage(response);
  }
};
