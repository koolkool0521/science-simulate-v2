import * as THREE from 'three';
import {
  type CircuitCornerConfig,
  type CircuitCornerMetrics,
  DEFAULT_CIRCUIT_CONFIG,
  solveCircuitCorner
} from '../core/circuitSim.ts';
import { addToonOutline, createPhysicalGlassMaterial, createToonMaterial, TABLE_TOP_Y } from './ToonMaterials.ts';

function makeCircuitSignTexture(title: string, sub: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 112;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0f2744';
  ctx.beginPath();
  ctx.roundRect(6, 6, 500, 100, 22);
  ctx.fill();
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 34px "Jua", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 48);
  ctx.fillStyle = '#bae6fd';
  ctx.font = 'bold 21px "Noto Sans KR", sans-serif';
  ctx.fillText(sub, 256, 86);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Interactive 3D Electrical Circuit Experiment Corner mounted on the right wing of the lab bench.
 * Combines 1-4 AA batteries (series/parallel), color-coded resistors (0/5/10/20/50 Ohm),
 * 1-2 glowing glass bulbs with live PointLight & brightness scaling, DC motor with spinning propeller,
 * animated knife switch, curved 3D wires with alligator clips, and glowing current-flow beads!
 */
export class CircuitCorner3D {
  public readonly root = new THREE.Group();
  private dynamicGroup = new THREE.Group();
  private config: CircuitCornerConfig = { ...DEFAULT_CIRCUIT_CONFIG };
  private metrics: CircuitCornerMetrics = solveCircuitCorner(this.config);

  private bulbFilaments: THREE.MeshStandardMaterial[] = [];
  private bulbGlassGlows: THREE.MeshBasicMaterial[] = [];
  private bulbLights: THREE.PointLight[] = [];
  private motorPropeller: THREE.Group | null = null;
  private switchBladePivot: THREE.Group | null = null;
  private flowCurve: THREE.CatmullRomCurve3 | null = null;
  private flowBeads: THREE.Mesh[] = [];
  private flowPhase = 0;
  private disposables: Array<{ dispose: () => void }> = [];

  // Dedicated Electrical Circuit Experiment Corner desk right beside the main bench (zero overlap with chemistry tools!)
  public static readonly BOARD_WORLD_POS = new THREE.Vector3(2.68, TABLE_TOP_Y, 0.08);

  constructor(scene: THREE.Scene) {
    this.root.name = 'CircuitCorner3D';
    this.root.position.copy(CircuitCorner3D.BOARD_WORLD_POS);
    this.buildStaticBoard();
    this.root.add(this.dynamicGroup);
    this.rebuildCircuit();
    scene.add(this.root);
  }

  getConfig(): CircuitCornerConfig {
    return { ...this.config };
  }

  getMetrics(): CircuitCornerMetrics {
    return { ...this.metrics };
  }

  updateConfig(patch: Partial<CircuitCornerConfig>): CircuitCornerMetrics {
    this.config = { ...this.config, ...patch };
    this.metrics = solveCircuitCorner(this.config);
    this.rebuildCircuit();
    return this.getMetrics();
  }

