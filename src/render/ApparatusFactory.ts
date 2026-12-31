import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { getContentsMass_g, kelvinToCelsius } from '../core/physics.ts';
import type { LabObject } from '../core/types.ts';
import { addToonOutline, createPhysicalGlassMaterial, createToonMaterial } from './ToonMaterials.ts';

const sharedGltfLoader = new GLTFLoader();

function loadScultaModel(
  parent: THREE.Group,
  url: string,
  scale: number,
  fallback?: THREE.Object3D,
  onLoaded?: (root: THREE.Group) => void,
  yawRad = 0
): void {
  sharedGltfLoader.load(
    url,
    (gltf) => {
      const m = gltf.scene;
      // Sculta exports glTF 2.0 standard Y-up meters (min.y === 0) — keep upright!
      m.rotation.set(0, yawRad, 0);
      m.scale.setScalar(scale);
      m.traverse((ch) => {
        if ((ch as THREE.Mesh).isMesh) {
          const mesh = ch as THREE.Mesh;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          const nextMats = mats.map((mat) => {
            if (!mat) return mat;
            const std = mat as THREE.MeshStandardMaterial;
            if (mat.transparent || (std.name && /glass|clear|lens|globe/i.test(std.name))) {
              const glass = createPhysicalGlassMaterial({
                color: std.color ? std.color.getHex() : 0xf0faff,
                transmission: 0.88,
                ior: 1.5,
                roughness: 0.05
              });
              glass.name = std.name;
              return glass;
            }
            const toon = createToonMaterial(std.color ? std.color.getHex() : 0xdbe4ea, {
              map: std.map ?? null,
              unique: Boolean(std.name && /rubber|bulb/i.test(std.name))
            });
            toon.name = std.name;
            return toon;
          });
          mesh.material = Array.isArray(mesh.material) ? nextMats : nextMats[0];
        }
      });
      addToonOutline(m, 1.028, 0x263238);
      if (fallback) fallback.visible = false;
      parent.add(m);
      onLoaded?.(m);
    },
    undefined,
    () => {}
  );
}

export interface ApparatusVisual {
  group: THREE.Group;
  update: (obj: LabObject, elapsed_s: number, lowSpec: boolean) => void;
  dispose: () => void;
}

