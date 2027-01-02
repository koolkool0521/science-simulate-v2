import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import type { AppSettings, LightingPreset } from '../core/settingsStore.ts';
import type { CircuitBoardState, CircuitGraphSolution } from '../core/circuitGraphSolver.ts';
import type { CircuitCornerConfig, CircuitCornerMetrics } from '../core/circuitSim.ts';
import type { GraphicsQuality, LabObject, Pose, RoomState } from '../core/types.ts';
import { ActionAnimator, type ActionAnimKind } from './ActionAnimator.ts';
import { type ApparatusVisual, createApparatusVisual } from './ApparatusFactory.ts';
import { AssetManager, type SpawnedManifestInstance } from './AssetManager.ts';
import {
  BENCH_BOUNDS,
  type BenchChemicalTag,
  type BenchPhysicsBodySpec,
  BenchPhysicsSystem
} from './BenchPhysicsSystem.ts';
import { CircuitCorner3D } from './CircuitCorner3D.ts';
import { FirstPersonHands3D } from './FirstPersonHands3D.ts';
import {
  type AdventureStateSnapshot,
  type CarriedToolState,
  KidScientistAdventure,
  type WebStationInfo
} from './KidScientistAdventure.ts';
import { BurstParticleManager, type ReactionParticleMode } from './LabParticleSystem.ts';
import { LivingHumanAnatomy } from './LivingHumanAnatomy.ts';
import { type ThermalObjectState, ToolInteractionSystem } from './ToolInteractionSystem.ts';
import {
  addToonOutline,
  createToonMaterial,
  getBrushedMetalPbrMaps,
  getEpoxyBenchPbrMaps,
  makeStylizedChalkboardTexture,
  TABLE_TOP_Y
} from './ToonMaterials.ts';

export interface SceneInteractionCallbacks {
  onSelectObject: (id: string | null) => void;
  onMoveObject: (id: string, pose: Pose) => void;
  onDropMount?: (childId: string, parentId: string) => void;
  onDropPour?: (fromId: string, toId: string) => void;
  onTapBenchPlace: (worldPos: { x: number; y: number; z: number }) => void;
  onAdventureStateChanged?: (snap: AdventureStateSnapshot) => void;
  onAdventureStationInteract?: (station: WebStationInfo) => void;
  onManifestStateChanged?: () => void;
  onContainerSpilled?: (id: string, labelKo: string, volume_mL: number) => void;
  onBenchPhysicsChanged?: (tippedCount: number, puddleCount: number, alertKo?: string) => void;
  onFireHazard?: (code: 'HAZARD_ALCOHOL_FIRE' | 'HAZARD_FLAMMABLE_FIRE' | 'HAZARD_DRY_BOIL_SHOCK', messageKo: string) => void;
  onEngineThermalSync?: (id: string, nextTempC: number, evaporated_g: number) => void;
  onWindPushCart?: (cartId: string, deltaPos_m: number, accel_m_s2: number, windSpeed_m_s: number) => void;
}

const DEFAULT_CAMERA_POS = new THREE.Vector3(0.05, 1.46, 2.02);
const DEFAULT_TARGET = new THREE.Vector3(0.05, 0.14, 0.04);

