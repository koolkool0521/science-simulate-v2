import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import type { GraphicsQuality, LabObject, Pose, RoomState } from '../core/types.ts';
import { ActionAnimator, type ActionAnimKind } from './ActionAnimator.ts';
import { type ApparatusVisual, createApparatusVisual } from './ApparatusFactory.ts';
import { AssetManager, type SpawnedManifestInstance } from './AssetManager.ts';
import { FirstPersonHands3D } from './FirstPersonHands3D.ts';
import {
  type AdventureStateSnapshot,
  type CarriedToolState,
  KidScientistAdventure,
  type WebStationInfo
} from './KidScientistAdventure.ts';
import type { ReactionParticleMode } from './LabParticleSystem.ts';
import { LivingHumanAnatomy } from './LivingHumanAnatomy.ts';
import {
  addToonOutline,
  createToonMaterial,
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
}

const DEFAULT_CAMERA_POS = new THREE.Vector3(0.05, 1.55, 2.05);
const DEFAULT_TARGET = new THREE.Vector3(0.05, 0.12, 0.02);

export class LabSceneManager {
  private container: HTMLElement;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private labelRenderer: CSS2DRenderer;
  private controls: OrbitControls;
  private timer: THREE.Timer;
  private visuals = new Map<string, ApparatusVisual>();
  private assetManager: AssetManager;
  private manifestInstances = new Map<string, SpawnedManifestInstance>();
  private manifestSpawnCounter = 0;
  private selectedManifestId: string | null = null;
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
  private dirLight!: THREE.DirectionalLight;
  private warmSunLight!: THREE.DirectionalLight;
  private hqEnvTex: THREE.Texture | null = null;
  private dustMotes: THREE.Points | null = null;
  private latestState: RoomState | null = null;
  private callbacks: SceneInteractionCallbacks;
  private resizeObserver: ResizeObserver;
  private hands: FirstPersonHands3D;
  private animator: ActionAnimator;
  private adventure: KidScientistAdventure;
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
    this.scene.fog = new THREE.Fog(0xdbeaf0, 7.5, 16);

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

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(DEFAULT_TARGET);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.47;
    this.controls.minDistance = 0.65;
    this.controls.maxDistance = 4.6;
    this.controls.update();

    this.timer = new THREE.Timer();
    this.timer.connect(document);
    this.hands = new FirstPersonHands3D(this.scene);
    this.animator = new ActionAnimator(this.scene, this.hands);

