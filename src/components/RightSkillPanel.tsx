import {
  Droplets,
  Flame,
  Mountain,
  ShieldAlert,
  Sparkles,
  Wind,
  Zap,
} from 'lucide-react';
import {
  ElementStanceId,
  SkillSlot,
  getElementStance,
} from '../types/game';

interface RightSkillPanelProps {
  activeElement: ElementStanceId;
  cooldowns: Record<SkillSlot, number>;
  activeSkill: SkillSlot | null;
  godModeActive: boolean;
  mobileControls: boolean;
  onCastSkill: (slot: SkillSlot) => void;
}

const STANCE_BUTTON_STYLES: Record<
  ElementStanceId,
  {
    borderReady: string;
    borderActive: string;
    glow: string;
    badge: string;
    icon: string;
    bar: string;
  }
> = {
  earth: {
    borderReady: 'border-yellow-500/75 hover:border-yellow-300 bg-slate-950/92',
    borderActive: 'border-yellow-300 bg-yellow-950/90',
    glow: 'shadow-[0_0_22px_rgba(234,179,8,0.45)]',
    badge: 'bg-yellow-500/20 text-yellow-300 border-yellow-400/40',
    icon: 'text-yellow-400',
    bar: 'bg-yellow-400',
  },
  water: {
    borderReady: 'border-sky-500/75 hover:border-sky-300 bg-slate-950/92',
    borderActive: 'border-sky-300 bg-sky-950/90',
    glow: 'shadow-[0_0_22px_rgba(56,189,248,0.45)]',
    badge: 'bg-sky-500/20 text-sky-300 border-sky-400/40',
    icon: 'text-sky-400',
    bar: 'bg-sky-400',
  },
  wind: {
    borderReady: 'border-emerald-500/75 hover:border-emerald-300 bg-slate-950/92',
    borderActive: 'border-emerald-300 bg-emerald-950/90',
    glow: 'shadow-[0_0_22px_rgba(16,185,129,0.45)]',
    badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40',
    icon: 'text-emerald-400',
    bar: 'bg-emerald-400',
  },
  fire: {
    borderReady: 'border-orange-500/80 hover:border-amber-300 bg-slate-950/92',
    borderActive: 'border-amber-300 bg-orange-950/90',
    glow: 'shadow-[0_0_24px_rgba(249,115,22,0.5)]',
    badge: 'bg-orange-500/20 text-orange-300 border-orange-400/40',
    icon: 'text-orange-400',
    bar: 'bg-orange-400',
  },
  lightning: {
    borderReady: 'border-purple-500/80 hover:border-purple-300 bg-slate-950/92',
    borderActive: 'border-purple-300 bg-purple-950/90',
    glow: 'shadow-[0_0_24px_rgba(168,85,247,0.5)]',
    badge: 'bg-purple-500/20 text-purple-300 border-purple-400/40',
    icon: 'text-purple-400',
    bar: 'bg-purple-400',
  },
};

const STANCE_MAIN_ICON: Record<ElementStanceId, typeof Flame> = {
  earth: Mountain,
  water: Droplets,
  wind: Wind,
  fire: Flame,
  lightning: Zap,
};

