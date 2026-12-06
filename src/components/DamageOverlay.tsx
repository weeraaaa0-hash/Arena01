import { FloatingDamage } from '../types/game';

interface DamageOverlayProps {
  items: FloatingDamage[];
}

const ELEMENT_TEXT_CLASSES: Record<FloatingDamage['element'], string> = {
  earth: 'text-yellow-400 drop-shadow-[0_2px_10px_rgba(234,179,8,0.9)]',
  water: 'text-sky-300 drop-shadow-[0_2px_10px_rgba(56,189,248,0.9)]',
  wind: 'text-emerald-300 drop-shadow-[0_2px_10px_rgba(16,185,129,0.9)]',
  fire: 'text-orange-400 drop-shadow-[0_2px_10px_rgba(249,115,22,0.9)]',
  lightning: 'text-purple-300 drop-shadow-[0_2px_10px_rgba(168,85,247,0.95)]',
  void: 'text-red-400 drop-shadow-[0_2px_10px_rgba(220,38,38,0.95)]',
};

export function DamageOverlay({ items }: DamageOverlayProps) {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
      {items.map((item) => {
        if (item.isPlayerHit) {
          return (
            <div
              key={item.id}
              style={{ left: `${item.x}px`, top: `${item.y}px` }}
              className="absolute font-display tabular-nums tracking-tight select-none animate-crit-float"
            >
              <div className="text-[11px] font-bold uppercase tracking-wider text-red-300 text-center leading-none mb-0.5">
                {item.label || 'โดนโจมตี!'}
              </div>
              <div className="font-bold leading-none text-2xl md:text-3xl text-red-500 drop-shadow-[0_3px_12px_rgba(220,38,38,0.95)]">
                -{item.amount.toLocaleString()}
              </div>
            </div>
          );
        }

        return (
          <div
            key={item.id}
            style={{ left: `${item.x}px`, top: `${item.y}px` }}
            className={`absolute font-display tabular-nums tracking-tight select-none ${
              item.isCrit ? 'animate-crit-float' : 'animate-damage-float'
            }`}
          >
            {(item.isCrit || item.isGodMode) && (
              <div
                className={`text-[11px] font-bold uppercase tracking-wider text-center leading-none mb-0.5 ${
                  item.isGodMode ? 'text-red-300' : 'text-amber-200'
                }`}
              >
                {item.isGodMode && item.isCrit
                  ? 'เทพทมิฬ · คริติคอล!'
                  : item.isGodMode
                    ? 'พลังเทพทมิฬ'
                    : 'คริติคอล!'}
              </div>
            )}
            <div
              className={`font-bold leading-none ${
                item.isCrit
                  ? item.isGodMode
                    ? 'text-3xl md:text-4xl text-red-400 drop-shadow-[0_3px_14px_rgba(220,38,38,0.98)]'
                    : 'text-3xl md:text-4xl text-yellow-300 drop-shadow-[0_3px_14px_rgba(250,204,21,0.98)]'
                  : item.isGodMode
                    ? 'text-2xl md:text-3xl text-red-300 drop-shadow-[0_2px_12px_rgba(220,38,38,0.95)]'
                    : `text-xl md:text-2xl ${ELEMENT_TEXT_CLASSES[item.element]}`
              }`}
            >
              {item.amount.toLocaleString()}
            </div>
            {item.label && (
              <div className="text-[10px] font-semibold text-white/90 text-center mt-0.5">
                {item.label}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
