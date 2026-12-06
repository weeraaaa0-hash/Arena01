import * as THREE from 'three';
import { ElementStanceId, ElementType, SkillSlot } from '../types/game';
import { GameMaterialLibrary } from './materials';

/**
 * Generates a realistic sculpted muscle-tapered limb geometry along -Y (pivot at top joint = 0).
 */
function createSculptedLimb(
  rTop: number,
  rMuscle: number,
  rBot: number,
  length: number,
  musclePos = 0.36,
  segments = 16,
): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(rTop, -0.02 * length),
    new THREE.Vector2(rMuscle, -musclePos * length),
    new THREE.Vector2((rMuscle + rBot) * 0.5, -0.72 * length),
    new THREE.Vector2(rBot, -0.96 * length),
    new THREE.Vector2(0.001, -length),
  ];
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.computeVertexNormals();
  return geo;
}

export class HumanHeroRig {
  public readonly root = new THREE.Group();
  public readonly pelvis = new THREE.Group();
  public readonly spine = new THREE.Group();
  public readonly chest = new THREE.Group();
  public readonly neck = new THREE.Group();
  public readonly head = new THREE.Group();

  public readonly leftShoulder = new THREE.Group();
  public readonly leftElbow = new THREE.Group();
  public readonly leftHand = new THREE.Group();

  public readonly rightShoulder = new THREE.Group();
  public readonly rightElbow = new THREE.Group();
  public readonly rightHand = new THREE.Group();

  public readonly leftHip = new THREE.Group();
  public readonly leftKnee = new THREE.Group();
  public readonly leftAnkle = new THREE.Group();

  public readonly rightHip = new THREE.Group();
  public readonly rightKnee = new THREE.Group();
  public readonly rightAnkle = new THREE.Group();

  public readonly capeSegments: THREE.Group[] = [];
  public readonly frontTasset = new THREE.Group();
  public readonly leftTasset = new THREE.Group();
  public readonly rightTasset = new THREE.Group();
  public readonly hairBackGroup = new THREE.Group();

  private readonly gauntletCoreMat: THREE.MeshStandardMaterial;
  private readonly sigilHalo: THREE.Mesh;
  private readonly sigilHaloMat: THREE.MeshBasicMaterial;
  private readonly godAuraGroup = new THREE.Group();
  private readonly godCrownGroup = new THREE.Group();
  private readonly godOrbsGroup = new THREE.Group();
  private readonly godWingLeft: THREE.Group[] = [];
  private readonly godWingRight: THREE.Group[] = [];
  private readonly godWingMat: THREE.MeshBasicMaterial;
  private readonly godWingCoreMat: THREE.MeshBasicMaterial;
  private readonly godEyeMat: THREE.MeshBasicMaterial;
  private readonly disposables: { dispose: () => void }[] = [];

  // Smoothly damped pose state
  private walkCycle = 0;
  private strideBlend = 0;
  private sprintBlend = 0;
  private airborneOffset = 0;

  // God transformation state
  private godMode = false;
  private godBlend = 0;
  private ascendTimer = 0;
  private readonly ascendDuration = 2.65;

  // Active combat animation state
  private activeSlot: SkillSlot | null = null;
  private activeSlotElement: ElementStanceId = 'earth';
  private skillTimer = 0;
  private skillDuration = 0;
  private comboIndex = 0;
  private readonly elementWeapons: Partial<Record<ElementStanceId, THREE.Group>> = {};
  private currentStance: ElementStanceId = 'earth';

  // Bot physical weapon slash animation state (no magic)
  private weaponSlashType: 'horizontal' | 'cleave' | null = null;
  private weaponSlashTimer = 0;
  private weaponSlashDuration = 0.65;
  private customTunicMat: THREE.MeshStandardMaterial | null = null;
  private customCapeMat: THREE.MeshStandardMaterial | null = null;
  private readonly isBot: boolean;

  // Dodge roll/dash state
  public dodgeTimer = 0;
  public dodgeDuration = 0.36;

  // Damped joint angles for smooth non-stiff blending
  private curPelvisY = 0.96;
  private curPelvisRotX = 0;
  private curPelvisRotY = 0;
  private curPelvisRotZ = 0;
  private curSpineX = 0;
  private curSpineY = 0;
  private curChestX = 0;
  private curChestY = 0;
  private curHeadX = 0;
  private curHeadY = 0;

  private curLShoulderX = 0.08;
  private curLShoulderY = 0;
  private curLShoulderZ = 0.14;
  private curLElbowX = -0.28;

  private curRShoulderX = 0.08;
  private curRShoulderY = 0;
  private curRShoulderZ = -0.14;
  private curRElbowX = -0.28;

  private curLHipX = 0;
  private curLHipZ = 0.04;
  private curLKneeX = 0.06;
  private curLAnkleX = -0.04;

  private curRHipX = 0;
  private curRHipZ = -0.04;
  private curRKneeX = 0.06;
  private curRAnkleX = -0.04;

