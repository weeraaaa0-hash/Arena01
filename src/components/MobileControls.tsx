import { useRef, useState } from 'react';
import { Crown, Sparkles, Wind } from 'lucide-react';

interface MobileControlsProps {
  onMove: (x: number, y: number) => void;
  onAttack: () => void;
  onDodge: () => void;
  onActivateGodMode: () => void;
  godModeActive: boolean;
  godModeRemaining: number;
  godModeCooldown: number;
}

export function MobileControls({
  onMove,
  onAttack,
  onDodge,
  onActivateGodMode,
  godModeActive,
  godModeRemaining,
  godModeCooldown,
}: MobileControlsProps) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const maxRadius = 40;

  const updateStick = (clientX: number, clientY: number) => {
    const pad = padRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }

    setKnob({ x: dx, y: dy });
    onMove(dx / maxRadius, -dy / maxRadius);
  };

  const resetStick = () => {
    pointerIdRef.current = null;
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  };

  const godOnCd = !godModeActive && godModeCooldown > 0.05;

  return (
    <>
      {/* Bottom-Left Virtual Analog Joystick */}
      <div className="fixed bottom-20 sm:bottom-6 left-3 sm:left-6 z-30 select-none touch-none">
        <div
          ref={padRef}
          onPointerDown={(e) => {
            e.stopPropagation();
            if (pointerIdRef.current !== null) return;
            pointerIdRef.current = e.pointerId;
            e.currentTarget.setPointerCapture(e.pointerId);
            updateStick(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (pointerIdRef.current !== e.pointerId) return;
            updateStick(e.clientX, e.clientY);
          }}
          onPointerUp={(e) => {
            if (pointerIdRef.current !== e.pointerId) return;
            resetStick();
          }}
          onPointerCancel={(e) => {
            if (pointerIdRef.current !== e.pointerId) return;
            resetStick();
          }}
          className="relative w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-slate-950/85 border border-white/15 flex items-center justify-center shadow-2xl cursor-grab active:cursor-grabbing"
          aria-label="Virtual movement joystick"
        >
          <div className="absolute inset-3 rounded-full border border-white/10 pointer-events-none" />
          <div
            className="w-12 h-12 rounded-full bg-slate-800/95 border-2 border-red-500/70 shadow-lg pointer-events-none flex items-center justify-center"
            style={{
              transform: `translate(${knob.x}px, ${knob.y}px)`,
            }}
          >
            <div className="w-4 h-4 rounded-full bg-red-400/80" />
          </div>
        </div>
        <div className="mt-1 text-center text-[10px] font-medium text-slate-400 pointer-events-none">
          ลากเพื่อเดิน
        </div>
      </div>

      {/* Bottom-Right Mobile Combat Cluster (sits cleanly below RightSkillPanel) */}
      <div className="fixed bottom-20 sm:bottom-6 right-3 sm:right-6 z-30 flex items-end gap-2.5 select-none touch-none">
        <div className="flex flex-col items-end gap-2">
          {/* Dark God Mode Ascension Touch Button */}
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onActivateGodMode();
            }}
            disabled={godOnCd}
            className={`relative w-14 h-14 rounded-full border-2 flex flex-col items-center justify-center shadow-xl active:scale-95 transition-transform ${
              godModeActive
                ? 'bg-red-950/90 border-red-400 text-red-200 shadow-[0_0_20px_rgba(220,38,38,0.75)]'
                : godOnCd
                  ? 'bg-slate-900/90 border-slate-700 text-slate-500'
                  : 'bg-zinc-950/95 border-red-500/80 text-red-400'
            }`}
            aria-label="Dark God Mode Transformation"
          >
            <Crown className="w-5 h-5" />
            <span className="text-[9px] font-bold leading-none mt-0.5">
              {godModeActive
                ? `${godModeRemaining.toFixed(0)}s`
                : godOnCd
                  ? `${godModeCooldown.toFixed(0)}s`
                  : 'เทพทมิฬ'}
            </span>
          </button>

          {/* Dodge / Dash Touch Button */}
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onDodge();
            }}
            className="w-14 h-14 rounded-full bg-slate-950/90 border border-sky-400/60 text-sky-200 flex flex-col items-center justify-center shadow-xl active:scale-95 transition-transform"
            aria-label="Dash"
          >
            <Wind className="w-5 h-5" />
            <span className="text-[9px] font-medium leading-none mt-0.5">พุ่งหลบ</span>
          </button>
        </div>

        {/* Large Primary Attack Button */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onAttack();
          }}
          className={`w-[74px] h-[74px] rounded-full border-2 flex flex-col items-center justify-center shadow-2xl active:scale-92 transition-transform ${
            godModeActive
              ? 'bg-red-950/90 border-red-400 text-red-100 shadow-[0_0_22px_rgba(220,38,38,0.65)]'
              : 'bg-slate-950/92 border-amber-400/75 text-amber-300'
          }`}
          aria-label="Basic Attack"
        >
          <Sparkles className="w-6 h-6" />
          <span className="text-[11px] font-display font-bold leading-none mt-1">โจมตี</span>
        </button>
      </div>
    </>
  );
}