export class LabSceneManager {
  private container: HTMLElement;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private composerTarget: THREE.WebGLRenderTarget | null = null;
  private labelRenderer: CSS2DRenderer;
  private controls: OrbitControls;
  private timer: THREE.Timer;
  private visuals = new Map<string, ApparatusVisual>();
  private assetManager: AssetManager;
  private benchPhysics: BenchPhysicsSystem;
  private toolInteractions: ToolInteractionSystem;
  private manifestInstances = new Map<string, SpawnedManifestInstance>();
  private manifestLiquidState = new Map<string, { fraction: number; colorHex: number }>();
  private manifestSpawnCounter = 0;
  private selectedManifestId: string | null = null;
  private pendingManifestDragId: string | null = null;
  private manifestDownScreen: { x: number; y: number } | null = null;
  private draggingManifestId: string | null = null;
  private hoveredRoot: THREE.Object3D | null = null;
  private hoverTooltipObj: CSS2DObject;
  private hoverTooltipEl: HTMLDivElement;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private benchPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -TABLE_TOP_Y);
  private floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.92);
  private draggingId: string | null = null;
  private selectedId: string | null = null;
  private tapPlaceArmed = false;
  private lowSpec = false;
  private graphicsQuality: GraphicsQuality = 'high';
  private hemiLight!: THREE.HemisphereLight;
  private dirLight!: THREE.DirectionalLight;
  private fillLight!: THREE.DirectionalLight;
  private warmSunLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private eveningPendantA!: THREE.PointLight;
  private eveningPendantB!: THREE.PointLight;
  private sunBeamGroup = new THREE.Group();
  private hqEnvTex: THREE.Texture | null = null;
  private dustMotes: THREE.Points | null = null;
  private burstParticles!: BurstParticleManager;
  private lightingPreset: LightingPreset = 'sunny';
  private shadowsEnabled = true;
  private particlesEnabled = true;
  private paused = false;
  private lastTapTime = 0;
  private lastTapId: string | null = null;
  private latestState: RoomState | null = null;
  private callbacks: SceneInteractionCallbacks;
  private resizeObserver: ResizeObserver;
  private hands: FirstPersonHands3D;
  private animator: ActionAnimator;
  private adventure: KidScientistAdventure;
  private circuitCorner: CircuitCorner3D;
  private classroomAnatomy: LivingHumanAnatomy | null = null;

  // Smooth continuous cart interpolation (prevents sudden teleporting!)
  private visualCartPos_m = new Map<string, number>();

  // Automatic beaker close-up camera focus (zoom in -> show rising level -> return to original view!)
  private focusAnim: {
    phase: 'zoom_in' | 'hold' | 'return';
    elapsed: number;
    savedCamPos: THREE.Vector3;
    savedTarget: THREE.Vector3;
    focusCamPos: THREE.Vector3;
    focusTarget: THREE.Vector3;
  } | null = null;

  constructor(container: HTMLElement, callbacks: SceneInteractionCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xdbeaf0);
    this.scene.fog = new THREE.Fog(0xdbeaf0, 9.5, 22);

    const w = Math.max(container.clientWidth, 320);
    const h = Math.max(container.clientHeight, 240);
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.08, 40);
    this.camera.position.copy(DEFAULT_CAMERA_POS);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    // Synchronized CSS2DRenderer for crisp hover tooltips & 3D sub-mesh educational callout labels!
    this.labelRenderer = new CSS2DRenderer();
    this.labelRenderer.setSize(w, h);
    this.labelRenderer.domElement.style.position = 'absolute';
    this.labelRenderer.domElement.style.inset = '0';
    this.labelRenderer.domElement.style.pointerEvents = 'none';
    this.labelRenderer.domElement.style.zIndex = '4';
    container.appendChild(this.labelRenderer.domElement);

    this.hoverTooltipEl = document.createElement('div');
    this.hoverTooltipEl.className = 'css2d-hover-bubble';
    this.hoverTooltipEl.style.display = 'none';
    this.hoverTooltipObj = new CSS2DObject(this.hoverTooltipEl);
    this.scene.add(this.hoverTooltipObj);

    this.assetManager = new AssetManager(() => this.callbacks.onManifestStateChanged?.());
    void this.assetManager.probeAllGlbAvailability();

    this.toolInteractions = new ToolInteractionSystem(this.scene, {
      onAlert: (messageKo, _sev, hazardCode) => {
        if (hazardCode) {
          this.callbacks.onFireHazard?.(hazardCode, messageKo);
        } else {
          this.callbacks.onBenchPhysicsChanged?.(
            this.benchPhysics.getTippedCount(),
            this.benchPhysics.getPuddleCount() + this.toolInteractions.getActiveFireCount(),
            messageKo
          );
        }
      },
      onStateChanged: () => this.callbacks.onManifestStateChanged?.(),
      onEngineThermalSync: (id, nextTempC, evaporated_g) => {
        this.callbacks.onEngineThermalSync?.(id, nextTempC, evaporated_g);
      },
      onWindPushCart: (cartId, deltaPos_m, accel_m_s2, windSpeed_m_s) => {
        this.callbacks.onWindPushCart?.(cartId, deltaPos_m, accel_m_s2, windSpeed_m_s);
      }
    });

    this.benchPhysics = new BenchPhysicsSystem(this.scene, {
      onEngineBodyPushed: (id, x, z) => {
        const obj = this.latestState?.objects.find((o) => o.id === id);
        if (obj) {
          obj.pose.position.x = x;
          obj.pose.position.z = z;
        }
      },
      onContainerSpilled: (info) => {
        if (info.kind === 'engine') {
          this.callbacks.onContainerSpilled?.(info.id, info.labelKo, info.volume_mL);
        } else {
          const inst = this.manifestInstances.get(info.id);
          if (inst?.assetId === 'alcohol_lamp' && inst.glbCtrl?.isActionActive('ignite')) {
            // LIT ALCOHOL LAMP TIPPED OVER -> REAL BENCH ALCOHOL FIRE!!
            this.toolInteractions.spawnBenchAlcoholFire(inst.group.position.x, inst.group.position.z, inst.entry.name);
            return;
          }
          inst?.proceduralCtrl?.setLiquid?.(0, info.colorHex);
          this.manifestLiquidState.set(info.id, { fraction: 0, colorHex: info.colorHex });
          this.callbacks.onBenchPhysicsChanged?.(
            this.benchPhysics.getTippedCount(),
            this.benchPhysics.getPuddleCount(),
            `💥 ${info.labelKo}이(가) 넘어져 용액이 실험대에 쏟아졌습니다!`
          );
        }
      },
      onPuddleReaction: (messageKo) => {
        this.callbacks.onBenchPhysicsChanged?.(
          this.benchPhysics.getTippedCount(),
          this.benchPhysics.getPuddleCount(),
          messageKo
        );
      },
      onPhysicsSummaryChanged: (tippedCount, puddleCount) => {
        this.callbacks.onBenchPhysicsChanged?.(tippedCount, puddleCount);
      }
    });

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(DEFAULT_TARGET);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.47;
    this.controls.minDistance = 0.65;
    this.controls.maxDistance = 5.8;
    this.controls.update();

    this.timer = new THREE.Timer();
    this.timer.connect(document);
    this.burstParticles = new BurstParticleManager(this.scene);
    this.hands = new FirstPersonHands3D(this.scene);
    this.animator = new ActionAnimator(this.scene, this.hands);

    this.buildBrightScienceRoom();
    this.circuitCorner = new CircuitCorner3D(this.scene);
    this.adventure = new KidScientistAdventure(
      this.scene,
      (snap) => this.callbacks.onAdventureStateChanged?.(snap),
      (station) => this.callbacks.onAdventureStationInteract?.(station)
    );
    this.controls.enabled = false; // Starts in Kid Scientist Explore Mode!
    this.initHighQualityEnv();
    this.initPostProcessing(w, h);
    this.setGraphicsQuality('high');
    this.bindPointerEvents();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.renderer.setAnimationLoop(() => this.renderFrame());
  }

  private buildBrightScienceRoom(): void {
    // Soft daylight illumination with upgraded soft shadow bias/radius + lighting preset hooks
    this.hemiLight = new THREE.HemisphereLight(0xf6fcff, 0xa8bcc4, 0.95);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xfffcf2, 1.35);
    this.dirLight.position.set(3.2, 4.8, 2.9);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(2048, 2048);
    this.dirLight.shadow.camera.near = 0.5;
    this.dirLight.shadow.camera.far = 16;
    this.dirLight.shadow.camera.left = -3.8;
    this.dirLight.shadow.camera.right = 3.8;
    this.dirLight.shadow.camera.top = 2.9;
    this.dirLight.shadow.camera.bottom = -2.9;
    this.dirLight.shadow.bias = -0.0003;
    this.dirLight.shadow.normalBias = 0.02;
    this.dirLight.shadow.radius = 2.6;
    this.scene.add(this.dirLight);

    this.fillLight = new THREE.DirectionalLight(0xcbe8ff, 0.45);
    this.fillLight.position.set(-3.2, 2.5, -2.2);
    this.scene.add(this.fillLight);

    // Warm classroom window sunlight accent
    this.warmSunLight = new THREE.DirectionalLight(0xffe6b8, 0.78);
    this.warmSunLight.position.set(-4.2, 3.1, 2.0);
    this.scene.add(this.warmSunLight);

    // Subtle cool sky rim light from rear-right for cinema specular depth on glass & characters
    this.rimLight = new THREE.DirectionalLight(0xd0e8ff, 0.55);
    this.rimLight.position.set(2.4, 2.6, -3.1);
    this.scene.add(this.rimLight);

    // Warm overhead pendant lights (activate smoothly in 'evening' lighting preset!)
    this.eveningPendantA = new THREE.PointLight(0xffdfb0, 0, 7.5, 1.6);
    this.eveningPendantA.position.set(-1.1, 2.25, 0.1);
    this.scene.add(this.eveningPendantA);

    this.eveningPendantB = new THREE.PointLight(0xffdfb0, 0, 7.5, 1.6);
    this.eveningPendantB.position.set(1.25, 2.25, 0.1);
    this.scene.add(this.eveningPendantB);

    // Soft translucent sunlight shafts streaming from the left classroom window!
    if (typeof document !== 'undefined') {
      const beamCv = document.createElement('canvas');
      beamCv.width = 64;
      beamCv.height = 128;
      const bctx = beamCv.getContext('2d')!;
      const bg = bctx.createLinearGradient(0, 0, 0, 128);
      bg.addColorStop(0, 'rgba(255, 248, 214, 0.18)');
      bg.addColorStop(0.55, 'rgba(255, 245, 200, 0.08)');
      bg.addColorStop(1, 'rgba(255, 245, 200, 0)');
      bctx.fillStyle = bg;
      bctx.fillRect(0, 0, 64, 128);
      const beamTex = new THREE.CanvasTexture(beamCv);
      beamTex.colorSpace = THREE.SRGBColorSpace;
      const beamMat = new THREE.MeshBasicMaterial({
        map: beamTex,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      for (let i = 0; i < 3; i++) {
        const shaft = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 3.8), beamMat);
        shaft.position.set(-2.95 + i * 0.45, 1.05, -0.75 + i * 0.62);
        shaft.rotation.z = -0.62;
        shaft.rotation.y = 0.18;
        this.sunBeamGroup.add(shaft);
      }
      this.scene.add(this.sunBeamGroup);
    }

    const texLoader = new THREE.TextureLoader();

    // Expanded Left Side Wall + Sunlit Classroom Window (widened classroom!)
    const leftWall = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 5.6),
      new THREE.MeshStandardMaterial({ color: 0xf6f3e8, roughness: 0.88 })
    );
    leftWall.rotation.y = Math.PI / 2;
    leftWall.position.set(-4.85, 1.65, 0.2);
    this.scene.add(leftWall);

    const winTex = texLoader.load('/textures/classroom-window-view.jpg');
    winTex.colorSpace = THREE.SRGBColorSpace;
    const winFrame = new THREE.Mesh(
      new THREE.BoxGeometry(0.10, 1.82, 2.85),
      new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.4 })
    );
    winFrame.position.set(-4.80, 1.25, -0.35);
    this.scene.add(winFrame);
    const winPane = new THREE.Mesh(
      new THREE.PlaneGeometry(2.72, 1.68),
      new THREE.MeshBasicMaterial({ map: winTex })
    );
    winPane.rotation.y = Math.PI / 2;
    winPane.position.set(-4.74, 1.25, -0.35);
    this.scene.add(winPane);

    // Subtle golden sunlight dust motes floating gently in High-Quality Mode
    const moteCount = 110;
    const motePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePos[i * 3] = (Math.random() - 0.5) * 6.8;
      motePos[i * 3 + 1] = 0.25 + Math.random() * 2.1;
      motePos[i * 3 + 2] = (Math.random() - 0.5) * 4.2;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    const moteMat = new THREE.PointsMaterial({
      color: 0xfff2c6,
      size: 0.022,
      transparent: true,
      opacity: 0.55,
      depthWrite: false
    });
    this.dustMotes = new THREE.Points(moteGeo, moteMat);
    this.scene.add(this.dustMotes);

    // Expanded Main Lab Workbench (4.2m × 1.65m) — Photorealistic Matte-Satin Epoxy PBR (Color + Roughness + Micro-Grain Bump)!
    const epoxyPbr = getEpoxyBenchPbrMaps();
    const topGeo = new THREE.BoxGeometry(4.2, 0.08, 1.65);
    const topMat = new THREE.MeshPhysicalMaterial({
      map: epoxyPbr.map,
      roughnessMap: epoxyPbr.roughnessMap,
      bumpMap: epoxyPbr.bumpMap,
      bumpScale: 0.0028,
      roughness: 0.76,
      metalness: 0.04,
      clearcoat: 0.0,
      envMapIntensity: 0.42
    });
    const benchTop = new THREE.Mesh(topGeo, topMat);
    benchTop.position.set(0.05, TABLE_TOP_Y - 0.04, 0.05);
    benchTop.receiveShadow = true;
    this.scene.add(benchTop);

    // Matte-satin dark anti-slip chemical lab mat with micro-grain roughness
    const matGeo = new THREE.BoxGeometry(3.94, 0.004, 1.44);
    const matMat = new THREE.MeshPhysicalMaterial({
      color: 0x1b2833,
      roughnessMap: epoxyPbr.roughnessMap,
      bumpMap: epoxyPbr.bumpMap,
      bumpScale: 0.0022,
      roughness: 0.84,
      metalness: 0.02,
      clearcoat: 0.0,
      envMapIntensity: 0.35
    });
    const labMat = new THREE.Mesh(matGeo, matMat);
    labMat.position.set(0.05, TABLE_TOP_Y - 0.001, 0.05);
    labMat.receiveShadow = true;
    this.scene.add(labMat);

    // Crisp wooden front trim border around bench top
    const woodTrimMat = createToonMaterial(0xd9a066);
    const frontTrim = new THREE.Mesh(new THREE.BoxGeometry(4.24, 0.082, 0.045), woodTrimMat);
    frontTrim.position.set(0.05, TABLE_TOP_Y - 0.04, 0.875);
    this.scene.add(frontTrim);

    // Stylized classroom apparatus display shelf on back-right wall
    const shelfWood = createToonMaterial(0xd2975e);
    const shelfGroup = new THREE.Group();
    shelfGroup.position.set(2.45, 0.25, -3.12);
    const shelfBack = new THREE.Mesh(new THREE.BoxGeometry(1.32, 1.18, 0.04), createToonMaterial(0xeed7be));
    shelfBack.position.set(0, 0.59, -0.14);
    shelfGroup.add(shelfBack);
    for (const sy of [0.16, 0.55, 0.94]) {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.035, 0.28), shelfWood);
      plank.position.set(0, sy, 0);
      plank.castShadow = true;
      plank.receiveShadow = true;
      shelfGroup.add(plank);
    }
    for (const sx of [-0.64, 0.64]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.2, 0.28), shelfWood);
      side.position.set(sx, 0.59, 0);
      shelfGroup.add(side);
    }
    addToonOutline(shelfGroup, 1.015, 0x3e2723);
    this.scene.add(shelfGroup);

    // Stylized Korean science classroom chalk header strip on upper left back wall
    const chalkMini = new THREE.Mesh(
      new THREE.PlaneGeometry(1.95, 0.82),
      new THREE.MeshBasicMaterial({ map: makeStylizedChalkboardTexture() })
    );
    chalkMini.position.set(-3.15, 1.72, -3.29);
    this.scene.add(chalkMini);

    // Brushed stainless steel Cart track rail on left side of bench
    const metalPbr = getBrushedMetalPbrMaps();
    const trackGeo = new THREE.BoxGeometry(1.35, 0.012, 0.28);
    const trackMat = new THREE.MeshPhysicalMaterial({
      color: 0xaabac4,
      metalness: 0.85,
      roughness: 0.28,
      roughnessMap: metalPbr.roughnessMap,
      bumpMap: metalPbr.bumpMap,
      bumpScale: 0.0015,
      clearcoat: 0.22,
      envMapIntensity: 1.35
    });
    const track = new THREE.Mesh(trackGeo, trackMat);
    track.position.set(-1.18, 0.006, 0.28);
    track.receiveShadow = true;
    this.scene.add(track);

    // Warm oak wooden table frame & legs upgraded with Nano Banana wood PBR texture!
    const woodTex = texLoader.load('/textures/lab-bench-wood.jpg');
    woodTex.colorSpace = THREE.SRGBColorSpace;
    woodTex.wrapS = THREE.RepeatWrapping;
    woodTex.wrapT = THREE.RepeatWrapping;
    woodTex.repeat.set(2.5, 1);

    const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0xf4e3cf, roughness: 0.65 });
    const apron = new THREE.Mesh(new THREE.BoxGeometry(4.05, 0.14, 1.50), woodMat);
    apron.position.set(0.05, -0.15, 0.05);
    this.scene.add(apron);

    const legGeo = new THREE.BoxGeometry(0.11, 0.85, 0.11);
    for (const lx of [-1.88, 1.98]) {
      for (const lz of [-0.62, 0.72]) {
        const leg = new THREE.Mesh(legGeo, woodMat);
        leg.position.set(lx, -0.5, lz);
        this.scene.add(leg);
      }
    }

    // Spacious Science Room natural oak parquet floor & expanded classroom walls
    const floorTex = texLoader.load('/textures/classroom-floor-wood.jpg');
    floorTex.colorSpace = THREE.SRGBColorSpace;
    floorTex.wrapS = THREE.RepeatWrapping;
    floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(7, 7);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 18),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.68, metalness: 0.04 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.92;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const backWall = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 5.6),
      new THREE.MeshStandardMaterial({ color: 0xf7f4ea, roughness: 0.88 })
    );
    backWall.position.set(0, 1.65, -3.35);
    this.scene.add(backWall);

    // Expanded Side right wall with realistic Korean Human Body Anatomy Wall Chart!
    const rightWall = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 5.6),
      new THREE.MeshStandardMaterial({ color: 0xf5f1e6, roughness: 0.88 })
    );
    rightWall.rotation.y = -Math.PI / 2;
    rightWall.position.set(4.85, 1.65, 0.2);
    this.scene.add(rightWall);

    const anatomyChartTex = texLoader.load('/textures/human-anatomy-chart.jpg');
    anatomyChartTex.colorSpace = THREE.SRGBColorSpace;
    const chartFrame = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 1.28, 2.08),
      new THREE.MeshStandardMaterial({ color: 0x6d4c41, roughness: 0.45 })
    );
    chartFrame.position.set(4.78, 1.08, 0.25);
    this.scene.add(chartFrame);
    const chartFace = new THREE.Mesh(
      new THREE.PlaneGeometry(1.96, 1.16),
      new THREE.MeshBasicMaterial({ map: anatomyChartTex })
    );
    chartFace.rotation.y = -Math.PI / 2;
    chartFace.position.set(4.74, 1.08, 0.25);
    this.scene.add(chartFace);

    // Full-scale Living 3D Human Anatomy Stand in the spacious right classroom zone!
    this.classroomAnatomy = new LivingHumanAnatomy();
    this.classroomAnatomy.root.position.set(3.55, -0.92, 0.42);
    this.classroomAnatomy.root.rotation.y = -Math.PI * 0.42;
    this.classroomAnatomy.root.scale.setScalar(0.98);
    this.scene.add(this.classroomAnatomy.root);

    // Back wall reagent cabinet + sink silhouette for authentic elementary science classroom depth
    const cabMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0xedd7bc, roughness: 0.62 });
    const cabinet = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.9, 0.48), cabMat);
    cabinet.position.set(-3.45, 0.12, -3.02);
    this.scene.add(cabinet);

    const glassDoor = new THREE.Mesh(
      new THREE.PlaneGeometry(1.38, 0.96),
      new THREE.MeshStandardMaterial({ color: 0xbde2ee, transparent: true, opacity: 0.45, roughness: 0.1 })
    );
    glassDoor.position.set(-3.45, 0.48, -2.77);
    this.scene.add(glassDoor);

    // Framed Nano Banana Korean Elementary Science Safety Poster on back wall (left of chalkboard)
    const posterTex = texLoader.load('/textures/science-room-poster.jpg');
    posterTex.colorSpace = THREE.SRGBColorSpace;
    const posterFrame = new THREE.Mesh(
      new THREE.BoxGeometry(1.22, 0.88, 0.03),
      new THREE.MeshStandardMaterial({ color: 0x37474f, roughness: 0.45 })
    );
    posterFrame.position.set(-2.32, 0.86, -3.30);
    this.scene.add(posterFrame);
    const posterFace = new THREE.Mesh(
      new THREE.PlaneGeometry(1.16, 0.82),
      new THREE.MeshBasicMaterial({ map: posterTex })
    );
    posterFace.position.set(-2.32, 0.86, -3.28);
    this.scene.add(posterFace);

    // Second framed visual poster: 3D Lab Action & Animation Relationship Diagram (right of chalkboard)
    const flowTex = texLoader.load('/textures/lab-action-flow.svg');
    flowTex.colorSpace = THREE.SRGBColorSpace;
    const flowFrame = new THREE.Mesh(
      new THREE.BoxGeometry(1.55, 0.95, 0.04),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25 })
    );
    flowFrame.position.set(1.75, 1.32, -3.30);
    this.scene.add(flowFrame);
    const flowFace = new THREE.Mesh(
      new THREE.PlaneGeometry(1.48, 0.88),
      new THREE.MeshBasicMaterial({ map: flowTex })
    );
    flowFace.position.set(1.75, 1.32, -3.275);
    this.scene.add(flowFace);

    // Lab sink on right back side
    const sinkBase = new THREE.Mesh(
      new THREE.BoxGeometry(1.05, 0.9, 0.58),
      new THREE.MeshStandardMaterial({ color: 0xe0eaec, roughness: 0.5 })
    );
    sinkBase.position.set(3.75, -0.45, -2.95);
    this.scene.add(sinkBase);
    const faucet = new THREE.Mesh(
      new THREE.TorusGeometry(0.08, 0.014, 10, 18, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0xcfd8dc, metalness: 0.9, roughness: 0.15 })
    );
    faucet.position.set(3.75, 0.08, -3.14);
    this.scene.add(faucet);
  }

  private initHighQualityEnv(): void {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.hqEnvTex = pmrem.fromScene(roomEnv, 0.04).texture;
    roomEnv.dispose();
    pmrem.dispose();
  }

  /**
   * Initializes WebGL2 HDR MSAA Post-Processing pipeline:
   * RenderPass -> Selective Cinema UnrealBloomPass (threshold 0.92: blooms flames, lava, bulbs, beams) -> OutputPass (ACES Filmic + sRGB)
   */
  private initPostProcessing(w: number, h: number): void {
    try {
      const pr = Math.min(window.devicePixelRatio, 2);
      const rt = new THREE.WebGLRenderTarget(Math.max(1, Math.floor(w * pr)), Math.max(1, Math.floor(h * pr)), {
        type: THREE.HalfFloatType,
        samples: 4
      });
      const composer = new EffectComposer(this.renderer, rt);
      composer.setPixelRatio(pr);
      composer.setSize(w, h);

      const renderPass = new RenderPass(this.scene, this.camera);
      // Ultra-clean selective HDR Bloom (threshold 2.2): completely eliminates RoomEnvironment reflection haze while blooming true HDR flames, lava & bulbs!
      const bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.16, 0.26, 2.2);
      const outputPass = new OutputPass();

      composer.addPass(renderPass);
      composer.addPass(bloomPass);
      composer.addPass(outputPass);

      this.composerTarget = rt;
      this.bloomPass = bloomPass;
      this.composer = composer;
    } catch {
      this.composer = null;
    }
  }

  setFirstPersonHandsEnabled(enabled: boolean): void {
    this.hands.setEnabled(enabled);
  }

  isFirstPersonHandsEnabled(): boolean {
    return this.hands.isEnabled();
  }

  // === Manifest Apparatus Pipeline (Procedural + External GLB) ===

  getAssetManager(): AssetManager {
    return this.assetManager;
  }

  getSpawnedManifestInstances(): SpawnedManifestInstance[] {
    return [...this.manifestInstances.values()];
  }

  getSelectedObjectScreenAnchor(): { x: number; y: number; kind: 'engine' | 'manifest'; id: string } | null {
    if (this.adventure.isExploreMode()) return null;
    let worldPos: THREE.Vector3 | null = null;
    let kind: 'engine' | 'manifest' = 'engine';
    let id = '';

    if (this.selectedId) {
      const vis = this.visuals.get(this.selectedId);
      if (vis) {
        worldPos = vis.group.position.clone();
        worldPos.y += 0.22;
        kind = 'engine';
        id = this.selectedId;
      }
    } else if (this.selectedManifestId) {
      const inst = this.manifestInstances.get(this.selectedManifestId);
      if (inst) {
        worldPos = inst.group.position.clone();
        worldPos.y += Math.max(0.14, inst.entry.targetHeightM + 0.06);
        kind = 'manifest';
        id = this.selectedManifestId;
      }
    }
    if (!worldPos) return null;

    const proj = worldPos.clone().project(this.camera);
    if (proj.z > 1) return null; // behind camera
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    const sx = (proj.x * 0.5 + 0.5) * w;
    const sy = (-proj.y * 0.5 + 0.5) * h;
    return {
      x: Math.max(155, Math.min(w - 155, sx)),
      y: Math.max(96, Math.min(h - 110, sy)),
      kind,
      id
    };
  }

  getSelectedManifestId(): string | null {
    return this.selectedManifestId;
  }

  async spawnManifestAsset(assetId: string): Promise<SpawnedManifestInstance | null> {
    this.manifestSpawnCounter += 1;
    const instanceId = `manifest-${assetId}-${this.manifestSpawnCounter}`;
    const inst = await this.assetManager.loadOrCreateAsset(assetId, instanceId);
    if (!inst) return null;

    // Place cleanly on the expanded workbench without crowding center tools
    const col = (this.manifestSpawnCounter - 1) % 6;
    const row = Math.floor((this.manifestSpawnCounter - 1) / 6) % 3;
    const x = -0.82 + col * 0.34;
    const z = -0.34 + row * 0.34;
    inst.group.position.set(x, TABLE_TOP_Y, z);

    this.scene.add(inst.group);
    this.manifestInstances.set(instanceId, inst);
    this.spawnBurst(new THREE.Vector3(x, TABLE_TOP_Y + 0.08, z), 0x38bdf8, 18);
    if (inst.proceduralCtrl?.setLiquid) {
      this.manifestLiquidState.set(instanceId, { fraction: 0.45, colorHex: 0x4fc3f7 });
      inst.proceduralCtrl.setLiquid(0.45, 0x4fc3f7);
    }
    this.syncAllPhysicsBodies();
    this.selectManifestInstance(instanceId);

    // Automatically focus Workbench view so student immediately sees the spawned apparatus!
    if (this.adventure.isExploreMode()) {
      this.setExploreMode(false);
    }
    this.callbacks.onManifestStateChanged?.();
    return inst;
  }

  /**
   * 1-Click Magnet Experiment Kit: spawns bar_magnet, steel_pins, iron_filings, steel_clips & compass
   * in an ideal layout on the bench so students immediately see magnetic attraction, field lines, and compass deflection!
   */
  async spawnMagnetExperimentKit(): Promise<void> {
    if (this.adventure.isExploreMode()) {
      this.setExploreMode(false);
    }
    const kitSpec: Array<{ assetId: string; x: number; z: number; rotY?: number }> = [
      { assetId: 'bar_magnet', x: 0.02, z: 0.14, rotY: 0 },
      { assetId: 'steel_pins', x: -0.22, z: 0.16, rotY: 0.15 },
      { assetId: 'steel_clips', x: 0.25, z: 0.18, rotY: -0.1 },
      { assetId: 'iron_filings', x: 0.02, z: -0.16, rotY: 0 },
      { assetId: 'compass', x: -0.24, z: -0.14, rotY: 0 }
    ];
    let magnetInstId: string | null = null;
    for (const item of kitSpec) {
      // Reuse existing asset instance if already on bench so clicking repeatedly just repositions cleanly!
      let inst = [...this.manifestInstances.values()].find((m) => m.assetId === item.assetId) ?? null;
      if (!inst) {
        this.manifestSpawnCounter += 1;
        const instanceId = `manifest-${item.assetId}-${this.manifestSpawnCounter}`;
        inst = await this.assetManager.loadOrCreateAsset(item.assetId, instanceId);
        if (!inst) continue;
        this.scene.add(inst.group);
        this.manifestInstances.set(instanceId, inst);
      }
      inst.group.position.set(item.x, TABLE_TOP_Y, item.z);
      inst.group.rotation.set(0, item.rotY ?? 0, 0);
      this.spawnBurst(new THREE.Vector3(item.x, TABLE_TOP_Y + 0.06, item.z), 0x38bdf8, 12);
      if (item.assetId === 'bar_magnet') magnetInstId = inst.instanceId;
    }
    this.syncAllPhysicsBodies();
    if (magnetInstId) this.selectManifestInstance(magnetInstId);
    // Focus nicely on the magnetism kit area
    this.controls.target.set(0.02, TABLE_TOP_Y + 0.04, 0.04);
    this.camera.position.set(0.02, 0.88, 1.12);
    this.controls.update();
    this.callbacks.onManifestStateChanged?.();
  }

  /**
   * 1-Click Wind Experiment Kit: spawns Electric Wind Blower + Paper Pieces + Powder Pile
   * aligned directly upwind of lab cart-1 so students immediately see the cart accelerate under wind
   * and light objects blow away (unless put inside a beaker or shielded behind a heavy obstacle!).
   */
  async spawnWindExperimentKit(): Promise<void> {
    if (this.adventure.isExploreMode()) {
      this.setExploreMode(false);
    }
    const cartObj = this.latestState?.objects.find((o) => o.type === 'cart');
    const cartVis = cartObj ? this.visuals.get(cartObj.id) : null;
    const baseZ = cartVis ? cartVis.group.position.z : 0.16;
    const baseX = cartVis ? Math.max(-1.42, cartVis.group.position.x - 0.56) : -1.18;

    const kitSpec: Array<{ assetId: string; x: number; z: number; rotY?: number }> = [
      { assetId: 'wind_blower', x: baseX, z: baseZ, rotY: 0 },
      { assetId: 'paper_pieces', x: baseX + 0.48, z: baseZ + 0.16, rotY: 0.2 },
      { assetId: 'powder_pile', x: baseX + 0.56, z: baseZ - 0.14, rotY: 0 }
    ];
    let blowerId: string | null = null;
    for (const item of kitSpec) {
      let inst = [...this.manifestInstances.values()].find((m) => m.assetId === item.assetId) ?? null;
      if (!inst) {
        this.manifestSpawnCounter += 1;
        const instanceId = `manifest-${item.assetId}-${this.manifestSpawnCounter}`;
        inst = await this.assetManager.loadOrCreateAsset(item.assetId, instanceId);
        if (!inst) continue;
        this.scene.add(inst.group);
        this.manifestInstances.set(instanceId, inst);
      }
      inst.group.position.set(item.x, TABLE_TOP_Y, item.z);
      inst.group.rotation.set(0, item.rotY ?? 0, 0);
      if (item.assetId === 'wind_blower') {
        inst.group.userData.windSpeedLevel = 2;
        if (inst.proceduralCtrl) inst.proceduralCtrl.group.userData.windSpeedLevel = 2;
        blowerId = inst.instanceId;
      }
      this.spawnBurst(new THREE.Vector3(item.x, TABLE_TOP_Y + 0.08, item.z), 0x38bdf8, 12);
    }
    this.syncAllPhysicsBodies();
    if (blowerId) this.selectManifestInstance(blowerId);
    this.controls.target.set(baseX + 0.45, TABLE_TOP_Y + 0.08, baseZ);
    this.camera.position.set(baseX + 0.45, 0.94, baseZ + 1.28);
    this.controls.update();
    this.callbacks.onManifestStateChanged?.();
  }

  setWindBlowerSpeed(level: 0 | 1 | 2 | 3): void {
    const sel = this.selectedManifestId ? this.manifestInstances.get(this.selectedManifestId) : null;
    const blower =
      sel?.assetId === 'wind_blower'
        ? sel
        : [...this.manifestInstances.values()].find((m) => m.assetId === 'wind_blower');
    if (!blower) return;
    blower.group.userData.windSpeedLevel = level;
    if (blower.proceduralCtrl) blower.proceduralCtrl.group.userData.windSpeedLevel = level;
    this.callbacks.onManifestStateChanged?.();
  }

  getWindBlowerSpeed(): number {
    const sel = this.selectedManifestId ? this.manifestInstances.get(this.selectedManifestId) : null;
    const blower =
      sel?.assetId === 'wind_blower'
        ? sel
        : [...this.manifestInstances.values()].find((m) => m.assetId === 'wind_blower');
    return (blower?.group.userData.windSpeedLevel as number) ?? 0;
  }

  triggerSyringeAirBlast(syringeId: string): boolean {
    const vis = this.visuals.get(syringeId);
    if (!vis) return false;
    const yaw = vis.group.rotation.y;
    const dirX = Math.cos(yaw);
    const dirZ = -Math.sin(yaw);
    this.toolInteractions.triggerSyringeAirBlast(vis.group.position, dirX, dirZ, 11.8);
    this.spawnBurst(
      new THREE.Vector3(vis.group.position.x + dirX * 0.12, TABLE_TOP_Y + 0.09, vis.group.position.z + dirZ * 0.12),
      0xbae6fd,
      16
    );
    return true;
  }

  getCircuitCornerConfig(): CircuitCornerConfig {
    return this.circuitCorner.getConfig();
  }

  getCircuitCornerMetrics(): CircuitCornerMetrics {
    return this.circuitCorner.getMetrics();
  }

  getCircuitBoardState(): CircuitBoardState {
    return this.circuitCorner.getBoardState();
  }

  getCircuitBoardSolution(): CircuitGraphSolution {
    return this.circuitCorner.getBoardSolution();
  }

  setCircuitBoardState(board: CircuitBoardState): CircuitGraphSolution {
    const sol = this.circuitCorner.setBoardState(board);
    this.spawnBurst(
      new THREE.Vector3(
        CircuitCorner3D.BOARD_WORLD_POS.x,
        TABLE_TOP_Y + 0.14,
        CircuitCorner3D.BOARD_WORLD_POS.z
      ),
      sol.isShortCircuit ? 0xff4500 : sol.hasLitBulb || sol.hasSpinningMotor ? 0xfde047 : 0x38bdf8,
      sol.isShortCircuit ? 26 : 12
    );
    return sol;
  }

  updateCircuitCornerConfig(patch: Partial<CircuitCornerConfig>): CircuitCornerMetrics {
    const metrics = this.circuitCorner.updateConfig(patch);
    this.spawnBurst(
      new THREE.Vector3(
        CircuitCorner3D.BOARD_WORLD_POS.x,
        TABLE_TOP_Y + 0.14,
        CircuitCorner3D.BOARD_WORLD_POS.z
      ),
      metrics.isShortCircuit ? 0xff4500 : 0xfde047,
      metrics.isShortCircuit ? 26 : 12
    );
    return metrics;
  }

  focusCircuitCorner(): void {
    if (this.adventure.isExploreMode()) {
      this.setExploreMode(false);
    }
    const bp = CircuitCorner3D.BOARD_WORLD_POS;
    // Frame the dedicated 3D circuit desk cleanly on the right side next to the interactive drag-wire / sketch studio!
    this.controls.target.set(bp.x - 0.24, bp.y + 0.06, bp.z + 0.02);
    this.camera.position.set(bp.x - 0.20, bp.y + 0.78, bp.z + 1.04);
    this.controls.update();
  }

  selectManifestInstance(instanceId: string | null): void {
    this.selectedManifestId = instanceId;
    if (instanceId) {
      this.selectedId = null;
      this.setSelectedObject(null);
    }
    for (const [id, inst] of this.manifestInstances.entries()) {
      const ring = inst.group.getObjectByName('manifest-selection-ring') as THREE.Mesh | undefined;
      if (ring) {
        (ring.material as THREE.MeshBasicMaterial).opacity = id === instanceId ? 0.95 : 0;
      }
    }
    this.callbacks.onManifestStateChanged?.();
  }

  deleteManifestInstance(instanceId: string): void {
    const inst = this.manifestInstances.get(instanceId);
    if (!inst) return;
    if (this.hoveredRoot === inst.group) this.clearHoverFeedback();
    this.scene.remove(inst.group);
    inst.proceduralCtrl?.dispose();
    inst.glbCtrl?.dispose();
    this.manifestInstances.delete(instanceId);
    this.manifestLiquidState.delete(instanceId);
    this.syncAllPhysicsBodies();
    if (this.selectedManifestId === instanceId) this.selectedManifestId = null;
    this.callbacks.onManifestStateChanged?.();
  }

  clearAllManifestInstances(): void {
    for (const id of [...this.manifestInstances.keys()]) {
      this.deleteManifestInstance(id);
    }
  }

  setSelectedManifestLiquid(fraction: number, colorHex: number): void {
    if (!this.selectedManifestId) return;
    const inst = this.manifestInstances.get(this.selectedManifestId);
    if (!inst) return;
    const prev = this.manifestLiquidState.get(this.selectedManifestId);
    const wasEmpty = !prev || prev.fraction <= 0.02;
    if (wasEmpty && fraction > 0.05) {
      // Real Borosilicate Thermal Shock Check: pouring cold 25°C water into >= 185°C dry hot glass!
      if (this.toolInteractions.checkColdLiquidThermalShock(inst, 25)) {
        this.manifestLiquidState.set(this.selectedManifestId, { fraction: 0, colorHex });
        this.syncAllPhysicsBodies();
        return;
      }
    }
    inst.proceduralCtrl?.setLiquid?.(fraction, colorHex);
    this.manifestLiquidState.set(this.selectedManifestId, { fraction, colorHex });
    this.syncAllPhysicsBodies();
  }

  cleanAllSpillsAndStandAll(): void {
    this.benchPhysics.cleanAllSpillsAndStandAll();
    this.toolInteractions.extinguishAllFires(this.manifestInstances);
  }

  getBenchPhysicsSummary(): { tippedCount: number; puddleCount: number; fireCount: number } {
    return {
      tippedCount: this.benchPhysics.getTippedCount(),
      puddleCount: this.benchPhysics.getPuddleCount(),
      fireCount: this.toolInteractions.getActiveFireCount()
    };
  }

  getManifestThermalState(instanceId: string): ThermalObjectState | undefined {
    return this.toolInteractions.getThermalState(instanceId);
  }

  isManifestFlammable(assetId: string): boolean {
    return this.toolInteractions.isFlammableAsset(assetId);
  }

  rotateSelectedManifest90(): void {
    if (!this.selectedManifestId) return;
    const inst = this.manifestInstances.get(this.selectedManifestId);
    if (!inst) return;
    inst.group.rotation.y += Math.PI / 2;
  }

  tipSelectedManifestOver(): void {
    if (!this.selectedManifestId) return;
    this.syncAllPhysicsBodies();
    this.benchPhysics.knockOverBody(this.selectedManifestId);
  }

  focusSelectedManifest(): void {
    if (!this.selectedManifestId) return;
    const inst = this.manifestInstances.get(this.selectedManifestId);
    if (!inst) return;
    const p = inst.group.position;
    this.controls.target.set(p.x, p.y + inst.entry.targetHeightM * 0.45, p.z);
    this.camera.position.set(p.x + 0.34, p.y + 0.48, p.z + 0.64);
    this.controls.update();
  }

  /**
   * 1-Click smart cross-tool interaction actions from the Right Inspector!
   */
  runSelectedManifestSmartInteraction(
    action: 'mount_tripod' | 'mount_hotplate' | 'lamp_under_tripod' | 'ignite_lamp' | 'filter_funnel'
  ): string {
    if (!this.selectedManifestId) return '';
    const inst = this.manifestInstances.get(this.selectedManifestId);
    if (!inst) return '';

    const engineTargets =
      this.latestState?.objects
        .map((o) => {
          const v = this.visuals.get(o.id);
          return v ? { id: o.id, obj: o, group: v.group } : null;
        })
        .filter((x): x is { id: string; obj: LabObject; group: THREE.Group } => x !== null) ?? [];

    if (action === 'mount_hotplate') {
      const hp = engineTargets.find((e) => e.obj.type === 'hotplate');
      if (!hp) return '⚠️ 실험대에 [가열판]이 없습니다. 도구함에서 가열판을 꺼내 주세요!';
      inst.group.position.set(hp.group.position.x, TABLE_TOP_Y + 0.088, hp.group.position.z);
      this.toolInteractions.trySnapManifestDrop(inst, this.manifestInstances, engineTargets);
      this.syncAllPhysicsBodies();
      return `🔥 ${inst.entry.name}을(를) 전기 가열판 위에 올렸습니다!`;
    }

    if (action === 'mount_tripod') {
      const tripod = [...this.manifestInstances.values()].find((m) => m.assetId === 'tripod_gauze');
      if (!tripod) return '⚠️ 먼저 도감에서 [삼발이 · 쇠그물]을 꺼내 주세요!';
      inst.group.position.set(tripod.group.position.x, TABLE_TOP_Y + tripod.entry.targetHeightM * 0.99, tripod.group.position.z);
      this.toolInteractions.trySnapManifestDrop(inst, this.manifestInstances, engineTargets);
      this.syncAllPhysicsBodies();
      return `⬆️ ${inst.entry.name}을(를) 삼발이 쇠그물 위에 올렸습니다!`;
    }

    if (action === 'lamp_under_tripod') {
      const tripod = [...this.manifestInstances.values()].find((m) => m.assetId === 'tripod_gauze');
      if (!tripod) return '⚠️ 먼저 도감에서 [삼발이 · 쇠그물]을 꺼내 주세요!';
      inst.group.position.set(tripod.group.position.x, TABLE_TOP_Y, tripod.group.position.z);
      this.toolInteractions.trySnapManifestDrop(inst, this.manifestInstances, engineTargets);
      this.syncAllPhysicsBodies();
      return '🔥 알코올램프를 삼발이 아래 중앙에 놓았습니다!';
    }

    if (action === 'ignite_lamp') {
      const lamp = [...this.manifestInstances.values()].find((m) => m.assetId === 'alcohol_lamp');
      if (!lamp) return '⚠️ 먼저 도감에서 [알코올램프]를 꺼내 주세요!';
      inst.glbCtrl?.triggerAction('spark');
      if (!lamp.glbCtrl?.isActionActive('ignite')) {
        lamp.glbCtrl?.triggerAction('ignite');
      }
      this.callbacks.onManifestStateChanged?.();
      return '⚡ 가스 점화기 불꽃으로 알코올램프에 불을 붙였습니다!';
    }

    if (action === 'filter_funnel') {
      const funnel = [...this.manifestInstances.values()].find((m) => m.assetId === 'funnel_filter');
      if (!funnel) return '⚠️ 먼저 도감에서 [깔때기 · 거름종이 스탠드]를 꺼내 주세요!';
      this.toolInteractions.triggerFunnelFiltration(inst, funnel, this.manifestInstances);
      return '';
    }

    return '';
  }

  private syncAllPhysicsBodies(): void {
    const validIds = new Set<string>();

    if (this.latestState) {
      for (const obj of this.latestState.objects) {
        const vis = this.visuals.get(obj.id);
        if (!vis) continue;
        validIds.add(obj.id);

        const isHeavyBase = ['scale', 'hotplate', 'optical_bench', 'string_board', 'color_chart'].includes(obj.type);
        const isTallBottle = ['reagent_bottle', 'gas_collector', 'thermometer', 'dropper', 'funnel'].includes(obj.type);
        const isVessel = ['beaker', 'cup', 'reagent_bottle', 'gas_collector', 'evaporating_dish'].includes(obj.type);

        const radius =
          obj.type === 'cart'
            ? 0.13
            : obj.type === 'scale' || obj.type === 'hotplate'
            ? 0.115
            : obj.type === 'reagent_bottle'
            ? 0.052
            : obj.type === 'beaker' || obj.type === 'cup'
            ? 0.062
            : 0.055;
        const height = isTallBottle ? 0.21 : isHeavyBase ? 0.09 : 0.14;
        const liquidMass = obj.contents.reduce((s, c) => s + c.mass_g, 0);

        let chemicalTag: BenchChemicalTag = 'neutral';
        let colorHex = 0x4fc3f7;
        if (obj.meta.reagentColorHex) {
          const parsed = Number.parseInt(obj.meta.reagentColorHex.replace('#', ''), 16);
          if (!Number.isNaN(parsed)) colorHex = parsed;
        }
        if (obj.meta.indicatorColor && obj.meta.indicatorColor.family !== 'none') {
          const parsed = Number.parseInt(obj.meta.indicatorColor.hex.replace('#', ''), 16);
          if (!Number.isNaN(parsed)) colorHex = parsed;
        }
        const ids = new Set(obj.contents.map((c) => c.speciesId));
        if (ids.has('BLEACH_SIM')) {
          chemicalTag = 'bleach';
          colorHex = 0xfff9c4;
        } else if (ids.has('RED_CABBAGE_IND') || ids.has('BTB_IND') || ids.has('PHENOLPHTHALEIN') || ids.has('IODINE_SOL')) {
          chemicalTag = 'indicator';
          if (ids.has('RED_CABBAGE_IND')) colorHex = 0x7b4ba6;
          else if (ids.has('IODINE_SOL')) colorHex = 0x9c5a18;
        } else if (ids.has('VINEGAR_SIM') || ids.has('HCL_DIL') || ids.has('LEMON_JUICE') || ids.has('CIDER_SIM') || ids.has('C2H4O2')) {
          chemicalTag = 'acid';
          if (!obj.meta.reagentColorHex) colorHex = 0xffe082;
        } else if (ids.has('SOAP_SIM') || ids.has('NAOH_DIL') || ids.has('AMMONIA_SIM') || ids.has('BAKING_SODA_SOL') || ids.has('LIMEWATER') || ids.has('GLASS_CLEANER')) {
          chemicalTag = 'base';
          if (!obj.meta.reagentColorHex) colorHex = 0xb2ebf2;
        }

        const spec: BenchPhysicsBodySpec = {
          id: obj.id,
          kind: 'engine',
          labelKo: obj.label,
          group: vis.group,
          radius,
          height,
          mass_g: isHeavyBase ? 950 : obj.type === 'cart' ? 450 : 120 + liquidMass,
          tippable: !isHeavyBase && obj.type !== 'cart' && !obj.containerId,
          tipSpeedThreshold: isTallBottle ? 0.16 : 0.24,
          hasLiquid: isVessel && liquidMass > 0.5,
          liquidVolume_mL: liquidMass,
          liquidColorHex: colorHex,
          chemicalTag,
          pinned: Boolean(obj.containerId)
        };
        this.benchPhysics.syncBody(spec);
      }
    }

    for (const inst of this.manifestInstances.values()) {
      validIds.add(inst.instanceId);
      const liq = this.manifestLiquidState.get(inst.instanceId);
      const h = inst.entry.targetHeightM;
      const isGlass = Boolean(inst.proceduralCtrl?.setLiquid);
      const isAlcoholLamp = inst.assetId === 'alcohol_lamp';
      const isStableHeavy = ['electronic_scale', 'balance_scale', 'rock_specimens', 'volcano_model', 'strata_block', 'tripod_gauze'].includes(inst.assetId);
      const ts = this.toolInteractions.getThermalState(inst.instanceId);
      let chemTag: BenchChemicalTag = 'neutral';
      if (liq?.colorHex === 0xef4444) chemTag = 'acid';
      else if (liq?.colorHex === 0x7b4ba6) chemTag = 'indicator';
      else if (liq?.colorHex === 0xfacc15) chemTag = 'base';

      this.benchPhysics.syncBody({
        id: inst.instanceId,
        kind: 'manifest',
        labelKo: inst.entry.name,
        group: inst.group,
        radius: Math.max(0.048, Math.min(0.11, h * 0.36)),
        height: h,
        mass_g: isStableHeavy ? 800 : 140,
        tippable: !isStableHeavy && !ts?.mountedOnTripodId,
        tipSpeedThreshold: isAlcoholLamp ? 0.16 : h >= 0.16 ? 0.18 : 0.26,
        hasLiquid: isAlcoholLamp || (isGlass && Boolean(liq && liq.fraction > 0.04)),
        liquidVolume_mL: isAlcoholLamp ? 60 : liq ? liq.fraction * 180 : 0,
        liquidColorHex: isAlcoholLamp ? 0x60a5fa : liq?.colorHex ?? 0x4fc3f7,
        chemicalTag: chemTag,
        pinned: Boolean(ts?.mountedOnTripodId)
      });
    }

    this.benchPhysics.pruneMissingIds(validIds);
    this.toolInteractions.pruneMissing(validIds);
  }

  setSelectedManifestTemperature(tempC: number): void {
    if (!this.selectedManifestId) return;
    const inst = this.manifestInstances.get(this.selectedManifestId);
    inst?.proceduralCtrl?.setTemperatureC?.(tempC);
  }

  setSelectedManifestReaction(mode: ReactionParticleMode | null, colorHex?: number): void {
    if (!this.selectedManifestId) return;
    const inst = this.manifestInstances.get(this.selectedManifestId);
    inst?.proceduralCtrl?.setReactionEffect?.(mode, colorHex);
  }

  triggerSelectedManifestGlbAction(actionId: string): string {
    if (!this.selectedManifestId) return '';
    const inst = this.manifestInstances.get(this.selectedManifestId);
    if (!inst?.glbCtrl) return '';
    const msg = inst.glbCtrl.triggerAction(actionId);
    this.callbacks.onManifestStateChanged?.();
    return msg;
  }

  setExploreMode(explore: boolean): void {
    this.adventure.setExploreMode(explore);
    this.controls.enabled = !explore;
    if (!explore) {
      this.resetCamera();
    }
  }

  isExploreMode(): boolean {
    return this.adventure.isExploreMode();
  }

  setAdventureKey(key: string, pressed: boolean): void {
    this.adventure.setKey(key, pressed);
  }

  setAdventureDpad(x: number, y: number): void {
    this.adventure.setDpad(x, y);
  }

  pickUpAdventureTool(tool: CarriedToolState): void {
    this.adventure.pickUpTool(tool);
  }

  consumeCarriedAdventureTool(): CarriedToolState | null {
    return this.adventure.consumeCarriedTool();
  }

  triggerAdventureInteract(): void {
    this.adventure.triggerInteract();
  }

  getAdventureSnapshot(): AdventureStateSnapshot {
    return this.adventure.getSnapshot();
  }

  setTapPlaceArmed(armed: boolean): void {
    this.tapPlaceArmed = armed;
    if (armed && this.adventure.isExploreMode()) {
      this.setExploreMode(false);
    }
    this.renderer.domElement.style.cursor = armed ? 'crosshair' : 'default';
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.adventure.clearAllInputs();
    }
  }

  clearAllInputs(): void {
    this.adventure.clearAllInputs();
  }

  applySettings(settings: AppSettings): void {
    this.lightingPreset = settings.lightingPreset;
    this.shadowsEnabled = settings.shadowsEnabled;
    this.particlesEnabled = settings.particlesEnabled;
    this.controls.rotateSpeed = 0.85 * settings.cameraSensitivity;
    this.controls.zoomSpeed = 0.95 * settings.cameraSensitivity;
    this.adventure.setMoveSpeedMultiplier(settings.moveSpeed);
    this.burstParticles.setEnabled(settings.particlesEnabled);
    this.applyLightingAndQuality();
  }

  spawnBurst(pos: THREE.Vector3, colorHex = 0xffe066, count = 20): void {
    this.burstParticles.spawn(pos, { colorHex, count });
  }

  spawnCenterCelebrationBurst(colorHex = 0x4ade80): void {
    this.burstParticles.spawn(new THREE.Vector3(0.05, TABLE_TOP_Y + 0.25, 0.08), {
      colorHex,
      count: 30,
      speed: 0.85,
      size: 0.048
    });
  }

  nudgeSelectedBy(dx: number, dz: number): { id: string; pose: Pose } | null {
    if (this.selectedManifestId) {
      const inst = this.manifestInstances.get(this.selectedManifestId);
      if (!inst) return null;
      inst.group.position.x = Math.max(BENCH_BOUNDS.minX, Math.min(BENCH_BOUNDS.maxX, inst.group.position.x + dx));
      inst.group.position.z = Math.max(BENCH_BOUNDS.minZ, Math.min(BENCH_BOUNDS.maxZ, inst.group.position.z + dz));
      this.syncAllPhysicsBodies();
      return null;
    }
    if (this.selectedId && this.latestState) {
      const vis = this.visuals.get(this.selectedId);
      if (!vis) return null;
      const nx = Math.max(BENCH_BOUNDS.minX, Math.min(BENCH_BOUNDS.maxX, vis.group.position.x + dx));
      const nz = Math.max(BENCH_BOUNDS.minZ, Math.min(BENCH_BOUNDS.maxZ, vis.group.position.z + dz));
      vis.group.position.x = nx;
      vis.group.position.z = nz;
      return {
        id: this.selectedId,
        pose: {
          position: { x: nx, y: 0.05, z: nz },
          rotation: { x: vis.group.rotation.x, y: vis.group.rotation.y, z: vis.group.rotation.z }
        }
      };
    }
    return null;
  }

  rotateSelectedBy(rad: number): void {
    if (this.selectedManifestId) {
      const inst = this.manifestInstances.get(this.selectedManifestId);
      if (inst) inst.group.rotation.y += rad;
      return;
    }
    if (this.selectedId) {
      const vis = this.visuals.get(this.selectedId);
      if (vis) vis.group.rotation.y += rad;
    }
  }

  zoomCameraBy(deltaFactor: number): void {
    if (this.adventure.isExploreMode()) return;
    const dir = new THREE.Vector3().subVectors(this.camera.position, this.controls.target);
    const len = THREE.MathUtils.clamp(dir.length() * deltaFactor, this.controls.minDistance, this.controls.maxDistance);
    dir.setLength(len);
    this.camera.position.copy(this.controls.target).add(dir);
    this.controls.update();
  }

  setGraphicsQuality(quality: GraphicsQuality): void {
    this.graphicsQuality = quality;
    this.lowSpec = quality === 'low';
    this.applyLightingAndQuality();
  }

  private applyLightingAndQuality(): void {
    const quality = this.graphicsQuality;
    const preset = this.lightingPreset;
    const allowShadows = this.shadowsEnabled && quality !== 'low';

    // Preset atmospheric palette
    const presetCfg =
      preset === 'warm'
        ? {
            bg: 0xf7ead6,
            hemiSky: 0xfff3d8,
            hemiGround: 0xb89d7d,
            hemiInt: 0.92,
            dirColor: 0xffe2b0,
            dirInt: 1.4,
            warmInt: 1.05,
            pendantInt: 0,
            exposure: quality === 'high' ? 0.98 : 1.04,
            beamOpacity: 0.85
          }
        : preset === 'evening'
        ? {
            bg: 0x263449,
            hemiSky: 0x8da6c8,
            hemiGround: 0x454f5e,
            hemiInt: 0.52,
            dirColor: 0xc2d8ff,
            dirInt: 0.55,
            warmInt: 0.15,
            pendantInt: 3.4,
            exposure: quality === 'high' ? 1.02 : 1.08,
            beamOpacity: 0.0
          }
        : preset === 'focus'
        ? {
            bg: 0xeaf0f4,
            hemiSky: 0xffffff,
            hemiGround: 0xbfc8d0,
            hemiInt: 1.05,
            dirColor: 0xffffff,
            dirInt: 1.25,
            warmInt: 0.25,
            pendantInt: 0,
            exposure: quality === 'high' ? 0.95 : 1.0,
            beamOpacity: 0.22
          }
        : {
            bg: quality === 'high' ? 0xeaf5fb : 0xdbeaf0,
            hemiSky: 0xf6fcff,
            hemiGround: 0xa8bcc4,
            hemiInt: 0.95,
            dirColor: 0xfffcf2,
            dirInt: quality === 'high' ? 1.25 : 1.3,
            warmInt: 0.78,
            pendantInt: 0,
            exposure: quality === 'high' ? 0.96 : 1.04,
            beamOpacity: 0.65
          };

    this.scene.background = new THREE.Color(presetCfg.bg);
    this.scene.fog = new THREE.Fog(presetCfg.bg, quality === 'high' ? 10.5 : 8.0, quality === 'high' ? 24 : 18);
    this.hemiLight.color.setHex(presetCfg.hemiSky);
    this.hemiLight.groundColor.setHex(presetCfg.hemiGround);
    this.hemiLight.intensity = presetCfg.hemiInt;
    this.dirLight.color.setHex(presetCfg.dirColor);
    this.dirLight.intensity = presetCfg.dirInt;
    this.warmSunLight.intensity = presetCfg.warmInt;
    this.warmSunLight.visible = quality !== 'low' && presetCfg.warmInt > 0.05;
    this.eveningPendantA.intensity = presetCfg.pendantInt;
    this.eveningPendantB.intensity = presetCfg.pendantInt;

    this.sunBeamGroup.visible = this.particlesEnabled && quality === 'high' && presetCfg.beamOpacity > 0.01;
    this.sunBeamGroup.traverse((ch) => {
      const m = (ch as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
      if (m && 'opacity' in m) m.opacity = presetCfg.beamOpacity;
    });

    this.scene.environment = quality === 'low' ? null : this.hqEnvTex;
    this.scene.environmentIntensity = preset === 'evening' ? 0.36 : 0.68;
    this.renderer.toneMappingExposure = presetCfg.exposure;
    this.renderer.setPixelRatio(
      quality === 'high' ? Math.min(window.devicePixelRatio, 2) : quality === 'standard' ? Math.min(window.devicePixelRatio, 1.5) : 1
    );
    this.renderer.shadowMap.enabled = allowShadows;
    this.dirLight.castShadow = allowShadows;
    if (this.dustMotes) {
      this.dustMotes.visible = this.particlesEnabled && quality === 'high' && preset !== 'evening';
    }
  }

  setLowSpec(enabled: boolean): void {
    this.setGraphicsQuality(enabled ? 'low' : 'standard');
  }

  setSelectedObject(id: string | null): void {
    this.selectedId = id;
    for (const [objId, vis] of this.visuals.entries()) {
      const ring = vis.group.getObjectByName('selection-ring') as THREE.Mesh | undefined;
      if (ring) {
        (ring.material as THREE.MeshBasicMaterial).opacity = objId === id ? 0.95 : 0;
      }
    }
  }

  focusSelected(): void {
    if (!this.selectedId) return;
    const vis = this.visuals.get(this.selectedId);
    if (!vis) return;
    const pos = vis.group.position;
    this.controls.target.set(pos.x, pos.y + 0.08, pos.z);
    this.camera.position.set(pos.x + 0.35, pos.y + 0.52, pos.z + 0.68);
    this.controls.update();
  }

  resetCamera(): void {
    this.camera.position.copy(DEFAULT_CAMERA_POS);
    this.controls.target.copy(DEFAULT_TARGET);
    this.controls.update();
  }

  syncState(state: RoomState): void {
    this.latestState = state;
    const activeIds = new Set(state.objects.map((o) => o.id));

    // Remove deleted objects
    for (const [id, vis] of this.visuals.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(vis.group);
        vis.dispose();
        this.visuals.delete(id);
      }
    }

    // Create or update objects
    for (const obj of state.objects) {
      let vis = this.visuals.get(obj.id);
      if (!vis) {
        vis = createApparatusVisual(obj);
        this.scene.add(vis.group);
        this.visuals.set(obj.id, vis);
      }

      // Compute world position (if mounted on cart/scale/hotplate, follow parent!)
      // Skip overwriting actor position while an active 3D action animation is moving it!
      if (obj.type === 'cart' && !this.visualCartPos_m.has(obj.id)) {
        this.visualCartPos_m.set(obj.id, obj.meta.position_m ?? 0);
      }
      if (!this.animator.isAnimatingActor(obj.id) && !this.benchPhysics.isBodyMoving(obj.id)) {
        const worldPos = this.computeWorldPosition(obj, state.objects);
        vis.group.position.set(worldPos.x, worldPos.y, worldPos.z);
        vis.group.rotation.set(obj.pose.rotation.x, obj.pose.rotation.y, obj.pose.rotation.z);
      }
    }

    this.syncAllPhysicsBodies();
    this.setSelectedObject(this.selectedId);
  }

  playActionAnimation(params: {
    kind: ActionAnimKind;
    actorId?: string;
    targetId?: string;
    receiverId?: string;
    colorHex?: number;
    labelKo: string;
  }): void {
    const actorGroup = params.actorId ? this.visuals.get(params.actorId)?.group : undefined;
    const targetGroup = params.targetId ? this.visuals.get(params.targetId)?.group : undefined;
    const receiverGroup = params.receiverId ? this.visuals.get(params.receiverId)?.group : undefined;

    const actorPos = actorGroup ? actorGroup.position.clone() : new THREE.Vector3(0, 0.1, 0);
    const targetPos = targetGroup ? targetGroup.position.clone() : actorPos.clone();
    const receiverPos = receiverGroup ? receiverGroup.position.clone() : undefined;

    this.animator.trigger({
      kind: params.kind,
      actorId: params.actorId,
      targetId: params.targetId,
      receiverId: params.receiverId,
      actorPos,
      targetPos,
      receiverPos,
      colorHex: params.colorHex ?? 0x4fc3f7,
      labelKo: params.labelKo
    });

    // Crisp 3D reaction burst particles at the interaction target!
    const burstAt = (receiverPos ?? targetPos).clone();
    burstAt.y += 0.14;
    this.spawnBurst(burstAt, params.colorHex ?? 0xffe066, 20);

    // Smoothly zoom in on the receiving beaker/cup to show liquid rising slowly, then return to original view!
    if (
      !this.adventure.isExploreMode() &&
      (params.kind === 'transfer' || params.kind === 'apply_dropper' || params.kind === 'add_species' || params.kind === 'filter')
    ) {
      const focusTargetPos = (receiverPos ?? targetPos).clone();
      this.startTemporaryFocus(focusTargetPos);
    }
  }

  private startTemporaryFocus(worldPos: THREE.Vector3): void {
    const savedCamPos = this.focusAnim ? this.focusAnim.savedCamPos.clone() : this.camera.position.clone();
    const savedTarget = this.focusAnim ? this.focusAnim.savedTarget.clone() : this.controls.target.clone();
    const focusTarget = new THREE.Vector3(worldPos.x, worldPos.y + 0.11, worldPos.z);
    const focusCamPos = new THREE.Vector3(worldPos.x + 0.18, worldPos.y + 0.34, worldPos.z + 0.56);
    this.focusAnim = {
      phase: 'zoom_in',
      elapsed: 0,
      savedCamPos,
      savedTarget,
      focusCamPos,
      focusTarget
    };
  }

  private computeWorldPosition(obj: LabObject, all: LabObject[]): { x: number; y: number; z: number } {
    if (obj.containerId) {
      const parent = all.find((o) => o.id === obj.containerId);
      if (parent) {
        const pPos = this.computeWorldPosition(parent, all);
        const yOffset = parent.type === 'cart' ? 0.1 : parent.type === 'scale' ? 0.068 : parent.type === 'hotplate' ? 0.105 : 0.08;
        return { x: pPos.x, y: pPos.y + yOffset, z: pPos.z };
      }
    }
    // Cart animates smoothly along track using interpolated visualCartPos_m (zero teleporting!)
    if (obj.type === 'cart') {
      const pos_m = this.visualCartPos_m.get(obj.id) ?? (obj.meta.position_m ?? 0);
      const shift = Math.min(0.95, pos_m * 0.42);
      return { x: obj.pose.position.x + shift, y: 0.012, z: obj.pose.position.z };
    }
    return { x: obj.pose.position.x, y: 0.002, z: obj.pose.position.z };
  }

  private updatePointerFromEvent(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private findHitObjectId(): string | null {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const groups = [...this.visuals.values()].map((v) => v.group);
    const hits = this.raycaster.intersectObjects(groups, true);
    if (hits.length === 0) return null;
    let cur: THREE.Object3D | null = hits[0].object;
    while (cur) {
      if (cur.userData?.objectId) return cur.userData.objectId as string;
      cur = cur.parent;
    }
    return null;
  }

  private setHoverEmissive(root: THREE.Object3D, active: boolean): void {
    root.traverse((ch) => {
      const mesh = ch as THREE.Mesh;
      if (!mesh.isMesh || mesh.userData.isOutline || mesh.userData.noOutline) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        const sm = m as THREE.MeshStandardMaterial;
        if (!sm || !sm.emissive) continue;
        if (active) {
          if (mesh.userData._origEmissiveHex === undefined) {
            mesh.userData._origEmissiveHex = sm.emissive.getHex();
            mesh.userData._origEmissiveInt = sm.emissiveIntensity ?? 0;
          }
          sm.emissive.setHex(0x22d3ee);
          sm.emissiveIntensity = Math.max(0.32, mesh.userData._origEmissiveInt ?? 0);
        } else if (mesh.userData._origEmissiveHex !== undefined) {
          sm.emissive.setHex(mesh.userData._origEmissiveHex);
          sm.emissiveIntensity = mesh.userData._origEmissiveInt ?? 0;
          delete mesh.userData._origEmissiveHex;
          delete mesh.userData._origEmissiveInt;
        }
      }
    });
  }

  private clearHoverFeedback(): void {
    if (this.hoveredRoot) {
      this.setHoverEmissive(this.hoveredRoot, false);
      this.hoveredRoot = null;
    }
    this.hoverTooltipEl.style.display = 'none';
  }

  private updateHoverTooltip(): void {
    if (this.adventure.isExploreMode() || this.draggingId || this.draggingManifestId) {
      this.clearHoverFeedback();
      return;
    }
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const allTargets: THREE.Object3D[] = [
      ...[...this.manifestInstances.values()].map((m) => m.group),
      ...[...this.visuals.values()].map((v) => v.group)
    ];
    const hits = this.raycaster.intersectObjects(allTargets, true);
    if (hits.length === 0) {
      this.clearHoverFeedback();
      return;
    }

    let cur: THREE.Object3D | null = hits[0].object;
    let foundRoot: THREE.Object3D | null = null;
    let labelKo = '';
    while (cur) {
      if (cur.userData?.manifestInstanceId) {
        foundRoot = cur;
        labelKo = (cur.userData.hoverLabelKo as string) || '실험 교구';
        break;
      }
      if (cur.userData?.objectId) {
        foundRoot = cur;
        const o = this.latestState?.objects.find((x) => x.id === cur!.userData.objectId);
        labelKo = o?.label || (cur.userData.hoverLabelKo as string) || '실험 도구';
        break;
      }
      cur = cur.parent;
    }

    if (!foundRoot || !labelKo.trim()) {
      this.clearHoverFeedback();
      return;
    }

    if (this.hoveredRoot !== foundRoot) {
      this.clearHoverFeedback();
      this.hoveredRoot = foundRoot;
      this.setHoverEmissive(foundRoot, true);
    }

    const box = new THREE.Box3().setFromObject(foundRoot);
    const topPos = new THREE.Vector3(
      (box.min.x + box.max.x) * 0.5,
      box.max.y + 0.045,
      (box.min.z + box.max.z) * 0.5
    );
    this.hoverTooltipObj.position.copy(topPos);
    this.hoverTooltipEl.textContent = labelKo;
    this.hoverTooltipEl.style.display = 'block';
  }

  private findHitManifestInfo(): { inst: SpawnedManifestInstance; hitMesh: THREE.Mesh; point: THREE.Vector3 } | null {
    if (this.manifestInstances.size === 0) return null;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const groups = [...this.manifestInstances.values()].map((m) => m.group);
    const hits = this.raycaster.intersectObjects(groups, true);
    if (hits.length === 0) return null;
    // Prefer an actual visible mesh (so organ sub-mesh clicks stay exact), falling back to generous __hitbox__ proxy!
    const chosen = hits.find((h) => h.object.name !== '__hitbox__') ?? hits[0];
    let cur: THREE.Object3D | null = chosen.object;
    while (cur) {
      if (cur.userData?.manifestInstanceId) {
        const inst = this.manifestInstances.get(cur.userData.manifestInstanceId as string);
        if (inst && (chosen.object as THREE.Mesh).isMesh) {
          return { inst, hitMesh: chosen.object as THREE.Mesh, point: chosen.point.clone() };
        }
      }
      cur = cur.parent;
    }
    return null;
  }

  private bindPointerEvents(): void {
    const dom = this.renderer.domElement;

    dom.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      this.focusAnim = null; // Immediately yield auto-zoom if student interacts manually!
      this.updatePointerFromEvent(e);

      // In Kid Scientist Explore Mode: clicking/tapping the classroom floor walks the kid there!
      if (this.adventure.isExploreMode()) {
        this.raycaster.setFromCamera(this.pointer, this.camera);
        const floorPt = new THREE.Vector3();
        if (this.raycaster.ray.intersectPlane(this.floorPlane, floorPt)) {
          this.adventure.walkToFloorPoint(floorPt);
        }
        return;
      }

      if (this.tapPlaceArmed) {
        this.raycaster.setFromCamera(this.pointer, this.camera);
        const pt = new THREE.Vector3();
        if (this.raycaster.ray.intersectPlane(this.benchPlane, pt)) {
          this.tapPlaceArmed = false;
          dom.style.cursor = 'default';
          this.callbacks.onTapBenchPlace({
            x: Math.max(BENCH_BOUNDS.minX, Math.min(BENCH_BOUNDS.maxX, pt.x)),
            y: 0.05,
            z: Math.max(BENCH_BOUNDS.minZ, Math.min(BENCH_BOUNDS.maxZ, pt.z))
          });
          return;
        }
      }

      // Check spawned Manifest apparatus first (supports crisp click-select + double-tap focus + organ inspection + 6px hysteresis drag!)
      const manifestHit = this.findHitManifestInfo();
      if (manifestHit) {
        const now = performance.now();
        const isDoubleTap = this.lastTapId === manifestHit.inst.instanceId && now - this.lastTapTime < 340;
        this.lastTapId = manifestHit.inst.instanceId;
        this.lastTapTime = now;
        this.selectManifestInstance(manifestHit.inst.instanceId);
        if (isDoubleTap) {
          this.focusSelectedManifest();
        }
        if (manifestHit.hitMesh.name !== '__hitbox__') {
          this.assetManager.inspectClickedSubMesh(manifestHit.inst, manifestHit.hitMesh, manifestHit.point);
        }
        this.pendingManifestDragId = manifestHit.inst.instanceId;
        this.manifestDownScreen = { x: e.clientX, y: e.clientY };
        this.controls.enabled = false;
        dom.setPointerCapture(e.pointerId);
        return;
      }

      const hitId = this.findHitObjectId();
      if (hitId) {
        this.selectManifestInstance(null);
        this.callbacks.onSelectObject(hitId);
        // Separate object drag from camera orbit! (00_README.md tablet requirement)
        const obj = this.latestState?.objects.find((o) => o.id === hitId);
        if (obj && !obj.containerId && obj.type !== 'cart') {
          this.draggingId = hitId;
          this.benchPhysics.beginDrag(hitId);
          this.controls.enabled = false;
          dom.setPointerCapture(e.pointerId);
        }
      } else {
        this.selectManifestInstance(null);
        this.callbacks.onSelectObject(null);
      }
    });

    dom.addEventListener('pointermove', (e) => {
      this.updatePointerFromEvent(e);
      if (this.pendingManifestDragId && this.manifestDownScreen && !this.draggingManifestId) {
        const movedPx = Math.hypot(e.clientX - this.manifestDownScreen.x, e.clientY - this.manifestDownScreen.y);
        if (movedPx >= 6) {
          this.draggingManifestId = this.pendingManifestDragId;
          this.benchPhysics.beginDrag(this.draggingManifestId);
        } else {
          return;
        }
      }
      if (this.draggingManifestId) {
        this.raycaster.setFromCamera(this.pointer, this.camera);
        const pt = new THREE.Vector3();
        if (this.raycaster.ray.intersectPlane(this.benchPlane, pt)) {
          const inst = this.manifestInstances.get(this.draggingManifestId);
          if (inst) {
            const nx = Math.max(BENCH_BOUNDS.minX, Math.min(BENCH_BOUNDS.maxX, pt.x));
            const nz = Math.max(BENCH_BOUNDS.minZ, Math.min(BENCH_BOUNDS.maxZ, pt.z));
            inst.group.position.set(nx, TABLE_TOP_Y, nz);
            this.benchPhysics.notifyDragMove(this.draggingManifestId, nx, nz);
          }
        }
        return;
      }
      if (!this.draggingId) {
        this.updateHoverTooltip();
        return;
      }
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const pt = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(this.benchPlane, pt)) {
        const clampedX = Math.max(BENCH_BOUNDS.minX, Math.min(BENCH_BOUNDS.maxX, pt.x));
        const clampedZ = Math.max(BENCH_BOUNDS.minZ, Math.min(BENCH_BOUNDS.maxZ, pt.z));
        const vis = this.visuals.get(this.draggingId);
        if (vis) {
          vis.group.position.set(clampedX, 0.002, clampedZ);
          this.benchPhysics.notifyDragMove(this.draggingId, clampedX, clampedZ);
        }
      }
    });

    dom.addEventListener('pointerleave', () => this.clearHoverFeedback());

    const endDrag = (e: PointerEvent) => {
      if (this.pendingManifestDragId || this.draggingManifestId) {
        const draggedId = this.draggingManifestId;
        this.pendingManifestDragId = null;
        this.manifestDownScreen = null;
        this.draggingManifestId = null;
        this.controls.enabled = true;
        try {
          dom.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        if (draggedId) {
          this.benchPhysics.endDrag(draggedId);
          const inst = this.manifestInstances.get(draggedId);
          if (inst) {
            const engTargets =
              this.latestState?.objects
                .map((o) => {
                  const v = this.visuals.get(o.id);
                  return v ? { id: o.id, obj: o, group: v.group } : null;
                })
                .filter((x): x is { id: string; obj: LabObject; group: THREE.Group } => x !== null) ?? [];
            this.toolInteractions.trySnapManifestDrop(inst, this.manifestInstances, engTargets);
            this.syncAllPhysicsBodies();
          }
        }
        return;
      }
      if (!this.draggingId) return;
      const id = this.draggingId;
      this.benchPhysics.endDrag(id);
      this.draggingId = null;
      this.controls.enabled = true;
      try {
        dom.releasePointerCapture(e.pointerId);
      } catch {
        // ignore if already released
      }
      const vis = this.visuals.get(id);
      if (vis && this.latestState) {
        const draggedObj = this.latestState.objects.find((o) => o.id === id);
        const dropX = vis.group.position.x;
        const dropZ = vis.group.position.z;

        // Interactive 3D Drag-to-Mount & Drag-to-Pour proximity detection!
        if (draggedObj && ['beaker', 'cup', 'evaporating_dish', 'reagent_bottle'].includes(draggedObj.type)) {
          let bestTarget: LabObject | null = null;
          let bestDist = 0.23;
          for (const other of this.latestState.objects) {
            if (other.id === id) continue;
            const oVis = this.visuals.get(other.id);
            if (!oVis) continue;
            const dx = oVis.group.position.x - dropX;
            const dz = oVis.group.position.z - dropZ;
            const dist = Math.hypot(dx, dz);
            if (dist < bestDist) {
              bestDist = dist;
              bestTarget = other;
            }
          }
          if (bestTarget) {
            if (['scale', 'cart', 'hotplate'].includes(bestTarget.type) && this.callbacks.onDropMount) {
              this.callbacks.onDropMount(id, bestTarget.id);
              return;
            }
            if (['beaker', 'cup', 'evaporating_dish'].includes(bestTarget.type) && this.callbacks.onDropPour) {
              this.callbacks.onDropPour(id, bestTarget.id);
              return;
            }
          }
        }

        this.callbacks.onMoveObject(id, {
          position: { x: dropX, y: 0.05, z: dropZ },
          rotation: { x: vis.group.rotation.x, y: vis.group.rotation.y, z: vis.group.rotation.z }
        });
      }
    };

    dom.addEventListener('pointerup', endDrag);
    dom.addEventListener('pointercancel', endDrag);
  }

  private renderFrame(): void {
    this.timer.update();
    if (this.paused) {
      if (this.graphicsQuality === 'high' && this.composer) {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
      this.labelRenderer.render(this.scene, this.camera);
      return;
    }
    const dt = Math.min(0.06, this.timer.getDelta());
    const elapsed = this.timer.getElapsed();

    // Update automatic beaker close-up -> hold -> return camera choreography
    if (!this.adventure.isExploreMode() && this.focusAnim) {
      const fa = this.focusAnim;
      fa.elapsed += dt;
      const smooth = (u: number) => u * u * (3 - 2 * u);
      if (fa.phase === 'zoom_in') {
        const u = smooth(Math.min(1, fa.elapsed / 0.45));
        this.camera.position.lerpVectors(fa.savedCamPos, fa.focusCamPos, u);
        this.controls.target.lerpVectors(fa.savedTarget, fa.focusTarget, u);
        if (fa.elapsed >= 0.45) {
          fa.phase = 'hold';
          fa.elapsed = 0;
        }
      } else if (fa.phase === 'hold') {
        this.camera.position.copy(fa.focusCamPos);
        this.controls.target.copy(fa.focusTarget);
        if (fa.elapsed >= 1.45) {
          fa.phase = 'return';
          fa.elapsed = 0;
        }
      } else {
        const u = smooth(Math.min(1, fa.elapsed / 0.65));
        this.camera.position.lerpVectors(fa.focusCamPos, fa.savedCamPos, u);
        this.controls.target.lerpVectors(fa.focusTarget, fa.savedTarget, u);
        if (fa.elapsed >= 0.65) {
          this.camera.position.copy(fa.savedCamPos);
          this.controls.target.copy(fa.savedTarget);
          this.focusAnim = null;
        }
      }
      this.camera.lookAt(this.controls.target);
    } else if (!this.adventure.isExploreMode()) {
      this.controls.update();
    }

    this.adventure.update(dt, elapsed, this.camera, this.controls.target);
    this.classroomAnatomy?.update(dt, elapsed);
    this.animator.update(dt, (id) => this.visuals.get(id)?.group);
    this.hands.update(dt, elapsed, this.camera, !this.adventure.isExploreMode());

    if (this.dustMotes && this.dustMotes.visible && this.graphicsQuality === 'high') {
      this.dustMotes.rotation.y = elapsed * 0.025;
      this.dustMotes.position.y = Math.sin(elapsed * 0.6) * 0.04;
    }

    if (this.latestState) {
      // Smooth continuous kinematic cart rolling & mounted object carry (no teleport!)
      let cartMoved = false;
      for (const obj of this.latestState.objects) {
        if (obj.type === 'cart') {
          const targetM = obj.meta.position_m ?? 0;
          const curM = this.visualCartPos_m.get(obj.id) ?? targetM;
          const diff = targetM - curM;
          if (Math.abs(diff) > 0.0005) {
            const stepSpeed = Math.max(0.42, Math.abs(diff) * 2.1);
            const nextM = curM + Math.sign(diff) * Math.min(Math.abs(diff), stepSpeed * dt);
            this.visualCartPos_m.set(obj.id, nextM);
            cartMoved = true;
          } else if (curM !== targetM) {
            this.visualCartPos_m.set(obj.id, targetM);
            cartMoved = true;
          }
          const cVis = this.visuals.get(obj.id);
          if (cVis) cVis.group.userData.visualCartDist_m = this.visualCartPos_m.get(obj.id) ?? targetM;
        }
      }

      if (cartMoved) {
        for (const obj of this.latestState.objects) {
          if (obj.type === 'cart' || obj.containerId) {
            if (this.animator.isAnimatingActor(obj.id) || this.draggingId === obj.id) continue;
            const vis = this.visuals.get(obj.id);
            if (!vis) continue;
            const prevX = vis.group.position.x;
            const wp = this.computeWorldPosition(obj, this.latestState.objects);
            vis.group.position.set(wp.x, wp.y, wp.z);
            if (obj.type === 'cart') {
              const speedX = (wp.x - prevX) / Math.max(0.008, dt);
              this.benchPhysics.notifyCartSweep(obj.id, wp.x, wp.z, speedX);
            }
          }
        }
      }

      for (const obj of this.latestState.objects) {
        const vis = this.visuals.get(obj.id);
        vis?.update(obj, elapsed, this.lowSpec);
      }
    }

    const engTargets =
      this.latestState?.objects
        .map((o) => {
          const v = this.visuals.get(o.id);
          return v ? { id: o.id, obj: o, group: v.group } : null;
        })
        .filter((x): x is { id: string; obj: LabObject; group: THREE.Group } => x !== null) ?? [];

    this.benchPhysics.step(dt);
    this.toolInteractions.update(dt, elapsed, this.manifestInstances, this.manifestLiquidState, engTargets);
    this.circuitCorner.update(dt, elapsed);
    this.burstParticles.update(dt);

    for (const inst of this.manifestInstances.values()) {
      inst.proceduralCtrl?.update?.(dt, elapsed);
      inst.glbCtrl?.update?.(dt, elapsed);
    }

    if (this.graphicsQuality === 'high' && this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    this.labelRenderer.render(this.scene, this.camera);

    // Smoothly track floating contextual quick-action menu right above the selected 3D object!
    const floatEl = document.getElementById('object-floating-menu');
    if (floatEl) {
      const anchor = this.getSelectedObjectScreenAnchor();
      if (anchor) {
        floatEl.style.left = `${anchor.x.toFixed(1)}px`;
        floatEl.style.top = `${anchor.y.toFixed(1)}px`;
        floatEl.style.opacity = '1';
      } else {
        floatEl.style.opacity = '0';
      }
    }
  }

  private handleResize(): void {
    const w = Math.max(this.container.clientWidth, 320);
    const h = Math.max(this.container.clientHeight, 240);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer?.setSize(w, h);
    this.bloomPass?.resolution.set(w, h);
    this.labelRenderer.setSize(w, h);
  }

  dispose(): void {
    this.renderer.setAnimationLoop(null);
    this.adventure.dispose();
    this.classroomAnatomy?.dispose();
    this.animator.dispose();
    this.hands.dispose();
    this.clearAllManifestInstances();
    this.circuitCorner.dispose();
    this.toolInteractions.dispose();
    this.benchPhysics.dispose();
    this.burstParticles.dispose();
    this.assetManager.dispose();
    this.resizeObserver.disconnect();
    this.timer.dispose();
    this.controls.dispose();
    for (const vis of this.visuals.values()) vis.dispose();
    this.hqEnvTex?.dispose();
    this.composer?.dispose();
    this.composerTarget?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.labelRenderer.domElement.remove();
  }
}