  constructor(materials: GameMaterialLibrary, options?: { isBot?: boolean }) {
    this.isBot = Boolean(options?.isBot);
    const activeTunicMat = this.isBot ? materials.tunicMat.clone() : materials.tunicMat;
    const activeCapeMat = this.isBot ? materials.capeMat.clone() : materials.capeMat;
    if (this.isBot) {
      activeTunicMat.color.setHex(0x27272a);
      activeCapeMat.color.setHex(0x7f1d1d);
      this.customTunicMat = activeTunicMat;
      this.customCapeMat = activeCapeMat;
      this.disposables.push(activeTunicMat, activeCapeMat);
    }

    this.gauntletCoreMat = new THREE.MeshStandardMaterial({
      color: this.isBot ? 0x52525b : 0xf59e0b,
      emissive: this.isBot ? 0x000000 : 0xf59e0b,
      emissiveIntensity: this.isBot ? 0 : 1.5,
      roughness: 0.2,
      metalness: 0.4,
    });
    this.disposables.push(this.gauntletCoreMat);

    // Contact shadow right under character's feet
    const shadowGeo = new THREE.PlaneGeometry(1.5, 1.5);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: materials.particleGlowTex,
      color: 0x03050a,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    });
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.position.y = 0.018;
    this.root.add(shadowMesh);
    this.disposables.push(shadowGeo, shadowMat);

    // Pelvis at human hip height (0.96m)
    this.pelvis.position.y = 0.96;
    this.root.add(this.pelvis);

    const pelvisGeo = new THREE.CylinderGeometry(0.14, 0.155, 0.16, 16);
    pelvisGeo.scale(1.18, 1, 0.84);
    const pelvisMesh = new THREE.Mesh(pelvisGeo, activeTunicMat);
    pelvisMesh.castShadow = true;
    this.pelvis.add(pelvisMesh);

    const beltGeo = new THREE.CylinderGeometry(0.158, 0.162, 0.075, 18);
    beltGeo.scale(1.16, 1, 0.88);
    const beltMesh = new THREE.Mesh(beltGeo, materials.leatherMat);
    beltMesh.position.y = 0.06;
    beltMesh.castShadow = true;
    this.pelvis.add(beltMesh);

    const buckleGeo = new THREE.BoxGeometry(0.085, 0.065, 0.03);
    const buckle = new THREE.Mesh(buckleGeo, materials.armorGoldMat);
    buckle.position.set(0, 0.06, 0.14);
    this.pelvis.add(buckle);

    // Articulated Combat Tassets / Coat Tails
    const frontFlapGeo = new THREE.BoxGeometry(0.16, 0.34, 0.025);
    frontFlapGeo.translate(0, -0.17, 0);
    const frontFlap = new THREE.Mesh(frontFlapGeo, activeTunicMat);
    frontFlap.castShadow = true;
    this.frontTasset.position.set(0, 0.02, 0.13);
    this.frontTasset.add(frontFlap);
    this.pelvis.add(this.frontTasset);

    const sideFlapGeo = new THREE.BoxGeometry(0.025, 0.36, 0.18);
    sideFlapGeo.translate(0, -0.18, 0);
    this.leftTasset.position.set(0.17, 0.02, 0);
    this.leftTasset.add(new THREE.Mesh(sideFlapGeo, activeCapeMat));
    this.rightTasset.position.set(-0.17, 0.02, 0);
    this.rightTasset.add(new THREE.Mesh(sideFlapGeo, activeCapeMat));
    this.pelvis.add(this.leftTasset, this.rightTasset);

    // Spine & Sculpted Chest
    this.spine.position.y = 0.08;
    this.pelvis.add(this.spine);

    const waistGeo = new THREE.CylinderGeometry(0.145, 0.132, 0.2, 16);
    waistGeo.scale(1.14, 1, 0.82);
    waistGeo.translate(0, 0.1, 0);
    const waistMesh = new THREE.Mesh(waistGeo, activeTunicMat);
    waistMesh.castShadow = true;
    this.spine.add(waistMesh);

    this.chest.position.y = 0.2;
    this.spine.add(this.chest);

    // Sculpted Athletic Torso (Ribcage + Pectorals + Collar)
    const chestPts = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(0.145, 0.02),
      new THREE.Vector2(0.185, 0.16),
      new THREE.Vector2(0.205, 0.27),
      new THREE.Vector2(0.15, 0.34),
      new THREE.Vector2(0.065, 0.37),
      new THREE.Vector2(0.001, 0.38),
    ];
    const chestGeo = new THREE.LatheGeometry(chestPts, 20);
    chestGeo.scale(1.16, 1, 0.78);
    const chestMesh = new THREE.Mesh(chestGeo, activeTunicMat);
    chestMesh.castShadow = true;
    chestMesh.receiveShadow = true;
    this.chest.add(chestMesh);

    // Chest Armor Plastron & Gold Trim
    const plastronGeo = new THREE.CylinderGeometry(0.175, 0.145, 0.22, 16, 1, false, -Math.PI * 0.45, Math.PI * 0.9);
    plastronGeo.scale(1.12, 1, 0.82);
    const plastron = new THREE.Mesh(plastronGeo, materials.armorSteelMat);
    plastron.position.set(0, 0.19, 0.015);
    plastron.castShadow = true;
    this.chest.add(plastron);

    const collarGeo = new THREE.TorusGeometry(0.095, 0.022, 8, 20);
    collarGeo.rotateX(Math.PI / 2);
    const collar = new THREE.Mesh(collarGeo, materials.armorGoldMat);
    collar.position.set(0, 0.34, 0.01);
    this.chest.add(collar);

    // Floating Subtle Elemental Halo Behind Back (hidden on non-magic Bot)
    const sigilGeo = new THREE.RingGeometry(0.28, 0.32, 32);
    this.sigilHaloMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: this.isBot ? 0 : 0.48,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.sigilHalo = new THREE.Mesh(sigilGeo, this.sigilHaloMat);
    this.sigilHalo.position.set(0, 0.25, -0.22);
    this.sigilHalo.visible = !this.isBot;
    this.chest.add(this.sigilHalo);

    // Multi-segment Articulated Flowing Cape
    const capeSegGeo1 = new THREE.BoxGeometry(0.36, 0.34, 0.018);
    capeSegGeo1.translate(0, -0.17, 0);
    const capeSegGeo2 = new THREE.BoxGeometry(0.42, 0.38, 0.016);
    capeSegGeo2.translate(0, -0.19, 0);
    const capeSegGeo3 = new THREE.BoxGeometry(0.48, 0.38, 0.014);
    capeSegGeo3.translate(0, -0.19, 0);

    const c1 = new THREE.Group();
    c1.position.set(0, 0.33, -0.13);
    const c1Mesh = new THREE.Mesh(capeSegGeo1, activeCapeMat);
    c1Mesh.castShadow = true;
    c1.add(c1Mesh);
    this.chest.add(c1);

    const c2 = new THREE.Group();
    c2.position.set(0, -0.32, 0);
    const c2Mesh = new THREE.Mesh(capeSegGeo2, activeCapeMat);
    c2Mesh.castShadow = true;
    c2.add(c2Mesh);
    c1.add(c2);

    const c3 = new THREE.Group();
    c3.position.set(0, -0.36, 0);
    const c3Mesh = new THREE.Mesh(capeSegGeo3, activeCapeMat);
    c3Mesh.castShadow = true;
    c3.add(c3Mesh);
    c2.add(c3);

    this.capeSegments.push(c1, c2, c3);

    // Neck & Realistic Sculpted Human Head
    this.neck.position.set(0, 0.36, 0.01);
    this.chest.add(this.neck);

    const neckGeo = new THREE.CylinderGeometry(0.052, 0.062, 0.11, 14);
    neckGeo.translate(0, 0.045, 0);
    const neckMesh = new THREE.Mesh(neckGeo, materials.skinMat);
    neckMesh.castShadow = true;
    this.neck.add(neckMesh);

    this.head.position.set(0, 0.1, 0.01);
    this.neck.add(this.head);

    // Cranium + Jawline Sculpt
    const skullGeo = new THREE.SphereGeometry(0.112, 22, 18);
    skullGeo.scale(0.86, 1.06, 0.96);
    const skullMesh = new THREE.Mesh(skullGeo, materials.skinMat);
    skullMesh.position.set(0, 0.11, 0);
    skullMesh.castShadow = true;
    this.head.add(skullMesh);

    const jawGeo = new THREE.ConeGeometry(0.088, 0.12, 14);
    jawGeo.rotateX(Math.PI);
    jawGeo.scale(0.88, 1, 0.95);
    const jawMesh = new THREE.Mesh(jawGeo, materials.skinMat);
    jawMesh.position.set(0, 0.042, 0.02);
    this.head.add(jawMesh);

    // Nose Bridge
    const noseGeo = new THREE.ConeGeometry(0.016, 0.052, 8);
    const noseMesh = new THREE.Mesh(noseGeo, materials.skinMat);
    noseMesh.position.set(0, 0.095, 0.105);
    noseMesh.rotation.x = 0.28;
    this.head.add(noseMesh);

    // Ears
    const earGeo = new THREE.SphereGeometry(0.024, 10, 8);
    earGeo.scale(0.45, 1, 0.72);
    const earL = new THREE.Mesh(earGeo, materials.skinMat);
    earL.position.set(0.096, 0.1, -0.005);
    const earR = new THREE.Mesh(earGeo, materials.skinMat);
    earR.position.set(-0.096, 0.1, -0.005);
    this.head.add(earL, earR);

    // Realistic Eyes (Sclera + Iris + Brow) + God Mode Radiant Eye Glow
    const scleraMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 });
    const irisMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.15, metalness: 0.1 });
    this.godEyeMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
    });
    const eyeGeo = new THREE.SphereGeometry(0.015, 10, 8);
    const irisGeo = new THREE.SphereGeometry(0.009, 8, 8);
    const browGeo = new THREE.BoxGeometry(0.032, 0.007, 0.012);

    [-1, 1].forEach((side) => {
      const ex = side * 0.036;
      const sclera = new THREE.Mesh(eyeGeo, scleraMat);
      sclera.position.set(ex, 0.115, 0.092);
      sclera.scale.set(1.1, 0.72, 0.55);

      const iris = new THREE.Mesh(irisGeo, irisMat);
      iris.position.set(ex, 0.115, 0.099);

      const godEye = new THREE.Mesh(irisGeo, this.godEyeMat);
      godEye.position.set(ex, 0.115, 0.101);
      godEye.scale.setScalar(1.35);

      const brow = new THREE.Mesh(browGeo, materials.hairMat);
      brow.position.set(ex, 0.135, 0.096);
      brow.rotation.z = side * -0.08;
      this.head.add(sclera, iris, godEye, brow);
    });

    // Layered Hair Cap & Flowing Back Locks
    const hairCapGeo = new THREE.SphereGeometry(0.119, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.62);
    hairCapGeo.scale(0.88, 1.05, 1.02);
    const hairCap = new THREE.Mesh(hairCapGeo, materials.hairMat);
    hairCap.position.set(0, 0.118, -0.008);
    hairCap.rotation.x = -0.18;
    hairCap.castShadow = true;
    this.head.add(hairCap);

    // Front swept bangs
    const bangGeo = new THREE.ConeGeometry(0.034, 0.11, 7);
    for (let b = -2; b <= 2; b++) {
      const bang = new THREE.Mesh(bangGeo, materials.hairMat);
      bang.position.set(b * 0.032, 0.165, 0.085 - Math.abs(b) * 0.012);
      bang.rotation.x = Math.PI * 0.82;
      bang.rotation.z = b * 0.18;
      this.head.add(bang);
    }

    this.hairBackGroup.position.set(0, 0.12, -0.09);
    const backLockGeo = new THREE.ConeGeometry(0.055, 0.22, 8);
    backLockGeo.translate(0, -0.1, 0);
    for (let k = -1; k <= 1; k++) {
      const lock = new THREE.Mesh(backLockGeo, materials.hairMat);
      lock.position.set(k * 0.045, 0, 0);
      lock.rotation.x = 0.25;
      this.hairBackGroup.add(lock);
    }
    this.head.add(this.hairBackGroup);

    // Sculpted Arms (Upper Arm, Elbow, Forearm + Bracer, Hand + Elemental Core)
    const upperArmGeo = createSculptedLimb(0.056, 0.06, 0.044, 0.29, 0.38);
    const forearmGeo = createSculptedLimb(0.045, 0.05, 0.034, 0.27, 0.28);
    const pauldronGeo = new THREE.SphereGeometry(0.088, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const bracerGeo = new THREE.CylinderGeometry(0.049, 0.038, 0.17, 12);
    bracerGeo.translate(0, -0.15, 0);
    const handGeo = new THREE.BoxGeometry(0.052, 0.085, 0.036);
    handGeo.translate(0, -0.045, 0);
    const coreGeo = new THREE.OctahedronGeometry(0.024, 0);

    const buildArm = (
      side: 1 | -1,
      shoulderGrp: THREE.Group,
      elbowGrp: THREE.Group,
      handGrp: THREE.Group,
    ) => {
      shoulderGrp.position.set(side * 0.24, 0.29, 0);
      this.chest.add(shoulderGrp);

      const pauldron = new THREE.Mesh(pauldronGeo, materials.armorSteelMat);
      pauldron.rotation.z = -side * 0.45;
      pauldron.position.y = 0.02;
      pauldron.castShadow = true;
      shoulderGrp.add(pauldron);

      const upperMesh = new THREE.Mesh(upperArmGeo, activeTunicMat);
      upperMesh.castShadow = true;
      shoulderGrp.add(upperMesh);

      elbowGrp.position.set(0, -0.285, 0);
      shoulderGrp.add(elbowGrp);

      const forearmMesh = new THREE.Mesh(forearmGeo, materials.skinMat);
      forearmMesh.castShadow = true;
      elbowGrp.add(forearmMesh);

      const bracerMesh = new THREE.Mesh(bracerGeo, materials.leatherMat);
      bracerMesh.castShadow = true;
      elbowGrp.add(bracerMesh);

      handGrp.position.set(0, -0.265, 0);
      elbowGrp.add(handGrp);

      const handMesh = new THREE.Mesh(handGeo, materials.skinMat);
      handMesh.castShadow = true;
      handGrp.add(handMesh);

      if (!this.isBot) {
        const core = new THREE.Mesh(coreGeo, this.gauntletCoreMat);
        core.position.set(side * 0.022, -0.04, 0.012);
        handGrp.add(core);
      }
    };

    buildArm(1, this.leftShoulder, this.leftElbow, this.leftHand);
    buildArm(-1, this.rightShoulder, this.rightElbow, this.rightHand);

    // Sculpted Legs (Thigh, Knee, Shin + Greave, Ankle + Articulated Boot)
    const thighGeo = createSculptedLimb(0.088, 0.084, 0.058, 0.43, 0.35);
    const shinGeo = createSculptedLimb(0.058, 0.064, 0.042, 0.43, 0.32);
    const kneeGuardGeo = new THREE.SphereGeometry(0.056, 12, 10);
    kneeGuardGeo.scale(0.95, 1.15, 0.65);
    const bootShaftGeo = new THREE.CylinderGeometry(0.056, 0.048, 0.24, 12);
    bootShaftGeo.translate(0, -0.3, 0);
    const footGeo = new THREE.BoxGeometry(0.088, 0.068, 0.21);
    footGeo.translate(0, -0.045, 0.055);

    const buildLeg = (
      side: 1 | -1,
      hipGrp: THREE.Group,
      kneeGrp: THREE.Group,
      ankleGrp: THREE.Group,
    ) => {
      hipGrp.position.set(side * 0.11, -0.05, 0);
      this.pelvis.add(hipGrp);

      const thighMesh = new THREE.Mesh(thighGeo, activeTunicMat);
      thighMesh.castShadow = true;
      hipGrp.add(thighMesh);

      kneeGrp.position.set(0, -0.43, 0);
      hipGrp.add(kneeGrp);

      const kneeGuard = new THREE.Mesh(kneeGuardGeo, materials.armorSteelMat);
      kneeGuard.position.set(0, 0, 0.048);
      kneeGuard.castShadow = true;
      kneeGrp.add(kneeGuard);

      const shinMesh = new THREE.Mesh(shinGeo, activeTunicMat);
      shinMesh.castShadow = true;
      kneeGrp.add(shinMesh);

      const bootShaft = new THREE.Mesh(bootShaftGeo, materials.leatherMat);
      bootShaft.castShadow = true;
      kneeGrp.add(bootShaft);

      ankleGrp.position.set(0, -0.43, 0);
      kneeGrp.add(ankleGrp);

      const footMesh = new THREE.Mesh(footGeo, materials.leatherMat);
      footMesh.castShadow = true;
      ankleGrp.add(footMesh);
    };

    buildLeg(1, this.leftHip, this.leftKnee, this.leftAnkle);
    buildLeg(-1, this.rightHip, this.rightKnee, this.rightAnkle);

    // Abyssal Dark God Mode Attachments (6 Pitch-Black Wings, Obsidian Crown, Crimson-Black Orbs)
    this.godWingMat = new THREE.MeshBasicMaterial({
      color: 0x050508,
      transparent: true,
      opacity: 0,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.godWingCoreMat = new THREE.MeshBasicMaterial({
      color: 0x991b1b,
      transparent: true,
      opacity: 0,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const featherShape = new THREE.Shape();
    featherShape.moveTo(0, 0);
    featherShape.quadraticCurveTo(0.15, 0.38, 0.09, 0.96);
    featherShape.lineTo(0, 1.24);
    featherShape.lineTo(-0.07, 0.88);
    featherShape.quadraticCurveTo(-0.09, 0.34, 0, 0);
    const featherGeo = new THREE.ShapeGeometry(featherShape, 16);

    const buildWingPair = (tier: number) => {
      const yOffset = 0.32 - tier * 0.08;
      const tiltZ = 0.58 + tier * 0.34;
      const wingScale = 1.08 - tier * 0.17;

      [-1, 1].forEach((side) => {
        const wingPivot = new THREE.Group();
        wingPivot.position.set(side * 0.14, yOffset, -0.16);
        wingPivot.rotation.set(0.18 + tier * 0.06, -side * 0.25, -side * tiltZ);

        // 4 layered pitch-black feathers backed with glowing crimson veins
        for (let f = 0; f < 4; f++) {
          const feather = new THREE.Mesh(featherGeo, f % 2 === 0 ? this.godWingMat : this.godWingCoreMat);
          feather.scale.set(
            (0.78 + f * 0.12) * wingScale,
            (0.78 + (3 - f) * 0.18) * wingScale,
            1,
          );
          feather.position.set(side * f * 0.11, f * 0.04, -f * 0.015);
          feather.rotation.z = -side * (0.14 * f);
          wingPivot.add(feather);
        }

        this.godAuraGroup.add(wingPivot);
        if (side === 1) this.godWingLeft.push(wingPivot);
        else this.godWingRight.push(wingPivot);
      });
    };

    buildWingPair(0);
    buildWingPair(1);
    buildWingPair(2);

    this.godAuraGroup.scale.setScalar(0.001);
    this.godAuraGroup.visible = false;
    this.chest.add(this.godAuraGroup);

    // Double Celestial Halo Crown behind head
    const haloOuterGeo = new THREE.TorusGeometry(0.46, 0.018, 10, 42);
    const haloInnerGeo = new THREE.TorusGeometry(0.32, 0.014, 8, 32);
    const rayGeo = new THREE.ConeGeometry(0.025, 0.22, 6);
    rayGeo.translate(0, 0.56, 0);

    const haloOuter = new THREE.Mesh(haloOuterGeo, this.godWingMat);
    const haloInner = new THREE.Mesh(haloInnerGeo, this.godWingCoreMat);
    this.godCrownGroup.add(haloOuter, haloInner);
    for (let r = 0; r < 8; r++) {
      const ray = new THREE.Mesh(rayGeo, this.godWingMat);
      ray.rotation.z = (r / 8) * Math.PI * 2;
      this.godCrownGroup.add(ray);
    }
    this.godCrownGroup.position.set(0, 0.42, -0.24);
    this.godCrownGroup.visible = false;
    this.chest.add(this.godCrownGroup);

    // Orbiting Celestial Spirit Orbs around torso
    const orbGeo = new THREE.OctahedronGeometry(0.068, 0);
    for (let o = 0; o < 3; o++) {
      const orb = new THREE.Mesh(orbGeo, o % 2 === 0 ? this.godWingMat : this.godWingCoreMat);
      const ang = (o / 3) * Math.PI * 2;
      orb.position.set(Math.cos(ang) * 0.65, 0.15, Math.sin(ang) * 0.65);
      this.godOrbsGroup.add(orb);
    }
    this.godOrbsGroup.position.set(0, 0.2, 0);
    this.godOrbsGroup.visible = false;
    this.chest.add(this.godOrbsGroup);

    this.disposables.push(
      pelvisGeo,
      beltGeo,
      buckleGeo,
      frontFlapGeo,
      sideFlapGeo,
      waistGeo,
      chestGeo,
      plastronGeo,
      collarGeo,
      sigilGeo,
      this.sigilHaloMat,
      capeSegGeo1,
      capeSegGeo2,
      capeSegGeo3,
      neckGeo,
      skullGeo,
      jawGeo,
      noseGeo,
      earGeo,
      scleraMat,
      irisMat,
      this.godEyeMat,
      eyeGeo,
      browGeo,
      hairCapGeo,
      bangGeo,
      backLockGeo,
      upperArmGeo,
      forearmGeo,
      pauldronGeo,
      bracerGeo,
      handGeo,
      coreGeo,
      thighGeo,
      shinGeo,
      kneeGuardGeo,
      bootShaftGeo,
      footGeo,
      this.godWingMat,
      this.godWingCoreMat,
      featherGeo,
      haloOuterGeo,
      haloInnerGeo,
      rayGeo,
      orbGeo,
    );

    if (!this.isBot) {
      this.buildElementalWeapons(materials);
      this.setElementStance('earth');
    }
  }

  private buildElementalWeapons(materials: GameMaterialLibrary) {
    // 1. Earth: Heavy Terra Warhammer (ค้อนศิลาทลายภพ)
    const earthGrp = new THREE.Group();
    earthGrp.position.set(0, -0.045, 0.02);
    earthGrp.rotation.x = Math.PI * 0.48;
    const eShaftGeo = new THREE.CylinderGeometry(0.024, 0.026, 1.38, 10);
    eShaftGeo.translate(0, 0.56, 0);
    const eHeadGeo = new THREE.BoxGeometry(0.46, 0.28, 0.28);
    eHeadGeo.translate(0, 1.24, 0);
    const eBandGeo = new THREE.BoxGeometry(0.49, 0.09, 0.3);
    eBandGeo.translate(0, 1.24, 0);
    const eSpikeGeo = new THREE.ConeGeometry(0.06, 0.16, 4);
    eSpikeGeo.translate(0, 1.44, 0);
    const eStoneMat = new THREE.MeshStandardMaterial({ color: 0x33302c, roughness: 0.72, metalness: 0.28 });
    const eCoreMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xeab308,
      emissiveIntensity: 1.5,
      roughness: 0.25,
    });
    earthGrp.add(
      new THREE.Mesh(eShaftGeo, materials.leatherMat),
      new THREE.Mesh(eHeadGeo, eStoneMat),
      new THREE.Mesh(eBandGeo, eCoreMat),
      new THREE.Mesh(eSpikeGeo, materials.armorGoldMat),
    );
    this.rightHand.add(earthGrp);
    this.elementWeapons.earth = earthGrp;
    this.disposables.push(eShaftGeo, eHeadGeo, eBandGeo, eSpikeGeo, eStoneMat, eCoreMat);

    // 2. Water: Abyssal Trident Spear (หอกตรีศูลก้นสมุทร)
    const waterGrp = new THREE.Group();
    waterGrp.position.set(0, -0.045, 0.02);
    waterGrp.rotation.x = Math.PI * 0.48;
    const wShaftGeo = new THREE.CylinderGeometry(0.018, 0.02, 1.56, 10);
    wShaftGeo.translate(0, 0.62, 0);
    const wGuardGeo = new THREE.TorusGeometry(0.14, 0.018, 8, 18, Math.PI);
    wGuardGeo.rotateZ(Math.PI);
    wGuardGeo.translate(0, 1.38, 0);
    const wCenterTipGeo = new THREE.ConeGeometry(0.042, 0.36, 6);
    wCenterTipGeo.translate(0, 1.56, 0);
    const wSideTipGeo = new THREE.ConeGeometry(0.026, 0.24, 5);
    const wSideL = new THREE.Mesh(wSideTipGeo, materials.armorSteelMat);
    wSideL.position.set(0.11, 1.48, 0);
    wSideL.rotation.z = -0.14;
    const wSideR = new THREE.Mesh(wSideTipGeo, materials.armorSteelMat);
    wSideR.position.set(-0.11, 1.48, 0);
    wSideR.rotation.z = 0.14;
    const wMat = new THREE.MeshStandardMaterial({
      color: 0x0c4a6e,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.35,
      metalness: 0.72,
      roughness: 0.2,
    });
    waterGrp.add(
      new THREE.Mesh(wShaftGeo, wMat),
      new THREE.Mesh(wGuardGeo, materials.armorSteelMat),
      new THREE.Mesh(wCenterTipGeo, wMat),
      wSideL,
      wSideR,
    );
    this.rightHand.add(waterGrp);
    this.elementWeapons.water = waterGrp;
    this.disposables.push(wShaftGeo, wGuardGeo, wCenterTipGeo, wSideTipGeo, wMat);

    // 3. Wind: Gale Katana (ดาบวายุเฉือนมิติ)
    const windGrp = new THREE.Group();
    windGrp.position.set(0, -0.045, 0.02);
    windGrp.rotation.x = Math.PI * 0.48;
    const wiGripGeo = new THREE.CylinderGeometry(0.015, 0.016, 0.28, 8);
    const wiTsubaGeo = new THREE.CylinderGeometry(0.058, 0.058, 0.015, 14);
    wiTsubaGeo.translate(0, 0.15, 0);
    const wiBladeGeo = new THREE.BoxGeometry(0.045, 1.34, 0.011);
    wiBladeGeo.translate(0, 0.82, 0);
    const wiTipGeo = new THREE.ConeGeometry(0.028, 0.22, 4);
    wiTipGeo.rotateY(Math.PI / 4);
    wiTipGeo.scale(1.1, 1, 0.35);
    wiTipGeo.translate(0, 1.58, 0);
    const wiBladeMat = new THREE.MeshStandardMaterial({
      color: 0xa7f3d0,
      emissive: 0x10b981,
      emissiveIntensity: 1.25,
      metalness: 0.88,
      roughness: 0.14,
    });
    windGrp.add(
      new THREE.Mesh(wiGripGeo, materials.leatherMat),
      new THREE.Mesh(wiTsubaGeo, materials.armorGoldMat),
      new THREE.Mesh(wiBladeGeo, wiBladeMat),
      new THREE.Mesh(wiTipGeo, wiBladeMat),
    );
    this.rightHand.add(windGrp);
    this.elementWeapons.wind = windGrp;
    this.disposables.push(wiGripGeo, wiTsubaGeo, wiBladeGeo, wiTipGeo, wiBladeMat);

    // 4. Fire: Solar Greatsword (ดาบใหญ่เพลิงสุริยัน)
    const fireGrp = new THREE.Group();
    fireGrp.position.set(0, -0.045, 0.02);
    fireGrp.rotation.x = Math.PI * 0.48;
    const fGripGeo = new THREE.CylinderGeometry(0.02, 0.022, 0.32, 10);
    const fGuardGeo = new THREE.TorusGeometry(0.11, 0.022, 8, 18);
    fGuardGeo.translate(0, 0.17, 0);
    const fBladeGeo = new THREE.BoxGeometry(0.13, 1.36, 0.022);
    fBladeGeo.translate(0, 0.86, 0);
    const fEdgeGeo = new THREE.BoxGeometry(0.15, 1.26, 0.008);
    fEdgeGeo.translate(0, 0.88, 0);
    const fTipGeo = new THREE.ConeGeometry(0.075, 0.28, 4);
    fTipGeo.rotateY(Math.PI / 4);
    fTipGeo.scale(1.25, 1, 0.35);
    fTipGeo.translate(0, 1.66, 0);
    const fCoreMat = new THREE.MeshStandardMaterial({
      color: 0x451a03,
      emissive: 0xea580c,
      emissiveIntensity: 1.0,
      metalness: 0.8,
      roughness: 0.28,
    });
    const fEdgeMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf97316,
      emissiveIntensity: 2.0,
      roughness: 0.15,
    });
    fireGrp.add(
      new THREE.Mesh(fGripGeo, materials.leatherMat),
      new THREE.Mesh(fGuardGeo, materials.armorGoldMat),
      new THREE.Mesh(fBladeGeo, fCoreMat),
      new THREE.Mesh(fEdgeGeo, fEdgeMat),
      new THREE.Mesh(fTipGeo, fEdgeMat),
    );
    this.rightHand.add(fireGrp);
    this.elementWeapons.fire = fireGrp;
    this.disposables.push(fGripGeo, fGuardGeo, fBladeGeo, fEdgeGeo, fTipGeo, fCoreMat, fEdgeMat);

    // 5. Lightning: Judgment Thunder Lance (หอกอัสนีพิพากษา)
    const lightGrp = new THREE.Group();
    lightGrp.position.set(0, -0.045, 0.02);
    lightGrp.rotation.x = Math.PI * 0.48;
    const lShaftGeo = new THREE.CylinderGeometry(0.017, 0.019, 1.52, 10);
    lShaftGeo.translate(0, 0.6, 0);
    const lTipGeo = new THREE.ConeGeometry(0.056, 0.44, 6);
    lTipGeo.translate(0, 1.56, 0);
    const lHaloGeo = new THREE.TorusGeometry(0.09, 0.014, 8, 18);
    lHaloGeo.rotateX(Math.PI / 2);
    lHaloGeo.translate(0, 1.24, 0);
    const lMat = new THREE.MeshStandardMaterial({
      color: 0xf3e8ff,
      emissive: 0xa855f7,
      emissiveIntensity: 1.9,
      metalness: 0.75,
      roughness: 0.16,
    });
    lightGrp.add(
      new THREE.Mesh(lShaftGeo, materials.armorSteelMat),
      new THREE.Mesh(lTipGeo, lMat),
      new THREE.Mesh(lHaloGeo, lMat),
    );
    this.rightHand.add(lightGrp);
    this.elementWeapons.lightning = lightGrp;
    this.disposables.push(lShaftGeo, lTipGeo, lHaloGeo, lMat);
  }

  public setElementStance(element: ElementStanceId) {
    this.currentStance = element;
    (['earth', 'water', 'wind', 'fire', 'lightning'] as ElementStanceId[]).forEach((el) => {
      const grp = this.elementWeapons[el];
      if (grp) grp.visible = el === element;
    });
    if (!this.godMode) {
      this.setAttunedElement(element);
    }
  }

  public attachGreatsword(materials: GameMaterialLibrary) {
    const swordGroup = new THREE.Group();
    swordGroup.position.set(0, -0.045, 0.02);
    // Point sword outward along +Z when arm extends forward
    swordGroup.rotation.x = Math.PI * 0.48;

    const gripGeo = new THREE.CylinderGeometry(0.018, 0.02, 0.28, 10);
    const grip = new THREE.Mesh(gripGeo, materials.leatherMat);
    swordGroup.add(grip);

    const pommelGeo = new THREE.OctahedronGeometry(0.036, 0);
    const pommel = new THREE.Mesh(pommelGeo, materials.armorGoldMat);
    pommel.position.y = -0.155;
    swordGroup.add(pommel);

    const guardGeo = new THREE.BoxGeometry(0.32, 0.042, 0.055);
    const guard = new THREE.Mesh(guardGeo, materials.armorSteelMat);
    guard.position.y = 0.145;
    guard.castShadow = true;
    swordGroup.add(guard);

    const bladeGeo = new THREE.BoxGeometry(0.095, 1.32, 0.018);
    bladeGeo.translate(0, 0.82, 0);
    const blade = new THREE.Mesh(bladeGeo, materials.armorSteelMat);
    blade.castShadow = true;
    swordGroup.add(blade);

    const tipGeo = new THREE.ConeGeometry(0.056, 0.24, 4);
    tipGeo.rotateY(Math.PI / 4);
    tipGeo.scale(1.2, 1, 0.35);
    tipGeo.translate(0, 1.59, 0);
    const tip = new THREE.Mesh(tipGeo, materials.armorSteelMat);
    tip.castShadow = true;
    swordGroup.add(tip);

    this.rightHand.add(swordGroup);
    this.disposables.push(gripGeo, pommelGeo, guardGeo, bladeGeo, tipGeo);
  }

  public setHitFlash(active: boolean) {
    if (!this.customTunicMat) return;
    if (active) {
      this.customTunicMat.emissive.setHex(0xdc2626);
      this.customTunicMat.emissiveIntensity = 0.9;
    } else {
      this.customTunicMat.emissive.setHex(0x000000);
      this.customTunicMat.emissiveIntensity = 0;
    }
  }

  public skipAscensionCutscene() {
    this.ascendTimer = 0;
    if (this.godMode) {
      this.godBlend = 1;
    }
  }

  public setGodMode(active: boolean, playAscensionAnim = true) {
    this.godMode = active;
    if (active) {
      this.godAuraGroup.visible = true;
      this.godCrownGroup.visible = true;
      this.godOrbsGroup.visible = true;
      this.gauntletCoreMat.color.setHex(0x18181b);
      this.gauntletCoreMat.emissive.setHex(0xdc2626);
      this.gauntletCoreMat.emissiveIntensity = 2.8;
      this.sigilHaloMat.color.setHex(0xdc2626);
      if (playAscensionAnim) {
        this.ascendTimer = this.ascendDuration;
      }
    } else {
      this.gauntletCoreMat.emissiveIntensity = 1.5;
    }
  }

  public setAttunedElement(element: ElementType) {
    const colorMap: Record<ElementType, number> = {
      earth: 0xeab308,
      water: 0x38bdf8,
      wind: 0x10b981,
      fire: 0xf97316,
      lightning: 0xa855f7,
      void: 0xdc2626,
    };
    const hex = colorMap[element];
    this.gauntletCoreMat.color.setHex(hex);
    this.gauntletCoreMat.emissive.setHex(hex);
    this.sigilHaloMat.color.setHex(hex);
  }

  public triggerSlotAnimation(element: ElementStanceId, slot: SkillSlot, duration: number) {
    this.activeSlotElement = element;
    this.activeSlot = slot;
    this.skillTimer = 0;
    this.skillDuration = duration;
    if (slot === 'basic') {
      this.comboIndex = (this.comboIndex + 1) % 3;
    }
  }

  public triggerWeaponSlash(type: 'horizontal' | 'cleave', duration = 0.65) {
    this.weaponSlashType = type;
    this.weaponSlashTimer = 0;
    this.weaponSlashDuration = duration;
  }

  public triggerDodge() {
    this.dodgeTimer = this.dodgeDuration;
  }

  public update(dt: number, elapsed: number, moveSpeed: number, maxSpeed: number, isSprinting: boolean) {
    // Update sigil rotation
    this.sigilHalo.rotation.z = elapsed * 0.9;

    const speedRatio = THREE.MathUtils.clamp(moveSpeed / Math.max(maxSpeed, 0.1), 0, 1.35);
    this.strideBlend = THREE.MathUtils.damp(this.strideBlend, speedRatio > 0.05 ? Math.min(speedRatio, 1) : 0, 12, dt);
    this.sprintBlend = THREE.MathUtils.damp(this.sprintBlend, isSprinting && speedRatio > 0.3 ? 1 : 0, 10, dt);

    // Advance walk cycle proportional to ground speed
    const cycleFreq = 6.8 + this.sprintBlend * 3.8;
    this.walkCycle += dt * cycleFreq * Math.max(0.15, this.strideBlend);

    // Base procedural idle + locomotion targets
    const breath = Math.sin(elapsed * 2.1);
    const weightShift = Math.sin(elapsed * 1.15);

    let tPelvisY = 0.96 + breath * 0.009;
    let tPelvisRotX = 0.02;
    let tPelvisRotY = weightShift * 0.04;
    let tPelvisRotZ = weightShift * 0.025;

    let tSpineX = 0.03 + breath * 0.015;
    let tSpineY = -weightShift * 0.03;
    let tChestX = breath * 0.02;
    let tChestY = 0;
    let tHeadX = -0.02 - breath * 0.015;
    let tHeadY = weightShift * 0.03;

    // Ready combat-idle arm poise
    let tLShoulderX = 0.14 + breath * 0.03;
    let tLShoulderY = 0.08;
    let tLShoulderZ = 0.16;
    let tLElbowX = -0.45 + breath * 0.04;

    let tRShoulderX = 0.18 + breath * 0.03;
    let tRShoulderY = -0.1;
    let tRShoulderZ = -0.16;
    let tRElbowX = -0.52 + breath * 0.04;

    let tLHipX = -0.06;
    let tLHipZ = 0.05;
    let tLKneeX = 0.12;
    let tLAnkleX = -0.06;

    let tRHipX = 0.06;
    let tRHipZ = -0.05;
    let tRKneeX = 0.1;
    let tRAnkleX = -0.12;

    // Blend smooth human gait cycle
    if (this.strideBlend > 0.01) {
      const s = this.strideBlend;
      const sp = this.sprintBlend;
      const p = this.walkCycle;

      const strideAmp = 0.56 + sp * 0.34;
      const legL = Math.sin(p);
      const legR = Math.sin(p + Math.PI);

      // Pelvis vertical double-frequency bounce & natural hip twist
      const bob = -Math.abs(Math.cos(p)) * (0.045 + sp * 0.035) + 0.02;
      tPelvisY = THREE.MathUtils.lerp(tPelvisY, 0.96 + bob, s);
      tPelvisRotX = THREE.MathUtils.lerp(tPelvisRotX, 0.08 + sp * 0.14, s);
      tPelvisRotY = THREE.MathUtils.lerp(tPelvisRotY, -legL * (0.12 + sp * 0.08), s);
      tPelvisRotZ = THREE.MathUtils.lerp(tPelvisRotZ, Math.cos(p) * 0.05, s);

      // Spine & chest counter-rotation (eliminates robotic stiffness!)
      tSpineX = THREE.MathUtils.lerp(tSpineX, 0.06 + sp * 0.14, s);
      tSpineY = THREE.MathUtils.lerp(tSpineY, legL * (0.1 + sp * 0.06), s);
      tChestY = THREE.MathUtils.lerp(tChestY, legL * (0.12 + sp * 0.08), s);
      tHeadX = THREE.MathUtils.lerp(tHeadX, -0.09 - sp * 0.1, s);
      tHeadY = THREE.MathUtils.lerp(tHeadY, -legL * 0.1, s);

      // Leg stride with natural knee flexion on swing-through & ankle push-off
      const lKneeSwing = Math.max(0, Math.cos(p)) * (0.72 + sp * 0.38);
      const rKneeSwing = Math.max(0, Math.cos(p + Math.PI)) * (0.72 + sp * 0.38);

      tLHipX = THREE.MathUtils.lerp(tLHipX, -legL * strideAmp, s);
      tLKneeX = THREE.MathUtils.lerp(tLKneeX, 0.12 + lKneeSwing, s);
      tLAnkleX = THREE.MathUtils.lerp(tLAnkleX, legL * 0.25 - lKneeSwing * 0.35, s);

      tRHipX = THREE.MathUtils.lerp(tRHipX, -legR * strideAmp, s);
      tRKneeX = THREE.MathUtils.lerp(tRKneeX, 0.12 + rKneeSwing, s);
      tRAnkleX = THREE.MathUtils.lerp(tRAnkleX, legR * 0.25 - rKneeSwing * 0.35, s);

      // Opposite arm swing with elbow lag
      const armAmp = 0.48 + sp * 0.38;
      tLShoulderX = THREE.MathUtils.lerp(tLShoulderX, legL * armAmp, s);
      tLElbowX = THREE.MathUtils.lerp(tLElbowX, -0.35 - Math.max(0, -legL) * 0.45 - sp * 0.4, s);

      tRShoulderX = THREE.MathUtils.lerp(tRShoulderX, legR * armAmp, s);
      tRElbowX = THREE.MathUtils.lerp(tRElbowX, -0.35 - Math.max(0, -legR) * 0.45 - sp * 0.4, s);
    }

    // Dodge dash lean
    if (this.dodgeTimer > 0) {
      this.dodgeTimer = Math.max(0, this.dodgeTimer - dt);
      const d = Math.sin((this.dodgeTimer / this.dodgeDuration) * Math.PI);
      tPelvisY -= d * 0.16;
      tSpineX += d * 0.42;
      tChestX += d * 0.25;
      tLShoulderX += d * 0.65;
      tRShoulderX += d * 0.65;
      tLKneeX += d * 0.45;
    }

    // Combat Skill Pose Overrides (Anticipation -> Explosive Cast -> Follow-Through)
    let targetAirY = this.godBlend * (0.26 + Math.sin(elapsed * 2.8) * 0.05);
    let dampSpeed = 16;

    // Dramatic 3-Beat Dark God Mode Cutscene Pose (Awakening -> Levitation -> Wing Eruption)
    let wingCutsceneFactor = 1;
    let eyeCutsceneFlare = 0;
    if (this.ascendTimer > 0) {
      this.ascendTimer = Math.max(0, this.ascendTimer - dt);
      const u = 1 - this.ascendTimer / this.ascendDuration;
      dampSpeed = 20;

      if (u < 0.28) {
        // Beat 1: Head bows then snaps up with blazing crimson eyes
        const b1 = u / 0.28;
        eyeCutsceneFlare = THREE.MathUtils.clamp(b1 * 1.4, 0, 1);
        wingCutsceneFactor = 0.01;
        tPelvisY -= 0.09 * Math.sin(b1 * Math.PI);
        tSpineX = 0.16 * (1 - b1);
        tHeadX = THREE.MathUtils.lerp(0.32, -0.14, THREE.MathUtils.smoothstep(b1, 0.25, 0.9));
        tRShoulderX = -0.35 * b1;
        tRElbowX = -0.95;
        tLShoulderX = 0.18;
      } else if (u < 0.63) {
        // Beat 2: Graceful levitation while pulling dark energy inward
        const b2 = (u - 0.28) / 0.35;
        const ease = 1 - Math.pow(1 - b2, 2);
        eyeCutsceneFlare = 1;
        wingCutsceneFactor = 0.08 + b2 * 0.14;
        targetAirY = 0.15 + ease * 0.78;
        tSpineX = 0.18 * ease;
        tChestX = 0.12 * ease;
        tHeadX = 0.12 * ease;
        tLShoulderX = -1.05 * ease;
        tRShoulderX = -1.05 * ease;
        tLShoulderZ = -0.32 * ease;
        tRShoulderZ = 0.32 * ease;
        tLElbowX = -1.15;
        tRElbowX = -1.15;
        tLKneeX = 0.42 * ease;
        tRKneeX = 0.24 * ease;
      } else {
        // Beat 3: Explosive Wing Unfurl & Abyssal Roar
        const b3 = (u - 0.63) / 0.37;
        const burst = Math.sin(Math.min(1, b3 * 1.35) * (Math.PI / 2));
        const settle = 1 - Math.max(0, b3 - 0.55) / 0.45;
        eyeCutsceneFlare = 1;
        wingCutsceneFactor = THREE.MathUtils.lerp(0.22, 1.18, burst) * (1 - Math.max(0, b3 - 0.7) * 0.45);
        targetAirY = 0.93 * settle + 0.3 * (1 - settle);
        tSpineX = -0.26 * Math.sin(b3 * Math.PI);
        tChestX = -0.2 * Math.sin(b3 * Math.PI);
        tHeadX = -0.32 * Math.sin(b3 * Math.PI);
        tLShoulderX = -1.55 * burst;
        tRShoulderX = -1.55 * burst;
        tLShoulderZ = 1.24 * burst;
        tRShoulderZ = -1.24 * burst;
        tLElbowX = -0.18;
        tRElbowX = -0.18;
        tLKneeX = 0.35 * settle;
        tRKneeX = 0.2 * settle;
      }
    }

    if (this.activeSlot) {
      this.skillTimer += dt;
      const u = THREE.MathUtils.clamp(this.skillTimer / this.skillDuration, 0, 1);
      dampSpeed = 24;

      if (this.activeSlot === 'basic') {
        const swing = Math.sin(u * Math.PI);
        if (this.comboIndex === 0) {
          tSpineY = -0.45 * swing;
          tChestY = -0.56 * swing;
          tRShoulderX = -1.55 * swing;
          tRShoulderY = -0.35 * swing;
          tRElbowX = -0.15;
          tLShoulderX = 0.42 * swing;
        } else if (this.comboIndex === 1) {
          tSpineY = 0.52 * swing;
          tChestY = 0.62 * swing;
          tRShoulderX = -1.35 * swing;
          tRShoulderY = 0.72 * swing;
          tRShoulderZ = -0.58 * swing;
          tRElbowX = -0.18;
        } else {
          tPelvisY -= 0.1 * swing;
          tSpineX += 0.34 * swing;
          tRShoulderX = -1.75 * swing;
          tLShoulderX = -0.85 * swing;
          tRElbowX = -0.1;
        }
      } else if (this.activeSlotElement === 'earth') {
        if (this.activeSlot === 'skill1') {
          // Fissure Cleave: Two-handed giant hammer overhead slam
          if (u < 0.34) {
            const a = u / 0.34;
            tSpineX = -0.25 * a;
            tRShoulderX = -2.65 * a;
            tLShoulderX = -2.25 * a;
            tRElbowX = -0.3;
          } else {
            const f = Math.sin(((u - 0.34) / 0.66) * Math.PI);
            tPelvisY -= 0.24 * f;
            tSpineX = 0.58 * f;
            tRShoulderX = -0.95 * f;
            tLShoulderX = -0.85 * f;
            tLHipX = -0.62 * f;
            tLKneeX = 1.05 * f;
          }
        } else if (this.activeSlot === 'skill2') {
          // Monolith Crush: Raise arms to summon pillars then slam fists inward
          if (u < 0.48) {
            const a = u / 0.48;
            tRShoulderX = -1.65 * a;
            tLShoulderX = -1.65 * a;
            tRShoulderZ = -0.85 * a;
            tLShoulderZ = 0.85 * a;
          } else {
            const f = Math.sin(((u - 0.48) / 0.52) * Math.PI);
            tSpineX = 0.32 * f;
            tRShoulderX = -1.45 * f;
            tLShoulderX = -1.45 * f;
            tRShoulderZ = 0.25 * f;
            tLShoulderZ = -0.25 * f;
          }
        } else {
          // Cataclysmic Fault: High aerial leap then meteoric hammer crash
          if (u < 0.44) {
            const a = Math.sin((u / 0.44) * (Math.PI / 2));
            targetAirY = 2.25 * a;
            tSpineX = -0.3 * a;
            tRShoulderX = -2.85 * a;
            tLShoulderX = -2.35 * a;
            tLKneeX = 0.65 * a;
          } else {
            const f = Math.sin(((u - 0.44) / 0.56) * Math.PI);
            targetAirY = 2.25 * Math.max(0, 1 - (u - 0.44) * 5.2);
            tPelvisY -= 0.3 * f;
            tSpineX = 0.68 * f;
            tRShoulderX = -0.85 * f;
            tLShoulderX = -0.85 * f;
            tLHipX = -0.75 * f;
            tLKneeX = 1.2 * f;
          }
        }
      } else if (this.activeSlotElement === 'water') {
        if (this.activeSlot === 'skill1') {
          // Leviathan Surge: Wide sweeping spear wave
          const f = Math.sin(u * Math.PI);
          tSpineY = 0.72 * f;
          tChestY = 0.65 * f;
          tRShoulderX = -1.42 * f;
          tRShoulderY = 0.78 * f;
          tLShoulderX = -0.65 * f;
          tRElbowX = -0.15;
        } else if (this.activeSlot === 'skill2') {
          // Abyssal Vortex: Plunge spear vertically into the floor
          const f = Math.sin(u * Math.PI);
          tPelvisY -= 0.2 * f;
          tSpineX = 0.42 * f;
          tRShoulderX = -0.78 * f;
          tLShoulderX = -0.78 * f;
          tRElbowX = -0.2;
          tLHipX = -0.45 * f;
          tLKneeX = 0.85 * f;
        } else {
          // Tidal Oblivion: Levitate slightly and raise trident & arms to summon abyssal walls
          const flare = Math.sin(u * Math.PI);
          targetAirY = 0.62 * flare;
          tSpineX = -0.22 * flare;
          tRShoulderX = -2.6 * flare;
          tLShoulderX = -1.65 * flare;
          tLShoulderZ = 0.95 * flare;
          tRShoulderZ = -0.55 * flare;
        }
      } else if (this.activeSlotElement === 'wind') {
        if (this.activeSlot === 'skill1') {
          // Sonic Razor: Lightning-fast Iaido draw & horizontal blade flash
          const f = Math.sin(u * Math.PI);
          tSpineX = 0.28 * f;
          tChestY = 0.85 * f;
          tRShoulderX = -1.45 * f;
          tRShoulderY = 1.15 * f;
          tLShoulderX = 0.55 * f;
        } else if (this.activeSlot === 'skill2') {
          // Tempest Maelstrom: 360-degree airborne tornado spin
          const spinPhase = u < 0.7 ? (u / 0.7) * Math.PI * 2 : Math.PI * 2;
          const flare = Math.sin(u * Math.PI);
          tPelvisRotY = spinPhase;
          targetAirY = 0.65 * flare;
          tRShoulderX = -1.45 * flare;
          tLShoulderX = -1.45 * flare;
          tRShoulderZ = -1.05 * flare;
          tLShoulderZ = 1.05 * flare;
        } else {
          // Void Severance: Dash forward crouch + dimensional sheath snap
          const f = Math.sin(u * Math.PI);
          tSpineX = 0.48 * f;
          tPelvisY -= 0.14 * f;
          tRShoulderX = -1.55 * f;
          tRShoulderY = -0.8 * f;
          tLShoulderX = 0.6 * f;
        }
      } else if (this.activeSlotElement === 'fire') {
        if (this.activeSlot === 'skill1') {
          // Solar Crescent: Colossal diagonal greatsword sweep
          const f = Math.sin(u * Math.PI);
          tSpineY = -0.68 * f;
          tChestY = -0.58 * f;
          tRShoulderX = -1.58 * f;
          tLShoulderX = -1.15 * f;
          tRShoulderY = -0.55 * f;
        } else if (this.activeSlot === 'skill2') {
          // Pyroclastic Pillar: Two-handed plunge greatsword straight down
          const f = Math.sin(u * Math.PI);
          tPelvisY -= 0.25 * f;
          tSpineX = 0.46 * f;
          tRShoulderX = -0.88 * f;
          tLShoulderX = -0.88 * f;
          tLHipX = -0.5 * f;
          tLKneeX = 0.9 * f;
        } else {
          // Supernova Impact: Vault skyward holding solar blade -> meteoric crash!
          if (u < 0.48) {
            const a = Math.sin((u / 0.48) * (Math.PI / 2));
            targetAirY = 2.6 * a;
            tSpineX = -0.28 * a;
            tRShoulderX = -2.9 * a;
            tLShoulderX = -2.4 * a;
          } else {
            const f = Math.sin(((u - 0.48) / 0.52) * Math.PI);
            targetAirY = 2.6 * Math.max(0, 1 - (u - 0.48) * 5.5);
            tPelvisY -= 0.28 * f;
            tSpineX = 0.65 * f;
            tRShoulderX = -0.95 * f;
            tLShoulderX = -0.95 * f;
          }
        }
      } else if (this.activeSlotElement === 'lightning') {
        if (this.activeSlot === 'skill1') {
          // Lightning Lance: Aerodynamic forward spear lunge
          const f = Math.sin(u * Math.PI);
          tSpineX = 0.52 * f;
          tRShoulderX = -1.62 * f;
          tRElbowX = -0.05;
          tLShoulderX = 0.65 * f;
        } else if (this.activeSlot === 'skill2') {
          // Chain Tempest: Raise lance and thrust lightning forward
          const f = Math.sin(u * Math.PI);
          tChestY = -0.52 * f;
          tRShoulderX = -1.75 * f;
          tLShoulderX = -1.1 * f;
          tLShoulderZ = 0.6 * f;
        } else {
          // Heaven-Splitting Thunder: Levitate and raise thunder lance skyward
          const flare = Math.sin(u * Math.PI);
          targetAirY = 0.85 * flare;
          tSpineX = -0.22 * flare;
          tRShoulderX = -2.9 * flare;
          tLShoulderX = -1.15 * flare;
          tLShoulderZ = 0.72 * flare;
        }
      }

      if (this.skillTimer >= this.skillDuration) {
        this.activeSlot = null;
      }
    }

    // Warrior Bot physical greatsword combat animations
    if (this.weaponSlashType) {
      this.weaponSlashTimer += dt;
      const u = THREE.MathUtils.clamp(this.weaponSlashTimer / this.weaponSlashDuration, 0, 1);
      dampSpeed = 24;
      if (this.weaponSlashType === 'horizontal') {
        if (u < 0.38) {
          const w = u / 0.38;
          tSpineY = -0.65 * w;
          tChestY = -0.55 * w;
          tRShoulderX = -1.1 * w;
          tRShoulderZ = -0.95 * w;
          tRElbowX = -0.55;
        } else {
          const f = Math.sin(((u - 0.38) / 0.62) * Math.PI);
          tSpineY = 0.82 * f;
          tChestY = 0.68 * f;
          tRShoulderX = -1.45 * f;
          tRShoulderY = 0.85 * f;
          tRShoulderZ = 0.35 * f;
          tRElbowX = -0.15;
          tLShoulderX = 0.4 * f;
        }
      } else {
        // Heavy two-handed overhead cleave
        if (u < 0.44) {
          const w = u / 0.44;
          tSpineX = -0.24 * w;
          tRShoulderX = -2.55 * w;
          tLShoulderX = -2.35 * w;
          tRElbowX = -0.35;
          tLElbowX = -0.45;
        } else {
          const f = Math.sin(((u - 0.44) / 0.56) * Math.PI);
          tPelvisY -= 0.16 * f;
          tSpineX = 0.55 * f;
          tChestX = 0.32 * f;
          tRShoulderX = -0.75 * f;
          tLShoulderX = -0.85 * f;
          tRElbowX = -0.12;
          tLElbowX = -0.2;
          tLKneeX = 0.48 * f;
        }
      }
      if (this.weaponSlashTimer >= this.weaponSlashDuration) {
        this.weaponSlashType = null;
      }
    }

    // Smooth exponential damping across EVERY joint (zero robotic snaps!)
    this.airborneOffset = THREE.MathUtils.damp(this.airborneOffset, targetAirY, 14, dt);
    this.curPelvisY = THREE.MathUtils.damp(this.curPelvisY, tPelvisY + this.airborneOffset, dampSpeed, dt);
    this.curPelvisRotX = THREE.MathUtils.damp(this.curPelvisRotX, tPelvisRotX, dampSpeed, dt);
    this.curPelvisRotY = THREE.MathUtils.damp(this.curPelvisRotY, tPelvisRotY, dampSpeed, dt);
    this.curPelvisRotZ = THREE.MathUtils.damp(this.curPelvisRotZ, tPelvisRotZ, dampSpeed, dt);

    this.curSpineX = THREE.MathUtils.damp(this.curSpineX, tSpineX, dampSpeed, dt);
    this.curSpineY = THREE.MathUtils.damp(this.curSpineY, tSpineY, dampSpeed, dt);
    this.curChestX = THREE.MathUtils.damp(this.curChestX, tChestX, dampSpeed, dt);
    this.curChestY = THREE.MathUtils.damp(this.curChestY, tChestY, dampSpeed, dt);
    this.curHeadX = THREE.MathUtils.damp(this.curHeadX, tHeadX, dampSpeed, dt);
    this.curHeadY = THREE.MathUtils.damp(this.curHeadY, tHeadY, dampSpeed, dt);

    this.curLShoulderX = THREE.MathUtils.damp(this.curLShoulderX, tLShoulderX, dampSpeed, dt);
    this.curLShoulderY = THREE.MathUtils.damp(this.curLShoulderY, tLShoulderY, dampSpeed, dt);
    this.curLShoulderZ = THREE.MathUtils.damp(this.curLShoulderZ, tLShoulderZ, dampSpeed, dt);
    this.curLElbowX = THREE.MathUtils.damp(this.curLElbowX, tLElbowX, dampSpeed, dt);

    this.curRShoulderX = THREE.MathUtils.damp(this.curRShoulderX, tRShoulderX, dampSpeed, dt);
    this.curRShoulderY = THREE.MathUtils.damp(this.curRShoulderY, tRShoulderY, dampSpeed, dt);
    this.curRShoulderZ = THREE.MathUtils.damp(this.curRShoulderZ, tRShoulderZ, dampSpeed, dt);
    this.curRElbowX = THREE.MathUtils.damp(this.curRElbowX, tRElbowX, dampSpeed, dt);

    this.curLHipX = THREE.MathUtils.damp(this.curLHipX, tLHipX, dampSpeed, dt);
    this.curLHipZ = THREE.MathUtils.damp(this.curLHipZ, tLHipZ, dampSpeed, dt);
    this.curLKneeX = THREE.MathUtils.damp(this.curLKneeX, tLKneeX, dampSpeed, dt);
    this.curLAnkleX = THREE.MathUtils.damp(this.curLAnkleX, tLAnkleX, dampSpeed, dt);

    this.curRHipX = THREE.MathUtils.damp(this.curRHipX, tRHipX, dampSpeed, dt);
    this.curRHipZ = THREE.MathUtils.damp(this.curRHipZ, tRHipZ, dampSpeed, dt);
    this.curRKneeX = THREE.MathUtils.damp(this.curRKneeX, tRKneeX, dampSpeed, dt);
    this.curRAnkleX = THREE.MathUtils.damp(this.curRAnkleX, tRAnkleX, dampSpeed, dt);

    // Apply transforms to skeleton
    this.pelvis.position.y = this.curPelvisY;
    this.pelvis.rotation.set(this.curPelvisRotX, this.curPelvisRotY, this.curPelvisRotZ);
    this.spine.rotation.set(this.curSpineX, this.curSpineY, 0);
    this.chest.rotation.set(this.curChestX, this.curChestY, 0);
    this.head.rotation.set(this.curHeadX, this.curHeadY, 0);

    this.leftShoulder.rotation.set(this.curLShoulderX, this.curLShoulderY, this.curLShoulderZ);
    this.leftElbow.rotation.x = this.curLElbowX;
    this.rightShoulder.rotation.set(this.curRShoulderX, this.curRShoulderY, this.curRShoulderZ);
    this.rightElbow.rotation.x = this.curRElbowX;

    this.leftHip.rotation.set(this.curLHipX, 0, this.curLHipZ);
    this.leftKnee.rotation.x = this.curLKneeX;
    this.leftAnkle.rotation.x = this.curLAnkleX;

    this.rightHip.rotation.set(this.curRHipX, 0, this.curRHipZ);
    this.rightKnee.rotation.x = this.curRKneeX;
    this.rightAnkle.rotation.x = this.curRAnkleX;

    // Secondary Cloth, Cape & Hair Motion (flowing wave propagation)
    const windAmt = 0.1 + this.strideBlend * 0.42 + this.sprintBlend * 0.35 + (this.activeSlot ? 0.32 : 0);
    this.capeSegments.forEach((seg, idx) => {
      const phase = elapsed * (3.6 + this.strideBlend * 5.2) - idx * 0.9;
      const baseLift = idx === 0 ? 0.14 + windAmt * 0.65 : Math.sin(phase) * (0.08 + windAmt * 0.24);
      seg.rotation.x = THREE.MathUtils.damp(seg.rotation.x, baseLift, 10, dt);
      seg.rotation.z = Math.cos(phase * 0.7) * 0.04 * (idx + 1);
    });

    this.frontTasset.rotation.x = THREE.MathUtils.damp(
      this.frontTasset.rotation.x,
      -Math.max(-this.curLHipX, -this.curRHipX, 0) * 0.75 - 0.06,
      14,
      dt,
    );
    this.leftTasset.rotation.z = THREE.MathUtils.damp(
      this.leftTasset.rotation.z,
      0.1 + Math.abs(this.curLHipX) * 0.35,
      14,
      dt,
    );
    this.rightTasset.rotation.z = THREE.MathUtils.damp(
      this.rightTasset.rotation.z,
      -0.1 - Math.abs(this.curRHipX) * 0.35,
      14,
      dt,
    );

    this.hairBackGroup.rotation.x = 0.12 + windAmt * 0.48 + Math.sin(elapsed * 4.5) * 0.06;

    // Animate God Mode Wings, Halo Crown, Orbiting Orbs, and Glowing Eyes
    this.godBlend = THREE.MathUtils.damp(this.godBlend, this.godMode ? 1 : 0, 7.5, dt);
    if (this.godBlend > 0.005) {
      const wingScaleFactor = this.ascendTimer > 0 ? wingCutsceneFactor : this.godBlend;
      this.godAuraGroup.scale.setScalar(Math.max(0.005, wingScaleFactor));
      this.godCrownGroup.scale.setScalar(this.godBlend);
      this.godOrbsGroup.scale.setScalar(this.godBlend);

      this.godWingMat.opacity = 0.94 * Math.min(1, wingScaleFactor * 1.1);
      this.godWingCoreMat.opacity = 0.88 * Math.min(1, wingScaleFactor * 1.1);
      this.godEyeMat.opacity = Math.max(eyeCutsceneFlare, this.godBlend) * 0.98;

      // Graceful multi-tier wingbeat
      this.godWingLeft.forEach((wing, idx) => {
        const beat = Math.sin(elapsed * 3.8 - idx * 0.45) * 0.16;
        wing.rotation.y = -0.28 + beat;
      });
      this.godWingRight.forEach((wing, idx) => {
        const beat = Math.sin(elapsed * 3.8 - idx * 0.45) * 0.16;
        wing.rotation.y = 0.28 - beat;
      });

      this.godCrownGroup.rotation.z = elapsed * 0.85;
      this.godOrbsGroup.rotation.y = elapsed * 2.4;
      this.godOrbsGroup.children.forEach((orb, idx) => {
        orb.position.y = 0.15 + Math.sin(elapsed * 3.5 + idx * 2.1) * 0.16;
        orb.rotation.x += dt * 2.2;
        orb.rotation.y += dt * 1.8;
      });
    } else if (!this.godMode) {
      this.godAuraGroup.visible = false;
      this.godCrownGroup.visible = false;
      this.godOrbsGroup.visible = false;
      this.godEyeMat.opacity = 0;
    }
  }

  public dispose() {
    this.disposables.forEach((d) => d.dispose());
  }
}