    this.buildBrightScienceRoom();
    this.adventure = new KidScientistAdventure(
      this.scene,
      (snap) => this.callbacks.onAdventureStateChanged?.(snap),
      (station) => this.callbacks.onAdventureStationInteract?.(station)
    );
    this.controls.enabled = false; // Starts in Kid Scientist Explore Mode!
    this.initHighQualityEnv();
    this.setGraphicsQuality('high');
    this.bindPointerEvents();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.renderer.setAnimationLoop(() => this.renderFrame());
  }

  private buildBrightScienceRoom(): void {
    // Soft daylight illumination
    const hemi = new THREE.HemisphereLight(0xf6fcff, 0xa8bcc4, 0.95);
    this.scene.add(hemi);

    this.dirLight = new THREE.DirectionalLight(0xfffcf2, 1.35);
    this.dirLight.position.set(2.8, 4.4, 2.6);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(2048, 2048);
    this.dirLight.shadow.camera.near = 0.5;
    this.dirLight.shadow.camera.far = 12;
    this.dirLight.shadow.camera.left = -2.6;
    this.dirLight.shadow.camera.right = 2.6;
    this.dirLight.shadow.camera.top = 2.2;
    this.dirLight.shadow.camera.bottom = -2.2;
    this.dirLight.shadow.bias = -0.0005;
    this.scene.add(this.dirLight);

    const fillLight = new THREE.DirectionalLight(0xcbe8ff, 0.45);
    fillLight.position.set(-2.5, 2.2, -1.8);
    this.scene.add(fillLight);

    // Warm classroom window sunlight accent (High-Quality Mode!)
    this.warmSunLight = new THREE.DirectionalLight(0xffe6b8, 0.72);
    this.warmSunLight.position.set(-3.2, 2.9, 1.8);
    this.scene.add(this.warmSunLight);

    const texLoader = new THREE.TextureLoader();

    // Warm bright sunlit classroom window on left side wall with photorealistic Korean schoolyard view!
    const winTex = texLoader.load('/textures/classroom-window-view.jpg');
    winTex.colorSpace = THREE.SRGBColorSpace;
    const winFrame = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 1.62, 2.35),
      new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.4 })
    );
    winFrame.position.set(-3.6, 1.18, -0.35);
    this.scene.add(winFrame);
    const winPane = new THREE.Mesh(
      new THREE.PlaneGeometry(2.24, 1.50),
      new THREE.MeshBasicMaterial({ map: winTex })
    );
    winPane.rotation.y = Math.PI / 2;
    winPane.position.set(-3.55, 1.18, -0.35);
    this.scene.add(winPane);

    // Subtle golden sunlight dust motes floating gently in High-Quality Mode
    const moteCount = 90;
    const motePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePos[i * 3] = (Math.random() - 0.5) * 4.4;
      motePos[i * 3 + 1] = 0.25 + Math.random() * 1.9;
      motePos[i * 3 + 2] = (Math.random() - 0.5) * 2.6;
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

    // Main Lab Workbench — Chemical-resistant dark top (y = TABLE_TOP_Y) + Warm stylized Toon oak wood frame!
    const topGeo = new THREE.BoxGeometry(3.4, 0.08, 1.35);
    const topMat = createToonMaterial(0x283845);
    const benchTop = new THREE.Mesh(topGeo, topMat);
    benchTop.position.set(0.05, TABLE_TOP_Y - 0.04, 0.05);
    benchTop.receiveShadow = true;
    this.scene.add(benchTop);

    // Subtle dark rubber protective lab mat center
    const matGeo = new THREE.BoxGeometry(3.16, 0.004, 1.16);
    const matMat = createToonMaterial(0x1f2d38);
    const labMat = new THREE.Mesh(matGeo, matMat);
    labMat.position.set(0.05, TABLE_TOP_Y - 0.001, 0.05);
    labMat.receiveShadow = true;
    this.scene.add(labMat);

    // Crisp wooden front trim border around bench top
    const woodTrimMat = createToonMaterial(0xd9a066);
    const frontTrim = new THREE.Mesh(new THREE.BoxGeometry(3.44, 0.082, 0.04), woodTrimMat);
    frontTrim.position.set(0.05, TABLE_TOP_Y - 0.04, 0.725);
    this.scene.add(frontTrim);

    // Stylized classroom apparatus display shelf on back-right wall
    const shelfWood = createToonMaterial(0xd2975e);
    const shelfGroup = new THREE.Group();
    shelfGroup.position.set(1.25, 0.25, -2.18);
    const shelfBack = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.12, 0.04), createToonMaterial(0xeed7be));
    shelfBack.position.set(0, 0.56, -0.14);
    shelfGroup.add(shelfBack);
    for (const sy of [0.16, 0.52, 0.88]) {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.035, 0.28), shelfWood);
      plank.position.set(0, sy, 0);
      plank.castShadow = true;
      plank.receiveShadow = true;
      shelfGroup.add(plank);
    }
    for (const sx of [-0.57, 0.57]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.14, 0.28), shelfWood);
      side.position.set(sx, 0.56, 0);
      shelfGroup.add(side);
    }
    addToonOutline(shelfGroup, 1.015, 0x3e2723);
    this.scene.add(shelfGroup);

    // Stylized Korean science classroom chalk header strip above back wall
    const chalkMini = new THREE.Mesh(
      new THREE.PlaneGeometry(1.85, 0.78),
      new THREE.MeshBasicMaterial({ map: makeStylizedChalkboardTexture() })
    );
    chalkMini.position.set(-2.35, 1.62, -2.35);
    this.scene.add(chalkMini);

    // Cart track rail on left side of bench
    const trackGeo = new THREE.BoxGeometry(1.15, 0.012, 0.28);
    const trackMat = new THREE.MeshStandardMaterial({ color: 0x90a4ae, metalness: 0.65, roughness: 0.35 });
    const track = new THREE.Mesh(trackGeo, trackMat);
    track.position.set(-0.98, 0.006, 0.25);
    track.receiveShadow = true;
    this.scene.add(track);

    // Warm oak wooden table frame & legs upgraded with Nano Banana wood PBR texture!
    const woodTex = texLoader.load('/textures/lab-bench-wood.jpg');
    woodTex.colorSpace = THREE.SRGBColorSpace;
    woodTex.wrapS = THREE.RepeatWrapping;
    woodTex.wrapT = THREE.RepeatWrapping;
    woodTex.repeat.set(2, 1);

    const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0xf4e3cf, roughness: 0.65 });
    const apron = new THREE.Mesh(new THREE.BoxGeometry(3.26, 0.14, 1.22), woodMat);
    apron.position.set(0.05, -0.15, 0.05);
    this.scene.add(apron);

    const legGeo = new THREE.BoxGeometry(0.1, 0.85, 0.1);
    for (const lx of [-1.52, 1.62]) {
      for (const lz of [-0.5, 0.6]) {
        const leg = new THREE.Mesh(legGeo, woodMat);
        leg.position.set(lx, -0.5, lz);
        this.scene.add(leg);
      }
    }

    // Science room natural oak parquet floor & realistic classroom back wall
    const floorTex = texLoader.load('/textures/classroom-floor-wood.jpg');
    floorTex.colorSpace = THREE.SRGBColorSpace;
    floorTex.wrapS = THREE.RepeatWrapping;
    floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(5, 5);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 14),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.68, metalness: 0.04 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.92;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const backWall = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 5),
      new THREE.MeshStandardMaterial({ color: 0xf7f4ea, roughness: 0.88 })
    );
    backWall.position.set(0, 1.5, -2.4);
    this.scene.add(backWall);

    // Side right wall with realistic Korean Human Body Anatomy Wall Chart!
    const rightWall = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 5),
      new THREE.MeshStandardMaterial({ color: 0xf5f1e6, roughness: 0.88 })
    );
    rightWall.rotation.y = -Math.PI / 2;
    rightWall.position.set(3.65, 1.5, 0.2);
    this.scene.add(rightWall);

    const anatomyChartTex = texLoader.load('/textures/human-anatomy-chart.jpg');
    anatomyChartTex.colorSpace = THREE.SRGBColorSpace;
    const chartFrame = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 1.18, 1.92),
      new THREE.MeshStandardMaterial({ color: 0x6d4c41, roughness: 0.45 })
    );
    chartFrame.position.set(3.58, 1.02, 0.15);
    this.scene.add(chartFrame);
    const chartFace = new THREE.Mesh(
      new THREE.PlaneGeometry(1.82, 1.08),
      new THREE.MeshBasicMaterial({ map: anatomyChartTex })
    );
    chartFace.rotation.y = -Math.PI / 2;
    chartFace.position.set(3.55, 1.02, 0.15);
    this.scene.add(chartFace);

    // Full-scale Living 3D Human Anatomy Stand right inside the Science Classroom!
    this.classroomAnatomy = new LivingHumanAnatomy();
    this.classroomAnatomy.root.position.set(2.58, -0.92, 0.25);
    this.classroomAnatomy.root.rotation.y = -Math.PI * 0.42;
    this.classroomAnatomy.root.scale.setScalar(0.95);
    this.scene.add(this.classroomAnatomy.root);

    // Back wall reagent cabinet + sink silhouette for authentic elementary science classroom depth
    const cabMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0xedd7bc, roughness: 0.62 });
    const cabinet = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.8, 0.45), cabMat);
    cabinet.position.set(-1.7, 0.1, -2.1);
    this.scene.add(cabinet);

    const glassDoor = new THREE.Mesh(
      new THREE.PlaneGeometry(1.25, 0.9),
      new THREE.MeshStandardMaterial({ color: 0xbde2ee, transparent: true, opacity: 0.45, roughness: 0.1 })
    );
    glassDoor.position.set(-1.7, 0.45, -1.87);
    this.scene.add(glassDoor);

    // Framed Nano Banana Korean Elementary Science Safety Poster on back wall!
    const posterTex = texLoader.load('/textures/science-room-poster.jpg');
    posterTex.colorSpace = THREE.SRGBColorSpace;
    const posterFrame = new THREE.Mesh(
      new THREE.BoxGeometry(1.22, 0.88, 0.03),
      new THREE.MeshStandardMaterial({ color: 0x37474f, roughness: 0.45 })
    );
    posterFrame.position.set(-0.35, 1.12, -2.35);
    this.scene.add(posterFrame);
    const posterFace = new THREE.Mesh(
      new THREE.PlaneGeometry(1.16, 0.82),
      new THREE.MeshBasicMaterial({ map: posterTex })
    );
    posterFace.position.set(-0.35, 1.12, -2.332);
    this.scene.add(posterFace);

    // Second framed visual poster: 3D Lab Action & Animation Relationship Diagram!
    const flowTex = texLoader.load('/textures/lab-action-flow.svg');
    flowTex.colorSpace = THREE.SRGBColorSpace;
    const flowFrame = new THREE.Mesh(
      new THREE.BoxGeometry(1.55, 0.95, 0.04),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25 })
    );
    flowFrame.position.set(1.12, 1.12, -2.36);
    this.scene.add(flowFrame);
    const flowFace = new THREE.Mesh(
      new THREE.PlaneGeometry(1.48, 0.88),
      new THREE.MeshBasicMaterial({ map: flowTex })
    );
    flowFace.position.set(1.12, 1.12, -2.338);
    this.scene.add(flowFace);

    // Lab sink on right back side
    const sinkBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.9, 0.55),
      new THREE.MeshStandardMaterial({ color: 0xe0eaec, roughness: 0.5 })
    );
    sinkBase.position.set(2.15, -0.45, -2.0);
    this.scene.add(sinkBase);
    const faucet = new THREE.Mesh(
      new THREE.TorusGeometry(0.08, 0.014, 10, 18, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0xcfd8dc, metalness: 0.9, roughness: 0.15 })
    );
    faucet.position.set(2.15, 0.08, -2.18);
    this.scene.add(faucet);
  }

  private initHighQualityEnv(): void {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.hqEnvTex = pmrem.fromScene(roomEnv, 0.04).texture;
    roomEnv.dispose();
    pmrem.dispose();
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

  getSelectedManifestId(): string | null {
    return this.selectedManifestId;
  }

  async spawnManifestAsset(assetId: string): Promise<SpawnedManifestInstance | null> {
    this.manifestSpawnCounter += 1;
    const instanceId = `manifest-${assetId}-${this.manifestSpawnCounter}`;
    const inst = await this.assetManager.loadOrCreateAsset(assetId, instanceId);
    if (!inst) return null;

    // Place cleanly near workbench center (staggered slightly so repeated spawns don't stack!)
    const col = (this.manifestSpawnCounter - 1) % 5;
    const row = Math.floor((this.manifestSpawnCounter - 1) / 5) % 3;
    const x = -0.45 + col * 0.24;
    const z = -0.18 + row * 0.24;
    inst.group.position.set(x, TABLE_TOP_Y, z);

    this.scene.add(inst.group);
    this.manifestInstances.set(instanceId, inst);
    this.selectedManifestId = instanceId;

    // Automatically focus Workbench view so student immediately sees the spawned apparatus!
    if (this.adventure.isExploreMode()) {
      this.setExploreMode(false);
    }
    this.callbacks.onManifestStateChanged?.();
    return inst;
  }

  selectManifestInstance(instanceId: string | null): void {
    this.selectedManifestId = instanceId;
    this.callbacks.onManifestStateChanged?.();
  }

  deleteManifestInstance(instanceId: string): void {
    const inst = this.manifestInstances.get(instanceId);
    if (!inst) return;
    if (this.hoveredRoot === inst.group) this.clearHoverFeedback();
    this.scene.remove(inst.group);
    inst.proceduralCtrl?.dispose();
    this.manifestInstances.delete(instanceId);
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
    inst?.proceduralCtrl?.setLiquid?.(fraction, colorHex);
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

  setGraphicsQuality(quality: GraphicsQuality): void {
    this.graphicsQuality = quality;
    this.lowSpec = quality === 'low';
    if (quality === 'high') {
      this.scene.background = new THREE.Color(0xeaf5fb);
      this.scene.fog = new THREE.Fog(0xeaf5fb, 8.5, 18);
      this.scene.environment = this.hqEnvTex;
      this.renderer.toneMappingExposure = 1.15;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      this.renderer.shadowMap.enabled = true;
      this.dirLight.castShadow = true;
      this.dirLight.intensity = 1.5;
      this.warmSunLight.visible = true;
      if (this.dustMotes) this.dustMotes.visible = true;
    } else if (quality === 'standard') {
      this.scene.background = new THREE.Color(0xdbeaf0);
      this.scene.fog = new THREE.Fog(0xdbeaf0, 7.5, 16);
      this.scene.environment = this.hqEnvTex;
      this.renderer.toneMappingExposure = 1.05;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
      this.renderer.shadowMap.enabled = true;
      this.dirLight.castShadow = true;
      this.dirLight.intensity = 1.3;
      this.warmSunLight.visible = false;
      if (this.dustMotes) this.dustMotes.visible = false;
    } else {
      this.scene.background = new THREE.Color(0xdbeaf0);
      this.scene.fog = new THREE.Fog(0xdbeaf0, 7.5, 16);
      this.scene.environment = null;
      this.renderer.toneMappingExposure = 1.02;
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.dirLight.castShadow = false;
      this.dirLight.intensity = 1.25;
      this.warmSunLight.visible = false;
      if (this.dustMotes) this.dustMotes.visible = false;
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
      if (!this.animator.isAnimatingActor(obj.id)) {
        const worldPos = this.computeWorldPosition(obj, state.objects);
        vis.group.position.set(worldPos.x, worldPos.y, worldPos.z);
        vis.group.rotation.set(obj.pose.rotation.x, obj.pose.rotation.y, obj.pose.rotation.z);
      }
    }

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

    if (!foundRoot) {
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
    const first = hits[0];
    let cur: THREE.Object3D | null = first.object;
    while (cur) {
      if (cur.userData?.manifestInstanceId) {
        const inst = this.manifestInstances.get(cur.userData.manifestInstanceId as string);
        if (inst && (first.object as THREE.Mesh).isMesh) {
          return { inst, hitMesh: first.object as THREE.Mesh, point: first.point.clone() };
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
            x: Math.max(-1.45, Math.min(1.45, pt.x)),
            y: 0.05,
            z: Math.max(-0.48, Math.min(0.48, pt.z))
          });
          return;
        }
      }

      // Check spawned Manifest apparatus first (supports sub-mesh organ inspection + dragging!)
      const manifestHit = this.findHitManifestInfo();
      if (manifestHit) {
        this.selectedManifestId = manifestHit.inst.instanceId;
        this.assetManager.inspectClickedSubMesh(manifestHit.inst, manifestHit.hitMesh, manifestHit.point);
        this.draggingManifestId = manifestHit.inst.instanceId;
        this.controls.enabled = false;
        dom.setPointerCapture(e.pointerId);
        this.callbacks.onManifestStateChanged?.();
        return;
      }

      const hitId = this.findHitObjectId();
      if (hitId) {
        this.selectedManifestId = null;
        this.callbacks.onSelectObject(hitId);
        // Separate object drag from camera orbit! (00_README.md tablet requirement)
        const obj = this.latestState?.objects.find((o) => o.id === hitId);
        if (obj && !obj.containerId && obj.type !== 'cart') {
          this.draggingId = hitId;
          this.controls.enabled = false;
          dom.setPointerCapture(e.pointerId);
        }
      } else {
        this.selectedManifestId = null;
        this.callbacks.onSelectObject(null);
        this.callbacks.onManifestStateChanged?.();
      }
    });

    dom.addEventListener('pointermove', (e) => {
      this.updatePointerFromEvent(e);
      if (this.draggingManifestId) {
        this.raycaster.setFromCamera(this.pointer, this.camera);
        const pt = new THREE.Vector3();
        if (this.raycaster.ray.intersectPlane(this.benchPlane, pt)) {
          const inst = this.manifestInstances.get(this.draggingManifestId);
          if (inst) {
            inst.group.position.set(
              Math.max(-1.45, Math.min(1.45, pt.x)),
              TABLE_TOP_Y,
              Math.max(-0.48, Math.min(0.48, pt.z))
            );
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
        const clampedX = Math.max(-1.45, Math.min(1.45, pt.x));
        const clampedZ = Math.max(-0.48, Math.min(0.48, pt.z));
        const vis = this.visuals.get(this.draggingId);
        if (vis) {
          vis.group.position.set(clampedX, 0.002, clampedZ);
        }
      }
    });

    dom.addEventListener('pointerleave', () => this.clearHoverFeedback());

    const endDrag = (e: PointerEvent) => {
      if (this.draggingManifestId) {
        this.draggingManifestId = null;
        this.controls.enabled = true;
        try {
          dom.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        return;
      }
      if (!this.draggingId) return;
      const id = this.draggingId;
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
            const wp = this.computeWorldPosition(obj, this.latestState.objects);
            vis.group.position.set(wp.x, wp.y, wp.z);
          }
        }
      }

      for (const obj of this.latestState.objects) {
        const vis = this.visuals.get(obj.id);
        vis?.update(obj, elapsed, this.lowSpec);
      }
    }

    for (const inst of this.manifestInstances.values()) {
      inst.proceduralCtrl?.update?.(dt, elapsed);
    }

    this.renderer.render(this.scene, this.camera);
    this.labelRenderer.render(this.scene, this.camera);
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
    this.adventure.dispose();
    this.classroomAnatomy?.dispose();
    this.animator.dispose();
    this.hands.dispose();
    this.clearAllManifestInstances();
    this.assetManager.dispose();
    this.resizeObserver.disconnect();
    this.timer.dispose();
    this.controls.dispose();
    for (const vis of this.visuals.values()) vis.dispose();
    this.hqEnvTex?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.labelRenderer.domElement.remove();
  }
}
