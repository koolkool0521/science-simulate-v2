import * as THREE from 'three';

/** Authoritative lab tabletop surface Y coordinate (meters) */
export const TABLE_TOP_Y = 0.0;

let cachedToonGradient: THREE.DataTexture | null = null;
const toonMatCache = new Map<string, THREE.MeshPhysicalMaterial>();
const outlineMatCache = new Map<number, THREE.MeshBasicMaterial>();
const canvasTexCache = new Map<string, THREE.CanvasTexture>();

/**
 * 3-step stylized cel-shading gradient map (DataTexture + NearestFilter)
 * Gives crisp cartoon lighting bands without noisy realism artifacts.
 */
export function getThreeStepToonGradientMap(): THREE.DataTexture {
  if (cachedToonGradient) return cachedToonGradient;
  // 3 luminance stops: deep shadow, mid tone, clean highlight
  const data = new Uint8Array([
    108, 108, 108, 255,
    190, 190, 190, 255,
    255, 255, 255, 255
  ]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedToonGradient = tex;
  return tex;
}

/**
 * High-Craft Stylized Studio PBR Material factory (Nintendo/Pixar-inspired clean classroom look).
 * Uses MeshPhysicalMaterial with soft clearcoat & studio environment reflections for crisp depth.
 */
export function createToonMaterial(
  colorHex: number,
  opts?: {
    map?: THREE.Texture | null;
    emissive?: number;
    emissiveIntensity?: number;
    transparent?: boolean;
    opacity?: number;
    side?: THREE.Side;
    unique?: boolean;
    roughness?: number;
    metalness?: number;
    clearcoat?: number;
  }
): THREE.MeshPhysicalMaterial {
  const key = `${colorHex}_${opts?.map?.uuid ?? 'nomap'}_${opts?.emissive ?? 0}_${opts?.opacity ?? 1}_${opts?.side ?? THREE.FrontSide}_${opts?.roughness ?? 0.42}_${opts?.metalness ?? 0.04}`;
  if (!opts?.unique && toonMatCache.has(key)) {
    return toonMatCache.get(key)!;
  }
  const mat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    map: opts?.map ?? null,
    roughness: opts?.roughness ?? 0.42,
    metalness: opts?.metalness ?? 0.04,
    clearcoat: opts?.clearcoat ?? 0.16,
    clearcoatRoughness: 0.35,
    envMapIntensity: 1.15,
    emissive: opts?.emissive !== undefined ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: opts?.emissiveIntensity ?? 0,
    transparent: opts?.transparent ?? false,
    opacity: opts?.opacity ?? 1,
    side: opts?.side ?? THREE.FrontSide
  });
  if (!opts?.unique) {
    toonMatCache.set(key, mat);
  }
  return mat;
}

/**
 * Physical borosilicate glass material for transparent laboratory glassware, prisms & lenses.
 * Preserves authentic refraction (ior 1.5), high transmission, low roughness.
 */
export function createPhysicalGlassMaterial(opts?: {
  color?: number;
  transmission?: number;
  ior?: number;
  roughness?: number;
  thickness?: number;
  opacity?: number;
  map?: THREE.Texture | null;
}): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: opts?.color ?? 0xf2faff,
    transmission: opts?.transmission ?? 0.9,
    ior: opts?.ior ?? 1.5,
    roughness: opts?.roughness ?? 0.05,
    metalness: 0.0,
    thickness: opts?.thickness ?? 0.018,
    transparent: true,
    opacity: opts?.opacity ?? 0.96,
    reflectivity: 0.9,
    envMapIntensity: 1.15,
    clearcoat: 0.65,
    clearcoatRoughness: 0.06,
    depthWrite: false,
    side: THREE.DoubleSide,
    map: opts?.map ?? null
  });
}

function getOutlineMaterial(colorHex = 0x263238): THREE.MeshBasicMaterial {
  if (outlineMatCache.has(colorHex)) return outlineMatCache.get(colorHex)!;
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    side: THREE.BackSide
  });
  outlineMatCache.set(colorHex, mat);
  return mat;
}

