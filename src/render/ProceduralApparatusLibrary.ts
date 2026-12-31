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
  } else if (id === 'wind_blower') {
    // Tabletop Classroom Electric Wind Blower / Fan Machine (+X airflow nozzle, adjustable 0..3 speed!)
    const stand = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.024, 0.13)), createToonMaterial(0x1e293b));
    stand.position.y = 0.012;
    const neck = new THREE.Mesh(track(new THREE.CylinderGeometry(0.022, 0.03, 0.085, 16)), createToonMaterial(0x475569));
    neck.position.set(-0.01, 0.065, 0);
    // Cylindrical turbine housing pointing along +X
    const housing = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.082, 0.074, 0.115, 24, 1, true)),
      track(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.36, metalness: 0.25, side: THREE.DoubleSide }))
    );
    housing.rotation.z = Math.PI / 2;
    housing.position.set(0.01, 0.145, 0);
    const nozzleRim = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.082, 0.009, 10, 28)),
      createToonMaterial(0xfbbf24)
    );
    nozzleRim.rotation.y = Math.PI / 2;
    nozzleRim.position.set(0.068, 0.145, 0);
    const backCap = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.072, 0.072, 0.012, 22)),
      createToonMaterial(0x0f172a)
    );
    backCap.rotation.z = Math.PI / 2;
    backCap.position.set(-0.048, 0.145, 0);

    // Spinning 4-blade turbine rotor
    const rotorPivot = new THREE.Group();
    rotorPivot.position.set(0.022, 0.145, 0);
    const hub = new THREE.Mesh(track(new THREE.CylinderGeometry(0.018, 0.018, 0.028, 16)), createToonMaterial(0xf8fafc));
    hub.rotation.z = Math.PI / 2;
    rotorPivot.add(hub);
    const bladeMat = createToonMaterial(0x38bdf8);
    for (let b = 0; b < 4; b++) {
      const bWrap = new THREE.Group();
      bWrap.rotation.x = (b * Math.PI) / 2;
      const blade = new THREE.Mesh(track(new THREE.BoxGeometry(0.006, 0.062, 0.024)), bladeMat);
      blade.position.y = 0.036;
      blade.rotation.y = 0.42;
      bWrap.add(blade);
      rotorPivot.add(bWrap);
    }

    // 3 LED wind-level indicator dots on stand front
    const ledMats: THREE.MeshStandardMaterial[] = [];
    for (let i = 0; i < 3; i++) {
      const lm = track(
        new THREE.MeshStandardMaterial({ color: 0x334155, emissive: 0x22c55e, emissiveIntensity: i < 2 ? 1.4 : 0 })
      );
      ledMats.push(lm);
      const led = new THREE.Mesh(track(new THREE.SphereGeometry(0.007, 10, 8)), lm);
      led.position.set(-0.025 + i * 0.025, 0.026, 0.056);
      group.add(led);
    }

    // Animated airflow streamlines streaming out along +X
    const streamGroup = new THREE.Group();
    streamGroup.position.set(0.08, 0.145, 0);
    const streams: THREE.Mesh[] = [];
    const sMat = track(
      new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.55, depthWrite: false })
    );
    for (let s = 0; s < 6; s++) {
      const sm = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.005, 0.005)), sMat);
      const ang = (s / 6) * Math.PI * 2;
      sm.userData.baseY = Math.sin(ang) * 0.044;
      sm.userData.baseZ = Math.cos(ang) * 0.044;
      sm.userData.phase = s * 0.17;
      sm.userData.noOutline = true;
      streamGroup.add(sm);
      streams.push(sm);
    }

    group.add(stand, neck, housing, nozzleRim, backCap, rotorPivot, streamGroup);
    group.userData.windSpeedLevel = 2; // Default Level 2 (Medium Wind 8.0 m/s) so students see immediate airflow!
    group.userData.windLedMats = ledMats;

    updateFn = (dt, elapsed) => {
      const lvl = (group.userData.windSpeedLevel as number) ?? 0;
      const spd = lvl === 0 ? 0 : lvl === 1 ? 8 : lvl === 2 ? 17 : 28;
      rotorPivot.rotation.x += dt * spd;
      ledMats.forEach((lm, idx) => {
        lm.emissiveIntensity = idx < lvl ? 1.6 : 0;
        lm.color.setHex(idx < lvl ? 0x4ade80 : 0x334155);
      });
      streamGroup.visible = lvl > 0;
      if (lvl > 0) {
        sMat.opacity = 0.28 + lvl * 0.14;
        for (const sm of streams) {
          const t = ((elapsed * (0.9 + lvl * 0.65) + (sm.userData.phase as number)) % 1);
          sm.position.set(t * (0.55 + lvl * 0.18), (sm.userData.baseY as number) * (1 + t * 0.9), (sm.userData.baseZ as number) * (1 + t * 0.9));
        }
      }
    };
  } else if (id === 'paper_pieces') {
    // 8 colorful lightweight origami paper pieces that flutter, lift & blow away in wind!
    const paperCols = [0xff6b6b, 0xffd43b, 0x4dabf7, 0x69db7c, 0xda77f2, 0xffa94d, 0x63e6be, 0xf783ac];
    const pieces: THREE.Mesh[] = [];
    paperCols.forEach((col, i) => {
      const p = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.036, 0.0018, 0.028)),
        createToonMaterial(col)
      );
      const bx = -0.055 + (i % 4) * 0.036 + ((i % 2) * 0.008 - 0.004);
      const bz = -0.028 + Math.floor(i / 4) * 0.048 + ((i % 3) * 0.005);
      p.position.set(bx, 0.003 + (i % 3) * 0.0015, bz);
      p.rotation.y = (i * 0.55) - 0.8;
      p.userData.homePos = p.position.clone();
      p.userData.homeYaw = p.rotation.y;
      pieces.push(p);
      group.add(p);
    });
    group.userData.isLightWindObject = true;
    group.userData.lightKind = 'paper';
    group.userData.windFlutter = 0;
    updateFn = (dt, elapsed) => {
      const fl = (group.userData.windFlutter as number) ?? 0;
      if (fl > 0.02) {
        pieces.forEach((p, idx) => {
          const home = p.userData.homePos as THREE.Vector3;
          p.position.y = home.y + Math.abs(Math.sin(elapsed * 14 + idx * 1.1)) * 0.065 * fl;
          p.rotation.x = Math.sin(elapsed * 12 + idx) * 0.85 * fl;
          p.rotation.z = Math.cos(elapsed * 11 + idx * 0.7) * 0.75 * fl;
        });
        group.userData.windFlutter = Math.max(0, fl - dt * 1.4);
      } else {
        pieces.forEach((p) => {
          const home = p.userData.homePos as THREE.Vector3;
          p.position.y += (home.y - p.position.y) * Math.min(1, dt * 8);
          p.rotation.x *= Math.max(0, 1 - dt * 8);
          p.rotation.z *= Math.max(0, 1 - dt * 8);
        });
      }
    };
  } else if (id === 'powder_pile') {
    // Open salt/starch experimental powder mound on a thin paper sheet — blows & scatters if unshielded!
    const sheet = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.11, 0.0014, 0.11)),
      createToonMaterial(0xfefce8)
    );
    sheet.position.y = 0.001;
    const mound = new THREE.Mesh(
      track(new THREE.ConeGeometry(0.036, 0.028, 20)),
      track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.92 }))
    );
    mound.position.y = 0.015;
    const grains: THREE.Mesh[] = [];
    const gMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }));
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const r = 0.022 + (i % 4) * 0.008;
      const gr = new THREE.Mesh(track(new THREE.SphereGeometry(0.0036, 7, 6)), gMat);
      gr.position.set(Math.cos(a) * r, 0.004, Math.sin(a) * r);
      gr.userData.homePos = gr.position.clone();
      grains.push(gr);
      group.add(gr);
    }
    group.add(sheet, mound);
    group.userData.isLightWindObject = true;
    group.userData.lightKind = 'powder';
    group.userData.windFlutter = 0;
    updateFn = (dt, elapsed) => {
      const fl = (group.userData.windFlutter as number) ?? 0;
      mound.scale.y = Math.max(0.32, 1 - fl * 0.55);
      mound.scale.x = 1 + fl * 0.45;
      mound.scale.z = 1 + fl * 0.45;
      if (fl > 0.02) {
        grains.forEach((gr, idx) => {
          const home = gr.userData.homePos as THREE.Vector3;
          gr.position.y = home.y + Math.abs(Math.sin(elapsed * 16 + idx * 0.9)) * 0.075 * fl;
        });
        group.userData.windFlutter = Math.max(0, fl - dt * 1.1);
      } else {
        grains.forEach((gr) => {
          const home = gr.userData.homePos as THREE.Vector3;
          gr.position.y += (home.y - gr.position.y) * Math.min(1, dt * 6);
        });
      }
    };
  } else if (id === 'plant_cell') {
    // Anatomically accurate hexagonal cutaway 3D Plant Cell Model (replaces mismatched cartoon GLB!)
    const wallShape = new THREE.Shape();
    const rOuter = 0.098;
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 + Math.PI / 6;
      const x = Math.cos(a) * rOuter;
      const y = Math.sin(a) * rOuter;
      if (i === 0) wallShape.moveTo(x, y);
      else wallShape.lineTo(x, y);
    }
    wallShape.closePath();

    // Rigid outer green Cell Wall (세포벽)
    const wallGeo = track(
      new THREE.ExtrudeGeometry(wallShape, { depth: 0.068, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.007, bevelSegments: 3 })
    );
    const cellWall = new THREE.Mesh(
      wallGeo,
      track(new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 0.45, metalness: 0.06 }))
    );
    cellWall.name = 'plant_cell_wall';
    cellWall.rotation.x = -Math.PI / 2;
    cellWall.position.y = 0.025;

    // Inner Cell Membrane + pale green cytoplasm basin (세포막 · 세포질)
    const memShape = new THREE.Shape();
    const rInner = 0.084;
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 + Math.PI / 6;
      const x = Math.cos(a) * rInner;
      const y = Math.sin(a) * rInner;
      if (i === 0) memShape.moveTo(x, y);
      else memShape.lineTo(x, y);
    }
    memShape.closePath();
    const membrane = new THREE.Mesh(
      track(new THREE.ExtrudeGeometry(memShape, { depth: 0.064, bevelEnabled: false })),
      track(new THREE.MeshStandardMaterial({ color: 0xc5e1a5, roughness: 0.52 }))
    );
    membrane.name = 'cell_membrane_cytoplasm';
    membrane.rotation.x = -Math.PI / 2;
    membrane.position.y = 0.032;

    // Large translucent sky-blue Central Vacuole (중앙 액포)
    const vacuole = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.044, 22, 16)),
      track(createPhysicalGlassMaterial({ color: 0x67e8f9, transmission: 0.72, roughness: 0.12, ior: 1.36 }))
    );
    vacuole.name = 'central_vacuole';
    vacuole.scale.set(1.25, 0.58, 0.92);
    vacuole.position.set(0.016, 0.098, 0.012);
    vacuole.userData.noOutline = true;

    // Prominent purple spherical Nucleus + darker Nucleolus (핵 · 인)
    const nucleus = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.027, 22, 18)),
      track(new THREE.MeshStandardMaterial({ color: 0x7e22ce, roughness: 0.36, metalness: 0.08 }))
    );
    nucleus.name = 'cell_nucleus';
    nucleus.position.set(-0.044, 0.104, -0.022);
    const nucleolus = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.011, 14, 12)),
      track(new THREE.MeshStandardMaterial({ color: 0x3b0764, roughness: 0.3 }))
    );
    nucleolus.name = 'cell_nucleus_core';
    nucleolus.position.set(-0.042, 0.114, -0.018);

    // 6 bright green oval Chloroplasts with internal grana stacks (엽록체)
    const chloroMat = track(new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.34, metalness: 0.05 }));
    const granaMat = track(new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.4 }));
    const chloroSpots: Array<[number, number, number]> = [
      [-0.048, 0.099, 0.036],
      [0.052, 0.099, -0.038],
      [0.056, 0.099, 0.032],
      [-0.008, 0.099, -0.056],
      [0.012, 0.099, 0.058],
      [-0.056, 0.099, 0.006]
    ];
    chloroSpots.forEach(([cx, cy, cz], idx) => {
      const ch = new THREE.Mesh(track(new THREE.SphereGeometry(0.014, 14, 10)), chloroMat);
      ch.name = `chloroplast_${idx + 1}`;
      ch.scale.set(1.45, 0.58, 0.85);
      ch.position.set(cx, cy, cz);
      ch.rotation.y = idx * 0.9;
      group.add(ch);
      const gr = new THREE.Mesh(track(new THREE.CylinderGeometry(0.006, 0.006, 0.009, 10)), granaMat);
      gr.name = `chloroplast_grana_${idx + 1}`;
      gr.position.set(cx, cy + 0.005, cz);
      group.add(gr);
    });

    // 3 warm orange Mitochondria (미토콘드리아)
    const mitoMat = track(new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.4 }));
    for (const [mx, mz, rot] of [
      [-0.022, 0.046, 0.5],
      [0.046, -0.008, -0.7],
      [-0.014, -0.032, 1.1]
    ] as const) {
      const mito = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.006, 0.014, 6, 10)), mitoMat);
      mito.name = 'mitochondria';
      mito.rotation.set(Math.PI / 2, rot, 0);
      mito.position.set(mx, 0.10, mz);
      group.add(mito);
    }

    // Museum-style classroom display base pedestal
    const pedestal = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.088, 0.098, 0.022, 24)),
      createToonMaterial(0x1e293b)
    );
    pedestal.position.y = 0.011;
    group.add(pedestal, cellWall, membrane, vacuole, nucleus, nucleolus);
  } else if (id === 'flower_anatomy') {
    // Anatomically accurate 3D Longitudinal Cutaway Flower Model (replaces weird cartoon GLB!)
    const stand = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.064, 0.074, 0.018, 22)),
      createToonMaterial(0x1e293b)
    );
    stand.position.y = 0.009;
    const stem = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.010, 0.012, 0.095, 14)),
      track(new THREE.MeshStandardMaterial({ color: 0x3f8f3d, roughness: 0.52 }))
    );
    stem.name = 'flower_stem';
    stem.position.y = 0.062;

    // Swollen green Receptacle (꽃받기) + 5 curved Sepals (꽃받침)
    const receptacle = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.024, 18, 14)),
      track(new THREE.MeshStandardMaterial({ color: 0x4caf50, roughness: 0.48 }))
    );
    receptacle.name = 'flower_sepal_receptacle';
    receptacle.scale.set(1.1, 0.72, 1.1);
    receptacle.position.y = 0.112;

    const sepalMat = track(new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 0.5, side: THREE.DoubleSide }));
    for (let s = 0; s < 5; s++) {
      const ang = (s / 5) * Math.PI * 2 + 0.3;
      const sep = new THREE.Mesh(track(new THREE.ConeGeometry(0.016, 0.056, 8)), sepalMat);
      sep.name = `sepal_${s + 1}`;
      sep.scale.set(1, 1, 0.32);
      sep.position.set(Math.cos(ang) * 0.036, 0.106, Math.sin(ang) * 0.036);
      sep.rotation.set(Math.sin(ang) * 1.18, -ang, -Math.cos(ang) * 1.18);
      group.add(sep);
    }

    // 5 sculpted curved coral-pink Petals (꽃잎 — front petal omitted slightly for cutaway view of ovary!)
    const petalMat = track(
      new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0xbe185d, emissiveIntensity: 0.08, roughness: 0.38, side: THREE.DoubleSide })
    );
    for (let p = 0; p < 5; p++) {
      const ang = -0.35 + (p / 4) * (Math.PI * 1.38) + Math.PI * 0.15;
      const pWrap = new THREE.Group();
      pWrap.position.y = 0.122;
      pWrap.rotation.y = ang;
      const petal = new THREE.Mesh(track(new THREE.SphereGeometry(0.044, 16, 14)), petalMat);
      petal.name = `petal_${p + 1}`;
      petal.scale.set(0.74, 1.38, 0.14);
      petal.position.set(0, 0.046, -0.046);
      petal.rotation.x = -0.58;
      pWrap.add(petal);
      group.add(pWrap);
    }

    // Central Pistil (암술): swollen cutaway Ovary (씨방) + 6 cream Ovules (밑씨) + Style (암술대) + Stigma (암술머리)
    const ovaryOuter = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.025, 20, 16, 0, Math.PI * 1.35)),
      track(new THREE.MeshStandardMaterial({ color: 0x86efac, roughness: 0.42, side: THREE.DoubleSide }))
    );
    ovaryOuter.name = 'pistil_ovary';
    ovaryOuter.scale.set(1.0, 1.28, 1.0);
    ovaryOuter.rotation.y = Math.PI * 0.82;
    ovaryOuter.position.y = 0.142;

    const ovuleMat = track(new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.35 }));
    for (let ov = 0; ov < 6; ov++) {
      const col = ov % 2 === 0 ? -0.008 : 0.008;
      const row = 0.128 + Math.floor(ov / 2) * 0.013;
      const ovule = new THREE.Mesh(track(new THREE.SphereGeometry(0.0052, 10, 8)), ovuleMat);
      ovule.name = `pistil_ovule_${ov + 1}`;
      ovule.position.set(col, row, 0.006);
      group.add(ovule);
    }

    const style = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.006, 0.008, 0.068, 12)),
      track(new THREE.MeshStandardMaterial({ color: 0xbef264, roughness: 0.4 }))
    );
    style.name = 'pistil_style';
    style.position.y = 0.198;

    const stigma = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.013, 14, 12)),
      track(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 }))
    );
    stigma.name = 'pistil_stigma';
    stigma.scale.set(1.25, 0.72, 1.25);
    stigma.position.y = 0.236;

    // 6 slender Stamens (수술: 수술대 + 황금색 꽃밥/꽃가루)
    const filMat = track(new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.45 }));
    const antherMat = track(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45 }));
    for (let st = 0; st < 6; st++) {
      const ang = (st / 6) * Math.PI * 2 + 0.25;
      const sWrap = new THREE.Group();
      sWrap.position.y = 0.125;
      sWrap.rotation.y = ang;
      const filament = new THREE.Mesh(track(new THREE.CylinderGeometry(0.0024, 0.003, 0.088, 8)), filMat);
      filament.name = `stamen_filament_${st + 1}`;
      filament.position.set(0.026, 0.044, 0);
      filament.rotation.z = -0.32;
      const anther = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.0062, 0.012, 6, 10)), antherMat);
      anther.name = `stamen_anther_${st + 1}`;
      anther.position.set(0.042, 0.086, 0);
      anther.rotation.z = 0.45;
      sWrap.add(filament, anther);
      group.add(sWrap);
    }

    group.add(stand, stem, receptacle, ovaryOuter, style, stigma);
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
