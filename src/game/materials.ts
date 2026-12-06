import * as THREE from 'three';

export interface GameMaterialLibrary {
  floorMat: THREE.MeshStandardMaterial;
  stoneTrimMat: THREE.MeshStandardMaterial;
  cliffRockMat: THREE.MeshStandardMaterial;
  skinMat: THREE.MeshPhysicalMaterial;
  hairMat: THREE.MeshStandardMaterial;
  tunicMat: THREE.MeshPhysicalMaterial;
  capeMat: THREE.MeshPhysicalMaterial;
  leatherMat: THREE.MeshStandardMaterial;
  armorSteelMat: THREE.MeshPhysicalMaterial;
  armorGoldMat: THREE.MeshPhysicalMaterial;
  dummyBurlapMat: THREE.MeshStandardMaterial;
  dummyTargetMat: THREE.MeshStandardMaterial;
  dummyWoodMat: THREE.MeshStandardMaterial;
  dummyIronMat: THREE.MeshStandardMaterial;
  particleGlowTex: THREE.CanvasTexture;
  ringTex: THREE.CanvasTexture;
  dispose: () => void;
}

function createArenaStoneTextures(maxAniso: number) {
  const size = 1024;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Base slate stone
  ctx.fillStyle = '#252b38';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;

  // Stone grain speckles
  for (let i = 0; i < 16000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = Math.random() * 3 + 0.5;
    const shade = 28 + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgba(${shade}, ${shade + 4}, ${shade + 12}, 0.35)`;
    ctx.fillRect(x, y, r, r);

    const bShade = 105 + Math.floor(Math.random() * 45);
    bCtx.fillStyle = `rgba(${bShade}, ${bShade}, ${bShade}, 0.25)`;
    bCtx.fillRect(x, y, r, r);
  }

  // Concentric stone slab seams
  const rings = [110, 210, 320, 430, 495];
  rings.forEach((radius, idx) => {
    ctx.strokeStyle = 'rgba(12, 15, 22, 0.78)';
    ctx.lineWidth = idx === 4 ? 7 : 4;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();

    bCtx.strokeStyle = '#202020';
    bCtx.lineWidth = idx === 4 ? 8 : 5;
    bCtx.beginPath();
    bCtx.arc(cx, cy, radius, 0, Math.PI * 2);
    bCtx.stroke();

    // Radial stone block cuts
    const segments = 12 + idx * 8;
    const prevR = idx === 0 ? 36 : rings[idx - 1];
    for (let s = 0; s < segments; s++) {
      const ang = (s / segments) * Math.PI * 2 + idx * 0.21;
      const x1 = cx + Math.cos(ang) * prevR;
      const y1 = cy + Math.sin(ang) * prevR;
      const x2 = cx + Math.cos(ang) * radius;
      const y2 = cy + Math.sin(ang) * radius;

      ctx.strokeStyle = 'rgba(13, 16, 24, 0.65)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      bCtx.strokeStyle = '#2c2c2c';
      bCtx.lineWidth = 4;
      bCtx.beginPath();
      bCtx.moveTo(x1, y1);
      bCtx.lineTo(x2, y2);
      bCtx.stroke();
    }
  });

  // Subtle bronze/gold inlaid sanctuary circle
  ctx.strokeStyle = 'rgba(212, 168, 83, 0.42)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 214, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(212, 168, 83, 0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 324, 0, Math.PI * 2);
  ctx.stroke();

  // Compass ticks
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    ctx.strokeStyle = i % 6 === 0 ? 'rgba(235, 190, 96, 0.55)' : 'rgba(212, 168, 83, 0.25)';
    ctx.lineWidth = i % 6 === 0 ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 195, cy + Math.sin(a) * 195);
    ctx.lineTo(cx + Math.cos(a) * 212, cy + Math.sin(a) * 212);
    ctx.stroke();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = maxAniso;
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

function createFabricTexture(baseHex: string, weaveHex: string, maxAniso: number) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = weaveHex;
  ctx.lineWidth = 1;
  for (let i = 0; i < size; i += 4) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.anisotropy = maxAniso;
  return tex;
}

function createDummyTargetTexture(maxAniso: number) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Warm burlap weave background
  ctx.fillStyle = '#a48358';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 4000; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(72,52,28,0.22)' : 'rgba(220,196,155,0.16)';
    ctx.fillRect(Math.random() * size, Math.random() * size, 3, 2);
  }

  // Painted bullseye on the front (+Z maps around x = 0.5 * size)
  const cx = size * 0.5;
  const cy = size * 0.5;

  const drawRing = (r: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  };

  drawRing(112, '#2d231a');
  drawRing(98, '#d9d0c1');
  drawRing(72, '#992222');
  drawRing(44, '#e5dccb');
  drawRing(20, '#b91c1c');

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createWoodTexture(maxAniso: number) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#5c3c24';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 3) {
    const tone = 65 + Math.floor(Math.sin(y * 0.14) * 18 + Math.random() * 14);
    ctx.fillStyle = `rgb(${tone + 18}, ${Math.floor(tone * 0.72)}, ${Math.floor(tone * 0.42)})`;
    ctx.fillRect(0, y, size, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function createGlowSpriteTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.85)');
  grad.addColorStop(0.6, 'rgba(255,255,255,0.22)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRingTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  ctx.clearRect(0, 0, size, size);
  const grad = ctx.createRadialGradient(c, c, c * 0.45, c, c, c * 0.98);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.18)');
  grad.addColorStop(0.82, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.92, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(c, c, c, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGameMaterialLibrary(renderer: THREE.WebGLRenderer): GameMaterialLibrary {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const arenaTex = createArenaStoneTextures(maxAniso);
  const tunicTex = createFabricTexture('#1e293b', 'rgba(148, 163, 184, 0.14)', maxAniso);
  const capeTex = createFabricTexture('#7c1d26', 'rgba(251, 191, 36, 0.12)', maxAniso);
  const burlapTex = createFabricTexture('#9e7c52', 'rgba(54, 38, 18, 0.25)', maxAniso);
  const targetTex = createDummyTargetTexture(maxAniso);
  const woodTex = createWoodTexture(maxAniso);
  const particleGlowTex = createGlowSpriteTexture();
  const ringTex = createRingTexture();

  const floorMat = new THREE.MeshStandardMaterial({
    map: arenaTex.map,
    bumpMap: arenaTex.bumpMap,
    bumpScale: 0.04,
    roughness: 0.72,
    metalness: 0.12,
  });

  const stoneTrimMat = new THREE.MeshStandardMaterial({
    color: 0x3b4252,
    roughness: 0.78,
    metalness: 0.08,
  });

  const cliffRockMat = new THREE.MeshStandardMaterial({
    color: 0x262c3a,
    roughness: 0.9,
    metalness: 0.04,
  });

  // Realistic human skin with subtle sheen
  const skinMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9a78b,
    roughness: 0.54,
    metalness: 0.0,
    sheen: 0.24,
    sheenRoughness: 0.6,
    sheenColor: new THREE.Color(0xffbfa3),
    clearcoat: 0.06,
    clearcoatRoughness: 0.5,
  });

  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x1b1924,
    roughness: 0.42,
    metalness: 0.15,
  });

  const tunicMat = new THREE.MeshPhysicalMaterial({
    map: tunicTex,
    roughness: 0.78,
    metalness: 0.05,
    sheen: 0.65,
    sheenRoughness: 0.7,
    sheenColor: new THREE.Color(0x64748b),
  });

  const capeMat = new THREE.MeshPhysicalMaterial({
    map: capeTex,
    roughness: 0.68,
    metalness: 0.06,
    sheen: 0.85,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color(0xf43f5e),
    side: THREE.DoubleSide,
  });

  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x3a261c,
    roughness: 0.58,
    metalness: 0.08,
  });

  const armorSteelMat = new THREE.MeshPhysicalMaterial({
    color: 0x94a3b8,
    metalness: 0.88,
    roughness: 0.24,
    anisotropy: 0.75,
    clearcoat: 0.2,
  });

  const armorGoldMat = new THREE.MeshPhysicalMaterial({
    color: 0xd4a84f,
    metalness: 0.92,
    roughness: 0.22,
    anisotropy: 0.8,
  });

  const dummyBurlapMat = new THREE.MeshStandardMaterial({
    map: burlapTex,
    roughness: 0.88,
    metalness: 0.02,
  });

  const dummyTargetMat = new THREE.MeshStandardMaterial({
    map: targetTex,
    roughness: 0.82,
    metalness: 0.04,
  });

  const dummyWoodMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    roughness: 0.75,
    metalness: 0.05,
  });

  const dummyIronMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.36,
    metalness: 0.84,
  });

  const allMaterials = [
    floorMat,
    stoneTrimMat,
    cliffRockMat,
    skinMat,
    hairMat,
    tunicMat,
    capeMat,
    leatherMat,
    armorSteelMat,
    armorGoldMat,
    dummyBurlapMat,
    dummyTargetMat,
    dummyWoodMat,
    dummyIronMat,
  ];

  const allTextures = [
    arenaTex.map,
    arenaTex.bumpMap,
    tunicTex,
    capeTex,
    burlapTex,
    targetTex,
    woodTex,
    particleGlowTex,
    ringTex,
  ];

  return {
    floorMat,
    stoneTrimMat,
    cliffRockMat,
    skinMat,
    hairMat,
    tunicMat,
    capeMat,
    leatherMat,
    armorSteelMat,
    armorGoldMat,
    dummyBurlapMat,
    dummyTargetMat,
    dummyWoodMat,
    dummyIronMat,
    particleGlowTex,
    ringTex,
    dispose: () => {
      allMaterials.forEach((m) => m.dispose());
      allTextures.forEach((t) => t.dispose());
    },
  };
}
