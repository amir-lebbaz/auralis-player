import React, { useCallback, useRef, useState } from 'react';
import { useApp, usePlaybackTime } from '../../state/AppContext';
import { formatTime } from '../../utils/format';

interface SeekBarProps {
  compact?: boolean;
  showTimes?: boolean;
}

export const SeekBar: React.FC<SeekBarProps> = ({ compact = false, showTimes = true }) => {
  const { player, seek } = useApp();
  const currentTime = usePlaybackTime();
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [previewRatio, setPreviewRatio] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const duration = player.duration > 0 ? player.duration : 0;
  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  const { pointA, pointB, enabled } = player.abLoop;
  const aPct = duration > 0 && pointA !== null ? Math.min(100, (pointA / duration) * 100) : null;
  const bPct = duration > 0 && pointB !== null ? Math.min(100, (pointB / duration) * 100) : null;

  const getRatioFromClientX = useCallback((clientX: number) => {
    const el = trackRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  }, []);

  const handleSeekFromClientX = useCallback(
    (clientX: number) => {
      if (duration <= 0) return;
      const ratio = getRatioFromClientX(clientX);
      setPreviewRatio(ratio);
      seek(ratio * duration);
    },
    [duration, getRatioFromClientX, seek]
  );

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (duration <= 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    handleSeekFromClientX(e.clientX);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (duration <= 0) return;
    const ratio = getRatioFromClientX(e.clientX);
    setPreviewRatio(ratio);
    if (isDragging || e.buttons === 1) {
      seek(ratio * duration);
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDragging) {
      setIsDragging(false);
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
    if (e.pointerType === 'touch') {
      setPreviewRatio(null);
    }
  };

  const onPointerLeave = () => {
    if (!isDragging) {
      setPreviewRatio(null);
    }
  };

  const tooltipPct =
    previewRatio !== null ? Math.max(4, Math.min(96, previewRatio * 100)) : null;

  return (
    <div className="w-full select-none">
      <div
        ref={trackRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={onPointerLeave}
        role="slider"
        aria-label="Seek position"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(currentTime)}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') seek(currentTime + 5);
          if (e.key === 'ArrowLeft') seek(currentTime - 5);
        }}
        className={`relative flex items-center cursor-pointer group ${compact ? 'h-4' : 'h-7'}`}
        style={{ touchAction: 'none' }}
      >
        {/* Floating Time Preview Tooltip */}
        {!compact && previewRatio !== null && tooltipPct !== null && duration > 0 && (
          <div
            className="pointer-events-none absolute -top-7 -translate-x-1/2 px-2 py-0.5 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[10px] font-semibold tabular-nums text-[var(--text-primary)] shadow-lg whitespace-nowrap z-20"
            style={{ left: `${tooltipPct}%` }}
          >
            {formatTime(previewRatio * duration)}
          </div>
        )}

        {/* Rail */}
        <div
          className={`relative w-full rounded-full bg-white/12 overflow-visible ${
            compact ? 'h-1' : 'h-1.5 group-hover:h-2 transition-all'
          }`}
        >
          {/* A-B Loop Highlight Region */}
          {aPct !== null && bPct !== null && bPct > aPct && (
            <div
              className={`absolute inset-y-0 rounded-full ${
                enabled ? 'bg-[var(--accent)]/40' : 'bg-white/20'
              }`}
              style={{ left: `${aPct}%`, width: `${bPct - aPct}%` }}
            />
          )}

          {/* Progress Fill */}
          <div
            className="h-full rounded-full bg-[var(--accent)] relative"
            style={{ width: `${progress}%` }}
          >
            {!compact && (
              <span
                className={`absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white shadow-lg transition-transform ${
                  isDragging ? 'scale-125 opacity-100' : 'opacity-90 group-hover:scale-110'
                }`}
                style={{ boxShadow: '0 0 12px rgba(var(--accent-rgb), 0.75)' }}
              />
            )}
          </div>

          {/* A & B Markers */}
          {aPct !== null && (
            <span
              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-1.5 h-3.5 rounded-full bg-emerald-400 shadow"
              style={{ left: `${aPct}%` }}
              title={`Loop A: ${formatTime(pointA!)}`}
            />
          )}
          {bPct !== null && (
            <span
              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-1.5 h-3.5 rounded-full bg-amber-400 shadow"
              style={{ left: `${bPct}%` }}
              title={`Loop B: ${formatTime(pointB!)}`}
            />
          )}
        </div>
      </div>

      {showTimes && (
        <div className="flex items-center justify-between text-[11px] font-medium tabular-nums text-[var(--text-secondary)] mt-1">
          <span>{formatTime(currentTime)}</span>
          <span>{formatTime(duration)}</span>
        </div>
      )}
    </div>
  );
};
