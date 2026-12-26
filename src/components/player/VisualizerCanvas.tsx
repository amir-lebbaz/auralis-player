import React, { useEffect, useRef } from 'react';
import { audioEngine } from '../../audio/AudioEngine';
import { isNativeAndroid } from '../../native';
import { useApp } from '../../state/AppContext';

interface VisualizerCanvasProps {
  variant?: 'mini' | 'full';
  className?: string;
}

const MIN_FRAME_INTERVAL_MS = 33; // max 30 fps

/**
 * Lightweight 30fps HTML5 Canvas frequency visualizer driven by a ref-counted
 * parallel AnalyserNode tap (masterGain -> analyser, never in the audio output path).
 * - Capped DPR: 1 on native Android, 1.5 on desktop web
 * - Pauses automatically when document is hidden OR canvas is scrolled out of view
 */
export const VisualizerCanvas: React.FC<VisualizerCanvasProps> = ({
  variant = 'full',
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { player, currentTrack } = useApp();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const accentHex = currentTrack?.accentColor || '#00E5FF';
    const dpr = isNativeAndroid() ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
    let rafId = 0;
    let idlePhase = 0;
    let disposed = false;
    let inView = true;
    let lastDrawMs = 0;
    let hasAnalyserLock = false;

    let cachedWidth = 0;
    let cachedHeight = 0;
    let cachedGrad: CanvasGradient | null = null;
    let freqBuffer: Uint8Array<ArrayBuffer> | null = null;
    let activeAnalyser: AnalyserNode | null = null;

    const syncAnalyserLock = (shouldAcquire: boolean) => {
      if (shouldAcquire && !hasAnalyserLock) {
        hasAnalyserLock = true;
        activeAnalyser = audioEngine.acquireAnalyser();
      } else if (!shouldAcquire && hasAnalyserLock) {
        hasAnalyserLock = false;
        activeAnalyser = null;
        audioEngine.releaseAnalyser();
      }
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      cachedWidth = rect.width;
      cachedHeight = rect.height;
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const grad = ctx.createLinearGradient(0, cachedHeight, 0, 0);
      grad.addColorStop(0, `${accentHex}55`);
      grad.addColorStop(0.55, `${accentHex}cc`);
      grad.addColorStop(1, '#ffffff');
      cachedGrad = grad;
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const stopLoop = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      syncAnalyserLock(false);
    };

    const renderFrame = (nowMs: number) => {
      const width = cachedWidth;
      const height = cachedHeight;
      if (width > 0 && height > 0) {
        ctx.clearRect(0, 0, width, height);

        const barCount = variant === 'mini' ? 18 : 44;
        const gap = variant === 'mini' ? 2 : 3;
        const barWidth = Math.max(2, (width - gap * (barCount - 1)) / barCount);

        let hasFreq = false;
        if (activeAnalyser && player.isPlaying) {
          if (!freqBuffer || freqBuffer.length !== activeAnalyser.frequencyBinCount) {
            freqBuffer = new Uint8Array(activeAnalyser.frequencyBinCount) as Uint8Array<ArrayBuffer>;
          }
          activeAnalyser.getByteFrequencyData(freqBuffer);
          hasFreq = true;
        }

        if (cachedGrad) ctx.fillStyle = cachedGrad;
        idlePhase += 0.06;

        for (let i = 0; i < barCount; i++) {
          let norm = 0.08;
          if (hasFreq && freqBuffer) {
            const binIdx = Math.min(
              freqBuffer.length - 1,
              Math.floor((i / barCount) * (freqBuffer.length * 0.72))
            );
            norm = Math.max(0.06, freqBuffer[binIdx] / 255);
          } else {
            norm = 0.08 + 0.05 * Math.sin(idlePhase + i * 0.45);
          }

          const barHeight = Math.max(3, norm * height * (variant === 'mini' ? 0.9 : 0.92));
          const x = i * (barWidth + gap);
          const y = variant === 'mini' ? height - barHeight : (height - barHeight) / 2;
          const radius = Math.min(barWidth / 2, 4);

          ctx.beginPath();
          ctx.roundRect(x, y, barWidth, barHeight, radius);
          ctx.fill();
        }
      }
      lastDrawMs = nowMs;
    };

    const canAnimate = () =>
      !disposed && inView && document.visibilityState !== 'hidden' && player.isPlaying;

    const tick = (nowMs: number) => {
      if (!canAnimate()) {
        stopLoop();
        return;
      }
      if (nowMs - lastDrawMs >= MIN_FRAME_INTERVAL_MS) {
        renderFrame(nowMs);
      }
      rafId = requestAnimationFrame(tick);
    };

    const startIfActive = () => {
      if (canAnimate()) {
        syncAnalyserLock(true);
        if (!rafId) {
          rafId = requestAnimationFrame(tick);
        }
      } else {
        stopLoop();
        if (!disposed && inView && document.visibilityState !== 'hidden') {
          renderFrame(performance.now());
        }
      }
    };

    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              inView = entries.some((entry) => entry.isIntersecting);
              startIfActive();
            },
            { threshold: 0.01 }
          )
        : null;
    if (io) io.observe(canvas);

    const handleVisibilityChange = () => {
      startIfActive();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    startIfActive();

    return () => {
      disposed = true;
      stopLoop();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      ro.disconnect();
      io?.disconnect();
    };
  }, [player.isPlaying, currentTrack?.accentColor, variant]);

  return (
    <canvas
      ref={canvasRef}
      className={`block w-full h-full ${className}`}
      aria-label="Audio frequency visualizer"
    />
  );
};
