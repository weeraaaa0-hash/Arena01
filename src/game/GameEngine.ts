import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import {
  BASIC_ATTACK_CONFIG,
  ELEMENT_STANCES,
  ElementStanceId,
  ElementType,
  FloatingDamage,
  GameMode,
  getElementStance,
  HudSnapshot,
  SkillSlot,
} from '../types/game';
import { ArenaContext, createSanctuaryArena } from './arena';
import { soundEngine } from './audio';
import { WarriorBot } from './bot';
import { HumanHeroRig } from './character';
import { TrainingDummy } from './dummy';
import { createGameMaterialLibrary, GameMaterialLibrary } from './materials';
import { ElementalVfxManager } from './vfx';

interface ScheduledHit {
  timeRemaining: number;
  element: ElementStanceId;
  slot: SkillSlot;
  baseDamage: number;
  damageVariance: number;
  critChance: number;
  critMultiplier: number;
  range: number;
  aoeRadius: number;
  targetDummy: TrainingDummy;
  impactPos: THREE.Vector3;
  hitIndex: number;
  totalHits: number;
}

interface PullZone {
  center: THREE.Vector3;
  radius: number;
  strength: number;
  remaining: number;
}

interface DamageSample {
  time: number;
  amount: number;
}

const _camForward = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _toDummy = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onFloatingDamage: (dmg: FloatingDamage) => void;
  onContextLost?: (lost: boolean) => void;
}

