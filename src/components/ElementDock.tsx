import {
  ChevronDown,
  ChevronUp,
  Crown,
  Droplets,
  Flame,
  Footprints,
  Mountain,
  Sparkles,
  Wind,
  Zap,
} from 'lucide-react';
import {
  BASIC_ATTACK_CONFIG,
  ELEMENT_STANCES,
  ElementStanceId,
  getElementStance,
} from '../types/game';

interface ElementDockProps {
  activeElement: ElementStanceId;
  basicCooldown: number;
  godModeActive: boolean;
  godModeRemaining: number;
  godModeDuration: number;
  godModeCooldown: number;
  godModeMaxCooldown: number;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onSelectElement: (element: ElementStanceId) => void;
  onCastBasic: () => void;
  onDodge: () => void;
  onActivateGodMode: () => void;
}

const ELEMENT_ICONS: Record<ElementStanceId, typeof Flame> = {
  earth: Mountain,
  water: Droplets,
  wind: Wind,
  fire: Flame,
  lightning: Zap,
};

const ELEMENT_ACTIVE_STYLES: Record<ElementStanceId, string> = {
  earth:
    'border-yellow-400 bg-yellow-950/90 text-yellow-200 shadow-[0_0_20px_rgba(234,179,8,0.45)]',
  water:
    'border-sky-400 bg-sky-950/90 text-sky-200 shadow-[0_0_20px_rgba(56,189,248,0.45)]',
  wind:
    'border-emerald-400 bg-emerald-950/90 text-emerald-200 shadow-[0_0_20px_rgba(16,185,129,0.45)]',
  fire:
    'border-orange-400 bg-orange-950/90 text-orange-200 shadow-[0_0_20px_rgba(249,115,22,0.5)]',
  lightning:
    'border-purple-400 bg-purple-950/90 text-purple-200 shadow-[0_0_20px_rgba(168,85,247,0.5)]',
};

const ELEMENT_ICON_COLORS: Record<ElementStanceId, string> = {
  earth: 'text-yellow-400',
  water: 'text-sky-400',
  wind: 'text-emerald-400',
  fire: 'text-orange-400',
  lightning: 'text-purple-400',
};

