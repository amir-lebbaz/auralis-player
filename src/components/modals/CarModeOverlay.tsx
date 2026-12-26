import React from 'react';
import { Car, Pause, Play, SkipBack, SkipForward, X } from 'lucide-react';
import { useApp, usePlaybackTime } from '../../state/AppContext';
import { BidiText } from '../common/BidiText';
import { formatTime } from '../../utils/format';

export const CarModeOverlay: React.FC = () => {
  const {
    carModeOpen,
    setCarModeOpen,
    currentTrack,
    player,
    togglePlay,
    playNext,
    playPrevious,
    t,
  } = useApp();

  const currentTime = usePlaybackTime();
  if (!carModeOpen) return null;

  const progress =
    player.duration > 0 ? Math.min(100, Math.max(0, (currentTime / player.duration) * 100)) : 0;

  return (
    <div
      className="fixed inset-0 z-[90] flex flex-col justify-between bg-[var(--bg-oled)] text-[var(--text-primary)] p-5 sm:p-8 safe-top safe-bottom safe-x select-none"
      role="dialog"
      aria-modal="true"
      aria-label={t('player.carMode')}
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[var(--accent)]/15 border border-[var(--accent)]/40 flex items-center justify-center text-[var(--accent)] shrink-0">
            <Car size={26} />
          </div>
          <span className="text-lg sm:text-xl font-bold tracking-tight">
            {t('player.carMode')}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setCarModeOpen(false)}
          className="min-h-[64px] min-w-[64px] px-5 rounded-2xl bg-[var(--bg-obsidian)] hover:bg-[var(--bg-elevated)] border-2 border-[var(--border-strong)] text-[var(--text-primary)] flex items-center justify-center gap-2.5 text-base sm:text-lg font-bold active:scale-[0.97] transition cursor-pointer"
          aria-label={t('player.exitCarMode')}
        >
          <X size={26} />
          <span className="hidden sm:inline">{t('player.exitCarMode')}</span>
        </button>
      </div>

      {/* Track Info */}
      <div className="flex-1 flex flex-col items-center justify-center text-center px-2 py-6 min-h-0">
        {currentTrack ? (
          <>
            <BidiText
              as="h1"
              className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight max-w-3xl line-clamp-2 text-[var(--text-primary)]"
            >
              {currentTrack.title}
            </BidiText>
            <BidiText
              as="p"
              className="mt-4 text-xl sm:text-2xl font-medium text-[var(--text-secondary)] max-w-2xl line-clamp-1"
            >
              {currentTrack.artist || t('common.unknownArtist')}
            </BidiText>
          </>
        ) : (
          <p className="text-2xl sm:text-3xl font-semibold text-[var(--text-secondary)]">
            {t('queue.emptyTitle')}
          </p>
        )}

        {/* High-contrast progress bar */}
        <div className="w-full max-w-2xl mt-10 space-y-2.5">
          <div className="h-3 w-full rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-150"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-base sm:text-lg font-semibold tabular-nums text-[var(--text-secondary)]">
            <span>{formatTime(currentTime)}</span>
            <span>{formatTime(player.duration)}</span>
          </div>
        </div>
      </div>

      {/* Oversized Transport Controls (>= 64px) */}
      <div
        className="flex items-center justify-center gap-5 sm:gap-10 pb-2"
        dir="ltr"
      >
        <button
          type="button"
          onClick={() => void playPrevious()}
          aria-label={t('player.previous')}
          className="w-20 h-20 sm:w-24 sm:h-24 min-w-[64px] min-h-[64px] rounded-full bg-[var(--bg-obsidian)] hover:bg-[var(--bg-elevated)] border-2 border-[var(--border-strong)] text-[var(--text-primary)] flex items-center justify-center active:scale-95 transition cursor-pointer"
        >
          <SkipBack size={36} className="fill-current" />
        </button>

        <button
          type="button"
          onClick={() => void togglePlay()}
          aria-label={player.isPlaying ? t('player.pause') : t('player.play')}
          className="w-28 h-28 sm:w-32 sm:h-32 min-w-[64px] min-h-[64px] rounded-full bg-[var(--accent)] text-[#050507] flex items-center justify-center shadow-2xl active:scale-95 transition cursor-pointer"
          style={{
            boxShadow: '0 0 40px rgba(var(--accent-rgb), 0.35)',
          }}
        >
          {player.isPlaying ? (
            <Pause size={48} className="fill-current" />
          ) : (
            <Play size={48} className="fill-current ms-1.5" />
          )}
        </button>

        <button
          type="button"
          onClick={() => void playNext()}
          aria-label={t('player.next')}
          className="w-20 h-20 sm:w-24 sm:h-24 min-w-[64px] min-h-[64px] rounded-full bg-[var(--bg-obsidian)] hover:bg-[var(--bg-elevated)] border-2 border-[var(--border-strong)] text-[var(--text-primary)] flex items-center justify-center active:scale-95 transition cursor-pointer"
        >
          <SkipForward size={36} className="fill-current" />
        </button>
      </div>
    </div>
  );
};
