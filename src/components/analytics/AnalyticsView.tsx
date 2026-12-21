import React, { useEffect, useMemo, useState } from 'react';
import { BarChart3, Clock, Flame, Play, RotateCcw, Sparkles, User } from 'lucide-react';
import { useApp } from '../../state/AppContext';
import {
  computeAnalyticsSummary,
  getAllPlayHistory,
  resetPlayHistory,
} from '../../analytics';
import type { PlayHistoryRecord } from '../../storage/db';
import { BidiText } from '../common/BidiText';
import { CoverArt } from '../common/CoverArt';

function formatHoursMinutes(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hrs > 0) return `${hrs}h ${remMins}m`;
  if (mins > 0) return `${mins}m`;
  return `${Math.round(totalSec)}s`;
}

export const AnalyticsView: React.FC = () => {
  const { tracks, coverUrls, playTrack, notify } = useApp();
  const [history, setHistory] = useState<PlayHistoryRecord[]>([]);
  const [confirmReset, setConfirmReset] = useState(false);

  const load = () => {
    void getAllPlayHistory().then(setHistory);
  };

  useEffect(() => {
    load();
  }, [tracks.length]);

  const summary = useMemo(() => computeAnalyticsSummary(tracks, history), [tracks, history]);
  const maxHour = Math.max(1, ...summary.peakHours);

  const handleReset = async () => {
    await resetPlayHistory();
    setHistory([]);
    setConfirmReset(false);
    notify('Offline listening analytics reset', 'info');
  };

  return (
    <div className="px-4 sm:px-6 lg:px-8 py-5 max-w-6xl mx-auto w-full space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Offline Insights
          </h1>
          <p className="text-xs sm:text-sm text-[#8E8E98] mt-1">
            Private local play history stored in IndexedDB · Zero telemetry
          </p>
        </div>

        <button
          type="button"
          disabled={history.length === 0}
          onClick={() => setConfirmReset(true)}
          className="self-start sm:self-auto flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/6 hover:bg-rose-500/15 border border-white/10 text-xs font-medium text-[#8E8E98] hover:text-rose-300 disabled:opacity-40 cursor-pointer"
        >
          <RotateCcw size={13} />
          <span>Reset Analytics</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-[#0E0E12] border border-white/8 p-4">
          <div className="flex items-center gap-1.5 text-[11px] text-[#8E8E98]">
            <Clock size={13} className="text-[var(--accent)]" /> Total Listening Time
          </div>
          <div className="text-xl sm:text-2xl font-bold text-white mt-2 tabular-nums">
            {formatHoursMinutes(summary.totalListeningSec)}
          </div>
        </div>

        <div className="rounded-2xl bg-[#0E0E12] border border-white/8 p-4">
          <div className="flex items-center gap-1.5 text-[11px] text-[#8E8E98]">
            <Flame size={13} className="text-amber-400" /> Valid Plays
          </div>
          <div className="text-xl sm:text-2xl font-bold text-white mt-2 tabular-nums">
            {summary.totalPlays}
          </div>
        </div>

        <div className="rounded-2xl bg-[#0E0E12] border border-white/8 p-4">
          <div className="flex items-center gap-1.5 text-[11px] text-[#8E8E98]">
            <Sparkles size={13} className="text-emerald-400" /> Most Used Preset
          </div>
          <div className="text-lg sm:text-xl font-bold text-white mt-2 truncate capitalize">
            {summary.mostUsedPreset ? summary.mostUsedPreset.preset.replace('-', ' ') : '—'}
          </div>
        </div>

        <div className="rounded-2xl bg-[#0E0E12] border border-white/8 p-4">
          <div className="flex items-center gap-1.5 text-[11px] text-[#8E8E98]">
            <User size={13} className="text-sky-400" /> Top Artist
          </div>
          <BidiText as="div" className="text-lg sm:text-xl font-bold text-white mt-2 truncate">
            {summary.topArtists[0]?.artist ?? '—'}
          </BidiText>
        </div>
      </div>

      {/* Peak Listening Hours (24h Bar Chart) */}
      <div className="rounded-2xl bg-[#0E0E12] border border-white/8 p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-white mb-4">
          <BarChart3 size={16} className="text-[var(--accent)]" />
          <span>Peak Listening Hours (24h)</span>
        </div>
        <div className="grid grid-cols-12 sm:grid-cols-24 gap-1 h-28 items-end">
          {summary.peakHours.map((count, hour) => {
            const pct = Math.max(6, Math.round((count / maxHour) * 100));
            return (
              <div key={hour} className="flex flex-col items-center gap-1 h-full justify-end">
                <div
                  title={`${hour}:00 — ${count} plays`}
                  className={`w-full rounded-t transition-all ${
                    count > 0 ? 'bg-[var(--accent)]' : 'bg-white/8'
                  }`}
                  style={{ height: `${count > 0 ? pct : 6}%` }}
                />
                {hour % 6 === 0 && (
                  <span className="text-[9px] text-[#5C5C66] tabular-nums">{hour}h</span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Top Tracks & Top Artists */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-[#0E0E12] border border-white/8 p-5 space-y-3">
          <h2 className="text-sm font-semibold text-white">Top 10 Tracks</h2>
          {summary.topTracks.length === 0 ? (
            <p className="text-xs text-[#5C5C66] py-6 text-center">
              Listen to a track for 30s (or 50%) to start tracking your offline wrapped stats.
            </p>
          ) : (
            <div className="space-y-2">
              {summary.topTracks.map(({ track, plays, listeningSec }, idx) => (
                <button
                  key={track.id}
                  type="button"
                  onClick={() => void playTrack(track.id)}
                  className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-white/5 text-left transition cursor-pointer"
                >
                  <span className="w-5 text-xs font-semibold tabular-nums text-[#5C5C66] shrink-0">
                    {idx + 1}
                  </span>
                  <CoverArt
                    coverUrl={track.coverId ? coverUrls[track.coverId] : undefined}
                    seed={track.gradientSeed}
                    alt={track.title}
                    className="w-9 h-9 rounded-lg"
                    iconSize={14}
                  />
                  <div className="flex-1 min-w-0">
                    <BidiText as="div" className="text-xs font-semibold text-white truncate">
                      {track.title}
                    </BidiText>
                    <BidiText as="div" className="text-[11px] text-[#8E8E98] truncate">
                      {track.artist}
                    </BidiText>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-semibold text-white tabular-nums">{plays}x</div>
                    <div className="text-[10px] text-[#5C5C66] tabular-nums">
                      {formatHoursMinutes(listeningSec)}
                    </div>
                  </div>
                  <Play size={12} className="text-[#5C5C66] shrink-0 hidden sm:block" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-[#0E0E12] border border-white/8 p-5 space-y-3">
          <h2 className="text-sm font-semibold text-white">Top Artists</h2>
          {summary.topArtists.length === 0 ? (
            <p className="text-xs text-[#5C5C66] py-6 text-center">No artist plays recorded yet.</p>
          ) : (
            <div className="space-y-2.5">
              {summary.topArtists.map(({ artist, plays, listeningSec }) => {
                const widthPct = Math.max(
                  10,
                  Math.round((plays / summary.topArtists[0].plays) * 100)
                );
                return (
                  <div key={artist} className="space-y-1">
                    <div className="flex justify-between text-xs gap-2">
                      <BidiText as="span" className="font-medium text-white truncate">
                        {artist}
                      </BidiText>
                      <span className="text-[#8E8E98] tabular-nums shrink-0">
                        {plays} plays · {formatHoursMinutes(listeningSec)}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/8 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--accent)]"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Confirmation Modal */}
      {confirmReset && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setConfirmReset(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-[#0E0E12] border border-white/12 p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-white">Reset Analytics?</h3>
            <p className="text-xs text-[#8E8E98] leading-relaxed">
              This clears only your offline play history. Your audio library, cover art, playlists, and lyrics will stay completely untouched.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3.5 py-1.5 rounded-lg text-xs text-[#8E8E98] hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleReset()}
                className="px-4 py-1.5 rounded-lg bg-rose-500 text-white text-xs font-semibold cursor-pointer"
              >
                Reset
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
