import React from 'react';
import {
  CloudRain,
  Flame,
  Play,
  Volume2,
  VolumeX,
  Waves,
  Wind,
} from 'lucide-react';
import { useStudio } from '../../state/StudioContext';

const LAYERS = [
  { key: 'rain', label: 'Rain', desc: 'Crisp stereo droplet bed', icon: CloudRain },
  { key: 'brownNoise', label: 'Brown Noise', desc: 'Deep warm low-frequency rumble', icon: Waves },
  { key: 'pinkNoise', label: 'Pink Noise', desc: 'Balanced soft studio mask', icon: Waves },
  { key: 'fireplace', label: 'Fireplace Crackle', desc: 'Hearth warmth with gentle pops', icon: Flame },
  { key: 'wind', label: 'Soft Wind', desc: 'Slow sweeping atmospheric gusts', icon: Wind },
] as const;

export const AtmosphereTab: React.FC = () => {
  const { ambient, updateAmbient, toggleAmbientSolo } = useStudio();

  return (
    <div className="space-y-4">
      {/* Master Ambient Control */}
      <div className="rounded-2xl bg-[#0E0E12] border border-white/8 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <button
            type="button"
            onClick={() => updateAmbient({ muted: !ambient.muted })}
            aria-label={ambient.muted ? 'Unmute ambient mixer' : 'Mute ambient mixer'}
            className="p-2.5 rounded-xl bg-white/6 hover:bg-white/12 border border-white/10 text-white cursor-pointer shrink-0"
          >
            {ambient.muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
          <div className="flex-1 min-w-0">
            <div className="flex justify-between text-xs font-semibold text-white mb-1.5">
              <span>Master Ambient Volume</span>
              <span className="tabular-nums">
                {ambient.muted ? 'Muted' : `${Math.round(ambient.masterVolume * 100)}%`}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={ambient.masterVolume}
              onChange={(e) => updateAmbient({ masterVolume: Number(e.target.value), muted: false })}
              className="oled-slider w-full"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={() => void toggleAmbientSolo()}
          className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold border transition cursor-pointer shrink-0 ${
            ambient.playSolo
              ? 'bg-[var(--accent)]/25 border-[var(--accent)]/60 text-white'
              : 'bg-white/6 border-white/10 text-[#F5F5F7] hover:bg-white/12'
          }`}
        >
          <Play size={14} fill="currentColor" />
          <span>{ambient.playSolo ? 'Ambient Solo On' : 'Play Ambient Solo'}</span>
        </button>
      </div>

      {/* 5 Procedural Layer Sliders */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {LAYERS.map(({ key, label, desc, icon: Icon }) => {
          const val = ambient[key];
          return (
            <div
              key={key}
              className={`rounded-2xl bg-[#0E0E12] border p-4 space-y-3 transition ${
                val > 0.01 ? 'border-[var(--accent)]/40' : 'border-white/8'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="p-2 rounded-xl bg-white/6 text-[var(--accent)] shrink-0">
                    <Icon size={16} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white truncate">{label}</div>
                    <div className="text-[11px] text-[#8E8E98] truncate">{desc}</div>
                  </div>
                </div>
                <span className="text-xs font-semibold tabular-nums text-white shrink-0">
                  {Math.round(val * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={val}
                onChange={(e) => updateAmbient({ [key]: Number(e.target.value) })}
                aria-label={`${label} volume`}
                className="oled-slider w-full"
              />
            </div>
          );
        })}
      </div>

      <p className="text-[11px] text-[#5C5C66]">
        100% procedurally synthesized via Web Audio API — bypasses music FX (8D, Reverb, Vocal Reducer) so soundscapes stay natural.
      </p>
    </div>
  );
};
