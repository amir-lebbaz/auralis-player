import React, { useEffect, useState } from 'react';
import { AlertTriangle, Download, X } from 'lucide-react';
import { useApp } from '../../state/AppContext';
import { useStudio } from '../../state/StudioContext';
import { getAudioBlob } from '../../storage';
import { exportTrackWithFX } from '../../audio/exporter';
import { formatTime } from '../../utils/format';

export const ExportModal: React.FC = () => {
  const { currentTrack, player, notify } = useApp();
  const { exportModalOpen, setExportModalOpen, dsp, ambient } = useStudio();

  const [rangeMode, setRangeMode] = useState<'full' | 'ab' | 'custom'>('full');
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(30);
  const [includeAmbient, setIncludeAmbient] = useState(false);
  const [rendering, setRendering] = useState(false);
  const [progress, setProgress] = useState<{ pct: number; label: string } | null>(null);

  const hasAB =
    player.abLoop.pointA !== null &&
    player.abLoop.pointB !== null &&
    player.abLoop.pointB > player.abLoop.pointA;

  useEffect(() => {
    if (exportModalOpen && currentTrack) {
      setStartSec(0);
      setEndSec(Math.max(1, Math.round(player.duration || currentTrack.duration || 30)));
      setRangeMode(hasAB ? 'ab' : 'full');
    }
  }, [exportModalOpen, currentTrack, player.duration, hasAB]);

  if (!exportModalOpen) return null;

  const duration = player.duration || currentTrack?.duration || 0;

  const handleExport = async () => {
    if (!currentTrack) {
      notify('Load a track first to export an FX clip.', 'error');
      return;
    }
    const blob = await getAudioBlob(currentTrack.id);
    if (!blob) {
      notify('Track audio blob not found in IndexedDB.', 'error');
      return;
    }

    const s =
      rangeMode === 'ab' && hasAB
        ? player.abLoop.pointA!
        : rangeMode === 'custom'
        ? startSec
        : 0;
    const e =
      rangeMode === 'ab' && hasAB
        ? player.abLoop.pointB!
        : rangeMode === 'custom'
        ? endSec
        : duration;

    setRendering(true);
    try {
      const result = await exportTrackWithFX({
        audioBlob: blob,
        trackTitle: currentTrack.title,
        startSec: s,
        endSec: e,
        dsp,
        ambient,
        includeAmbient,
        onProgress: (pct, label) => setProgress({ pct, label }),
      });

      const url = URL.createObjectURL(result.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = result.fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);

      notify(`Exported ${result.fileName}`, 'success');
      setExportModalOpen(false);
    } catch (err) {
      console.error('Export failed:', err);
      notify('Offline FX export failed. Try a shorter clip.', 'error');
    } finally {
      setRendering(false);
      setProgress(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={() => !rendering && setExportModalOpen(false)}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#0E0E12] border border-white/12 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Export FX Clip"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/8">
          <div>
            <h3 className="text-sm font-bold text-white">Offline FX Clip Exporter (.wav)</h3>
            <p className="text-[11px] text-[#8E8E98] mt-0.5 truncate max-w-[260px]">
              {currentTrack ? currentTrack.title : 'No active track'}
            </p>
          </div>
          <button
            type="button"
            disabled={rendering}
            onClick={() => setExportModalOpen(false)}
            className="p-1.5 rounded-lg text-[#8E8E98] hover:text-white cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Range Selector */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setRangeMode('full')}
              className={`py-2 rounded-xl text-xs font-medium border cursor-pointer ${
                rangeMode === 'full'
                  ? 'bg-[var(--accent)]/20 border-[var(--accent)]/60 text-white'
                  : 'bg-white/5 border-white/8 text-[#8E8E98]'
              }`}
            >
              Full Track
            </button>
            <button
              type="button"
              disabled={!hasAB}
              onClick={() => setRangeMode('ab')}
              className={`py-2 rounded-xl text-xs font-medium border disabled:opacity-35 cursor-pointer ${
                rangeMode === 'ab'
                  ? 'bg-[var(--accent)]/20 border-[var(--accent)]/60 text-white'
                  : 'bg-white/5 border-white/8 text-[#8E8E98]'
              }`}
            >
              A-B Loop
            </button>
            <button
              type="button"
              onClick={() => setRangeMode('custom')}
              className={`py-2 rounded-xl text-xs font-medium border cursor-pointer ${
                rangeMode === 'custom'
                  ? 'bg-[var(--accent)]/20 border-[var(--accent)]/60 text-white'
                  : 'bg-white/5 border-white/8 text-[#8E8E98]'
              }`}
            >
              Custom
            </button>
          </div>

          {rangeMode === 'ab' && hasAB && (
            <div className="text-xs text-[#8E8E98]">
              Range: <span className="text-white tabular-nums">{formatTime(player.abLoop.pointA!)}</span> →{' '}
              <span className="text-white tabular-nums">{formatTime(player.abLoop.pointB!)}</span>
            </div>
          )}

          {rangeMode === 'custom' && (
            <div className="grid grid-cols-2 gap-3">
              <label className="text-[11px] text-[#8E8E98] space-y-1">
                <span>Start (sec)</span>
                <input
                  type="number"
                  min={0}
                  max={Math.max(0, endSec - 1)}
                  value={startSec}
                  onChange={(e) => setStartSec(Number(e.target.value))}
                  className="w-full h-9 px-3 rounded-lg bg-[#050507] border border-white/10 text-xs text-white"
                />
              </label>
              <label className="text-[11px] text-[#8E8E98] space-y-1">
                <span>End (sec)</span>
                <input
                  type="number"
                  min={startSec + 1}
                  max={Math.max(1, Math.ceil(duration))}
                  value={endSec}
                  onChange={(e) => setEndSec(Number(e.target.value))}
                  className="w-full h-9 px-3 rounded-lg bg-[#050507] border border-white/10 text-xs text-white"
                />
              </label>
            </div>
          )}

          {/* Include Ambient Toggle */}
          <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white/[0.03] border border-white/8 cursor-pointer">
            <span className="text-xs text-white">Mix in active Ambient Mixer layers</span>
            <input
              type="checkbox"
              checked={includeAmbient}
              onChange={(e) => setIncludeAmbient(e.target.checked)}
              className="accent-[var(--accent)] w-4 h-4"
            />
          </label>

          {/* Preserve Pitch transparency note */}
          {!dsp.masterBypass && dsp.preservePitch && Math.abs(dsp.playbackRate - 1.0) > 0.01 && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-500/12 border border-amber-400/30 text-[11px] text-amber-200">
              <AlertTriangle size={14} className="shrink-0 mt-0.5 text-amber-300" />
              <span>
                Offline <code className="text-white">OfflineAudioContext</code> links playback speed and pitch naturally (ideal for Slowed+Reverb & Nightcore). <strong>Preserve Pitch</strong> is not applied during offline WAV export.
              </span>
            </div>
          )}

          {progress && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-[11px] text-[#8E8E98]">
                <span>{progress.label}</span>
                <span className="tabular-nums text-white">{progress.pct}%</span>
              </div>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-[var(--accent)] transition-[width] duration-200"
                  style={{ width: `${progress.pct}%` }}
                />
              </div>
            </div>
          )}

          <button
            type="button"
            disabled={!currentTrack || rendering}
            onClick={() => void handleExport()}
            className="w-full h-10 rounded-xl bg-white text-[#050507] text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer"
          >
            <Download size={15} />
            <span>{rendering ? 'Rendering WAV...' : 'Render & Download .wav'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
