import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Edit3, FileText, Trash2, Upload } from 'lucide-react';
import { useApp, usePlaybackTime } from '../../state/AppContext';
import {
  deleteLyrics,
  findActiveLyricIndex,
  getLyrics,
  normalizeMatchKey,
  parseLrc,
  saveLyrics,
} from '../../lyrics';
import { BidiText } from '../common/BidiText';

export const LyricsOverlay: React.FC = () => {
  const { currentTrack, tracks, seek, notify } = useApp();
  const currentTime = usePlaybackTime();
  const [rawText, setRawText] = useState<string>('');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const activeLineRef = useRef<HTMLButtonElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const batchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let alive = true;
    if (!currentTrack) {
      setRawText('');
      return;
    }
    void getLyrics(currentTrack.id).then((rec) => {
      if (alive) setRawText(rec?.rawText ?? '');
    });
    return () => {
      alive = false;
    };
  }, [currentTrack]);

  const parsed = useMemo(() => parseLrc(rawText), [rawText]);
  const activeIdx = useMemo(
    () => (parsed.isSynced ? findActiveLyricIndex(parsed.lines, currentTime) : -1),
    [parsed.isSynced, parsed.lines, currentTime]
  );

  useEffect(() => {
    if (activeLineRef.current && parsed.isSynced) {
      activeLineRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeIdx, parsed.isSynced]);

  const handleSaveDraft = async () => {
    if (!currentTrack) return;
    await saveLyrics(currentTrack.id, draft);
    setRawText(draft);
    setEditing(false);
    notify('Lyrics saved locally', 'success');
  };

  const handleSingleFile = async (file: File) => {
    if (!currentTrack) return;
    const text = await file.text();
    await saveLyrics(currentTrack.id, text);
    setRawText(text);
    notify(`Attached lyrics from ${file.name}`, 'success');
  };

  const handleBatchFiles = async (files: FileList) => {
    const map = new Map(tracks.map((t) => [normalizeMatchKey(t.fileName), t]));
    const titleMap = new Map(tracks.map((t) => [normalizeMatchKey(t.title), t]));
    let matched = 0;

    for (const file of Array.from(files)) {
      const key = normalizeMatchKey(file.name);
      const target = map.get(key) ?? titleMap.get(key);
      if (target) {
        const text = await file.text();
        await saveLyrics(target.id, text);
        if (currentTrack?.id === target.id) setRawText(text);
        matched++;
      }
    }
    notify(`Matched ${matched} of ${files.length} .lrc files to library tracks`, matched > 0 ? 'success' : 'info');
  };

  const handleDelete = async () => {
    if (!currentTrack) return;
    await deleteLyrics(currentTrack.id);
    setRawText('');
    notify('Lyrics removed', 'info');
  };

  return (
    <div className="flex flex-col h-full min-h-[300px] max-h-[60vh] lg:max-h-[420px] rounded-2xl bg-[#0E0E12]/80 border border-white/8 overflow-hidden">
      {/* Toolbar */}
      <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-white/8 shrink-0 flex-wrap">
        <div className="flex items-center gap-2 text-xs font-semibold text-white">
          <FileText size={14} className="text-[var(--accent)]" />
          <span>{parsed.isSynced ? 'Synced LRC Lyrics' : 'Lyrics'}</span>
        </div>

        <div className="flex items-center gap-1.5">
          <input
            ref={fileRef}
            type="file"
            accept=".lrc,.txt,text/plain"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.[0]) void handleSingleFile(e.target.files[0]);
              e.target.value = '';
            }}
          />
          <input
            ref={batchRef}
            type="file"
            accept=".lrc,text/plain"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) void handleBatchFiles(e.target.files);
              e.target.value = '';
            }}
          />

          <button
            type="button"
            disabled={!currentTrack}
            onClick={() => fileRef.current?.click()}
            className="px-2.5 py-1 rounded-lg bg-white/6 hover:bg-white/12 text-[11px] font-medium text-white disabled:opacity-40 cursor-pointer flex items-center gap-1"
          >
            <Upload size={11} />
            <span>.lrc</span>
          </button>

          <button
            type="button"
            onClick={() => batchRef.current?.click()}
            className="px-2.5 py-1 rounded-lg bg-white/6 hover:bg-white/12 text-[11px] font-medium text-[#8E8E98] hover:text-white cursor-pointer"
            title="Auto-match multiple .lrc files to library tracks by filename"
          >
            Batch
          </button>

          <button
            type="button"
            disabled={!currentTrack}
            onClick={() => {
              setDraft(rawText);
              setEditing((v) => !v);
            }}
            className="p-1.5 rounded-lg bg-white/6 hover:bg-white/12 text-white disabled:opacity-40 cursor-pointer"
            aria-label="Edit lyrics"
          >
            <Edit3 size={12} />
          </button>

          {rawText && (
            <button
              type="button"
              onClick={() => void handleDelete()}
              className="p-1.5 rounded-lg bg-white/6 hover:bg-rose-500/15 text-[#8E8E98] hover:text-rose-300 cursor-pointer"
              aria-label="Delete lyrics"
            >
              <Trash2 size={12} />
            </button>
          )}
        </div>
      </div>

      {/* Inline Editor */}
      {editing ? (
        <div className="flex-1 flex flex-col p-3 gap-2.5">
          <textarea
            dir="auto"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="[00:12.50] Paste synced .lrc or plain lyrics here (English / العربية)..."
            className="flex-1 min-h-[180px] w-full p-3 rounded-xl bg-[#050507] border border-white/12 text-xs text-white font-mono leading-relaxed focus:outline-none focus:border-[var(--accent)]/60 bidi-text resize-none"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="px-3 py-1.5 rounded-lg text-xs text-[#8E8E98] hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleSaveDraft()}
              className="px-4 py-1.5 rounded-lg bg-[var(--accent)] text-[#050507] text-xs font-semibold cursor-pointer"
            >
              Save Lyrics
            </button>
          </div>
        </div>
      ) : parsed.lines.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-[#5C5C66]">
          <FileText size={32} className="mb-2.5 opacity-60" />
          <p className="text-sm font-medium text-[#8E8E98]">No lyrics attached yet</p>
          <p className="text-xs mt-1 max-w-xs">
            Import a local <code className="text-white/70">.lrc</code> file or click the edit icon to paste synced or plain lyrics.
          </p>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto oled-scroll px-5 py-10 space-y-4">
          {parsed.lines.map((line, idx) => {
            const isActive = parsed.isSynced && idx === activeIdx;
            const isPast = parsed.isSynced && activeIdx > idx;
            return (
              <button
                key={`${idx}-${line.timeSec ?? 'p'}`}
                ref={isActive ? activeLineRef : null}
                type="button"
                disabled={line.timeSec === null}
                onClick={() => {
                  if (line.timeSec !== null) seek(line.timeSec);
                }}
                className={`block w-full text-center transition-all duration-300 ${
                  line.timeSec !== null ? 'cursor-pointer' : 'cursor-default'
                } ${
                  isActive
                    ? 'text-xl sm:text-2xl font-bold text-white scale-[1.03]'
                    : isPast
                    ? 'text-sm sm:text-base text-white/35 hover:text-white/60'
                    : 'text-sm sm:text-base text-white/55 hover:text-white/85'
                }`}
                style={
                  isActive
                    ? {
                        color: '#ffffff',
                        textShadow: '0 0 22px rgba(var(--accent-rgb), 0.9)',
                      }
                    : undefined
                }
              >
                <BidiText as="span" className="leading-relaxed">
                  {line.text}
                </BidiText>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
