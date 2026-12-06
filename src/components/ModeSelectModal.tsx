import { Swords, Target } from 'lucide-react';
import { GameMode } from '../types/game';

interface ModeSelectModalProps {
  currentMode: GameMode;
  onSelectMode: (mode: GameMode) => void;
}

export function ModeSelectModal({ currentMode, onSelectMode }: ModeSelectModalProps) {
  return (
    <div className="fixed inset-0 z-40 bg-slate-950/82 flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-zinc-950/95 border border-white/12 rounded-2xl p-6 sm:p-8 shadow-2xl">
        <div className="text-center mb-6 sm:mb-7">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-950/70 border border-red-500/40 text-red-300 text-xs font-medium mb-3">
            <span>Aetherion · เลือกโหมดการเล่น</span>
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-wide">
            เลือกสนามประลองของคุณ
          </h2>
          <p className="text-sm text-slate-400 mt-1.5">
            ฝึกฝนคอมโบธาตุกับหุ่นฝึกซ้อม หรือท้าดวลอัศวินบอทที่ใช้อาวุธดาบใหญ่ล้วน
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Training Dummy Mode */}
          <button
            type="button"
            onClick={() => onSelectMode('dummy')}
            className={`group text-left rounded-xl border p-5 transition-all cursor-pointer bg-slate-900/90 hover:bg-slate-900 hover:-translate-y-0.5 ${
              currentMode === 'dummy'
                ? 'border-amber-400/75 shadow-[0_0_24px_rgba(245,158,11,0.18)]'
                : 'border-white/12 hover:border-amber-400/60'
            }`}
          >
            <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-300 flex items-center justify-center mb-3.5 group-hover:scale-105 transition-transform">
              <Target className="w-6 h-6" />
            </div>
            <div className="font-display text-lg font-bold text-white">
              โหมดดัมมี่ฝึกซ้อม
            </div>
            <p className="text-xs sm:text-sm text-slate-400 mt-1.5 leading-relaxed">
              สลับเปลี่ยน 5 ธาตุ 15 สกิลสุดอลังการและร่างเทพทมิฬกับหุ่นฟิสิกส์ 3 ตัว พร้อมวัด DPS และคอมโบต่อเนื่อง
            </p>
            <div className="mt-4 inline-flex items-center text-xs font-semibold text-amber-300">
              เข้าสู่โหมดดัมมี่ →
            </div>
          </button>

          {/* Weapon-Only Warrior Bot Mode */}
          <button
            type="button"
            onClick={() => onSelectMode('bot')}
            className={`group text-left rounded-xl border p-5 transition-all cursor-pointer bg-slate-900/90 hover:bg-slate-900 hover:-translate-y-0.5 ${
              currentMode === 'bot'
                ? 'border-red-500/80 shadow-[0_0_24px_rgba(220,38,38,0.22)]'
                : 'border-white/12 hover:border-red-500/70'
            }`}
          >
            <div className="w-11 h-11 rounded-xl bg-red-600/20 border border-red-500/45 text-red-400 flex items-center justify-center mb-3.5 group-hover:scale-105 transition-transform">
              <Swords className="w-6 h-6" />
            </div>
            <div className="font-display text-lg font-bold text-white">
              โหมดต่อสู้กับบอท
            </div>
            <p className="text-xs sm:text-sm text-slate-400 mt-1.5 leading-relaxed">
              ดวลตัวต่อตัวกับอัศวินเหล็กที่ใช้แค่อาวุธดาบใหญ่ (ไม่ใช้เวทมนตร์) กด Space พุ่งหลบวงแดงและโค่นบอทให้ได้
            </p>
            <div className="mt-4 inline-flex items-center text-xs font-semibold text-red-400">
              เข้าสู่โหมดต่อสู้บอท →
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}
