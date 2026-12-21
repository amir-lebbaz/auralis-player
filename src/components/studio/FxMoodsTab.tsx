import React from 'react';
import {
  Disc3,
  Gauge,
  Headphones,
  MicOff,
  Radio,
  RotateCcw,
  Sparkles,
  Waves,
  Zap,
} from 'lucide-react';
import { useStudio } from '../../state/StudioContext';
import { REVERB_PROFILES } from '../../audio/dsp';
import type { QuickMoodPresetId, ReverbPreset } from '../../types/studio';

const QUICK_PRESETS: Array<{
  id: QuickMoodPresetId;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}> = [
  { id: 'slowed-reverb', title: 'Slowed + Reverb', subtitle: '0.82x · Pitch shift · Cathedral', icon: Waves },
  { id: 'nightcore', title: 'Nightcore', subtitle: '1.25x · Crisp highs · High energy', icon: Zap },
  { id: 'lofi-study', title: 'Lo-Fi Study', subtitle: '0.94x · Warm EQ · Soft Room', icon: Sparkles },
  { id: 'raw', title: 'Reset / Raw', subtitle: 'Flat studio pass-through', icon: RotateCcw },
];

const REVERB_OPTIONS: Array<{ id: ReverbPreset; label: string }> = [
  { id: 'room', label: 'Room' },
  { id: 'hall', label: 'Hall' },
  { id: 'cathedral', label: 'Cathedral' },
  { id: 'deep-space', label: 'Deep Space' },
];

