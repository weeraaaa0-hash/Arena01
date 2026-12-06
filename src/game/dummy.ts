import * as THREE from 'three';
import { ElementType, StatusEffectType } from '../types/game';
import { GameMaterialLibrary } from './materials';

export interface DummyHitResult {
  worldHitPoint: THREE.Vector3;
  isKilledReset: boolean;
}

const _impulseDir = new THREE.Vector3();

export class TrainingDummy {
  public readonly id: string;
  public readonly name: string;
  public readonly group: THREE.Group;
  public readonly pivotGroup: THREE.Group;
  public readonly worldCenter = new THREE.Vector3();

  public hp = 10000;
  public maxHp = 10000;
  public totalDamage = 0;
  public comboCount = 0;
  public lastElement: ElementType | null = null;

  private springPitch = 0;
  private springRoll = 0;
  private velPitch = 0;
  private velRoll = 0;

  private armSwingL = 0;
  private armSwingR = 0;
  private armVelL = 0;
  private armVelR = 0;

  private liftHeight = 0;
  private liftTimer = 0;
  private dropDepth = 0;
  private dropTimer = 0;
  private readonly statuses = new Map<StatusEffectType, number>();

  private leftArmPivot: THREE.Group;
  private rightArmPivot: THREE.Group;
  private torsoMesh: THREE.Mesh;
  private hitFlashTimer = 0;
  private hitFlashColor = new THREE.Color(0xffffff);
  private statusTimer = 0;
  private statusElement: ElementType | null = null;
  private statusRing: THREE.Mesh;
  private statusRingMat: THREE.MeshBasicMaterial;
  private targetTintMat: THREE.MeshStandardMaterial;
  private disposables: { dispose: () => void }[] = [];

