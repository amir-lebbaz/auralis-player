import React from 'react';
import { Volume2, Volume1, VolumeX } from 'lucide-react';
import { useApp } from '../../state/AppContext';

interface VolumeControlProps {
  className?: string;
}

export const VolumeControl: React.FC<VolumeControlProps> = ({ className = '' }) => {
  const { player, setVolume, toggleMute } = useApp();
  const displayVolume = player.muted ? 0 : player.volume;

  const Icon =
    displayVolume === 0 ? VolumeX : displayVolume < 0.5 ? Volume1 : Volume2;

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <button
        type="button"
        onClick={toggleMute}
        aria-label={player.muted ? 'Unmute' : 'Mute'}
        title={player.muted ? 'Unmute' : 'Mute'}
        className="p-1.5 rounded-lg text-[#8E8E98] hover:text-white hover:bg-white/5 transition cursor-pointer"
      >
        <Icon size={17} />
      </button>
      <input
        type="range"
        min={0}
        max={1}
        step={0.01}
        value={displayVolume}
        onChange={(e) => setVolume(Number(e.target.value))}
        aria-label="Volume"
        className="oled-slider w-24"
      />
    </div>
  );
};