/**
 * Inverted-Hull cartoon outline helper for stylized opaque laboratory apparatus.
 * Automatically skips transparent glass, outlines, and already-outlined meshes.
 */
export function addToonOutline(root: THREE.Object3D, thicknessScale = 1.035, colorHex = 0x263238): void {
  const outlineMat = getOutlineMaterial(colorHex);
  const targets: THREE.Mesh[] = [];
  root.traverse((ch) => {
    const mesh = ch as THREE.Mesh;
    if (!mesh.isMesh || mesh.userData.isOutline || mesh.userData.noOutline) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const isTransparent = mats.some(
      (m) => m && (m.transparent || (m as THREE.MeshPhysicalMaterial).transmission > 0.1)
    );
    if (isTransparent) return;
    targets.push(mesh);
  });

  for (const mesh of targets) {
    if (mesh.children.some((c) => c.userData.isOutline)) continue;
    const hull = new THREE.Mesh(mesh.geometry, outlineMat);
    hull.name = `${mesh.name || 'mesh'}_outline`;
    hull.userData.isOutline = true;
    hull.scale.setScalar(thicknessScale);
    hull.castShadow = false;
    hull.receiveShadow = false;
    mesh.add(hull);
  }
}

/**
 * Crisp CanvasTexture graduation ticks wrapped on LatheGeometry beakers / flasks / cylinders!
 */
export function makeGlassGraduationTexture(
  maxMl: number,
  stepMl: number,
  titleLabel?: string
): THREE.CanvasTexture {
  const key = `grad_${maxMl}_${stepMl}_${titleLabel ?? ''}`;
  if (canvasTexCache.has(key)) return canvasTexCache.get(key)!;

  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);

  // Subtle white translucent calibration ticks & mL numbers on front strip (u in 0.35..0.65)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.lineWidth = 4;

  const cx = 256;
  const topY = 92;
  const botY = 440;
  const count = Math.max(2, Math.round(maxMl / stepMl));

  // Vertical backbone line
  ctx.beginPath();
  ctx.moveTo(cx - 30, topY);
  ctx.lineTo(cx - 30, botY);
  ctx.stroke();

  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  for (let i = 1; i <= count; i++) {
    const ml = i * stepMl;
    const y = botY - ((i / count) * (botY - topY));
    const isMajor = i % 2 === 0 || count <= 5;
    ctx.lineWidth = isMajor ? 4 : 2.5;
    ctx.beginPath();
    ctx.moveTo(cx - 30, y);
    ctx.lineTo(cx - 30 + (isMajor ? 34 : 18), y);
    ctx.stroke();

    if (isMajor) {
      ctx.fillText(`${ml} mL`, cx + 10, y);
    }
  }

  if (titleLabel) {
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(232, 247, 255, 0.92)';
    ctx.fillText(titleLabel, cx, 52);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  canvasTexCache.set(key, tex);
  return tex;
}

/**
 * Crisp N (Red) / S (Blue) magnet label CanvasTexture.
 */
export function makeMagnetLabelTexture(pole: 'N' | 'S'): THREE.CanvasTexture {
  const key = `mag_pole_${pole}`;
  if (canvasTexCache.has(key)) return canvasTexCache.get(key)!;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = pole === 'N' ? '#e03131' : '#1971c2';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 236, 236);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 132px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(pole, 128, 134);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  canvasTexCache.set(key, tex);
  return tex;
}

/**
 * Crisp Celsius graduation CanvasTexture for procedural alcohol thermometer backing plate.
 */
