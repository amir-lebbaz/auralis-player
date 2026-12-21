import React from 'react';
import {
  CloudRain,
  Download,
  Power,
  Shield,
  Sliders,
  Sparkles,
} from 'lucide-react';
import { useStudio } from '../../state/StudioContext';
import type { StudioTab } from '../../types/studio';
import { FxMoodsTab } from './FxMoodsTab';
import { EqualizerTab } from './EqualizerTab';
import { AtmosphereTab } from './AtmosphereTab';
import { IsolationTab } from './IsolationTab';

const TABS: Array<{ id: StudioTab; label: string; icon: React.ComponentType<{ size?: number; className?: string }> }> = [
  { id: 'fx', label: 'FX & Moods', icon: Sparkles },
  { id: 'eq', label: '10-Band EQ', icon: Sliders },
  { id: 'atmosphere', label: 'Atmosphere', icon: CloudRain },
  { id: 'isolation', label: 'Smart Isolation', icon: Shield },
];

export const StudioView: React.FC = () => {
  const { dsp, activeFxCount, updateDSP, setExportModalOpen } = useStudio();
  const [tab, setTab] = React.useState<StudioTab>('fx');

  return (
    <div className="px-4 sm:px-6 lg:px-8 py-5 max-w-6xl mx-auto w-full space-y-5">
      {/* Persistent Studio Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/8">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">Studio FX</h1>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--accent)]/20 border border-[var(--accent)]/40 text-white">
              {dsp.masterBypass ? 'Bypassed' : `${activeFxCount} Active`}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[#8E8E98] mt-1">
            Real-time Web Audio DSP · Procedural ambience · Zero-feedback isolation
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => setExportModalOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/6 hover:bg-white/12 border border-white/10 text-xs font-medium text-white transition cursor-pointer"
          >
            <Download size={14} />
            <span>Export WAV</span>
          </button>

          <button
            type="button"
            onClick={() => updateDSP({ masterBypass: !dsp.masterBypass })}
            aria-pressed={dsp.masterBypass}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
              dsp.masterBypass
                ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                : 'bg-[var(--accent)]/20 border-[var(--accent)]/50 text-white'
            }`}
          >
            <Power size={14} />
            <span>{dsp.masterBypass ? 'FX Bypassed' : 'FX Active'}</span>
          </button>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 oled-scroll">
        {TABS.map(({ id, label, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`shrink-0 flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                active
                  ? 'bg-white text-[#050507] border-white'
                  : 'bg-[#0E0E12] text-[#8E8E98] border-white/8 hover:text-white hover:border-white/16'
              }`}
            >
              <Icon size={14} />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className={dsp.masterBypass && (tab === 'fx' || tab === 'eq') ? 'opacity-65 transition' : ''}>
        {tab === 'fx' && <FxMoodsTab />}
        {tab === 'eq' && <EqualizerTab />}
        {tab === 'atmosphere' && <AtmosphereTab />}
        {tab === 'isolation' && <IsolationTab />}
      </div>
    </div>
  );
};
