import React, { useRef } from 'react';
import {
  Disc3,
  Gauge,
  Headphones,
  MicOff,
  Moon,
  Music,
  Radio,
  RotateCcw,
  Sparkles,
  Upload,
  Volume2,
  Waves,
  X,
  Zap,
} from 'lucide-react';
import { useApp } from '../../state/AppContext';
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
  const { notify, t } = useApp();
  const { dsp, updateDSP, applyQuickMood, loadCustomReverbIR, clearCustomReverbIR } = useStudio();
  const irInputRef = useRef<HTMLInputElement | null>(null);

  const handleIrFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const ok = await loadCustomReverbIR(file);
    if (ok) {
      notify(`Loaded IR: ${file.name}`, 'success');
    } else {
      notify('Failed to decode reverb IR audio file.', 'error');
    }
  };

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
              className={`flex flex-col items-start gap-2 p-4 rounded-2xl border text-start transition cursor-pointer ${
                active
                  ? 'bg-[var(--accent)]/18 border-[var(--accent)]/60 text-[var(--text-primary)]'
                  : 'bg-[var(--bg-obsidian)] border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-[var(--text-primary)]'
              }`}
            >
              <div
                className={`p-2 rounded-xl ${
                  active
                    ? 'bg-[var(--accent)]/30 text-[var(--text-primary)]'
                    : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                }`}
              >
                <Icon size={16} />
              </div>
              <div className="min-w-0 w-full">
                <div className="text-sm font-semibold truncate">{title}</div>
                <div className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5">
                  {subtitle}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Speed & Independent Pitch Shifter */}
        <section className="rounded-2xl bg-[var(--bg-obsidian)] border border-[var(--border-subtle)] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <Gauge size={16} className="text-[var(--accent)]" />
              <span>{t('studio.speed')}</span>
            </div>
            <span className="text-xs font-semibold tabular-nums text-[var(--text-primary)]">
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
            aria-label={t('studio.speed')}
          />

          <div className="flex items-center justify-between gap-3 pt-1">
            <div>
              <div className="text-xs font-medium text-[var(--text-primary)]">
                {t('studio.preservePitch')}
              </div>
              <div className="text-[11px] text-[var(--text-secondary)]">
                OFF = authentic vinyl Slowed / Nightcore shift
              </div>
            </div>
            <button
              type="button"
              onClick={() => updateDSP({ preservePitch: !dsp.preservePitch })}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer shrink-0 ${
                dsp.preservePitch
                  ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                  : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              {dsp.preservePitch ? 'ON' : 'OFF'}
            </button>
          </div>

          {/* Independent Pitch Shifter */}
          <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                <Music size={14} className="text-[var(--accent)]" />
                <span>{t('studio.pitchShift')} (Independent)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold tabular-nums text-[var(--text-primary)]">
                  {dsp.pitchSemitones > 0 ? `+${dsp.pitchSemitones}` : dsp.pitchSemitones}{' '}
                  {t('studio.semitones')}
                </span>
                {dsp.pitchSemitones !== 0 && (
                  <button
                    type="button"
                    onClick={() => updateDSP({ pitchSemitones: 0 })}
                    className="text-[10px] font-semibold px-2 py-0.5 rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    0
                  </button>
                )}
              </div>
            </div>
            <input
              type="range"
              min={-12}
              max={12}
              step={0.5}
              value={dsp.pitchSemitones}
              onChange={(e) => updateDSP({ pitchSemitones: Number(e.target.value) })}
              className="oled-slider w-full"
              aria-label={t('studio.pitchShift')}
            />
            <div className="flex justify-between text-[10px] tabular-nums text-[var(--text-muted)]">
              <span>-12 st</span>
              <span>0</span>
              <span>+12 st</span>
            </div>
          </div>
        </section>

        {/* Algorithmic Convolution Reverb + Custom IR */}
        <section className="rounded-2xl bg-[var(--bg-obsidian)] border border-[var(--border-subtle)] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <Waves size={16} className="text-[var(--accent)]" />
              <span>{t('studio.reverb')}</span>
            </div>
            <button
              type="button"
              onClick={() => updateDSP({ reverbEnabled: !dsp.reverbEnabled })}
              className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                dsp.reverbEnabled
                  ? 'bg-[var(--accent)]/20 border-[var(--accent)]/50 text-[var(--text-primary)]'
                  : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              {dsp.reverbEnabled ? t('common.enabled') : t('common.off')}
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
                className={`min-h-[36px] py-1.5 px-2 rounded-lg text-xs font-medium border transition cursor-pointer ${
                  dsp.reverbPreset === opt.id && !dsp.customIrName
                    ? 'bg-[var(--accent)]/18 border-[var(--accent)]/45 text-[var(--text-primary)]'
                    : 'bg-[var(--bg-elevated)]/60 border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex justify-between text-[11px] text-[var(--text-secondary)] mb-1.5">
                <span>{t('studio.reverbMix')}</span>
                <span className="tabular-nums text-[var(--text-primary)]">
                  {Math.round(dsp.reverbMix * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={dsp.reverbMix}
                onChange={(e) =>
                  updateDSP({ reverbMix: Number(e.target.value), reverbEnabled: true })
                }
                className="oled-slider w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-[var(--text-secondary)] mb-1.5">
                <span>{t('studio.reverbDecay')}</span>
                <span className="tabular-nums text-[var(--text-primary)]">
                  {dsp.reverbDecay.toFixed(1)}s
                </span>
              </div>
              <input
                type="range"
                min={0.4}
                max={6.0}
                step={0.1}
                value={dsp.reverbDecay}
                onChange={(e) =>
                  updateDSP({ reverbDecay: Number(e.target.value), reverbEnabled: true })
                }
                className="oled-slider w-full"
              />
            </div>
          </div>

          {/* Custom Reverb IR Import */}
          <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
            <input
              ref={irInputRef}
              type="file"
              accept=".wav,audio/wav,audio/*"
              onChange={(e) => void handleIrFileChange(e)}
              className="hidden"
            />
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-semibold text-[var(--text-primary)]">
                {t('studio.customIr')}
              </div>
              <div className="text-[11px] text-[var(--text-secondary)] truncate">
                {dsp.customIrName ?? 'Procedural impulse active'}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => irInputRef.current?.click()}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-lg bg-[var(--bg-elevated)] hover:brightness-110 border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)] cursor-pointer"
              >
                <Upload size={13} />
                <span>{t('studio.loadIr')}</span>
              </button>
              {dsp.customIrName && (
                <button
                  type="button"
                  onClick={clearCustomReverbIR}
                  aria-label={t('studio.clearIr')}
                  title={t('studio.clearIr')}
                  className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg bg-rose-500/12 border border-rose-400/30 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>
        </section>

        {/* 8D Spatial Audio */}
        <section className="rounded-2xl bg-[var(--bg-obsidian)] border border-[var(--border-subtle)] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <Headphones size={16} className="text-[var(--accent)]" />
              <span>{t('studio.spatial8D')}</span>
            </div>
            <button
              type="button"
              onClick={() => updateDSP({ spatial8DEnabled: !dsp.spatial8DEnabled })}
              className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                dsp.spatial8DEnabled
                  ? 'bg-[var(--accent)]/20 border-[var(--accent)]/50 text-[var(--text-primary)]'
                  : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              {dsp.spatial8DEnabled ? t('common.enabled') : t('common.off')}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex justify-between text-[11px] text-[var(--text-secondary)] mb-1.5">
                <span>{t('studio.spatialSpeed')}</span>
                <span className="tabular-nums text-[var(--text-primary)]">
                  {dsp.spatial8DSpeed.toFixed(2)} Hz
                </span>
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
              <div className="flex justify-between text-[11px] text-[var(--text-secondary)] mb-1.5">
                <span>{t('studio.spatialDepth')}</span>
                <span className="tabular-nums text-[var(--text-primary)]">
                  {Math.round(dsp.spatial8DDepth * 100)}%
                </span>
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

          {/* Dynamics: ReplayGain & Night Mode */}
          <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <Volume2 size={14} className="text-[var(--accent)] shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                    {t('studio.replayGain')}
                  </div>
                  <div className="text-[10px] text-[var(--text-secondary)] truncate">
                    Automatic loudness normalization across tracks
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => updateDSP({ replayGainEnabled: !dsp.replayGainEnabled })}
                className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer shrink-0 ${
                  dsp.replayGainEnabled
                    ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                    : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                {dsp.replayGainEnabled ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <Moon size={14} className="text-[var(--accent)] shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                    {t('studio.nightMode')}
                  </div>
                  <div className="text-[10px] text-[var(--text-secondary)] truncate">
                    Dynamic range limiter for late-night listening
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => updateDSP({ nightModeEnabled: !dsp.nightModeEnabled })}
                className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer shrink-0 ${
                  dsp.nightModeEnabled
                    ? 'bg-[var(--accent)]/20 border-[var(--accent)]/50 text-[var(--text-primary)]'
                    : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                {dsp.nightModeEnabled ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>
        </section>

        {/* Vocal Reducer & Stereo Widener & Crossfade */}
        <section className="rounded-2xl bg-[var(--bg-obsidian)] border border-[var(--border-subtle)] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <MicOff size={16} className="text-[var(--accent)]" />
              <span>{t('studio.vocalReducer')}</span>
            </div>
            <button
              type="button"
              onClick={() => updateDSP({ vocalReducerEnabled: !dsp.vocalReducerEnabled })}
              className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                dsp.vocalReducerEnabled
                  ? 'bg-[var(--accent)]/20 border-[var(--accent)]/50 text-[var(--text-primary)]'
                  : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              {dsp.vocalReducerEnabled ? t('common.enabled') : t('common.off')}
            </button>
          </div>

          <div>
            <div className="flex justify-between text-[11px] text-[var(--text-secondary)] mb-1.5">
              <span>{t('studio.vocalIntensity')}</span>
              <span className="tabular-nums text-[var(--text-primary)]">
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
                updateDSP({
                  vocalReducerIntensity: Number(e.target.value),
                  vocalReducerEnabled: true,
                })
              }
              className="oled-slider w-full"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[var(--border-subtle)]">
            <div>
              <div className="flex justify-between text-[11px] text-[var(--text-secondary)] mb-1.5">
                <span className="flex items-center gap-1">
                  <Radio size={11} /> {t('studio.stereoWidth')}
                </span>
                <span className="tabular-nums text-[var(--text-primary)]">
                  {Math.round(dsp.stereoWidth * 100)}%
                </span>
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
              <div className="flex justify-between text-[11px] text-[var(--text-secondary)] mb-1.5">
                <span className="flex items-center gap-1">
                  <Disc3 size={11} /> {t('studio.crossfade')}
                </span>
                <span className="tabular-nums text-[var(--text-primary)]">
                  {dsp.crossfadeSec.toFixed(1)}s
                </span>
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