export function makeThermometerScaleTexture(): THREE.CanvasTexture {
  const key = 'thermo_scale_v1';
  if (canvasTexCache.has(key)) return canvasTexCache.get(key)!;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fffdf7';
  ctx.fillRect(0, 0, 128, 512);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 124, 508);

  ctx.fillStyle = '#1e293b';
  ctx.strokeStyle = '#1e293b';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText('℃', 112, 26);

  for (let deg = 0; deg <= 100; deg += 5) {
    const y = 445 - (deg / 100) * 380;
    const major = deg % 20 === 0;
    ctx.lineWidth = major ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(14, y);
    ctx.lineTo(major ? 44 : 30, y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(84, y);
    ctx.lineTo(major ? 114 : 98, y);
    ctx.stroke();
    if (major) {
      ctx.fillText(`${deg}`, 118, y - 10);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  canvasTexCache.set(key, tex);
  return tex;
}

/**
 * Spring scale (용수철저울) Newton graduation CanvasTexture (0 ~ 10 N).
 */
export function makeSpringScaleTexture(): THREE.CanvasTexture {
  const key = 'spring_scale_n';
  if (canvasTexCache.has(key)) return canvasTexCache.get(key)!;
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff9db';
  ctx.fillRect(0, 0, 160, 512);
  ctx.fillStyle = '#1e293b';
  ctx.strokeStyle = '#1e293b';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('용수철저울 (N)', 80, 34);
  ctx.textAlign = 'left';
  ctx.font = 'bold 20px system-ui, sans-serif';
  for (let n = 0; n <= 10; n++) {
    const y = 76 + n * 38;
    ctx.lineWidth = n % 2 === 0 ? 3.5 : 2;
    ctx.beginPath();
    ctx.moveTo(22, y);
    ctx.lineTo(n % 2 === 0 ? 64 : 46, y);
    ctx.stroke();
    if (n % 2 === 0) ctx.fillText(`${n} N`, 74, y + 6);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  canvasTexCache.set(key, tex);
  return tex;
}

/**
 * Stylized Korean elementary science chalkboard CanvasTexture (fallback / overlay accent).
 */
export function makeStylizedChalkboardTexture(): THREE.CanvasTexture {
  const key = 'stylized_chalkboard_ko';
  if (canvasTexCache.has(key)) return canvasTexCache.get(key)!;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1f4d3a';
  ctx.fillRect(0, 0, 1024, 512);

  // Soft chalk dust haze
  const grad = ctx.createRadialGradient(512, 256, 40, 512, 256, 480);
  grad.addColorStop(0, 'rgba(255,255,255,0.06)');
  grad.addColorStop(1, 'rgba(0,0,0,0.16)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  ctx.fillStyle = '#fff9db';
  ctx.font = 'bold 54px "Jua", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('초등 3~6학년 신나는 과학 탐구실', 512, 88);

  ctx.strokeStyle = 'rgba(255,249,219,0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(120, 120);
  ctx.lineTo(904, 120);
  ctx.stroke();

  ctx.font = 'bold 28px "Gowun Dodum", system-ui, sans-serif';
  ctx.fillStyle = '#d3f9d8';
  ctx.fillText('1. 안전 수칙 지키기 (보안경 착용)   ·   2. 변인 통제하며 관찰하기   ·   3. 근거를 적어 기록하기', 512, 174);

  // Cute chalk beaker & magnet icons
  ctx.strokeStyle = '#a5d8ff';
  ctx.lineWidth = 5;
  ctx.strokeRect(140, 250, 90, 130);
  ctx.fillStyle = 'rgba(116,192,252,0.3)';
  ctx.fillRect(144, 320, 82, 56);
  ctx.fillStyle = '#e7f5ff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('물질 변화', 185, 420);

  ctx.strokeStyle = '#ffc9c9';
  ctx.beginPath();
  ctx.arc(820, 315, 58, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffe3e3';
  ctx.fillText('생명 · 지구 · 물리', 820, 420);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  canvasTexCache.set(key, tex);
  return tex;
}

/**
 * High-Detail Procedural PBR Texture Set for the Chemical-Resistant Epoxy Lab Bench Top.
 * Generates matched Color + Roughness + Bump maps (512x512) with mineral speckles & micro-grain.
 */
export function getEpoxyBenchPbrMaps(): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const key = 'pbr_epoxy_bench_v1';
  const existingMap = canvasTexCache.get(`${key}_col`);
  const existingRough = canvasTexCache.get(`${key}_rgh`);
  const existingBump = canvasTexCache.get(`${key}_bmp`);
  if (existingMap && existingRough && existingBump) {
    return { map: existingMap, roughnessMap: existingRough, bumpMap: existingBump };
  }

  const size = 512;
  const colCv = document.createElement('canvas');
  const rghCv = document.createElement('canvas');
  const bmpCv = document.createElement('canvas');
  colCv.width = rghCv.width = bmpCv.width = size;
  colCv.height = rghCv.height = bmpCv.height = size;

  const cCtx = colCv.getContext('2d')!;
  const rCtx = rghCv.getContext('2d')!;
  const bCtx = bmpCv.getContext('2d')!;

  cCtx.fillStyle = '#243440';
  cCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#686868';
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 4200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.6 + rand() * 1.8;
    const bright = rand() > 0.45;
    cCtx.fillStyle = bright ? 'rgba(130, 165, 190, 0.08)' : 'rgba(12, 20, 28, 0.14)';
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();

    const rv = Math.floor(82 + rand() * 55);
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.fillRect(x, y, r * 2, r * 2);

    const bv = Math.floor(110 + rand() * 38);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(x, y, r * 1.6, r * 1.6);
  }

  rCtx.strokeStyle = 'rgba(175, 175, 175, 0.18)';
  bCtx.strokeStyle = 'rgba(95, 95, 95, 0.22)';
  for (let i = 0; i < 90; i++) {
    const x0 = rand() * size;
    const y0 = rand() * size;
    const len = 18 + rand() * 65;
    const ang = rand() * Math.PI * 2;
    rCtx.lineWidth = 0.8;
    rCtx.beginPath();
    rCtx.moveTo(x0, y0);
    rCtx.lineTo(x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len);
    rCtx.stroke();

    bCtx.lineWidth = 0.8;
    bCtx.beginPath();
    bCtx.moveTo(x0, y0);
    bCtx.lineTo(x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len);
    bCtx.stroke();
  }

  const setup = (cv: HTMLCanvasElement, srgb: boolean) => {
    const tex = new THREE.CanvasTexture(cv);
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 1.5);
    return tex;
  };

  const map = setup(colCv, true);
  const roughnessMap = setup(rghCv, false);
  const bumpMap = setup(bmpCv, false);
  canvasTexCache.set(`${key}_col`, map);
  canvasTexCache.set(`${key}_rgh`, roughnessMap);
  canvasTexCache.set(`${key}_bmp`, bumpMap);
  return { map, roughnessMap, bumpMap };
}

/**
 * High-Detail Procedural Brushed Stainless Steel PBR Maps (for rails, stands, faucets).
 */
export function getBrushedMetalPbrMaps(): {
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const key = 'pbr_brushed_metal_v1';
  const r0 = canvasTexCache.get(`${key}_rgh`);
  const b0 = canvasTexCache.get(`${key}_bmp`);
  if (r0 && b0) return { roughnessMap: r0, bumpMap: b0 };

  const w = 256;
  const h = 256;
  const rCv = document.createElement('canvas');
  const bCv = document.createElement('canvas');
  rCv.width = bCv.width = w;
  rCv.height = bCv.height = h;
  const rCtx = rCv.getContext('2d')!;
  const bCtx = bCv.getContext('2d')!;
  rCtx.fillStyle = '#555555';
  rCtx.fillRect(0, 0, w, h);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  for (let y = 0; y < h; y += 2) {
    const v = 64 + ((y * 37) % 44);
    rCtx.fillStyle = `rgb(${v},${v},${v})`;
    rCtx.fillRect(0, y, w, 1);
    const bv = 112 + ((y * 53) % 34);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(0, y, w, 1);
  }

  const roughnessMap = new THREE.CanvasTexture(rCv);
  const bumpMap = new THREE.CanvasTexture(bCv);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  canvasTexCache.set(`${key}_rgh`, roughnessMap);
  canvasTexCache.set(`${key}_bmp`, bumpMap);
  return { roughnessMap, bumpMap };
}
