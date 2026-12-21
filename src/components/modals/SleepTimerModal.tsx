import React, { useState } from 'react';
import { Moon, X } from 'lucide-react';
import { useStudio } from '../../state/StudioContext';
import { formatTime } from '../../utils/format';

const PRESET_MINS = [15, 30, 45, 60];

export const SleepTimerModal: React.FC = () => {
  const {
    sleepModalOpen,
    setSleepModalOpen,
    sleepState,
    startSleepTimerMinutes,
    startSleepTimerEndOfTrack,
    cancelSleepTimer,
  } = useStudio();
  const [customMins, setCustomMins] = useState(20);

  if (!sleepModalOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={() => setSleepModalOpen(false)}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-[#0E0E12] border border-white/12 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Sleep Timer"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/8">
          <div className="flex items-center gap-2">
            <Moon size={16} className="text-[var(--accent)]" />
            <h3 className="text-sm font-bold text-white">Sleep Timer</h3>
          </div>
          <button
            type="button"
            onClick={() => setSleepModalOpen(false)}
            className="p-1.5 rounded-lg text-[#8E8E98] hover:text-white cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {sleepState.active && (
            <div className="flex items-center justify-between p-3.5 rounded-xl bg-[var(--accent)]/15 border border-[var(--accent)]/40">
              <div className="text-xs text-white">
                {sleepState.mode === 'end-of-track' ? (
                  'Stopping at end of track'
                ) : (
                  <>
                    Fading out in{' '}
                    <span className="font-bold tabular-nums">
                      {formatTime(sleepState.remainingSec)}
                    </span>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={cancelSleepTimer}
                className="text-xs font-semibold text-rose-300 hover:underline cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            {PRESET_MINS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  startSleepTimerMinutes(m);
                  setSleepModalOpen(false);
                }}
                className="py-2.5 rounded-xl bg-white/5 hover:bg-white/12 border border-white/10 text-xs font-semibold text-white cursor-pointer"
              >
                {m} min
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              startSleepTimerEndOfTrack();
              setSleepModalOpen(false);
            }}
            className="w-full py-2.5 rounded-xl bg-white/5 hover:bg-white/12 border border-white/10 text-xs font-semibold text-white cursor-pointer"
          >
            End of Current Track
          </button>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (customMins >= 1) {
                startSleepTimerMinutes(customMins);
                setSleepModalOpen(false);
              }
            }}
            className="flex gap-2 pt-2 border-t border-white/8"
          >
            <input
              type="number"
              min={1}
              max={240}
              value={customMins}
              onChange={(e) => setCustomMins(Number(e.target.value))}
              className="flex-1 h-9 px-3 rounded-xl bg-[#050507] border border-white/10 text-xs text-white"
              aria-label="Custom minutes"
            />
            <button
              type="submit"
              className="px-4 h-9 rounded-xl bg-white text-[#050507] text-xs font-semibold cursor-pointer"
            >
              Start
            </button>
          </form>

          <p className="text-[11px] text-[#5C5C66]">
            Smoothly fades volume down over the final 30 seconds before pausing, then restores your volume.
          </p>
        </div>
      </div>
    </div>
  );
};
