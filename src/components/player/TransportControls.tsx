import React from 'react';
import {
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import { useApp } from '../../state/AppContext';

interface TransportControlsProps {
  size?: 'compact' | 'large';
}

export const TransportControls: React.FC<TransportControlsProps> = ({ size = 'compact' }) => {
  const {
    player,
    togglePlay,
    playNext,
    playPrevious,
    cycleRepeatMode,
    toggleShuffle,
  } = useApp();

  const isLarge = size === 'large';

  return (
    <div className={`flex items-center justify-center ${isLarge ? 'gap-5 sm:gap-7' : 'gap-2.5'}`}>
      <button
        type="button"
        onClick={toggleShuffle}
        aria-label="Toggle shuffle"
        title="Shuffle"
        className={`p-2 rounded-full transition-colors cursor-pointer ${
          player.shuffle
            ? 'text-[var(--accent)] bg-[var(--accent)]/12'
            : 'text-[#8E8E98] hover:text-white hover:bg-white/5'
        }`}
      >
        <Shuffle size={isLarge ? 20 : 16} />
      </button>

      <button
        type="button"
        onClick={() => void playPrevious()}
        aria-label="Previous track"
        title="Previous"
        className="p-2 rounded-full text-[#F5F5F7] hover:bg-white/8 active:scale-95 transition cursor-pointer"
      >
        <SkipBack size={isLarge ? 24 : 18} fill="currentColor" />
      </button>

      <button
        type="button"
        onClick={() => void togglePlay()}
        aria-label={player.isPlaying ? 'Pause' : 'Play'}
        title={player.isPlaying ? 'Pause' : 'Play'}
        className={`flex items-center justify-center rounded-full bg-white text-[#050507] hover:scale-105 active:scale-95 transition shadow-xl cursor-pointer ${
          isLarge ? 'w-16 h-16' : 'w-9 h-9'
        }`}
        style={{
          boxShadow: player.isPlaying
            ? '0 0 28px rgba(var(--accent-rgb), 0.55)'
            : '0 4px 16px rgba(0,0,0,0.45)',
        }}
      >
        {player.isPlaying ? (
          <Pause size={isLarge ? 26 : 16} fill="currentColor" />
        ) : (
          <Play size={isLarge ? 26 : 16} fill="currentColor" className="translate-x-[1px]" />
        )}
      </button>

      <button
        type="button"
        onClick={() => void playNext()}
        aria-label="Next track"
        title="Next"
        className="p-2 rounded-full text-[#F5F5F7] hover:bg-white/8 active:scale-95 transition cursor-pointer"
      >
        <SkipForward size={isLarge ? 24 : 18} fill="currentColor" />
      </button>

      <button
        type="button"
        onClick={cycleRepeatMode}
        aria-label={`Repeat mode: ${player.repeatMode}`}
        title={`Repeat: ${player.repeatMode}`}
        className={`p-2 rounded-full transition-colors cursor-pointer ${
          player.repeatMode !== 'off'
            ? 'text-[var(--accent)] bg-[var(--accent)]/12'
            : 'text-[#8E8E98] hover:text-white hover:bg-white/5'
        }`}
      >
        {player.repeatMode === 'one' ? (
          <Repeat1 size={isLarge ? 20 : 16} />
        ) : (
          <Repeat size={isLarge ? 20 : 16} />
        )}
      </button>
    </div>
  );
};
