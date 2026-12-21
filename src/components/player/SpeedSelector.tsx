import React from 'react';
import { Gauge } from 'lucide-react';
import { useApp } from '../../state/AppContext';

const SPEED_PRESETS = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0];

interface SpeedSelectorProps {
  compact?: boolean;
}

export const SpeedSelector: React.FC<SpeedSelectorProps> = ({ compact = false }) => {
  const { player, setPlaybackRate } = useApp();

  if (compact) {
    return (
      <select
        value={player.playbackRate}
        onChange={(e) => setPlaybackRate(Number(e.target.value))}
        aria-label="Playback speed"
        className="bg-[#15151B] border border-white/10 rounded-lg px-2 py-1 text-xs font-medium text-[#F5F5F7] tabular-nums focus:outline-none focus:border-[var(--accent)] cursor-pointer"
      >
        {SPEED_PRESETS.map((rate) => (
          <option key={rate} value={rate}>
            {rate.toFixed(rate % 1 === 0 ? 1 : 2).replace(/\.?0+$/, '')}x
          </option>
        ))}
        {!SPEED_PRESETS.includes(player.playbackRate) && (
          <option value={player.playbackRate}>{player.playbackRate.toFixed(2)}x</option>
        )}
      </select>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#8E8E98]">
          <Gauge size={13} />
          <span>Speed</span>
        </div>
        <span className="text-xs font-semibold tabular-nums text-white">
          {player.playbackRate.toFixed(2)}x
        </span>
      </div>

      <input
        type="range"
        min={0.5}
        max={2.0}
        step={0.05}
        value={player.playbackRate}
        onChange={(e) => setPlaybackRate(Number(e.target.value))}
        aria-label="Playback speed slider"
        className="oled-slider w-full"
      />

      <div className="flex flex-wrap gap-1.5">
        {SPEED_PRESETS.map((rate) => {
          const active = Math.abs(player.playbackRate - rate) < 0.01;
          return (
            <button
              key={rate}
              type="button"
              onClick={() => setPlaybackRate(rate)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium tabular-nums border transition cursor-pointer ${
                active
                  ? 'bg-[var(--accent)]/20 border-[var(--accent)]/60 text-white'
                  : 'bg-white/4 border-white/8 text-[#8E8E98] hover:text-white hover:bg-white/8'
              }`}
            >
              {rate}x
            </button>
          );
        })}
      </div>
    </div>
  );
};