  constructor(
    id: string,
    name: string,
    position: THREE.Vector3,
    facingYaw: number,
    materials: GameMaterialLibrary,
    scale = 1,
  ) {
    this.id = id;
    this.name = name;
    this.group = new THREE.Group();
    this.group.position.copy(position);
    this.group.rotation.y = facingYaw;
    this.group.scale.setScalar(scale);

    const shadowGeo = new THREE.PlaneGeometry(2.4, 2.4);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: materials.particleGlowTex,
      color: 0x05070c,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    shadowPlane.position.y = 0.015;
    this.group.add(shadowPlane);
    this.disposables.push(shadowGeo, shadowMat);

    const ringGeo = new THREE.RingGeometry(0.92, 1.12, 40);
    ringGeo.rotateX(-Math.PI / 2);
    this.statusRingMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.statusRing = new THREE.Mesh(ringGeo, this.statusRingMat);
    this.statusRing.position.y = 0.025;
    this.group.add(this.statusRing);
    this.disposables.push(ringGeo, this.statusRingMat);

    const plinthGeo = new THREE.CylinderGeometry(0.55, 0.72, 0.24, 16);
    plinthGeo.translate(0, 0.12, 0);
    const plinthMesh = new THREE.Mesh(plinthGeo, materials.stoneTrimMat);
    plinthMesh.castShadow = true;
    plinthMesh.receiveShadow = true;
    this.group.add(plinthMesh);

    const ironCollarGeo = new THREE.CylinderGeometry(0.24, 0.34, 0.22, 12);
    ironCollarGeo.translate(0, 0.32, 0);
    const ironCollar = new THREE.Mesh(ironCollarGeo, materials.dummyIronMat);
    ironCollar.castShadow = true;
    this.group.add(ironCollar);

    this.pivotGroup = new THREE.Group();
    this.pivotGroup.position.y = 0.35;
    this.group.add(this.pivotGroup);

    const postGeo = new THREE.CylinderGeometry(0.11, 0.13, 1.55, 12);
    postGeo.translate(0, 0.77, 0);
    const postMesh = new THREE.Mesh(postGeo, materials.dummyWoodMat);
    postMesh.castShadow = true;
    this.pivotGroup.add(postMesh);

    const torsoPts = [
      new THREE.Vector2(0.01, 0.45),
      new THREE.Vector2(0.24, 0.48),
      new THREE.Vector2(0.29, 0.72),
      new THREE.Vector2(0.37, 1.05),
      new THREE.Vector2(0.39, 1.24),
      new THREE.Vector2(0.26, 1.38),
      new THREE.Vector2(0.13, 1.42),
      new THREE.Vector2(0.01, 1.44),
    ];
    const torsoGeo = new THREE.LatheGeometry(torsoPts, 24);
    torsoGeo.rotateY(-Math.PI / 2);
    this.targetTintMat = materials.dummyTargetMat.clone();
    this.torsoMesh = new THREE.Mesh(torsoGeo, this.targetTintMat);
    this.torsoMesh.castShadow = true;
    this.torsoMesh.receiveShadow = true;
    this.pivotGroup.add(this.torsoMesh);

    const beltGeo = new THREE.CylinderGeometry(0.3, 0.27, 0.12, 20);
    const belt = new THREE.Mesh(beltGeo, materials.leatherMat);
    belt.position.y = 0.65;
    belt.castShadow = true;
    this.pivotGroup.add(belt);

    const crossBarGeo = new THREE.CylinderGeometry(0.065, 0.065, 1.18, 10);
    crossBarGeo.rotateZ(Math.PI / 2);
    const crossBar = new THREE.Mesh(crossBarGeo, materials.dummyWoodMat);
    crossBar.position.y = 1.24;
    crossBar.castShadow = true;
    this.pivotGroup.add(crossBar);

    const pauldronGeo = new THREE.SphereGeometry(0.18, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58);
    const leftPauldron = new THREE.Mesh(pauldronGeo, materials.armorSteelMat);
    leftPauldron.position.set(0.42, 1.28, 0);
    leftPauldron.rotation.z = -0.35;
    leftPauldron.castShadow = true;

    const rightPauldron = new THREE.Mesh(pauldronGeo, materials.armorSteelMat);
    rightPauldron.position.set(-0.42, 1.28, 0);
    rightPauldron.rotation.z = 0.35;
    rightPauldron.castShadow = true;
    this.pivotGroup.add(leftPauldron, rightPauldron);

    const armGeo = new THREE.CapsuleGeometry(0.075, 0.34, 6, 10);
    armGeo.translate(0, -0.22, 0);
    const cuffGeo = new THREE.CylinderGeometry(0.09, 0.085, 0.12, 10);
    cuffGeo.translate(0, -0.38, 0);

    this.leftArmPivot = new THREE.Group();
    this.leftArmPivot.position.set(0.56, 1.22, 0);
    this.leftArmPivot.add(new THREE.Mesh(armGeo, materials.dummyBurlapMat));
    this.leftArmPivot.add(new THREE.Mesh(cuffGeo, materials.dummyIronMat));
    this.pivotGroup.add(this.leftArmPivot);

    this.rightArmPivot = new THREE.Group();
    this.rightArmPivot.position.set(-0.56, 1.22, 0);
    this.rightArmPivot.add(new THREE.Mesh(armGeo, materials.dummyBurlapMat));
    this.rightArmPivot.add(new THREE.Mesh(cuffGeo, materials.dummyIronMat));
    this.pivotGroup.add(this.rightArmPivot);

    const headGeo = new THREE.SphereGeometry(0.2, 18, 14);
    headGeo.scale(0.9, 1.12, 0.94);
    const headMesh = new THREE.Mesh(headGeo, materials.dummyBurlapMat);
    headMesh.position.y = 1.66;
    headMesh.castShadow = true;
    this.pivotGroup.add(headMesh);

    const helmGeo = new THREE.SphereGeometry(0.215, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56);
    const helmMesh = new THREE.Mesh(helmGeo, materials.dummyIronMat);
    helmMesh.position.y = 1.69;
    helmMesh.castShadow = true;
    this.pivotGroup.add(helmMesh);

    const neckRopeGeo = new THREE.TorusGeometry(0.145, 0.032, 8, 18);
    neckRopeGeo.rotateX(Math.PI / 2);
    const neckRope = new THREE.Mesh(neckRopeGeo, materials.leatherMat);
    neckRope.position.y = 1.46;
    this.pivotGroup.add(neckRope);

    this.disposables.push(
      plinthGeo,
      ironCollarGeo,
      postGeo,
      torsoGeo,
      this.targetTintMat,
      beltGeo,
      crossBarGeo,
      pauldronGeo,
      armGeo,
      cuffGeo,
      headGeo,
      helmGeo,
      neckRopeGeo,
    );

    this.updateWorldCenter();
  }