export function RightSkillPanel({
  activeElement,
  cooldowns,
  activeSkill,
  godModeActive,
  mobileControls,
  onCastSkill,
}: RightSkillPanelProps) {
  const stance = getElementStance(activeElement);
  const style = STANCE_BUTTON_STYLES[activeElement];
  const StanceIcon = STANCE_MAIN_ICON[activeElement];

  return (
    <aside
      aria-label="สกิลประจำธาตุ"
      className={`fixed right-3 sm:right-6 z-30 flex flex-col items-end gap-2 sm:gap-2.5 select-none ${
        mobileControls
          ? 'bottom-56 sm:bottom-44'
          : 'top-1/2 -translate-y-1/2'
      }`}
    >
      {/* Active Stance Header */}
      <div className="px-2.5 py-1 rounded-lg bg-slate-950/90 border border-white/12 flex items-center gap-1.5 shadow-lg">
        <StanceIcon className={`w-3.5 h-3.5 ${style.icon}`} />
        <span className="font-display text-[11px] sm:text-xs font-bold text-white tracking-wide">
          {stance.thaiTitle}
        </span>
        {godModeActive && (
          <span className="text-[10px] font-bold text-red-400">· +65%</span>
        )}
      </div>

      {/* 3 Large Right-Side Elemental Skill Buttons */}
      <div className="flex flex-col items-end gap-2 sm:gap-2.5">
        {stance.skills.map((skill, idx) => {
          const cd = cooldowns[skill.slot] ?? 0;
          const onCooldown = cd > 0.05;
          const isCasting = activeSkill === skill.slot;
          const cdRatio = Math.min(1, Math.max(0, cd / skill.cooldown));
          const TierIcon = idx === 0 ? StanceIcon : idx === 1 ? ShieldAlert : Sparkles;

          return (
            <button
              key={skill.slot}
              type="button"
              onClick={() => onCastSkill(skill.slot)}
              onPointerDown={(e) => {
                e.stopPropagation();
              }}
              disabled={onCooldown}
              title={`${skill.thaiName} (${skill.name}) — ${skill.subtitle}`}
              className={`group relative flex items-center gap-2.5 sm:gap-3 pl-3 pr-2.5 sm:pl-4 sm:pr-3 h-14 sm:h-[68px] w-[176px] sm:w-[228px] rounded-2xl border-2 overflow-hidden transition-all duration-150 cursor-pointer touch-manipulation ${
                isCasting
                  ? `${style.borderActive} ${style.glow} scale-[1.03]`
                  : onCooldown
                    ? 'bg-slate-950/88 border-slate-700/80 text-slate-400 cursor-not-allowed'
                    : `${style.borderReady} ${style.glow} active:scale-95 hover:-translate-x-1`
              }`}
            >
              {/* Cooldown Vertical Sweep Overlay */}
              {onCooldown && (
                <div
                  className="absolute inset-0 bg-slate-950/75 pointer-events-none"
                  style={{ clipPath: `inset(${(1 - cdRatio) * 100}% 0 0 0)` }}
                />
              )}

              {/* Left Text Block */}
              <div className="relative z-10 flex-1 text-right min-w-0">
                <div className="flex items-center justify-end gap-1.5">
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-display font-bold border leading-none ${
                      onCooldown
                        ? 'bg-slate-800 text-slate-400 border-slate-600'
                        : style.badge
                    }`}
                  >
                    {skill.hotkey}
                  </span>
                  <span className="font-display text-xs sm:text-sm font-bold text-white truncate">
                    {skill.thaiName}
                  </span>
                </div>
                <p className="text-[10px] text-slate-400 truncate mt-0.5 hidden sm:block">
                  {skill.name}
                </p>
              </div>

              {/* Right Circular Skill Emblem */}
              <div
                className={`relative z-10 w-10 h-10 sm:w-12 sm:h-12 rounded-xl border flex items-center justify-center shrink-0 ${
                  onCooldown
                    ? 'bg-slate-900 border-slate-700 text-slate-400'
                    : 'bg-slate-900/95 border-white/15 text-white'
                }`}
              >
                {onCooldown ? (
                  <span className="font-display text-sm sm:text-base font-bold text-white tabular-nums">
                    {cd.toFixed(1)}
                  </span>
                ) : (
                  <TierIcon className={`w-5 h-5 sm:w-6 sm:h-6 ${style.icon}`} />
                )}
              </div>

              {/* Casting Accent Bar */}
              {isCasting && (
                <div className={`absolute bottom-0 left-0 right-0 h-1 ${style.bar}`} />
              )}
            </button>
          );
        })}
      </div>
    </aside>
  );
}