export function ElementDock({
  activeElement,
  basicCooldown,
  godModeActive,
  godModeRemaining,
  godModeDuration,
  godModeCooldown,
  godModeMaxCooldown,
  collapsed,
  onToggleCollapse,
  onSelectElement,
  onCastBasic,
  onDodge,
  onActivateGodMode,
}: ElementDockProps) {
  const stance = getElementStance(activeElement);
  const basicRatio = Math.min(1, Math.max(0, basicCooldown / BASIC_ATTACK_CONFIG.cooldown));
  const godOnCd = !godModeActive && godModeCooldown > 0.05;
  const godPct = godModeActive
    ? Math.max(0, Math.min(1, godModeRemaining / godModeDuration))
    : godOnCd
      ? Math.max(0, Math.min(1, godModeCooldown / godModeMaxCooldown))
      : 0;

  return (
    <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center pointer-events-none max-w-[96vw]">
      {/* Collapse Toggle Handle */}
      <button
        type="button"
        onClick={onToggleCollapse}
        className="pointer-events-auto mb-1.5 px-3 py-1 rounded-full bg-slate-950/92 border border-white/15 text-[11px] font-medium text-slate-300 hover:text-white hover:border-white/30 flex items-center gap-1.5 shadow-lg transition-colors cursor-pointer"
        aria-label={collapsed ? 'แสดงจุดเปลี่ยนธาตุ' : 'ซ่อนจุดเปลี่ยนธาตุ'}
      >
        {collapsed ? (
          <>
            <ChevronUp className="w-3.5 h-3.5" />
            <span>จุดเปลี่ยนธาตุ · {stance.thaiName}</span>
          </>
        ) : (
          <>
            <ChevronDown className="w-3.5 h-3.5" />
            <span>จุดเปลี่ยนธาตุ · {stance.thaiTitle} (H)</span>
          </>
        )}
      </button>

      {!collapsed && (
        <div className="pointer-events-auto bg-slate-950/92 border border-white/15 rounded-2xl px-2.5 sm:px-3 py-2 shadow-2xl flex items-center gap-1.5 sm:gap-2 overflow-x-auto max-w-full">
          {/* 5 Element Stance Switchers */}
          {ELEMENT_STANCES.map((el) => {
            const Icon = ELEMENT_ICONS[el.id];
            const isSelected = el.id === activeElement;
            return (
              <button
                key={el.id}
                type="button"
                onClick={() => onSelectElement(el.id)}
                title={`${el.thaiTitle} (${el.englishTitle}) — กด ${el.hotkey} หรือ E เพื่อสลับ`}
                className={`relative group flex flex-col items-center justify-center w-12 h-12 sm:w-14 sm:h-14 rounded-xl border transition-all duration-150 cursor-pointer shrink-0 select-none ${
                  isSelected
                    ? `${ELEMENT_ACTIVE_STYLES[el.id]} -translate-y-0.5 scale-[1.03]`
                    : 'bg-slate-900/90 border-white/10 text-slate-300 hover:border-white/30 hover:bg-slate-800/90'
                }`}
              >
                <span
                  className={`absolute top-1 left-1.5 text-[9px] font-display font-bold leading-none ${
                    isSelected ? 'text-white' : 'text-slate-400'
                  }`}
                >
                  {el.hotkey}
                </span>

                <Icon
                  className={`w-5 h-5 mt-1.5 ${
                    isSelected ? ELEMENT_ICON_COLORS[el.id] : 'text-slate-400 group-hover:text-white'
                  }`}
                />
                <span className="text-[10px] font-medium leading-tight mt-0.5 whitespace-nowrap">
                  {el.thaiName}
                </span>
              </button>
            );
          })}

          <div className="w-px h-10 bg-white/10 mx-0.5 shrink-0" />

          {/* Basic Attack Button */}
          <button
            type="button"
            onClick={onCastBasic}
            title="โจมตีปกติ (คลิกซ้าย / F)"
            className={`relative flex flex-col items-center justify-center w-12 h-12 sm:w-14 sm:h-14 rounded-xl border overflow-hidden transition-all duration-150 cursor-pointer shrink-0 select-none ${
              basicCooldown > 0.05
                ? 'bg-slate-900/85 border-slate-700 text-slate-400'
                : 'bg-slate-900/92 border-white/20 text-amber-300 hover:border-amber-400/70'
            }`}
          >
            <span className="absolute top-1 left-1.5 text-[9px] font-display font-bold text-slate-400 leading-none">
              คลิก
            </span>
            <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 mt-1.5" />
            <span className="text-[10px] font-medium leading-tight mt-0.5 whitespace-nowrap">
              โจมตี
            </span>
            {basicCooldown > 0.05 && (
              <div
                className="absolute inset-0 bg-slate-950/60 pointer-events-none"
                style={{ clipPath: `inset(${(1 - basicRatio) * 100}% 0 0 0)` }}
              />
            )}
          </button>

          {/* Dark God Mode Ascension Button */}
          <button
            type="button"
            onClick={onActivateGodMode}
            disabled={godOnCd}
            title="กลายร่างเทพทมิฬ (กด Q หรือ G) — ดาเมจ +65% และฉากคัดซีน 3 จังหวะ"
            className={`relative flex flex-col items-center justify-center w-14 h-12 sm:w-16 sm:h-14 rounded-xl border-2 overflow-hidden transition-all duration-150 cursor-pointer shrink-0 select-none ${
              godModeActive
                ? 'bg-red-950/90 border-red-400 text-red-100 shadow-[0_0_24px_rgba(220,38,38,0.7)] -translate-y-0.5'
                : godOnCd
                  ? 'bg-slate-900/90 border-slate-700 text-slate-500'
                  : 'bg-zinc-950/95 border-red-500/80 text-red-300 hover:border-red-400 hover:-translate-y-0.5 shadow-[0_0_18px_rgba(220,38,38,0.4)]'
            }`}
          >
            <span className="absolute top-1 left-1.5 text-[9px] font-display font-bold text-red-300 leading-none">
              Q
            </span>
            <Crown
              className={`w-4 h-4 sm:w-5 sm:h-5 mt-1 ${
                godModeActive ? 'text-red-300' : godOnCd ? 'text-slate-500' : 'text-red-400'
              }`}
            />
            <span className="text-[10px] font-bold leading-tight mt-0.5 whitespace-nowrap">
              {godModeActive
                ? `${godModeRemaining.toFixed(1)}วิ`
                : godOnCd
                  ? `${godModeCooldown.toFixed(0)}วิ`
                  : 'เทพทมิฬ'}
            </span>
            {(godModeActive || godOnCd) && (
              <div
                className={`absolute bottom-0 left-0 right-0 h-1 ${
                  godModeActive ? 'bg-red-500' : 'bg-slate-600'
                }`}
                style={{ width: `${godPct * 100}%` }}
              />
            )}
          </button>

          {/* Dodge Button */}
          <button
            type="button"
            onClick={onDodge}
            title="พุ่งหลบ (Space)"
            className="flex flex-col items-center justify-center w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-slate-900/92 border border-sky-400/35 hover:border-sky-300/80 text-sky-200 transition-all cursor-pointer shrink-0 select-none"
          >
            <span className="text-[9px] font-display font-bold text-sky-300/80 leading-none">
              Space
            </span>
            <Footprints className="w-4 h-4 sm:w-5 sm:h-5 mt-0.5" />
            <span className="text-[10px] font-medium leading-tight">หลบ</span>
          </button>
        </div>
      )}
    </div>
  );
}