  public updateWorldCenter() {
    this.worldCenter.set(
      this.group.position.x,
      this.group.position.y + (1.38 + Math.max(0, this.pivotGroup.position.y - 0.35)) * this.group.scale.y,
      this.group.position.z,
    );
  }

  public applyStatus(status: StatusEffectType, duration: number) {
    const existing = this.statuses.get(status) || 0;
    this.statuses.set(status, Math.max(existing, duration));
  }

  public getActiveStatuses(): StatusEffectType[] {
    return Array.from(this.statuses.keys());
  }

  public getDamageTakenMultiplier(): number {
    return this.statuses.has('armor_break') ? 1.32 : 1.0;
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
    _impulseDir.subVectors(centerPos, this.group.position);
    _impulseDir.y = 0;
    if (_impulseDir.lengthSq() < 0.001) return;
    _impulseDir.normalize();
    const cosY = Math.cos(-this.group.rotation.y);
    const sinY = Math.sin(-this.group.rotation.y);
    const localX = _impulseDir.x * cosY - _impulseDir.z * sinY;
    const localZ = _impulseDir.x * sinY + _impulseDir.z * cosY;
    this.velPitch += localZ * strength * 4.5 * dt;
    this.velRoll -= localX * strength * 4.5 * dt;
  }

  public applyHit(
    damage: number,
    element: ElementType,
    isCrit: boolean,
    attackerPosition: THREE.Vector3,
  ): DummyHitResult {
    this.totalDamage += damage;
    this.comboCount += 1;
    this.lastElement = element;
    this.statusElement = element;
    this.statusTimer = 1.6;
    this.hitFlashTimer = 0.16;

    const hexMap: Record<ElementType, number> = {
      earth: 0xeab308,
      water: 0x38bdf8,
      wind: 0x10b981,
      fire: 0xf97316,
      lightning: 0xa855f7,
      void: 0xdc2626,
    };
    this.hitFlashColor.setHex(hexMap[element]);
    this.statusRingMat.color.setHex(hexMap[element]);

    let isKilledReset = false;
    this.hp -= damage;
    if (this.hp <= 0) {
      this.hp = this.maxHp;
      isKilledReset = true;
    }

    _impulseDir.subVectors(this.group.position, attackerPosition);
    _impulseDir.y = 0;
    if (_impulseDir.lengthSq() < 0.0001) {
      _impulseDir.set(0, 0, -1);
    } else {
      _impulseDir.normalize();
    }

    const cosY = Math.cos(-this.group.rotation.y);
    const sinY = Math.sin(-this.group.rotation.y);
    const localX = _impulseDir.x * cosY - _impulseDir.z * sinY;
    const localZ = _impulseDir.x * sinY + _impulseDir.z * cosY;

    const kickStrength = (isCrit ? 11.5 : 7.5) + Math.min(damage / 180, 6);
    this.velPitch += localZ * kickStrength;
    this.velRoll -= localX * kickStrength;

    this.armVelL += (Math.random() - 0.3) * 14;
    this.armVelR += (Math.random() - 0.7) * 14;

    const hitPt = this.worldCenter.clone();
    hitPt.x += (Math.random() - 0.5) * 0.35;
    hitPt.y += 0.25 + (Math.random() - 0.5) * 0.28;
    hitPt.z += (Math.random() - 0.5) * 0.35;

    return { worldHitPoint: hitPt, isKilledReset };
  }

