import React, { useCallback, useRef } from 'react';
import { useApp } from '../../state/AppContext';
import { formatTime } from '../../utils/format';

interface SeekBarProps {
  compact?: boolean;
  showTimes?: boolean;
}

export const SeekBar: React.FC<SeekBarProps> = ({ compact = false, showTimes = true }) => {
  const { player, seek } = useApp();
  const trackRef = useRef<HTMLDivElement | null>(null);

  const duration = player.duration > 0 ? player.duration : 0;
  const progress = duration > 0 ? Math.min(100, (player.currentTime / duration) * 100) : 0;

  const { pointA, pointB, enabled } = player.abLoop;
  const aPct = duration > 0 && pointA !== null ? Math.min(100, (pointA / duration) * 100) : null;
  const bPct = duration > 0 && pointB !== null ? Math.min(100, (pointB / duration) * 100) : null;

  const handleSeekFromClientX = useCallback(
    (clientX: number) => {
      const el = trackRef.current;
      if (!el || duration <= 0) return;
      const rect = el.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      seek(ratio * duration);
    },
    [duration, seek]
  );

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (duration <= 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    handleSeekFromClientX(e.clientX);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.buttons !== 1 || duration <= 0) return;
    handleSeekFromClientX(e.clientX);
  };

  return (
    <div className="w-full select-none">
      <div
        ref={trackRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        role="slider"
        aria-label="Seek position"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(player.currentTime)}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') seek(player.currentTime + 5);
          if (e.key === 'ArrowLeft') seek(player.currentTime - 5);
        }}
        className={`relative flex items-center cursor-pointer group ${compact ? 'h-3' : 'h-6'}`}
      >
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
                className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white shadow-lg opacity-90 group-hover:scale-110 transition-transform"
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
        <div className="flex items-center justify-between text-[11px] font-medium tabular-nums text-[#8E8E98] mt-1">
          <span>{formatTime(player.currentTime)}</span>
          <span>{formatTime(duration)}</span>
        </div>
      )}
    </div>
  );
};