export const FxMoodsTab: React.FC = () => {
  const { dsp, updateDSP, applyQuickMood } = useStudio();

  return (
    <div className="space-y-5">
      {/* Quick Mood Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {QUICK_PRESETS.map(({ id, title, subtitle, icon: Icon }) => {
          const active = dsp.activePresetId === id && !dsp.masterBypass;
          return (
            <button
              key={id}
              type="button"
              onClick={() => applyQuickMood(id)}
              className={`flex flex-col items-start gap-2 p-4 rounded-2xl border text-left transition cursor-pointer ${
                active
                  ? 'bg-[var(--accent)]/18 border-[var(--accent)]/60 text-white'
                  : 'bg-[#0E0E12] border-white/8 hover:border-white/20 text-[#F5F5F7]'
              }`}
            >
              <div
                className={`p-2 rounded-xl ${
                  active ? 'bg-[var(--accent)]/30 text-white' : 'bg-white/6 text-[#8E8E98]'
                }`}
              >
                <Icon size={16} />
              </div>
              <div className="min-w-0 w-full">
                <div className="text-sm font-semibold truncate">{title}</div>
                <div className="text-[11px] text-[#8E8E98] truncate mt-0.5">{subtitle}</div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Speed & Pitch */}
        <section className="rounded-2xl bg-[#0E0E12] border border-white/8 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Gauge size={16} className="text-[var(--accent)]" />
              <span>Speed & Pitch Engine</span>
            </div>
            <span className="text-xs font-semibold tabular-nums text-white">
              {dsp.playbackRate.toFixed(2)}x
            </span>
          </div>

          <input
            type="range"
            min={0.5}
            max={2.0}
            step={0.01}
            value={dsp.playbackRate}
            onChange={(e) => updateDSP({ playbackRate: Number(e.target.value) })}
            className="oled-slider w-full"
            aria-label="Playback rate"
          />

          <div className="flex items-center justify-between gap-3 pt-1">
            <div>
              <div className="text-xs font-medium text-white">Preserve Pitch</div>
              <div className="text-[11px] text-[#8E8E98]">
                OFF = authentic vinyl Slowed / Nightcore shift
              </div>
            </div>
            <button
              type="button"
              onClick={() => updateDSP({ preservePitch: !dsp.preservePitch })}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer shrink-0 ${
                dsp.preservePitch
                  ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                  : 'bg-white/6 border-white/12 text-[#8E8E98]'
              }`}
            >
              {dsp.preservePitch ? 'ON' : 'OFF'}
            </button>
          </div>
        </section>

        {/* Algorithmic Convolution Reverb */}
        <section className="rounded-2xl bg-[#0E0E12] border border-white/8 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Waves size={16} className="text-[var(--accent)]" />
              <span>Convolution Reverb</span>
            </div>
            <button
              type="button"
              onClick={() => updateDSP({ reverbEnabled: !dsp.reverbEnabled })}
              className={`px-3 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                dsp.reverbEnabled
                  ? 'bg-[var(--accent)]/20 border-[var(--accent)]/50 text-white'
                  : 'bg-white/6 border-white/10 text-[#8E8E98]'
              }`}
            >
              {dsp.reverbEnabled ? 'Enabled' : 'Off'}
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {REVERB_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  updateDSP({
                    reverbEnabled: true,
                    reverbPreset: opt.id,
                    reverbDecay: REVERB_PROFILES[opt.id].defaultDecay,
                  })
                }
                className={`py-1.5 px-2 rounded-lg text-xs font-medium border transition cursor-pointer ${
                  dsp.reverbPreset === opt.id
                    ? 'bg-white/15 border-white/30 text-white'
                    : 'bg-white/[0.03] border-white/8 text-[#8E8E98] hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex justify-between text-[11px] text-[#8E8E98] mb-1.5">
                <span>Wet / Dry Mix</span>
                <span className="tabular-nums text-white">{Math.round(dsp.reverbMix * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={dsp.reverbMix}
                onChange={(e) => updateDSP({ reverbMix: Number(e.target.value), reverbEnabled: true })}
                className="oled-slider w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-[#8E8E98] mb-1.5">
                <span>Decay</span>
                <span className="tabular-nums text-white">{dsp.reverbDecay.toFixed(1)}s</span>
              </div>
              <input
                type="range"
                min={0.4}
                max={6.0}
                step={0.1}
                value={dsp.reverbDecay}
                onChange={(e) => updateDSP({ reverbDecay: Number(e.target.value), reverbEnabled: true })}
                className="oled-slider w-full"
              />
            </div>
          </div>
        </section>

        {/* 8D Spatial Audio */}
        <section className="rounded-2xl bg-[#0E0E12] border border-white/8 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Headphones size={16} className="text-[var(--accent)]" />
              <span>8D Spatial Audio</span>
            </div>
            <button
              type="button"
              onClick={() => updateDSP({ spatial8DEnabled: !dsp.spatial8DEnabled })}
              className={`px-3 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                dsp.spatial8DEnabled
                  ? 'bg-[var(--accent)]/20 border-[var(--accent)]/50 text-white'
                  : 'bg-white/6 border-white/10 text-[#8E8E98]'
              }`}
            >
              {dsp.spatial8DEnabled ? 'Enabled' : 'Off'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex justify-between text-[11px] text-[#8E8E98] mb-1.5">
                <span>Rotation Speed</span>
                <span className="tabular-nums text-white">{dsp.spatial8DSpeed.toFixed(2)} Hz</span>
              </div>
              <input
                type="range"
                min={0.05}
                max={0.8}
                step={0.01}
                value={dsp.spatial8DSpeed}
                onChange={(e) => updateDSP({ spatial8DSpeed: Number(e.target.value) })}
                className="oled-slider w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-[#8E8E98] mb-1.5">
                <span>Depth</span>
                <span className="tabular-nums text-white">{Math.round(dsp.spatial8DDepth * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={dsp.spatial8DDepth}
                onChange={(e) => updateDSP({ spatial8DDepth: Number(e.target.value) })}
                className="oled-slider w-full"
              />
            </div>
          </div>
        </section>

        {/* Vocal Reducer & Stereo Widener & Crossfade */}
        <section className="rounded-2xl bg-[#0E0E12] border border-white/8 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <MicOff size={16} className="text-[var(--accent)]" />
              <span>Vocal Reducer (Instrumental)</span>
            </div>
            <button
              type="button"
              onClick={() => updateDSP({ vocalReducerEnabled: !dsp.vocalReducerEnabled })}
              className={`px-3 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                dsp.vocalReducerEnabled
                  ? 'bg-[var(--accent)]/20 border-[var(--accent)]/50 text-white'
                  : 'bg-white/6 border-white/10 text-[#8E8E98]'
              }`}
            >
              {dsp.vocalReducerEnabled ? 'Enabled' : 'Off'}
            </button>
          </div>

          <div>
            <div className="flex justify-between text-[11px] text-[#8E8E98] mb-1.5">
              <span>Cancellation Intensity</span>
              <span className="tabular-nums text-white">
                {Math.round(dsp.vocalReducerIntensity * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={dsp.vocalReducerIntensity}
              onChange={(e) =>
                updateDSP({ vocalReducerIntensity: Number(e.target.value), vocalReducerEnabled: true })
              }
              className="oled-slider w-full"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-white/8">
            <div>
              <div className="flex justify-between text-[11px] text-[#8E8E98] mb-1.5">
                <span className="flex items-center gap-1">
                  <Radio size={11} /> Stereo Width
                </span>
                <span className="tabular-nums text-white">{Math.round(dsp.stereoWidth * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={2}
                step={0.02}
                value={dsp.stereoWidth}
                onChange={(e) => updateDSP({ stereoWidth: Number(e.target.value) })}
                className="oled-slider w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-[#8E8E98] mb-1.5">
                <span className="flex items-center gap-1">
                  <Disc3 size={11} /> Crossfade
                </span>
                <span className="tabular-nums text-white">{dsp.crossfadeSec.toFixed(1)}s</span>
              </div>
              <input
                type="range"
                min={0}
                max={8}
                step={0.5}
                value={dsp.crossfadeSec}
                onChange={(e) => updateDSP({ crossfadeSec: Number(e.target.value) })}
                className="oled-slider w-full"
              />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
