import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useStudio } from '../../state/StudioContext';
import { EQ_LABELS } from '../../types/studio';

export const EqualizerTab: React.FC = () => {
  const {
    dsp,
    eqPresets,
    updateDSP,
    applyEQPreset,
    saveCustomEQPreset,
    deleteCustomEQPreset,
  } = useStudio();
  const [presetName, setPresetName] = useState('');

  const handleBandChange = (index: number, value: number) => {
    const next = [...dsp.eqGains];
    next[index] = value;
    updateDSP({ eqEnabled: true, eqGains: next, eqPresetId: 'custom' });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!presetName.trim()) return;
    saveCustomEQPreset(presetName);
    setPresetName('');
  };

  return (
    <div className="space-y-5">
      {/* Presets Row */}
      <div className="flex flex-wrap items-center gap-2">
        {eqPresets.map((preset) => {
          const active = dsp.eqPresetId === preset.id;
          return (
            <div key={preset.id} className="inline-flex items-center">
              <button
                type="button"
                onClick={() => applyEQPreset(preset.id)}
                className={`px-3 py-1.5 text-xs font-medium border transition cursor-pointer ${
                  preset.isCustom ? 'rounded-l-xl' : 'rounded-xl'
                } ${
                  active
                    ? 'bg-[var(--accent)]/20 border-[var(--accent)]/60 text-white'
                    : 'bg-[#0E0E12] border-white/10 text-[#8E8E98] hover:text-white'
                }`}
              >
                {preset.name}
              </button>
              {preset.isCustom && (
                <button
                  type="button"
                  onClick={() => deleteCustomEQPreset(preset.id)}
                  aria-label={`Delete preset ${preset.name}`}
                  className="px-2 py-1.5 rounded-r-xl bg-[#0E0E12] border border-l-0 border-white/10 text-[#8E8E98] hover:text-rose-300 cursor-pointer"
                >
                  <Trash2 size={12} />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* 10-Band EQ Console */}
      <div className="rounded-2xl bg-[#0E0E12] border border-white/8 p-4 sm:p-6">
        <div className="flex items-center justify-between gap-2 mb-5">
          <div className="text-sm font-semibold text-white">10-Band Parametric Equalizer</div>
          <button
            type="button"
            onClick={() => updateDSP({ eqEnabled: !dsp.eqEnabled })}
            className={`px-3 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
              dsp.eqEnabled
                ? 'bg-[var(--accent)]/20 border-[var(--accent)]/50 text-white'
                : 'bg-white/6 border-white/10 text-[#8E8E98]'
            }`}
          >
            {dsp.eqEnabled ? 'EQ On' : 'EQ Off'}
          </button>
        </div>

        {/* Scrollable inner container prevents page overflow at 375px */}
        <div className="overflow-x-auto pb-2 oled-scroll">
          <div className="grid grid-cols-10 gap-2 min-w-[540px]">
            {EQ_LABELS.map((label, idx) => {
              const val = dsp.eqGains[idx] ?? 0;
              return (
                <div key={label} className="flex flex-col items-center gap-2">
                  <span className="text-[11px] font-medium tabular-nums text-white/90">
                    {val > 0 ? `+${val.toFixed(0)}` : val.toFixed(0)}
                  </span>
                  <div className="h-40 flex items-center justify-center">
                    <input
                      type="range"
                      min={-12}
                      max={12}
                      step={0.5}
                      value={val}
                      onChange={(e) => handleBandChange(idx, Number(e.target.value))}
                      aria-label={`${label} Hz gain`}
                      className="oled-slider w-36 -rotate-90 origin-center"
                    />
                  </div>
                  <span className="text-[10px] uppercase tracking-wider text-[#8E8E98]">
                    {label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Dedicated Bass Boost */}
        <div className="mt-5 pt-4 border-t border-white/8 flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="sm:w-44 shrink-0">
            <div className="text-xs font-semibold text-white">Bass Boost (Low-Shelf)</div>
            <div className="text-[11px] text-[#8E8E98] tabular-nums">
              +{dsp.bassBoostDb.toFixed(1)} dB @ 95 Hz
            </div>
          </div>
          <input
            type="range"
            min={0}
            max={12}
            step={0.5}
            value={dsp.bassBoostDb}
            onChange={(e) => updateDSP({ bassBoostDb: Number(e.target.value) })}
            aria-label="Bass boost"
            className="oled-slider flex-1"
          />
        </div>
      </div>

      {/* Save Custom EQ Preset */}
      <form
        onSubmit={handleSave}
        className="flex flex-col sm:flex-row gap-2 rounded-2xl bg-[#0E0E12] border border-white/8 p-4"
      >
        <input
          type="text"
          dir="auto"
          value={presetName}
          onChange={(e) => setPresetName(e.target.value)}
          placeholder="Save current curve as custom preset..."
          className="flex-1 h-9 px-3.5 rounded-xl bg-[#050507] border border-white/10 text-xs text-white placeholder:text-[#5C5C66] focus:outline-none focus:border-[var(--accent)]/60 bidi-text"
        />
        <button
          type="submit"
          disabled={!presetName.trim()}
          className="h-9 px-4 rounded-xl bg-white text-[#050507] text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer shrink-0"
        >
          <Plus size={14} />
          <span>Save Preset</span>
        </button>
      </form>
    </div>
  );
};
