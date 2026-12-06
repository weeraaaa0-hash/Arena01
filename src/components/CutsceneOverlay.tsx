import React from 'react';
import {FastForward} from 'lucide-react';
import {HudSnapshot} from '../types/game';

interface CutsceneOverlayProps {
  active: boolean;
  phase: HudSnapshot['cutscenePhase'];
  progress: number;
  onSkip: () => void;
}

export const CutsceneOverlay: React.FC<CutsceneOverlayProps> = ({
  active,
  phase,
  progress,
  onSkip,
}) => {
  if (!active) return null;

  const showTitle =
    (phase === 'ascension' && progress >= 0.36) ||
    (phase === 'eruption' && progress <= 0.94);

  const isEruption = phase === 'eruption';
  const fadeOut = progress > 0.88 ? Math.max(0, 1 - (progress - 0.88) / 0.1) : 1;
  const flashOpacity =
    isEruption && progress < 0.72
      ? Math.max(0, 1 - (progress - 0.63) / 0.09) * 0.42
      : 0;

  return (
    <div className="fixed inset-0 z-40 pointer-events-none select-none overflow-hidden">
      {/* Subtle radial abyssal vignette (no backdrop-blur over WebGL) */}
      <div
        className="absolute inset-0 transition-opacity duration-300"
        style={{
          background: isEruption
            ? 'radial-gradient(circle at center, rgba(0,0,0,0) 42%, rgba(45,4,12,0.55) 82%, rgba(0,0,0,0.88) 100%)'
            : 'radial-gradient(circle at center, rgba(0,0,0,0) 46%, rgba(8,8,14,0.52) 84%, rgba(0,0,0,0.88) 100%)',
        }}
      />

      {/* Crimson shock flash on wing eruption */}
      {flashOpacity > 0.01 && (
        <div
          className="absolute inset-0 bg-red-600"
          style={{opacity: flashOpacity}}
        />
      )}

      {/* Top Cinema Letterbox Bar */}
      <div className="absolute inset-x-0 top-0 h-[11vh] min-h-[48px] max-h-[88px] bg-black border-b border-red-950/60 flex items-center justify-between px-4 sm:px-8">
        <div className="flex items-center gap-2.5 text-[11px] font-semibold tracking-[0.26em] uppercase text-red-400/80">
          <span className="h-2 w-2 rotate-45 bg-red-500 inline-block" />
          <span>
            {phase === 'awakening'
              ? 'AWAKENING'
              : phase === 'ascension'
                ? 'DARK ASCENSION'
                : 'ABYSSAL ERUPTION'}
          </span>
        </div>

        <button
          type="button"
          onClick={onSkip}
          className="pointer-events-auto flex items-center gap-1.5 rounded-lg border border-white/15 bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:border-red-500/60 hover:bg-red-950/50 hover:text-white transition-colors cursor-pointer"
        >
          <FastForward className="w-3.5 h-3.5 text-red-400" />
          <span>ข้ามคัดซีน (ESC)</span>
        </button>
      </div>

      {/* Dramatic Title Card */}
      {showTitle && (
        <div
          className="absolute inset-x-0 bottom-[14vh] flex flex-col items-center text-center px-4 transition-all duration-300"
          style={{
            opacity: fadeOut,
            transform: isEruption ? 'scale(1.04)' : 'scale(0.96)',
          }}
        >
          <div className="inline-flex items-center gap-3 mb-2">
            <span className="h-px w-10 sm:w-16 bg-gradient-to-r from-transparent to-red-500/90" />
            <span className="text-[10px] sm:text-xs font-bold tracking-[0.38em] uppercase text-red-400">
              ABYSSAL GOD ASCENSION
            </span>
            <span className="h-px w-10 sm:w-16 bg-gradient-to-l from-transparent to-red-500/90" />
          </div>

          <h2
            className="text-3xl sm:text-5xl font-black tracking-wide text-white"
            style={{
              textShadow: isEruption
                ? '0 0 28px rgba(239,68,68,0.85), 0 4px 16px rgba(0,0,0,0.95)'
                : '0 0 18px rgba(220,38,38,0.6), 0 4px 14px rgba(0,0,0,0.95)',
            }}
          >
            เทพทมิฬจุติ
          </h2>

          <p className="mt-1.5 text-xs sm:text-sm font-medium tracking-wider text-zinc-300/90">
            เพลิงอนธการและศาสตรากระบี่ไร้สิ้นสุดถูกปลดผนึกแล้ว
          </p>
        </div>
      )}

      {/* Bottom Cinema Letterbox Bar */}
      <div className="absolute inset-x-0 bottom-0 h-[11vh] min-h-[48px] max-h-[88px] bg-black border-t border-red-950/60 flex items-center justify-center px-6">
        <div className="w-48 sm:w-72 h-1 rounded-full bg-zinc-900 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-red-800 via-red-500 to-rose-400 transition-[width] duration-75"
            style={{width: `${Math.round(Math.min(1, Math.max(0, progress)) * 100)}%`}}
          />
        </div>
      </div>
    </div>
  );
};