  public resetStats() {
    this.hp = this.maxHp;
    this.totalDamage = 0;
    this.comboCount = 0;
    this.lastElement = null;
    this.statusTimer = 0;
    this.liftTimer = 0;
    this.dropTimer = 0;
    this.statuses.clear();
  }

  public update(dt: number, elapsed: number) {
    // Update debuff timers
    for (const [k, rem] of this.statuses.entries()) {
      const next = rem - dt;
      if (next <= 0) this.statuses.delete(k);
      else this.statuses.set(k, next);
    }

    // Vertical Tornado Lift or Earth Fissure Drop
    let targetPivotY = 0.35;
    if (this.liftTimer > 0) {
      this.liftTimer = Math.max(0, this.liftTimer - dt);
      targetPivotY += this.liftHeight;
    } else if (this.dropTimer > 0) {
      this.dropTimer = Math.max(0, this.dropTimer - dt);
      targetPivotY -= this.dropDepth;
    }
    this.pivotGroup.position.y = THREE.MathUtils.damp(this.pivotGroup.position.y, targetPivotY, 12, dt);
    this.updateWorldCenter();

    const stiffness = 135;
    const damping = 10.5;
    const forceP = -stiffness * this.springPitch - damping * this.velPitch;
    const forceR = -stiffness * this.springRoll - damping * this.velRoll;
    this.velPitch += forceP * dt;
    this.velRoll += forceR * dt;
    this.springPitch = THREE.MathUtils.clamp(this.springPitch + this.velPitch * dt, -0.65, 0.65);
    this.springRoll = THREE.MathUtils.clamp(this.springRoll + this.velRoll * dt, -0.65, 0.65);

    this.pivotGroup.rotation.x = this.springPitch;
    this.pivotGroup.rotation.z = this.springRoll;

    const armK = 65;
    const armD = 5.5;
    this.armVelL += (-armK * this.armSwingL - armD * this.armVelL) * dt;
    this.armVelR += (-armK * this.armSwingR - armD * this.armVelR) * dt;
    this.armSwingL += this.armVelL * dt;
    this.armSwingR += this.armVelR * dt;

    this.leftArmPivot.rotation.x = this.armSwingL;
    this.leftArmPivot.rotation.z = 0.14 + Math.abs(this.armSwingL) * 0.15;
    this.rightArmPivot.rotation.x = this.armSwingR;
    this.rightArmPivot.rotation.z = -0.14 - Math.abs(this.armSwingR) * 0.15;

    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
      const t = this.hitFlashTimer / 0.16;
      this.targetTintMat.emissive.copy(this.hitFlashColor);
      this.targetTintMat.emissiveIntensity = t * 1.15;
    } else if (this.statusTimer > 0 && this.statusElement) {
      this.statusTimer = Math.max(0, this.statusTimer - dt);
      const pulse = 0.22 + 0.12 * Math.sin(elapsed * 10);
      this.targetTintMat.emissive.copy(this.hitFlashColor);
      this.targetTintMat.emissiveIntensity = pulse * (this.statusTimer / 1.6);
    } else {
      this.targetTintMat.emissiveIntensity = 0;
    }

    if (this.statusTimer > 0) {
      this.statusRingMat.opacity = 0.45 * (this.statusTimer / 1.6);
      const s = 1 + Math.sin(elapsed * 5) * 0.04;
      this.statusRing.scale.setScalar(s);
    } else {
      this.statusRingMat.opacity = 0;
    }
  }

  public dispose() {
    this.disposables.forEach((d) => d.dispose());
  }
}
