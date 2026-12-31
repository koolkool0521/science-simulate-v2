import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import type { AppSettings, LightingPreset } from '../core/settingsStore.ts';
import type { GraphicsQuality } from '../core/types.ts';
import {
  evaluateElbowAnatomy,
  evaluatePlantGrowth,
  evaluateRespiratoryModel,
  type LifeState,
  MICRO_SPECIMENS
} from '../core/life.ts';
import { LabParticleSystem } from './LabParticleSystem.ts';
import {
  type AnatomyLayerKey,
  type AnatomyTelemetry,
  LivingHumanAnatomy,
  type MuscleCommand,
  ORGAN_CURRICULUM_CARDS
} from './LivingHumanAnatomy.ts';

export type BotanySpeciesId = 'flower' | 'tomato' | 'carrot' | 'corn';

export interface BotanyUiInfo {
  species: BotanySpeciesId;
  selectedPartKo: string;
  selectedPartDescKo: string;
  photosynthesisActive: boolean;
  wateringActive: boolean;
}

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
  private labelRenderer: CSS2DRenderer;
  private controls: OrbitControls;
  private resizeObserver: ResizeObserver;
  private gltfLoader = new GLTFLoader();
  private plantModelCache = new Map<string, THREE.Group>();

  private plantGroup = new THREE.Group();
  private ecoGroup = new THREE.Group();
  private microGroup = new THREE.Group();
  private anatomyGroup = new THREE.Group();

  // Interactive Cartoon GLB Plant Station (Room D Botany)
  private expPlantMount = new THREE.Group();
  private ctrlPlantMount = new THREE.Group();
  private expSoilMesh!: THREE.Mesh;
  private expStem!: THREE.Mesh;
  private expLeaf!: THREE.Mesh;
  private ctrlStem!: THREE.Mesh;
  private ctrlLeaf!: THREE.Mesh;
  private growLampBulb!: THREE.Mesh;
  private starchLeafExposed!: THREE.Mesh;
  private stemCutDisk!: THREE.Mesh;
  private activeBotanySpecies: BotanySpeciesId = 'flower';
  private lastExpGlbKey = '';
  private lastCtrlGlbKey = '';
  private botanyWaterParticles: LabParticleSystem | null = null;
  private botanyPhotoParticles: LabParticleSystem | null = null;
  private wateringTimer = 0;
  private photosynthesisOn = false;
  private plantPartLabelObj: CSS2DObject | null = null;
  private botanyInfo: BotanyUiInfo = {
    species: 'flower',
    selectedPartKo: '🌱 카툰 3D 식물 표본을 클릭해 보세요!',
    selectedPartDescKo: '실험 화분, 기준 화분, 당근 뿌리, 옥수수 줄기, 관엽 화분을 클릭하면 부위별 기능 설명이 3D로 나타납니다.',
    photosynthesisActive: false,
    wateringActive: false
  };

  // Eco turntable (Cartoon GLB animals + 3D Butterfly Metamorphosis Stage!)
  private ecoTurnGroup = new THREE.Group();
  private butterflyStageMount = new THREE.Group();
  private lastButterflyStage = -1;
  private ecoCalloutObj: CSS2DObject | null = null;

  // Smooth Anatomy Organ Close-Up Camera Transition
  private organZoomAnim: {
    targetPos: THREE.Vector3;
    targetLook: THREE.Vector3;
    active: boolean;
  } | null = null;
  private anatomyOrganCalloutObj: CSS2DObject | null = null;
  private isOrganZoomed = false;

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
  private hemiLight!: THREE.HemisphereLight;
  private dirLight!: THREE.DirectionalLight;
  private ambientPollenParticles: LabParticleSystem | null = null;
  private paused = false;
  private particlesEnabled = true;
  private shadowsEnabled = true;
  private lightingPreset: LightingPreset = 'sunny';
  private graphicsQuality: GraphicsQuality = 'high';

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

    this.labelRenderer = new CSS2DRenderer();
    this.labelRenderer.setSize(w, h);
    this.labelRenderer.domElement.style.position = 'absolute';
    this.labelRenderer.domElement.style.inset = '0';
    this.labelRenderer.domElement.style.pointerEvents = 'none';
    this.labelRenderer.domElement.style.zIndex = '4';
    container.appendChild(this.labelRenderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = Math.PI * 0.48;
    this.controls.minDistance = 0.85;
    this.controls.maxDistance = 5.5;

    this.hemiLight = new THREE.HemisphereLight(0xfafffc, 0x99b5ab, 0.95);
    this.scene.add(this.hemiLight);
    this.dirLight = new THREE.DirectionalLight(0xfffef4, 1.25);
    this.dirLight.position.set(2.5, 4.0, 2.5);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(2048, 2048);
    this.dirLight.shadow.normalBias = 0.02;
    this.dirLight.shadow.radius = 2.5;
    this.scene.add(this.dirLight);
    const fill = new THREE.DirectionalLight(0xd8f5ec, 0.45);
    fill.position.set(-2.6, 2.2, -2.0);
    this.scene.add(fill);

    this.ambientPollenParticles = new LabParticleSystem({
      mode: 'sparkle',
      count: 28,
      colorHex: 0xffe896,
      spreadRadius: 1.05,
      riseHeight: 1.15,
      speed: 0.16
    });
    this.ambientPollenParticles.points.position.set(0, 0.12, 0);
    this.scene.add(this.ambientPollenParticles.points);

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

    // Click any 3D organ in Anatomy mode OR any Cartoon Plant Specimen in Plant Growth mode!
    this.renderer.domElement.addEventListener('pointerdown', (e) => {
      const rect = this.renderer.domElement.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.camera);

      if (this.plantGroup.visible) {
        const pHits = this.raycaster.intersectObject(this.plantGroup, true);
        for (const h of pHits) {
          let cur: THREE.Object3D | null = h.object;
          while (cur && cur !== this.plantGroup) {
            if (cur.userData?.botanyTitle) {
              this.showBotanyCallout(
                cur.userData.botanyTitle as string,
                cur.userData.botanyDesc as string,
                h.point
              );
              this.onOrganClicked?.('botany');
              return;
            }
            cur = cur.parent;
          }
        }
        return;
      }

      if (this.ecoGroup.visible) {
        const eHits = this.raycaster.intersectObject(this.ecoGroup, true);
        for (const h of eHits) {
          let cur: THREE.Object3D | null = h.object;
          while (cur && cur !== this.ecoGroup) {
            if (cur.userData?.ecoTitle) {
              this.showEcoCallout(
                cur.userData.ecoTitle as string,
                cur.userData.ecoDesc as string,
                h.point
              );
              return;
            }
            cur = cur.parent;
          }
        }
        return;
      }

      if (!this.anatomyGroup.visible || !this.livingAnatomy) return;
      const hits = this.raycaster.intersectObject(this.livingAnatomy.root, true);
      for (const h of hits) {
        let cur: THREE.Object3D | null = h.object;
        while (cur) {
          if (cur.userData?.organId) {
            const oid = cur.userData.organId as string;
            this.selectAnatomyOrgan(oid);
            this.onOrganClicked?.(oid);
            return;
          }
          cur = cur.parent;
        }
      }
    });

    this.renderer.setAnimationLoop(() => {
      this.timer.update();
      if (this.paused) {
        this.renderer.render(this.scene, this.camera);
        this.labelRenderer.render(this.scene, this.camera);
        return;
      }
      const dt = Math.min(0.05, this.timer.getDelta());
      const elapsed = this.timer.getElapsed();
      const showPollen = this.particlesEnabled && (this.plantGroup.visible || this.ecoGroup.visible);
      this.ambientPollenParticles?.setActive(showPollen);
      this.ambientPollenParticles?.update(dt, elapsed);
      if (this.anatomyGroup.visible && this.livingAnatomy) {
        this.livingAnatomy.update(dt, elapsed);
      }
      if (this.plantGroup.visible) {
        this.updateBotanyAnimations(dt, elapsed);
      }
      if (this.ecoGroup.visible && this.butterflyStageMount.children.length > 0) {
        // Gentle wing flutter / hover on adult butterfly stage
        this.butterflyStageMount.position.y = 0.08 + (this.lastButterflyStage === 3 ? Math.sin(elapsed * 7) * 0.025 : 0);
      }
      if (this.organZoomAnim?.active) {
        this.camera.position.lerp(this.organZoomAnim.targetPos, Math.min(1, dt * 6.5));
        this.controls.target.lerp(this.organZoomAnim.targetLook, Math.min(1, dt * 7.0));
        if (
          this.camera.position.distanceTo(this.organZoomAnim.targetPos) < 0.015 &&
          this.controls.target.distanceTo(this.organZoomAnim.targetLook) < 0.015
        ) {
          this.organZoomAnim.active = false;
        }
      }
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
      this.labelRenderer.render(this.scene, this.camera);
    });
  }

  private buildPlantStation(): void {
    const potMat = new THREE.MeshPhysicalMaterial({ color: 0xc9744d, roughness: 0.68, clearcoat: 0.08 });
    const soilMat = new THREE.MeshStandardMaterial({ color: 0x4e3b2d, roughness: 0.92 });

    const makePot = (
      x: number,
      title: string,
      desc: string,
      mount: THREE.Group
    ): { stem: THREE.Mesh; leaf: THREE.Mesh; soil: THREE.Mesh } => {
      const potGroup = new THREE.Group();
      potGroup.position.set(x, 0, 0);
      potGroup.userData.botanyTitle = title;
      potGroup.userData.botanyDesc = desc;

      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.145, 0.22, 26), potMat);
      pot.position.set(0, 0.11, 0);
      pot.castShadow = true;
      pot.receiveShadow = true;
      potGroup.add(pot);

      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.018, 12, 26), potMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(0, 0.215, 0);
      potGroup.add(rim);

      const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.025, 22), soilMat.clone());
      soil.position.set(0, 0.21, 0);
      potGroup.add(soil);

      // Stylized cartoon GLB mount resting right in the soil!
      mount.position.set(0, 0.215, 0);
      potGroup.add(mount);

      // Lightweight fallback sprouts (hidden automatically as soon as CC0 Quaternius/Kenney cartoon .glb loads!)
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.018, 1, 12),
        new THREE.MeshStandardMaterial({ color: 0x66bb6a, roughness: 0.65 })
      );
      stem.position.set(0, 0.32, 0);
      stem.visible = false;
      potGroup.add(stem);

      const leaf = new THREE.Mesh(
        new THREE.SphereGeometry(0.1, 14, 10),
        new THREE.MeshStandardMaterial({ color: 0x43a047, roughness: 0.6 })
      );
      leaf.scale.set(1.4, 0.35, 0.85);
      leaf.position.set(0, 0.45, 0);
      leaf.visible = false;
      potGroup.add(leaf);

      this.plantGroup.add(potGroup);
      return { stem, leaf, soil };
    };

    const exp = makePot(
      -0.62,
      '🧪 실험 화분 (변인 통제 대상)',
      '물과 빛 조건을 바꿔가며 카툰 3D 식물의 잎 색깔·키·시듦 변화를 기준 화분과 비교 관찰해요.',
      this.expPlantMount
    );
    this.expStem = exp.stem;
    this.expLeaf = exp.leaf;
    this.expSoilMesh = exp.soil;

    const ctrl = makePot(
      0.08,
      '🌿 기준 화분 (물·빛 모두 충분)',
      '물과 빛을 모두 충분히 준 건강 기준 식물이에요. 실험 화분과 나란히 비교해요.',
      this.ctrlPlantMount
    );
    this.ctrlStem = ctrl.stem;
    this.ctrlLeaf = ctrl.leaf;

    // Watering shower & Photosynthesis O2/vapor particle systems above experiment pot!
    this.botanyWaterParticles = new LabParticleSystem({ mode: 'bubbles', colorHex: 0x38bdf8, count: 44, spreadRadius: 0.14, riseHeight: 0.38, speed: 1.1 });
    this.botanyWaterParticles.points.position.set(-0.62, 0.25, 0);
    this.botanyWaterParticles.setActive(false);
    this.plantGroup.add(this.botanyWaterParticles.points);

    this.botanyPhotoParticles = new LabParticleSystem({ mode: 'bubbles', colorHex: 0x4ade80, count: 40, spreadRadius: 0.18, riseHeight: 0.45, speed: 0.65 });
    this.botanyPhotoParticles.points.position.set(-0.62, 0.38, 0);
    this.botanyPhotoParticles.setActive(false);
    this.plantGroup.add(this.botanyPhotoParticles.points);

    // Overhead grow lamp over experiment pot
    const lampArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, 0.95, 10),
      new THREE.MeshStandardMaterial({ color: 0x455a64, metalness: 0.6 })
    );
    lampArm.position.set(-0.98, 0.47, 0);
    this.plantGroup.add(lampArm);

    this.growLampBulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0xfff59d, emissive: 0xffeb3b, emissiveIntensity: 1.0 })
    );
    this.growLampBulb.position.set(-0.62, 0.92, 0);
    this.plantGroup.add(this.growLampBulb);

    // Real CC0 Cartoon Botanical Specimens arranged on the right biology shelf!
    this.spawnStaticCartoonPlant(
      '/models/plants/carrot_root.glb',
      new THREE.Vector3(-1.18, 0.0, 0.24),
      0.32,
      '🥕 당근 (저장 뿌리 · 6-1-07)',
      '뿌리는 식물을 땅에 단단히 지지하고 물·무기양분을 흡수하며, 당근처럼 양분을 저장하기도 해요.'
    );
    this.spawnStaticCartoonPlant(
      '/models/plants/corn_stalk.glb',
      new THREE.Vector3(1.18, 0.0, -0.25),
      0.62,
      '🌽 옥수수 줄기 · 잎 (6-1-08)',
      '줄기는 뿌리가 흡수한 물을 잎까지 운반하는 통로(물관) 역할을 하며 식물체를 지탱해요.'
    );
    this.spawnStaticCartoonPlant(
      '/models/plants/potted_plant.glb',
      new THREE.Vector3(1.16, 0.0, 0.34),
      0.42,
      '🪴 교실 관엽 화분 (증산 · 광합성)',
      '잎의 기공을 통해 물이 수증기로 빠져나가는 증산작용과 빛으로 양분을 만드는 광합성이 일어나요.'
    );

    // Stem cross-section disk (6-1-08 stained vascular bundles)
    this.stemCutDisk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.04, 24),
      new THREE.MeshStandardMaterial({ color: 0xc5e1a5, roughness: 0.6 })
    );
    this.stemCutDisk.position.set(0.68, 0.06, -0.28);
    this.stemCutDisk.userData.botanyTitle = '🔬 줄기 단면 (붉은 색소 물관)';
    this.stemCutDisk.userData.botanyDesc = '줄기를 가로로 자르면 뿌리에서 올라온 물이 지나가는 관(물관)이 붉게 물든 모습을 관찰할 수 있어요.';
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
      new THREE.BoxGeometry(0.3, 0.015, 0.15),
      new THREE.MeshStandardMaterial({ color: 0x4caf50, roughness: 0.6 })
    );
    this.starchLeafExposed.position.set(0.68, 0.02, 0.24);
    this.starchLeafExposed.userData.botanyTitle = '🍃 잎의 광합성 · 녹말 검출 (6-1-10)';
    this.starchLeafExposed.userData.botanyDesc = '빛을 받은 잎 부분은 광합성으로 녹말을 만들어 아이오딘 용액에 청람색으로 변해요.';
    this.plantGroup.add(this.starchLeafExposed);
    const foilStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.02, 0.16),
      new THREE.MeshStandardMaterial({ color: 0xcfd8dc, metalness: 0.7, roughness: 0.25 })
    );
    this.starchLeafExposed.add(foilStrip);
  }

  private async loadCartoonPlantTemplate(url: string): Promise<THREE.Group | null> {
    const cached = this.plantModelCache.get(url);
    if (cached) return cached.clone(true);
    try {
      const gltf = await this.gltfLoader.loadAsync(url);
      const scene = gltf.scene;
      scene.traverse((ch) => {
        const m = ch as THREE.Mesh;
        if (m.isMesh) {
          m.castShadow = true;
          m.receiveShadow = true;
        }
      });
      this.plantModelCache.set(url, scene);
      return scene.clone(true);
    } catch {
      return null;
    }
  }

  private spawnStaticCartoonPlant(url: string, pos: THREE.Vector3, targetH: number, title: string, desc: string): void {
    void this.loadCartoonPlantTemplate(url).then((model) => {
      if (!model) return;
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model);
      const size = new THREE.Vector3();
      box.getSize(size);
      const sc = targetH / Math.max(0.05, size.y);
      model.scale.setScalar(sc);
      model.updateMatrixWorld(true);
      const sb = new THREE.Box3().setFromObject(model);
      const c = new THREE.Vector3();
      sb.getCenter(c);
      model.position.set(pos.x - c.x, pos.y - sb.min.y, pos.z - c.z);
      model.userData.botanyTitle = title;
      model.userData.botanyDesc = desc;
      this.plantGroup.add(model);
    });
  }

  private mountCartoonPlantStage(mount: THREE.Group, url: string, targetH: number, droopRad: number, tintHex?: number): void {
    void this.loadCartoonPlantTemplate(url).then((model) => {
      if (!model) return;
      while (mount.children.length > 0) mount.remove(mount.children[0]);
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model);
      const size = new THREE.Vector3();
      box.getSize(size);
      const sc = targetH / Math.max(0.05, size.y);
      model.scale.setScalar(sc);
      model.updateMatrixWorld(true);
      const sb = new THREE.Box3().setFromObject(model);
      const c = new THREE.Vector3();
      sb.getCenter(c);
      model.position.set(-c.x, -sb.min.y, -c.z);
      model.rotation.z = droopRad;
      if (tintHex !== undefined) {
        model.traverse((ch) => {
          const m = ch as THREE.Mesh;
          if (m.isMesh && m.material) {
            const mat = (Array.isArray(m.material) ? m.material[0] : m.material).clone() as THREE.MeshStandardMaterial;
            if (mat.color) mat.color.lerp(new THREE.Color(tintHex), 0.45);
            m.material = mat;
          }
        });
      }
      mount.add(model);
    });
  }

  private showBotanyCallout(title: string, desc: string, worldPt: THREE.Vector3): void {
    this.botanyInfo = {
      ...this.botanyInfo,
      selectedPartKo: title,
      selectedPartDescKo: desc
    };
    if (this.plantPartLabelObj) {
      this.plantGroup.remove(this.plantPartLabelObj);
    }
    const el = document.createElement('div');
    el.className = 'css2d-part-callout';
    el.innerHTML = `<div class="css2d-part-title">${title}</div><div class="css2d-part-desc">${desc}</div>`;
    const obj = new CSS2DObject(el);
    obj.position.set(worldPt.x, worldPt.y + 0.14, worldPt.z);
    this.plantGroup.add(obj);
    this.plantPartLabelObj = obj;
  }

  private updateBotanyAnimations(dt: number, elapsed: number): void {
    // Gentle breeze sway on cartoon plants!
    this.expPlantMount.rotation.x = Math.sin(elapsed * 2.0) * 0.035;
    this.ctrlPlantMount.rotation.x = Math.sin(elapsed * 2.0 + 1.1) * 0.035;

    if (this.wateringTimer > 0) {
      this.wateringTimer = Math.max(0, this.wateringTimer - dt);
      this.botanyWaterParticles?.update(dt, elapsed);
      const bounce = 1 + Math.sin(elapsed * 14) * 0.06;
      this.expPlantMount.scale.set(1, bounce, 1);
      if (this.wateringTimer === 0) {
        this.botanyWaterParticles?.setActive(false);
        this.expPlantMount.scale.set(1, 1, 1);
        this.botanyInfo.wateringActive = false;
        this.onOrganClicked?.('botany');
      }
    }
    if (this.photosynthesisOn) {
      this.botanyPhotoParticles?.update(dt, elapsed);
    }
  }

  // Public Interactive Botany API
  getBotanyInfo(): BotanyUiInfo {
    return { ...this.botanyInfo };
  }

  setBotanySpecies(species: BotanySpeciesId): void {
    this.activeBotanySpecies = species;
    this.botanyInfo.species = species;
    this.lastExpGlbKey = '';
    this.lastCtrlGlbKey = '';
    this.onOrganClicked?.('botany');
  }

  triggerBotanyWatering(): void {
    this.wateringTimer = 2.4;
    this.botanyInfo.wateringActive = true;
    this.botanyWaterParticles?.setActive(true);
    if (this.expSoilMesh) {
      (this.expSoilMesh.material as THREE.MeshStandardMaterial).color.setHex(0x2e1f15);
    }
    this.showBotanyCallout(
      '💧 물주기 실행!',
      '뿌리털이 흙 속 수분을 흡수해 줄기의 물관을 타고 잎까지 끌어올려 식물이 싱싱해져요!',
      new THREE.Vector3(-0.62, 0.42, 0)
    );
    this.onOrganClicked?.('botany');
  }

  toggleBotanyPhotosynthesis(): void {
    this.photosynthesisOn = !this.photosynthesisOn;
    this.botanyInfo.photosynthesisActive = this.photosynthesisOn;
    this.botanyPhotoParticles?.setActive(this.photosynthesisOn);
    if (this.photosynthesisOn) {
      this.showBotanyCallout(
        '☀️ 광합성 · 증산작용 시연 중!',
        '잎의 엽록체가 빛·물·이산화탄소로 양분(녹말)을 만들고, 산소(O₂)와 수증기를 밖으로 내보내요!',
        new THREE.Vector3(-0.62, 0.56, 0)
      );
    }
    this.onOrganClicked?.('botany');
  }

  private buildEcoStation(): void {
    // Stylized wooden botanical/zoological specimen turntable!
    const tray = new THREE.Mesh(
      new THREE.CylinderGeometry(0.86, 0.90, 0.055, 36),
      new THREE.MeshPhysicalMaterial({ color: 0xe6d2b5, roughness: 0.55, clearcoat: 0.12 })
    );
    tray.position.y = 0.028;
    tray.receiveShadow = true;
    this.ecoTurnGroup.add(tray);

    const grassMat = new THREE.MeshStandardMaterial({ color: 0xa3d977, roughness: 0.8 });
    const grassTop = new THREE.Mesh(new THREE.CylinderGeometry(0.80, 0.80, 0.012, 32), grassMat);
    grassTop.position.y = 0.058;
    grassTop.receiveShadow = true;
    this.ecoTurnGroup.add(grassTop);

    // 8 Clickable CC0 & Sculta Cartoon 3D Eco Specimens (NO raw primitive dodecahedrons!)
    const ecoSpecs: Array<{
      url: string;
      x: number;
      z: number;
      h: number;
      rotY: number;
      title: string;
      desc: string;
    }> = [
      {
        url: '/models/eco/ant_cartoon.glb',
        x: -0.52,
        z: 0.18,
        h: 0.14,
        rotY: 0.6,
        title: '🐜 개미 (곤충류)',
        desc: '몸이 머리·가슴·배 3부분으로 나뉘고 다리가 6개(3쌍)인 대표적인 곤충이에요!'
      },
      {
        url: '/models/eco/spider.glb',
        x: 0.52,
        z: 0.22,
        h: 0.18,
        rotY: -0.7,
        title: '🕷️ 거미 (거미류 · 곤충 아님!)',
        desc: '다리가 8개(4쌍)이고 머리가슴·배 2부분이라 곤충과 다르게 분류해요.'
      },
      {
        url: '/models/eco/sparrow_cartoon.glb',
        x: -0.32,
        z: -0.44,
        h: 0.22,
        rotY: 0.4,
        title: '🐦 참새 (조류)',
        desc: '온몸이 깃털로 덮여 있고 날개와 부리가 있으며 알을 낳아 번식해요.'
      },
      {
        url: '/models/eco/goldfish.glb',
        x: 0.34,
        z: -0.42,
        h: 0.19,
        rotY: -0.6,
        title: '🐟 금붕어 (어류)',
        desc: '물속에 살며 아가미로 숨을 쉬고 지느러미로 헤엄쳐요.'
      },
      {
        url: '/models/eco/frog.glb',
        x: -0.02,
        z: 0.52,
        h: 0.2,
        rotY: 0,
        title: '🐸 개구리 (양서류)',
        desc: '어릴 때(올챙이)는 물에서 아가미로, 자라면 땅과 물에서 폐와 피부로 숨 쉬어요.'
      },
      {
        url: '/models/eco/fox.glb',
        x: -0.48,
        z: -0.14,
        h: 0.32,
        rotY: 0.9,
        title: '🦊 여우 (포유류 · 2차 소비자)',
        desc: '먹이 피라미드에서 작은 동물을 먹는 소비자이며 털이 있고 새끼를 낳아 젖을 먹여요.'
      },
      {
        url: '/models/eco/mushroom.glb',
        x: 0.48,
        z: -0.12,
        h: 0.22,
        rotY: 0,
        title: '🍄 버섯 (균류 · 분해자)',
        desc: '죽은 생물이나 배설물을 분해해 자연으로 되돌려 보내는 중요한 분해자예요!'
      },
      {
        url: '/models/plants/flower_stage4.glb',
        x: 0.0,
        z: -0.02,
        h: 0.36,
        rotY: 0,
        title: '🌸 꽃 식물 (생산자)',
        desc: '햇빛으로 광합성을 해 스스로 양분을 만들어 생태계 먹이 사슬의 시작이 되는 생산자예요!'
      }
    ];

    for (const sp of ecoSpecs) {
      void this.loadCartoonPlantTemplate(sp.url).then((model) => {
        if (!model) return;
        model.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(model);
        const sz = new THREE.Vector3();
        box.getSize(sz);
        const sc = sp.h / Math.max(0.05, sz.y);
        model.scale.setScalar(sc);
        model.updateMatrixWorld(true);
        const sb = new THREE.Box3().setFromObject(model);
        const c = new THREE.Vector3();
        sb.getCenter(c);
        model.position.set(sp.x - c.x, 0.064 - sb.min.y, sp.z - c.z);
        model.rotation.y = sp.rotY;
        model.userData.ecoTitle = sp.title;
        model.userData.ecoDesc = sp.desc;
        this.ecoTurnGroup.add(model);
      });
    }

    this.ecoTurnGroup.position.set(-0.28, 0, 0);
    this.ecoGroup.add(this.ecoTurnGroup);

    // Dedicated 3D Butterfly Life-Cycle Observation Pedestal (알 -> 애벌레 -> 번데기 -> 배추흰나비!)
    const bfPedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.36, 0.08, 28),
      new THREE.MeshPhysicalMaterial({ color: 0xfef3c7, roughness: 0.45, clearcoat: 0.15 })
    );
    bfPedestal.position.set(0.95, 0.04, 0.05);
    bfPedestal.receiveShadow = true;
    this.ecoGroup.add(bfPedestal);

    this.butterflyStageMount.position.set(0.95, 0.08, 0.05);
    this.ecoGroup.add(this.butterflyStageMount);
  }

  private showEcoCallout(title: string, desc: string, worldPt: THREE.Vector3): void {
    if (this.ecoCalloutObj) {
      this.ecoGroup.remove(this.ecoCalloutObj);
    }
    const el = document.createElement('div');
    el.className = 'css2d-part-callout';
    el.innerHTML = `<div class="css2d-part-title">${title}</div><div class="css2d-part-desc">${desc}</div>`;
    const obj = new CSS2DObject(el);
    obj.position.set(worldPt.x, worldPt.y + 0.18, worldPt.z);
    this.ecoGroup.add(obj);
    this.ecoCalloutObj = obj;
  }

  private updateButterflyStageModel(stageIdx: number): void {
    if (stageIdx === this.lastButterflyStage) return;
    this.lastButterflyStage = stageIdx;
    const names = ['알 (1단계)', '애벌레 (2단계)', '번데기 (3단계)', '어른벌레 · 배추흰나비 (4단계)'];
    const descs = [
      '배춧잎 뒷면에 붙은 작고 노란 옥수수 모양의 알이에요.',
      '알에서 깨어나 배춧잎을 갉아 먹으며 허물을 벗고 쑥쑥 자라요.',
      '먹이를 먹지 않고 단단한 껍질 속에서 어른벌레로 변신(탈바꿈)해요.',
      '날개가 활짝 펼쳐진 배추흰나비가 되어 꽃꿀을 먹고 다시 알을 낳아요!'
    ];
    const url = `/models/eco/butterfly_stage${Math.max(0, Math.min(3, stageIdx))}.glb`;
    void this.loadCartoonPlantTemplate(url).then((model) => {
      if (!model) return;
      while (this.butterflyStageMount.children.length > 0) {
        this.butterflyStageMount.remove(this.butterflyStageMount.children[0]);
      }
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model);
      const sz = new THREE.Vector3();
      box.getSize(sz);
      const sc = 0.28 / Math.max(0.04, Math.max(sz.x, sz.y, sz.z));
      model.scale.setScalar(sc);
      model.updateMatrixWorld(true);
      const sb = new THREE.Box3().setFromObject(model);
      const c = new THREE.Vector3();
      sb.getCenter(c);
      model.position.set(-c.x, -sb.min.y, -c.z);
      model.userData.ecoTitle = `🦋 배추흰나비 한살이 · ${names[stageIdx] ?? ''}`;
      model.userData.ecoDesc = descs[stageIdx] ?? '';
      this.butterflyStageMount.add(model);
    });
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
    if (!this.livingAnatomy) return;
    this.livingAnatomy.setSelectedOrgan(organId);
    // Smoothly zoom camera right up close to inspect the selected organ!
    const pose = this.livingAnatomy.getOrganFocusPose(organId);
    this.organZoomAnim = {
      targetPos: pose.cameraPos,
      targetLook: pose.target,
      active: true
    };
    this.isOrganZoomed = true;
    // Make outer translucent skin extra clear during close-up organ inspection!
    this.livingAnatomy.setSkinOpacity(0.06);

    const card = ORGAN_CURRICULUM_CARDS[organId];
    if (card) {
      if (this.anatomyOrganCalloutObj) {
        this.anatomyGroup.remove(this.anatomyOrganCalloutObj);
      }
      const el = document.createElement('div');
      el.className = 'css2d-part-callout';
      el.innerHTML = `<div class="css2d-part-title">🔎 ${card.nameKo}</div><div class="css2d-part-desc">${card.liveActionKo}</div>`;
      const lbl = new CSS2DObject(el);
      lbl.position.set(pose.target.x + 0.12, pose.target.y + 0.08, pose.target.z);
      this.anatomyGroup.add(lbl);
      this.anatomyOrganCalloutObj = lbl;
    }
  }

  resetAnatomyZoom(): void {
    this.isOrganZoomed = false;
    this.livingAnatomy?.setSkinOpacity(0.22);
    if (this.anatomyOrganCalloutObj) {
      this.anatomyGroup.remove(this.anatomyOrganCalloutObj);
      this.anatomyOrganCalloutObj = null;
    }
    this.organZoomAnim = {
      targetPos: new THREE.Vector3(0.18, 1.18, 2.25),
      targetLook: new THREE.Vector3(0.05, 0.92, 0.0),
      active: true
    };
  }

  isAnatomyOrganZoomed(): boolean {
    return this.isOrganZoomed;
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

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  applySettings(settings: AppSettings): void {
    this.lightingPreset = settings.lightingPreset;
    this.shadowsEnabled = settings.shadowsEnabled;
    this.particlesEnabled = settings.particlesEnabled;
    this.controls.rotateSpeed = 0.85 * settings.cameraSensitivity;
    this.controls.zoomSpeed = 0.95 * settings.cameraSensitivity;
    if (!settings.particlesEnabled) {
      this.botanyWaterParticles?.setActive(false);
      this.botanyPhotoParticles?.setActive(false);
    }
    this.applyLightingAndQuality();
  }

  setGraphicsQuality(quality: GraphicsQuality): void {
    this.graphicsQuality = quality;
    if (quality === 'high' && !this.hqEnvTex) {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const env = new RoomEnvironment();
      this.hqEnvTex = pmrem.fromScene(env, 0.04).texture;
      env.dispose();
      pmrem.dispose();
    }
    this.applyLightingAndQuality();
  }

  private applyLightingAndQuality(): void {
    const quality = this.graphicsQuality;
    const allowShadows = this.shadowsEnabled && quality !== 'low';
    const bgHex =
      this.lightingPreset === 'warm'
        ? 0xf7eee0
        : this.lightingPreset === 'evening'
        ? 0x1e303b
        : this.lightingPreset === 'focus'
        ? 0xf0f4f7
        : 0xeaf5f2;
    this.scene.background = new THREE.Color(bgHex);
    this.hemiLight.intensity = this.lightingPreset === 'evening' ? 0.58 : 0.95;
    this.dirLight.color.setHex(this.lightingPreset === 'warm' ? 0xffe5b8 : this.lightingPreset === 'evening' ? 0xc2d8ff : 0xfffef4);
    this.dirLight.intensity = this.lightingPreset === 'evening' ? 0.95 : 1.25;
    this.dirLight.castShadow = allowShadows;
    this.scene.environment = quality === 'low' ? null : this.hqEnvTex;
    this.renderer.toneMappingExposure = quality === 'high' ? 1.12 : 1.02;
    this.renderer.setPixelRatio(
      quality === 'high' ? Math.min(window.devicePixelRatio, 2) : quality === 'standard' ? Math.min(window.devicePixelRatio, 1.5) : 1
    );
    this.renderer.shadowMap.enabled = allowShadows;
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

    // 1. Plant Growth & Organs (Powered by Real CC0 Cartoon GLB Growth Stages!)
    if (state.viewMode === 'plant_growth') {
      const res = evaluatePlantGrowth(state.expWater, state.expLight, state.plantDayIdx);
      const [exp, ctrl] = res.pots;
      const expH = Math.max(0.14, exp.height_cm * 0.042);
      const ctrlH = Math.max(0.16, ctrl.height_cm * 0.042);

      const pickStageUrl = (species: BotanySpeciesId, dayIdx: number, wilted: boolean): string => {
        if (species === 'carrot') return '/models/plants/carrot_root.glb';
        if (species === 'corn') return '/models/plants/corn_stalk.glb';
        const st = wilted ? Math.min(2, dayIdx + 1) : dayIdx === 0 ? 1 : dayIdx === 1 ? 3 : 4;
        return `/models/plants/${species}_stage${st}.glb`;
      };

      const expUrl = pickStageUrl(this.activeBotanySpecies, state.plantDayIdx, exp.leafStateKo === '시듦');
      const ctrlUrl = pickStageUrl(this.activeBotanySpecies, state.plantDayIdx, false);
      const expTint = exp.leafStateKo === '시듦' ? 0x9e8f2a : exp.leafStateKo === '잎이 옅어짐' ? 0xdce775 : undefined;
      const expDroop = exp.leafStateKo === '시듦' ? -0.34 : 0;

      const expKey = `${expUrl}-${expH.toFixed(2)}-${expDroop}-${expTint ?? 'none'}`;
      if (expKey !== this.lastExpGlbKey) {
        this.lastExpGlbKey = expKey;
        this.mountCartoonPlantStage(this.expPlantMount, expUrl, expH, expDroop, expTint);
      }

      const ctrlKey = `${ctrlUrl}-${ctrlH.toFixed(2)}`;
      if (ctrlKey !== this.lastCtrlGlbKey) {
        this.lastCtrlGlbKey = ctrlKey;
        this.mountCartoonPlantStage(this.ctrlPlantMount, ctrlUrl, ctrlH, 0);
      }

      if (this.expSoilMesh && this.wateringTimer <= 0) {
        (this.expSoilMesh.material as THREE.MeshStandardMaterial).color.setHex(state.expWater === 1 ? 0x3b281c : 0x7c624d);
      }

      (this.growLampBulb.material as THREE.MeshStandardMaterial).emissiveIntensity = state.expLight === 1 ? 1.4 : 0.05;
      (this.starchLeafExposed.material as THREE.MeshStandardMaterial).color.setHex(
        state.leafStarchRevealed ? 0x283593 : 0x4caf50
      );
      this.stemCutDisk.position.y = 0.04 + state.stemCutHeight_cm * 0.015;
    }

    // 2. Eco Turntable & 3D Butterfly Metamorphosis Stage
    if (state.viewMode === 'eco_classify') {
      this.ecoTurnGroup.rotation.y = (state.specimenRotation_deg * Math.PI) / 180;
      this.updateButterflyStageModel(state.butterflyStageIdx);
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
    this.labelRenderer.setSize(w, h);
  }

  dispose(): void {
    this.renderer.setAnimationLoop(null);
    this.timer.dispose();
    this.botanyWaterParticles?.dispose();
    this.botanyPhotoParticles?.dispose();
    this.ambientPollenParticles?.dispose();
    this.livingAnatomy?.dispose();
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.labelRenderer.domElement.remove();
  }
}
