import React from 'react';
import { Repeat, X } from 'lucide-react';
import { useApp } from '../../state/AppContext';
import { formatTime } from '../../utils/format';

export const ABLoopControls: React.FC = () => {
  const { player, setPointA, setPointB, toggleABLoop, clearABLoop } = useApp();
  const { pointA, pointB, enabled } = player.abLoop;
  const hasTrack = Boolean(player.currentTrackId);
  const canToggle = pointA !== null && pointB !== null && pointB > pointA;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8E8E98] mr-1">
        A-B Loop
      </span>

      <button
        type="button"
        disabled={!hasTrack}
        onClick={setPointA}
        className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
          pointA !== null
            ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
            : 'bg-white/5 border-white/10 text-[#F5F5F7] hover:bg-white/10'
        }`}
      >
        {pointA !== null ? `A: ${formatTime(pointA)}` : 'Set A'}
      </button>

      <button
        type="button"
        disabled={!hasTrack || pointA === null}
        onClick={setPointB}
        className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
          pointB !== null
            ? 'bg-amber-500/15 border-amber-400/40 text-amber-300'
            : 'bg-white/5 border-white/10 text-[#F5F5F7] hover:bg-white/10'
        }`}
      >
        {pointB !== null ? `B: ${formatTime(pointB)}` : 'Set B'}
      </button>

      <button
        type="button"
        disabled={!canToggle}
        onClick={toggleABLoop}
        aria-label="Toggle A-B loop"
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
          enabled
            ? 'bg-[var(--accent)]/20 border-[var(--accent)]/60 text-white'
            : 'bg-white/5 border-white/10 text-[#8E8E98] hover:text-white'
        }`}
      >
        <Repeat size={13} />
        {enabled ? 'Active' : 'Loop'}
      </button>

      {(pointA !== null || pointB !== null) && (
        <button
          type="button"
          onClick={clearABLoop}
          aria-label="Clear A-B loop"
          title="Clear A-B loop"
          className="p-1.5 rounded-lg bg-white/5 border border-white/10 text-[#8E8E98] hover:text-rose-300 hover:border-rose-400/30 transition cursor-pointer"
        >
          <X size={13} />
        </button>
      )}
    </div>
  );
};
