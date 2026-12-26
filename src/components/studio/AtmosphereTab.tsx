import React from 'react';
import {
  BookOpen,
  CloudRain,
  Coffee,
  Flame,
  MoonStar,
  Play,
  TrainFront,
  Volume2,
  VolumeX,
  Waves,
  Wind,
} from 'lucide-react';
import { useApp } from '../../state/AppContext';
import { useStudio } from '../../state/StudioContext';
import type { TranslationKey } from '../../i18n';

const LAYERS: ReadonlyArray<{
  key:
    | 'rain'
    | 'brownNoise'
    | 'pinkNoise'
    | 'fireplace'
    | 'wind'
    | 'cafe'
    | 'ocean'
    | 'train'
    | 'library'
    | 'night';
  labelKey: TranslationKey;
  desc: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}> = [
  { key: 'rain', labelKey: 'studio.ambient.rain', desc: 'Crisp stereo droplet bed', icon: CloudRain },
  { key: 'brownNoise', labelKey: 'studio.ambient.brownNoise', desc: 'Deep warm low-frequency rumble', icon: Waves },
  { key: 'pinkNoise', labelKey: 'studio.ambient.pinkNoise', desc: 'Balanced soft studio mask', icon: Waves },
  { key: 'fireplace', labelKey: 'studio.ambient.fireplace', desc: 'Hearth warmth with gentle pops', icon: Flame },
  { key: 'wind', labelKey: 'studio.ambient.wind', desc: 'Slow sweeping atmospheric gusts', icon: Wind },
  { key: 'cafe', labelKey: 'studio.ambient.cafe', desc: 'Warm coffee shop murmur & clinks', icon: Coffee },
  { key: 'ocean', labelKey: 'studio.ambient.ocean', desc: 'Slow rolling coastal surf waves', icon: Waves },
  { key: 'train', labelKey: 'studio.ambient.train', desc: 'Rhythmic night rail cabin hum', icon: TrainFront },
  { key: 'library', labelKey: 'studio.ambient.library', desc: 'Quiet room tone & soft page rustle', icon: BookOpen },
  { key: 'night', labelKey: 'studio.ambient.night', desc: 'Calm nocturnal breeze & soft crickets', icon: MoonStar },
];

export const AtmosphereTab: React.FC = () => {
  const { t } = useApp();
  const { ambient, updateAmbient, toggleAmbientSolo } = useStudio();

  return (
    <div className="space-y-4">
      {/* Master Ambient Control */}
      <div className="rounded-2xl bg-[var(--bg-obsidian)] border border-[var(--border-subtle)] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <button
            type="button"
            onClick={() => updateAmbient({ muted: !ambient.muted })}
            aria-label={ambient.muted ? t('player.unmute') : t('player.mute')}
            className="min-w-[44px] min-h-[44px] p-2.5 rounded-xl bg-[var(--bg-elevated)] hover:brightness-110 border border-[var(--border-subtle)] text-[var(--text-primary)] cursor-pointer shrink-0 flex items-center justify-center"
          >
            {ambient.muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
          <div className="flex-1 min-w-0">
            <div className="flex justify-between text-xs font-semibold text-[var(--text-primary)] mb-1.5">
              <span>{t('studio.ambient.master')}</span>
              <span className="tabular-nums">
                {ambient.muted ? t('common.off') : `${Math.round(ambient.masterVolume * 100)}%`}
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
          className={`min-h-[44px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold border transition cursor-pointer shrink-0 ${
            ambient.playSolo
              ? 'bg-[var(--accent)]/25 border-[var(--accent)]/60 text-[var(--text-primary)]'
              : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:brightness-110'
          }`}
        >
          <Play size={14} fill="currentColor" />
          <span>{ambient.playSolo ? `${t('studio.ambient.solo')}: ${t('common.on')}` : t('studio.ambient.solo')}</span>
        </button>
      </div>

      {/* 10 Procedural Layer Sliders */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {LAYERS.map(({ key, labelKey, desc, icon: Icon }) => {
          const val = ambient[key];
          const label = t(labelKey);
          return (
            <div
              key={key}
              className={`rounded-2xl bg-[var(--bg-obsidian)] border p-4 space-y-3 transition ${
                val > 0.01 ? 'border-[var(--accent)]/45' : 'border-[var(--border-subtle)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="p-2 rounded-xl bg-[var(--bg-elevated)] text-[var(--accent)] shrink-0">
                    <Icon size={16} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                      {label}
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)] truncate">
                      {desc}
                    </div>
                  </div>
                </div>
                <span className="text-xs font-semibold tabular-nums text-[var(--text-primary)] shrink-0">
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

      <p className="text-[11px] text-[var(--text-muted)]">
        100% procedurally synthesized via Web Audio API — bypasses music FX (8D, Reverb, Vocal Reducer) so soundscapes stay natural.
      </p>
    </div>
  );
};