  private buildStaticBoard(): void {
    // Dedicated Electrical Circuit Corner lab table (epoxy top + warm oak legs to classroom floor y=-0.92)
    const deskTop = new THREE.Mesh(
      new THREE.BoxGeometry(1.16, 0.075, 0.88),
      new THREE.MeshStandardMaterial({ color: 0x3b4856, roughness: 0.72, metalness: 0.08 })
    );
    deskTop.position.set(0, -0.038, 0);
    deskTop.receiveShadow = true;
    deskTop.castShadow = true;
    this.root.add(deskTop);

    const deskTrim = new THREE.Mesh(
      new THREE.BoxGeometry(1.20, 0.082, 0.92),
      createToonMaterial(0xd4a373)
    );
    deskTrim.position.set(0, -0.044, 0);
    deskTrim.receiveShadow = true;
    this.root.add(deskTrim);

    const legMat = createToonMaterial(0xc68b59);
    for (const [lx, lz] of [
      [-0.50, -0.36],
      [0.50, -0.36],
      [-0.50, 0.36],
      [0.50, 0.36]
    ] as const) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.86, 0.065), legMat);
      leg.position.set(lx, -0.49, lz);
      leg.castShadow = true;
      leg.receiveShadow = true;
      this.root.add(leg);
    }

    // Warm maple wooden circuit board base with dark blue anti-static work mat
    const woodBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.92, 0.022, 0.62),
      createToonMaterial(0xd9a066)
    );
    woodBase.position.y = 0.011;
    woodBase.castShadow = true;
    woodBase.receiveShadow = true;

    const topMat = new THREE.MeshStandardMaterial({
      color: 0x132c45,
      roughness: 0.72,
      metalness: 0.08
    });
    const gridPlate = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.006, 0.56), topMat);
    gridPlate.position.y = 0.025;
    gridPlate.receiveShadow = true;

    // Corner brass binding feet
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xe6b800, metalness: 0.85, roughness: 0.25 });
    for (const [bx, bz] of [
      [-0.41, -0.26],
      [0.41, -0.26],
      [-0.41, 0.26],
      [0.41, 0.26]
    ] as const) {
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.014, 14), brassMat);
      bolt.position.set(bx, 0.032, bz);
      this.root.add(bolt);
    }

    // Raised angled Korean Circuit Corner nameplate at rear edge
    const signBack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.105, 0.016), createToonMaterial(0x1e293b));
    signBack.position.set(0, 0.082, -0.28);
    signBack.rotation.x = -0.22;
    const signFace = new THREE.Mesh(
      new THREE.PlaneGeometry(0.44, 0.095),
      new THREE.MeshBasicMaterial({ map: makeCircuitSignTexture('⚡ 전기회로 실험 코너', '건전지 · 저항 · 전구 · 모터 · 스위치') })
    );
    signFace.position.set(0, 0.082, -0.271);
    signFace.rotation.x = -0.22;

    this.root.add(woodBase, gridPlate, signBack, signFace);
  }

  private clearDynamic(): void {
    while (this.dynamicGroup.children.length > 0) {
      this.dynamicGroup.remove(this.dynamicGroup.children[0]);
    }
    this.disposables.forEach((d) => d.dispose());
    this.disposables = [];
    this.bulbFilaments = [];
    this.bulbGlassGlows = [];
    this.bulbLights = [];
    this.motorPropeller = null;
    this.switchBladePivot = null;
    this.flowBeads = [];
  }

  private track<T extends { dispose: () => void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  private buildBatteryUnit(x: number, z: number, rotY = 0): void {
    const g = new THREE.Group();
    g.position.set(x, 0.028, z);
    g.rotation.y = rotY;

    // Cradle holder
    const cradle = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.11, 0.016, 0.044)), createToonMaterial(0x334155));
    cradle.position.y = 0.008;
    // AA Cell green/gold body
    const cellBody = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.016, 0.016, 0.086, 20)),
      this.track(new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.32, metalness: 0.25 }))
    );
    cellBody.rotation.z = Math.PI / 2;
    cellBody.position.y = 0.026;
    // Gold positive band + brass nub (+X)
    const goldBand = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.0164, 0.0164, 0.022, 20)),
      this.track(new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.72, roughness: 0.22 }))
    );
    goldBand.rotation.z = Math.PI / 2;
    goldBand.position.set(0.028, 0.026, 0);
    const nub = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.006, 0.006, 0.008, 12)),
      this.track(new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.88, roughness: 0.18 }))
    );
    nub.rotation.z = Math.PI / 2;
    nub.position.set(0.046, 0.026, 0);
    // Red/Black terminals
    const plusTerm = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.005, 0.005, 0.024, 10)),
      createToonMaterial(0xef4444)
    );
    plusTerm.position.set(0.052, 0.022, 0);
    const minusTerm = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.005, 0.005, 0.024, 10)),
      createToonMaterial(0x1e293b)
    );
    minusTerm.position.set(-0.052, 0.022, 0);

    g.add(cradle, cellBody, goldBand, nub, plusTerm, minusTerm);
    addToonOutline(g, 1.025, 0x1e293b);
    this.dynamicGroup.add(g);
  }

  private buildResistorUnit(x: number, z: number): void {
    const g = new THREE.Group();
    g.position.set(x, 0.028, z);

    const base = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.14, 0.014, 0.068)), createToonMaterial(0x334155));
    base.position.y = 0.007;
    const metalMat = this.track(new THREE.MeshStandardMaterial({ color: 0xdbe4ee, metalness: 0.9, roughness: 0.2 }));
    for (const sx of [-0.054, 0.054]) {
      const post = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.006, 0.006, 0.028, 12)), metalMat);
      post.position.set(sx, 0.024, 0);
      g.add(post);
    }

    if (this.config.resistorOhm === 0) {
      // Straight copper jumper bridge (0 Ohm)
      const jumper = new THREE.Mesh(
        this.track(new THREE.CylinderGeometry(0.0032, 0.0032, 0.11, 10)),
        this.track(new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.88, roughness: 0.22 }))
      );
      jumper.rotation.z = Math.PI / 2;
      jumper.position.y = 0.032;
      g.add(base, jumper);
    } else {
      // Realistic ceramic resistor with IEC 4-band color code!
      const body = new THREE.Mesh(
        this.track(new THREE.CylinderGeometry(0.014, 0.014, 0.062, 18)),
        createToonMaterial(0xe8c694)
      );
      body.rotation.z = Math.PI / 2;
      body.position.y = 0.032;
      const lead = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.0024, 0.0024, 0.11, 10)), metalMat);
      lead.rotation.z = Math.PI / 2;
      lead.position.y = 0.032;
      g.add(base, body, lead);

      const bandMap: Record<number, number[]> = {
        5: [0x16a34a, 0x111827, 0xca8a04, 0xf59e0b], // 5 Ohm: Green Black Gold Gold
        10: [0x8b4513, 0x111827, 0x111827, 0xf59e0b], // 10 Ohm: Brown Black Black Gold
        20: [0xdc2626, 0x111827, 0x111827, 0xf59e0b], // 20 Ohm: Red Black Black Gold
        50: [0x16a34a, 0x111827, 0x111827, 0xf59e0b] // 50 Ohm: Green Black Black Gold
      };
      const cols = bandMap[this.config.resistorOhm] ?? bandMap[10];
      cols.forEach((col, i) => {
        const band = new THREE.Mesh(
          this.track(new THREE.CylinderGeometry(0.0148, 0.0148, 0.006, 18)),
          createToonMaterial(col)
        );
        band.rotation.z = Math.PI / 2;
        band.position.set(-0.019 + i * 0.0125, 0.032, 0);
        g.add(band);
      });
    }
    this.dynamicGroup.add(g);
  }

  private buildBulbUnit(x: number, z: number): void {
    const g = new THREE.Group();
    g.position.set(x, 0.028, z);

    const porcelain = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.042, 0.048, 0.022, 22)),
      createToonMaterial(0xf1f5f9)
    );
    porcelain.position.y = 0.011;
    const brassCollar = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.021, 0.022, 0.026, 18)),
      this.track(new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.85, roughness: 0.25 }))
    );
    brassCollar.position.y = 0.032;

    // Glowing coiled tungsten filament inside glass globe
    const filMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x64748b,
        emissive: 0xffb300,
        emissiveIntensity: 0,
        roughness: 0.3
      })
    );
    this.bulbFilaments.push(filMat);
    const filament = new THREE.Mesh(this.track(new THREE.TorusGeometry(0.012, 0.0026, 8, 18, Math.PI * 1.4)), filMat);
    filament.position.y = 0.072;
    filament.rotation.z = -0.7;

    // Inner luminous core halo
    const glowMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0xffeb80,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    this.bulbGlassGlows.push(glowMat);
    const innerGlow = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.033, 18, 14)), glowMat);
    innerGlow.position.y = 0.076;

    // Outer physical glass bulb dome
    const glass = new THREE.Mesh(
      this.track(new THREE.SphereGeometry(0.037, 24, 18)),
      this.track(createPhysicalGlassMaterial({ color: 0xfffef8, transmission: 0.9, roughness: 0.05 }))
    );
    glass.position.y = 0.076;
    glass.userData.noOutline = true;

    // Real dynamic PointLight illuminating the entire circuit board!
    const pLight = new THREE.PointLight(0xffe082, 0, 1.8, 1.6);
    pLight.position.set(0, 0.095, 0);
    this.bulbLights.push(pLight);

    g.add(porcelain, brassCollar, filament, innerGlow, glass, pLight);
    this.dynamicGroup.add(g);
  }

  private buildMotorUnit(x: number, z: number): void {
    const g = new THREE.Group();
    g.position.set(x, 0.028, z);

    const mount = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.11, 0.016, 0.075)), createToonMaterial(0x1e293b));
    mount.position.y = 0.008;
    const housing = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.030, 0.030, 0.078, 22)),
      this.track(new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.86, roughness: 0.24 }))
    );
    housing.rotation.z = Math.PI / 2;
    housing.position.y = 0.044;
    const endCap = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.029, 0.029, 0.014, 20)),
      createToonMaterial(0x0284c7)
    );
    endCap.rotation.z = Math.PI / 2;
    endCap.position.set(-0.042, 0.044, 0);
    const shaft = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.004, 0.004, 0.032, 12)),
      this.track(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, metalness: 0.94, roughness: 0.14 }))
    );
    shaft.rotation.z = Math.PI / 2;
    shaft.position.set(0.050, 0.044, 0);

    // Spinning 3-blade propeller fan!
    const prop = new THREE.Group();
    prop.position.set(0.064, 0.044, 0);
    const hub = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.010, 12, 10)), createToonMaterial(0xf59e0b));
    prop.add(hub);
    const bladeGeo = this.track(new THREE.BoxGeometry(0.004, 0.052, 0.016));
    const bladeMat = createToonMaterial(0x14b8a6);
    for (let i = 0; i < 3; i++) {
      const bWrap = new THREE.Group();
      bWrap.rotation.x = (i / 3) * Math.PI * 2;
      const blade = new THREE.Mesh(bladeGeo, bladeMat);
      blade.position.y = 0.030;
      blade.rotation.y = 0.26;
      bWrap.add(blade);
      prop.add(bWrap);
    }
    this.motorPropeller = prop;
    g.add(mount, housing, endCap, shaft, prop);
    this.dynamicGroup.add(g);
  }

  private buildKnifeSwitchUnit(x: number, z: number): void {
    const g = new THREE.Group();
    g.position.set(x, 0.028, z);

    const base = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.12, 0.016, 0.064)), createToonMaterial(0x1d4ed8));
    base.position.y = 0.008;
    const brassMat = this.track(new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.85, roughness: 0.22 }));
    const hingePost = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.016, 0.024, 0.016)), brassMat);
    hingePost.position.set(-0.038, 0.024, 0);
    const clipPost = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.016, 0.024, 0.016)), brassMat);
    clipPost.position.set(0.038, 0.024, 0);

    const bladePivot = new THREE.Group();
    bladePivot.position.set(-0.038, 0.032, 0);
    const blade = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.088, 0.007, 0.008)), brassMat);
    blade.position.set(0.044, 0, 0);
    const handle = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.008, 0.009, 0.028, 12)),
      createToonMaterial(0xef4444)
    );
    handle.rotation.z = Math.PI / 2;
    handle.position.set(0.095, 0.004, 0);
    bladePivot.add(blade, handle);
    bladePivot.rotation.z = this.config.switchClosed ? 0 : 0.62;
    this.switchBladePivot = bladePivot;

    g.add(base, hingePost, clipPost, bladePivot);
    this.dynamicGroup.add(g);
  }

  private buildCurvedWiresAndFlow(): void {
    // Closed rectangular circuit loop connecting Battery Bank -> Switch -> Resistor -> Bulb -> Motor -> Battery!
    const loopPts = [
      new THREE.Vector3(-0.32, 0.052, 0.16), // Battery bank front-left
      new THREE.Vector3(-0.02, 0.058, 0.19), // Switch
      new THREE.Vector3(0.28, 0.054, 0.16), // Resistor
      new THREE.Vector3(0.35, 0.058, -0.02), // Right bend
      new THREE.Vector3(0.22, 0.058, -0.14), // Motor
      new THREE.Vector3(-0.08, 0.062, -0.15), // Bulb(s)
      new THREE.Vector3(-0.34, 0.056, -0.06), // Left bend
      new THREE.Vector3(-0.32, 0.052, 0.16)
    ];

    const redCurve = new THREE.CatmullRomCurve3(loopPts.slice(0, 5));
    const blackCurve = new THREE.CatmullRomCurve3(loopPts.slice(4));
    const redWire = new THREE.Mesh(
      this.track(new THREE.TubeGeometry(redCurve, 44, 0.0048, 8, false)),
      createToonMaterial(0xe11d48)
    );
    const blackWire = new THREE.Mesh(
      this.track(new THREE.TubeGeometry(blackCurve, 44, 0.0048, 8, false)),
      createToonMaterial(0x1e293b)
    );
    this.dynamicGroup.add(redWire, blackWire);

    // Closed loop curve for glowing current flow beads!
    this.flowCurve = new THREE.CatmullRomCurve3(loopPts.slice(0, -1), true);
    const beadGeo = this.track(new THREE.SphereGeometry(0.0085, 10, 8));
    const beadMat = this.track(
      new THREE.MeshBasicMaterial({
        color: this.metrics.isOverheated ? 0xff5252 : 0x38bdf8,
        transparent: true,
        opacity: 0.92
      })
    );
    for (let i = 0; i < 22; i++) {
      const b = new THREE.Mesh(beadGeo, beadMat);
      b.visible = false;
      this.dynamicGroup.add(b);
      this.flowBeads.push(b);
    }
  }

  private rebuildCircuit(): void {
    this.clearDynamic();
    const c = this.config;

    // 1. Battery Bank (1..4 AA cells arranged visibly in Series or Parallel!)
    const n = c.batteryCount;
    for (let i = 0; i < n; i++) {
      if (c.batteryConnection === 'series') {
        const bx = -0.34 + (i % 2) * 0.125;
        const bz = 0.14 - Math.floor(i / 2) * 0.068;
        this.buildBatteryUnit(bx, bz, c.polarityReversed ? Math.PI : 0);
      } else {
        const bx = -0.29;
        const bz = 0.18 - i * 0.052;
        this.buildBatteryUnit(bx, bz, c.polarityReversed ? Math.PI : 0);
      }
    }

    // 2. Knife Switch (front center)
    this.buildKnifeSwitchUnit(0.02, 0.17);

    // 3. Resistor or Copper Jumper (front right)
    this.buildResistorUnit(0.28, 0.15);

    // 4. Light Bulb(s) (back center-left)
    if (c.hasBulb) {
      if (c.bulbCount === 1) {
        this.buildBulbUnit(-0.08, -0.14);
      } else if (c.bulbConnection === 'series') {
        this.buildBulbUnit(-0.16, -0.14);
        this.buildBulbUnit(0.02, -0.14);
      } else {
        this.buildBulbUnit(-0.08, -0.18);
        this.buildBulbUnit(-0.08, -0.08);
      }
    }

    // 5. DC Motor + Spinning Propeller (back right)
    if (c.hasMotor) {
      this.buildMotorUnit(0.24, -0.13);
    }

    // 6. Curved Insulated Wires + Current Flow Beads
    this.buildCurvedWiresAndFlow();
    this.applyVisualPowerState();
  }

  private applyVisualPowerState(): void {
    const m = this.metrics;
    const brNorm = Math.min(1.5, m.bulbBrightness_pct / 100);
    // Color temperature shifts smoothly from warm dim orange (1.5V) -> bright golden (3.0V) -> dazzling white-gold (4.5V+)
    const bulbColor =
      m.isOverheated
        ? 0xff5252
        : brNorm < 0.55
        ? 0xff9e3d
        : brNorm < 1.05
        ? 0xffe066
        : 0xfff9db;

    for (const fm of this.bulbFilaments) {
      fm.emissive.setHex(bulbColor);
      fm.emissiveIntensity = brNorm > 0.02 ? 0.8 + brNorm * 3.8 : 0;
    }
    for (const gm of this.bulbGlassGlows) {
      gm.color.setHex(bulbColor);
      gm.opacity = brNorm > 0.02 ? Math.min(0.88, 0.22 + brNorm * 0.45) : 0;
    }
    for (const pl of this.bulbLights) {
      pl.color.setHex(bulbColor);
      pl.intensity = brNorm > 0.02 ? brNorm * 3.2 : 0;
    }
  }

  update(dt: number, elapsed: number): void {
    const m = this.metrics;
    // Smooth knife switch animation
    if (this.switchBladePivot) {
      const targetZ = this.config.switchClosed ? 0 : 0.62;
      this.switchBladePivot.rotation.z = THREE.MathUtils.lerp(this.switchBladePivot.rotation.z, targetZ, Math.min(1, dt * 12));
    }

    // Smooth DC motor propeller rotation scaled by real RPM & polarity direction!
    if (this.motorPropeller && m.motorRpm > 0) {
      const radPerSec = (m.motorRpm / 60) * Math.PI * 2 * 0.35;
      this.motorPropeller.rotation.x += radPerSec * m.flowDirection * dt;
    }

    // Subtle filament shimmer when overheated
    if (m.isOverheated) {
      const flick = 1 + Math.sin(elapsed * 32) * 0.22;
      for (const pl of this.bulbLights) pl.intensity = 4.6 * flick;
    }

    // Animated current flow beads gliding along 3D wires proportionally to actual current I!
    if (this.flowCurve && this.flowBeads.length > 0) {
      const active = m.isCircuitClosed && m.totalCurrent_A > 0.01;
      if (active) {
        const speed = Math.min(1.3, 0.14 + m.totalCurrent_A * 0.72);
        this.flowPhase = (this.flowPhase + dt * speed * m.flowDirection + 10) % 1;
      }
      const n = this.flowBeads.length;
      for (let i = 0; i < n; i++) {
        const b = this.flowBeads[i];
        b.visible = active;
        if (active) {
          const u = (this.flowPhase + i / n) % 1;
          this.flowCurve.getPointAt(u, b.position);
        }
      }
    }
  }

  dispose(): void {
    this.clearDynamic();
    this.root.parent?.remove(this.root);
  }
}
