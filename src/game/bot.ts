import * as THREE from 'three';
import { ElementType, StatusEffectType } from '../types/game';
import { HumanHeroRig } from './character';
import { GameMaterialLibrary } from './materials';
import { ElementalVfxManager } from './vfx';

export interface BotHitResult {
  worldHitPoint: THREE.Vector3;
  isDefeated: boolean;
}

export interface BotAttackStrike {
  damage: number;
  worldHitPoint: THREE.Vector3;
  isCleave: boolean;
}

type BotAiState = 'chase' | 'windup' | 'recover' | 'defeated';

const _toPlayer = new THREE.Vector3();
const _knockback = new THREE.Vector3();
const _pullVec = new THREE.Vector3();

export class WarriorBot {
  public readonly id = 'bot-warlord';
  public readonly name = 'อัศวินเหล็ก (บอทอาวุธ)';
  public readonly group = new THREE.Group();
  public readonly rig: HumanHeroRig;
  public readonly worldCenter = new THREE.Vector3();

  public hp = 15000;
  public maxHp = 15000;
  public totalDamage = 0;
  public comboCount = 0;
  public lastElement: ElementType | null = null;

  public readonly position = new THREE.Vector3(0, 0, -4.5);
  public yaw = 0;
  private readonly velocity = new THREE.Vector3();
  private readonly knockVel = new THREE.Vector3();

  private state: BotAiState = 'chase';
  private stateTimer = 0;
  private attackType: 'horizontal' | 'cleave' = 'horizontal';
  private strikeResolved = false;
  private strafeDir = 1;
  private hitFlashTimer = 0;

  private readonly statuses = new Map<StatusEffectType, number>();
  private liftHeight = 0;
  private liftTimer = 0;
  private dropDepth = 0;
  private dropTimer = 0;
  private defenseStripped = false;

  private readonly telegraphRing: THREE.Mesh;
  private readonly telegraphMat: THREE.MeshBasicMaterial;
  private readonly disposables: { dispose: () => void }[] = [];

  constructor(materials: GameMaterialLibrary) {
    this.rig = new HumanHeroRig(materials, { isBot: true });
    this.rig.attachGreatsword(materials);
    this.group.add(this.rig.root);

    const ringGeo = new THREE.RingGeometry(0.95, 1.35, 40);
    ringGeo.rotateX(-Math.PI / 2);
    this.telegraphMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.telegraphRing = new THREE.Mesh(ringGeo, this.telegraphMat);
    this.telegraphRing.position.y = 0.03;
    this.group.add(this.telegraphRing);
    this.disposables.push(ringGeo, this.telegraphMat);

    this.reset();
  }

  public reset() {
    this.hp = this.maxHp;
    this.totalDamage = 0;
    this.comboCount = 0;
    this.lastElement = null;
    this.position.set(0, 0, -4.5);
    this.velocity.set(0, 0, 0);
    this.knockVel.set(0, 0, 0);
    this.yaw = 0;
    this.state = 'chase';
    this.stateTimer = 0;
    this.strikeResolved = false;
    this.hitFlashTimer = 0;
    this.statuses.clear();
    this.liftTimer = 0;
    this.dropTimer = 0;
    this.defenseStripped = false;
    this.telegraphMat.opacity = 0;
    this.rig.setHitFlash(false);
    this.rig.root.position.copy(this.position);
    this.rig.root.rotation.y = this.yaw;
    this.updateWorldCenter();
  }

  public updateWorldCenter() {
    this.worldCenter.set(this.position.x, 1.38 + this.rig.root.position.y, this.position.z);
  }

  public applyStatus(status: StatusEffectType, duration: number) {
    const existing = this.statuses.get(status) || 0;
    this.statuses.set(status, Math.max(existing, duration));
    if (status === 'stunned' && this.state === 'windup') {
      this.state = 'recover';
      this.stateTimer = 0;
      this.telegraphMat.opacity = 0;
    }
  }

  public stripBuffs() {
    this.defenseStripped = true;
    this.applyStatus('armor_break', 6.0);
  }

  public getActiveStatuses(): StatusEffectType[] {
    return Array.from(this.statuses.keys());
  }

  public getDamageTakenMultiplier(): number {
    let mult = 1.0;
    if (this.statuses.has('armor_break')) mult += 0.32;
    if (this.defenseStripped) mult += 0.12;
    return mult;
  }

  public applyVerticalLift(height: number, duration: number) {
    this.liftHeight = height;
    this.liftTimer = duration;
  }