function makeCanvasLabelTexture(
  lines: string[],
  bg = '#0f2730',
  fg = '#7fffe2',
  width = 256,
  height = 128
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#2d5c68';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, width - 8, height - 8);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((line, idx) => {
    ctx.font = idx === 0 ? 'bold 34px system-ui, sans-serif' : '22px system-ui, sans-serif';
    const y = (height / (lines.length + 1)) * (idx + 1);
    ctx.fillText(line, width / 2, y);
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeColorChartTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 512, 320);
  ctx.strokeStyle = '#1f4e5f';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 500, 308);

  ctx.fillStyle = '#102e38';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('자주색 양배추 지시약 기준 색표', 24, 42);

  const bands = [
    { label: '산성 (붉은 계열)', color: '#d94862', pattern: 'stripe', x: 24 },
    { label: '중성 (보라색)', color: '#7b4ba6', pattern: 'dots', x: 184 },
    { label: '염기성 (청록 계열)', color: '#1c9a8e', pattern: 'cross', x: 344 }
  ];

  for (const b of bands) {
    ctx.fillStyle = b.color;
    ctx.fillRect(b.x, 70, 144, 150);
    // Colorblind-safe overlay pattern
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 3;
    if (b.pattern === 'stripe') {
      for (let i = -140; i < 160; i += 22) {
        ctx.beginPath();
        ctx.moveTo(b.x + Math.max(0, i), 70 + Math.max(0, -i));
        ctx.lineTo(b.x + Math.min(144, i + 150), 70 + Math.min(150, 150 - Math.max(0, i + 150 - 144)));
        ctx.stroke();
      }
    } else if (b.pattern === 'dots') {
      for (let gx = 20; gx < 140; gx += 28) {
        for (let gy = 20; gy < 145; gy += 28) {
          ctx.beginPath();
          ctx.arc(b.x + gx, 70 + gy, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else {
      for (let gx = 20; gx < 140; gx += 26) {
        ctx.beginPath();
        ctx.moveTo(b.x + gx, 74);
        ctx.lineTo(b.x + gx, 216);
        ctx.stroke();
      }
      for (let gy = 20; gy < 145; gy += 26) {
        ctx.beginPath();
        ctx.moveTo(b.x + 4, 70 + gy);
        ctx.lineTo(b.x + 140, 70 + gy);
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#102e38';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText(b.label, b.x, 246);
  }

  ctx.fillStyle = '#476b73';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('※ 실제 색은 용액의 농도와 시료 종류에 따라 달라질 수 있습니다.', 24, 290);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function getLiquidHex(obj: LabObject): number {
  if (obj.meta.chemicalVisual === 'toxic_gas_hazard') return 0x9ccc38;
  if (obj.meta.chemicalVisual === 'iodine_blue_black') return 0x1a235a;
  if (obj.meta.chemicalVisual === 'limewater_milky') return 0xeef3f0;
  if (obj.meta.chemicalVisual === 'copper_blue') return 0x1e88e5;

  const ind = obj.meta.indicatorColor;
  if (ind && ind.family !== 'none') {
    return new THREE.Color(ind.hex).getHex();
  }
  const hasIndPure = obj.contents.some((c) => c.speciesId === 'RED_CABBAGE_IND' && c.mass_g > 0.1);
  if (hasIndPure) return 0x7b4ba6;
  const hasIodine = obj.contents.some((c) => c.speciesId === 'IODINE_SOL' && c.mass_g > 0.05);
  if (hasIodine) return 0xb86f28;
  const hasBleach = obj.contents.some((c) => c.speciesId === 'BLEACH_SIM' && c.mass_g > 0.1);
  if (hasBleach) return 0xe8f5c8;
  const hasVinegar = obj.contents.some((c) => c.speciesId === 'VINEGAR_SIM' && c.mass_g > 0.1);
  if (hasVinegar) return 0xf2e8c9;
  const hasSoap = obj.contents.some((c) => c.speciesId === 'SOAP_SIM' && c.mass_g > 0.1);
  if (hasSoap) return 0xdff2f6;
  return 0x7ccce5;
}

export function createApparatusVisual(obj: LabObject): ApparatusVisual {
  const group = new THREE.Group();
  group.name = obj.id;
  group.userData.objectId = obj.id;
  const disposables: Array<{ dispose: () => void }> = [];

  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Selection highlight ring at base
  const ringGeo = track(new THREE.RingGeometry(0.09, 0.115, 32));
  const ringMat = track(
    new THREE.MeshBasicMaterial({ color: 0x00a896, side: THREE.DoubleSide, transparent: true, opacity: 0 })
  );
  const selectRing = new THREE.Mesh(ringGeo, ringMat);
  selectRing.rotation.x = -Math.PI / 2;
  selectRing.position.y = 0.004;
  selectRing.name = 'selection-ring';
  group.add(selectRing);

  let updateFn: (o: LabObject, t: number, lowSpec: boolean) => void = () => {};

  if (obj.type === 'beaker' || obj.type === 'cup' || obj.type === 'evaporating_dish') {
    const isDish = obj.type === 'evaporating_dish';
    const isCup = obj.type === 'cup';
    const radius = isDish ? 0.095 : isCup ? 0.068 : 0.088;
    const height = isDish ? 0.055 : isCup ? 0.13 : 0.19;

    const glassMat = track(
      new THREE.MeshPhysicalMaterial({
        color: isDish ? 0xf7fafc : 0xeef8ff,
        roughness: isDish ? 0.25 : 0.08,
        metalness: 0.02,
        transparent: !isDish,
        opacity: isDish ? 1.0 : 0.34,
        transmission: isDish ? 0 : 0.45,
        side: THREE.DoubleSide
      })
    );

    const vesselFallback = new THREE.Group();
    const wallGeo = track(new THREE.CylinderGeometry(radius, isDish ? radius * 0.65 : radius * 0.96, height, 28, 1, true));
    const wall = new THREE.Mesh(wallGeo, glassMat);
    wall.position.y = height / 2;
    wall.castShadow = true;
    vesselFallback.add(wall);

    const bottomGeo = track(new THREE.CylinderGeometry(isDish ? radius * 0.65 : radius * 0.96, isDish ? radius * 0.65 : radius * 0.96, 0.008, 28));
    const bottom = new THREE.Mesh(bottomGeo, glassMat);
    bottom.position.y = 0.004;
    bottom.receiveShadow = true;
    vesselFallback.add(bottom);

    const rimGeo = track(new THREE.TorusGeometry(radius, 0.0045, 10, 28));
    const rim = new THREE.Mesh(rimGeo, glassMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = height;
    vesselFallback.add(rim);
    group.add(vesselFallback);

    // Upgrade seamlessly with authentic textbook Sculta 3D CAD .glb!
    const vesselUrl = isDish
      ? '/models/evaporating-dish.glb'
      : isCup
      ? '/models/observation-cup.glb'
      : '/models/beaker-250ml.glb';
    const vesselScale = isDish ? 1.55 : isCup ? 1.45 : 1.65;
    const vesselYaw = isDish ? -Math.PI * 0.25 : isCup ? 0 : -Math.PI * 0.35;
    loadScultaModel(group, vesselUrl, vesselScale, vesselFallback, undefined, vesselYaw);

    // Liquid mesh (sized snugly inside Sculta inner glass walls)
    const innerR = isDish ? 0.074 : isCup ? 0.055 : 0.068;
    const liqGeo = track(new THREE.CylinderGeometry(innerR, innerR * 0.96, 1, 24));
    const liqMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x7ccce5,
        transparent: true,
        opacity: 0.78,
        roughness: 0.18,
        metalness: 0.05
      })
    );
    const liquidMesh = new THREE.Mesh(liqGeo, liqMat);
    liquidMesh.visible = false;
    group.add(liquidMesh);

    // Oil immiscible top layer
    const oilGeo = track(new THREE.CylinderGeometry(innerR, innerR, 1, 24));
    const oilMat = track(
      new THREE.MeshStandardMaterial({ color: 0xf4c842, transparent: true, opacity: 0.84, roughness: 0.15 })
    );
    const oilMesh = new THREE.Mesh(oilGeo, oilMat);
    oilMesh.visible = false;
    group.add(oilMesh);

    // Solid sediment / salt crystals at bottom
    const sedGeo = track(new THREE.CylinderGeometry(innerR * 0.92, innerR * 0.94, 0.018, 20));
    const sedMat = track(new THREE.MeshStandardMaterial({ color: 0xd6b078, roughness: 0.92 }));
    const sedimentMesh = new THREE.Mesh(sedGeo, sedMat);
    sedimentMesh.position.y = 0.015;
    sedimentMesh.visible = false;
    group.add(sedimentMesh);

    // Marble chip mesh (6-1-02)
    const marbleGeo = track(new THREE.DodecahedronGeometry(0.016, 0));
    const marbleMat = track(new THREE.MeshStandardMaterial({ color: 0xe9e6df, roughness: 0.6 }));
    const marbleMesh = new THREE.Mesh(marbleGeo, marbleMat);
    marbleMesh.position.set(0.015, 0.022, 0);
    marbleMesh.visible = false;
    group.add(marbleMesh);

    // Rising gas bubbles (for C01 CO2 or marble bubbling)
    const bubbleGroup = new THREE.Group();
    const bubbleGeo = track(new THREE.SphereGeometry(0.0055, 8, 8));
    const bubbleMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, roughness: 0.1 }));
    const bubbles: THREE.Mesh[] = [];
    for (let i = 0; i < 14; i++) {
      const bm = new THREE.Mesh(bubbleGeo, bubbleMat);
      bm.visible = false;
      bubbleGroup.add(bm);
      bubbles.push(bm);
    }
    group.add(bubbleGroup);

    // Rising hazard gas / steam plume particles above vessel mouth
    const plumeGroup = new THREE.Group();
    const plumeGeo = track(new THREE.SphereGeometry(0.022, 10, 8));
    const plumeMat = track(new THREE.MeshStandardMaterial({ color: 0xb2ff59, transparent: true, opacity: 0.58, roughness: 0.9 }));
    const plumes: THREE.Mesh[] = [];
    for (let i = 0; i < 8; i++) {
      const pm = new THREE.Mesh(plumeGeo, plumeMat);
      pm.visible = false;
      plumeGroup.add(pm);
      plumes.push(pm);
    }
    group.add(plumeGroup);

    // Optional rubber stopper lid when vessel is sealed (for sealed-overheat safety demo!)
    const lidGeo = track(new THREE.CylinderGeometry(radius * 0.98, radius * 0.88, 0.026, 22));
    const lidMat = track(new THREE.MeshStandardMaterial({ color: 0x37474f, roughness: 0.7 }));
    const lidMesh = new THREE.Mesh(lidGeo, lidMat);
    lidMesh.position.y = height + 0.008;
    lidMesh.visible = false;
    group.add(lidMesh);

    // Optional label badge on cup (e.g., 시료 A, 시료 B)
    let badgeMesh: THREE.Mesh | null = null;
    let lastCode = '';
    const badgeGeo = track(new THREE.PlaneGeometry(0.09, 0.045));
    const badgeMat = track(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 }));
    if (isCup) {
      badgeMesh = new THREE.Mesh(badgeGeo, badgeMat);
      badgeMesh.position.set(0, height * 0.56, radius + 0.004);
      group.add(badgeMesh);
    }

    // Floating live liquid rise measurement badge (shown during pouring / filling!)
    const volBadgeGeo = track(new THREE.PlaneGeometry(0.24, 0.068));
    const volBadgeMat = track(
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.96, side: THREE.DoubleSide, depthTest: false })
    );
    const volBadge = new THREE.Mesh(volBadgeGeo, volBadgeMat);
    volBadge.position.set(0, height + 0.085, 0);
    volBadge.visible = false;
    group.add(volBadge);

    let displayedWater_g = -1;
    let displayedOil_g = -1;
    let lastTargetWater_g = -1;
    let lastDelta_mL = 0;
    let badgeShowUntil = 0;
    let lastVolBadgeText = '';
    let prevT = 0;

    updateFn = (o, t, lowSpec) => {
      const dt = prevT > 0 ? Math.min(0.08, Math.max(0.001, t - prevT)) : 0.016;
      prevT = t;

      const waterAndAq = o.contents
        .filter((c) => c.phase === 'liquid' || c.phase === 'aqueous')
        .reduce((s, c) => s + c.mass_g, 0);
      const oilMass = o.contents.filter((c) => c.phase === 'immiscible').reduce((s, c) => s + c.mass_g, 0);
      const sandMass = o.contents.filter((c) => c.speciesId === 'SiO2' && c.phase === 'solid').reduce((s, c) => s + c.mass_g, 0);
      const saltSolidMass = o.contents
        .filter((c) => (c.speciesId === 'NaCl' || c.speciesId === 'C12H22O11') && c.phase === 'solid')
        .reduce((s, c) => s + c.mass_g, 0);

      // Initialize cleanly on first frame, then smoothly interpolate liquid rise/fall (~1.3s pour!)
      if (displayedWater_g < 0) {
        displayedWater_g = waterAndAq;
        displayedOil_g = oilMass;
        lastTargetWater_g = waterAndAq;
      } else {
        if (Math.abs(waterAndAq - lastTargetWater_g) > 0.25) {
          lastDelta_mL = waterAndAq - lastTargetWater_g;
          lastTargetWater_g = waterAndAq;
          badgeShowUntil = t + 2.6;
        }
        const diff = waterAndAq - displayedWater_g;
        const pourSpeed = Math.max(12, Math.abs(diff) * 1.45);
        if (Math.abs(diff) > 0.05) {
          displayedWater_g += Math.sign(diff) * Math.min(Math.abs(diff), pourSpeed * dt);
        } else {
          displayedWater_g = waterAndAq;
        }

        const oilDiff = oilMass - displayedOil_g;
        if (Math.abs(oilDiff) > 0.05) {
          displayedOil_g += Math.sign(oilDiff) * Math.min(Math.abs(oilDiff), Math.max(10, Math.abs(oilDiff) * 1.5) * dt);
        } else {
          displayedOil_g = oilMass;
        }
      }

      const isRising = Math.abs(waterAndAq - displayedWater_g) > 0.15;
      if (isRising || t < badgeShowUntil) {
        volBadge.visible = true;
        const sign = lastDelta_mL >= 0 ? '+' : '';
        const arrow = lastDelta_mL >= 0 ? '↑' : '↓';
        const txt = `${sign}${lastDelta_mL.toFixed(1)}mL ${arrow} (${displayedWater_g.toFixed(1)}mL)`;
        if (txt !== lastVolBadgeText) {
          lastVolBadgeText = txt;
          const oldMap = volBadgeMat.map;
          volBadgeMat.map = track(
            makeCanvasLabelTexture([txt], lastDelta_mL >= 0 ? '#0d47a1' : '#37474f', '#ffffff', 320, 82)
          );
          volBadgeMat.needsUpdate = true;
          oldMap?.dispose();
        }
      } else {
        volBadge.visible = false;
      }

      const cap = Math.max(o.capacity_mL, 50);
      const liqFrac = Math.min(0.88, displayedWater_g / cap);
      const liqH = liqFrac * height;
      if (displayedWater_g > 0.2) {
        liquidMesh.visible = true;
        liquidMesh.scale.set(1, Math.max(0.008, liqH), 1);
        liquidMesh.position.y = 0.009 + Math.max(0.008, liqH) / 2;
        liqMat.color.setHex(getLiquidHex(o));
        liqMat.opacity = o.meta.chemicalVisual === 'limewater_milky' ? 0.93 : 0.78;
      } else {
        liquidMesh.visible = false;
      }

      lidMesh.visible = Boolean(o.meta.isSealed);

      const isToxic = o.meta.chemicalVisual === 'toxic_gas_hazard';
      const isSteam = o.meta.chemicalVisual === 'steam_boil';
      const showPlume = isToxic || isSteam;
      if (isToxic) plumeMat.color.setHex(0xb2ff59);
      else if (isSteam) plumeMat.color.setHex(0xf1f8fb);
      plumes.forEach((p, idx) => {
        if (showPlume && (!lowSpec || idx < 4)) {
          p.visible = true;
          const phase = (t * 0.95 + idx * 0.14) % 1;
          const spread = 0.015 + phase * 0.055;
          p.position.set(
            Math.cos(idx * 2.1 + t * 1.5) * spread,
            height + 0.02 + phase * 0.28,
            Math.sin(idx * 2.1 + t * 1.5) * spread
          );
          p.scale.setScalar(0.6 + phase * 1.4);
        } else {
          p.visible = false;
        }
      });

      if (displayedOil_g > 0.2) {
        const oilH = Math.min(0.28, displayedOil_g / cap) * height;
        oilMesh.visible = true;
        oilMesh.scale.set(1, Math.max(0.008, oilH), 1);
        oilMesh.position.y = 0.009 + liqH + Math.max(0.008, oilH) / 2;
      } else {
        oilMesh.visible = false;
      }

      if (sandMass > 0.1 || saltSolidMass > 0.1) {
        sedimentMesh.visible = true;
        sedMat.color.setHex(sandMass > saltSolidMass ? 0xd2a86e : 0xf6f8fa);
        const thickness = Math.min(1.8, 0.5 + (sandMass + saltSolidMass) * 0.05);
        sedimentMesh.scale.set(1, thickness, 1);
        sedimentMesh.position.y = 0.009 + (0.018 * thickness) / 2;
      } else {
        sedimentMesh.visible = false;
      }

      marbleMesh.visible = Boolean(o.meta.hasMarbleChip);

      const activeBubble =
        (o.meta.bubblingIntensity ?? 0) > 0.05 ||
        (o.meta.lastReactionStatus?.includes('CO₂') && waterAndAq > 1);
      const maxBubbles = lowSpec ? 5 : bubbles.length;
      bubbles.forEach((b, idx) => {
        if (activeBubble && idx < maxBubbles) {
          b.visible = true;
          const phase = (t * 1.4 + idx * 0.23) % 1;
          const ang = idx * 1.7 + t;
          const r = radius * 0.45 * ((idx % 3) * 0.33 + 0.25);
          b.position.set(Math.cos(ang) * r, 0.018 + phase * Math.max(0.05, liqH), Math.sin(ang) * r);
        } else {
          b.visible = false;
        }
      });

      if (badgeMesh && o.meta.displayCode && o.meta.displayCode !== lastCode) {
        lastCode = o.meta.displayCode;
        const oldMap = badgeMat.map;
        badgeMat.map = track(makeCanvasLabelTexture([lastCode], '#ffffff', '#102e38', 180, 90));
        badgeMat.needsUpdate = true;
        oldMap?.dispose();
      }
    };
  } else if (obj.type === 'cart') {
    const fallbackGroup = new THREE.Group();
    const bodyGeo = track(new THREE.BoxGeometry(0.32, 0.055, 0.22));
    const bodyMat = track(new THREE.MeshStandardMaterial({ color: 0xe39652, roughness: 0.35, metalness: 0.25 }));
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 0.065;
    body.castShadow = true;
    body.receiveShadow = true;
    fallbackGroup.add(body);

    const deckGeo = track(new THREE.CylinderGeometry(0.095, 0.095, 0.008, 24));
    const deckMat = track(new THREE.MeshStandardMaterial({ color: 0x344955, roughness: 0.6, metalness: 0.4 }));
    const deck = new THREE.Mesh(deckGeo, deckMat);
    deck.position.y = 0.096;
    fallbackGroup.add(deck);

    const wheelGeo = track(new THREE.CylinderGeometry(0.032, 0.032, 0.022, 18));
    const wheelMat = track(new THREE.MeshStandardMaterial({ color: 0x263238, roughness: 0.7, metalness: 0.3 }));
    const wheelOffsets: Array<[number, number]> = [
      [-0.11, 0.115],
      [0.11, 0.115],
      [-0.11, -0.115],
      [0.11, -0.115]
    ];
    const wheels: THREE.Mesh[] = [];
    for (const [wx, wz] of wheelOffsets) {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.rotation.x = Math.PI / 2;
      w.position.set(wx, 0.032, wz);
      w.castShadow = true;
      fallbackGroup.add(w);
      wheels.push(w);
    }
    group.add(fallbackGroup);

    let scultaWheelGroup: THREE.Object3D[] = [];
    loadScultaModel(group, '/models/dynamics-cart.glb', 1.25, fallbackGroup, (root) => {
      root.traverse((ch) => {
        const nm = ch.name.toLowerCase();
        if (nm.includes('wheel') || nm.includes('hub')) {
          scultaWheelGroup.push(ch);
        }
      });
    });

    let lastDist = 0;
    updateFn = (o) => {
      const dist = (group.userData.visualCartDist_m as number | undefined) ?? (o.meta.position_m ?? 0);
      wheels.forEach((w) => {
        w.rotation.y = -dist / 0.032;
      });
      if (Math.abs(dist - lastDist) > 0.0001) {
        lastDist = dist;
        // Subtle chassis micro-vibration on rolling track
        group.rotation.z = Math.sin(dist * 38) * 0.008;
      } else {
        group.rotation.z *= 0.85;
      }
      scultaWheelGroup.forEach((w) => {
        w.visible = true;
      });
    };
  } else if (obj.type === 'scale') {
    const fallbackBody = new THREE.Group();
    const baseGeo = track(new THREE.BoxGeometry(0.26, 0.055, 0.24));
    const baseMat = track(new THREE.MeshStandardMaterial({ color: 0xf4f7f8, roughness: 0.4, metalness: 0.1 }));
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = 0.028;
    base.castShadow = true;
    base.receiveShadow = true;
    fallbackBody.add(base);

    const panGeo = track(new THREE.CylinderGeometry(0.095, 0.095, 0.01, 28));
    const panMat = track(new THREE.MeshStandardMaterial({ color: 0xcfd8dc, roughness: 0.25, metalness: 0.8 }));
    const pan = new THREE.Mesh(panGeo, panMat);
    pan.position.set(0, 0.062, -0.02);
    pan.receiveShadow = true;
    fallbackBody.add(pan);
    group.add(fallbackBody);

    loadScultaModel(group, '/models/digital-scale.glb', 1.32, fallbackBody, undefined, Math.PI);

    const lcdGeo = track(new THREE.PlaneGeometry(0.115, 0.032));
    const lcdMat = track(new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const lcd = new THREE.Mesh(lcdGeo, lcdMat);
    lcd.position.set(0, 0.051, 0.095);
    lcd.rotation.x = -Math.PI / 2.2;
    group.add(lcd);

    let lastText = '';
    updateFn = (o) => {
      const val = (o.meta.lastReading_g ?? 0).toFixed(2) + ' g';
      if (val !== lastText) {
        lastText = val;
        const old = lcdMat.map;
        lcdMat.map = track(makeCanvasLabelTexture([val], '#0b252a', '#64ffda', 256, 96));
        lcdMat.needsUpdate = true;
        old?.dispose();
      }
    };
  } else if (obj.type === 'thermometer') {
    const thermoFallback = new THREE.Group();
    const stemGeo = track(new THREE.CylinderGeometry(0.008, 0.008, 0.24, 12));
    const stemMat = track(new THREE.MeshStandardMaterial({ color: 0xb0bec5, metalness: 0.8, roughness: 0.2 }));
    const stem = new THREE.Mesh(stemGeo, stemMat);
    stem.position.y = 0.12;
    thermoFallback.add(stem);
    group.add(thermoFallback);

    loadScultaModel(group, '/models/alcohol-thermometer.glb', 1.25, thermoFallback, undefined, Math.PI);

    const screenGeo = track(new THREE.PlaneGeometry(0.095, 0.045));
    const screenMat = track(new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
    const screen = new THREE.Mesh(screenGeo, screenMat);
    screen.position.set(0, 0.295, 0.012);
    group.add(screen);

    let lastTemp = '';
    updateFn = (o) => {
      const c = kelvinToCelsius(o.temp_K).toFixed(1) + ' ℃';
      if (c !== lastTemp) {
        lastTemp = c;
        const old = screenMat.map;
        screenMat.map = track(makeCanvasLabelTexture([c], '#112229', '#ffd54f', 192, 96));
        screenMat.needsUpdate = true;
        old?.dispose();
      }
    };
  } else if (obj.type === 'gas_collector') {
    const gcFallback = new THREE.Group();
    const standGeo = track(new THREE.BoxGeometry(0.16, 0.02, 0.16));
    const standMat = track(new THREE.MeshStandardMaterial({ color: 0x37474f, roughness: 0.5, metalness: 0.5 }));
    const stand = new THREE.Mesh(standGeo, standMat);
    stand.position.y = 0.01;
    gcFallback.add(stand);

    const tubeGeo = track(new THREE.CylinderGeometry(0.042, 0.042, 0.28, 22, 1, true));
    const tubeMat = track(
      new THREE.MeshPhysicalMaterial({ color: 0xe3f4fc, transparent: true, opacity: 0.35, roughness: 0.08, side: THREE.DoubleSide })
    );
    const tube = new THREE.Mesh(tubeGeo, tubeMat);
    tube.position.y = 0.16;
    gcFallback.add(tube);
    group.add(gcFallback);

    loadScultaModel(group, '/models/gas-collector.glb', 1.32, gcFallback, undefined, -Math.PI / 2);

    // Piston / Gas indicator inside collector
    const gasGeo = track(new THREE.CylinderGeometry(0.023, 0.023, 1, 20));
    const gasMat = track(new THREE.MeshStandardMaterial({ color: 0x4dd0e1, transparent: true, opacity: 0.55, roughness: 0.2 }));
    const gasFill = new THREE.Mesh(gasGeo, gasMat);
    gasFill.visible = false;
    group.add(gasFill);

    const badgeGeo = track(new THREE.PlaneGeometry(0.15, 0.05));
    const badgeMat = track(new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const badge = new THREE.Mesh(badgeGeo, badgeMat);
    badge.position.set(0, 0.33, 0);
    group.add(badge);

    let lastVol = '';
    updateFn = (o) => {
      const vol = o.meta.collectedGasVolume_mL ?? 0;
      const h = Math.min(0.26, (vol / 200) * 0.26);
      if (vol > 0.05) {
        gasFill.visible = true;
        gasFill.scale.set(1, Math.max(0.01, h), 1);
        gasFill.position.y = 0.02 + Math.max(0.01, h) / 2;
      } else {
        gasFill.visible = false;
      }
      const label = `CO₂ ${vol.toFixed(1)} mL`;
      if (label !== lastVol) {
        lastVol = label;
        const old = badgeMat.map;
        badgeMat.map = track(makeCanvasLabelTexture([label], '#102e38', '#80deea', 240, 80));
        badgeMat.needsUpdate = true;
        old?.dispose();
      }
    };
  } else if (obj.type === 'funnel') {
    const funnelFallback = new THREE.Group();
    const baseGeo = track(new THREE.BoxGeometry(0.16, 0.016, 0.16));
    const metalMat = track(new THREE.MeshStandardMaterial({ color: 0x546e7a, metalness: 0.7, roughness: 0.35 }));
    const base = new THREE.Mesh(baseGeo, metalMat);
    base.position.y = 0.008;
    funnelFallback.add(base);

    const poleGeo = track(new THREE.CylinderGeometry(0.008, 0.008, 0.36, 12));
    const pole = new THREE.Mesh(poleGeo, metalMat);
    pole.position.set(-0.06, 0.18, 0);
    funnelFallback.add(pole);

    const coneGeo = track(new THREE.ConeGeometry(0.068, 0.11, 24, 1, true));
    const coneMat = track(
      new THREE.MeshPhysicalMaterial({ color: 0xf0f8ff, transparent: true, opacity: 0.42, side: THREE.DoubleSide })
    );
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.rotation.x = Math.PI;
    cone.position.set(0.01, 0.24, 0);
    funnelFallback.add(cone);
    group.add(funnelFallback);

    loadScultaModel(group, '/models/funnel-stand.glb', 1.28, funnelFallback);

    const residueGeo = track(new THREE.SphereGeometry(0.028, 12, 8));
    const residueMat = track(new THREE.MeshStandardMaterial({ color: 0xd4a96a, roughness: 0.95 }));
    const residue = new THREE.Mesh(residueGeo, residueMat);
    residue.scale.set(1, 0.55, 1);
    residue.position.set(-0.01, 0.238, 0);
    residue.visible = false;
    group.add(residue);

    updateFn = (o) => {
      residue.visible = getContentsMass_g(o) > 0.1;
    };
  } else if (obj.type === 'hotplate') {
    const bodyGeo = track(new THREE.BoxGeometry(0.24, 0.055, 0.24));
    const bodyMat = track(new THREE.MeshStandardMaterial({ color: 0xeceff1, roughness: 0.35, metalness: 0.2 }));
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 0.028;
    body.castShadow = true;
    group.add(body);

    loadScultaModel(group, '/models/hotplate-unit.glb', 1.15, body, undefined, Math.PI);

    const plateGeo = track(new THREE.CylinderGeometry(0.082, 0.082, 0.004, 28));
    const plateMat = track(
      new THREE.MeshStandardMaterial({ color: 0x37474f, emissive: 0x000000, emissiveIntensity: 0, roughness: 0.45, transparent: true, opacity: 0.0 })
    );
    const plate = new THREE.Mesh(plateGeo, plateMat);
    plate.position.set(0, 0.105, -0.012);
    group.add(plate);

    updateFn = (o) => {
      const p = o.meta.power_W ?? 0;
      if (p > 0) {
        plateMat.opacity = 0.72;
        plateMat.emissive.setHex(0xff5722);
        plateMat.emissiveIntensity = Math.min(1.4, 0.4 + p / 220);
      } else {
        plateMat.opacity = 0.0;
        plateMat.emissive.setHex(0x000000);
        plateMat.emissiveIntensity = 0;
      }
    };
  } else if (obj.type === 'reagent_bottle') {
    const col = obj.meta.reagentColorHex
      ? new THREE.Color(obj.meta.reagentColorHex).getHex()
      : obj.meta.sampleRole === 'indicator_cabbage'
      ? 0x7b2cbf
      : obj.meta.sampleRole === 'vinegar_sim'
      ? 0xd6a94b
      : getLiquidHex(obj);
    const innerLiqGeo = track(new THREE.CylinderGeometry(0.044, 0.044, 0.088, 22));
    const innerLiqMat = track(new THREE.MeshStandardMaterial({ color: col, transparent: true, opacity: 0.85, roughness: 0.15 }));
    const innerLiq = new THREE.Mesh(innerLiqGeo, innerLiqMat);
    innerLiq.position.y = 0.052;
    group.add(innerLiq);

    const bottleFallback = new THREE.Group();
    const bGeo = track(new THREE.CylinderGeometry(0.052, 0.052, 0.16, 22));
    const bMat = track(new THREE.MeshPhysicalMaterial({ color: 0xeef8ff, transparent: true, opacity: 0.35, roughness: 0.08 }));
    const body = new THREE.Mesh(bGeo, bMat);
    body.position.y = 0.08;
    bottleFallback.add(body);
    group.add(bottleFallback);

    // Clear Korean reagent name label right on front of the bottle
    const lblGeo = track(new THREE.PlaneGeometry(0.11, 0.042));
    const lblMat = track(
      new THREE.MeshBasicMaterial({
        map: track(makeCanvasLabelTexture([obj.label.slice(0, 9)], '#fffdf5', '#102e38', 200, 76)),
        transparent: true
      })
    );
    const lbl = new THREE.Mesh(lblGeo, lblMat);
    lbl.position.set(0, 0.068, 0.056);
    group.add(lbl);

    loadScultaModel(group, '/models/reagent-bottle.glb', 1.32, bottleFallback);
  } else if (obj.type === 'dropper') {
    // Authentic Sculta glass pipette + rubber squeeze bulb + dynamic internal liquid column & status tag!
    const dropperFallback = new THREE.Group();
    const tubeGeo = track(new THREE.CylinderGeometry(0.013, 0.006, 0.17, 16));
    const tubeMat = track(
      new THREE.MeshPhysicalMaterial({ color: 0xeaf7ff, transparent: true, opacity: 0.42, roughness: 0.08 })
    );
    const tube = new THREE.Mesh(tubeGeo, tubeMat);
    tube.position.y = 0.085;
    dropperFallback.add(tube);

    const bulbGeo = track(new THREE.SphereGeometry(0.024, 16, 14));
    const bulbMat = track(new THREE.MeshStandardMaterial({ color: 0xe64a19, roughness: 0.55 }));
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.scale.set(1, 1.45, 1);
    bulb.position.y = 0.195;
    dropperFallback.add(bulb);
    group.add(dropperFallback);

    let scultaBulbMat: THREE.MeshStandardMaterial | null = null;
    loadScultaModel(group, '/models/pipette-dropper.glb', 1.15, dropperFallback, (root) => {
      root.traverse((ch) => {
        const mesh = ch as THREE.Mesh;
        if (mesh.isMesh && mesh.material && (mesh.material as THREE.MeshStandardMaterial).name?.includes('rubber')) {
          scultaBulbMat = mesh.material as THREE.MeshStandardMaterial;
        }
      });
    });

    // Dynamic internal liquid column visibly fills glass stem when dropper draws liquid!
    const fillGeo = track(new THREE.CylinderGeometry(0.0072, 0.0038, 0.11, 14));
    const fillMat = track(
      new THREE.MeshStandardMaterial({ color: 0x7b4ba6, emissive: 0x38155a, emissiveIntensity: 0.35, roughness: 0.2 })
    );
    const fillCol = new THREE.Mesh(fillGeo, fillMat);
    fillCol.position.y = 0.075;
    group.add(fillCol);

    // Floating crisp status tag right above dropper: "채워짐 5.0mL" vs "비어 있음"
    const tagGeo = track(new THREE.PlaneGeometry(0.18, 0.055));
    const tagMat = track(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, side: THREE.DoubleSide }));
    const tag = new THREE.Mesh(tagGeo, tagMat);
    tag.position.set(0, 0.30, 0);
    group.add(tag);

    let lastTagText = '';
    updateFn = (o) => {
      const vol = getContentsMass_g(o);
      const hasLiq = vol > 0.05;
      fillCol.visible = hasLiq;
      if (hasLiq) {
        const frac = Math.min(1, Math.max(0.25, vol / 6));
        fillCol.scale.set(1, frac, 1);
        fillCol.position.y = 0.025 + (0.11 * frac) / 2;
        fillMat.color.setHex(getLiquidHex(o));
      }
      const nextBulbHex = o.meta.contaminationWarning ? 0xff1744 : hasLiq ? 0x00897b : 0xe64a19;
      bulbMat.color.setHex(nextBulbHex);
      if (scultaBulbMat) scultaBulbMat.color.setHex(nextBulbHex);

      const nextText = o.meta.contaminationWarning
        ? '오염됨! 교체'
        : hasLiq
        ? `채워짐 ${vol.toFixed(1)}mL`
        : '비어 있음';
      if (nextText !== lastTagText) {
        lastTagText = nextText;
        const old = tagMat.map;
        tagMat.map = track(
          makeCanvasLabelTexture(
            [nextText],
            o.meta.contaminationWarning ? '#b71c1c' : hasLiq ? '#00695c' : '#455a64',
            '#ffffff',
            220,
            72
          )
        );
        tagMat.needsUpdate = true;
        old?.dispose();
      }
    };
  } else if (obj.type === 'color_chart') {
    const boardGeo = track(new THREE.BoxGeometry(0.32, 0.2, 0.012));
    const chartTex = track(makeColorChartTexture());
    const frontMat = track(new THREE.MeshBasicMaterial({ map: chartTex }));
    const sideMat = track(new THREE.MeshStandardMaterial({ color: 0xdbe6ea, roughness: 0.6 }));
    const board = new THREE.Mesh(boardGeo, [sideMat, sideMat, sideMat, sideMat, frontMat, sideMat]);
    board.position.y = 0.11;
    board.rotation.x = -0.18;
    board.castShadow = true;
    group.add(board);
  } else if (obj.type === 'bulb') {
    const bulbFallback = new THREE.Group();
    const baseGeo = track(new THREE.CylinderGeometry(0.04, 0.045, 0.03, 18));
    const baseMat = track(new THREE.MeshStandardMaterial({ color: 0x37474f, metalness: 0.6, roughness: 0.4 }));
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = 0.015;
    bulbFallback.add(base);
    group.add(bulbFallback);

    const glowGeo = track(new THREE.SphereGeometry(0.034, 18, 18));
    const glowMat = track(
      new THREE.MeshStandardMaterial({ color: 0xfff9c4, emissive: 0xffd54f, emissiveIntensity: 0, transparent: true, opacity: 0.55 })
    );
    const glow = new THREE.Mesh(glowGeo, glowMat);
    glow.position.y = 0.102;
    group.add(glow);

    loadScultaModel(group, '/models/bulb-socket.glb', 1.6, bulbFallback);

    updateFn = (o) => {
      glowMat.emissiveIntensity = (o.meta.brightness ?? 0) * 2.5;
      glow.visible = (o.meta.brightness ?? 0) > 0.05;
    };
  } else {
    // Load authentic Sculta textbook 3D CAD .glb for battery, switch, syringe, magnet, compass!
    const glbMap: Partial<Record<LabObject['type'], { url: string; scale: number; yaw?: number }>> = {
      battery: { url: '/models/battery-holder.glb', scale: 1.65, yaw: 0 },
      switch: { url: '/models/knife-switch.glb', scale: 1.60, yaw: 0 },
      syringe: { url: '/models/lab-syringe.glb', scale: 1.30, yaw: -Math.PI / 2 },
      magnet: { url: '/models/bar-magnet.glb', scale: 1.65, yaw: 0 },
      compass: { url: '/models/lab-compass.glb', scale: 1.90, yaw: 0 }
    };
    const mapped = glbMap[obj.type];
    const colorMap: Partial<Record<LabObject['type'], number>> = {
      battery: 0x2e7d32,
      switch: 0x1565c0,
      syringe: 0x80cbc4,
      magnet: 0xc62828,
      compass: 0xf9a825,
      optical_bench: 0x455a64,
      string_board: 0x8d6e63,
      floater: 0xff7043,
      marble_dish: 0xd7ccc8
    };
    const fallbackBox = new THREE.Group();
    const boxGeo = track(new THREE.BoxGeometry(0.14, 0.07, 0.12));
    const boxMat = track(new THREE.MeshStandardMaterial({ color: colorMap[obj.type] ?? 0x546e7a, roughness: 0.4, metalness: 0.25 }));
    const mesh = new THREE.Mesh(boxGeo, boxMat);
    mesh.position.y = 0.035;
    mesh.castShadow = true;
    fallbackBox.add(mesh);

    const tagGeo = track(new THREE.PlaneGeometry(0.13, 0.045));
    const tagTex = track(makeCanvasLabelTexture([obj.label.slice(0, 8)], '#ffffff', '#102e38', 180, 72));
    const tagMat = track(new THREE.MeshBasicMaterial({ map: tagTex }));
    const tag = new THREE.Mesh(tagGeo, tagMat);
    tag.position.set(0, 0.072, 0);
    tag.rotation.x = -Math.PI / 2;
    fallbackBox.add(tag);
    group.add(fallbackBox);

    const cellParts: THREE.Object3D[] = [];
    const switchParts: THREE.Object3D[] = [];
    const plungerParts: THREE.Object3D[] = [];
    const compassNeedleParts: THREE.Object3D[] = [];
    let compassOverlayNeedle: THREE.Group | null = null;
    if (obj.type === 'compass') {
      compassOverlayNeedle = new THREE.Group();
      compassOverlayNeedle.position.set(0, 0.036, 0);
      const nTip = new THREE.Mesh(
        track(new THREE.ConeGeometry(0.0085, 0.036, 4)),
        track(new THREE.MeshStandardMaterial({ color: 0xe53935, emissive: 0x5c0a0a, roughness: 0.35 }))
      );
      nTip.rotation.x = -Math.PI / 2;
      nTip.position.z = -0.018;
      const sTip = new THREE.Mesh(
        track(new THREE.ConeGeometry(0.0085, 0.036, 4)),
        track(new THREE.MeshStandardMaterial({ color: 0x1e88e5, roughness: 0.35 }))
      );
      sTip.rotation.x = Math.PI / 2;
      sTip.position.z = 0.018;
      const cap = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.0055, 0.0055, 0.008, 12)),
        track(new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.7, roughness: 0.25 }))
      );
      compassOverlayNeedle.add(nTip, sTip, cap);
      group.add(compassOverlayNeedle);
      group.userData.compassNeedlePivot = compassOverlayNeedle;
    }

    if (mapped) {
      loadScultaModel(
        group,
        mapped.url,
        mapped.scale,
        fallbackBox,
        (root) => {
          root.traverse((ch) => {
            const nm = ch.name.toLowerCase();
            if (obj.type === 'battery' && (nm.includes('cell_'))) cellParts.push(ch);
            if (obj.type === 'switch' && (nm.includes('blade') || nm.includes('knob_handle'))) switchParts.push(ch);
            if (obj.type === 'syringe' && (nm.includes('plunger') || nm.includes('rubber_seal'))) plungerParts.push(ch);
            if (obj.type === 'compass' && nm.includes('needle')) compassNeedleParts.push(ch);
          });
        },
        mapped.yaw ?? 0
      );
    }

    let curNeedleRad = 0;
    let curBladeRot = 0;
    let curPlungerY = 0;
    updateFn = (o) => {
      if (o.type === 'battery') {
        const inserted = o.meta.batteryInserted !== false && (o.meta.voltage_V ?? 1.5) > 0.1;
        cellParts.forEach((p) => (p.visible = inserted));
      } else if (o.type === 'switch') {
        const targetRot = o.meta.switchClosed ? -0.42 : 0.05;
        curBladeRot = THREE.MathUtils.lerp(curBladeRot, targetRot, 0.2);
        switchParts.forEach((p) => {
          p.rotation.z = curBladeRot;
        });
      } else if (o.type === 'syringe') {
        const vol = o.meta.pistonVolume_mL ?? 40;
        const targetY = ((vol - 40) / 40) * 0.045;
        curPlungerY = THREE.MathUtils.lerp(curPlungerY, targetY, 0.18);
        plungerParts.forEach((p) => {
          p.position.y = curPlungerY;
        });
      } else if (o.type === 'compass') {
        const liveRad = group.userData.liveMagneticHeadingRad as number | undefined;
        const targetRad = liveRad !== undefined ? liveRad : THREE.MathUtils.degToRad(o.meta.compassHeading_deg ?? 0);
        // Shortest-angle smooth magnetic damping interpolation
        let diff = targetRad - curNeedleRad;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        curNeedleRad += diff * 0.16;
        compassNeedleParts.forEach((p) => {
          p.rotation.y = curNeedleRad;
        });
        if (compassOverlayNeedle) {
          compassOverlayNeedle.rotation.y = curNeedleRad;
        }
      }
    };
  }

  return {
    group,
    update: updateFn,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    }
  };
}
