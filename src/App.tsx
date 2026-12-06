import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  Gamepad2,
  HelpCircle,
  LayoutGrid,
  RotateCcw,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CutsceneOverlay } from './components/CutsceneOverlay';
import { DamageOverlay } from './components/DamageOverlay';
import { ElementDock } from './components/ElementDock';
import { MobileControls } from './components/MobileControls';
import { ModeSelectModal } from './components/ModeSelectModal';
import { RightSkillPanel } from './components/RightSkillPanel';
import { GameEngine } from './game/GameEngine';
import { soundEngine } from './game/audio';
import {
  ElementStanceId,
  FloatingDamage,
  GameMode,
  HudSnapshot,
  STATUS_LABELS,
  SkillSlot,
  getElementStance,
} from './types/game';

const INITIAL_HUD: HudSnapshot = {
  mode: 'dummy',
  modeSelected: false,
  activeElement: 'earth',
  cooldowns: {
    basic: 0,
    skill1: 0,
    skill2: 0,
    skill3: 0,
  },
  activeSkill: null,
  targetDummy: {
    id: 'dummy-center',
    name: 'หุ่นเหล็กกล้า (กลาง)',
    hp: 10000,
    maxHp: 10000,
    totalDamage: 0,
    dps: 0,
    comboCount: 0,
    lastElement: null,
    activeStatuses: [],
  },
  playerHp: 3000,
  playerMaxHp: 3000,
  matchResult: 'none',
  totalArenaDamage: 0,
  dps: 0,
  comboCount: 0,
  highestHit: 0,
  lockOn: true,
  godModeActive: false,
  godModeRemaining: 0,
  godModeDuration: 16,
  godModeCooldown: 0,
  godModeMaxCooldown: 22,
  cutsceneActive: false,
  cutscenePhase: 'none',
  cutsceneProgress: 0,
};

function detectTouchViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    window.innerWidth < 900
  );
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [damages, setDamages] = useState<FloatingDamage[]>([]);
  const [muted, setMuted] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [mobileControls, setMobileControls] = useState<boolean>(() => detectTouchViewport());
  const [contextLost, setContextLost] = useState(false);

  const handleFloatingDamage = useCallback((dmg: FloatingDamage) => {
    setDamages((prev) => [...prev.slice(-26), dmg]);
    window.setTimeout(() => {
      setDamages((prev) => prev.filter((item) => item.id !== dmg.id));
    }, 1250);
  }, []);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new GameEngine(el, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onFloatingDamage: handleFloatingDamage,
      onContextLost: (lost) => setContextLost(lost),
    });
    engineRef.current = engine;

    const onKeyH = (e: KeyboardEvent) => {
      if (e.code === 'KeyH') {
        setDockCollapsed((c) => !c);
      }
    };
    window.addEventListener('keydown', onKeyH);

    return () => {
      window.removeEventListener('keydown', onKeyH);
      engine.dispose();
      engineRef.current = null;
    };
  }, [handleFloatingDamage]);

  const handleSelectMode = useCallback((mode: GameMode) => {
    setDamages([]);
    engineRef.current?.setGameMode(mode);
  }, []);

  const handleOpenModeSelect = useCallback(() => {
    engineRef.current?.openModeSelect();
  }, []);

  const handleRematch = useCallback(() => {
    setDamages([]);
    engineRef.current?.rematch();
  }, []);

  const handleSelectElement = useCallback((element: ElementStanceId) => {
    engineRef.current?.setElement(element);
  }, []);

  const handleCastSkill = useCallback((slot: SkillSlot) => {
    engineRef.current?.castSkill(slot);
  }, []);

  const handleDodge = useCallback(() => {
    engineRef.current?.triggerDodge();
  }, []);

  const handleActivateGodMode = useCallback(() => {
    engineRef.current?.activateGodMode();
  }, []);

  const handleSkipCutscene = useCallback(() => {
    engineRef.current?.skipCutscene();
  }, []);

  const handleVirtualMove = useCallback((x: number, y: number) => {
    engineRef.current?.setVirtualMovement(x, y);
  }, []);

  const handleToggleLock = useCallback(() => {
    engineRef.current?.toggleLockOn();
  }, []);

  const handleResetStats = useCallback(() => {
    setDamages([]);
    engineRef.current?.resetDummyStats();
  }, []);

  const handleToggleMute = useCallback(() => {
    soundEngine.muted = !soundEngine.muted;
    setMuted(soundEngine.muted);
  }, []);

  const targetHpPct = Math.max(
    0,
    Math.min(100, (hud.targetDummy.hp / hud.targetDummy.maxHp) * 100),
  );
  const playerHpPct = Math.max(0, Math.min(100, (hud.playerHp / hud.playerMaxHp) * 100));
  const activeStance = getElementStance(hud.activeElement);

  return (
    <div className="relative w-full h-full overflow-hidden bg-slate-950">
      {/* Isolated WebGL Viewport Container */}
      <div
        ref={mountRef}
        className="fixed inset-0 z-0 cursor-crosshair touch-none"
        aria-label="3D Arena Viewport"
      />

      {/* Projected Floating Damage Popups */}
      <DamageOverlay items={damages} />

      {/* Top HUD Bar (Compact Corners, Zero Center Obstruction) */}
      {!hud.cutsceneActive && (
        <header className="fixed top-3 sm:top-4 left-3 sm:left-4 right-3 sm:right-4 z-30 flex items-start justify-between gap-3 pointer-events-none">
          {/* Top-Left: Brand + Target HP + Player HP (in Bot Mode) + Active Stance + Statuses + Metrics */}
          <div
            className={`pointer-events-auto bg-slate-950/92 border rounded-xl px-3.5 sm:px-4 py-2.5 sm:py-3 w-[250px] sm:w-[330px] shadow-xl ${
              hud.godModeActive ? 'border-red-500/75' : 'border-white/10'
            }`}
          >
            <div className="flex items-baseline justify-between gap-2">
              <h1 className="font-display text-sm sm:text-lg font-bold tracking-wide text-white whitespace-nowrap">
                Aetherion
              </h1>
              <span className="text-[11px] sm:text-xs text-slate-400 truncate">
                {hud.godModeActive
                  ? `เทพทมิฬ · ${hud.godModeRemaining.toFixed(1)}วิ`
                  : hud.targetDummy.name}
              </span>
            </div>

            {/* Active Element Stance & Weapon Line */}
            <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-300 truncate">
              <span className="font-semibold" style={{ color: activeStance.accentHex }}>
                ธาตุ{activeStance.thaiName}
              </span>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span className="truncate text-slate-400">{activeStance.weaponName}</span>
            </div>

            {/* Target HP Bar */}
            <div className="mt-1.5 sm:mt-2">
              <div className="flex items-center justify-between text-[11px] sm:text-xs text-slate-300 tabular-nums mb-1">
                <span>{hud.mode === 'bot' ? 'HP บอทอัศวิน' : 'HP หุ่นฝึกซ้อม'}</span>
                <span className="font-display font-semibold text-white">
                  {hud.targetDummy.hp.toLocaleString()} / {hud.targetDummy.maxHp.toLocaleString()}
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-[width] duration-150 ${
                    hud.mode === 'bot'
                      ? 'bg-gradient-to-r from-red-600 to-rose-400'
                      : 'bg-gradient-to-r from-amber-500 to-orange-500'
                  }`}
                  style={{ width: `${targetHpPct}%` }}
                />
              </div>
            </div>

            {/* Target Active Debuffs / Crowd Control (unboxed inline typography) */}
            {hud.targetDummy.activeStatuses.length > 0 && (
              <div className="mt-1.5 text-[11px] font-medium text-amber-300 truncate">
                สถานะ:{' '}
                {hud.targetDummy.activeStatuses.map((s) => STATUS_LABELS[s]).join(' · ')}
              </div>
            )}

            {/* Player HP Bar (shown during Bot Duel mode) */}
            {hud.mode === 'bot' && (
              <div className="mt-2">
                <div className="flex items-center justify-between text-[11px] sm:text-xs text-slate-300 tabular-nums mb-1">
                  <span>HP ของเรา</span>
                  <span className="font-display font-semibold text-emerald-300">
                    {hud.playerHp.toLocaleString()} / {hud.playerMaxHp.toLocaleString()}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-[width] duration-150"
                    style={{ width: `${playerHpPct}%` }}
                  />
                </div>
              </div>
            )}

            {/* Clean Tabular Combat Metrics */}
            <div className="mt-2 pt-1.5 sm:pt-2 border-t border-white/10 flex items-center justify-between gap-2 text-[11px] sm:text-xs tabular-nums">
              <div className="flex items-center gap-1.5 text-slate-300">
                <span>DPS</span>
                <span className="font-display font-bold text-amber-300">
                  {hud.dps.toLocaleString()}
                </span>
              </div>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <div className="flex items-center gap-1.5 text-slate-300">
                <span>รวม</span>
                <span className="font-display font-bold text-white">
                  {hud.totalArenaDamage.toLocaleString()}
                </span>
              </div>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <div className="flex items-center gap-1 text-slate-300">
                <span>คอมโบ</span>
                <span className="font-display font-bold text-sky-300">
                  {hud.comboCount}x
                </span>
              </div>
            </div>
          </div>

          {/* Top-Right: Compact Utility Controls */}
          <div className="pointer-events-auto flex flex-wrap justify-end items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={handleOpenModeSelect}
              title="เปลี่ยนโหมดการเล่น"
              className="h-10 px-2.5 sm:px-3 rounded-xl bg-slate-950/92 border border-white/15 text-xs font-medium text-white hover:border-red-400/60 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <LayoutGrid className="w-4 h-4 text-red-400" />
              <span>เปลี่ยนโหมด</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileControls((v) => !v)}
              title="เปิด/ปิดปุ่มจอยสติ๊กสำหรับมือถือ"
              className={`h-10 px-2.5 sm:px-3 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                mobileControls
                  ? 'bg-sky-500/20 border-sky-400/60 text-sky-200'
                  : 'bg-slate-950/92 border-white/10 text-slate-300 hover:text-white'
              }`}
            >
              <Gamepad2 className="w-4 h-4" />
              <span className="hidden md:inline">{mobileControls ? 'ปุ่มมือถือ: เปิด' : 'ปุ่มมือถือ'}</span>
            </button>

            <button
              type="button"
              onClick={handleToggleLock}
              title="ล็อกเป้าหมายอัตโนมัติ (Tab)"
              className={`h-10 px-2.5 sm:px-3 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                hud.lockOn
                  ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                  : 'bg-slate-950/92 border-white/10 text-slate-300 hover:text-white'
              }`}
            >
              <Crosshair className="w-4 h-4" />
              <span className="hidden md:inline">{hud.lockOn ? 'ล็อกเป้า: เปิด' : 'ล็อกเป้า: ปิด'}</span>
            </button>

            <button
              type="button"
              onClick={handleResetStats}
              title="รีเซ็ต / เริ่มใหม่ (R)"
              className="h-10 px-2.5 sm:px-3 rounded-xl bg-slate-950/92 border border-white/10 text-xs font-medium text-slate-300 hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              <span className="hidden md:inline">รีเซ็ต</span>
            </button>

            <button
              type="button"
              onClick={handleToggleMute}
              title={muted ? 'เปิดเสียง' : 'ปิดเสียง'}
              className="h-10 w-10 rounded-xl bg-slate-950/92 border border-white/10 text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setShowHelp((v) => !v)}
              title="วิธีควบคุม"
              className={`h-10 w-10 rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                showHelp
                  ? 'bg-slate-800 border-white/30 text-white'
                  : 'bg-slate-950/92 border-white/10 text-slate-300 hover:text-white'
              }`}
              aria-label="Controls help"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          </div>
        </header>
      )}

      {/* Optional Controls Guide Popover */}
      {!hud.cutsceneActive && showHelp && (
        <aside className="fixed top-16 right-4 z-30 w-80 bg-slate-950/95 border border-white/12 rounded-xl p-4 shadow-2xl text-xs text-slate-300 space-y-2">
          <div className="font-display font-semibold text-sm text-white">การควบคุมตัวละคร</div>
          <div className="flex justify-between">
            <span>เดิน / วิ่งเร็ว</span>
            <span className="font-display text-slate-100">WASD / Shift หรือจอยซ้าย</span>
          </div>
          <div className="flex justify-between">
            <span>หมุนมุมกล้อง / ซูม</span>
            <span className="font-display text-slate-100">ลากหน้าจอ / ลูกกลิ้ง</span>
          </div>
          <div className="flex justify-between">
            <span>โจมตีพื้นฐาน</span>
            <span className="font-display text-slate-100">คลิกซ้าย / F / J</span>
          </div>
          <div className="flex justify-between">
            <span>เปลี่ยนธาตุ (ดิน/น้ำ/ลม/ไฟ/สายฟ้า)</span>
            <span className="font-display text-amber-300">Z–B หรือ E หรือแถบล่าง</span>
          </div>
          <div className="flex justify-between">
            <span>3 สกิลประจำธาตุ (ปุ่มข้างขวา)</span>
            <span className="font-display text-slate-100">1 / 2 / 3 หรือกดปุ่มขวา</span>
          </div>
          <div className="flex justify-between">
            <span>กลายร่างเทพทมิฬ</span>
            <span className="font-display text-red-400">Q / G หรือปุ่มเทพทมิฬ</span>
          </div>
          <div className="flex justify-between">
            <span>พุ่งหลบ / ล็อกเป้า / ซ่อนแถบ</span>
            <span className="font-display text-slate-100">Space / Tab / H</span>
          </div>
        </aside>
      )}

      {/* Mode Selection Screen */}
      {!hud.modeSelected && (
        <ModeSelectModal currentMode={hud.mode} onSelectMode={handleSelectMode} />
      )}

      {/* Bot Duel Victory / Defeat Overlay */}
      {hud.modeSelected && hud.matchResult !== 'none' && (
        <div className="fixed inset-0 z-40 bg-slate-950/82 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-zinc-950/95 border border-white/15 rounded-2xl p-6 text-center shadow-2xl">
            <div
              className={`w-14 h-14 mx-auto rounded-2xl flex items-center justify-center mb-4 border ${
                hud.matchResult === 'victory'
                  ? 'bg-amber-500/20 border-amber-400/60 text-amber-300'
                  : 'bg-red-600/20 border-red-500/60 text-red-400'
              }`}
            >
              {hud.matchResult === 'victory' ? (
                <Trophy className="w-7 h-7" />
              ) : (
                <Swords className="w-7 h-7" />
              )}
            </div>
            <h2 className="font-display text-2xl font-bold text-white">
              {hud.matchResult === 'victory' ? 'ชัยชนะ! โค่นบอทสำเร็จ' : 'พ่ายแพ้ในการประลอง'}
            </h2>
            <p className="text-sm text-slate-400 mt-1.5">
              {hud.matchResult === 'victory'
                ? `ดาเมจรวม ${hud.totalArenaDamage.toLocaleString()} · คอมโบสูงสุด ${hud.comboCount}x`
                : 'จังหวะที่บอทง้างดาบใหญ่ ให้กด Space หรือปุ่มพุ่งหลบเพื่อหลีกเลี่ยงดาเมจ'}
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleRematch}
                className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                ประลองอีกครั้ง
              </button>
              <button
                type="button"
                onClick={handleOpenModeSelect}
                className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-200 text-sm font-semibold transition-colors cursor-pointer"
              >
                เลือกโหมด
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Right-Side 3 Signature Elemental Skill Buttons */}
      {!hud.cutsceneActive && hud.modeSelected && hud.matchResult === 'none' && (
        <RightSkillPanel
          activeElement={hud.activeElement}
          cooldowns={hud.cooldowns}
          activeSkill={hud.activeSkill}
          godModeActive={hud.godModeActive}
          mobileControls={mobileControls}
          onCastSkill={handleCastSkill}
        />
      )}

      {/* Mobile Touch Virtual Joystick & Action Buttons */}
      {!hud.cutsceneActive && mobileControls && hud.modeSelected && hud.matchResult === 'none' && (
        <MobileControls
          onMove={handleVirtualMove}
          onAttack={() => handleCastSkill('basic')}
          onDodge={handleDodge}
          onActivateGodMode={handleActivateGodMode}
          godModeActive={hud.godModeActive}
          godModeRemaining={hud.godModeRemaining}
          godModeCooldown={hud.godModeCooldown}
        />
      )}

      {/* Cinematic Dark God Transformation Cutscene Overlay */}
      <CutsceneOverlay
        active={hud.cutsceneActive}
        phase={hud.cutscenePhase}
        progress={hud.cutsceneProgress}
        onSkip={handleSkipCutscene}
      />

      {/* WebGL Context Lost Fallback */}
      {contextLost && (
        <div className="fixed inset-0 z-40 bg-slate-950/95 flex flex-col items-center justify-center text-center p-6">
          <p className="font-display text-xl font-bold text-white mb-2">
            การเชื่อมต่อกราฟิก 3D ถูกตัดชั่วคราว
          </p>
          <p className="text-sm text-slate-400">
            กำลังกู้คืนฉาก 3 มิติ กรุณารอสักครู่หรือรีเฟรชหน้าต่าง
          </p>
        </div>
      )}

      {/* Collapsible Bottom Element Switcher Dock */}
      {!hud.cutsceneActive && hud.modeSelected && (
        <ElementDock
          activeElement={hud.activeElement}
          basicCooldown={hud.cooldowns.basic}
          godModeActive={hud.godModeActive}
          godModeRemaining={hud.godModeRemaining}
          godModeDuration={hud.godModeDuration}
          godModeCooldown={hud.godModeCooldown}
          godModeMaxCooldown={hud.godModeMaxCooldown}
          collapsed={dockCollapsed}
          onToggleCollapse={() => setDockCollapsed((c) => !c)}
          onSelectElement={handleSelectElement}
          onCastBasic={() => handleCastSkill('basic')}
          onDodge={handleDodge}
          onActivateGodMode={handleActivateGodMode}
        />
      )}
    </div>
  );
}
