import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Lock, Unlock } from 'lucide-react';
import { useApp } from '../../state/AppContext';
import { BidiText } from '../common/BidiText';

const HOLD_DURATION_MS = 900;

export const TouchLockOverlay: React.FC = () => {
  const { touchLockActive, setTouchLockActive, currentTrack, t } = useApp();
  const [holdProgress, setHoldProgress] = useState(0);
  const [slideValue, setSlideValue] = useState(0);
  const [isHolding, setIsHolding] = useState(false);

  const rafRef = useRef<number | null>(null);
  const holdStartRef = useRef<number>(0);

  const cancelHold = useCallback(() => {
    setIsHolding(false);
    setHoldProgress(0);
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const unlock = useCallback(() => {
    cancelHold();
    setSlideValue(0);
    setTouchLockActive(false);
  }, [cancelHold, setTouchLockActive]);

  useEffect(() => {
    if (!touchLockActive) {
      cancelHold();
      setSlideValue(0);
    }
    return () => cancelHold();
  }, [touchLockActive, cancelHold]);

  const startHold = () => {
    cancelHold();
    setIsHolding(true);
    holdStartRef.current = performance.now();

    const tick = (now: number) => {
      const elapsed = now - holdStartRef.current;
      const pct = Math.min(100, (elapsed / HOLD_DURATION_MS) * 100);
      setHoldProgress(pct);
      if (pct >= 100) {
        unlock();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  if (!touchLockActive) return null;

  return (
    <div
      className="fixed inset-0 z-[95] flex flex-col items-center justify-center bg-[var(--bg-oled)]/92 backdrop-blur-md text-[var(--text-primary)] p-6 safe-top safe-bottom safe-x select-none touch-none"
      role="dialog"
      aria-modal="true"
      aria-label={t('player.touchLock')}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="w-full max-w-sm flex flex-col items-center text-center gap-6">
        <div className="w-20 h-20 rounded-3xl bg-[var(--bg-obsidian)] border border-[var(--border-strong)] flex items-center justify-center text-[var(--accent)] shadow-2xl">
          <Lock size={34} />
        </div>

        <div className="space-y-2">
          <h2 className="text-xl font-bold tracking-tight">{t('player.touchLock')}</h2>
          <p className="text-sm text-[var(--text-secondary)]">{t('player.locked')}</p>
          {currentTrack && (
            <div className="pt-2">
              <BidiText
                as="p"
                className="text-sm font-medium text-[var(--text-primary)]/90 truncate max-w-xs mx-auto"
              >
                {currentTrack.title}
              </BidiText>
            </div>
          )}
        </div>

        {/* Press-and-hold Unlock Button */}
        <button
          type="button"
          onPointerDown={startHold}
          onPointerUp={cancelHold}
          onPointerLeave={cancelHold}
          onPointerCancel={cancelHold}
          onContextMenu={(e) => e.preventDefault()}
          className="relative overflow-hidden w-full min-h-[60px] rounded-2xl bg-[var(--bg-obsidian)] border-2 border-[var(--border-strong)] text-[var(--text-primary)] font-semibold text-base flex items-center justify-center gap-2.5 cursor-pointer touch-none active:scale-[0.99] transition"
        >
          <span
            className="absolute inset-y-0 start-0 bg-[var(--accent)]/35 transition-none pointer-events-none"
            style={{ width: `${holdProgress}%` }}
          />
          <Unlock size={20} className={isHolding ? 'text-[var(--accent)] relative z-10' : 'relative z-10'} />
          <span className="relative z-10">{t('player.unlock')}</span>
        </button>

        {/* Slide-to-unlock fallback */}
        <div className="w-full space-y-2" dir="ltr">
          <div className="relative flex items-center h-12 rounded-full bg-[var(--bg-obsidian)] border border-[var(--border-subtle)] px-2">
            <div
              className="absolute inset-y-1 left-1 rounded-full bg-[var(--accent)]/20 pointer-events-none"
              style={{ width: `${Math.max(8, slideValue)}%` }}
            />
            <input
              type="range"
              min={0}
              max={100}
              value={slideValue}
              aria-label={t('player.unlock')}
              onChange={(e) => {
                const v = Number(e.target.value);
                setSlideValue(v);
                if (v >= 92) unlock();
              }}
              onPointerUp={() => {
                if (slideValue < 92) setSlideValue(0);
              }}
              onTouchEnd={() => {
                if (slideValue < 92) setSlideValue(0);
              }}
              className="oled-slider w-full h-10 relative z-10"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
