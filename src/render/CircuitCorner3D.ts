import * as THREE from 'three';
import {
  type CircuitBoardComponent,
  type CircuitBoardState,
  type CircuitGraphSolution,
  createPresetCircuitBoard,
  getTerminalBoardPos,
  solveCircuitGraph,
  type TerminalId
} from '../core/circuitGraphSolver.ts';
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

function makeTerminalSignTexture(symbol: string, bgHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.beginPath();
  ctx.arc(32, 32, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 42px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbol, 32, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface ActiveWireFlow {
  curve: THREE.CatmullRomCurve3;
  beads: THREE.Mesh[];
  forward: boolean;
  speed: number;
}

interface ActiveMotorProp {
  pivot: THREE.Group;
  rpm: number;
  dir: 1 | -1;
}

/**
 * Interactive 3D Electrical Circuit Experiment Corner mounted on its dedicated right-wing lab desk.
 * Renders arbitrary live CircuitBoardState graphs (dragged components + separated +/- terminal posts +
 * terminal-to-terminal curved 3D wires + individual per-bulb brightness & PointLights + spinning motors +
 * glowing current-flow beads along every live wire!).
 */
export class CircuitCorner3D {
  public readonly root = new THREE.Group();
  private dynamicGroup = new THREE.Group();
  private config: CircuitCornerConfig = { ...DEFAULT_CIRCUIT_CONFIG };
  private metrics: CircuitCornerMetrics = solveCircuitCorner(this.config);

  private boardState: CircuitBoardState = createPresetCircuitBoard('two_batteries_series');
  private boardSolution: CircuitGraphSolution = solveCircuitGraph(this.boardState);

  private motorProps: ActiveMotorProp[] = [];
  private wireFlows: ActiveWireFlow[] = [];
  private flowPhase = 0;
  private disposables: Array<{ dispose: () => void }> = [];

  // Dedicated Electrical Circuit Experiment Corner desk right beside the main bench (zero overlap with chemistry tools!)
  public static readonly BOARD_WORLD_POS = new THREE.Vector3(2.68, TABLE_TOP_Y, 0.08);
  private static readonly BOARD_SPAN_X = 0.78;
  private static readonly BOARD_SPAN_Z = 0.48;

  constructor(scene: THREE.Scene) {
    this.root.name = 'CircuitCorner3D';
    this.root.position.copy(CircuitCorner3D.BOARD_WORLD_POS);
    this.buildStaticBoard();
    this.root.add(this.dynamicGroup);
    this.rebuildFromBoardGraph();
    scene.add(this.root);
  }

  getConfig(): CircuitCornerConfig {
    return { ...this.config };
  }

  getMetrics(): CircuitCornerMetrics {
    return { ...this.metrics };
  }

  getBoardState(): CircuitBoardState {
    return structuredClone(this.boardState);
  }

  getBoardSolution(): CircuitGraphSolution {
    return this.boardSolution;
  }

  setBoardState(nextBoard: CircuitBoardState): CircuitGraphSolution {
    this.boardState = structuredClone(nextBoard);
    this.boardSolution = solveCircuitGraph(this.boardState);
    this.rebuildFromBoardGraph();
    return this.boardSolution;
  }

  /**
   * Backward-compatible preset config updater — converts simple config into a real board graph too!
   */
  updateConfig(patch: Partial<CircuitCornerConfig>): CircuitCornerMetrics {
    this.config = { ...this.config, ...patch };
    this.metrics = solveCircuitCorner(this.config);
    // Sync a clean equivalent board graph so 3D view & drag-board stay 100% unified!
    const preset =
      this.config.batteryConnection === 'parallel' && this.config.batteryCount >= 2
        ? 'two_batteries_parallel'
        : this.config.resistorOhm > 0
        ? 'motor_resistor'
        : this.config.batteryCount >= 2
        ? 'two_batteries_series'
        : 'basic_series';
    const b = createPresetCircuitBoard(preset);
    for (const c of b.components) {
      if (c.type === 'switch') c.switchClosed = this.config.switchClosed;
      if (c.type === 'resistor' && this.config.resistorOhm > 0) c.resistorOhm = this.config.resistorOhm as 5 | 10 | 20 | 50;
    }
    this.setBoardState(b);
    return this.getMetrics();
  }

  private boardToLocalXZ(nx: number, ny: number): { x: number; z: number } {
    return {
      x: (nx - 0.5) * CircuitCorner3D.BOARD_SPAN_X,
      z: (ny - 0.5) * CircuitCorner3D.BOARD_SPAN_Z
    };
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
    const woodBase = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.022, 0.62), createToonMaterial(0xd9a066));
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

    const signBack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.105, 0.016), createToonMaterial(0x1e293b));
    signBack.position.set(0, 0.082, -0.28);
    signBack.rotation.x = -0.22;
    const signFace = new THREE.Mesh(
      new THREE.PlaneGeometry(0.44, 0.095),
      new THREE.MeshBasicMaterial({ map: makeCircuitSignTexture('⚡ 전기회로 실험 코너', '드래그 조립 · +/− 단자 연결 · 그림판 회로') })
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
    this.motorProps = [];
    this.wireFlows = [];
  }

  private track<T extends { dispose: () => void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  private addTerminalPost(parent: THREE.Group, lx: number, colorHex: number, symbol?: '+' | '−'): void {
    const post = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.0062, 0.0062, 0.026, 12)),
      createToonMaterial(colorHex)
    );
    post.position.set(lx, 0.024, 0);
    const cap = new THREE.Mesh(
      this.track(new THREE.SphereGeometry(0.0082, 12, 10)),
      this.track(new THREE.MeshStandardMaterial({ color: 0xfef08a, metalness: 0.85, roughness: 0.2 }))
    );
    cap.position.set(lx, 0.038, 0);
    parent.add(post, cap);

    if (symbol) {
      const badgeTex = this.track(makeTerminalSignTexture(symbol, symbol === '+' ? '#dc2626' : '#2563eb'));
      const badge = new THREE.Mesh(
        this.track(new THREE.PlaneGeometry(0.022, 0.022)),
        this.track(new THREE.MeshBasicMaterial({ map: badgeTex, transparent: true }))
      );
      badge.rotation.x = -Math.PI / 2;
      badge.position.set(lx, 0.012, 0.026);
      badge.userData.noOutline = true;
      parent.add(badge);
    }
  }

  private buildComponentMesh(comp: CircuitBoardComponent): void {
    const { x, z } = this.boardToLocalXZ(comp.x, comp.y);
    const g = new THREE.Group();
    g.position.set(x, 0.028, z);
    // Board +Y is +Z, so positive 2D rotationDeg rotates clockwise in XZ => -rotRad around Y
    g.rotation.y = (-comp.rotationDeg * Math.PI) / 180;

    const cm = this.boardSolution.compMetrics[comp.id];

    if (comp.type === 'battery') {
      const cradle = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.118, 0.016, 0.048)), createToonMaterial(0x334155));
      cradle.position.y = 0.008;
      const cellBody = new THREE.Mesh(
        this.track(new THREE.CylinderGeometry(0.0155, 0.0155, 0.082, 20)),
        this.track(new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.32, metalness: 0.25 }))
      );
      cellBody.rotation.z = Math.PI / 2;
      cellBody.position.y = 0.025;
      const goldBand = new THREE.Mesh(
        this.track(new THREE.CylinderGeometry(0.016, 0.016, 0.022, 20)),
        this.track(new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.72, roughness: 0.22 }))
      );
      goldBand.rotation.z = Math.PI / 2;
      goldBand.position.set(0.025, 0.025, 0);
      const nub = new THREE.Mesh(
        this.track(new THREE.CylinderGeometry(0.0058, 0.0058, 0.008, 12)),
        this.track(new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.88, roughness: 0.18 }))
      );
      nub.rotation.z = Math.PI / 2;
      nub.position.set(0.044, 0.025, 0);
      g.add(cradle, cellBody, goldBand, nub);
      // Distinct separated Red (+) and Blue (−) binding posts!
      this.addTerminalPost(g, 0.053, 0xef4444, '+');
      this.addTerminalPost(g, -0.053, 0x2563eb, '−');
      addToonOutline(g, 1.025, 0x1e293b);
    } else if (comp.type === 'bulb') {
      const brNorm = Math.min(1.5, (cm?.brightness_pct ?? 0) / 100);
      const bulbColor = this.boardSolution.isShortCircuit
        ? 0xff5252
        : brNorm < 0.55
        ? 0xff9e3d
        : brNorm < 1.05
        ? 0xffe066
        : 0xfff9db;

      const base = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.102, 0.015, 0.062)), createToonMaterial(0xe2e8f0));
      base.position.y = 0.0075;
      const brassCollar = new THREE.Mesh(
        this.track(new THREE.CylinderGeometry(0.019, 0.020, 0.024, 18)),
        this.track(new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.85, roughness: 0.25 }))
      );
      brassCollar.position.y = 0.026;

      const filMat = this.track(
        new THREE.MeshStandardMaterial({
          color: 0x64748b,
          emissive: bulbColor,
          emissiveIntensity: brNorm > 0.02 ? 0.9 + brNorm * 3.8 : 0,
          roughness: 0.3
        })
      );
      const filament = new THREE.Mesh(this.track(new THREE.TorusGeometry(0.011, 0.0025, 8, 18, Math.PI * 1.4)), filMat);
      filament.position.y = 0.064;
      filament.rotation.z = -0.7;

      const glowMat = this.track(
        new THREE.MeshBasicMaterial({
          color: bulbColor,
          transparent: true,
          opacity: brNorm > 0.02 ? Math.min(0.88, 0.22 + brNorm * 0.45) : 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      const innerGlow = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.030, 16, 14)), glowMat);
      innerGlow.position.y = 0.068;
      innerGlow.userData.noOutline = true;

      const glass = new THREE.Mesh(
        this.track(new THREE.SphereGeometry(0.034, 22, 16)),
        this.track(createPhysicalGlassMaterial({ color: 0xfffef8, transmission: 0.9, roughness: 0.05 }))
      );
      glass.position.y = 0.068;
      glass.userData.noOutline = true;

      const pLight = new THREE.PointLight(bulbColor, brNorm > 0.02 ? brNorm * 3.0 : 0, 1.6, 1.6);
      pLight.position.set(0, 0.088, 0);

      g.add(base, brassCollar, filament, innerGlow, glass, pLight);
      this.addTerminalPost(g, 0.045, 0xf59e0b);
      this.addTerminalPost(g, -0.045, 0xf59e0b);
    } else if (comp.type === 'motor') {
      const mount = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.106, 0.015, 0.068)), createToonMaterial(0x1e293b));
      mount.position.y = 0.0075;
      const housing = new THREE.Mesh(
        this.track(new THREE.CylinderGeometry(0.025, 0.025, 0.068, 20)),
        this.track(new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.86, roughness: 0.24 }))
      );
      housing.rotation.z = Math.PI / 2;
      housing.position.y = 0.038;
      const endCap = new THREE.Mesh(
        this.track(new THREE.CylinderGeometry(0.024, 0.024, 0.012, 18)),
        createToonMaterial(0x0284c7)
      );
      endCap.rotation.z = Math.PI / 2;
      endCap.position.set(-0.036, 0.038, 0);
      const shaft = new THREE.Mesh(
        this.track(new THREE.CylinderGeometry(0.0038, 0.0038, 0.028, 12)),
        this.track(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, metalness: 0.94, roughness: 0.14 }))
      );
      shaft.rotation.z = Math.PI / 2;
      shaft.position.set(0.042, 0.038, 0);

      const prop = new THREE.Group();
      prop.position.set(0.054, 0.038, 0);
      prop.add(new THREE.Mesh(this.track(new THREE.SphereGeometry(0.009, 10, 8)), createToonMaterial(0xf59e0b)));
      const bladeGeo = this.track(new THREE.BoxGeometry(0.004, 0.046, 0.014));
      const bladeMat = createToonMaterial(0x14b8a6);
      for (let i = 0; i < 3; i++) {
        const bWrap = new THREE.Group();
        bWrap.rotation.x = (i / 3) * Math.PI * 2;
        const blade = new THREE.Mesh(bladeGeo, bladeMat);
        blade.position.y = 0.026;
        blade.rotation.y = 0.26;
        bWrap.add(blade);
        prop.add(bWrap);
      }
      this.motorProps.push({
        pivot: prop,
        rpm: cm?.motorRpm ?? 0,
        dir: cm?.motorDir ?? 1
      });
      g.add(mount, housing, endCap, shaft, prop);
      this.addTerminalPost(g, 0.045, 0xef4444, '+');
      this.addTerminalPost(g, -0.045, 0x2563eb, '−');
    } else if (comp.type === 'resistor') {
      const base = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.112, 0.014, 0.056)), createToonMaterial(0x334155));
      base.position.y = 0.007;
      const body = new THREE.Mesh(
        this.track(new THREE.CylinderGeometry(0.013, 0.013, 0.056, 18)),
        createToonMaterial(0xe8c694)
      );
      body.rotation.z = Math.PI / 2;
      body.position.y = 0.032;
      const lead = new THREE.Mesh(
        this.track(new THREE.CylinderGeometry(0.0024, 0.0024, 0.092, 10)),
        this.track(new THREE.MeshStandardMaterial({ color: 0xdbe4ee, metalness: 0.9, roughness: 0.2 }))
      );
      lead.rotation.z = Math.PI / 2;
      lead.position.y = 0.032;
      g.add(base, body, lead);
      const bandMap: Record<number, number[]> = {
        5: [0x16a34a, 0x111827, 0xca8a04, 0xf59e0b],
        10: [0x8b4513, 0x111827, 0x111827, 0xf59e0b],
        20: [0xdc2626, 0x111827, 0x111827, 0xf59e0b],
        50: [0x16a34a, 0x111827, 0x111827, 0xf59e0b]
      };
      const cols = bandMap[comp.resistorOhm ?? 10] ?? bandMap[10];
      cols.forEach((col, i) => {
        const band = new THREE.Mesh(
          this.track(new THREE.CylinderGeometry(0.0136, 0.0136, 0.0055, 16)),
          createToonMaterial(col)
        );
        band.rotation.z = Math.PI / 2;
        band.position.set(-0.017 + i * 0.011, 0.032, 0);
        g.add(band);
      });
      this.addTerminalPost(g, 0.045, 0x94a3b8);
      this.addTerminalPost(g, -0.045, 0x94a3b8);
    } else if (comp.type === 'switch') {
      const closed = comp.switchClosed !== false;
      const base = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.112, 0.015, 0.058)), createToonMaterial(0x1d4ed8));
      base.position.y = 0.0075;
      const brassMat = this.track(new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.85, roughness: 0.22 }));
      const hinge = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.014, 0.022, 0.014)), brassMat);
      hinge.position.set(-0.034, 0.022, 0);
      const clip = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.014, 0.022, 0.014)), brassMat);
      clip.position.set(0.034, 0.022, 0);

      const bladePivot = new THREE.Group();
      bladePivot.position.set(-0.034, 0.030, 0);
      const blade = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.078, 0.006, 0.007)), brassMat);
      blade.position.set(0.039, 0, 0);
      const handle = new THREE.Mesh(
        this.track(new THREE.CylinderGeometry(0.007, 0.008, 0.024, 10)),
        createToonMaterial(0xef4444)
      );
      handle.rotation.z = Math.PI / 2;
      handle.position.set(0.084, 0.003, 0);
      bladePivot.add(blade, handle);
      bladePivot.rotation.z = closed ? 0 : 0.62;
      g.add(base, hinge, clip, bladePivot);
      this.addTerminalPost(g, 0.045, 0xf59e0b);
      this.addTerminalPost(g, -0.045, 0xf59e0b);
    }

    this.dynamicGroup.add(g);
  }

  private buildWireMesh(
    pA: { x: number; z: number },
    pB: { x: number; z: number },
    colorHex: string,
    active: boolean,
    forward: boolean,
    current_A: number
  ): void {
    const start = new THREE.Vector3(pA.x, 0.064, pA.z);
    const end = new THREE.Vector3(pB.x, 0.064, pB.z);
    const dist = start.distanceTo(end);
    const archH = Math.min(0.115, 0.072 + dist * 0.085);
    const mid = start.clone().lerp(end, 0.5);
    mid.y = archH;
    const curve = new THREE.CatmullRomCurve3([start, mid, end]);

    const parsedCol = Number.parseInt(colorHex.replace('#', ''), 16);
    const wireMat = createToonMaterial(Number.isNaN(parsedCol) ? 0xef4444 : parsedCol);
    const wireMesh = new THREE.Mesh(this.track(new THREE.TubeGeometry(curve, 22, 0.0044, 8, false)), wireMat);
    this.dynamicGroup.add(wireMesh);

    if (active) {
      const beadCount = Math.max(2, Math.min(7, Math.round(dist * 14)));
      const beadGeo = this.track(new THREE.SphereGeometry(0.0075, 8, 6));
      const beadMat = this.track(
        new THREE.MeshBasicMaterial({
          color: this.boardSolution.isShortCircuit ? 0xff5252 : 0x38bdf8,
          transparent: true,
          opacity: 0.94
        })
      );
      const beads: THREE.Mesh[] = [];
      for (let i = 0; i < beadCount; i++) {
        const b = new THREE.Mesh(beadGeo, beadMat);
        this.dynamicGroup.add(b);
        beads.push(b);
      }
      this.wireFlows.push({
        curve,
        beads,
        forward,
        speed: Math.min(1.8, 0.25 + current_A * 1.45)
      });
    }
  }

  private rebuildFromBoardGraph(): void {
    this.clearDynamic();
    const compMap = new Map<string, CircuitBoardComponent>();
    for (const c of this.boardState.components) {
      compMap.set(c.id, c);
      this.buildComponentMesh(c);
    }

    for (const w of this.boardState.wires) {
      const cA = compMap.get(w.fromCompId);
      const cB = compMap.get(w.toCompId);
      if (!cA || !cB) continue;
      const tA = getTerminalBoardPos(cA, w.fromTerm as TerminalId);
      const tB = getTerminalBoardPos(cB, w.toTerm as TerminalId);
      const pA = this.boardToLocalXZ(tA.x, tA.y);
      const pB = this.boardToLocalXZ(tB.x, tB.y);
      const wc = this.boardSolution.wireCurrents[w.id];
      this.buildWireMesh(pA, pB, w.colorHex, Boolean(wc?.active), wc?.forward !== false, wc?.current_A ?? 0);
    }
  }

  update(dt: number, _elapsed: number): void {
    for (const mp of this.motorProps) {
      if (mp.rpm > 0) {
        const radPerSec = (mp.rpm / 60) * Math.PI * 2 * 0.35;
        mp.pivot.rotation.x += radPerSec * mp.dir * dt;
      }
    }

    if (this.wireFlows.length > 0) {
      this.flowPhase += dt;
      for (const wf of this.wireFlows) {
        const dir = wf.forward ? 1 : -1;
        wf.beads.forEach((b, idx) => {
          const raw = (idx / wf.beads.length + this.flowPhase * wf.speed * dir) % 1;
          const t = raw < 0 ? raw + 1 : raw;
          wf.curve.getPointAt(t, b.position);
        });
      }
    }
  }

  dispose(): void {
    this.clearDynamic();
  }
}
