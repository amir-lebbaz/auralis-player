import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { audioEngine } from '../audio/AudioEngine';
import { studioDSPController, REVERB_PROFILES } from '../audio/dsp';
import { ambientEngine } from '../audio/ambient';
import { isolationEngine } from '../audio/isolation';
import { sleepTimer, type SleepTimerSnapshot } from '../audio/sleepTimer';
import {
  BUILTIN_EQ_PRESETS,
  DEFAULT_AMBIENT_SETTINGS,
  DEFAULT_DSP_SETTINGS,
  DEFAULT_ISOLATION_SETTINGS,
  type AmbientSettings,
  type DSPSettings,
  type EQPreset,
  type IsolationSettings,
  type IsolationTelemetry,
  type QuickMoodPresetId,
} from '../types/studio';
import { generateId } from '../utils/format';

const STORAGE_DSP = 'auralis_studio_dsp_v1';
const STORAGE_AMBIENT = 'auralis_studio_ambient_v1';
const STORAGE_EQ_CUSTOM = 'auralis_studio_eq_custom_v1';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...(JSON.parse(raw) as Partial<T>) };
  } catch {
    return fallback;
  }
}

function readArray<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

interface StudioContextValue {
  dsp: DSPSettings;
  ambient: AmbientSettings;
  isolation: IsolationSettings;
  isolationTelemetry: IsolationTelemetry;
  eqPresets: EQPreset[];
  sleepState: SleepTimerSnapshot;
  activeFxCount: number;

  // DSP actions
  updateDSP: (patch: Partial<DSPSettings>) => void;
  applyQuickMood: (preset: QuickMoodPresetId) => void;
  applyEQPreset: (presetId: string) => void;
  saveCustomEQPreset: (name: string) => void;
  deleteCustomEQPreset: (id: string) => void;
  loadCustomReverbIR: (file: File) => Promise<boolean>;
  clearCustomReverbIR: () => void;

  // Ambient actions
  updateAmbient: (patch: Partial<AmbientSettings>) => void;
  toggleAmbientSolo: () => Promise<void>;

  // Isolation actions
  updateIsolation: (patch: Partial<IsolationSettings>) => Promise<void>;

  // Sleep Timer actions
  startSleepTimerMinutes: (minutes: number) => void;
  startSleepTimerEndOfTrack: () => void;
  cancelSleepTimer: () => void;

  // Modals
  exportModalOpen: boolean;
  setExportModalOpen: (open: boolean) => void;
  sleepModalOpen: boolean;
  setSleepModalOpen: (open: boolean) => void;
}

const StudioContext = createContext<StudioContextValue | null>(null);

