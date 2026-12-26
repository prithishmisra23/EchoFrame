'use client';

import React, { useEffect, useRef } from 'react';
import { useTheme } from '@/lib/theme';

interface AudioWaveformProps {
  isActive: boolean;
  frequencyData?: Uint8Array;
}

export function AudioWaveform({ isActive }: AudioWaveformProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const styles = getComputedStyle(document.documentElement);
    const accent = styles.getPropertyValue('--accent').trim() || '#4F46E5';
    const borderSubtle = styles.getPropertyValue('--border-strong').trim() || '#D1D6E0';
    const textTertiary = styles.getPropertyValue('--text-tertiary').trim() || '#8792A2';

    let animationFrameId: number;
    let phase = 0;

    const render = () => {
      const width = canvas.width;
      const height = canvas.height;
      const centerY = height / 2;

      ctx.clearRect(0, 0, width, height);

      // Clean baseline
      ctx.beginPath();
      ctx.strokeStyle = borderSubtle;
      ctx.lineWidth = 1;
      ctx.moveTo(0, centerY);
      ctx.lineTo(width, centerY);
      ctx.stroke();

      const barCount = 44;
      const gap = width / barCount;
      const barWidth = Math.max(3, Math.floor(gap * 0.45));

      for (let i = 0; i < barCount; i++) {
        const x = i * gap + (gap - barWidth) / 2;
        const envelope = Math.sin(((i + 0.5) / barCount) * Math.PI);
        const amplitude = isActive
          ? (8 + Math.abs(Math.sin(phase + i * 0.45)) * 22 + Math.abs(Math.cos(phase * 1.4 - i * 0.3)) * 10) *
            envelope
          : (3 + Math.abs(Math.sin(phase * 0.5 + i * 0.3)) * 4) * envelope;

        const barHeight = Math.max(4, Math.round(amplitude * 2));
        const y = Math.round(centerY - barHeight / 2);

        ctx.fillStyle = isActive ? accent : textTertiary;
        ctx.globalAlpha = isActive ? 0.45 + 0.55 * envelope : 0.35;
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, 2);
        ctx.fill();
      }

      ctx.globalAlpha = 1;
      phase += isActive ? 0.12 : 0.03;
      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, [isActive, resolvedTheme]);

  return (
    <div
      className="relative w-full h-16 flex items-center justify-center rounded-[10px] px-3"
      style={{
        background: 'var(--bg-surface-0)',
        border: '1px solid var(--border-subtle)',
      }}
      aria-label={isActive ? 'Audio capture active' : 'Audio waveform idle'}
    >
      <canvas ref={canvasRef} width={560} height={64} className="w-full h-full max-w-xl" />
    </div>
  );
}