  public applyFissureDrop(depth: number, duration: number) {
    this.dropDepth = depth;
    this.dropTimer = duration;
  }

  public applyPull(centerPos: THREE.Vector3, strength: number, dt: number) {
    if (this.state === 'defeated') return;
    _pullVec.subVectors(centerPos, this.position);
    _pullVec.y = 0;
    const dist = _pullVec.length();
    if (dist > 0.35) {
      _pullVec.normalize();
      this.position.addScaledVector(_pullVec, Math.min(dist - 0.3, strength * dt));
    }
  }

  public applyHit(
    damage: number,
    element: ElementType,
    isCrit: boolean,
    attackerPos: THREE.Vector3,
  ): BotHitResult {
    this.totalDamage += damage;
    this.comboCount += 1;
    this.lastElement = element;
    this.hitFlashTimer = 0.14;
    this.rig.setHitFlash(true);

    this.hp = Math.max(0, this.hp - damage);
    const isDefeated = this.hp <= 0;
    if (isDefeated) {
      this.state = 'defeated';
      this.telegraphMat.opacity = 0;
    }

    if (!this.statuses.has('rooted')) {
      _knockback.subVectors(this.position, attackerPos);
      _knockback.y = 0;
      if (_knockback.lengthSq() > 0.001) {
        _knockback.normalize();
        const strength = isCrit ? 4.8 : 2.6;
        this.knockVel.addScaledVector(_knockback, strength);
      }
    }

    const hitPt = this.worldCenter.clone();
    hitPt.x += (Math.random() - 0.5) * 0.35;
    hitPt.y += 0.25 + (Math.random() - 0.5) * 0.25;
    hitPt.z += (Math.random() - 0.5) * 0.35;

    return { worldHitPoint: hitPt, isDefeated };
  }

