import * as THREE from 'three';
import { ElementStanceId, ElementType } from '../types/game';
import { GameMaterialLibrary } from './materials';

interface Particle {
  sprite: THREE.Sprite;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  startScale: number;
  endScale: number;
  gravity: number;
  swirlCenter?: THREE.Vector3;
  swirlSpeed?: number;
}

interface ActiveEffect {
  age: number;
  duration: number;
  update: (dt: number, progress: number) => void;
  cleanup: () => void;
}

const ELEMENT_COLORS: Record<ElementType, { main: number; glow: number }> = {
  earth: { main: 0xeab308, glow: 0xfef08a },
  water: { main: 0x0ea5e9, glow: 0xbae6fd },
  wind: { main: 0x10b981, glow: 0xd1fae5 },
  fire: { main: 0xf97316, glow: 0xfef08a },
  lightning: { main: 0xa855f7, glow: 0xe9d5ff },
  void: { main: 0xdc2626, glow: 0x050508 },
};

function createRuneCircleMaterial(colorHex: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uTime: { value: 0 },
      uAlpha: { value: 1 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uAlpha;
      varying vec2 vUv;

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;
        float a = atan(p.y, p.x);

        float outerRing = smoothstep(0.03, 0.0, abs(r - 0.9));
        float innerRing = smoothstep(0.025, 0.0, abs(r - 0.62));
        float coreRing = smoothstep(0.02, 0.0, abs(r - 0.32));

        float runes = step(0.35, sin(a * 12.0 + uTime * 3.0)) * smoothstep(0.06, 0.0, abs(r - 0.76));
        float spokes = step(0.88, cos(a * 6.0 - uTime * 2.2)) * smoothstep(0.32, 0.9, r) * (1.0 - smoothstep(0.88, 0.92, r));
        float radialGlow = (1.0 - r) * 0.28;

        float intensity = outerRing + innerRing + coreRing + runes * 0.85 + spokes * 0.7 + radialGlow;
        gl_FragColor = vec4(uColor * 1.4, clamp(intensity * uAlpha, 0.0, 1.0));
      }
    `,
  });
}

export class ElementalVfxManager {
  public readonly group = new THREE.Group();
  private readonly particles: Particle[] = [];
  private readonly effects: ActiveEffect[] = [];

  private readonly planeGeo = new THREE.PlaneGeometry(1, 1);
  private readonly sphereGeo = new THREE.SphereGeometry(1, 22, 16);
  private readonly coneGeo = new THREE.ConeGeometry(0.45, 2.2, 6);
  private readonly rockGeo = new THREE.DodecahedronGeometry(0.65, 0);
  private readonly slashGeo = new THREE.TorusGeometry(1.45, 0.075, 8, 28, Math.PI * 0.85);
  private readonly ringGeo = new THREE.RingGeometry(0.7, 1.0, 40);

  private readonly materials: GameMaterialLibrary;
  private readonly dynamicLight: THREE.PointLight;
  private dynamicLightFade = 0;

  constructor(materials: GameMaterialLibrary) {
    this.materials = materials;
    this.coneGeo.translate(0, 1.1, 0);
    this.ringGeo.rotateX(-Math.PI / 2);

    this.dynamicLight = new THREE.PointLight(0xffffff, 0, 22, 1.4);
    this.dynamicLight.position.set(0, 2, 0);
    this.group.add(this.dynamicLight);
  }

  private flashLight(pos: THREE.Vector3, colorHex: number, intensity: number, duration = 0.45) {
    this.dynamicLight.position.copy(pos);
    this.dynamicLight.position.y += 1.8;
    this.dynamicLight.color.setHex(colorHex);
    this.dynamicLight.intensity = intensity;
    this.dynamicLightFade = duration;
  }

  private spawnParticle(
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    colorHex: number,
    startScale: number,
    endScale: number,
    maxAge: number,
    gravity = 0,
    swirlCenter?: THREE.Vector3,
    swirlSpeed = 0,
    blending: THREE.Blending = THREE.AdditiveBlending,
  ) {
    const mat = new THREE.SpriteMaterial({
      map: this.materials.particleGlowTex,
      color: colorHex,
      transparent: true,
      opacity: blending === THREE.NormalBlending ? 0.92 : 1,
      blending,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(pos);
    sprite.scale.setScalar(startScale);
    this.group.add(sprite);

    this.particles.push({
      sprite,
      vel,
      age: 0,
      maxAge,
      startScale,
      endScale,
      gravity,
      swirlCenter: swirlCenter ? swirlCenter.clone() : undefined,
      swirlSpeed,
    });
  }

  public spawnMagicCircle(pos: THREE.Vector3, element: ElementType, radius = 1.8, duration = 0.95) {
    const colors = ELEMENT_COLORS[element];
    const mat = createRuneCircleMaterial(colors.main);
    const mesh = new THREE.Mesh(this.planeGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, 0.03, pos.z);
    mesh.scale.setScalar(radius * 2);
    this.group.add(mesh);

    this.effects.push({
      age: 0,
      duration,
      update: (_dt, p) => {
        mat.uniforms.uTime.value = p * 4.0;
        const scaleCurve = p < 0.2 ? THREE.MathUtils.lerp(0.4, 1, p / 0.2) : 1 + p * 0.12;
        mesh.scale.setScalar(radius * 2 * scaleCurve);
        mat.uniforms.uAlpha.value = p > 0.65 ? (1 - p) / 0.35 : 1;
      },
      cleanup: () => {
        this.group.remove(mesh);
        mat.dispose();
      },
    });
  }

  public spawnShockwave(pos: THREE.Vector3, colorHex: number, maxRadius = 4.5, duration = 0.55) {
    const mat = new THREE.MeshBasicMaterial({
      map: this.materials.ringTex,
      color: colorHex,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.planeGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, 0.05, pos.z);
    this.group.add(mesh);

    this.effects.push({
      age: 0,
      duration,
      update: (_dt, p) => {
        const ease = 1 - Math.pow(1 - p, 3);
        mesh.scale.setScalar(0.5 + ease * maxRadius * 2);
        mat.opacity = (1 - p) * 0.92;
      },
      cleanup: () => {
        this.group.remove(mesh);
        mat.dispose();
      },
    });
  }

  public spawnStanceSwitch(pos: THREE.Vector3, element: ElementStanceId) {
    const c = ELEMENT_COLORS[element];
    this.spawnMagicCircle(pos, element, 2.2, 0.65);
    this.spawnShockwave(pos, c.main, 3.2, 0.42);
    this.flashLight(pos, c.main, 8, 0.3);
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2;
      this.spawnParticle(
        new THREE.Vector3(pos.x + Math.cos(ang) * 0.85, 0.35 + (i % 3) * 0.35, pos.z + Math.sin(ang) * 0.85),
        new THREE.Vector3(0, 2.4 + Math.random() * 1.4, 0),
        i % 2 === 0 ? c.main : c.glow,
        0.34,
        0.04,
        0.55,
        0,
        pos,
        6.5,
      );
    }
  }

  public spawnBasicSlash(casterPos: THREE.Vector3, yaw: number, element: ElementType, comboIdx: number) {
    const colors = ELEMENT_COLORS[element];
    const isVoid = element === 'void';
    const mat = new THREE.MeshBasicMaterial({
      color: isVoid ? 0x050508 : colors.glow,
      transparent: true,
      opacity: 0.95,
      blending: isVoid ? THREE.NormalBlending : THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const slash = new THREE.Mesh(this.slashGeo, mat);
    slash.position.set(casterPos.x, 1.15, casterPos.z);
    slash.rotation.order = 'YXZ';
    slash.rotation.y = yaw - Math.PI * 0.4;
    slash.rotation.x = Math.PI / 2 + (comboIdx === 0 ? 0.25 : comboIdx === 1 ? -0.32 : 0.05);
    this.group.add(slash);

    this.flashLight(casterPos, colors.main, 5, 0.22);

    this.effects.push({
      age: 0,
      duration: 0.28,
      update: (_dt, p) => {
        slash.rotation.y = yaw - Math.PI * 0.65 + p * 1.4;
        slash.scale.setScalar(1.0 + p * 0.45);
        mat.opacity = 1 - p * p;
      },
      cleanup: () => {
        this.group.remove(slash);
        mat.dispose();
      },
    });

    const fwd = new THREE.Vector3(Math.sin(yaw), 0.15, Math.cos(yaw));
    for (let i = 0; i < 12; i++) {
      const pPos = casterPos.clone().addScaledVector(fwd, 1.2).add(new THREE.Vector3(0, 1.15, 0));
      const pVel = fwd
        .clone()
        .multiplyScalar(4 + Math.random() * 5)
        .add(new THREE.Vector3((Math.random() - 0.5) * 3, (Math.random() - 0.3) * 2.5, (Math.random() - 0.5) * 3));
      const useDark = isVoid && i % 2 === 1;
      this.spawnParticle(
        pPos,
        pVel,
        i % 2 === 0 ? colors.main : colors.glow,
        0.28,
        0.02,
        0.35,
        0,
        undefined,
        0,
        useDark ? THREE.NormalBlending : THREE.AdditiveBlending,
      );
    }
  }

  public spawnWeaponSlash(casterPos: THREE.Vector3, yaw: number, isCleave: boolean) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const slash = new THREE.Mesh(this.slashGeo, mat);
    slash.position.set(casterPos.x, 1.2, casterPos.z);
    slash.rotation.order = 'YXZ';
    slash.rotation.y = yaw - Math.PI * 0.45;
    slash.rotation.x = isCleave ? Math.PI * 0.08 : Math.PI / 2 + 0.15;
    this.group.add(slash);

    this.effects.push({
      age: 0,
      duration: 0.26,
      update: (_dt, p) => {
        if (isCleave) slash.rotation.x = Math.PI * 0.08 + p * 0.65;
        else slash.rotation.y = yaw - Math.PI * 0.72 + p * 1.6;
        slash.scale.setScalar(1.15 + p * 0.45);
        mat.opacity = (1 - p * p) * 0.85;
      },
      cleanup: () => {
        this.group.remove(slash);
        mat.dispose();
      },
    });
  }

  public spawnWeaponImpact(pos: THREE.Vector3) {
    this.flashLight(pos, 0xef4444, 6, 0.22);
    for (let i = 0; i < 14; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.5 + Math.random() * 4.5;
      this.spawnParticle(
        pos.clone(),
        new THREE.Vector3(Math.cos(ang) * spd, 1.5 + Math.random() * 3.5, Math.sin(ang) * spd),
        i % 2 === 0 ? 0xf8fafc : 0xef4444,
        0.3,
        0.02,
        0.34,
        7.5,
      );
    }
  }

  // ============================================================================
  // 1. EARTH (ธรณีบดขยี้ - Terra-Crusher)
  // ============================================================================

  // Earth 1: รอยแยกธรณีถล่ม (Fissure Cleave)
  public spawnEarthFissureCleave(casterPos: THREE.Vector3, targetPos: THREE.Vector3) {
    const dir = targetPos.clone().sub(casterPos);
    dir.y = 0;
    if (dir.lengthSq() < 0.01) dir.set(0, 0, -1);
    dir.normalize();
    const yaw = Math.atan2(dir.x, dir.z);

    this.spawnMagicCircle(casterPos, 'earth', 2.4, 0.9);
    this.spawnShockwave(casterPos, 0xf97316, 4.5, 0.5);
    this.flashLight(targetPos, 0xf97316, 18, 0.75);

    const fissureLen = 13.5;
    const fissureGeo = new THREE.PlaneGeometry(4.2, fissureLen, 1, 1);
    fissureGeo.rotateX(-Math.PI / 2);
    const fissureMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 },
        uGrow: { value: 0 },
        uAlpha: { value: 1 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uGrow;
        uniform float uAlpha;
        varying vec2 vUv;

        void main() {
          float distAlong = 1.0 - vUv.y;
          if (distAlong > uGrow) discard;
          float jag = sin(distAlong * 28.0) * 0.09 + cos(distAlong * 53.0) * 0.04;
          float x = abs((vUv.x - 0.5) * 2.0 + jag);
          float width = mix(0.24, 0.07, distAlong) + sin(distAlong * 18.0) * 0.04;

          float trench = 1.0 - smoothstep(width * 0.55, width * 1.2, x);
          float magma = 1.0 - smoothstep(0.0, width * 0.65, x);
          float pulse = 0.75 + 0.25 * sin(uTime * 12.0 - distAlong * 16.0);
          float edgeFade = smoothstep(0.0, 0.06, distAlong) * (1.0 - smoothstep(0.82, 1.0, distAlong));

          vec3 col = mix(vec3(0.06, 0.04, 0.03), vec3(1.0, 0.45, 0.08) * pulse * 1.5, magma);
          float alpha = max(trench * 0.94, magma) * edgeFade * uAlpha;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const fissureMesh = new THREE.Mesh(fissureGeo, fissureMat);
    const mid = casterPos.clone().addScaledVector(dir, fissureLen * 0.5 + 0.8);
    fissureMesh.position.set(mid.x, 0.045, mid.z);
    fissureMesh.rotation.y = yaw;
    this.group.add(fissureMesh);

    // Jagged rock slabs erupting along the sides of the fissure
    const slabs: { mesh: THREE.Mesh; delay: number; maxScaleY: number; mat: THREE.MeshStandardMaterial }[] = [];
    for (let i = 0; i < 12; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const along = 1.6 + Math.floor(i / 2) * 2.0;
      const mat = new THREE.MeshStandardMaterial({
        color: 0x44403c,
        emissive: 0xea580c,
        emissiveIntensity: 0.65,
        roughness: 0.85,
      });
      const rock = new THREE.Mesh(this.rockGeo, mat);
      const perp = new THREE.Vector3(-dir.z, 0, dir.x);
      rock.position
        .copy(casterPos)
        .addScaledVector(dir, along)
        .addScaledVector(perp, side * (0.95 + Math.random() * 0.45));
      rock.position.y = -0.6;
      rock.rotation.set(Math.random() * 0.5, Math.random() * Math.PI, side * 0.35);
      rock.scale.set(0.85, 0.1, 0.85);
      this.group.add(rock);
      slabs.push({ mesh: rock, delay: (i / 12) * 0.25 + 0.28, maxScaleY: 1.5 + (i % 3) * 0.45, mat });
    }

    let geysersSpawned = 0;
    this.effects.push({
      age: 0,
      duration: 2.2,
      update: (_dt, p) => {
        const t = p * 2.2;
        fissureMat.uniforms.uTime.value = t;
        fissureMat.uniforms.uGrow.value = THREE.MathUtils.clamp((t - 0.28) / 0.34, 0.01, 1);
        fissureMat.uniforms.uAlpha.value = p > 0.72 ? (1 - p) / 0.28 : 1;

        for (const s of slabs) {
          const lt = THREE.MathUtils.clamp((t - s.delay) / 0.18, 0, 1);
          const pop = 1 - Math.pow(1 - lt, 3);
          const sink = p > 0.74 ? 1 - (p - 0.74) / 0.26 : 1;
          s.mesh.scale.y = Math.max(0.05, pop * s.maxScaleY * sink);
          s.mesh.position.y = THREE.MathUtils.lerp(-0.5, 0.55, pop * sink);
          s.mat.emissiveIntensity = 0.75 * (1 - p);
        }

        const expectedGeysers = Math.floor(THREE.MathUtils.clamp((t - 0.3) / 0.06, 0, 6));
        while (geysersSpawned < expectedGeysers) {
          const gPos = casterPos.clone().addScaledVector(dir, 2.0 + geysersSpawned * 1.9);
          this.spawnShockwave(gPos, 0xf97316, 2.8, 0.42);
          for (let k = 0; k < 10; k++) {
            this.spawnParticle(
              gPos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.2, (Math.random() - 0.5) * 0.6)),
              new THREE.Vector3((Math.random() - 0.5) * 2.5, 4.5 + Math.random() * 5.0, (Math.random() - 0.5) * 2.5),
              k % 2 === 0 ? 0xf97316 : 0xfef08a,
              0.55,
              0.05,
              0.55,
              8.5,
            );
          }
          geysersSpawned++;
        }
      },
      cleanup: () => {
        this.group.remove(fissureMesh);
        fissureGeo.dispose();
        fissureMat.dispose();
        slabs.forEach((s) => {
          this.group.remove(s.mesh);
          s.mat.dispose();
        });
      },
    });
  }

  // Earth 2: กำแพงศิลาบดทับ (Monolith Crush)
  public spawnEarthMonolithCrush(targetPos: THREE.Vector3) {
    this.spawnMagicCircle(targetPos, 'earth', 4.4, 1.6);
    this.flashLight(targetPos, 0xeab308, 16, 0.85);

    const monolithGeo = new THREE.BoxGeometry(1.45, 4.6, 1.15);
    monolithGeo.translate(0, 2.3, 0);

    const pillars: {
      mesh: THREE.Mesh;
      mat: THREE.MeshStandardMaterial;
      startPos: THREE.Vector3;
      endPos: THREE.Vector3;
    }[] = [];

    const count = 6;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + 0.2;
      const mat = new THREE.MeshStandardMaterial({
        color: 0x3f3a36,
        emissive: 0xd97706,
        emissiveIntensity: 0.45,
        roughness: 0.84,
        metalness: 0.14,
      });
      const mesh = new THREE.Mesh(monolithGeo, mat);
      const startPos = new THREE.Vector3(targetPos.x + Math.cos(ang) * 3.8, -4.8, targetPos.z + Math.sin(ang) * 3.8);
      const endPos = new THREE.Vector3(targetPos.x + Math.cos(ang) * 0.92, 0, targetPos.z + Math.sin(ang) * 0.92);
      mesh.position.copy(startPos);
      mesh.lookAt(targetPos.x, 0, targetPos.z);
      this.group.add(mesh);
      pillars.push({ mesh, mat, startPos, endPos });
    }

    let crushed = false;
    this.effects.push({
      age: 0,
      duration: 1.75,
      update: (_dt, p) => {
        const t = p * 1.75;
        if (t < 0.34) {
          // Erupt monolith ring upward
          const rise = 1 - Math.pow(1 - t / 0.34, 3);
          for (const pl of pillars) {
            pl.mesh.position.set(pl.startPos.x, THREE.MathUtils.lerp(-4.8, 0, rise), pl.startPos.z);
          }
        } else if (t < 0.56) {
          // Violently slam inward together!
          const slam = Math.pow((t - 0.34) / 0.22, 2);
          for (const pl of pillars) {
            pl.mesh.position.x = THREE.MathUtils.lerp(pl.startPos.x, pl.endPos.x, slam);
            pl.mesh.position.z = THREE.MathUtils.lerp(pl.startPos.z, pl.endPos.z, slam);
            pl.mesh.position.y = 0;
          }
        } else {
          if (!crushed) {
            crushed = true;
            this.spawnShockwave(targetPos, 0xeab308, 6.2, 0.6);
            this.spawnShockwave(targetPos, 0xfef08a, 3.8, 0.4);
            this.flashLight(targetPos, 0xfef08a, 24, 0.6);
            for (let k = 0; k < 44; k++) {
              const ang = Math.random() * Math.PI * 2;
              const spd = 3 + Math.random() * 7.5;
              this.spawnParticle(
                targetPos.clone().add(new THREE.Vector3(0, 1.1, 0)),
                new THREE.Vector3(Math.cos(ang) * spd, 2.5 + Math.random() * 6.5, Math.sin(ang) * spd),
                k % 2 === 0 ? 0xf59e0b : 0x78716c,
                0.65,
                0.08,
                0.7,
                11,
              );
            }
          }
          const crumble = THREE.MathUtils.clamp((t - 1.1) / 0.65, 0, 1);
          for (const pl of pillars) {
            pl.mesh.position.x = pl.endPos.x;
            pl.mesh.position.z = pl.endPos.z;
            pl.mesh.position.y = -crumble * 4.8;
            pl.mat.emissiveIntensity = 0.7 * (1 - crumble);
          }
        }
      },
      cleanup: () => {
        monolithGeo.dispose();
        pillars.forEach((pl) => {
          this.group.remove(pl.mesh);
          pl.mat.dispose();
        });
      },
    });
  }

  // Earth 3: เปลือกโลกถล่มทลาย (Cataclysmic Fault)
  public spawnEarthCataclysmicFault(targetPos: THREE.Vector3) {
    this.spawnMagicCircle(targetPos, 'earth', 7.2, 2.6);
    this.flashLight(targetPos, 0xf59e0b, 26, 1.2);

    const craterMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 },
        uOpen: { value: 0 },
        uAlpha: { value: 1 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpen;
        uniform float uAlpha;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          if (r > uOpen) discard;
          float a = atan(p.y, p.x);
          float pit = 1.0 - smoothstep(0.15, 0.62, r);
          float cracks = smoothstep(0.09, 0.0, abs(sin(a * 9.0 + r * 6.0))) * (1.0 - r);
          float rimRing = smoothstep(0.05, 0.0, abs(r - 0.72 * uOpen));
          vec3 abyss = vec3(0.03, 0.02, 0.02);
          vec3 magma = vec3(1.0, 0.48, 0.08) * (0.9 + 0.3 * sin(uTime * 8.0));
          vec3 col = mix(abyss, magma, clamp(cracks * 1.15 + rimRing * 0.9, 0.0, 1.0));
          float alpha = max(pit * 0.95, cracks + rimRing * 0.8) * (1.0 - smoothstep(0.85, 1.0, r)) * uAlpha;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const craterMesh = new THREE.Mesh(this.planeGeo, craterMat);
    craterMesh.rotation.x = -Math.PI / 2;
    craterMesh.position.set(targetPos.x, 0.04, targetPos.z);
    craterMesh.scale.setScalar(15.2);
    craterMesh.visible = false;
    this.group.add(craterMesh);

    const slabGeo = new THREE.BoxGeometry(2.6, 0.7, 2.2);
    const slabs: { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; ang: number; baseR: number }[] = [];
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2;
      const mat = new THREE.MeshStandardMaterial({ color: 0x3b3531, roughness: 0.9 });
      const slab = new THREE.Mesh(slabGeo, mat);
      slab.visible = false;
      this.group.add(slab);
      slabs.push({ mesh: slab, mat, ang, baseR: 5.4 });
    }

    let impacted = false;
    let secondaryHits = 0;

    this.effects.push({
      age: 0,
      duration: 2.5,
      update: (_dt, p) => {
        const t = p * 2.5;
        craterMat.uniforms.uTime.value = t;
        if (t >= 0.54) {
          craterMesh.visible = true;
          if (!impacted) {
            impacted = true;
            this.spawnShockwave(targetPos, 0xeab308, 8.8, 0.75);
            this.spawnShockwave(targetPos, 0xf97316, 6.4, 0.55);
            slabs.forEach((s) => (s.mesh.visible = true));
            for (let k = 0; k < 55; k++) {
              const ang = Math.random() * Math.PI * 2;
              const spd = 4 + Math.random() * 9;
              this.spawnParticle(
                targetPos.clone().add(new THREE.Vector3(0, 0.4, 0)),
                new THREE.Vector3(Math.cos(ang) * spd, 4 + Math.random() * 8, Math.sin(ang) * spd),
                k % 2 === 0 ? 0xf59e0b : 0xfef08a,
                0.7,
                0.08,
                0.85,
                10,
              );
            }
          }

          const ct = THREE.MathUtils.clamp((t - 0.54) / 0.35, 0, 1);
          craterMat.uniforms.uOpen.value = 1 - Math.pow(1 - ct, 3);
          const fade = t > 1.85 ? 1 - (t - 1.85) / 0.65 : 1;
          craterMat.uniforms.uAlpha.value = fade;

          // Collapse slabs inward into the crater
          const slide = THREE.MathUtils.clamp((t - 0.56) / 0.95, 0, 1);
          for (const s of slabs) {
            const r = THREE.MathUtils.lerp(s.baseR, 1.9, slide);
            s.mesh.position.set(
              targetPos.x + Math.cos(s.ang) * r,
              THREE.MathUtils.lerp(0.25, -0.95, slide),
              targetPos.z + Math.sin(s.ang) * r,
            );
            s.mesh.lookAt(targetPos.x, 0, targetPos.z);
            s.mesh.rotateX(0.45 + slide * 0.65);
          }

          const expected = Math.floor(THREE.MathUtils.clamp((t - 0.75) / 0.28, 0, 2));
          if (secondaryHits < expected) {
            secondaryHits++;
            this.spawnShockwave(targetPos, 0xf97316, 7.2, 0.55);
          }
        }
      },
      cleanup: () => {
        this.group.remove(craterMesh);
        craterMat.dispose();
        slabGeo.dispose();
        slabs.forEach((s) => {
          this.group.remove(s.mesh);
          s.mat.dispose();
        });
      },
    });
  }

  // ============================================================================
  // 2. WATER (สมุทรกลืนวิญญาณ - Abyssal Maw)
  // ============================================================================

  // Water 1: คมเขี้ยวคลื่นยักษ์ (Leviathan Surge)
  public spawnWaterLeviathanSurge(casterPos: THREE.Vector3, targetPos: THREE.Vector3) {
    const dir = targetPos.clone().sub(casterPos);
    dir.y = 0;
    if (dir.lengthSq() < 0.01) dir.set(0, 0, -1);
    dir.normalize();
    const yaw = Math.atan2(dir.x, dir.z);

    this.spawnMagicCircle(casterPos, 'water', 2.1, 0.85);
    this.flashLight(casterPos, 0x38bdf8, 16, 0.7);

    // Sculpted Abyssal Shark-Jaw Tidal Wave Group
    const waveGrp = new THREE.Group();
    const waveBodyGeo = new THREE.CylinderGeometry(1.75, 2.25, 3.6, 20, 1, true, -Math.PI * 0.55, Math.PI * 1.1);
    waveBodyGeo.rotateZ(Math.PI / 2);
    const waveBodyMat = new THREE.MeshPhysicalMaterial({
      color: 0x0369a1,
      emissive: 0x0284c7,
      emissiveIntensity: 0.75,
      roughness: 0.14,
      metalness: 0.15,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
    });
    const waveBody = new THREE.Mesh(waveBodyGeo, waveBodyMat);
    waveBody.position.set(0, 1.35, 0);
    waveGrp.add(waveBody);

    // Jagged glowing white-cyan shark fangs curving along upper & lower jaw crests
    const fangGeo = new THREE.ConeGeometry(0.18, 0.95, 5);
    const fangMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
    });
    for (let f = -4; f <= 4; f++) {
      const topFang = new THREE.Mesh(fangGeo, fangMat);
      topFang.position.set(f * 0.4, 2.75 - Math.abs(f) * 0.12, 1.35);
      topFang.rotation.x = Math.PI * 0.72;
      waveGrp.add(topFang);

      if (f % 2 === 0) {
        const botFang = new THREE.Mesh(fangGeo, fangMat);
        botFang.position.set(f * 0.36, 0.45, 1.4);
        botFang.rotation.x = Math.PI * 0.28;
        waveGrp.add(botFang);
      }
    }

    waveGrp.position.copy(casterPos);
    waveGrp.rotation.y = yaw;
    this.group.add(waveGrp);

    this.effects.push({
      age: 0,
      duration: 0.85,
      update: (_dt, p) => {
        const dist = THREE.MathUtils.lerp(0.8, 13.5, p);
        waveGrp.position.copy(casterPos).addScaledVector(dir, dist);
        const s = p < 0.2 ? THREE.MathUtils.lerp(0.5, 1.15, p / 0.2) : 1.15 + p * 0.35;
        waveGrp.scale.set(s, s, s);
        const fade = p > 0.72 ? (1 - p) / 0.28 : 1;
        waveBodyMat.opacity = 0.88 * fade;
        fangMat.opacity = 0.92 * fade;

        // Sea-spray foam particles
        for (let i = 0; i < 2; i++) {
          this.spawnParticle(
            waveGrp.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3.0, 0.4 + Math.random() * 2.2, (Math.random() - 0.5) * 1.5)),
            new THREE.Vector3((Math.random() - 0.5) * 2.5, 1.8 + Math.random() * 2.6, (Math.random() - 0.5) * 2.5),
            Math.random() > 0.4 ? 0x38bdf8 : 0xe0f2fe,
            0.55,
            0.05,
            0.48,
            5.0,
          );
        }
      },
      cleanup: () => {
        this.group.remove(waveGrp);
        waveBodyGeo.dispose();
        waveBodyMat.dispose();
        fangGeo.dispose();
        fangMat.dispose();
      },
    });
  }

  // Water 2: หลุมดำแห่งท้องทะเล (Abyssal Vortex)
  public spawnWaterAbyssalVortex(targetPos: THREE.Vector3) {
    this.spawnMagicCircle(targetPos, 'water', 5.8, 2.7);
    this.flashLight(targetPos, 0x0284c7, 18, 2.2);

    const vortexMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 },
        uAlpha: { value: 1 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uAlpha;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          if (r > 1.0) discard;
          float a = atan(p.y, p.x);

          float spiral = sin(a * 5.0 - log(max(r, 0.04)) * 9.0 + uTime * 7.5);
          float foam = smoothstep(0.3, 0.85, spiral) * (1.0 - r);
          float abyssHole = 1.0 - smoothstep(0.06, 0.3, r);

          vec3 deepBlue = vec3(0.02, 0.16, 0.36);
          vec3 cyanFoam = vec3(0.28, 0.82, 1.0);
          vec3 blackCore = vec3(0.01, 0.02, 0.05);

          vec3 col = mix(deepBlue, cyanFoam, foam * 0.85);
          col = mix(col, blackCore, abyssHole);
          float alpha = clamp((0.88 * (1.0 - smoothstep(0.75, 1.0, r)) + foam * 0.35) * uAlpha, 0.0, 1.0);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const vortexDisc = new THREE.Mesh(this.planeGeo, vortexMat);
    vortexDisc.rotation.x = -Math.PI / 2;
    vortexDisc.position.set(targetPos.x, 0.045, targetPos.z);
    vortexDisc.scale.setScalar(11.6);
    this.group.add(vortexDisc);

    // Rising helical water current ribbons
    const helixGrp = new THREE.Group();
    helixGrp.position.set(targetPos.x, 0.1, targetPos.z);
    const geos: THREE.TubeGeometry[] = [];
    const mats: THREE.MeshBasicMaterial[] = [];

    for (let s = 0; s < 3; s++) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 28; i++) {
        const t = i / 28;
        const rad = THREE.MathUtils.lerp(4.6, 0.45, t);
        const ang = t * Math.PI * 4.5 + (s / 3) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(ang) * rad, 0.15 + Math.pow(t, 1.6) * 2.6, Math.sin(ang) * rad));
      }
      const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 36, 0.08, 6, false);
      const m = new THREE.MeshBasicMaterial({
        color: s === 0 ? 0xbae6fd : 0x0284c7,
        transparent: true,
        opacity: 0.75,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      helixGrp.add(new THREE.Mesh(g, m));
      geos.push(g);
      mats.push(m);
    }
    this.group.add(helixGrp);

    let tickAccum = 0;
    this.effects.push({
      age: 0,
      duration: 2.65,
      update: (dt, p) => {
        const t = p * 2.65;
        vortexMat.uniforms.uTime.value = t;
        const fade = p > 0.78 ? (1 - p) / 0.22 : Math.min(1, p / 0.12);
        vortexMat.uniforms.uAlpha.value = fade;
        helixGrp.rotation.y -= dt * 5.2;
        mats.forEach((m) => (m.opacity = 0.78 * fade));

        tickAccum += dt;
        if (tickAccum >= 0.05) {
          tickAccum = 0;
          const ang = Math.random() * Math.PI * 2;
          const r = 1.5 + Math.random() * 3.8;
          this.spawnParticle(
            new THREE.Vector3(targetPos.x + Math.cos(ang) * r, 0.25, targetPos.z + Math.sin(ang) * r),
            new THREE.Vector3(-Math.cos(ang) * 2.2, 1.4, -Math.sin(ang) * 2.2),
            Math.random() > 0.35 ? 0x38bdf8 : 0x0369a1,
            0.44,
            0.04,
            0.6,
            0,
            targetPos,
            7.5,
          );
        }
      },
      cleanup: () => {
        this.group.remove(vortexDisc, helixGrp);
        vortexMat.dispose();
        geos.forEach((g) => g.dispose());
        mats.forEach((m) => m.dispose());
      },
    });
  }

  // Water 3: มหาสมุทรกลืนฉาก (Tidal Oblivion)
  public spawnWaterTidalOblivion(centerPos: THREE.Vector3) {
    this.spawnMagicCircle(centerPos, 'water', 8.8, 3.0);
    this.flashLight(centerPos, 0x0ea5e9, 24, 2.4);

    // 4 Towering Pitch-Black Ocean Walls crashing inward from 4 sides
    const wallGeo = new THREE.CylinderGeometry(11.5, 11.5, 10.5, 24, 1, true, -0.58, 1.16);
    wallGeo.translate(0, 5.2, 0);
    const wallMat = new THREE.MeshBasicMaterial({
      color: 0x072644,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const walls: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(wallGeo, wallMat);
      m.position.set(centerPos.x, 0, centerPos.z);
      m.rotation.y = (i / 4) * Math.PI * 2;
      this.group.add(m);
      walls.push(m);
    }

    // Translucent Deep-Ocean Submersion Dome enveloping the battlefield
    const domeMat = new THREE.MeshBasicMaterial({
      color: 0x041b33,
      transparent: true,
      opacity: 0,
      side: THREE.BackSide,
      depthWrite: false,
    });
    const dome = new THREE.Mesh(this.sphereGeo, domeMat);
    dome.position.set(centerPos.x, 0, centerPos.z);
    dome.scale.set(11.2, 8.5, 11.2);
    this.group.add(dome);

    let bubbleAccum = 0;
    let crashFired = false;

    this.effects.push({
      age: 0,
      duration: 3.1,
      update: (dt, p) => {
        const t = p * 3.1;
        if (t < 0.55) {
          // Walls rush inward
          const w = t / 0.55;
          const s = THREE.MathUtils.lerp(1.35, 0.72, w);
          walls.forEach((m) => m.scale.set(s, 0.7 + w * 0.45, s));
          wallMat.opacity = Math.min(0.86, w * 1.1);
          domeMat.opacity = w * 0.42;
        } else {
          if (!crashFired) {
            crashFired = true;
            this.spawnShockwave(centerPos, 0x38bdf8, 9.5, 0.85);
            this.spawnShockwave(centerPos, 0x0284c7, 6.8, 0.6);
          }
          const fade = t > 2.35 ? 1 - (t - 2.35) / 0.75 : 1;
          walls.forEach((m) => (m.visible = false));
          domeMat.opacity = 0.46 * fade;

          bubbleAccum += dt;
          if (bubbleAccum >= 0.045) {
            bubbleAccum = 0;
            const ang = Math.random() * Math.PI * 2;
            const rad = Math.random() * 8.2;
            this.spawnParticle(
              new THREE.Vector3(centerPos.x + Math.cos(ang) * rad, 0.2, centerPos.z + Math.sin(ang) * rad),
              new THREE.Vector3((Math.random() - 0.5) * 0.8, 3.2 + Math.random() * 3.8, (Math.random() - 0.5) * 0.8),
              Math.random() > 0.35 ? 0x38bdf8 : 0xe0f2fe,
              0.42,
              0.08,
              0.95,
              -0.4,
            );
          }
        }
      },
      cleanup: () => {
        walls.forEach((m) => this.group.remove(m));
        this.group.remove(dome);
        wallGeo.dispose();
        wallMat.dispose();
        domeMat.dispose();
      },
    });
  }

  // ============================================================================
  // 3. WIND (สุญญากาศตัดนภา - Heaven-Severing Gale)
  // ============================================================================

  // Wind 1: คลื่นมีดเฉือนอากาศ (Sonic Razor)
  public spawnWindSonicRazor(casterPos: THREE.Vector3, targetPos: THREE.Vector3) {
    const dir = targetPos.clone().sub(casterPos);
    dir.y = 0;
    if (dir.lengthSq() < 0.01) dir.set(0, 0, -1);
    dir.normalize();
    const yaw = Math.atan2(dir.x, dir.z);

    this.spawnMagicCircle(casterPos, 'wind', 1.9, 0.65);
    this.flashLight(casterPos, 0x10b981, 14, 0.45);

    const blades: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; delay: number; tilt: number }[] = [];
    const machGeo = new THREE.ConeGeometry(1.15, 2.2, 18, 1, true);
    machGeo.rotateX(Math.PI / 2);

    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xa7f3d0 : 0x10b981,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const blade = new THREE.Mesh(this.slashGeo, mat);
      blade.position.copy(casterPos).add(new THREE.Vector3(0, 1.25, 0));
      blade.rotation.order = 'YXZ';
      blade.rotation.y = yaw;
      const tilt = (i - 1.5) * 0.28;
      blade.rotation.z = tilt;
      blade.visible = false;
      this.group.add(blade);
      blades.push({ mesh: blade, mat, delay: 0.12 + i * 0.08, tilt });
    }

    // Sonic boom ring cone at muzzle
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xd1fae5,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const machCone = new THREE.Mesh(machGeo, coneMat);
    machCone.position.copy(casterPos).addScaledVector(dir, 1.6).add(new THREE.Vector3(0, 1.25, 0));
    machCone.rotation.y = yaw;
    this.group.add(machCone);

    this.effects.push({
      age: 0,
      duration: 0.85,
      update: (_dt, p) => {
        const t = p * 0.85;
        machCone.scale.setScalar(0.8 + p * 1.4);
        coneMat.opacity = Math.max(0, 0.65 * (1 - p * 2.2));

        for (const b of blades) {
          const lt = THREE.MathUtils.clamp((t - b.delay) / 0.36, 0, 1);
          if (lt <= 0) continue;
          b.mesh.visible = true;
          b.mesh.position.copy(casterPos).addScaledVector(dir, 1.0 + lt * 14.5);
          b.mesh.position.y = 1.25;
          b.mesh.scale.setScalar(1.25 + lt * 0.6);
          b.mat.opacity = (1 - lt) * 0.95;
        }
      },
      cleanup: () => {
        this.group.remove(machCone);
        machGeo.dispose();
        coneMat.dispose();
        blades.forEach((b) => {
          this.group.remove(b.mesh);
          b.mat.dispose();
        });
      },
    });
  }

  // Wind 2: พายุทอร์นาโดฉีกฟ้า (Tempest Maelstrom)
  public spawnWindTempestMaelstrom(targetPos: THREE.Vector3) {
    this.spawnMagicCircle(targetPos, 'wind', 5.2, 2.0);
    this.flashLight(targetPos, 0x34d399, 18, 1.4);

    // Tall 8.5m Tornado Funnel with GLSL wind streaks
    const funnelGeo = new THREE.CylinderGeometry(3.2, 0.65, 8.8, 32, 8, true);
    funnelGeo.translate(0, 4.4, 0);
    const funnelMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uAlpha: { value: 1 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uAlpha;
        varying vec2 vUv;
        void main() {
          float s1 = sin(vUv.x * 24.0 - uTime * 14.0 + vUv.y * 12.0);
          float s2 = cos(vUv.x * 16.0 - uTime * 9.0 + vUv.y * 18.0);
          float streak = smoothstep(0.15, 0.95, s1 * 0.6 + s2 * 0.4);
          float vFade = sin(vUv.y * 3.14159);
          vec3 col = mix(vec3(0.06, 0.72, 0.5), vec3(0.85, 1.0, 0.92), streak);
          gl_FragColor = vec4(col, clamp(streak * vFade * uAlpha * 0.75, 0.0, 1.0));
        }
      `,
    });
    const funnel = new THREE.Mesh(funnelGeo, funnelMat);
    funnel.position.set(targetPos.x, 0, targetPos.z);
    this.group.add(funnel);

    let slamFired = false;
    let dustAccum = 0;

    this.effects.push({
      age: 0,
      duration: 1.85,
      update: (dt, p) => {
        const t = p * 1.85;
        funnelMat.uniforms.uTime.value = t;
        const grow = p < 0.16 ? p / 0.16 : 1;
        const fade = p > 0.78 ? (1 - p) / 0.22 : 1;
        funnelMat.uniforms.uAlpha.value = fade;
        funnel.scale.set(grow, grow, grow);

        if (p > 0.78 && !slamFired) {
          slamFired = true;
          this.spawnShockwave(targetPos, 0x10b981, 6.8, 0.55);
          this.spawnShockwave(targetPos, 0xd1fae5, 4.4, 0.4);
        }

        dustAccum += dt;
        if (dustAccum >= 0.035) {
          dustAccum = 0;
          const ang = Math.random() * Math.PI * 2;
          const h = 0.4 + Math.random() * 5.2;
          const rad = 0.7 + (h / 8.5) * 2.6;
          this.spawnParticle(
            new THREE.Vector3(targetPos.x + Math.cos(ang) * rad, h, targetPos.z + Math.sin(ang) * rad),
            new THREE.Vector3(0, 3.2 + Math.random() * 2.5, 0),
            Math.random() > 0.4 ? 0x34d399 : 0xd1fae5,
            0.4,
            0.05,
            0.55,
            0,
            targetPos,
            11.0,
          );
        }
      },
      cleanup: () => {
        this.group.remove(funnel);
        funnelGeo.dispose();
        funnelMat.dispose();
      },
    });
  }

  // Wind 3: รอยแยกสุญญากาศ (Void Severance)
  public spawnWindVoidSeverance(casterPos: THREE.Vector3, targetPos: THREE.Vector3) {
    this.spawnMagicCircle(targetPos, 'wind', 6.4, 1.5);
    this.flashLight(targetPos, 0xa7f3d0, 22, 1.3);

    // 14 Suspended 3D Vacuum Slash Rifts around the enemy that implode & detonate simultaneously!
    const riftGeo = new THREE.PlaneGeometry(3.8, 0.16);
    const rifts: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; basePos: THREE.Vector3 }[] = [];

    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2;
      const rad = 1.1 + (i % 3) * 1.15;
      const h = 0.8 + (i % 4) * 0.75;
      const basePos = new THREE.Vector3(
        targetPos.x + Math.cos(ang) * rad,
        h,
        targetPos.z + Math.sin(ang) * rad,
      );
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xe0f2fe : 0x34d399,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const rift = new THREE.Mesh(riftGeo, mat);
      rift.position.copy(basePos);
      rift.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      this.group.add(rift);
      rifts.push({ mesh: rift, mat, basePos });
    }

    // Wind dash streak from caster through target
    this.spawnDashTrail(casterPos, 'wind');
    let detonated = false;

    this.effects.push({
      age: 0,
      duration: 1.45,
      update: (_dt, p) => {
        const t = p * 1.45;
        if (t < 0.82) {
          // Rifts appear rapidly & quiver with vacuum tension
          const appear = THREE.MathUtils.clamp(t / 0.28, 0.1, 1);
          for (const r of rifts) {
            r.mesh.scale.set(appear * (1 + Math.sin(t * 25) * 0.08), 0.7 + appear * 0.8, 1);
          }
        } else {
          if (!detonated) {
            detonated = true;
            this.spawnShockwave(targetPos, 0x10b981, 8.2, 0.65);
            this.spawnShockwave(targetPos, 0xffffff, 5.2, 0.45);
            this.flashLight(targetPos, 0xffffff, 28, 0.55);
            for (let k = 0; k < 48; k++) {
              const ang = Math.random() * Math.PI * 2;
              const spd = 4 + Math.random() * 9;
              this.spawnParticle(
                targetPos.clone().add(new THREE.Vector3(0, 1.4, 0)),
                new THREE.Vector3(Math.cos(ang) * spd, (Math.random() - 0.3) * 7, Math.sin(ang) * spd),
                k % 2 === 0 ? 0xa7f3d0 : 0x10b981,
                0.55,
                0.03,
                0.55,
                0,
              );
            }
          }
          const blast = (t - 0.82) / 0.63;
          for (const r of rifts) {
            r.mesh.position.lerpVectors(r.basePos, new THREE.Vector3(targetPos.x, 1.4, targetPos.z), Math.min(1, blast * 1.6));
            r.mesh.scale.set(1.8 + blast * 2.5, (1 - blast) * 2.2, 1);
            r.mat.opacity = 1 - blast;
          }
        }
      },
      cleanup: () => {
        riftGeo.dispose();
        rifts.forEach((r) => {
          this.group.remove(r.mesh);
          r.mat.dispose();
        });
      },
    });
  }

  // ============================================================================
  // 4. FIRE (สุริยันเผาผลาญ - Solaris Executioner)
  // ============================================================================

  // Fire 1: คลื่นเพลิงสุริยะ (Solar Crescent)
  public spawnFireSolarCrescent(casterPos: THREE.Vector3, targetPos: THREE.Vector3) {
    const dir = targetPos.clone().sub(casterPos);
    dir.y = 0;
    if (dir.lengthSq() < 0.01) dir.set(0, 0, -1);
    dir.normalize();
    const yaw = Math.atan2(dir.x, dir.z);

    this.spawnMagicCircle(casterPos, 'fire', 2.1, 0.85);
    this.flashLight(targetPos, 0xf97316, 18, 0.9);

    // Massive White-Red Crescent Arc Wave
    const arcGeo = new THREE.TorusGeometry(2.35, 0.24, 10, 32, Math.PI * 0.95);
    const arcMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const arcOuterMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const arcGrp = new THREE.Group();
    const innerArc = new THREE.Mesh(arcGeo, arcMat);
    const outerArc = new THREE.Mesh(arcGeo, arcOuterMat);
    outerArc.scale.setScalar(1.16);
    arcGrp.add(innerArc, outerArc);
    arcGrp.position.copy(casterPos).add(new THREE.Vector3(0, 1.3, 0));
    arcGrp.rotation.order = 'YXZ';
    arcGrp.rotation.y = yaw - Math.PI * 0.48;
    arcGrp.rotation.x = Math.PI * 0.44;
    this.group.add(arcGrp);

    // Burning Scorch Zone left on ground
    const scorchMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 } },
      vertexShader: `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uAlpha;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          if (r > 1.0) discard;
          float fire = 0.55 + 0.45 * sin(r * 14.0 - uTime * 7.0 + sin(atan(p.y, p.x) * 6.0));
          float ring = smoothstep(0.05, 0.0, abs(r - 0.85));
          vec3 col = mix(vec3(0.95, 0.25, 0.05), vec3(1.0, 0.88, 0.4), fire * (1.0 - r));
          float a = ((1.0 - r) * 0.72 + ring * 0.65) * uAlpha;
          gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
        }
      `,
    });
    const scorch = new THREE.Mesh(this.planeGeo, scorchMat);
    scorch.rotation.x = -Math.PI / 2;
    scorch.position.set(targetPos.x, 0.04, targetPos.z);
    scorch.scale.setScalar(8.4);
    this.group.add(scorch);

    let emberAccum = 0;
    this.effects.push({
      age: 0,
      duration: 2.4,
      update: (dt, p) => {
        const t = p * 2.4;
        const flight = THREE.MathUtils.clamp((t - 0.16) / 0.55, 0, 1);
        arcGrp.position.copy(casterPos).addScaledVector(dir, 1.2 + flight * 12.5);
        arcGrp.position.y = 1.3;
        arcMat.opacity = flight < 1 ? (1 - flight * 0.4) : 0;
        arcOuterMat.opacity = flight < 1 ? (1 - flight * 0.4) * 0.85 : 0;

        scorchMat.uniforms.uTime.value = t;
        const fade = t > 1.75 ? 1 - (t - 1.75) / 0.65 : THREE.MathUtils.clamp((t - 0.28) / 0.25, 0, 1);
        scorchMat.uniforms.uAlpha.value = fade;

        emberAccum += dt;
        if (t > 0.3 && emberAccum >= 0.05) {
          emberAccum = 0;
          const ang = Math.random() * Math.PI * 2;
          const rad = Math.random() * 3.4;
          this.spawnParticle(
            new THREE.Vector3(targetPos.x + Math.cos(ang) * rad, 0.2, targetPos.z + Math.sin(ang) * rad),
            new THREE.Vector3(0, 2.2 + Math.random() * 2.4, 0),
            Math.random() > 0.4 ? 0xf97316 : 0xfef08a,
            0.42,
            0.04,
            0.55,
            0,
          );
        }
      },
      cleanup: () => {
        this.group.remove(arcGrp, scorch);
        arcGeo.dispose();
        arcMat.dispose();
        arcOuterMat.dispose();
        scorchMat.dispose();
      },
    });
  }

  // Fire 2: เสาเพลิงล้างมลทิน (Pyroclastic Pillar)
  public spawnFirePyroclasticPillar(targetPos: THREE.Vector3) {
    this.spawnMagicCircle(targetPos, 'fire', 4.6, 1.5);
    this.flashLight(targetPos, 0xf97316, 24, 1.0);

    const pillarGeo = new THREE.CylinderGeometry(2.1, 1.45, 15, 28, 6, true);
    pillarGeo.translate(0, 7.5, 0);
    const pillarMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 }, uAlpha: { value: 1 } },
      vertexShader: `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uAlpha;
        varying vec2 vUv;
        void main() {
          float wave = sin(vUv.x * 18.0 + uTime * 9.0) * 0.5 + cos(vUv.y * 12.0 - uTime * 15.0) * 0.5;
          float flame = smoothstep(-0.3, 0.75, wave + (1.0 - vUv.y) * 0.45);
          vec3 col = mix(vec3(0.95, 0.22, 0.04), vec3(1.0, 0.94, 0.65), flame * (1.0 - vUv.y * 0.5));
          float vFade = smoothstep(0.0, 0.08, vUv.y) * (1.0 - smoothstep(0.7, 1.0, vUv.y));
          gl_FragColor = vec4(col * 1.3, clamp(flame * vFade * uAlpha, 0.0, 1.0));
        }
      `,
    });
    const pillar = new THREE.Mesh(pillarGeo, pillarMat);
    pillar.position.set(targetPos.x, 0, targetPos.z);
    pillar.visible = false;
    this.group.add(pillar);

    let erupted = false;
    this.effects.push({
      age: 0,
      duration: 1.45,
      update: (_dt, p) => {
        const t = p * 1.45;
        pillarMat.uniforms.uTime.value = t;
        if (t >= 0.36) {
          pillar.visible = true;
          if (!erupted) {
            erupted = true;
            this.spawnShockwave(targetPos, 0xf97316, 6.2, 0.6);
            this.spawnShockwave(targetPos, 0xfef08a, 3.8, 0.42);
            for (let k = 0; k < 42; k++) {
              const ang = Math.random() * Math.PI * 2;
              const spd = 2.5 + Math.random() * 6.5;
              this.spawnParticle(
                targetPos.clone().add(new THREE.Vector3(0, 0.6, 0)),
                new THREE.Vector3(Math.cos(ang) * spd, 6 + Math.random() * 9, Math.sin(ang) * spd),
                k % 2 === 0 ? 0xf97316 : 0xfef08a,
                0.6,
                0.06,
                0.75,
                7.5,
              );
            }
          }
          const lt = (t - 0.36) / 1.09;
          const expand = lt < 0.16 ? lt / 0.16 : 1 + lt * 0.25;
          pillar.scale.set(expand, 1, expand);
          pillarMat.uniforms.uAlpha.value = lt > 0.55 ? 1 - (lt - 0.55) / 0.45 : 1;
        }
      },
      cleanup: () => {
        this.group.remove(pillar);
        pillarGeo.dispose();
        pillarMat.dispose();
      },
    });
  }

  // Fire 3: ดวงอาทิตย์ตกดิน (Supernova Impact)
  public spawnFireSupernovaImpact(casterPos: THREE.Vector3, targetPos: THREE.Vector3) {
    this.spawnMagicCircle(targetPos, 'fire', 8.0, 2.8);
    this.flashLight(targetPos, 0xffffff, 30, 1.8);

    // Descending White-Hot Star Core
    const sunStart = new THREE.Vector3(casterPos.x, 12.5, casterPos.z);
    const sunEnd = new THREE.Vector3(targetPos.x, 1.2, targetPos.z);
    const sunCoreMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1 });
    const sunCoronaMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sunGrp = new THREE.Group();
    const sunCore = new THREE.Mesh(this.sphereGeo, sunCoreMat);
    const sunCorona = new THREE.Mesh(this.sphereGeo, sunCoronaMat);
    sunCore.scale.setScalar(1.35);
    sunCorona.scale.setScalar(2.15);
    sunGrp.add(sunCore, sunCorona);
    sunGrp.position.copy(sunStart);
    this.group.add(sunGrp);

    // Pure-White & Gold Sea of Fire + Heat-Distortion Shockwave Dome
    const seaMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uRadius: { value: 0 }, uAlpha: { value: 1 } },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform float uTime;
        uniform float uRadius;
        uniform float uAlpha;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          if (r > uRadius) discard;
          float warp = sin(r * 24.0 - uTime * 11.0) * 0.5 + 0.5;
          float whiteCore = 1.0 - smoothstep(0.0, 0.55 * uRadius, r);
          float heatRing = smoothstep(0.06, 0.0, abs(r - 0.88 * uRadius));
          vec3 col = mix(vec3(1.0, 0.45, 0.08), vec3(1.0, 0.98, 0.92), clamp(whiteCore + warp * 0.35, 0.0, 1.0));
          float a = ((1.0 - r) * 0.9 + heatRing * 0.85) * uAlpha;
          gl_FragColor = vec4(col * 1.4, clamp(a, 0.0, 1.0));
        }
      `,
    });
    const seaMesh = new THREE.Mesh(this.planeGeo, seaMat);
    seaMesh.rotation.x = -Math.PI / 2;
    seaMesh.position.set(targetPos.x, 0.06, targetPos.z);
    seaMesh.scale.setScalar(17.5);
    seaMesh.visible = false;
    this.group.add(seaMesh);

    const novaDomeMat = new THREE.MeshBasicMaterial({
      color: 0xfef3c7,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const novaDome = new THREE.Mesh(this.sphereGeo, novaDomeMat);
    novaDome.position.set(targetPos.x, 0.2, targetPos.z);
    novaDome.visible = false;
    this.group.add(novaDome);

    let detonated = false;

    this.effects.push({
      age: 0,
      duration: 2.7,
      update: (_dt, p) => {
        const t = p * 2.7;
        seaMat.uniforms.uTime.value = t;
        if (t < 0.62) {
          const d = Math.pow(t / 0.62, 1.8);
          sunGrp.position.lerpVectors(sunStart, sunEnd, d);
          sunCorona.scale.setScalar(2.15 + Math.sin(t * 26) * 0.22);
        } else {
          sunGrp.visible = false;
          seaMesh.visible = true;
          novaDome.visible = true;
          if (!detonated) {
            detonated = true;
            this.spawnShockwave(targetPos, 0xffffff, 10.5, 0.75);
            this.spawnShockwave(targetPos, 0xf97316, 8.8, 0.85);
            for (let k = 0; k < 64; k++) {
              const ang = Math.random() * Math.PI * 2;
              const spd = 4 + Math.random() * 10.5;
              this.spawnParticle(
                targetPos.clone().add(new THREE.Vector3(0, 0.8, 0)),
                new THREE.Vector3(Math.cos(ang) * spd, 3.5 + Math.random() * 9.5, Math.sin(ang) * spd),
                k % 3 === 0 ? 0xffffff : k % 2 === 0 ? 0xfef08a : 0xf97316,
                0.78,
                0.08,
                0.95,
                5.5,
              );
            }
          }
          const bt = (t - 0.62) / 2.08;
          seaMat.uniforms.uRadius.value = Math.min(1, bt * 4.5);
          seaMat.uniforms.uAlpha.value = bt > 0.6 ? 1 - (bt - 0.6) / 0.4 : 1;

          const domeR = 1.5 + Math.pow(Math.min(1, bt * 2.2), 0.45) * 7.8;
          novaDome.scale.set(domeR, domeR * 0.75, domeR);
          novaDomeMat.opacity = Math.max(0, 0.78 * (1 - bt * 2.1));
        }
      },
      cleanup: () => {
        this.group.remove(sunGrp, seaMesh, novaDome);
        sunCoreMat.dispose();
        sunCoronaMat.dispose();
        seaMat.dispose();
        novaDomeMat.dispose();
      },
    });
  }

  // ============================================================================
  // 5. LIGHTNING (อัสนีบาตพิพากษา - Judgment Tempest)
  // ============================================================================

  private addBoltSegments(
    start: THREE.Vector3,
    end: THREE.Vector3,
    jitter: number,
    colorHex: number,
    list: { obj: THREE.LineSegments; mat: THREE.LineBasicMaterial }[],
  ) {
    const segments = 12;
    const pts: number[] = [];
    let prev = start.clone();
    for (let i = 1; i <= segments; i++) {
      const t = i / segments;
      const next = new THREE.Vector3().lerpVectors(start, end, t);
      if (i < segments) {
        next.x += (Math.random() - 0.5) * jitter;
        next.y += (Math.random() - 0.5) * jitter * 0.45;
        next.z += (Math.random() - 0.5) * jitter;
      }
      pts.push(prev.x, prev.y, prev.z, next.x, next.y, next.z);
      prev = next;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const mat = new THREE.LineBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
    });
    const line = new THREE.LineSegments(geo, mat);
    this.group.add(line);
    list.push({ obj: line, mat });
  }

  // Lightning 1: หอกสายฟ้าผ่าทะลุ (Lightning Lance)
  public spawnLightningLance(startPos: THREE.Vector3, endPos: THREE.Vector3) {
    this.spawnMagicCircle(startPos, 'lightning', 2.0, 0.75);
    this.flashLight(endPos, 0xc084fc, 22, 0.75);

    const bolts: { obj: THREE.LineSegments; mat: THREE.LineBasicMaterial }[] = [];
    const sPt = new THREE.Vector3(startPos.x, 1.25, startPos.z);
    const ePt = new THREE.Vector3(endPos.x, 1.25, endPos.z);
    this.addBoltSegments(sPt, ePt, 0.85, 0xffffff, bolts);
    this.addBoltSegments(sPt, ePt, 1.35, 0xa855f7, bolts);

    // Electrified ground burn scar along dash path that explodes 0.38s later
    const dir = endPos.clone().sub(startPos);
    dir.y = 0;
    const len = Math.max(3, dir.length());
    dir.normalize();
    const scarGeo = new THREE.PlaneGeometry(1.15, len);
    scarGeo.rotateX(-Math.PI / 2);
    const scarMat = new THREE.MeshBasicMaterial({
      color: 0xc084fc,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const scar = new THREE.Mesh(scarGeo, scarMat);
    const mid = startPos.clone().addScaledVector(dir, len * 0.5);
    scar.position.set(mid.x, 0.05, mid.z);
    scar.rotation.y = Math.atan2(dir.x, dir.z);
    this.group.add(scar);

    let trailDetonated = false;

    this.effects.push({
      age: 0,
      duration: 0.95,
      update: (_dt, p) => {
        const t = p * 0.95;
        const flick = Math.sin(t * 70) > -0.3 ? 1 : 0.35;
        bolts.forEach((b) => (b.mat.opacity = Math.max(0, 1 - t * 2.2) * flick));
        scarMat.opacity = t < 0.38 ? 0.85 : Math.max(0, 1 - (t - 0.38) / 0.55);

        if (t >= 0.38 && !trailDetonated) {
          trailDetonated = true;
          this.flashLight(mid, 0xe9d5ff, 20, 0.45);
          for (let i = 0; i < 3; i++) {
            const pt = startPos.clone().addScaledVector(dir, ((i + 1) / 3) * len);
            this.spawnShockwave(pt, 0xa855f7, 3.2, 0.4);
            this.addBoltSegments(
              new THREE.Vector3(pt.x, 0.1, pt.z),
              new THREE.Vector3(pt.x, 5.5, pt.z),
              0.7,
              0xe9d5ff,
              bolts,
            );
          }
        }
      },
      cleanup: () => {
        this.group.remove(scar);
        scarGeo.dispose();
        scarMat.dispose();
        bolts.forEach((b) => {
          this.group.remove(b.obj);
          b.obj.geometry.dispose();
          b.mat.dispose();
        });
      },
    });
  }

  // Lightning 2: โซ่ฟ้าแลบพิพากษา (Chain Tempest)
  public spawnLightningChainTempest(casterPos: THREE.Vector3, targets: THREE.Vector3[]) {
    this.spawnMagicCircle(casterPos, 'lightning', 2.2, 1.0);
    const primary = targets[0] || casterPos;
    this.flashLight(primary, 0xa855f7, 22, 0.85);

    const bolts: { obj: THREE.LineSegments; mat: THREE.LineBasicMaterial }[] = [];
    const chainPts = [new THREE.Vector3(casterPos.x, 1.35, casterPos.z)];
    targets.forEach((tp) => chainPts.push(new THREE.Vector3(tp.x, 1.35, tp.z)));
    if (targets.length > 1) {
      chainPts.push(new THREE.Vector3(targets[0].x, 1.35, targets[0].z));
    }

    for (let i = 0; i < chainPts.length - 1; i++) {
      this.addBoltSegments(chainPts[i], chainPts[i + 1], 0.95, 0xffffff, bolts);
      this.addBoltSegments(chainPts[i], chainPts[i + 1], 1.45, 0xa855f7, bolts);
      this.addBoltSegments(chainPts[i], chainPts[i + 1], 1.1, 0x38bdf8, bolts);
    }

    targets.forEach((tp) => {
      this.spawnShockwave(tp, 0xa855f7, 3.8, 0.5);
      for (let s = 0; s < 16; s++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 2.5 + Math.random() * 5.5;
        this.spawnParticle(
          new THREE.Vector3(tp.x, 1.2, tp.z),
          new THREE.Vector3(Math.cos(ang) * spd, (Math.random() - 0.2) * 5, Math.sin(ang) * spd),
          s % 2 === 0 ? 0xe9d5ff : 0x38bdf8,
          0.35,
          0.03,
          0.45,
          4.0,
        );
      }
    });

    this.effects.push({
      age: 0,
      duration: 0.78,
      update: (_dt, p) => {
        const flick = Math.sin(p * 75) > -0.25 ? 1 : 0.3;
        bolts.forEach((b) => (b.mat.opacity = (1 - p) * flick));
      },
      cleanup: () => {
        bolts.forEach((b) => {
          this.group.remove(b.obj);
          b.obj.geometry.dispose();
          b.mat.dispose();
        });
      },
    });
  }

  // Lightning 3: พายุอัสนีถล่มสวรรค์ (Heaven-Splitting Thunder)
  public spawnLightningHeavenThunder(targetPos: THREE.Vector3) {
    this.spawnMagicCircle(targetPos, 'lightning', 8.2, 2.8);
    this.flashLight(targetPos, 0xc084fc, 24, 2.2);

    // Brooding Overhead Storm Cloud Canopy at y = 11.5m
    const cloudGrp = new THREE.Group();
    cloudGrp.position.set(targetPos.x, 11.5, targetPos.z);
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0x1e1b2e,
      emissive: 0x581c87,
      emissiveIntensity: 0.55,
      roughness: 0.95,
      transparent: true,
      opacity: 0.92,
    });
    const puffs: THREE.Mesh[] = [];
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const rad = i === 0 ? 0 : 2.2 + (i % 3) * 1.4;
      const puff = new THREE.Mesh(this.sphereGeo, cloudMat);
      puff.position.set(Math.cos(ang) * rad, (i % 2) * 0.5, Math.sin(ang) * rad);
      puff.scale.set(2.4 + (i % 3) * 0.6, 1.05, 2.4 + (i % 2) * 0.6);
      cloudGrp.add(puff);
      puffs.push(puff);
    }
    this.group.add(cloudGrp);

    const bolts: { obj: THREE.LineSegments; mat: THREE.LineBasicMaterial; bornAt: number }[] = [];
    let strikesSpawned = 0;

    this.effects.push({
      age: 0,
      duration: 2.65,
      update: (dt, p) => {
        const t = p * 2.65;
        cloudGrp.rotation.y += dt * 0.45;
        const fade = t > 2.1 ? 1 - (t - 2.1) / 0.55 : Math.min(1, t / 0.25);
        cloudMat.opacity = 0.92 * fade;
        cloudMat.emissiveIntensity = 0.45 + Math.abs(Math.sin(t * 16)) * 1.1;

        const expectedStrikes = Math.floor(THREE.MathUtils.clamp((t - 0.35) / 0.34, 0, 6));
        while (strikesSpawned < expectedStrikes) {
          const idx = strikesSpawned;
          const offAng = idx * 1.15;
          const offR = idx === 0 ? 0 : 1.8 + (idx % 3) * 1.2;
          const sx = targetPos.x + Math.cos(offAng) * offR;
          const sz = targetPos.z + Math.sin(offAng) * offR;
          const sky = new THREE.Vector3(sx, 11.4, sz);
          const ground = new THREE.Vector3(sx, 0.2, sz);

          const tmp: { obj: THREE.LineSegments; mat: THREE.LineBasicMaterial }[] = [];
          this.addBoltSegments(sky, ground, 1.45, 0xffffff, tmp);
          this.addBoltSegments(sky, ground, 2.1, 0xa855f7, tmp);
          this.addBoltSegments(sky, ground, 1.65, 0xfef08a, tmp);
          tmp.forEach((b) => bolts.push({ ...b, bornAt: t }));

          this.spawnShockwave(ground, idx % 2 === 0 ? 0xa855f7 : 0xfef08a, 4.2 + idx * 0.85, 0.55);
          this.flashLight(ground, 0xe9d5ff, 26, 0.35);

          for (let k = 0; k < 18; k++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 3 + Math.random() * 6.5;
            this.spawnParticle(
              ground.clone().add(new THREE.Vector3(0, 0.4, 0)),
              new THREE.Vector3(Math.cos(ang) * spd, 2.5 + Math.random() * 5.5, Math.sin(ang) * spd),
              k % 2 === 0 ? 0xfef08a : 0xa855f7,
              0.45,
              0.04,
              0.45,
              5.0,
            );
          }

          strikesSpawned++;
        }

        for (const b of bolts) {
          const age = t - b.bornAt;
          b.mat.opacity = age < 0.28 ? (1 - age / 0.28) : 0;
        }
      },
      cleanup: () => {
        this.group.remove(cloudGrp);
        cloudMat.dispose();
        bolts.forEach((b) => {
          this.group.remove(b.obj);
          b.obj.geometry.dispose();
          b.mat.dispose();
        });
      },
    });
  }

  // ============================================================================
  // Shared Hit Sparks, Dash Trail & Dark God Mode Ascension Cutscene VFX
  // ============================================================================

  public spawnHitSparkBurst(pos: THREE.Vector3, element: ElementType, isCrit: boolean) {
    const colors = ELEMENT_COLORS[element];
    const isVoid = element === 'void';
    const count = isCrit ? 22 : 12;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (isCrit ? 3.5 : 2.2) + Math.random() * 4.5;
      const useBlack = isVoid && i % 2 === 1;
      this.spawnParticle(
        pos.clone(),
        new THREE.Vector3(Math.cos(ang) * spd, (Math.random() - 0.1) * 5.0, Math.sin(ang) * spd),
        i % 2 === 0 ? colors.main : colors.glow,
        isCrit ? 0.45 : 0.3,
        0.02,
        0.38 + Math.random() * 0.2,
        6.0,
        undefined,
        0,
        useBlack ? THREE.NormalBlending : THREE.AdditiveBlending,
      );
    }
  }

  public spawnDashTrail(pos: THREE.Vector3, element: ElementType) {
    const colors = ELEMENT_COLORS[element];
    const isVoid = element === 'void';
    for (let i = 0; i < 10; i++) {
      this.spawnParticle(
        pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.4 + Math.random() * 1.0, (Math.random() - 0.5) * 0.5)),
        new THREE.Vector3((Math.random() - 0.5) * 1.5, 0.8 + Math.random() * 1.2, (Math.random() - 0.5) * 1.5),
        isVoid ? (i % 2 === 0 ? 0x050508 : 0xdc2626) : colors.glow,
        0.38,
        0.03,
        0.35,
        0,
        undefined,
        0,
        isVoid && i % 2 === 0 ? THREE.NormalBlending : THREE.AdditiveBlending,
      );
    }
  }

  public spawnGodAscension(pos: THREE.Vector3, onEruption?: () => void) {
    const cutsceneDuration = 2.65;
    const eruptionTime = 1.68;

    this.spawnMagicCircle(pos, 'void', 4.6, cutsceneDuration + 0.5);
    this.spawnMagicCircle(pos, 'lightning', 2.9, cutsceneDuration + 0.3);
    this.flashLight(pos, 0xdc2626, 12, 0.7);

    const fissureMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uAlpha: { value: 0 },
        uErupt: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uAlpha;
        uniform float uErupt;
        varying vec2 vUv;

        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          if (r > 1.0) discard;
          float a = atan(p.y, p.x);

          float crack1 = smoothstep(0.08, 0.0, abs(sin(a * 7.0 + r * 4.5 + sin(r * 9.0) * 0.6)));
          float crack2 = smoothstep(0.06, 0.0, abs(cos(a * 11.0 - r * 6.0)));
          float ring = smoothstep(0.035, 0.0, abs(r - (0.38 + uErupt * 0.48)));
          float centerGlow = exp(-r * 3.8) * (0.45 + uErupt * 0.9);

          float intensity = (crack1 * 0.75 + crack2 * 0.55) * (1.0 - r) + ring * 0.9 + centerGlow;
          vec3 col = mix(vec3(0.55, 0.05, 0.08), vec3(1.0, 0.22, 0.22), clamp(uErupt + crack1 * 0.4, 0.0, 1.0));
          gl_FragColor = vec4(col * 1.4, clamp(intensity * uAlpha, 0.0, 1.0));
        }
      `,
    });
    const fissureMesh = new THREE.Mesh(this.planeGeo, fissureMat);
    fissureMesh.rotation.x = -Math.PI / 2;
    fissureMesh.position.set(pos.x, 0.04, pos.z);
    fissureMesh.scale.setScalar(10.5);
    this.group.add(fissureMesh);

    const vortexGeo = new THREE.CylinderGeometry(1.75, 0.85, 5.2, 48, 12, true);
    vortexGeo.translate(0, 2.5, 0);
    const vortexMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uAlpha: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        uniform float uTime;
        void main() {
          vUv = uv;
          vec3 displaced = position;
          float twist = uv.y * 3.5 - uTime * 3.8;
          float ripple = sin(twist + atan(position.z, position.x) * 3.0) * 0.14 * uv.y;
          displaced.xz += normalize(position.xz + vec2(0.0001)) * ripple;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uAlpha;
        varying vec2 vUv;

        float hash2(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float noise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash2(i);
          float b = hash2(i + vec2(1.0, 0.0));
          float c = hash2(i + vec2(0.0, 1.0));
          float d = hash2(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }
        float fbm(vec2 p) {
          float v = 0.0;
          v += 0.55 * noise2(p);
          v += 0.30 * noise2(p * 2.1 + vec2(3.1, 1.7));
          v += 0.15 * noise2(p * 4.3 - vec2(1.4, 2.9));
          return v;
        }

        void main() {
          vec2 uvFlow = vec2(vUv.x * 6.0 - uTime * 0.9, vUv.y * 3.2 - uTime * 1.65);
          float n = fbm(uvFlow);
          float edgeFade = sin(vUv.y * 3.14159);
          float flameMask = smoothstep(0.28, 0.72, n * edgeFade * 1.35);

          float rim = smoothstep(0.28, 0.45, n * edgeFade * 1.35) * (1.0 - smoothstep(0.46, 0.66, n * edgeFade * 1.35));
          vec3 blackBody = vec3(0.02, 0.015, 0.03);
          vec3 crimsonEdge = vec3(0.95, 0.12, 0.16);
          vec3 col = mix(blackBody, crimsonEdge, clamp(rim * 2.4, 0.0, 1.0));
          gl_FragColor = vec4(col, clamp(flameMask * uAlpha * 0.92, 0.0, 1.0));
        }
      `,
    });
    const vortexMesh = new THREE.Mesh(vortexGeo, vortexMat);
    vortexMesh.position.set(pos.x, 0, pos.z);
    this.group.add(vortexMesh);

    const pillarGeo = new THREE.CylinderGeometry(1.1, 1.55, 22, 32, 1, true);
    pillarGeo.translate(0, 11, 0);
    const pillarMat = new THREE.MeshBasicMaterial({
      color: 0x991b1b,
      transparent: true,
      opacity: 0,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const pillar = new THREE.Mesh(pillarGeo, pillarMat);
    pillar.position.set(pos.x, 0, pos.z);
    pillar.visible = false;
    this.group.add(pillar);

    const innerGeo = new THREE.CylinderGeometry(0.62, 0.85, 22, 24, 1, true);
    innerGeo.translate(0, 11, 0);
    const innerMat = new THREE.MeshBasicMaterial({
      color: 0x030306,
      transparent: true,
      opacity: 0,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const innerPillar = new THREE.Mesh(innerGeo, innerMat);
    innerPillar.position.set(pos.x, 0, pos.z);
    innerPillar.visible = false;
    this.group.add(innerPillar);

    let erupted = false;
    let moteAccum = 0;

    this.effects.push({
      age: 0,
      duration: cutsceneDuration + 0.35,
      update: (dt, p) => {
        const elapsedSec = p * (cutsceneDuration + 0.35);

        fissureMat.uniforms.uTime.value = elapsedSec;
        const fadeOut = p > 0.78 ? (1 - p) / 0.22 : 1;
        fissureMat.uniforms.uAlpha.value = Math.min(1, elapsedSec / 0.45) * fadeOut;

        vortexMat.uniforms.uTime.value = elapsedSec;
        const vortexBuild = elapsedSec < eruptionTime
          ? THREE.MathUtils.clamp((elapsedSec - 0.35) / 0.75, 0, 1)
          : Math.max(0, 1 - (elapsedSec - eruptionTime) / 0.75);
        vortexMat.uniforms.uAlpha.value = vortexBuild;
        vortexMesh.scale.setScalar(0.8 + vortexBuild * 0.35);

        moteAccum += dt;
        if (elapsedSec > 0.45 && elapsedSec < eruptionTime && moteAccum >= 0.045) {
          moteAccum = 0;
          const ang = Math.random() * Math.PI * 2;
          const rad = 0.6 + Math.random() * 1.5;
          const dark = Math.random() > 0.42;
          this.spawnParticle(
            new THREE.Vector3(pos.x + Math.cos(ang) * rad, 0.2, pos.z + Math.sin(ang) * rad),
            new THREE.Vector3(0, 3.2 + Math.random() * 2.5, 0),
            dark ? 0x050508 : 0xdc2626,
            dark ? 0.5 : 0.32,
            0.04,
            0.75,
            0,
            pos,
            5.5,
            dark ? THREE.NormalBlending : THREE.AdditiveBlending,
          );
        }

        if (elapsedSec >= eruptionTime) {
          const eruptProgress = THREE.MathUtils.clamp((elapsedSec - eruptionTime) / 1.15, 0, 1);
          fissureMat.uniforms.uErupt.value = eruptProgress;

          if (!erupted) {
            erupted = true;
            pillar.visible = true;
            innerPillar.visible = true;
            this.spawnShockwave(pos, 0xdc2626, 8.8, 0.85);
            this.spawnShockwave(pos, 0x7e22ce, 6.2, 0.65);
            this.flashLight(pos, 0xef4444, 28, 1.0);
            onEruption?.();

            for (let i = 0; i < 56; i++) {
              const ang = (i / 56) * Math.PI * 2;
              const rad = 0.4 + Math.random() * 2.4;
              const isBlack = i % 2 === 0;
              this.spawnParticle(
                new THREE.Vector3(pos.x + Math.cos(ang) * rad, 0.3 + Math.random() * 1.4, pos.z + Math.sin(ang) * rad),
                new THREE.Vector3(Math.cos(ang) * 2.6, 5.0 + Math.random() * 7.5, Math.sin(ang) * 2.6),
                isBlack ? 0x050508 : i % 3 === 0 ? 0x9333ea : 0xef4444,
                isBlack ? 0.78 : 0.52,
                0.06,
                1.15,
                -1.0,
                pos,
                4.8,
                isBlack ? THREE.NormalBlending : THREE.AdditiveBlending,
              );
            }
          }

          const expand = eruptProgress < 0.22
            ? THREE.MathUtils.lerp(0.25, 1.35, eruptProgress / 0.22)
            : 1.35 - eruptProgress * 0.95;
          pillar.scale.set(Math.max(0.05, expand), 1, Math.max(0.05, expand));
          innerPillar.scale.set(Math.max(0.05, expand * 0.85), 1, Math.max(0.05, expand * 0.85));
          pillar.rotation.y += dt * 1.6;
          pillarMat.opacity = (1 - eruptProgress) * 0.76;
          innerMat.opacity = (1 - eruptProgress) * 0.95;
        }
      },
      cleanup: () => {
        if (!erupted) {
          onEruption?.();
        }
        this.group.remove(fissureMesh, vortexMesh, pillar, innerPillar);
        fissureMat.dispose();
        vortexGeo.dispose();
        vortexMat.dispose();
        pillarGeo.dispose();
        pillarMat.dispose();
        innerGeo.dispose();
        innerMat.dispose();
      },
    });
  }

  public spawnGodAuraMote(pos: THREE.Vector3) {
    const ang = Math.random() * Math.PI * 2;
    const rad = 0.35 + Math.random() * 0.8;
    const isBlack = Math.random() > 0.38;
    this.spawnParticle(
      new THREE.Vector3(pos.x + Math.cos(ang) * rad, 0.25 + Math.random() * 1.35, pos.z + Math.sin(ang) * rad),
      new THREE.Vector3((Math.random() - 0.5) * 0.45, 1.4 + Math.random() * 1.3, (Math.random() - 0.5) * 0.45),
      isBlack ? 0x050508 : Math.random() > 0.4 ? 0xdc2626 : 0x7e22ce,
      isBlack ? 0.38 : 0.24,
      0.03,
      0.62,
      0,
      undefined,
      0,
      isBlack ? THREE.NormalBlending : THREE.AdditiveBlending,
    );
  }

  public update(dt: number) {
    if (this.dynamicLightFade > 0) {
      this.dynamicLightFade = Math.max(0, this.dynamicLightFade - dt);
      this.dynamicLight.intensity *= Math.exp(-7.5 * dt);
      if (this.dynamicLightFade <= 0.01) {
        this.dynamicLight.intensity = 0;
      }
    }

    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.age += dt;
      const progress = THREE.MathUtils.clamp(fx.age / fx.duration, 0, 1);
      fx.update(dt, progress);
      if (fx.age >= fx.duration) {
        fx.cleanup();
        this.effects.splice(i, 1);
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.age += dt;
      if (pt.age >= pt.maxAge) {
        this.group.remove(pt.sprite);
        pt.sprite.material.dispose();
        this.particles.splice(i, 1);
        continue;
      }

      const t = pt.age / pt.maxAge;
      pt.vel.y -= pt.gravity * dt;
      pt.sprite.position.addScaledVector(pt.vel, dt);

      if (pt.swirlCenter && pt.swirlSpeed) {
        const dx = pt.sprite.position.x - pt.swirlCenter.x;
        const dz = pt.sprite.position.z - pt.swirlCenter.z;
        const ang = pt.swirlSpeed * dt;
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        pt.sprite.position.x = pt.swirlCenter.x + dx * cosA - dz * sinA;
        pt.sprite.position.z = pt.swirlCenter.z + dx * sinA + dz * cosA;
      }

      const scale = THREE.MathUtils.lerp(pt.startScale, pt.endScale, t);
      pt.sprite.scale.setScalar(scale);
      pt.sprite.material.opacity = 1 - t * t;
    }
  }

  public dispose() {
    this.effects.forEach((fx) => fx.cleanup());
    this.effects.length = 0;
    this.particles.forEach((p) => {
      this.group.remove(p.sprite);
      p.sprite.material.dispose();
    });
    this.particles.length = 0;
    this.planeGeo.dispose();
    this.sphereGeo.dispose();
    this.coneGeo.dispose();
    this.rockGeo.dispose();
    this.slashGeo.dispose();
    this.ringGeo.dispose();
  }
}
