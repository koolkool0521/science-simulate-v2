import * as THREE from 'three';
import { LabParticleSystem, type ReactionParticleMode } from './LabParticleSystem.ts';
import {
  addToonOutline,
  createPhysicalGlassMaterial,
  createToonMaterial,
  makeGlassGraduationTexture,
  makeMagnetLabelTexture,
  makeSpringScaleTexture,
  makeThermometerScaleTexture,
  TABLE_TOP_Y
} from './ToonMaterials.ts';

export interface ProceduralApparatusController {
  group: THREE.Group;
  /** Adjust liquid fill level (0..1) and color for glassware (beakers, flasks, test tubes, cylinders) */
  setLiquid?: (fraction: number, colorHex: number) => void;
  /** Adjust live thermometer reading (-10..110 °C) */
  setTemperatureC?: (tempC: number) => void;
  /** Activate or switch reaction particles (bubbles / steam / smoke / wind) */
  setReactionEffect?: (mode: ReactionParticleMode | null, colorHex?: number) => void;
  /** Animate continuous elements (orrery orbit, reaction particles, wind arrows) */
  update?: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

/**
 * Normalize any generated procedural group so its bounding-box bottom rests cleanly on y = TABLE_TOP_Y.
 */
function snapBaseToTableTop(root: THREE.Group): void {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  if (!box.isEmpty()) {
    root.position.y += TABLE_TOP_Y - box.min.y;
  }
}

/**
 * Builds a LatheGeometry glass vessel with visible wall thickness, flared rim,
 * physical glass refraction, crisp CanvasTexture mL graduations, and a separate
 * controllable internal liquid mesh + optional THREE.Points reaction particle emitter.
 */
function buildLatheGlassVessel(opts: {
  id: string;
  maxMl: number;
  stepMl: number;
  radiusBottom: number;
  radiusTop: number;
  height: number;
  wallThick?: number;
  neckRadius?: number;
  neckHeight?: number;
  label?: string;
  initialFill?: number;
  initialColor?: number;
}): ProceduralApparatusController {
  const group = new THREE.Group();
  group.name = `proc_${opts.id}`;
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(x: T): T => {
    disposables.push(x);
    return x;
  };

  const t = opts.wallThick ?? 0.0032;
  const rBot = opts.radiusBottom;
  const rTop = opts.radiusTop;
  const h = opts.height;

  // Cross-section profile (inner bottom -> inner wall -> flared rim -> outer wall -> outer bottom)
  const pts: THREE.Vector2[] = [];
  if (opts.neckRadius && opts.neckHeight) {
    // Erlenmeyer conical flask profile
    const shoulderH = h - opts.neckHeight;
    pts.push(new THREE.Vector2(0.001, t));
    pts.push(new THREE.Vector2(Math.max(0.004, rBot - t), t));
    pts.push(new THREE.Vector2(Math.max(0.004, opts.neckRadius - t), shoulderH));
    pts.push(new THREE.Vector2(Math.max(0.004, opts.neckRadius - t), h - 0.004));
    pts.push(new THREE.Vector2(opts.neckRadius + 0.004, h)); // flared lip
    pts.push(new THREE.Vector2(opts.neckRadius + 0.002, h - 0.003));
    pts.push(new THREE.Vector2(opts.neckRadius, shoulderH));
    pts.push(new THREE.Vector2(rBot, 0.005));
    pts.push(new THREE.Vector2(rBot - 0.004, 0));
    pts.push(new THREE.Vector2(0.001, 0));
  } else {
    // Beaker / Test tube / Graduated cylinder profile
    pts.push(new THREE.Vector2(0.001, t));
    pts.push(new THREE.Vector2(Math.max(0.003, rBot - t), t));
    pts.push(new THREE.Vector2(Math.max(0.003, rTop - t), h - 0.004));
    pts.push(new THREE.Vector2(rTop + 0.0035, h)); // realistic flared glass lip
    pts.push(new THREE.Vector2(rTop + 0.001, h - 0.0035));
    pts.push(new THREE.Vector2(rTop, h - 0.007));
    pts.push(new THREE.Vector2(rBot, 0.003));
    pts.push(new THREE.Vector2(Math.max(0.001, rBot - 0.003), 0));
    pts.push(new THREE.Vector2(0.001, 0));
  }

  const glassGeo = track(new THREE.LatheGeometry(pts, 32));
  const glassMat = track(createPhysicalGlassMaterial({ thickness: t * 5 }));
  const glassMesh = new THREE.Mesh(glassGeo, glassMat);
  glassMesh.castShadow = true;
  glassMesh.receiveShadow = true;
  group.add(glassMesh);

  // Crisp CanvasTexture mL graduation wrap cylinder just outside outer glass wall
  const gradTex = makeGlassGraduationTexture(opts.maxMl, opts.stepMl, opts.label);
  const gradRTop = opts.neckRadius ? (rBot + opts.neckRadius) * 0.48 : rTop + 0.0008;
  const gradRBot = rBot + 0.0008;
  const gradH = opts.neckHeight ? (h - opts.neckHeight) * 0.85 : h * 0.82;
  const gradGeo = track(new THREE.CylinderGeometry(gradRTop, gradRBot, gradH, 28, 1, true));
  const gradMat = track(
    new THREE.MeshBasicMaterial({
      map: gradTex,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      side: THREE.FrontSide
    })
  );
  const gradWrap = new THREE.Mesh(gradGeo, gradMat);
  gradWrap.position.y = gradH * 0.5 + 0.006;
  gradWrap.userData.noOutline = true;
  group.add(gradWrap);

  // Separate controllable internal liquid mesh!
  const maxLiqH = (opts.neckHeight ? h - opts.neckHeight : h) * 0.84;
  const liqRBot = Math.max(0.003, rBot - t - 0.0016);
  const liqRTop = Math.max(0.003, (opts.neckRadius ? rBot * 0.72 : rTop) - t - 0.0016);
  const liqGeo = track(new THREE.CylinderGeometry(liqRTop, liqRBot, 1, 24));
  const liqMat = track(
    new THREE.MeshPhysicalMaterial({
      color: opts.initialColor ?? 0x4fc3f7,
      roughness: 0.12,
      metalness: 0.02,
      transmission: 0.32,
      transparent: true,
      opacity: 0.82
    })
  );
  const liquidMesh = new THREE.Mesh(liqGeo, liqMat);
  liquidMesh.userData.noOutline = true;
  group.add(liquidMesh);

  let fillFrac = opts.initialFill ?? 0.45;
  const applyLiquid = (fraction: number, colorHex: number) => {
    fillFrac = Math.max(0, Math.min(0.95, fraction));
    liqMat.color.setHex(colorHex);
    if (fillFrac <= 0.01) {
      liquidMesh.visible = false;
    } else {
      const curH = Math.max(0.004, fillFrac * maxLiqH);
      liquidMesh.visible = true;
      liquidMesh.scale.set(1, curH, 1);
      liquidMesh.position.y = t + curH * 0.5;
    }
  };
  applyLiquid(fillFrac, opts.initialColor ?? 0x4fc3f7);

  // Optional reusable particle emitter for bubbles / steam / smoke
  let activeParticles: LabParticleSystem | null = null;
  const setReactionEffect = (mode: ReactionParticleMode | null, colorHex?: number) => {
    if (activeParticles) {
      group.remove(activeParticles.points);
      activeParticles.dispose();
      activeParticles = null;
    }
    if (mode) {
      activeParticles = new LabParticleSystem({
        mode,
        colorHex,
        spreadRadius: Math.max(0.012, liqRBot * 0.72),
        riseHeight: mode === 'bubbles' ? Math.max(0.03, fillFrac * maxLiqH) : 0.22
      });
      activeParticles.points.position.y = mode === 'bubbles' ? t + 0.004 : h + 0.005;
      group.add(activeParticles.points);
    }
  };

  snapBaseToTableTop(group);

  return {
    group,
    setLiquid: applyLiquid,
    setReactionEffect,
    update: (dt, elapsed) => {
      activeParticles?.update(dt, elapsed);
    },
    dispose: () => {
      activeParticles?.dispose();
      disposables.forEach((d) => d.dispose());
    }
  };
}

/**
 * Creates ANY of the 29 procedural elementary school science apparatus defined in assetsManifest.json!
 */
export function createProceduralApparatus(id: string): ProceduralApparatusController | null {
  // === 1. GLASSWARE (LatheGeometry + Physical Glass + CanvasTexture mL scales + Liquid API) ===
  if (id === 'beaker_50') {
    return buildLatheGlassVessel({ id, maxMl: 50, stepMl: 10, radiusBottom: 0.022, radiusTop: 0.023, height: 0.068, label: '50 mL', initialColor: 0x64b5f6 });
  }
  if (id === 'beaker_100') {
    return buildLatheGlassVessel({ id, maxMl: 100, stepMl: 20, radiusBottom: 0.027, radiusTop: 0.0285, height: 0.085, label: '100 mL', initialColor: 0x4fc3f7 });
  }
  if (id === 'beaker_250') {
    return buildLatheGlassVessel({ id, maxMl: 250, stepMl: 50, radiusBottom: 0.036, radiusTop: 0.038, height: 0.115, label: '250 mL', initialColor: 0x38bdf8 });
  }
  if (id === 'beaker_500') {
    return buildLatheGlassVessel({ id, maxMl: 500, stepMl: 100, radiusBottom: 0.044, radiusTop: 0.047, height: 0.145, label: '500 mL', initialColor: 0x29b6f6 });
  }
  if (id === 'erlenmeyer_flask') {
    return buildLatheGlassVessel({
      id,
      maxMl: 250,
      stepMl: 50,
      radiusBottom: 0.045,
      radiusTop: 0.017,
      neckRadius: 0.017,
      neckHeight: 0.042,
      height: 0.14,
      label: '250 mL',
      initialFill: 0.42,
      initialColor: 0x9b5de5
    });
  }
  if (id === 'test_tube') {
    return buildLatheGlassVessel({
      id,
      maxMl: 20,
      stepMl: 5,
      radiusBottom: 0.010,
      radiusTop: 0.0105,
      height: 0.15,
      wallThick: 0.0018,
      label: '20 mL',
      initialFill: 0.55,
      initialColor: 0xf06595
    });
  }
  if (id === 'graduated_cylinder') {
    const ctrl = buildLatheGlassVessel({
      id,
      maxMl: 100,
      stepMl: 10,
      radiusBottom: 0.016,
      radiusTop: 0.016,
      height: 0.225,
      wallThick: 0.0022,
      label: '100 mL',
      initialFill: 0.6,
      initialColor: 0x22d3ee
    });
    // Add stable hexagonal glass foot at base
    const hexBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.038, 0.008, 6),
      createPhysicalGlassMaterial({ thickness: 0.01 })
    );
    hexBase.position.y = 0.004;
    ctrl.group.add(hexBase);
    snapBaseToTableTop(ctrl.group);
    return ctrl;
  }

  // Shared helper for remaining procedural stylized-toon apparatus
  const group = new THREE.Group();
  group.name = `proc_${id}`;
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(x: T): T => {
    disposables.push(x);
    return x;
  };
  let updateFn: ((dt: number, elapsed: number) => void) | undefined;
  let setTempFn: ((tempC: number) => void) | undefined;
  let extraParticle: LabParticleSystem | null = null;

  if (id === 'funnel_filter') {
    // Retort stand + LatheGeometry glass funnel + white folded filter paper!
    const base = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.014, 0.11)), createToonMaterial(0x37474f));
    base.position.set(0.025, 0.007, 0);
    const rod = new THREE.Mesh(track(new THREE.CylinderGeometry(0.0055, 0.0055, 0.27, 12)), createToonMaterial(0xcfd8dc));
    rod.position.set(0.072, 0.142, 0);
    const ring = new THREE.Mesh(track(new THREE.TorusGeometry(0.034, 0.004, 8, 24)), createToonMaterial(0x90a4ae));
    ring.rotation.x = Math.PI / 2;
    ring.position.set(-0.005, 0.165, 0);
    const clamp = new THREE.Mesh(track(new THREE.BoxGeometry(0.055, 0.014, 0.014)), createToonMaterial(0x455a64));
    clamp.position.set(0.052, 0.165, 0);

    const funnelPts = [
      new THREE.Vector2(0.004, 0.0),
      new THREE.Vector2(0.006, 0.0),
      new THREE.Vector2(0.0065, 0.068),
      new THREE.Vector2(0.048, 0.135),
      new THREE.Vector2(0.045, 0.135),
      new THREE.Vector2(0.004, 0.068)
    ];
    const funnel = new THREE.Mesh(track(new THREE.LatheGeometry(funnelPts, 28)), track(createPhysicalGlassMaterial()));
    funnel.position.set(-0.005, 0.095, 0);
    const paper = new THREE.Mesh(
      track(new THREE.ConeGeometry(0.042, 0.062, 24, 1, true)),
      createToonMaterial(0xfffdf8, { side: THREE.DoubleSide })
    );
    paper.rotation.x = Math.PI;
    paper.position.set(-0.005, 0.198, 0);
    group.add(base, rod, ring, clamp, funnel, paper);
  } else if (id === 'test_tube_rack') {
    const wood = createToonMaterial(0xd9a066);
    const bot = new THREE.Mesh(track(new THREE.BoxGeometry(0.20, 0.014, 0.065)), wood);
    bot.position.y = 0.007;
    const top = new THREE.Mesh(track(new THREE.BoxGeometry(0.20, 0.012, 0.065)), wood);
    top.position.y = 0.088;
    group.add(bot, top);
    for (const sx of [-0.088, 0.088]) {
      const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.007, 0.007, 0.082, 10)), wood);
      post.position.set(sx, 0.048, 0);
      group.add(post);
    }
    const colors = [0xef4444, 0xf59e0b, 0x10b981, 0x3b82f6];
    colors.forEach((col, i) => {
      const x = -0.06 + i * 0.04;
      const tube = new THREE.Mesh(track(new THREE.CylinderGeometry(0.009, 0.009, 0.145, 16, 1, true)), track(createPhysicalGlassMaterial()));
      tube.position.set(x, 0.095, 0);
      const liq = new THREE.Mesh(track(new THREE.CylinderGeometry(0.0072, 0.0072, 0.055, 14)), createToonMaterial(col));
      liq.position.set(x, 0.052, 0);
      group.add(tube, liq);
    });
  } else if (id === 'glass_rod') {
    const rod = new THREE.Mesh(track(new THREE.CylinderGeometry(0.0042, 0.0042, 0.22, 14)), track(createPhysicalGlassMaterial()));
    rod.rotation.z = Math.PI / 2;
    rod.position.y = 0.005;
    group.add(rod);
  } else if (id === 'spoon_spatula') {
    const steel = createToonMaterial(0xdbe4ea);
    const handle = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.004, 0.01)), steel);
    handle.position.set(0, 0.008, 0);
    const bowl = new THREE.Mesh(track(new THREE.SphereGeometry(0.014, 14, 10, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5)), steel);
    bowl.scale.set(1.2, 0.7, 0.9);
    bowl.position.set(0.075, 0.012, 0);
    group.add(handle, bowl);
  } else if (id === 'dropper') {
    const stem = new THREE.Mesh(track(new THREE.CylinderGeometry(0.006, 0.0025, 0.115, 14)), track(createPhysicalGlassMaterial()));
    stem.position.y = 0.062;
    const bulb = new THREE.Mesh(track(new THREE.SphereGeometry(0.014, 14, 12)), createToonMaterial(0xf05428));
    bulb.scale.set(1, 1.55, 1);
    bulb.position.y = 0.14;
    group.add(stem, bulb);
  } else if (id === 'petri_dish') {
    const gMat = track(createPhysicalGlassMaterial());
    const dish = new THREE.Mesh(track(new THREE.CylinderGeometry(0.048, 0.048, 0.016, 28, 1, true)), gMat);
    dish.position.y = 0.008;
    const agar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.045, 0.045, 0.006, 24)), createToonMaterial(0xfef08a, { transparent: true, opacity: 0.85 }));
    agar.position.y = 0.004;
    group.add(dish, agar);
  } else if (id === 'glass_slide') {
    const slide = new THREE.Mesh(track(new THREE.BoxGeometry(0.076, 0.003, 0.026)), track(createPhysicalGlassMaterial()));
    slide.position.y = 0.0015;
    const specimen = new THREE.Mesh(track(new THREE.CircleGeometry(0.006, 16)), createToonMaterial(0x7c3aed));
    specimen.rotation.x = -Math.PI / 2;
    specimen.position.y = 0.0035;
    const cover = new THREE.Mesh(track(new THREE.BoxGeometry(0.018, 0.001, 0.018)), track(createPhysicalGlassMaterial()));
    cover.position.y = 0.0045;
    group.add(slide, specimen, cover);
  } else if (id === 'plant_pot_soil') {
    const pot = new THREE.Mesh(track(new THREE.CylinderGeometry(0.068, 0.050, 0.095, 22)), createToonMaterial(0xd97742));
    pot.position.y = 0.048;
    const soil = new THREE.Mesh(track(new THREE.CylinderGeometry(0.064, 0.064, 0.014, 20)), createToonMaterial(0x5c4033));
    soil.position.y = 0.094;
    const stem = new THREE.Mesh(track(new THREE.CylinderGeometry(0.006, 0.008, 0.11, 10)), createToonMaterial(0x4caf50));
    stem.position.y = 0.15;
    const leafL = new THREE.Mesh(track(new THREE.SphereGeometry(0.036, 12, 10)), createToonMaterial(0x2e7d32));
    leafL.scale.set(1.4, 0.25, 0.75);
    leafL.position.set(-0.035, 0.20, 0);
    leafL.rotation.z = 0.35;
    const leafR = leafL.clone();
    leafR.position.set(0.035, 0.21, 0);
    leafR.rotation.z = -0.35;
    group.add(pot, soil, stem, leafL, leafR);
  } else if (id === 'bar_magnet') {
    const nMat = createToonMaterial(0xffffff, { map: makeMagnetLabelTexture('N') });
    const sMat = createToonMaterial(0xffffff, { map: makeMagnetLabelTexture('S') });
    const nHalf = new THREE.Mesh(track(new THREE.BoxGeometry(0.075, 0.022, 0.032)), nMat);
    nHalf.position.set(-0.0375, 0.011, 0);
    const sHalf = new THREE.Mesh(track(new THREE.BoxGeometry(0.075, 0.022, 0.032)), sMat);
    sHalf.position.set(0.0375, 0.011, 0);
    group.add(nHalf, sHalf);
  } else if (id === 'horseshoe_magnet') {
    const redMat = createToonMaterial(0xe03131);
    const blueMat = createToonMaterial(0x1971c2);
    const archR = new THREE.Mesh(track(new THREE.TorusGeometry(0.036, 0.011, 12, 20, Math.PI / 2)), redMat);
    archR.position.set(0, 0.055, 0);
    archR.rotation.z = Math.PI / 2;
    const archB = new THREE.Mesh(track(new THREE.TorusGeometry(0.036, 0.011, 12, 20, Math.PI / 2)), blueMat);
    archB.position.set(0, 0.055, 0);
    const legN = new THREE.Mesh(track(new THREE.BoxGeometry(0.022, 0.055, 0.022)), createToonMaterial(0xffffff, { map: makeMagnetLabelTexture('N') }));
    legN.position.set(-0.036, 0.0275, 0);
    const legS = new THREE.Mesh(track(new THREE.BoxGeometry(0.022, 0.055, 0.022)), createToonMaterial(0xffffff, { map: makeMagnetLabelTexture('S') }));
    legS.position.set(0.036, 0.0275, 0);
    group.add(archR, archB, legN, legS);
  } else if (id === 'spring_scale') {
    const body = new THREE.Mesh(track(new THREE.BoxGeometry(0.044, 0.16, 0.022)), createToonMaterial(0xfbc02d));
    body.position.y = 0.15;
    const face = new THREE.Mesh(track(new THREE.PlaneGeometry(0.038, 0.145)), new THREE.MeshBasicMaterial({ map: makeSpringScaleTexture() }));
    face.position.set(0, 0.15, 0.012);
    face.userData.noOutline = true;
    const ring = new THREE.Mesh(track(new THREE.TorusGeometry(0.014, 0.003, 8, 18)), createToonMaterial(0x90a4ae));
    ring.position.y = 0.244;
    const hook = new THREE.Mesh(track(new THREE.TorusGeometry(0.012, 0.003, 8, 16, Math.PI * 1.4)), createToonMaterial(0x78909c));
    hook.position.y = 0.048;
    hook.rotation.z = Math.PI * 0.8;
    const rod = new THREE.Mesh(track(new THREE.CylinderGeometry(0.003, 0.003, 0.03, 8)), createToonMaterial(0x90a4ae));
    rod.position.y = 0.065;
    group.add(body, face, ring, rod, hook);
  } else if (id === 'stand_weights') {
    const base = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.015, 0.10)), createToonMaterial(0x37474f));
    base.position.y = 0.0075;
    const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.006, 0.006, 0.28, 12)), createToonMaterial(0xcfd8dc));
    pole.position.set(-0.04, 0.145, 0);
    const arm = new THREE.Mesh(track(new THREE.CylinderGeometry(0.005, 0.005, 0.10, 10)), createToonMaterial(0xcfd8dc));
    arm.rotation.z = Math.PI / 2;
    arm.position.set(0.008, 0.26, 0);
    const wt = new THREE.Mesh(track(new THREE.CylinderGeometry(0.020, 0.022, 0.042, 18)), createToonMaterial(0xd97706));
    wt.position.set(0.042, 0.14, 0);
    const string = new THREE.Mesh(track(new THREE.CylinderGeometry(0.0015, 0.0015, 0.10, 6)), createToonMaterial(0xe2e8f0));
    string.position.set(0.042, 0.21, 0);
    group.add(base, pole, arm, string, wt);
  } else if (id === 'pulley_lever') {
    const base = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.016, 0.09)), createToonMaterial(0xd9a066));
    base.position.y = 0.008;
    const fulcrum = new THREE.Mesh(track(new THREE.ConeGeometry(0.028, 0.085, 4)), createToonMaterial(0x455a64));
    fulcrum.position.set(0, 0.055, 0);
    const beam = new THREE.Mesh(track(new THREE.BoxGeometry(0.26, 0.012, 0.026)), createToonMaterial(0xf59e0b));
    beam.position.set(0, 0.104, 0);
    beam.rotation.z = 0.08;
    const wheel = new THREE.Mesh(track(new THREE.TorusGeometry(0.028, 0.007, 10, 22)), createToonMaterial(0x1c7ed6));
    wheel.position.set(0.09, 0.22, 0);
    const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.006, 0.006, 0.24, 10)), createToonMaterial(0x90a4ae));
    post.position.set(0.09, 0.125, -0.02);
    group.add(base, fulcrum, beam, post, wheel);
  } else if (id === 'wire_connector') {
    // TubeGeometry curved copper insulated wire with red & black alligator clips!
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.09, 0.01, 0),
      new THREE.Vector3(-0.04, 0.036, 0.025),
      new THREE.Vector3(0.04, 0.036, -0.02),
      new THREE.Vector3(0.09, 0.01, 0)
    ]);
    const wire = new THREE.Mesh(track(new THREE.TubeGeometry(curve, 24, 0.004, 8, false)), createToonMaterial(0xe03131));
    const clipL = new THREE.Mesh(track(new THREE.BoxGeometry(0.024, 0.010, 0.010)), createToonMaterial(0xdbe4ea));
    clipL.position.set(-0.096, 0.01, 0);
    const clipR = clipL.clone();
    clipR.position.set(0.096, 0.01, 0);
    group.add(wire, clipL, clipR);
  } else if (id === 'thermometer') {
    const plate = new THREE.Mesh(track(new THREE.BoxGeometry(0.036, 0.23, 0.006)), createToonMaterial(0xffffff, { map: makeThermometerScaleTexture() }));
    plate.position.y = 0.12;
    const stem = new THREE.Mesh(track(new THREE.CylinderGeometry(0.0045, 0.0045, 0.19, 12)), track(createPhysicalGlassMaterial()));
    stem.position.set(0, 0.12, 0.006);
    const bulb = new THREE.Mesh(track(new THREE.SphereGeometry(0.010, 14, 12)), createToonMaterial(0xe03131));
    bulb.position.set(0, 0.025, 0.006);
    const col = new THREE.Mesh(track(new THREE.CylinderGeometry(0.0024, 0.0024, 1, 10)), createToonMaterial(0xe03131));
    col.userData.noOutline = true;
    group.add(plate, stem, bulb, col);
    setTempFn = (tempC: number) => {
      const f = Math.max(0.05, Math.min(1, (tempC + 10) / 110));
      const h = f * 0.165;
      col.scale.set(1, h, 1);
      col.position.set(0, 0.03 + h * 0.5, 0.006);
    };
    setTempFn(25);
  } else if (id === 'prism') {
    const prism = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.038, 0.038, 0.075, 3)),
      track(createPhysicalGlassMaterial({ ior: 1.54, transmission: 0.94, roughness: 0.03, color: 0xf0fbff }))
    );
    prism.position.y = 0.0375;
    group.add(prism);
  } else if (id === 'convex_lens') {
    const stand = new THREE.Mesh(track(new THREE.BoxGeometry(0.07, 0.014, 0.05)), createToonMaterial(0x37474f));
    stand.position.y = 0.007;
    const stem = new THREE.Mesh(track(new THREE.CylinderGeometry(0.006, 0.006, 0.045, 10)), createToonMaterial(0x78909c));
    stem.position.y = 0.032;
    const rim = new THREE.Mesh(track(new THREE.TorusGeometry(0.044, 0.005, 10, 28)), createToonMaterial(0x263238));
    rim.position.y = 0.095;
    const lens = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.042, 22, 18)),
      track(createPhysicalGlassMaterial({ ior: 1.52, transmission: 0.92, roughness: 0.03 }))
    );
    lens.scale.set(1, 1, 0.22);
    lens.position.y = 0.095;
    group.add(stand, stem, rim, lens);
  } else if (id === 'mirror') {
    const stand = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.016, 0.055)), createToonMaterial(0xd9a066));
    stand.position.y = 0.008;
    const frame = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.125, 0.012)), createToonMaterial(0x455a64));
    frame.position.y = 0.078;
    const glass = new THREE.Mesh(
      track(new THREE.PlaneGeometry(0.098, 0.112)),
      track(new THREE.MeshStandardMaterial({ color: 0xe6f6ff, metalness: 0.96, roughness: 0.05 }))
    );
    glass.position.set(0, 0.078, 0.007);
    glass.userData.noOutline = true;
    group.add(stand, frame, glass);
  } else if (id === 'solar_earth_moon') {
    const base = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.09, 0.016, 24)), createToonMaterial(0x37474f));
    base.position.y = 0.008;
    const sun = new THREE.Mesh(track(new THREE.SphereGeometry(0.042, 20, 16)), createToonMaterial(0xffb703, { emissive: 0xff8800, emissiveIntensity: 0.6 }));
    sun.position.y = 0.12;
    const orbitPivot = new THREE.Group();
    orbitPivot.position.y = 0.12;
    const earth = new THREE.Mesh(track(new THREE.SphereGeometry(0.020, 16, 14)), createToonMaterial(0x2196f3));
    earth.position.set(0.11, 0, 0);
    const moon = new THREE.Mesh(track(new THREE.SphereGeometry(0.008, 12, 10)), createToonMaterial(0xdbe4ea));
    moon.position.set(0.142, 0.005, 0);
    const ring = new THREE.Mesh(track(new THREE.TorusGeometry(0.11, 0.002, 8, 36)), createToonMaterial(0x90a4ae));
    ring.rotation.x = Math.PI / 2;
    orbitPivot.add(earth, moon, ring);
    group.add(base, sun, orbitPivot);
    updateFn = (_dt, elapsed) => {
      orbitPivot.rotation.y = elapsed * 0.7;
      moon.position.set(0.11 + Math.cos(elapsed * 2.8) * 0.035, 0.004, Math.sin(elapsed * 2.8) * 0.035);
    };
  } else if (id === 'strata_block') {
    const layerCols = [0x8d6e63, 0xd4a373, 0xa3b18a, 0xc9ada7, 0x6b705c];
    layerCols.forEach((col, i) => {
      const slab = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.026, 0.12)), createToonMaterial(col));
      slab.position.y = 0.013 + i * 0.026;
      group.add(slab);
    });
  } else if (id === 'sun_altitude_dome') {
    const base = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.11, 0.008, 28)), createToonMaterial(0xe9ecef));
    base.position.y = 0.004;
    const dome = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.105, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2)),
      track(createPhysicalGlassMaterial({ transmission: 0.85, roughness: 0.08 }))
    );
    dome.position.y = 0.008;
    const rod = new THREE.Mesh(track(new THREE.CylinderGeometry(0.003, 0.003, 0.045, 8)), createToonMaterial(0x1e293b));
    rod.position.y = 0.03;
    const sunDot = new THREE.Mesh(track(new THREE.SphereGeometry(0.010, 12, 10)), createToonMaterial(0xf59f00, { emissive: 0xff6b00, emissiveIntensity: 0.7 }));
    group.add(base, dome, rod, sunDot);
    updateFn = (_dt, elapsed) => {
      const a = 0.25 + ((Math.sin(elapsed * 0.8) + 1) * 0.5) * (Math.PI - 0.5);
      sunDot.position.set(Math.cos(a) * 0.105, 0.008 + Math.sin(a) * 0.105, 0.018);
    };
  } else if (id === 'wind_arrow_system') {
    const land = new THREE.Mesh(track(new THREE.BoxGeometry(0.13, 0.02, 0.14)), createToonMaterial(0x74c69d));
    land.position.set(-0.065, 0.01, 0);
    const sea = new THREE.Mesh(track(new THREE.BoxGeometry(0.13, 0.014, 0.14)), createToonMaterial(0x38bdf8));
    sea.position.set(0.065, 0.007, 0);
    const arrow = new THREE.Mesh(track(new THREE.ConeGeometry(0.018, 0.05, 12)), createToonMaterial(0x0284c7));
    arrow.rotation.z = Math.PI / 2;
    arrow.position.set(-0.04, 0.08, 0);
    extraParticle = new LabParticleSystem({ mode: 'wind', spreadRadius: 0.12, riseHeight: 0.11 });
    group.add(land, sea, arrow, extraParticle.points);
    updateFn = (dt, elapsed) => {
      extraParticle?.update(dt, elapsed);
      arrow.position.x = -0.05 + Math.sin(elapsed * 2.5) * 0.03;
    };
  } else if (id === 'steel_pins') {
    // Shiny ferromagnetic steel dressmaker pins & thumbtacks scattered on a small mat (attracted to magnets!)
    const padMat = track(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.72 }));
    const matDisk = new THREE.Mesh(track(new THREE.CylinderGeometry(0.058, 0.06, 0.004, 24)), padMat);
    matDisk.position.y = 0.002;
    matDisk.userData.noOutline = true;
    group.add(matDisk);

    const steelMat = track(new THREE.MeshStandardMaterial({ color: 0xdbe4ee, metalness: 0.92, roughness: 0.16 }));
    const headColors = [0xef4444, 0x3b82f6, 0xf59e0b, 0x10b981, 0xa855f7, 0xf97316];
    const shaftGeo = track(new THREE.CylinderGeometry(0.0014, 0.0005, 0.038, 8));
    const headGeo = track(new THREE.SphereGeometry(0.0055, 10, 8));

    const pins: THREE.Group[] = [];
    for (let i = 0; i < 10; i++) {
      const pinG = new THREE.Group();
      const shaft = new THREE.Mesh(shaftGeo, steelMat);
      shaft.rotation.z = Math.PI / 2;
      shaft.position.x = 0.015;
      const head = new THREE.Mesh(headGeo, createToonMaterial(headColors[i % headColors.length]));
      head.position.x = -0.005;
      pinG.add(shaft, head);
      const ang = (i / 10) * Math.PI * 2 + 0.3;
      const r = 0.014 + (i % 3) * 0.013;
      pinG.position.set(Math.cos(ang) * r, 0.009, Math.sin(ang) * r);
      pinG.rotation.y = ang + 0.7;
      pinG.userData.homePos = pinG.position.clone();
      group.add(pinG);
      pins.push(pinG);
    }
    group.userData.ferromagnetic = true;
    group.userData.ferroPins = pins;
  } else if (id === 'steel_clips') {
    // Shiny chrome steel paperclips & iron nails (attracted & snapped to magnets!)
    const steelMat = track(new THREE.MeshStandardMaterial({ color: 0xd8e2ec, metalness: 0.94, roughness: 0.14 }));
    const nailMat = track(new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.88, roughness: 0.25 }));
    const clipGeo = track(new THREE.TorusGeometry(0.014, 0.0022, 8, 18));
    const nailGeo = track(new THREE.CylinderGeometry(0.0026, 0.001, 0.048, 8));
    const nailHeadGeo = track(new THREE.CylinderGeometry(0.006, 0.006, 0.0025, 10));

    for (let i = 0; i < 6; i++) {
      const clip = new THREE.Mesh(clipGeo, steelMat);
      clip.scale.set(1.55, 0.62, 1);
      clip.rotation.x = Math.PI / 2;
      clip.rotation.z = i * 0.7;
      clip.position.set((i - 2.5) * 0.018, 0.004 + (i % 2) * 0.003, ((i % 3) - 1) * 0.018);
      group.add(clip);
    }
    for (let i = 0; i < 4; i++) {
      const nailG = new THREE.Group();
      const body = new THREE.Mesh(nailGeo, nailMat);
      body.rotation.z = Math.PI / 2;
      const nh = new THREE.Mesh(nailHeadGeo, nailMat);
      nh.rotation.z = Math.PI / 2;
      nh.position.x = -0.024;
      nailG.add(body, nh);
      nailG.position.set(-0.02 + i * 0.016, 0.006, 0.032 - (i % 2) * 0.014);
      nailG.rotation.y = 0.4 * i - 0.5;
      group.add(nailG);
    }
    group.userData.ferromagnetic = true;
  } else if (id === 'iron_filings') {
    // Transparent acrylic Magnetic Field Observation Tray with 180 live 3D iron filing slivers!
    const trayFrame = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.24, 0.014, 0.18)),
      track(createPhysicalGlassMaterial({ color: 0xf4fbff, transmission: 0.82, roughness: 0.08, ior: 1.49 }))
    );
    trayFrame.position.y = 0.007;
    trayFrame.userData.noOutline = true;
    group.add(trayFrame);

    const rimMat = createToonMaterial(0x64748b);
    for (const [rx, rz, rw, rd] of [
      [0, -0.09, 0.246, 0.006],
      [0, 0.09, 0.246, 0.006],
      [-0.12, 0, 0.006, 0.186],
      [0.12, 0, 0.006, 0.186]
    ] as const) {
      const rMesh = new THREE.Mesh(track(new THREE.BoxGeometry(rw, 0.016, rd)), rimMat);
      rMesh.position.set(rx, 0.008, rz);
      group.add(rMesh);
    }

    const FILING_COUNT = 180;
    const fGeo = track(new THREE.BoxGeometry(0.011, 0.0018, 0.0022));
    const fMat = track(new THREE.MeshStandardMaterial({ color: 0x262d36, metalness: 0.82, roughness: 0.35 }));
    const instMesh = new THREE.InstancedMesh(fGeo, fMat, FILING_COUNT);
    instMesh.userData.noOutline = true;
    const baseOffsets: Array<{ x: number; z: number; randYaw: number }> = [];
    const dummy = new THREE.Object3D();
    for (let i = 0; i < FILING_COUNT; i++) {
      const col = i % 15;
      const row = Math.floor(i / 15);
      const bx = -0.10 + (col / 14) * 0.20 + (Math.random() - 0.5) * 0.011;
      const bz = -0.072 + (row / 11) * 0.144 + (Math.random() - 0.5) * 0.010;
      const ry = Math.random() * Math.PI;
      baseOffsets.push({ x: bx, z: bz, randYaw: ry });
      dummy.position.set(bx, 0.016, bz);
      dummy.rotation.set(0, ry, 0);
      dummy.updateMatrix();
      instMesh.setMatrixAt(i, dummy.matrix);
    }
    instMesh.instanceMatrix.needsUpdate = true;
    group.add(instMesh);

    // Expose live dipole field alignment callback so ToolInteractionSystem aligns all 180 iron filings in real time!
    group.userData.ironFilingsData = {
      instMesh,
      baseOffsets,
      dummy
    };
  } else if (id === 'resistor_kit') {
    // Detailed Axial Ceramic 4-Band Color-Coded Resistor mounted on classroom test base!
    const base = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.014, 0.056)), createToonMaterial(0x334155));
    base.position.y = 0.007;
    const leadMat = track(new THREE.MeshStandardMaterial({ color: 0xdbe4ee, metalness: 0.92, roughness: 0.18 }));
    const ceramic = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.012, 0.012, 0.052, 18)),
      createToonMaterial(0xe8c694)
    );
    ceramic.rotation.z = Math.PI / 2;
    ceramic.position.y = 0.026;
    const wire = new THREE.Mesh(track(new THREE.CylinderGeometry(0.0022, 0.0022, 0.095, 10)), leadMat);
    wire.rotation.z = Math.PI / 2;
    wire.position.y = 0.026;
    group.add(base, ceramic, wire);
    const bandCols = [0x8b4513, 0x111827, 0xdc2626, 0xf59e0b];
    bandCols.forEach((col, i) => {
      const band = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.0126, 0.0126, 0.0055, 18)),
        createToonMaterial(col)
      );
      band.rotation.z = Math.PI / 2;
      band.position.set(-0.016 + i * 0.0105, 0.026, 0);
      group.add(band);
    });
    for (const sx of [-0.044, 0.044]) {
      const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.005, 0.005, 0.022, 12)), leadMat);
      post.position.set(sx, 0.022, 0);
      group.add(post);
    }
  } else {
    return null;
  }

  group.traverse((ch) => {
    if ((ch as THREE.Mesh).isMesh) {
      ch.castShadow = true;
      ch.receiveShadow = true;
    }
  });
  addToonOutline(group, 1.032, 0x263238);
  snapBaseToTableTop(group);

  return {
    group,
    setTemperatureC: setTempFn,
    update: updateFn,
    dispose: () => {
      extraParticle?.dispose();
      disposables.forEach((d) => d.dispose());
    }
  };
}
