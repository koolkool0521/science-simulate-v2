import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { GraphicsQuality } from '../core/types.ts';
import {
  evaluateElbowAnatomy,
  evaluatePlantGrowth,
  evaluateRespiratoryModel,
  type LifeState,
  MICRO_SPECIMENS
} from '../core/life.ts';
import {
  type AnatomyLayerKey,
  type AnatomyTelemetry,
  LivingHumanAnatomy,
  type MuscleCommand
} from './LivingHumanAnatomy.ts';

function drawMicroEyepieceTexture(state: LifeState): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 384;
  c.height = 384;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#0d1b22';
  ctx.fillRect(0, 0, 384, 384);

  // Illuminated circular field of view
  ctx.save();
  ctx.beginPath();
  ctx.arc(192, 192, 166, 0, Math.PI * 2);
  ctx.clip();

  ctx.fillStyle = '#f3fae8';
  ctx.fillRect(0, 0, 384, 384);

  const blurPx = Math.max(0, ((92 - state.microFocus_pct) / 92) * 8);
  ctx.filter = blurPx > 0.4 ? `blur(${blurPx.toFixed(1)}px)` : 'none';

  const scale = state.microMagnification / 100;
  if (state.activeMicroId === 'micro-onion') {
    // Repeating hexagonal/rectangular onion epidermis cell walls + nuclei
    const w = 78 * scale;
    const h = 42 * scale;
    ctx.strokeStyle = '#6a3c78';
    ctx.lineWidth = 2.5;
    for (let row = -2; row < 12; row++) {
      for (let col = -2; col < 10; col++) {
        const ox = col * w + (row % 2 === 0 ? 0 : w * 0.5);
        const oy = row * h;
        ctx.strokeRect(ox, oy, w, h);
        ctx.fillStyle = 'rgba(130, 60, 145, 0.55)';
        ctx.beginPath();
        ctx.arc(ox + w * 0.5, oy + h * 0.5, 4.5 * scale, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (state.activeMicroId === 'micro-paramecium') {
    ctx.fillStyle = 'rgba(120, 175, 130, 0.6)';
    ctx.strokeStyle = '#2e6b4e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(192, 192, 74 * scale, 28 * scale, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (state.activeMicroId === 'micro-bacteria') {
    ctx.fillStyle = '#7e57c2';
    for (let i = 0; i < 9; i++) {
      const x = 90 + (i % 3) * 95;
      const y = 100 + Math.floor(i / 3) * 85;
      ctx.beginPath();
      ctx.ellipse(x, y, 12 * scale, 4.5 * scale, i * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Mushroom cap silhouette
    ctx.fillStyle = '#c89b6d';
    ctx.beginPath();
    ctx.arc(192, 168, 72, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#ede4d3';
    ctx.fillRect(172, 168, 40, 88);
  }
  ctx.filter = 'none';
  ctx.restore();

  // Scale bar overlay (mandatory per D_Lab.md 4-1-11 & 6-1-06!)
  const spec = MICRO_SPECIMENS.find((m) => m.id === state.activeMicroId) ?? MICRO_SPECIMENS[0];
  ctx.fillStyle = 'rgba(16, 46, 56, 0.85)';
  ctx.fillRect(24, 332, 336, 36);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(36, 350, 64, 4);
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText(`${state.microMagnification}x · 실제 크기 ${spec.realSizeLabel}`, 110, 356);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class LifeSceneManager {
  private container: HTMLElement;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;
  private resizeObserver: ResizeObserver;

  private plantGroup = new THREE.Group();
  private ecoGroup = new THREE.Group();
  private microGroup = new THREE.Group();
  private anatomyGroup = new THREE.Group();

  // Plant parts
  private expStem!: THREE.Mesh;
  private expLeaf!: THREE.Mesh;
  private ctrlStem!: THREE.Mesh;
  private ctrlLeaf!: THREE.Mesh;
  private growLampBulb!: THREE.Mesh;
  private starchLeafExposed!: THREE.Mesh;
  private stemCutDisk!: THREE.Mesh;

  // Eco turntable
  private ecoTurnGroup = new THREE.Group();

  // Microscope eyepiece display
  private eyepieceScreen!: THREE.Mesh;
  private lastMicroKey = '';

  // Living 3D Elementary Human Anatomy Model (6-2 Unit 4) + Contact Trail
  private livingAnatomy!: LivingHumanAnatomy;
  private contactBeadsGroup = new THREE.Group();
  private timer = new THREE.Timer();
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private lastSyncedElbowDeg = -1;
  private lastSyncedDiaphPct = -1;
  private onOrganClicked?: (organId: string) => void;

  constructor(container: HTMLElement, onOrganClicked?: (organId: string) => void) {
    this.container = container;
    this.onOrganClicked = onOrganClicked;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xeaf5f2);

    const w = Math.max(container.clientWidth, 320);
    const h = Math.max(container.clientHeight, 240);
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 40);
    this.camera.position.set(0.1, 1.55, 2.35);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = Math.PI * 0.48;
    this.controls.minDistance = 0.85;
    this.controls.maxDistance = 5.5;

    this.scene.add(new THREE.HemisphereLight(0xfafffc, 0x99b5ab, 0.95));
    const dir = new THREE.DirectionalLight(0xfffef4, 1.25);
    dir.position.set(2.5, 4.0, 2.5);
    dir.castShadow = true;
    this.scene.add(dir);

    // Bright biology lab tabletop
    const bench = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.08, 1.4),
      new THREE.MeshStandardMaterial({ color: 0xf0f6f4, roughness: 0.48 })
    );
    bench.position.y = -0.04;
    bench.receiveShadow = true;
    this.scene.add(bench);

    this.buildPlantStation();
    this.buildEcoStation();
    this.buildMicroStation();
    this.buildAnatomyStation();

    this.scene.add(this.plantGroup, this.ecoGroup, this.microGroup, this.anatomyGroup);

    this.timer.connect(document);
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    // Click any 3D organ in Anatomy mode to inspect its Korean curriculum card!
    this.renderer.domElement.addEventListener('pointerdown', (e) => {
      if (!this.anatomyGroup.visible || !this.livingAnatomy) return;
      const rect = this.renderer.domElement.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObject(this.livingAnatomy.root, true);
      for (const h of hits) {
        let cur: THREE.Object3D | null = h.object;
        while (cur) {
          if (cur.userData?.organId) {
            const oid = cur.userData.organId as string;
            this.livingAnatomy.setSelectedOrgan(oid);
            this.onOrganClicked?.(oid);
            return;
          }
          cur = cur.parent;
        }
      }
    });

    this.renderer.setAnimationLoop(() => {
      this.timer.update();
      const dt = Math.min(0.05, this.timer.getDelta());
      const elapsed = this.timer.getElapsed();
      if (this.anatomyGroup.visible && this.livingAnatomy) {
        this.livingAnatomy.update(dt, elapsed);
      }
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
    });
  }

  private buildPlantStation(): void {
    const potMat = new THREE.MeshStandardMaterial({ color: 0xc9744d, roughness: 0.78 });
    const soilMat = new THREE.MeshStandardMaterial({ color: 0x4e3b2d, roughness: 0.95 });

    const makePot = (x: number): { stem: THREE.Mesh; leaf: THREE.Mesh } => {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.13, 0.22, 24), potMat);
      pot.position.set(x, 0.11, 0);
      pot.castShadow = true;
      this.plantGroup.add(pot);

      const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.02, 20), soilMat);
      soil.position.set(x, 0.215, 0);
      this.plantGroup.add(soil);

      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.018, 1, 12),
        new THREE.MeshStandardMaterial({ color: 0x66bb6a, roughness: 0.65 })
      );
      stem.position.set(x, 0.32, 0);
      this.plantGroup.add(stem);

      const leaf = new THREE.Mesh(
        new THREE.SphereGeometry(0.1, 14, 10),
        new THREE.MeshStandardMaterial({ color: 0x43a047, roughness: 0.6 })
      );
      leaf.scale.set(1.4, 0.35, 0.85);
      leaf.position.set(x, 0.45, 0);
      this.plantGroup.add(leaf);
      return { stem, leaf };
    };

    const exp = makePot(-0.55);
    this.expStem = exp.stem;
    this.expLeaf = exp.leaf;

    const ctrl = makePot(0.15);
    this.ctrlStem = ctrl.stem;
    this.ctrlLeaf = ctrl.leaf;

    // Overhead grow lamp over experiment pot
    const lampArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, 0.95, 10),
      new THREE.MeshStandardMaterial({ color: 0x455a64, metalness: 0.6 })
    );
    lampArm.position.set(-0.88, 0.47, 0);
    this.plantGroup.add(lampArm);

    this.growLampBulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0xfff59d, emissive: 0xffeb3b, emissiveIntensity: 1.0 })
    );
    this.growLampBulb.position.set(-0.55, 0.92, 0);
    this.plantGroup.add(this.growLampBulb);

    // Stem cross-section disk (6-1-08 stained vascular bundles)
    this.stemCutDisk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.04, 24),
      new THREE.MeshStandardMaterial({ color: 0xc5e1a5, roughness: 0.6 })
    );
    this.stemCutDisk.position.set(0.82, 0.06, -0.2);
    this.plantGroup.add(this.stemCutDisk);
    for (let i = 0; i < 6; i++) {
      const ang = (i * Math.PI * 2) / 6;
      const vessel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.014, 0.046, 10),
        new THREE.MeshStandardMaterial({ color: 0xd32f2f })
      );
      vessel.position.set(Math.cos(ang) * 0.085, 0.002, Math.sin(ang) * 0.085);
      this.stemCutDisk.add(vessel);
    }

    // Starch-test leaf (6-1-10)
    this.starchLeafExposed = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.015, 0.16),
      new THREE.MeshStandardMaterial({ color: 0x4caf50, roughness: 0.6 })
    );
    this.starchLeafExposed.position.set(0.82, 0.02, 0.28);
    this.plantGroup.add(this.starchLeafExposed);
    const foilStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.02, 0.17),
      new THREE.MeshStandardMaterial({ color: 0xcfd8dc, metalness: 0.7, roughness: 0.25 })
    );
    this.starchLeafExposed.add(foilStrip);
  }

  private buildEcoStation(): void {
    const tray = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 0.78, 0.05, 32),
      new THREE.MeshStandardMaterial({ color: 0xd7ccc8, roughness: 0.7 })
    );
    tray.position.y = 0.025;
    this.ecoTurnGroup.add(tray);

    const specimens: Array<{ x: number; z: number; col: number; r: number }> = [
      { x: -0.35, z: -0.2, col: 0x4e342e, r: 0.1 }, // ant
      { x: 0.35, z: -0.2, col: 0x37474f, r: 0.11 }, // spider
      { x: -0.35, z: 0.25, col: 0x8d6e63, r: 0.12 }, // sparrow
      { x: 0.35, z: 0.25, col: 0xff7043, r: 0.11 }, // goldfish
      { x: 0, z: 0, col: 0x43a047, r: 0.14 } // leaf specimen
    ];
    for (const sp of specimens) {
      const m = new THREE.Mesh(
        new THREE.DodecahedronGeometry(sp.r, 1),
        new THREE.MeshStandardMaterial({ color: sp.col, roughness: 0.6 })
      );
      m.position.set(sp.x, sp.r + 0.05, sp.z);
      m.castShadow = true;
      this.ecoTurnGroup.add(m);
    }
    this.ecoGroup.add(this.ecoTurnGroup);
  }

  private buildMicroStation(): void {
    // Load Sculta watertight 3D Compound Microscope Stand
    const loader = new GLTFLoader();
    loader.load(
      '/models/microscope-stand.glb',
      (gltf) => {
        const m = gltf.scene;
        // Sculta exports glTF 2.0 Y-up meters (min.y === 0); orient 3/4 side-front toward student
        m.rotation.set(0, Math.PI * 0.72, 0);
        m.scale.setScalar(2.15);
        m.position.set(-0.65, 0, 0);
        this.microGroup.add(m);
      },
      undefined,
      () => {}
    );

    // Large illuminated eyepiece monitor right beside microscope
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(0.92, 0.92, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x263238, roughness: 0.45 })
    );
    frame.position.set(0.42, 0.52, -0.05);
    this.microGroup.add(frame);

    this.eyepieceScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.84, 0.84),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    this.eyepieceScreen.position.set(0.42, 0.52, -0.015);
    this.microGroup.add(this.eyepieceScreen);
  }

  private buildAnatomyStation(): void {
    // Full-scale Living 3D Human Anatomy Model (초등 6-2 우리 몸의 구조와 기능)
    this.livingAnatomy = new LivingHumanAnatomy();
    this.livingAnatomy.root.position.set(-0.36, 0.0, 0.04);
    this.livingAnatomy.root.scale.setScalar(0.95);
    this.anatomyGroup.add(this.livingAnatomy.root);

    // Framed Nano Banana Korean Human Body Anatomy Wall Chart right beside the living 3D model!
    const texLoader = new THREE.TextureLoader();
    const chartTex = texLoader.load('/textures/human-anatomy-chart.jpg');
    chartTex.colorSpace = THREE.SRGBColorSpace;
    const chartStand = new THREE.Mesh(
      new THREE.BoxGeometry(1.52, 0.92, 0.045),
      new THREE.MeshStandardMaterial({ color: 0x6d4c41, roughness: 0.48 })
    );
    chartStand.position.set(0.76, 0.88, -0.34);
    chartStand.rotation.y = -0.22;
    chartStand.castShadow = true;
    this.anatomyGroup.add(chartStand);

    const chartFace = new THREE.Mesh(
      new THREE.PlaneGeometry(1.44, 0.84),
      new THREE.MeshBasicMaterial({ map: chartTex })
    );
    chartFace.position.set(0.76, 0.88, -0.315);
    chartFace.rotation.y = -0.22;
    this.anatomyGroup.add(chartFace);

    // Stand legs holding the reference chart
    const legMat = new THREE.MeshStandardMaterial({ color: 0x5d4037, roughness: 0.5 });
    for (const lx of [-0.55, 0.55]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.44, 10), legMat);
      leg.position.set(0.76 + lx * Math.cos(0.22), 0.22, -0.34 - lx * Math.sin(0.22));
      this.anatomyGroup.add(leg);
    }

    // Front fluorescent contact trail beads (3-2-08)
    this.contactBeadsGroup.position.set(0.25, 0.06, 0.42);
    this.anatomyGroup.add(this.contactBeadsGroup);
  }

  // === Interactive Living Human Anatomy API ===

  setAnatomyLayer(layer: AnatomyLayerKey, visible: boolean): void {
    this.livingAnatomy?.setLayerVisible(layer, visible);
  }

  getAnatomyLayerState(): Record<AnatomyLayerKey, boolean> {
    const keys: AnatomyLayerKey[] = [
      'skin',
      'skeleton',
      'muscles',
      'circulatory',
      'respiratory',
      'digestive',
      'excretory',
      'nervous'
    ];
    const out = {} as Record<AnatomyLayerKey, boolean>;
    for (const k of keys) {
      out[k] = this.livingAnatomy ? this.livingAnatomy.isLayerVisible(k) : true;
    }
    return out;
  }

  setAnatomyActivity(mode: 'rest' | 'exercise'): void {
    this.livingAnatomy?.setActivityMode(mode);
  }

  setAnatomyMuscleCommand(cmd: MuscleCommand): void {
    this.livingAnatomy?.setMuscleCommand(cmd);
  }

  startAnatomyDigestiveTrace(): void {
    this.livingAnatomy?.startDigestiveTrace();
  }

  triggerAnatomyNerveReflex(): void {
    this.livingAnatomy?.triggerNerveReflex();
  }

  selectAnatomyOrgan(organId: string): void {
    this.livingAnatomy?.setSelectedOrgan(organId);
  }

  getAnatomyTelemetry(): AnatomyTelemetry | null {
    return this.livingAnatomy ? this.livingAnatomy.getTelemetry(this.timer.getElapsed()) : null;
  }

  focusAnatomyView(): void {
    this.camera.position.set(0.18, 1.18, 2.25);
    this.controls.target.set(0.05, 0.92, 0.0);
    this.controls.update();
  }

  private hqEnvTex: THREE.Texture | null = null;

  setGraphicsQuality(quality: GraphicsQuality): void {
    if (quality === 'high' && !this.hqEnvTex) {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const env = new RoomEnvironment();
      this.hqEnvTex = pmrem.fromScene(env, 0.04).texture;
      env.dispose();
      pmrem.dispose();
    }
    this.scene.environment = quality === 'low' ? null : this.hqEnvTex;
    this.renderer.toneMappingExposure = quality === 'high' ? 1.15 : 1.02;
    this.renderer.setPixelRatio(
      quality === 'high' ? Math.min(window.devicePixelRatio, 2) : quality === 'standard' ? Math.min(window.devicePixelRatio, 1.5) : 1
    );
    this.renderer.shadowMap.enabled = quality !== 'low';
  }

  setLowSpec(enabled: boolean): void {
    this.setGraphicsQuality(enabled ? 'low' : 'standard');
  }

  resetCamera(): void {
    this.camera.position.set(0.1, 1.55, 2.35);
    this.controls.target.set(0, 0.32, 0);
    this.controls.update();
  }

  syncState(state: LifeState): void {
    this.plantGroup.visible = state.viewMode === 'plant_growth';
    this.ecoGroup.visible = state.viewMode === 'eco_classify';
    this.microGroup.visible = state.viewMode === 'cell_micro';
    this.anatomyGroup.visible = state.viewMode === 'anatomy_health';

    // 1. Plant Growth & Organs
    if (state.viewMode === 'plant_growth') {
      const res = evaluatePlantGrowth(state.expWater, state.expLight, state.plantDayIdx);
      const [exp, ctrl] = res.pots;
      const expH = exp.height_cm * 0.055;
      const ctrlH = ctrl.height_cm * 0.055;

      this.expStem.scale.set(1, expH, 1);
      this.expStem.position.y = 0.22 + expH / 2;
      this.expLeaf.position.y = 0.22 + expH;
      (this.expLeaf.material as THREE.MeshStandardMaterial).color.setHex(
        exp.leafStateKo === '시듦' ? 0x9e9d24 : exp.leafStateKo === '잎이 옅어짐' ? 0xdce775 : 0x43a047
      );
      this.expLeaf.rotation.z = exp.leafStateKo === '시듦' ? -0.55 : 0;

      this.ctrlStem.scale.set(1, ctrlH, 1);
      this.ctrlStem.position.y = 0.22 + ctrlH / 2;
      this.ctrlLeaf.position.y = 0.22 + ctrlH;

      (this.growLampBulb.material as THREE.MeshStandardMaterial).emissiveIntensity = state.expLight === 1 ? 1.4 : 0.05;
      (this.starchLeafExposed.material as THREE.MeshStandardMaterial).color.setHex(
        state.leafStarchRevealed ? 0x283593 : 0x4caf50
      );
      this.stemCutDisk.position.y = 0.04 + state.stemCutHeight_cm * 0.015;
    }

    // 2. Eco Turntable
    if (state.viewMode === 'eco_classify') {
      this.ecoTurnGroup.rotation.y = (state.specimenRotation_deg * Math.PI) / 180;
    }

    // 3. Microscope Eyepiece CanvasTexture
    if (state.viewMode === 'cell_micro') {
      const key = `${state.activeMicroId}-${state.microMagnification}-${state.microFocus_pct}`;
      if (key !== this.lastMicroKey) {
        this.lastMicroKey = key;
        const mat = this.eyepieceScreen.material as THREE.MeshBasicMaterial;
        const old = mat.map;
        mat.map = drawMicroEyepieceTexture(state);
        mat.needsUpdate = true;
        old?.dispose();
      }
    }

    // 4. Living Human Anatomy & Contact Trace
    if (state.viewMode === 'anatomy_health') {
      if (state.elbowAngle_deg !== this.lastSyncedElbowDeg) {
        this.lastSyncedElbowDeg = state.elbowAngle_deg;
        const arm = evaluateElbowAnatomy(state.elbowAngle_deg);
        this.livingAnatomy?.setManualElbowAngle(arm.clampedAngle_deg);
      }
      if (state.diaphragmPull_pct !== this.lastSyncedDiaphPct) {
        this.lastSyncedDiaphPct = state.diaphragmPull_pct;
        const resp = evaluateRespiratoryModel(state.diaphragmPull_pct);
        this.livingAnatomy?.setActivityMode(resp.pull_pct >= 65 ? 'exercise' : 'rest');
      }

      // Update fluorescent contact beads
      while (this.contactBeadsGroup.children.length > 0) {
        this.contactBeadsGroup.remove(this.contactBeadsGroup.children[0]);
      }
      state.contactSteps.forEach((_, idx) => {
        const bead = new THREE.Mesh(
          new THREE.SphereGeometry(0.036, 12, 10),
          new THREE.MeshStandardMaterial({ color: 0x76ff03, emissive: 0x64dd17, emissiveIntensity: 0.9 })
        );
        bead.position.set(idx * 0.16, 0, 0);
        this.contactBeadsGroup.add(bead);
      });
    }
  }

  private handleResize(): void {
    const w = Math.max(this.container.clientWidth, 320);
    const h = Math.max(this.container.clientHeight, 240);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  dispose(): void {
    this.renderer.setAnimationLoop(null);
    this.timer.dispose();
    this.livingAnatomy?.dispose();
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
