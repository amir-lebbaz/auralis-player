import React, { useRef, useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical, ListMusic, Trash2, X } from 'lucide-react';
import { useApp } from '../../state/AppContext';
import { CoverArt } from '../common/CoverArt';
import { BidiText } from '../common/BidiText';
import { formatTime } from '../../utils/format';

interface QueueDrawerProps {
  mode: 'panel' | 'page';
  onClose?: () => void;
}

export const QueueDrawer: React.FC<QueueDrawerProps> = ({ mode, onClose }) => {
  const {
    queueTracks,
    currentTrack,
    coverUrls,
    player,
    playTrack,
    removeFromQueue,
    clearQueue,
    reorderQueue,
    t,
  } = useApp();

  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [overIdx, setOverIdx] = useState<number | null>(null);
  const pointerDragRef = useRef<{ fromIndex: number; currentOver: number } | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const findRowIndexAtY = (clientY: number): number | null => {
    const el = listRef.current;
    if (!el) return null;
    const items = el.querySelectorAll<HTMLElement>('[data-queue-index]');
    for (let i = 0; i < items.length; i++) {
      const rect = items[i].getBoundingClientRect();
      if (clientY >= rect.top && clientY <= rect.bottom) {
        const idx = Number(items[i].dataset.queueIndex);
        return Number.isFinite(idx) ? idx : null;
      }
    }
    return null;
  };

  const handleGripPointerDown = (e: React.PointerEvent<HTMLSpanElement>, index: number) => {
    if (e.pointerType === 'mouse') return; // let native HTML5 drag handle mouse
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    pointerDragRef.current = { fromIndex: index, currentOver: index };
    setDragIdx(index);
    setOverIdx(index);
  };

  const handleGripPointerMove = (e: React.PointerEvent<HTMLSpanElement>) => {
    if (!pointerDragRef.current) return;
    e.preventDefault();
    const targetIdx = findRowIndexAtY(e.clientY);
    if (targetIdx !== null && targetIdx !== pointerDragRef.current.currentOver) {
      pointerDragRef.current.currentOver = targetIdx;
      setOverIdx(targetIdx);
    }
  };

  const handleGripPointerUp = (e: React.PointerEvent<HTMLSpanElement>) => {
    const active = pointerDragRef.current;
    pointerDragRef.current = null;
    if (!active) return;

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (active.fromIndex !== active.currentOver) {
      reorderQueue(active.fromIndex, active.currentOver);
    }
    setDragIdx(null);
    setOverIdx(null);
  };

  return (
    <div
      className={`flex flex-col h-full min-h-0 ${
        mode === 'panel'
          ? 'bg-[var(--bg-obsidian)] border-s border-[var(--border-subtle)] w-full'
          : 'bg-transparent w-full'
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-4 border-b border-[var(--border-subtle)] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <ListMusic size={18} className="text-[var(--accent)] shrink-0" />
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[var(--text-primary)] truncate">
              {t('queue.title')}
            </h2>
            <p className="text-[11px] text-[var(--text-secondary)]">
              {queueTracks.length}{' '}
              {queueTracks.length === 1 ? t('common.track') : t('common.tracks')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {queueTracks.length > 0 && (
            <button
              type="button"
              onClick={clearQueue}
              className="min-h-[36px] px-2.5 py-1 rounded-lg text-[11px] font-medium text-[var(--text-secondary)] hover:text-rose-300 hover:bg-rose-500/10 border border-transparent hover:border-rose-400/25 transition cursor-pointer"
            >
              {t('common.clear')}
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label={t('common.close')}
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition cursor-pointer"
            >
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      {/* Queue Items */}
      <div ref={listRef} className="flex-1 overflow-y-auto oled-scroll p-3 space-y-1">
        {queueTracks.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full min-h-[220px] text-center px-6 text-[var(--text-muted)]">
            <ListMusic size={34} className="mb-3 opacity-60" />
            <p className="text-sm font-medium text-[var(--text-secondary)]">
              {t('queue.emptyTitle')}
            </p>
            <p className="text-xs mt-1">{t('queue.emptySubtitle')}</p>
          </div>
        ) : (
          queueTracks.map((track, index) => {
            const isActive = currentTrack?.id === track.id;
            const coverUrl = track.coverId ? coverUrls[track.coverId] : undefined;
            const isDropTarget = overIdx === index && dragIdx !== null && dragIdx !== index;
            const isDraggingThis = dragIdx === index;

            return (
              <div
                key={`${track.id}-${index}`}
                data-queue-index={index}
                draggable
                onDragStart={() => setDragIdx(index)}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (overIdx !== index) setOverIdx(index);
                }}
                onDragLeave={() => {
                  if (overIdx === index) setOverIdx(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragIdx !== null && dragIdx !== index) {
                    reorderQueue(dragIdx, index);
                  }
                  setDragIdx(null);
                  setOverIdx(null);
                }}
                onDragEnd={() => {
                  setDragIdx(null);
                  setOverIdx(null);
                }}
                className={`group flex items-center gap-2 p-2 rounded-xl border transition select-none ${
                  isDraggingThis
                    ? 'bg-[var(--bg-elevated)] border-[var(--accent)]/60 scale-[1.01] opacity-90'
                    : isActive
                      ? 'bg-[var(--accent)]/12 border-[var(--accent)]/35'
                      : 'bg-transparent border-transparent hover:bg-[var(--bg-elevated)]/60'
                } ${isDropTarget ? 'border-t-2 border-t-[var(--accent)]' : ''}`}
              >
                <span
                  onPointerDown={(e) => handleGripPointerDown(e, index)}
                  onPointerMove={handleGripPointerMove}
                  onPointerUp={handleGripPointerUp}
                  onPointerCancel={handleGripPointerUp}
                  style={{ touchAction: 'none' }}
                  className="min-w-[28px] min-h-[36px] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-secondary)] cursor-grab active:cursor-grabbing shrink-0"
                  title="Drag to reorder"
                >
                  <GripVertical size={15} />
                </span>

                <button
                  type="button"
                  onClick={() => void playTrack(track.id)}
                  className="flex items-center gap-2.5 flex-1 min-w-0 text-start cursor-pointer"
                >
                  <CoverArt
                    coverUrl={coverUrl}
                    seed={track.gradientSeed}
                    alt={track.title}
                    className="w-9 h-9 rounded-lg"
                    iconSize={14}
                  />
                  <div className="min-w-0 flex-1">
                    <BidiText
                      as="div"
                      className={`text-xs font-semibold truncate ${
                        isActive ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {track.title}
                    </BidiText>
                    <div className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)] mt-0.5 min-w-0">
                      <BidiText as="span" className="truncate">
                        {track.artist}
                      </BidiText>
                      <span className="shrink-0 tabular-nums text-[var(--text-muted)]">
                        {formatTime(track.duration)}
                      </span>
                      {isActive && player.isPlaying && (
                        <span className="shrink-0 w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-pulse" />
                      )}
                    </div>
                  </div>
                </button>

                {/* Reorder + Remove Controls */}
                <div className="flex items-center gap-0.5 shrink-0 opacity-85 sm:opacity-0 sm:group-hover:opacity-100 transition">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => reorderQueue(index, index - 1)}
                    aria-label="Move up"
                    className="min-w-[28px] min-h-[36px] flex items-center justify-center rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-25 cursor-pointer"
                  >
                    <ArrowUp size={13} />
                  </button>
                  <button
                    type="button"
                    disabled={index === queueTracks.length - 1}
                    onClick={() => reorderQueue(index, index + 1)}
                    aria-label="Move down"
                    className="min-w-[28px] min-h-[36px] flex items-center justify-center rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-25 cursor-pointer"
                  >
                    <ArrowDown size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeFromQueue(index)}
                    aria-label={t('common.delete')}
                    className="min-w-[28px] min-h-[36px] flex items-center justify-center rounded text-[var(--text-secondary)] hover:text-rose-300 cursor-pointer"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
