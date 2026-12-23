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

  // Anatomy arm & lung bell-jar
  private forearmPivot = new THREE.Group();
  private bicepsMesh!: THREE.Mesh;
  private tricepsMesh!: THREE.Mesh;
  private lungBalloonL!: THREE.Mesh;
  private lungBalloonR!: THREE.Mesh;
  private diaphragmMesh!: THREE.Mesh;
  private contactBeadsGroup = new THREE.Group();

  constructor(container: HTMLElement) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xe6f2ee);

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

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
    this.renderer.setAnimationLoop(() => {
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
    // Left: Articulated Elbow Joint + Antagonistic Muscles (5-1-13)
    const armBase = new THREE.Group();
    armBase.position.set(-0.72, 0.65, 0);
    this.anatomyGroup.add(armBase);

    const humerus = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, 0.48, 16),
      new THREE.MeshStandardMaterial({ color: 0xf3eee3, roughness: 0.55 })
    );
    humerus.position.y = -0.24;
    armBase.add(humerus);

    this.bicepsMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 14, 12),
      new THREE.MeshStandardMaterial({ color: 0xd84315, roughness: 0.55 })
    );
    this.bicepsMesh.position.set(0.065, -0.24, 0);
    armBase.add(this.bicepsMesh);

    this.tricepsMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.048, 14, 12),
      new THREE.MeshStandardMaterial({ color: 0xe57373, roughness: 0.6 })
    );
    this.tricepsMesh.position.set(-0.062, -0.24, 0);
    armBase.add(this.tricepsMesh);

    this.forearmPivot.position.set(0, -0.48, 0);
    armBase.add(this.forearmPivot);

    const forearm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.026, 0.44, 16),
      new THREE.MeshStandardMaterial({ color: 0xf3eee3, roughness: 0.55 })
    );
    forearm.position.set(0, -0.22, 0);
    this.forearmPivot.add(forearm);

    // Right: Bell-Jar Lung Respiratory Model (5-1-14)
    const lungGroup = new THREE.Group();
    lungGroup.position.set(0.55, 0.04, 0);
    this.anatomyGroup.add(lungGroup);

    const jar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.30, 0.62, 28, 1, true),
      new THREE.MeshPhysicalMaterial({ color: 0xe3f6fc, transparent: true, opacity: 0.32, side: THREE.DoubleSide })
    );
    jar.position.y = 0.36;
    lungGroup.add(jar);

    const trachea = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.024, 0.24, 14),
      new THREE.MeshStandardMaterial({ color: 0xb0bec5 })
    );
    trachea.position.y = 0.62;
    lungGroup.add(trachea);

    const balloonMat = new THREE.MeshStandardMaterial({ color: 0xf06292, roughness: 0.45 });
    this.lungBalloonL = new THREE.Mesh(new THREE.SphereGeometry(0.11, 18, 14), balloonMat);
    this.lungBalloonL.position.set(-0.11, 0.38, 0);
    this.lungBalloonR = new THREE.Mesh(new THREE.SphereGeometry(0.11, 18, 14), balloonMat);
    this.lungBalloonR.position.set(0.11, 0.38, 0);
    lungGroup.add(this.lungBalloonL, this.lungBalloonR);

    this.diaphragmMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.29, 0.29, 0.03, 24),
      new THREE.MeshStandardMaterial({ color: 0x00897b, roughness: 0.7 })
    );
    this.diaphragmMesh.position.y = 0.06;
    lungGroup.add(this.diaphragmMesh);

    // Front fluorescent contact trail beads (3-2-08)
    this.contactBeadsGroup.position.set(-0.7, 0.06, 0.45);
    this.anatomyGroup.add(this.contactBeadsGroup);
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

    // 4. Anatomy & Contact Trace
    if (state.viewMode === 'anatomy_health') {
      const arm = evaluateElbowAnatomy(state.elbowAngle_deg);
      this.forearmPivot.rotation.z = (arm.clampedAngle_deg * Math.PI) / 180;
      const biScaleY = arm.bicepsLength_pct / 100;
      const biBulge = 1 + (1 - biScaleY) * 1.1;
      this.bicepsMesh.scale.set(biBulge, biScaleY * 2.2, biBulge);
      const triScaleY = arm.tricepsLength_pct / 100;
      this.tricepsMesh.scale.set(1, triScaleY * 2.1, 1);

      const resp = evaluateRespiratoryModel(state.diaphragmPull_pct);
      this.lungBalloonL.scale.setScalar(resp.balloonRadiusScale);
      this.lungBalloonR.scale.setScalar(resp.balloonRadiusScale);
      this.diaphragmMesh.position.y = 0.11 - (resp.pull_pct / 100) * 0.09;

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
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
