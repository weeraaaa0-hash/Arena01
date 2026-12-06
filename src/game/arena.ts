import * as THREE from 'three';
import { GameMaterialLibrary } from './materials';

export interface ArenaContext {
  group: THREE.Group;
  arenaRadius: number;
  setEclipseFactor: (amount: number) => void;
  update: (elapsed: number, dt: number) => void;
  dispose: () => void;
}

export function createSanctuaryArena(materials: GameMaterialLibrary): ArenaContext {
  const group = new THREE.Group();
  const arenaRadius = 21.5;
  const disposables: { dispose: () => void }[] = [];

  // 1. Procedural Dusk/Twilight Sky Dome
  const skyGeo = new THREE.SphereGeometry(240, 32, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uEclipse: { value: 0 },
      uTopColor: { value: new THREE.Color('#0c1428') },
      uMidColor: { value: new THREE.Color('#1d2b4c') },
      uHorizonColor: { value: new THREE.Color('#4d3b4e') },
      uSunGlowColor: { value: new THREE.Color('#d97745') },
      uSunDir: { value: new THREE.Vector3(0.55, 0.24, -0.78).normalize() },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunGlowColor;
      uniform vec3 uSunDir;
      uniform float uTime;
      uniform float uEclipse;
      varying vec3 vWorldDir;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, -0.1, 1.0);

        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(-0.02, 0.25, h));
        col = mix(col, uTopColor, smoothstep(0.22, 0.85, h));

        float sunAmt = max(dot(dir, uSunDir), 0.0);
        col += uSunGlowColor * pow(sunAmt, 7.0) * 0.42 * (1.0 - uEclipse * 0.85);
        col += vec3(1.0, 0.85, 0.65) * pow(sunAmt, 90.0) * 0.55 * (1.0 - uEclipse * 0.9);

        // Subtle high-altitude stars
        if (h > 0.18) {
          float starGrid = hash(floor(dir * 260.0));
          if (starGrid > 0.9965) {
            float twinkle = 0.55 + 0.45 * sin(uTime * 2.4 + starGrid * 90.0);
            col += vec3(0.85, 0.92, 1.0) * smoothstep(0.18, 0.5, h) * twinkle * 0.65;
          }
        }

        // Abyssal Blood-Eclipse darkening during Dark God Mode & Cutscene
        vec3 eclipseHorizon = vec3(0.16, 0.02, 0.04);
        vec3 eclipseTop = vec3(0.015, 0.01, 0.025);
        vec3 eclipseCol = mix(eclipseHorizon, eclipseTop, smoothstep(-0.02, 0.55, h));
        float crimsonSunRing = smoothstep(0.96, 0.985, sunAmt) * (1.0 - smoothstep(0.988, 0.996, sunAmt));
        eclipseCol += vec3(0.95, 0.1, 0.14) * crimsonSunRing * 1.4;
        col = mix(col, eclipseCol, clamp(uEclipse, 0.0, 1.0));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  group.add(skyDome);
  disposables.push(skyGeo, skyMat);

  // 2. Main Carved Courtyard Floor (y = 0)
  const floorGeo = new THREE.CircleGeometry(arenaRadius, 64);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMesh = new THREE.Mesh(floorGeo, materials.floorMat);
  floorMesh.receiveShadow = true;
  group.add(floorMesh);
  disposables.push(floorGeo);

  // Outer carved stone rim curb
  const curbGeo = new THREE.TorusGeometry(arenaRadius + 0.35, 0.48, 12, 64);
  curbGeo.rotateX(Math.PI / 2);
  const curbMesh = new THREE.Mesh(curbGeo, materials.stoneTrimMat);
  curbMesh.position.y = 0.12;
  curbMesh.receiveShadow = true;
  curbMesh.castShadow = true;
  group.add(curbMesh);
  disposables.push(curbGeo);

  // Extended natural hillside / terrain apron beyond courtyard so no floating box void
  const terrainGeo = new THREE.RingGeometry(arenaRadius + 0.3, 130, 64, 16);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const dist = Math.sqrt(x * x + z * z);
    const angle = Math.atan2(z, x);
    const slope = Math.max(0, dist - arenaRadius - 1.5);
    const ridge =
      Math.sin(angle * 5 + dist * 0.08) * 1.8 +
      Math.cos(angle * 9 - dist * 0.05) * 1.1;
    const height = -0.35 + Math.pow(slope * 0.06, 1.35) * 2.2 + (slope > 4 ? ridge : 0);
    posAttr.setY(i, height);
  }
  terrainGeo.computeVertexNormals();
  const terrainMat = new THREE.MeshStandardMaterial({
    color: 0x1b232e,
    roughness: 0.94,
    metalness: 0.02,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);
  disposables.push(terrainGeo, terrainMat);

  // 3. 8 Ancient Elemental Stone Pillars with Levitating Crystals
  const pillarCount = 8;
  const pillarColors = [0xf97316, 0x38bdf8, 0xa855f7, 0xeab308, 0x10b981, 0xf97316, 0x38bdf8, 0xa855f7];
  const floatingCrystals: { mesh: THREE.Mesh; baseY: number; phase: number }[] = [];

  const pillarProfile = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(1.05, 0),
    new THREE.Vector2(1.05, 0.45),
    new THREE.Vector2(0.82, 0.65),
    new THREE.Vector2(0.68, 0.8),
    new THREE.Vector2(0.62, 4.2),
    new THREE.Vector2(0.88, 4.55),
    new THREE.Vector2(0.95, 4.95),
    new THREE.Vector2(0, 4.95),
  ];
  const pillarGeo = new THREE.LatheGeometry(pillarProfile, 12);
  const crystalGeo = new THREE.OctahedronGeometry(0.42, 0);
  const crystalRingGeo = new THREE.TorusGeometry(0.68, 0.045, 8, 28);
  disposables.push(pillarGeo, crystalGeo, crystalRingGeo);

  for (let i = 0; i < pillarCount; i++) {
    const angle = (i / pillarCount) * Math.PI * 2 + Math.PI / 8;
    const dist = arenaRadius + 1.25;
    const px = Math.cos(angle) * dist;
    const pz = Math.sin(angle) * dist;

    const pGroup = new THREE.Group();
    pGroup.position.set(px, 0, pz);
    pGroup.rotation.y = -angle;

    const pillarMesh = new THREE.Mesh(pillarGeo, materials.stoneTrimMat);
    pillarMesh.castShadow = true;
    pillarMesh.receiveShadow = true;
    pGroup.add(pillarMesh);

    const accentHex = pillarColors[i % pillarColors.length];
    const crystalMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 1.4,
      roughness: 0.15,
      metalness: 0.3,
    });
    const crystal = new THREE.Mesh(crystalGeo, crystalMat);
    crystal.position.y = 5.85;
    crystal.scale.set(0.85, 1.45, 0.85);
    pGroup.add(crystal);

    const ring = new THREE.Mesh(crystalRingGeo, materials.armorGoldMat);
    ring.position.y = 5.85;
    ring.rotation.x = Math.PI / 3;
    pGroup.add(ring);

    disposables.push(crystalMat);
    floatingCrystals.push({ mesh: crystal, baseY: 5.85, phase: i * 0.8 });
    group.add(pGroup);
  }

  // 4. Perimeter Craggy Boulders & Stylized Cypress Trees (InstancedMesh)
  const rockGeo = new THREE.DodecahedronGeometry(1, 1);
  // Slightly flatten & roughen rock vertices deterministically
  const rPos = rockGeo.attributes.position;
  for (let i = 0; i < rPos.count; i++) {
    const vx = rPos.getX(i);
    const vy = rPos.getY(i);
    const vz = rPos.getZ(i);
    const n = 1 + 0.16 * Math.sin(vx * 3.1 + vy * 2.7 + vz * 4.2);
    rPos.setXYZ(i, vx * n, vy * 0.72 * n, vz * n);
  }
  rockGeo.computeVertexNormals();
  const rockCount = 46;
  const rockInst = new THREE.InstancedMesh(rockGeo, materials.cliffRockMat, rockCount);
  rockInst.castShadow = false;
  rockInst.receiveShadow = true;

  const dummyObj = new THREE.Object3D();
  const tintColor = new THREE.Color();
  for (let i = 0; i < rockCount; i++) {
    const ang = (i / rockCount) * Math.PI * 2 + Math.sin(i * 1.7) * 0.12;
    const rad = arenaRadius + 4.5 + (i % 5) * 4.2;
    dummyObj.position.set(
      Math.cos(ang) * rad,
      0.3 + (i % 3) * 0.45,
      Math.sin(ang) * rad,
    );
    const s = 1.6 + (i % 4) * 1.15;
    dummyObj.scale.set(s * 1.3, s * (0.8 + (i % 3) * 0.35), s);
    dummyObj.rotation.set((i % 5) * 0.2, ang + i, (i % 3) * 0.15);
    dummyObj.updateMatrix();
    rockInst.setMatrixAt(i, dummyObj.matrix);

    const shade = 0.82 + ((i * 37) % 100) / 300;
    tintColor.setRGB(shade, shade * 1.02, shade * 1.08);
    rockInst.setColorAt(i, tintColor);
  }
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  group.add(rockInst);
  disposables.push(rockGeo);

  // Instanced stylized pine/cypress trees around outer ridge
  const treeCount = 60;
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 2.2, 7);
  trunkGeo.translate(0, 1.1, 0);
  const foliageGeo = new THREE.ConeGeometry(1.55, 5.4, 8);
  foliageGeo.translate(0, 4.3, 0);

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b2a20, roughness: 0.9 });
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0x1e3a34, roughness: 0.85 });

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const foliageInst = new THREE.InstancedMesh(foliageGeo, foliageMat, treeCount);
  foliageInst.castShadow = true;

  for (let i = 0; i < treeCount; i++) {
    const ang = (i / treeCount) * Math.PI * 2 + (i % 3) * 0.07;
    const rad = arenaRadius + 10 + (i % 6) * 4.8;
    const yBase = 0.2 + (i % 4) * 0.6;
    const s = 0.85 + ((i * 19) % 100) / 220;

    dummyObj.position.set(Math.cos(ang) * rad, yBase, Math.sin(ang) * rad);
    dummyObj.rotation.set(0, i * 1.1, 0);
    dummyObj.scale.set(s, s * (0.9 + (i % 3) * 0.14), s);
    dummyObj.updateMatrix();
    trunkInst.setMatrixAt(i, dummyObj.matrix);
    foliageInst.setMatrixAt(i, dummyObj.matrix);

    const gTint = 0.85 + ((i * 29) % 100) / 250;
    tintColor.setRGB(gTint * 0.85, gTint * 1.1, gTint);
    foliageInst.setColorAt(i, tintColor);
  }
  trunkInst.instanceMatrix.needsUpdate = true;
  foliageInst.instanceMatrix.needsUpdate = true;
  if (foliageInst.instanceColor) foliageInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  foliageInst.computeBoundingSphere();

  group.add(trunkInst, foliageInst);
  disposables.push(trunkGeo, foliageGeo, trunkMat, foliageMat);

  return {
    group,
    arenaRadius,
    setEclipseFactor: (amount: number) => {
      skyMat.uniforms.uEclipse.value = THREE.MathUtils.clamp(amount, 0, 1);
    },
    update: (elapsed: number) => {
      skyMat.uniforms.uTime.value = elapsed;
      for (const c of floatingCrystals) {
        c.mesh.position.y = c.baseY + Math.sin(elapsed * 1.8 + c.phase) * 0.22;
        c.mesh.rotation.y = elapsed * 0.9 + c.phase;
      }
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
