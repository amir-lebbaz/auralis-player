import React from 'react';
import { Mic, MicOff, Shield, ShieldCheck } from 'lucide-react';
import { useStudio } from '../../state/StudioContext';
import type { IsolationMode } from '../../types/studio';

const MODES: Array<{ id: IsolationMode; label: string; desc: string }> = [
  { id: 'off', label: 'Off', desc: 'Isolation disabled' },
  { id: 'adaptive', label: 'Adaptive Mic', desc: 'Auto-adjusts from ambient dB' },
  { id: 'manual', label: 'Manual Masking', desc: 'Fixed warm noise bed' },
];

export const IsolationTab: React.FC = () => {
  const { isolation, isolationTelemetry, updateIsolation } = useStudio();

  const dbNormalized = Math.max(0, Math.min(100, ((isolationTelemetry.ambientDb + 80) / 80) * 100));
  const maskPct = Math.round(isolationTelemetry.maskingLevel * 100);

  return (
    <div className="space-y-4">
      {/* Mode Selector */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {MODES.map((m) => {
          const active = isolation.mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => void updateIsolation({ mode: m.id })}
              className={`p-4 rounded-2xl border text-left transition cursor-pointer ${
                active
                  ? 'bg-[var(--accent)]/18 border-[var(--accent)]/60 text-white'
                  : 'bg-[#0E0E12] border-white/8 text-[#F5F5F7] hover:border-white/20'
              }`}
            >
              <div className="text-sm font-semibold">{m.label}</div>
              <div className="text-[11px] text-[#8E8E98] mt-0.5">{m.desc}</div>
            </button>
          );
        })}
      </div>

      {/* Zero-Feedback Safety Banner */}
      <div className="flex items-start gap-3 p-4 rounded-2xl bg-emerald-500/10 border border-emerald-400/25 text-xs text-emerald-200">
        <ShieldCheck size={18} className="shrink-0 mt-0.5 text-emerald-400" />
        <div>
          <div className="font-semibold">Zero-Feedback Hardware Isolation</div>
          <p className="text-emerald-200/80 mt-0.5">
            Microphone input connects strictly to a silent private AnalyserNode for RMS dB measurement — never to speakers or audio output. All mic tracks stop immediately when turned off.
          </p>
        </div>
      </div>

      {/* Error / Permission Fallback */}
      {isolationTelemetry.error && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-amber-500/12 border border-amber-400/30 text-xs text-amber-200">
          <span>{isolationTelemetry.error}</span>
          <button
            type="button"
            onClick={() => void updateIsolation({ mode: 'manual' })}
            className="px-3 py-1.5 rounded-lg bg-amber-400/20 border border-amber-300/40 font-semibold text-amber-100 shrink-0 cursor-pointer"
          >
            Switch to Manual
          </button>
        </div>
      )}

      {/* Live Telemetry Meters */}
      <div className="rounded-2xl bg-[#0E0E12] border border-white/8 p-5 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Shield size={16} className="text-[var(--accent)]" />
            <span>Live Telemetry</span>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] font-medium">
            {isolationTelemetry.micActive ? (
              <span className="flex items-center gap-1 text-emerald-400">
                <Mic size={13} /> Mic Monitoring
              </span>
            ) : (
              <span className="flex items-center gap-1 text-[#8E8E98]">
                <MicOff size={13} /> Mic Off
              </span>
            )}
          </div>
        </div>

        {/* Ambient dB Meter */}
        <div>
          <div className="flex justify-between text-xs mb-1.5">
            <span className="text-[#8E8E98]">Ambient Room Noise</span>
            <span className="tabular-nums font-semibold text-white">
              {isolationTelemetry.micActive ? `${isolationTelemetry.ambientDb} dB` : '—'}
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-white/8 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-400 transition-[width] duration-150"
              style={{ width: `${isolationTelemetry.micActive ? dbNormalized : 0}%` }}
            />
          </div>
        </div>

        {/* Active Masking Level Bar */}
        <div>
          <div className="flex justify-between text-xs mb-1.5">
            <span className="text-[#8E8E98]">Active Masking Bed</span>
            <span className="tabular-nums font-semibold text-white">{maskPct}%</span>
          </div>
          <div className="h-2.5 rounded-full bg-white/8 overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-200"
              style={{ width: `${maskPct}%` }}
            />
          </div>
        </div>

        {/* Sliders */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-white/8">
          <div>
            <div className="flex justify-between text-[11px] text-[#8E8E98] mb-1.5">
              <span>Sensitivity</span>
              <span className="tabular-nums text-white">{Math.round(isolation.sensitivity * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={isolation.sensitivity}
              onChange={(e) => void updateIsolation({ sensitivity: Number(e.target.value) })}
              className="oled-slider w-full"
            />
          </div>

          <div>
            <div className="flex justify-between text-[11px] text-[#8E8E98] mb-1.5">
              <span>Max Masking Ceiling</span>
              <span className="tabular-nums text-white">{Math.round(isolation.maxCeiling * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={isolation.maxCeiling}
              onChange={(e) => void updateIsolation({ maxCeiling: Number(e.target.value) })}
              className="oled-slider w-full"
            />
          </div>
        </div>

        {isolation.mode === 'manual' && (
          <div className="pt-2 border-t border-white/8">
            <div className="flex justify-between text-[11px] text-[#8E8E98] mb-1.5">
              <span>Manual Masking Level</span>
              <span className="tabular-nums text-white">{Math.round(isolation.manualLevel * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={isolation.manualLevel}
              onChange={(e) => void updateIsolation({ manualLevel: Number(e.target.value) })}
              className="oled-slider w-full"
            />
          </div>
        )}
      </div>
    </div>
  );
};
