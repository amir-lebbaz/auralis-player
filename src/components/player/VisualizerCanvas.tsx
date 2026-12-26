import React, { useEffect, useRef } from 'react';
import { audioEngine } from '../../audio/AudioEngine';
import { useApp } from '../../state/AppContext';

interface VisualizerCanvasProps {
  variant?: 'mini' | 'full';
  className?: string;
}

/**
 * Lightweight 60fps HTML5 Canvas frequency visualizer driven by AnalyserNode.
 * Dynamically tinted with the active track's extracted accent color.
 * Pauses requestAnimationFrame when document is hidden to save battery.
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
    let rafId = 0;
    let idlePhase = 0;
    let disposed = false;

    let cachedWidth = 0;
    let cachedHeight = 0;
    let cachedGrad: CanvasGradient | null = null;
    let freqBuffer: Uint8Array<ArrayBuffer> | null = null;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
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
    };

    const draw = () => {
      if (disposed || document.visibilityState === 'hidden') {
        rafId = 0;
        return;
      }

      const width = cachedWidth;
      const height = cachedHeight;
      if (width > 0 && height > 0) {
        ctx.clearRect(0, 0, width, height);

        const analyser = audioEngine.getAnalyserNode();
        const barCount = variant === 'mini' ? 18 : 44;
        const gap = variant === 'mini' ? 2 : 3;
        const barWidth = Math.max(2, (width - gap * (barCount - 1)) / barCount);

        let hasFreq = false;
        if (analyser && player.isPlaying) {
          if (!freqBuffer || freqBuffer.length !== analyser.frequencyBinCount) {
            freqBuffer = new Uint8Array(analyser.frequencyBinCount) as Uint8Array<ArrayBuffer>;
          }
          analyser.getByteFrequencyData(freqBuffer);
          hasFreq = true;
        }

        if (cachedGrad) ctx.fillStyle = cachedGrad;

        idlePhase += 0.035;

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

      if (player.isPlaying) {
        rafId = requestAnimationFrame(draw);
      } else {
        rafId = 0;
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        stopLoop();
      } else if (player.isPlaying && !rafId && !disposed) {
        rafId = requestAnimationFrame(draw);
      } else if (!disposed) {
        draw();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    if (document.visibilityState !== 'hidden') {
      draw();
    }

    return () => {
      disposed = true;
      stopLoop();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      ro.disconnect();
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