export const StudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [dsp, setDsp] = useState<DSPSettings>(() => readJson(STORAGE_DSP, DEFAULT_DSP_SETTINGS));
  const [ambient, setAmbient] = useState<AmbientSettings>(() =>
    readJson(STORAGE_AMBIENT, DEFAULT_AMBIENT_SETTINGS)
  );
  const [customEQPresets, setCustomEQPresets] = useState<EQPreset[]>(() =>
    readArray<EQPreset>(STORAGE_EQ_CUSTOM)
  );
  const [isolation, setIsolation] = useState<IsolationSettings>(DEFAULT_ISOLATION_SETTINGS);
  const [isolationTelemetry, setIsolationTelemetry] = useState<IsolationTelemetry>({
    mode: 'off',
    ambientDb: -70,
    maskingLevel: 0,
    micActive: false,
    error: null,
  });
  const [sleepState, setSleepState] = useState<SleepTimerSnapshot>({
    active: false,
    mode: null,
    remainingSec: 0,
    totalSec: 0,
  });

  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [sleepModalOpen, setSleepModalOpen] = useState(false);

  const eqPresets = useMemo(
    () => [...BUILTIN_EQ_PRESETS, ...customEQPresets],
    [customEQPresets]
  );

  // Wire DSP, Ambient, and Isolation cleanly once AudioContext graph is ready
  useEffect(() => {
    const unsubGraph = audioEngine.onGraphReady((ctx, bus, ambientDest) => {
      studioDSPController.attach(bus);
      studioDSPController.applySettings(dsp);
      ambientEngine.attach(ctx, ambientDest);
      ambientEngine.applySettings(ambient);
      isolationEngine.attach(ctx, ambientDest);
    });

    const unsubIso = isolationEngine.subscribe(setIsolationTelemetry);
    const unsubSleep = sleepTimer.subscribe(setSleepState);

    return () => {
      unsubGraph();
      unsubIso();
      unsubSleep();
      isolationEngine.stopMicMonitoring();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync & persist DSP settings + toggle true DRY/WET bypass in AudioEngine
  useEffect(() => {
    studioDSPController.applySettings(dsp);
    audioEngine.setPlaybackRate(dsp.masterBypass ? 1.0 : dsp.playbackRate);
    audioEngine.setPreservesPitch(dsp.masterBypass ? true : dsp.preservePitch);
    audioEngine.setCrossfadeDuration(dsp.crossfadeSec);

    const ambientActive =
      !ambient.muted && ambient.masterVolume > 0.01 && ambientEngine.hasActiveLayers(ambient);
    const needsProcessing =
      studioDSPController.isAnyDSPActive() || ambientActive || isolation.mode !== 'off';
    audioEngine.setProcessingActive(needsProcessing);

    try {
      localStorage.setItem(STORAGE_DSP, JSON.stringify(dsp));
    } catch {
      // Ignore quota errors
    }
  }, [dsp, ambient, isolation.mode]);

  // Sync & persist Ambient settings
  useEffect(() => {
    ambientEngine.applySettings(ambient);
    try {
      localStorage.setItem(STORAGE_AMBIENT, JSON.stringify(ambient));
    } catch {
      // Ignore quota errors
    }
  }, [ambient]);

  // Persist custom EQ presets
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_EQ_CUSTOM, JSON.stringify(customEQPresets));
    } catch {
      // Ignore quota errors
    }
  }, [customEQPresets]);

  const updateDSP = useCallback((patch: Partial<DSPSettings>) => {
    setDsp((prev) => ({
      ...prev,
      ...patch,
      activePresetId: patch.activePresetId ?? 'custom',
    }));
  }, []);

  const applyQuickMood = useCallback((preset: QuickMoodPresetId) => {
    if (preset === 'raw') {
      setDsp({ ...DEFAULT_DSP_SETTINGS });
      return;
    }
    if (preset === 'slowed-reverb') {
      setDsp((prev) => ({
        ...prev,
        masterBypass: false,
        activePresetId: 'slowed-reverb',
        playbackRate: 0.82,
        preservePitch: false,
        reverbEnabled: true,
        reverbPreset: 'cathedral',
        reverbMix: 0.42,
        reverbDecay: REVERB_PROFILES.cathedral.defaultDecay,
        bassBoostDb: 2.5,
      }));
      return;
    }
    if (preset === 'nightcore') {
      setDsp((prev) => ({
        ...prev,
        masterBypass: false,
        activePresetId: 'nightcore',
        playbackRate: 1.25,
        preservePitch: false,
        reverbEnabled: false,
        eqEnabled: true,
        eqGains: [2, 1.5, 0, -0.5, 0, 1, 2.5, 3.5, 3, 2],
        eqPresetId: 'custom',
        bassBoostDb: 1.5,
      }));
      return;
    }
    // Lo-Fi Study
    setDsp((prev) => ({
      ...prev,
      masterBypass: false,
      activePresetId: 'lofi-study',
      playbackRate: 0.94,
      preservePitch: true,
      reverbEnabled: true,
      reverbPreset: 'room',
      reverbMix: 0.24,
      reverbDecay: 1.1,
      eqEnabled: true,
      eqGains: [...BUILTIN_EQ_PRESETS.find((p) => p.id === 'warm-study')!.gains],
      eqPresetId: 'warm-study',
      bassBoostDb: 2.0,
    }));
  }, []);

  const applyEQPreset = useCallback(
    (presetId: string) => {
      const preset = eqPresets.find((p) => p.id === presetId);
      if (!preset) return;
      setDsp((prev) => ({
        ...prev,
        eqEnabled: true,
        eqPresetId: preset.id,
        eqGains: [...preset.gains],
      }));
    },
    [eqPresets]
  );

  const saveCustomEQPreset = useCallback(
    (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const preset: EQPreset = {
        id: `custom-${generateId()}`,
        name: trimmed,
        gains: [...dsp.eqGains],
        isCustom: true,
      };
      setCustomEQPresets((prev) => [...prev, preset]);
      setDsp((prev) => ({ ...prev, eqPresetId: preset.id }));
    },
    [dsp.eqGains]
  );

  const deleteCustomEQPreset = useCallback((id: string) => {
    setCustomEQPresets((prev) => prev.filter((p) => p.id !== id));
    setDsp((prev) => (prev.eqPresetId === id ? { ...prev, eqPresetId: 'custom' } : prev));
  }, []);

  const loadCustomReverbIR = useCallback(async (file: File): Promise<boolean> => {
    try {
      await audioEngine.resumeContext();
      const buffer = await file.arrayBuffer();
      const ok = await studioDSPController.loadCustomReverbIR(buffer, file.name);
      if (ok) {
        setDsp((prev) => ({
          ...prev,
          reverbEnabled: true,
          customIrName: file.name,
        }));
      }
      return ok;
    } catch (err) {
      console.error('Failed to load custom reverb IR:', err);
      return false;
    }
  }, []);

  const clearCustomReverbIR = useCallback(() => {
    studioDSPController.clearCustomReverbIR();
    setDsp((prev) => ({
      ...prev,
      customIrName: null,
    }));
  }, []);

  const updateAmbient = useCallback((patch: Partial<AmbientSettings>) => {
    setAmbient((prev) => ({ ...prev, ...patch }));
    void audioEngine.resumeContext();
  }, []);

  const toggleAmbientSolo = useCallback(async () => {
    await audioEngine.resumeContext();
    setAmbient((prev) => {
      const nextSolo = !prev.playSolo;
      // Ensure at least gentle rain plays if user taps solo with all 10 layers at 0
      const allZero =
        prev.rain <= 0.01 &&
        prev.brownNoise <= 0.01 &&
        prev.pinkNoise <= 0.01 &&
        prev.fireplace <= 0.01 &&
        prev.wind <= 0.01 &&
        (prev.cafe ?? 0) <= 0.01 &&
        (prev.ocean ?? 0) <= 0.01 &&
        (prev.train ?? 0) <= 0.01 &&
        (prev.library ?? 0) <= 0.01 &&
        (prev.night ?? 0) <= 0.01;
      return {
        ...prev,
        playSolo: nextSolo,
        muted: false,
        rain: nextSolo && allZero ? 0.35 : prev.rain,
      };
    });
  }, []);

  const updateIsolation = useCallback(async (patch: Partial<IsolationSettings>) => {
    let nextState: IsolationSettings = DEFAULT_ISOLATION_SETTINGS;
    setIsolation((prev) => {
      nextState = { ...prev, ...patch };
      return nextState;
    });
    await isolationEngine.applySettings(nextState);
  }, []);

  const activeFxCount = useMemo(() => {
    if (dsp.masterBypass) return 0;
    let count = 0;
    if (Math.abs(dsp.playbackRate - 1.0) > 0.01) count++;
    if (Math.abs(dsp.pitchSemitones ?? 0) > 0.01) count++;
    if (dsp.reverbEnabled) count++;
    if (dsp.eqEnabled && dsp.eqGains.some((g) => Math.abs(g) > 0.1)) count++;
    if (dsp.bassBoostDb > 0.1) count++;
    if (Math.abs(dsp.stereoWidth - 1.0) > 0.05) count++;
    if (dsp.spatial8DEnabled) count++;
    if (dsp.vocalReducerEnabled) count++;
    if (dsp.replayGainEnabled) count++;
    if (dsp.nightModeEnabled) count++;
    return count;
  }, [dsp]);

  const value: StudioContextValue = {
    dsp,
    ambient,
    isolation,
    isolationTelemetry,
    eqPresets,
    sleepState,
    activeFxCount,
    updateDSP,
    applyQuickMood,
    applyEQPreset,
    saveCustomEQPreset,
    deleteCustomEQPreset,
    loadCustomReverbIR,
    clearCustomReverbIR,
    updateAmbient,
    toggleAmbientSolo,
    updateIsolation,
    startSleepTimerMinutes: (m) => sleepTimer.startMinutes(m),
    startSleepTimerEndOfTrack: () => sleepTimer.startEndOfTrack(),
    cancelSleepTimer: () => sleepTimer.cancel(),
    exportModalOpen,
    setExportModalOpen,
    sleepModalOpen,
    setSleepModalOpen,
  };

  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>;
};

export function useStudio(): StudioContextValue {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error('useStudio must be used inside StudioProvider');
  return ctx;
}
