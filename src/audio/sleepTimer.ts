import { audioEngine } from './AudioEngine';

export interface SleepTimerSnapshot {
  active: boolean;
  mode: 'minutes' | 'end-of-track' | null;
  remainingSec: number;
  totalSec: number;
}

type SleepListener = (snap: SleepTimerSnapshot) => void;

const FADE_WINDOW_SEC = 30;

/**
 * Smart Sleep Timer with smooth 30-second fade-out before pausing.
 * Restores original master volume factor automatically for next playback.
 */
export class SleepTimer {
  private timerId: number | null = null;
  private endsAt = 0;
  private listeners = new Set<SleepListener>();
  private state: SleepTimerSnapshot = {
    active: false,
    mode: null,
    remainingSec: 0,
    totalSec: 0,
  };

  subscribe(cb: SleepListener): () => void {
    this.listeners.add(cb);
    cb(this.state);
    return () => {
      this.listeners.delete(cb);
    };
  }

  private emit(next: SleepTimerSnapshot): void {
    this.state = next;
    for (const cb of this.listeners) cb(next);
  }

  startMinutes(minutes: number): void {
    this.cancel();
    const totalSec = Math.max(1, Math.round(minutes * 60));
    this.endsAt = Date.now() + totalSec * 1000;
    this.emit({ active: true, mode: 'minutes', remainingSec: totalSec, totalSec });

    this.timerId = window.setInterval(() => {
      const rem = Math.max(0, (this.endsAt - Date.now()) / 1000);
      if (rem <= FADE_WINDOW_SEC) {
        const factor = Math.max(0, rem / Math.min(FADE_WINDOW_SEC, totalSec));
        audioEngine.setSleepFadeFactor(factor);
      } else {
        audioEngine.setSleepFadeFactor(1.0);
      }

      if (rem <= 0.1) {
        audioEngine.pause();
        this.cancel();
        // Restore full volume factor shortly after pause so next play is audible
        window.setTimeout(() => audioEngine.setSleepFadeFactor(1.0), 300);
        return;
      }

      this.emit({
        active: true,
        mode: 'minutes',
        remainingSec: Math.ceil(rem),
        totalSec,
      });
    }, 500);
  }

  startEndOfTrack(): void {
    this.cancel();
    this.emit({ active: true, mode: 'end-of-track', remainingSec: 0, totalSec: 0 });
  }

  /** Called by player ended hook when mode === 'end-of-track'. */
  consumeEndOfTrack(): boolean {
    if (this.state.active && this.state.mode === 'end-of-track') {
      audioEngine.pause();
      this.cancel();
      return true;
    }
    return false;
  }

  cancel(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    audioEngine.setSleepFadeFactor(1.0);
    this.emit({ active: false, mode: null, remainingSec: 0, totalSec: 0 });
  }
}

export const sleepTimer = new SleepTimer();