  public update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    playerDodgeTimer: number,
    arenaRadius: number,
    vfx: ElementalVfxManager,
    canFight: boolean,
  ): BotAttackStrike | null {
    for (const [k, rem] of this.statuses.entries()) {
      const next = rem - dt;
      if (next <= 0) this.statuses.delete(k);
      else this.statuses.set(k, next);
    }

    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
      if (this.hitFlashTimer <= 0) {
        this.rig.setHitFlash(false);
      }
    }

    let targetRootY = 0;
    if (this.liftTimer > 0) {
      this.liftTimer = Math.max(0, this.liftTimer - dt);
      targetRootY = this.liftHeight;
    } else if (this.dropTimer > 0) {
      this.dropTimer = Math.max(0, this.dropTimer - dt);
      targetRootY = -this.dropDepth;
    }
    this.rig.root.position.y = THREE.MathUtils.damp(this.rig.root.position.y, targetRootY, 12, dt);

    if (this.state === 'defeated') {
      this.velocity.set(0, 0, 0);
      this.rig.update(dt, elapsed, 0, 5.0, false);
      return null;
    }

    const isStunned = this.statuses.has('stunned') || this.liftTimer > 0;
    const isRooted = this.statuses.has('rooted');
    const speedScale = this.statuses.has('slowed')
      ? 0.52
      : this.statuses.has('shocked')
        ? 0.72
        : 1.0;

    let strike: BotAttackStrike | null = null;

    _toPlayer.subVectors(playerPos, this.position);
    _toPlayer.y = 0;
    const dist = _toPlayer.length();
    const desiredYaw = dist > 0.01 ? Math.atan2(_toPlayer.x, _toPlayer.z) : this.yaw;

    const maxSpeed = 4.9 * speedScale;
    let targetVx = 0;
    let targetVz = 0;

    if (!canFight || isStunned) {
      if (!isStunned) this.yaw = this.dampAngle(this.yaw, desiredYaw, 6, dt);
      this.velocity.set(0, 0, 0);
      this.telegraphMat.opacity = 0;
    } else if (this.state === 'chase') {
      this.telegraphMat.opacity = Math.max(0, this.telegraphMat.opacity - dt * 4);
      this.yaw = this.dampAngle(this.yaw, desiredYaw, 9 * speedScale, dt);
      if (dist > 2.45) {
        if (!isRooted) {
          targetVx = (_toPlayer.x / dist) * maxSpeed;
          targetVz = (_toPlayer.z / dist) * maxSpeed;
        }
      } else {
        this.state = 'windup';
        this.stateTimer = 0;
        this.strikeResolved = false;
        this.attackType = Math.random() > 0.42 ? 'horizontal' : 'cleave';
        this.rig.triggerWeaponSlash(
          this.attackType,
          (this.attackType === 'cleave' ? 0.96 : 0.78) / speedScale,
        );
      }
    } else if (this.state === 'windup') {
      this.stateTimer += dt * speedScale;
      const windupImpactTime = this.attackType === 'cleave' ? 0.44 : 0.34;
      const totalSwingTime = this.attackType === 'cleave' ? 0.96 : 0.78;

      if (this.stateTimer < windupImpactTime) {
        this.yaw = this.dampAngle(this.yaw, desiredYaw, 7.5 * speedScale, dt);
        const pulse = 0.35 + (this.stateTimer / windupImpactTime) * 0.45;
        this.telegraphMat.opacity = pulse;
        this.telegraphRing.scale.setScalar(1 + (this.stateTimer / windupImpactTime) * 0.25);
      } else if (!this.strikeResolved) {
        this.strikeResolved = true;
        this.telegraphMat.opacity = 0;
        vfx.spawnWeaponSlash(this.position, this.yaw, this.attackType === 'cleave');

        if (!isRooted) {
          this.knockVel.x += Math.sin(this.yaw) * 4.2;
          this.knockVel.z += Math.cos(this.yaw) * 4.2;
        }

        const reach = this.attackType === 'cleave' ? 3.55 : 3.25;
        if (dist <= reach && playerDodgeTimer <= 0.14) {
          const fwdX = Math.sin(this.yaw);
          const fwdZ = Math.cos(this.yaw);
          const dot = dist > 0.01 ? (_toPlayer.x / dist) * fwdX + (_toPlayer.z / dist) * fwdZ : 1;
          if (dot > -0.15 || dist < 1.8) {
            const baseDmg = this.attackType === 'cleave' ? 310 : 225;
            const dmg = Math.round(baseDmg + (Math.random() - 0.5) * 45);
            strike = {
              damage: dmg,
              worldHitPoint: new THREE.Vector3(playerPos.x, 1.35, playerPos.z),
              isCleave: this.attackType === 'cleave',
            };
          }
        }
      }

      if (this.stateTimer >= totalSwingTime) {
        this.state = 'recover';
        this.stateTimer = 0;
        this.strafeDir = Math.random() > 0.5 ? 1 : -1;
      }
    } else if (this.state === 'recover') {
      this.stateTimer += dt * speedScale;
      this.telegraphMat.opacity = 0;
      this.yaw = this.dampAngle(this.yaw, desiredYaw, 8 * speedScale, dt);

      if (dist > 0.1 && !isRooted) {
        const perpX = (-_toPlayer.z / dist) * this.strafeDir;
        const perpZ = (_toPlayer.x / dist) * this.strafeDir;
        targetVx = perpX * 2.1 * speedScale;
        targetVz = perpZ * 2.1 * speedScale;
      }

      if (this.stateTimer >= 0.85) {
        this.state = 'chase';
        this.stateTimer = 0;
      }
    }

    this.velocity.x = THREE.MathUtils.damp(this.velocity.x, targetVx, 10, dt);
    this.velocity.z = THREE.MathUtils.damp(this.velocity.z, targetVz, 10, dt);

    if (!isRooted) {
      this.position.addScaledVector(this.velocity, dt);
      this.position.addScaledVector(this.knockVel, dt);
    }
    this.knockVel.multiplyScalar(Math.exp(-10 * dt));

    const maxR = arenaRadius - 1.25;
    const rLen = Math.hypot(this.position.x, this.position.z);
    if (rLen > maxR) {
      const s = maxR / rLen;
      this.position.x *= s;
      this.position.z *= s;
    }

    this.telegraphRing.position.set(this.position.x, 0.03, this.position.z);
    this.rig.root.position.x = this.position.x;
    this.rig.root.position.z = this.position.z;
    this.rig.root.rotation.y = this.yaw;
    this.updateWorldCenter();

    const groundSpeed = isRooted || isStunned ? 0 : Math.hypot(this.velocity.x, this.velocity.z);
    this.rig.update(dt, elapsed, groundSpeed, maxSpeed, false);

    return strike;
  }

  private dampAngle(current: number, target: number, speed: number, dt: number): number {
    let diff = target - current;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return current + diff * (1 - Math.exp(-speed * dt));
  }

  public dispose() {
    this.rig.dispose();
    this.disposables.forEach((d) => d.dispose());
  }
}