export class GameEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: EngineCallbacks;

  private readonly isSoftwareGl: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;

  private readonly materials: GameMaterialLibrary;
  private readonly arena: ArenaContext;
  private readonly hero: HumanHeroRig;
  private readonly dummies: TrainingDummy[] = [];
  private readonly warriorBot: WarriorBot;
  private readonly vfx: ElementalVfxManager;

  private mode: GameMode = 'dummy';
  private modeSelected = false;
  private playerHp = 3000;
  private readonly playerMaxHp = 3000;
  private matchResult: 'none' | 'victory' | 'defeat' = 'none';

  private frameId = 0;
  private disposed = false;
  private readonly clock = new THREE.Clock();
  private elapsed = 0;

  // Player movement & facing state
  private readonly playerPos = new THREE.Vector3(0, 0, 5.2);
  private readonly playerVel = new THREE.Vector3();
  private playerYaw = Math.PI;
  private targetYaw = Math.PI;
  private dodgeVel = new THREE.Vector3();

  // Third-person camera orbit state
  private camYaw = Math.PI;
  private camPitch = 0.24;
  private camDistance = 5.8;
  private camShake = 0;
  private camFovOffset = 0;
  private readonly currentCamPos = new THREE.Vector3(0.6, 2.8, 10.6);
  private readonly currentLookAt = new THREE.Vector3(0, 1.35, -0.5);

  // Input state
  private readonly keys: Record<string, boolean> = {};
  private virtualMoveX = 0;
  private virtualMoveY = 0;
  private isDragging = false;
  private activePointerId: number | null = null;
  private pointerDownPos = { x: 0, y: 0 };
  private lastPointerPos = { x: 0, y: 0 };
  private dragMoved = false;

  // 5-Element Stance & Skill Cooldowns (independent per element!)
  private activeElement: ElementStanceId = 'earth';
  private basicCooldown = 0;
  private readonly elementCooldowns: Record<
    ElementStanceId,
    Record<'skill1' | 'skill2' | 'skill3', number>
  > = {
    earth: { skill1: 0, skill2: 0, skill3: 0 },
    water: { skill1: 0, skill2: 0, skill3: 0 },
    wind: { skill1: 0, skill2: 0, skill3: 0 },
    fire: { skill1: 0, skill2: 0, skill3: 0 },
    lightning: { skill1: 0, skill2: 0, skill3: 0 },
  };
  private activeSkill: SkillSlot | null = null;
  private activeSkillLockTimer = 0;
  private lockOn = true;
  private activeDummyIndex = 0;
  private comboIndex = 0;
  private readonly scheduledHits: ScheduledHit[] = [];
  private readonly pullZones: PullZone[] = [];

  // Dark God Transformation Mode & Cinematic Cutscene
  private godModeActive = false;
  private godModeRemaining = 0;
  private readonly godModeDuration = 16;
  private godModeCooldown = 0;
  private readonly godModeMaxCooldown = 22;
  private godAuraTimer = 0;

  private cutsceneTimer = 0;
  private readonly cutsceneDuration = 2.65;
  private cutsceneEruptionFired = false;
  private eclipseBlend = 0;

  private readonly hemiLight: THREE.HemisphereLight;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly normalBgColor = new THREE.Color(0x161f33);
  private readonly eclipseBgColor = new THREE.Color(0x050207);
  private readonly normalFogColor = new THREE.Color(0x1e283d);
  private readonly eclipseFogColor = new THREE.Color(0x130409);
  private readonly normalRimColor = new THREE.Color(0x60a5fa);
  private readonly eclipseRimColor = new THREE.Color(0xef4444);

  // Stats & DPS tracking
  private totalArenaDamage = 0;
  private comboCount = 0;
  private comboResetTimer = 0;
  private highestHit = 0;
  private damageHistory: DamageSample[] = [];
  private nextDmgId = 1;
  private hudThrottle = 0;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.isSoftwareGl = detectSoftwareWebGL();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight,
    );

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x161f33);
    this.scene.fog = new THREE.FogExp2(0x1e283d, 0.0105);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(52, width / height, 0.1, 320);
    this.camera.position.copy(this.currentCamPos);
    this.camera.lookAt(this.currentLookAt);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.hemiLight = new THREE.HemisphereLight(0x88b2f5, 0x241d1c, 0.85);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffdfb0, 2.25);
    this.keyLight.position.set(16, 24, 14);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.width = 2048;
    this.keyLight.shadow.mapSize.height = 2048;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 68;
    const d = 22;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x60a5fa, 0.95);
    this.rimLight.position.set(-14, 10, -18);
    this.scene.add(this.rimLight);

    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.38,
        0.45,
        0.82,
      );
      this.composer.addPass(this.bloomPass);
    }

    this.materials = createGameMaterialLibrary(this.renderer);
    this.arena = createSanctuaryArena(this.materials);
    this.scene.add(this.arena.group);

    this.hero = new HumanHeroRig(this.materials);
    this.hero.root.position.copy(this.playerPos);
    this.hero.root.rotation.y = this.playerYaw;
    this.hero.setElementStance(this.activeElement);
    this.scene.add(this.hero.root);

    const mainDummy = new TrainingDummy(
      'dummy-center',
      'หุ่นเหล็กกล้า (กลาง)',
      new THREE.Vector3(0, 0, -1.6),
      0,
      this.materials,
      1.08,
    );
    const leftDummy = new TrainingDummy(
      'dummy-left',
      'หุ่นฝึกซ้อม (ซ้าย)',
      new THREE.Vector3(-4.2, 0, -3.5),
      0.35,
      this.materials,
      0.98,
    );
    const rightDummy = new TrainingDummy(
      'dummy-right',
      'หุ่นฝึกซ้อม (ขวา)',
      new THREE.Vector3(4.2, 0, -3.5),
      -0.35,
      this.materials,
      0.98,
    );

    this.dummies.push(mainDummy, leftDummy, rightDummy);
    this.dummies.forEach((dm) => this.scene.add(dm.group));

    this.warriorBot = new WarriorBot(this.materials);
    this.warriorBot.group.visible = false;
    this.scene.add(this.warriorBot.group);

    this.vfx = new ElementalVfxManager(this.materials);
    this.scene.add(this.vfx.group);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.emitHudSnapshot();
    this.startLoop();
  }

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    canvas.addEventListener('contextmenu', this.onContextMenu);
    canvas.addEventListener('webglcontextlost', this.onWebglLost);
    canvas.addEventListener('webglcontextrestored', this.onWebglRestored);
  }

  private onContextMenu = (e: Event) => {
    e.preventDefault();
  };

  private onWebglLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onContextLost?.(true);
  };

  private onWebglRestored = () => {
    this.callbacks.onContextLost?.(false);
  };

  private onResize = () => {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (this.composer) this.composer.setSize(width, height);
    if (this.bloomPass) this.bloomPass.resolution.set(width, height);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    this.keys[e.code] = true;
    if (this.cutsceneTimer > 0) {
      if (e.code === 'Escape' || e.code === 'Space') {
        e.preventDefault();
        this.skipCutscene();
      }
      return;
    }
    if (!this.modeSelected || this.matchResult !== 'none') return;

    if (e.code === 'Digit1') this.castSkill('skill1');
    else if (e.code === 'Digit2') this.castSkill('skill2');
    else if (e.code === 'Digit3') this.castSkill('skill3');
    else if (e.code === 'KeyE') this.cycleElement();
    else if (e.code === 'KeyZ') this.setElement('earth');
    else if (e.code === 'KeyX') this.setElement('water');
    else if (e.code === 'KeyC') this.setElement('wind');
    else if (e.code === 'KeyV') this.setElement('fire');
    else if (e.code === 'KeyB') this.setElement('lightning');
    else if (e.code === 'KeyF' || e.code === 'KeyJ') this.castSkill('basic');
    else if (e.code === 'KeyQ' || e.code === 'KeyG') this.activateGodMode();
    else if (e.code === 'Space') {
      e.preventDefault();
      this.triggerDodge();
    } else if (e.code === 'Tab') {
      e.preventDefault();
      this.toggleLockOn();
    } else if (e.code === 'KeyR') {
      this.resetDummyStats();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys[e.code] = false;
  };

  private onPointerDown = (e: PointerEvent) => {
    if (this.activePointerId !== null) return;
    this.activePointerId = e.pointerId;
    this.isDragging = true;
    this.dragMoved = false;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    this.lastPointerPos = { x: e.clientX, y: e.clientY };
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.isDragging || e.pointerId !== this.activePointerId) return;
    const totalDx = e.clientX - this.pointerDownPos.x;
    const totalDy = e.clientY - this.pointerDownPos.y;
    if (Math.abs(totalDx) > 5 || Math.abs(totalDy) > 5) {
      this.dragMoved = true;
    }

    const stepDx = e.clientX - this.lastPointerPos.x;
    const stepDy = e.clientY - this.lastPointerPos.y;
    this.lastPointerPos = { x: e.clientX, y: e.clientY };

    this.camYaw -= stepDx * 0.0062;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + stepDy * 0.0048, 0.05, 0.92);
  };

  private onPointerUp = (e: PointerEvent) => {
    if (!this.isDragging || e.pointerId !== this.activePointerId) return;
    this.isDragging = false;
    this.activePointerId = null;
    if (
      !this.dragMoved &&
      e.button === 0 &&
      e.pointerType !== 'touch' &&
      this.modeSelected &&
      this.matchResult === 'none' &&
      this.cutsceneTimer <= 0
    ) {
      this.castSkill('basic');
    }
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    this.camDistance = THREE.MathUtils.clamp(this.camDistance + e.deltaY * 0.004, 3.6, 11.5);
  };

  public setVirtualMovement(x: number, y: number) {
    this.virtualMoveX = x;
    this.virtualMoveY = y;
  }

  public setElement(element: ElementStanceId) {
    if (this.cutsceneTimer > 0) return;
    if (this.activeElement === element) return;
    this.activeElement = element;
    this.hero.setElementStance(element);
    this.vfx.spawnStanceSwitch(this.playerPos, element);
    soundEngine.playElementSwitch(element);
    this.emitHudSnapshot();
  }

  public cycleElement() {
    const idx = ELEMENT_STANCES.findIndex((e) => e.id === this.activeElement);
    const next = ELEMENT_STANCES[(idx + 1) % ELEMENT_STANCES.length];
    this.setElement(next.id);
  }

  public setGameMode(mode: GameMode) {
    this.mode = mode;
    this.modeSelected = true;
    this.dummies.forEach((d) => {
      d.group.visible = mode === 'dummy';
    });
    this.warriorBot.group.visible = mode === 'bot';
    this.rematch();
  }

  public openModeSelect() {
    this.modeSelected = false;
    this.emitHudSnapshot();
  }

  public rematch() {
    this.playerHp = this.playerMaxHp;
    this.matchResult = 'none';
    this.scheduledHits.length = 0;
    this.pullZones.length = 0;

    this.playerPos.set(0, 0, 5.2);
    this.playerVel.set(0, 0, 0);
    this.dodgeVel.set(0, 0, 0);
    this.playerYaw = Math.PI;
    this.targetYaw = Math.PI;
    this.camYaw = Math.PI;

    this.basicCooldown = 0;
    (Object.keys(this.elementCooldowns) as ElementStanceId[]).forEach((el) => {
      this.elementCooldowns[el].skill1 = 0;
      this.elementCooldowns[el].skill2 = 0;
      this.elementCooldowns[el].skill3 = 0;
    });
    this.activeSkill = null;
    this.activeSkillLockTimer = 0;

    this.godModeActive = false;
    this.godModeRemaining = 0;
    this.godModeCooldown = 0;
    this.cutsceneTimer = 0;
    this.cutsceneEruptionFired = false;
    this.eclipseBlend = 0;
    this.arena.setEclipseFactor(0);
    this.hero.setGodMode(false, false);
    this.hero.setElementStance(this.activeElement);

    this.dummies.forEach((d) => d.resetStats());
    this.warriorBot.reset();
    this.totalArenaDamage = 0;
    this.comboCount = 0;
    this.highestHit = 0;
    this.damageHistory = [];
    this.emitHudSnapshot();
  }

  public toggleLockOn() {
    this.lockOn = !this.lockOn;
    if (this.lockOn && this.mode === 'dummy') {
      this.activeDummyIndex = this.findNearestDummyIndex(this.playerPos);
    }
    this.emitHudSnapshot();
  }

  public resetDummyStats() {
    if (this.mode === 'bot') {
      this.rematch();
      return;
    }
    this.dummies.forEach((d) => d.resetStats());
    this.totalArenaDamage = 0;
    this.comboCount = 0;
    this.highestHit = 0;
    this.damageHistory = [];
    this.emitHudSnapshot();
  }

  private findNearestDummyIndex(fromPos: THREE.Vector3): number {
    let bestIdx = 0;
    let bestDist = Infinity;
    this.dummies.forEach((d, idx) => {
      const dist = d.group.position.distanceToSquared(fromPos);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = idx;
      }
    });
    return bestIdx;
  }

  private getTargetPosition(): THREE.Vector3 {
    if (this.mode === 'bot') {
      return this.warriorBot.position;
    }
    const targetDummy = this.dummies[this.activeDummyIndex] || this.dummies[0];
    return targetDummy.group.position;
  }

  private getTargetWorldCenter(): THREE.Vector3 {
    if (this.mode === 'bot') {
      return this.warriorBot.worldCenter;
    }
    const targetDummy = this.dummies[this.activeDummyIndex] || this.dummies[0];
    return targetDummy.worldCenter;
  }

  public skipCutscene() {
    if (this.cutsceneTimer <= 0) return;
    this.cutsceneTimer = 0;
    this.hero.skipAscensionCutscene();
    this.triggerGodEruptionDamage();
    this.emitHudSnapshot();
  }

  private triggerGodEruptionDamage() {
    if (this.cutsceneEruptionFired) return;
    this.cutsceneEruptionFired = true;
    this.camShake = 0.44;
    this.camFovOffset = 6.0;

    if (this.mode === 'bot') {
      if (this.warriorBot.position.distanceTo(this.playerPos) <= 8.8 && this.warriorBot.hp > 0) {
        const dmg = Math.round(580 + Math.random() * 140);
        const res = this.warriorBot.applyHit(dmg, 'void', true, this.playerPos);
        this.vfx.spawnHitSparkBurst(res.worldHitPoint, 'void', true);
        this.recordDamagePopup(dmg, res.worldHitPoint, 'void', true, true, 'เทพทมิฬจุติ!');
        if (res.isDefeated) this.matchResult = 'victory';
      }
    } else {
      this.dummies.forEach((dummy) => {
        if (dummy.group.position.distanceTo(this.playerPos) <= 8.8) {
          const dmg = Math.round(580 + Math.random() * 140);
          const res = dummy.applyHit(dmg, 'void', true, this.playerPos);
          this.vfx.spawnHitSparkBurst(res.worldHitPoint, 'void', true);
          this.recordDamagePopup(dmg, res.worldHitPoint, 'void', true, true, 'เทพทมิฬจุติ!');
        }
      });
    }
  }

  public activateGodMode() {
    if (!this.modeSelected || this.matchResult !== 'none') return;
    if (this.godModeActive || this.godModeCooldown > 0.05 || this.cutsceneTimer > 0) return;

    this.godModeActive = true;
    this.godModeRemaining = this.godModeDuration;
    this.godModeCooldown = this.godModeMaxCooldown;
    this.cutsceneTimer = this.cutsceneDuration;
    this.cutsceneEruptionFired = false;
    this.activeSkillLockTimer = this.cutsceneDuration;

    // Reset all elemental skill cooldowns upon ascending!
    this.basicCooldown = 0;
    (Object.keys(this.elementCooldowns) as ElementStanceId[]).forEach((el) => {
      this.elementCooldowns[el].skill1 = 0;
      this.elementCooldowns[el].skill2 = 0;
      this.elementCooldowns[el].skill3 = 0;
    });

    const targetPos = this.getTargetPosition();
    _toDummy.subVectors(targetPos, this.playerPos);
    _toDummy.y = 0;
    if (_toDummy.lengthSq() > 0.01) {
      this.targetYaw = Math.atan2(_toDummy.x, _toDummy.z);
      this.playerYaw = this.targetYaw;
    }

    this.hero.setGodMode(true, true);
    this.vfx.spawnGodAscension(this.playerPos, () => this.triggerGodEruptionDamage());
    soundEngine.playAscension();
    this.camShake = 0.16;

    this.emitHudSnapshot();
  }

  public triggerDodge() {
    if (!this.modeSelected || this.matchResult !== 'none' || this.cutsceneTimer > 0) return;
    if (this.hero.dodgeTimer > 0) return;
    this.hero.triggerDodge();
    const dashDir = new THREE.Vector3(Math.sin(this.playerYaw), 0, Math.cos(this.playerYaw));
    this.dodgeVel.copy(dashDir).multiplyScalar(this.godModeActive ? 17.5 : 14.5);
    this.vfx.spawnDashTrail(this.playerPos, this.godModeActive ? 'void' : this.activeElement);
    soundEngine.playCast(this.godModeActive ? 'void' : 'wind');
  }

  private recordDamagePopup(
    dmg: number,
    worldPos: THREE.Vector3,
    element: ElementType,
    isCrit: boolean,
    isGodMode: boolean,
    label?: string,
  ) {
    this.totalArenaDamage += dmg;
    this.comboCount += 1;
    this.comboResetTimer = 4.5;
    if (dmg > this.highestHit) this.highestHit = dmg;
    this.damageHistory.push({ time: this.elapsed, amount: dmg });

    _projVec.copy(worldPos).project(this.camera);
    if (_projVec.z < 1) {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.callbacks.onFloatingDamage({
        id: this.nextDmgId++,
        x: ((_projVec.x + 1) / 2) * w + (Math.random() - 0.5) * 28,
        y: ((-_projVec.y + 1) / 2) * h - 18,
        amount: dmg,
        isCrit,
        element,
        isGodMode,
        label,
      });
    }
  }

  public castSkill(slot: SkillSlot) {
    if (!this.modeSelected || this.matchResult !== 'none' || this.cutsceneTimer > 0) return;

    const currentCd =
      slot === 'basic' ? this.basicCooldown : this.elementCooldowns[this.activeElement][slot];
    if (currentCd > 0.01) return;
    if (this.activeSkillLockTimer > 0.08 && slot !== 'basic') return;

    let targetDummy = this.dummies[0];
    if (this.mode === 'dummy') {
      const targetIdx = this.findNearestDummyIndex(this.playerPos);
      this.activeDummyIndex = targetIdx;
      targetDummy = this.dummies[targetIdx];
    }

    const targetPos = this.getTargetPosition().clone();
    _toDummy.subVectors(targetPos, this.playerPos);
    _toDummy.y = 0;
    const distToTarget = _toDummy.length();
    if (distToTarget > 0.05) {
      this.targetYaw = Math.atan2(_toDummy.x, _toDummy.z);
      this.playerYaw = this.targetYaw;
    }

    const cdScale = this.godModeActive ? 0.6 : 1;

    if (slot === 'basic') {
      if (distToTarget > 2.2 && distToTarget < 7.0) {
        _toDummy.normalize();
        this.dodgeVel.copy(_toDummy).multiplyScalar(this.godModeActive ? 10.5 : 8.0);
      }

      this.basicCooldown = BASIC_ATTACK_CONFIG.cooldown * cdScale;
      this.activeSkill = 'basic';
      this.activeSkillLockTimer = BASIC_ATTACK_CONFIG.castDuration * 0.55;
      this.hero.triggerSlotAnimation(this.activeElement, 'basic', BASIC_ATTACK_CONFIG.castDuration);

      const vfxElem = this.godModeActive ? 'void' : this.activeElement;
      soundEngine.playCast(vfxElem);
      this.vfx.spawnBasicSlash(this.playerPos, this.playerYaw, vfxElem, this.comboIndex);
      if (this.godModeActive) {
        this.vfx.spawnBasicSlash(this.playerPos, this.playerYaw, this.activeElement, (this.comboIndex + 1) % 3);
      }
      this.comboIndex = (this.comboIndex + 1) % 3;

      this.scheduledHits.push({
        timeRemaining: BASIC_ATTACK_CONFIG.impactDelay,
        element: this.activeElement,
        slot: 'basic',
        baseDamage: BASIC_ATTACK_CONFIG.baseDamage,
        damageVariance: BASIC_ATTACK_CONFIG.damageVariance,
        critChance: BASIC_ATTACK_CONFIG.critChance,
        critMultiplier: BASIC_ATTACK_CONFIG.critMultiplier,
        range: BASIC_ATTACK_CONFIG.range,
        aoeRadius: BASIC_ATTACK_CONFIG.aoeRadius,
        targetDummy,
        impactPos: targetPos,
        hitIndex: 0,
        totalHits: 1,
      });

      this.emitHudSnapshot();
      return;
    }

    const stance = getElementStance(this.activeElement);
    const skillIndex = slot === 'skill1' ? 0 : slot === 'skill2' ? 1 : 2;
    const skill = stance.skills[skillIndex];

    this.elementCooldowns[this.activeElement][slot] = skill.cooldown * cdScale;
    this.activeSkill = slot;
    this.activeSkillLockTimer = skill.castDuration * (this.godModeActive ? 0.48 : 0.58);

    this.hero.triggerSlotAnimation(this.activeElement, slot, skill.castDuration);
    soundEngine.playCast(this.activeElement);

    // Spawn Elemental Spectacle VFX + Mobility + Pull Zones
    const casterOrigin = this.playerPos.clone();

    if (this.activeElement === 'earth') {
      if (slot === 'skill1') {
        this.vfx.spawnEarthFissureCleave(casterOrigin, targetPos);
      } else if (slot === 'skill2') {
        this.vfx.spawnEarthMonolithCrush(targetPos);
      } else {
        // Cataclysmic Fault: leap toward target
        if (distToTarget > 0.2) {
          this.dodgeVel.copy(_toDummy).normalize().multiplyScalar(Math.min(18, distToTarget * 1.9));
        }
        this.vfx.spawnEarthCataclysmicFault(targetPos);
        this.pullZones.push({ center: targetPos.clone(), radius: 7.5, strength: 6.5, remaining: 1.5 });
      }
    } else if (this.activeElement === 'water') {
      if (slot === 'skill1') {
        this.vfx.spawnWaterLeviathanSurge(casterOrigin, targetPos);
      } else if (slot === 'skill2') {
        this.vfx.spawnWaterAbyssalVortex(targetPos);
        this.pullZones.push({ center: targetPos.clone(), radius: 6.5, strength: 7.4, remaining: 2.3 });
      } else {
        this.vfx.spawnWaterTidalOblivion(targetPos);
        this.pullZones.push({ center: targetPos.clone(), radius: 8.5, strength: 3.5, remaining: 2.2 });
      }
    } else if (this.activeElement === 'wind') {
      if (slot === 'skill1') {
        this.vfx.spawnWindSonicRazor(casterOrigin, targetPos);
      } else if (slot === 'skill2') {
        this.vfx.spawnWindTempestMaelstrom(targetPos);
        this.pullZones.push({ center: targetPos.clone(), radius: 6.2, strength: 6.2, remaining: 1.45 });
      } else {
        // Void Severance: high-speed wind blink straight through the enemy!
        if (distToTarget > 0.2) {
          this.dodgeVel.copy(_toDummy).normalize().multiplyScalar(22);
        }
        this.vfx.spawnWindVoidSeverance(casterOrigin, targetPos);
        this.pullZones.push({ center: targetPos.clone(), radius: 7.0, strength: 7.5, remaining: 0.9 });
      }
    } else if (this.activeElement === 'fire') {
      if (slot === 'skill1') {
        this.vfx.spawnFireSolarCrescent(casterOrigin, targetPos);
      } else if (slot === 'skill2') {
        this.vfx.spawnFirePyroclasticPillar(targetPos);
      } else {
        // Supernova Impact: soar toward target!
        if (distToTarget > 0.2) {
          this.dodgeVel.copy(_toDummy).normalize().multiplyScalar(Math.min(18, distToTarget * 1.85));
        }
        this.vfx.spawnFireSupernovaImpact(casterOrigin, targetPos);
      }
    } else if (this.activeElement === 'lightning') {
      if (slot === 'skill1') {
        // Lightning Lance: bolt dash straight through the target!
        const dir = distToTarget > 0.05 ? _toDummy.clone().normalize() : new THREE.Vector3(Math.sin(this.playerYaw), 0, Math.cos(this.playerYaw));
        const dashEnd = targetPos.clone().addScaledVector(dir, 2.8);
        this.dodgeVel.copy(dir).multiplyScalar(26);
        this.vfx.spawnLightningLance(casterOrigin, dashEnd);
      } else if (slot === 'skill2') {
        const chainTargets =
          this.mode === 'bot'
            ? [targetPos]
            : this.dummies
                .filter((d) => d.group.position.distanceTo(targetPos) <= skill.aoeRadius + 2.5)
                .map((d) => d.group.position.clone());
        if (chainTargets.length === 0) chainTargets.push(targetPos);
        this.vfx.spawnLightningChainTempest(casterOrigin, chainTargets);
      } else {
        this.vfx.spawnLightningHeavenThunder(targetPos);
      }
    }

    const hitCount = skill.hits || 1;
    const interval = skill.multiHitInterval || 0.14;
    for (let h = 0; h < hitCount; h++) {
      this.scheduledHits.push({
        timeRemaining: skill.impactDelay + h * interval,
        element: this.activeElement,
        slot,
        baseDamage: skill.baseDamage,
        damageVariance: skill.damageVariance,
        critChance: skill.critChance,
        critMultiplier: skill.critMultiplier,
        range: skill.range,
        aoeRadius: skill.aoeRadius,
        targetDummy,
        impactPos: targetPos,
        hitIndex: h,
        totalHits: hitCount,
      });
    }

    this.emitHudSnapshot();
  }

  private applySkillControlAndDebuffs(
    hit: ScheduledHit,
    target: TrainingDummy | WarriorBot,
  ): string | undefined {
    const { element, slot, hitIndex, totalHits } = hit;
    if (slot === 'basic') return undefined;

    let label: string | undefined;

    if (element === 'earth') {
      if (slot === 'skill1' && hitIndex === 0) {
        target.applyFissureDrop(0.38, 0.95);
        target.applyStatus('armor_break', 5.0);
        label = 'เกราะแตก!';
      } else if (slot === 'skill2' && hitIndex === 0) {
        target.applyStatus('rooted', 2.8);
        label = 'ตรึงศิลา!';
      } else if (slot === 'skill3' && hitIndex === 0) {
        target.applyStatus('stunned', 3.0);
        label = 'มึนงง!';
      }
    } else if (element === 'water') {
      if (slot === 'skill1' && hitIndex === 0) {
        target.applyStatus('slowed', 4.5);
        label = 'คลื่นกระแทก!';
      } else if (slot === 'skill2') {
        target.applyStatus('slowed', 2.0);
        if (hitIndex === totalHits - 1) label = 'บดอัดใต้น้ำ!';
      } else if (slot === 'skill3' && hitIndex === 0) {
        if (target instanceof WarriorBot) target.stripBuffs();
        else target.applyStatus('armor_break', 4.5);
        target.applyStatus('drowning', 3.5);
        target.applyStatus('slowed', 3.5);
        label = 'ล้างบัฟ!';
      }
    } else if (element === 'wind') {
      if (slot === 'skill1' && hitIndex === 0) {
        label = 'ทะลุเกราะ!';
      } else if (slot === 'skill2') {
        if (hitIndex === 0) {
          target.applyVerticalLift(1.65, 1.35);
          label = 'ลอยกลางอากาศ!';
        } else if (hitIndex === totalHits - 1) {
          target.applyVerticalLift(0, 0);
          label = 'กระแทกพสุธา!';
        }
      } else if (slot === 'skill3' && hitIndex === 0) {
        label = 'ตัดสุญญากาศ!';
      }
    } else if (element === 'fire') {
      if (slot === 'skill1' && hitIndex === 0) {
        target.applyStatus('heal_reduce', 5.0);
        target.applyStatus('burning', 3.5);
        label = 'ลดฮีล!';
      } else if (slot === 'skill2' && hitIndex === 0) {
        target.applyStatus('armor_break', 5.5);
        target.applyStatus('burning', 3.5);
        label = 'ละลายเกราะ!';
      } else if (slot === 'skill3' && hitIndex === 0) {
        if (target instanceof WarriorBot) target.stripBuffs();
        else target.applyStatus('armor_break', 5.0);
        target.applyStatus('burning', 4.5);
        target.applyStatus('heal_reduce', 5.5);
        label = 'ซูเปอร์โนวา!';
      }
    } else if (element === 'lightning') {
      if (slot === 'skill1' && hitIndex === 1) {
        label = 'ระเบิดสายฟ้า!';
      } else if (slot === 'skill2' && hitIndex === 0) {
        target.applyStatus('shocked', 4.0);
        label = 'ช็อก!';
      } else if (slot === 'skill3' && hitIndex === 0) {
        target.applyStatus('shocked', 4.5);
        target.applyStatus('stunned', 1.4);
        label = 'อัสนีพิพากษา!';
      }
    }

    return label;
  }

  private computeHitDamage(
    hit: ScheduledHit,
    target: TrainingDummy | WarriorBot,
    targetPos: THREE.Vector3,
    isSecondary: boolean,
  ): { dmg: number; isCrit: boolean } {
    const variance = (Math.random() * 2 - 1) * hit.damageVariance;
    const critBoost = this.godModeActive ? 0.2 : 0;
    const isCrit = Math.random() < hit.critChance + critBoost;
    const godMult = this.godModeActive ? 1.65 : 1.0;

    // Special distance/pierce scaling mechanics
    let specialMult = target.getDamageTakenMultiplier();
    if (hit.element === 'wind' && hit.slot === 'skill1') {
      // Sonic Razor ignores armor -> +25% true damage pierce bonus
      specialMult = Math.max(specialMult, 1.25);
    } else if (hit.element === 'water' && hit.slot === 'skill2') {
      // Abyssal Vortex: closer to vortex center = higher crushing pressure!
      const distFromCore = targetPos.distanceTo(hit.impactPos);
      const proximity = 1 - THREE.MathUtils.clamp(distFromCore / 5.5, 0, 1);
      specialMult *= 1.0 + proximity * 0.55;
    }

    const raw =
      (hit.baseDamage + variance) *
      godMult *
      specialMult *
      (isCrit ? hit.critMultiplier : 1) *
      (isSecondary ? 0.85 : 1);

    return { dmg: Math.max(15, Math.round(raw)), isCrit };
  }

  private resolveScheduledHit(hit: ScheduledHit) {
    if (!this.modeSelected || this.matchResult !== 'none') return;

    const { element, slot, targetDummy, impactPos, hitIndex } = hit;
    const displayElem: ElementType = this.godModeActive && slot === 'basic' ? 'void' : element;

    const effectiveRange = this.godModeActive && slot === 'basic' ? hit.range + 2.0 : hit.range;
    const effectiveAoe = this.godModeActive ? hit.aoeRadius + 1.4 : hit.aoeRadius;

    if (this.mode === 'bot') {
      if (this.warriorBot.hp <= 0) return;
      const dist = this.warriorBot.position.distanceTo(this.playerPos);
      if (slot === 'basic' && dist > effectiveRange) return;

      const label = this.applySkillControlAndDebuffs(hit, this.warriorBot);
      const { dmg, isCrit } = this.computeHitDamage(hit, this.warriorBot, this.warriorBot.position, false);

      const res = this.warriorBot.applyHit(dmg, displayElem, isCrit, this.playerPos);
      this.vfx.spawnHitSparkBurst(res.worldHitPoint, displayElem, isCrit);
      if (this.godModeActive && hitIndex === 0 && slot !== 'basic') {
        this.vfx.spawnShockwave(this.warriorBot.position, 0xdc2626, 4.2, 0.45);
      }

      this.recordDamagePopup(dmg, res.worldHitPoint, displayElem, isCrit, this.godModeActive, label);
      soundEngine.playImpact(displayElem, isCrit);

      const heavyShake = slot === 'skill3' ? 1.65 : 1.0;
      this.camShake = Math.min(0.45, this.camShake + (isCrit ? 0.24 : 0.14) * heavyShake);
      this.camFovOffset = Math.min(4.8, this.camFovOffset + (slot === 'basic' ? 0.9 : 2.8));

      if (res.isDefeated) {
        this.matchResult = 'victory';
        this.emitHudSnapshot();
      }
      return;
    }

    const hitDummies = this.dummies.filter((d) => {
      if (slot === 'basic') {
        return d.group.position.distanceTo(this.playerPos) <= effectiveRange;
      }
      return d.group.position.distanceTo(impactPos) <= effectiveAoe;
    });

    if (hitDummies.length === 0 && slot !== 'basic') {
      hitDummies.push(targetDummy);
    }

    let maxShake = 0;

    hitDummies.forEach((dummy, idx) => {
      const debuffLabel = this.applySkillControlAndDebuffs(hit, dummy);
      const { dmg, isCrit } = this.computeHitDamage(hit, dummy, dummy.group.position, idx > 0);

      const res = dummy.applyHit(dmg, displayElem, isCrit, this.playerPos);
      this.vfx.spawnHitSparkBurst(res.worldHitPoint, displayElem, isCrit);
      if (this.godModeActive && idx === 0 && hitIndex === 0 && slot !== 'basic') {
        this.vfx.spawnShockwave(dummy.group.position, 0xdc2626, 4.2, 0.45);
      }

      this.recordDamagePopup(
        dmg,
        res.worldHitPoint,
        displayElem,
        isCrit,
        this.godModeActive,
        res.isKilledReset ? 'RESET!' : idx === 0 ? debuffLabel : undefined,
      );

      if (idx === 0) {
        soundEngine.playImpact(displayElem, isCrit);
        maxShake = isCrit ? 0.24 : 0.14;
      }
    });

    if (hitDummies.length > 0) {
      const heavyShake = slot === 'skill3' ? 1.65 : 1.0;
      this.camShake = Math.min(0.45, this.camShake + maxShake * heavyShake);
      this.camFovOffset = Math.min(4.8, this.camFovOffset + (slot === 'basic' ? 0.9 : 2.8));
    }
  }

  private updateMovement(dt: number) {
    _camForward.set(Math.sin(this.camYaw), 0, Math.cos(this.camYaw)).negate().normalize();
    _camRight.set(_camForward.z, 0, -_camForward.x).negate().normalize();

    let inX = 0;
    let inY = 0;
    if (this.modeSelected && this.matchResult === 'none' && this.cutsceneTimer <= 0) {
      inX = this.virtualMoveX;
      inY = this.virtualMoveY;
      if (this.keys['KeyW'] || this.keys['ArrowUp']) inY += 1;
      if (this.keys['KeyS'] || this.keys['ArrowDown']) inY -= 1;
      if (this.keys['KeyD'] || this.keys['ArrowRight']) inX += 1;
      if (this.keys['KeyA'] || this.keys['ArrowLeft']) inX -= 1;
    }

    _moveDir.set(0, 0, 0);
    _moveDir.addScaledVector(_camForward, inY);
    _moveDir.addScaledVector(_camRight, inX);

    const hasInput = _moveDir.lengthSq() > 0.01;
    const isSprinting = Boolean(this.keys['ShiftLeft'] || this.keys['ShiftRight']) || this.godModeActive;
    const maxSpeed = (isSprinting ? 8.2 : 5.4) * (this.godModeActive ? 1.18 : 1);

    if (hasInput && this.activeSkillLockTimer <= 0.05) {
      _moveDir.normalize();
      const targetVx = _moveDir.x * maxSpeed;
      const targetVz = _moveDir.z * maxSpeed;
      this.playerVel.x = THREE.MathUtils.damp(this.playerVel.x, targetVx, 14, dt);
      this.playerVel.z = THREE.MathUtils.damp(this.playerVel.z, targetVz, 14, dt);
      this.targetYaw = Math.atan2(_moveDir.x, _moveDir.z);
    } else {
      this.playerVel.x = THREE.MathUtils.damp(this.playerVel.x, 0, 14, dt);
      this.playerVel.z = THREE.MathUtils.damp(this.playerVel.z, 0, 14, dt);
    }

    this.playerPos.addScaledVector(this.playerVel, dt);
    this.playerPos.addScaledVector(this.dodgeVel, dt);
    this.dodgeVel.multiplyScalar(Math.exp(-9.5 * dt));

    const maxR = this.arena.arenaRadius - 1.2;
    const rLen = Math.hypot(this.playerPos.x, this.playerPos.z);
    if (rLen > maxR) {
      const scale = maxR / rLen;
      this.playerPos.x *= scale;
      this.playerPos.z *= scale;
    }

    if (this.mode === 'dummy') {
      for (const d of this.dummies) {
        const dx = this.playerPos.x - d.group.position.x;
        const dz = this.playerPos.z - d.group.position.z;
        const dist = Math.hypot(dx, dz);
        const minSep = 1.15;
        if (dist < minSep && dist > 0.001) {
          this.playerPos.x = d.group.position.x + (dx / dist) * minSep;
          this.playerPos.z = d.group.position.z + (dz / dist) * minSep;
        }
      }
    } else {
      const dx = this.playerPos.x - this.warriorBot.position.x;
      const dz = this.playerPos.z - this.warriorBot.position.z;
      const dist = Math.hypot(dx, dz);
      const minSep = 1.1;
      if (dist < minSep && dist > 0.001) {
        this.playerPos.x = this.warriorBot.position.x + (dx / dist) * minSep;
        this.playerPos.z = this.warriorBot.position.z + (dz / dist) * minSep;
      }
    }

    let angleDiff = this.targetYaw - this.playerYaw;
    while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
    while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
    this.playerYaw += angleDiff * (1 - Math.exp(-15 * dt));

    this.hero.root.position.copy(this.playerPos);
    this.hero.root.rotation.y = this.playerYaw;

    const groundSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    this.hero.update(dt, this.elapsed, groundSpeed, maxSpeed, isSprinting);
  }

  private updateCamera(dt: number) {
    if (this.cutsceneTimer > 0) {
      const u = THREE.MathUtils.clamp(1 - this.cutsceneTimer / this.cutsceneDuration, 0, 1);
      let desiredFov = 52;

      if (u < 0.28) {
        const b1 = u / 0.28;
        const angle = this.playerYaw + 0.16 - b1 * 0.14;
        const dist = THREE.MathUtils.lerp(1.52, 1.28, b1);
        _desiredCamPos.set(
          this.playerPos.x + Math.sin(angle) * dist,
          1.58 - b1 * 0.05,
          this.playerPos.z + Math.cos(angle) * dist,
        );
        _lookTarget.set(this.playerPos.x, 1.56, this.playerPos.z);
        desiredFov = 39;

        this.currentCamPos.lerp(_desiredCamPos, Math.min(1, dt * 16));
        this.currentLookAt.lerp(_lookTarget, Math.min(1, dt * 18));
      } else if (u < 0.63) {
        const b2 = (u - 0.28) / 0.35;
        const angle = THREE.MathUtils.lerp(this.playerYaw + 0.35, this.playerYaw + Math.PI * 1.12, b2);
        const dist = THREE.MathUtils.lerp(2.45, 3.35, b2);
        _desiredCamPos.set(
          this.playerPos.x + Math.sin(angle) * dist,
          THREE.MathUtils.lerp(1.38, 1.08, b2),
          this.playerPos.z + Math.cos(angle) * dist,
        );
        _lookTarget.set(this.playerPos.x, 1.65 + b2 * 0.28, this.playerPos.z);
        desiredFov = THREE.MathUtils.lerp(44, 50, b2);

        this.currentCamPos.lerp(_desiredCamPos, Math.min(1, dt * 10));
        this.currentLookAt.lerp(_lookTarget, Math.min(1, dt * 12));
      } else {
        const b3 = (u - 0.63) / 0.37;
        const easeOut = 1 - Math.pow(1 - b3, 3);
        const angle = this.playerYaw + Math.PI * 1.06;
        const dist = THREE.MathUtils.lerp(3.25, 5.4, easeOut);
        _desiredCamPos.set(
          this.playerPos.x + Math.sin(angle) * dist,
          THREE.MathUtils.lerp(0.88, 2.25, easeOut),
          this.playerPos.z + Math.cos(angle) * dist,
        );
        _lookTarget.set(this.playerPos.x, THREE.MathUtils.lerp(1.85, 1.45, easeOut), this.playerPos.z);
        desiredFov = THREE.MathUtils.lerp(62, 52, easeOut);

        this.currentCamPos.lerp(_desiredCamPos, Math.min(1, dt * 12));
        this.currentLookAt.lerp(_lookTarget, Math.min(1, dt * 14));
      }

      this.camera.position.copy(this.currentCamPos);
      if (this.camShake > 0.001) {
        this.camera.position.x += (Math.random() - 0.5) * this.camShake;
        this.camera.position.y += (Math.random() - 0.5) * this.camShake;
        this.camShake *= Math.exp(-10 * dt);
      }
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, desiredFov, 14, dt);
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(this.currentLookAt);
      return;
    }

    if (this.lockOn && !this.isDragging && this.modeSelected) {
      const targetPos = this.getTargetPosition();
      _toDummy.subVectors(targetPos, this.playerPos);
      const desiredCamYaw = Math.atan2(-_toDummy.x, -_toDummy.z);
      let diff = desiredCamYaw - this.camYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.camYaw += diff * (1 - Math.exp(-2.2 * dt));
    }

    const horizDist = Math.cos(this.camPitch) * this.camDistance;
    const vertDist = Math.sin(this.camPitch) * this.camDistance + 1.55;

    const shoulderSideX = Math.cos(this.camYaw) * 0.52;
    const shoulderSideZ = -Math.sin(this.camYaw) * 0.52;

    _desiredCamPos.set(
      this.playerPos.x + Math.sin(this.camYaw) * horizDist + shoulderSideX,
      Math.max(0.75, vertDist),
      this.playerPos.z + Math.cos(this.camYaw) * horizDist + shoulderSideZ,
    );

    _lookTarget.set(
      this.playerPos.x + shoulderSideX * 0.65,
      1.38,
      this.playerPos.z + shoulderSideZ * 0.65,
    );

    if (this.lockOn && this.modeSelected) {
      _lookTarget.lerp(this.getTargetWorldCenter(), 0.34);
    }

    this.currentCamPos.x = THREE.MathUtils.damp(this.currentCamPos.x, _desiredCamPos.x, 12, dt);
    this.currentCamPos.y = THREE.MathUtils.damp(this.currentCamPos.y, _desiredCamPos.y, 12, dt);
    this.currentCamPos.z = THREE.MathUtils.damp(this.currentCamPos.z, _desiredCamPos.z, 12, dt);

    this.currentLookAt.x = THREE.MathUtils.damp(this.currentLookAt.x, _lookTarget.x, 14, dt);
    this.currentLookAt.y = THREE.MathUtils.damp(this.currentLookAt.y, _lookTarget.y, 14, dt);
    this.currentLookAt.z = THREE.MathUtils.damp(this.currentLookAt.z, _lookTarget.z, 14, dt);

    this.camera.position.copy(this.currentCamPos);

    if (this.camShake > 0.001) {
      this.camera.position.x += (Math.random() - 0.5) * this.camShake;
      this.camera.position.y += (Math.random() - 0.5) * this.camShake;
      this.camShake *= Math.exp(-12 * dt);
    } else {
      this.camShake = 0;
    }

    if (this.camFovOffset > 0.01) {
      this.camera.fov = 52 + this.camFovOffset;
      this.camera.updateProjectionMatrix();
      this.camFovOffset *= Math.exp(-7 * dt);
    } else if (Math.abs(this.camera.fov - 52) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 52, 10, dt);
      this.camera.updateProjectionMatrix();
    }

    this.camera.lookAt(this.currentLookAt);
  }

  private emitHudSnapshot() {
    const windowStart = this.elapsed - 5.0;
    this.damageHistory = this.damageHistory.filter((d) => d.time >= windowStart);
    const windowSum = this.damageHistory.reduce((acc, s) => acc + s.amount, 0);
    const span =
      this.damageHistory.length > 1
        ? Math.max(1.0, this.elapsed - this.damageHistory[0].time)
        : 1.0;
    const dps = this.damageHistory.length > 0 ? Math.round(windowSum / Math.min(5.0, span)) : 0;

    const target =
      this.mode === 'bot' ? this.warriorBot : this.dummies[this.activeDummyIndex] || this.dummies[0];

    const cutsceneProgress =
      this.cutsceneTimer > 0
        ? THREE.MathUtils.clamp(1 - this.cutsceneTimer / this.cutsceneDuration, 0, 1)
        : 0;
    const cutscenePhase: HudSnapshot['cutscenePhase'] =
      this.cutsceneTimer <= 0
        ? 'none'
        : cutsceneProgress < 0.28
          ? 'awakening'
          : cutsceneProgress < 0.63
            ? 'ascension'
            : 'eruption';

    const curElCds = this.elementCooldowns[this.activeElement];

    this.callbacks.onHudUpdate({
      mode: this.mode,
      modeSelected: this.modeSelected,
      activeElement: this.activeElement,
      cooldowns: {
        basic: this.basicCooldown,
        skill1: curElCds.skill1,
        skill2: curElCds.skill2,
        skill3: curElCds.skill3,
      },
      activeSkill: this.activeSkill,
      targetDummy: {
        id: target.id,
        name: target.name,
        hp: target.hp,
        maxHp: target.maxHp,
        totalDamage: target.totalDamage,
        dps,
        comboCount: target.comboCount,
        lastElement: target.lastElement,
        activeStatuses: target.getActiveStatuses(),
      },
      playerHp: this.playerHp,
      playerMaxHp: this.playerMaxHp,
      matchResult: this.matchResult,
      totalArenaDamage: this.totalArenaDamage,
      dps,
      comboCount: this.comboCount,
      highestHit: this.highestHit,
      lockOn: this.lockOn,
      godModeActive: this.godModeActive,
      godModeRemaining: this.godModeRemaining,
      godModeDuration: this.godModeDuration,
      godModeCooldown: this.godModeCooldown,
      godModeMaxCooldown: this.godModeMaxCooldown,
      cutsceneActive: this.cutsceneTimer > 0,
      cutscenePhase,
      cutsceneProgress,
    });
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;

      const rawDt = this.clock.getDelta();
      const dt = Math.min(rawDt, 0.05);
      this.elapsed += dt;

      const inCutscene = this.cutsceneTimer > 0;
      if (inCutscene) {
        this.cutsceneTimer = Math.max(0, this.cutsceneTimer - dt);
      }
      const worldDt = inCutscene ? dt * 0.14 : dt;

      const targetEclipse = inCutscene ? 1.0 : this.godModeActive ? 0.55 : 0.0;
      this.eclipseBlend = THREE.MathUtils.damp(this.eclipseBlend, targetEclipse, 5.5, dt);
      this.arena.setEclipseFactor(this.eclipseBlend);
      this.hemiLight.intensity = THREE.MathUtils.lerp(0.85, 0.28, this.eclipseBlend);
      this.keyLight.intensity = THREE.MathUtils.lerp(2.25, 0.58, this.eclipseBlend);
      this.rimLight.intensity = THREE.MathUtils.lerp(0.95, 2.35, this.eclipseBlend);
      this.rimLight.color.lerpColors(this.normalRimColor, this.eclipseRimColor, this.eclipseBlend);
      if (this.scene.background instanceof THREE.Color) {
        this.scene.background.lerpColors(this.normalBgColor, this.eclipseBgColor, this.eclipseBlend);
      }
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.lerpColors(this.normalFogColor, this.eclipseFogColor, this.eclipseBlend);
      }

      if (this.godModeActive) {
        if (!inCutscene) {
          this.godModeRemaining = Math.max(0, this.godModeRemaining - dt);
        }
        this.godAuraTimer += dt;
        if (this.godAuraTimer >= 0.09) {
          this.godAuraTimer = 0;
          this.vfx.spawnGodAuraMote(this.playerPos);
        }
        if (this.godModeRemaining <= 0) {
          this.godModeActive = false;
          this.hero.setGodMode(false, false);
          this.hero.setElementStance(this.activeElement);
        }
      }
      if (this.godModeCooldown > 0 && !inCutscene) {
        this.godModeCooldown = Math.max(0, this.godModeCooldown - dt);
      }

      if (this.basicCooldown > 0) this.basicCooldown = Math.max(0, this.basicCooldown - dt);
      (Object.keys(this.elementCooldowns) as ElementStanceId[]).forEach((el) => {
        const cds = this.elementCooldowns[el];
        if (cds.skill1 > 0) cds.skill1 = Math.max(0, cds.skill1 - dt);
        if (cds.skill2 > 0) cds.skill2 = Math.max(0, cds.skill2 - dt);
        if (cds.skill3 > 0) cds.skill3 = Math.max(0, cds.skill3 - dt);
      });

      if (this.activeSkillLockTimer > 0) {
        this.activeSkillLockTimer = Math.max(0, this.activeSkillLockTimer - dt);
        if (this.activeSkillLockTimer <= 0) this.activeSkill = null;
      }

      if (this.comboResetTimer > 0) {
        this.comboResetTimer = Math.max(0, this.comboResetTimer - worldDt);
        if (this.comboResetTimer <= 0) this.comboCount = 0;
      }

      // Apply vortex / crater / tornado pull forces to targets
      for (let i = this.pullZones.length - 1; i >= 0; i--) {
        const z = this.pullZones[i];
        z.remaining -= worldDt;
        if (this.mode === 'bot') {
          if (this.warriorBot.position.distanceTo(z.center) <= z.radius) {
            this.warriorBot.applyPull(z.center, z.strength, worldDt);
          }
        } else {
          this.dummies.forEach((d) => {
            if (d.group.position.distanceTo(z.center) <= z.radius) {
              d.applyPull(z.center, z.strength, worldDt);
            }
          });
        }
        if (z.remaining <= 0) this.pullZones.splice(i, 1);
      }

      // Resolve scheduled skill impacts
      for (let i = this.scheduledHits.length - 1; i >= 0; i--) {
        const hit = this.scheduledHits[i];
        hit.timeRemaining -= dt;
        if (hit.timeRemaining <= 0) {
          this.resolveScheduledHit(hit);
          this.scheduledHits.splice(i, 1);
        }
      }

      this.arena.update(this.elapsed, dt);
      this.updateMovement(dt);

      if (this.mode === 'dummy') {
        this.dummies.forEach((d) => d.update(worldDt, this.elapsed));
      } else {
        const canBotFight = this.modeSelected && this.matchResult === 'none' && !inCutscene;
        const botStrike = this.warriorBot.update(
          worldDt,
          this.elapsed,
          this.playerPos,
          this.hero.dodgeTimer,
          this.arena.arenaRadius,
          this.vfx,
          canBotFight,
        );
        if (botStrike && canBotFight) {
          this.playerHp = Math.max(0, this.playerHp - botStrike.damage);
          this.vfx.spawnWeaponImpact(botStrike.worldHitPoint);
          soundEngine.playPlayerDamaged();
          this.camShake = Math.min(0.42, this.camShake + (botStrike.isCleave ? 0.3 : 0.2));

          _projVec.copy(botStrike.worldHitPoint).project(this.camera);
          if (_projVec.z < 1) {
            const w = this.container.clientWidth || window.innerWidth;
            const h = this.container.clientHeight || window.innerHeight;
            this.callbacks.onFloatingDamage({
              id: this.nextDmgId++,
              x: ((_projVec.x + 1) / 2) * w,
              y: ((-_projVec.y + 1) / 2) * h - 24,
              amount: botStrike.damage,
              isCrit: botStrike.isCleave,
              element: 'void',
              isPlayerHit: true,
              label: botStrike.isCleave ? 'ฟันหนัก!' : undefined,
            });
          }

          if (this.playerHp <= 0) {
            this.matchResult = 'defeat';
            this.emitHudSnapshot();
          }
        }
      }

      this.vfx.update(dt);
      this.updateCamera(dt);

      this.hudThrottle += dt;
      if (this.hudThrottle >= (inCutscene ? 0.03 : 0.065)) {
        this.hudThrottle = 0;
        this.emitHudSnapshot();
      }

      if (this.isSoftwareGl || !this.composer) {
        this.renderer.render(this.scene, this.camera);
      } else {
        this.composer.render();
      }

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    canvas.removeEventListener('wheel', this.onWheel);
    canvas.removeEventListener('contextmenu', this.onContextMenu);
    canvas.removeEventListener('webglcontextlost', this.onWebglLost);
    canvas.removeEventListener('webglcontextrestored', this.onWebglRestored);

    this.vfx.dispose();
    this.dummies.forEach((d) => d.dispose());
    this.warriorBot.dispose();
    this.hero.dispose();
    this.arena.dispose();
    this.materials.dispose();
    this.composer?.dispose();
    this.renderer.dispose();

    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
