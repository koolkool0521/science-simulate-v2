import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { AppSettings, LightingPreset } from '../core/settingsStore.ts';
import type { GraphicsQuality } from '../core/types.ts';
import { LabParticleSystem } from './LabParticleSystem.ts';
import {
  computeClassroomMetrics,
  computeErosionMetrics,
  computeTideMetrics,
  type EarthState,
  ROCK_SPECIMENS
} from '../core/earth.ts';

export interface EarthSceneCallbacks {
  onSculptCell: (cellIndex: number) => void;
}

export class EarthSceneManager {
  private container: HTMLElement;
  private callbacks: EarthSceneCallbacks;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;
  private resizeObserver: ResizeObserver;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private timer: THREE.Timer;

  // Sub-groups per viewMode
  private terrainGroup = new THREE.Group();
  private volcanoGroup = new THREE.Group();
  private rockGroup = new THREE.Group();
  private coastGroup = new THREE.Group();
  private classroomGroup = new THREE.Group();

  // Dynamic terrain meshes
  private terrainMesh!: THREE.Mesh;
  private streamMesh!: THREE.Mesh;
  private depositMesh!: THREE.Mesh;
  private strataBoxGroup = new THREE.Group();
  private fossilShellMesh!: THREE.Mesh;

  // Volcano parts
  private lavaMesh!: THREE.Mesh;
  private ashGroup = new THREE.Group();
  private gasGroup = new THREE.Group();
  private volcanoSmokeParticles: LabParticleSystem | null = null;
  private volcanoEmberParticles: LabParticleSystem | null = null;
  private coastWindParticles: LabParticleSystem | null = null;
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private paused = false;
  private particlesEnabled = true;
  private shadowsEnabled = true;
  private lightingPreset: LightingPreset = 'sunny';
  private graphicsQuality: GraphicsQuality = 'high';

  // Rock meshes
  private rockMeshes: THREE.Mesh[] = [];

  // Coast / Atmo parts
  private seaMesh!: THREE.Mesh;
  private cloudGroup = new THREE.Group();
  private fogMesh!: THREE.Mesh;
  private dewMesh!: THREE.Mesh;

  // Classroom parts
  private awningMesh!: THREE.Mesh;
  private lampMesh!: THREE.Mesh;
  private wallMesh!: THREE.Mesh;

  private latestState: EarthState | null = null;
  private lowSpec = false;

  constructor(container: HTMLElement, callbacks: EarthSceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xd9ecf2);

    const w = Math.max(container.clientWidth, 320);
    const h = Math.max(container.clientHeight, 240);
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 40);
    this.camera.position.set(0.2, 2.2, 3.1);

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
    this.controls.minDistance = 1.1;
    this.controls.maxDistance = 7.0;

    this.timer = new THREE.Timer();
    this.timer.connect(document);

    this.hemiLight = new THREE.HemisphereLight(0xf6fcff, 0x9aaeb5, 0.95);
    this.scene.add(this.hemiLight);
    this.sunLight = new THREE.DirectionalLight(0xfffdf2, 1.3);
    this.sunLight.position.set(3.2, 4.5, 2.6);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.normalBias = 0.02;
    this.sunLight.shadow.radius = 2.5;
    this.scene.add(this.sunLight);
    const rim = new THREE.DirectionalLight(0xcbe8ff, 0.45);
    rim.position.set(-3.0, 2.2, -2.5);
    this.scene.add(rim);

    this.buildTerrainAndStrata();
    this.buildVolcano();
    this.buildRockLab();
    this.buildCoastAndAtmo();
    this.buildClassroom();

    this.coastWindParticles = new LabParticleSystem({
      mode: 'wind',
      count: 44,
      colorHex: 0x7dd3fc,
      spreadRadius: 0.95,
      riseHeight: 0.35,
      speed: 0.65
    });
    this.coastWindParticles.points.position.set(0, 0.55, 0);
    this.coastGroup.add(this.coastWindParticles.points);

    this.scene.add(
      this.terrainGroup,
      this.volcanoGroup,
      this.rockGroup,
      this.coastGroup,
      this.classroomGroup
    );

    this.bindPointer();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
    this.renderer.setAnimationLoop(() => this.renderFrame());
  }

  private buildTerrainAndStrata(): void {
    // Load Sculta watertight 3D sandbox frame
    const loader = new GLTFLoader();
    loader.load(
      '/models/earth-frame.glb',
      (gltf) => {
        const m = gltf.scene;
        // Sculta exports glTF 2.0 Y-up meters (min.y === 0)
        m.position.set(-0.35, -0.18, 0);
        this.terrainGroup.add(m);
      },
      undefined,
      () => {}
    );

    // 5x5 interactive sculpted terrain plane upgraded with Nano Banana geology texture!
    const tGeo = new THREE.PlaneGeometry(2.1, 1.4, 4, 4);
    tGeo.rotateX(-Math.PI / 2);
    const tMat = new THREE.MeshStandardMaterial({ color: 0xc9a374, roughness: 0.88, flatShading: true });
    new THREE.TextureLoader().load('/textures/geology-strata-tex.jpg', (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(2, 2);
      tMat.map = tex;
      tMat.needsUpdate = true;
    });
    this.terrainMesh = new THREE.Mesh(tGeo, tMat);
    this.terrainMesh.position.set(-0.35, 0.05, 0);
    this.terrainMesh.receiveShadow = true;
    this.terrainMesh.castShadow = true;
    this.terrainMesh.name = 'sculpt-terrain';
    this.terrainGroup.add(this.terrainMesh);

    // Water runoff stream across terrain
    this.streamMesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.0, 0.04, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x39a7d6, transparent: true, opacity: 0.72, roughness: 0.15 })
    );
    this.streamMesh.position.set(-0.35, 0.18, 0);
    this.terrainGroup.add(this.streamMesh);

    // Deposited sediment fan at downstream right
    this.depositMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.36, 0.1, 20),
      new THREE.MeshStandardMaterial({ color: 0xd4ad76, roughness: 0.92 })
    );
    this.depositMesh.position.set(0.45, 0.04, 0);
    this.terrainGroup.add(this.depositMesh);

    // Synchronized cutaway strata block (on right side of lab bench)
    this.strataBoxGroup.position.set(1.35, 0.0, 0);
    this.terrainGroup.add(this.strataBoxGroup);

    // Add CC0 Quaternius cartoon oak & pine trees along the upper terrain ridge!
    this.placeCartoonEarthProp('/models/earth/tree_oak.glb', this.terrainGroup, new THREE.Vector3(-1.18, 0.25, -0.52), 0.45);
    this.placeCartoonEarthProp('/models/earth/tree_pine.glb', this.terrainGroup, new THREE.Vector3(-1.25, 0.24, 0.48), 0.52);
    this.placeCartoonEarthProp('/models/earth/bush_cartoon.glb', this.terrainGroup, new THREE.Vector3(-0.92, 0.2, 0.55), 0.16);

    // Clam shell fossil mold indicator
    this.fossilShellMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.65 })
    );
    this.fossilShellMesh.scale.set(1.2, 0.45, 0.9);
    this.fossilShellMesh.position.set(0, 0.22, 0.32);
    this.fossilShellMesh.visible = false;
    this.strataBoxGroup.add(this.fossilShellMesh);
  }

  private buildVolcano(): void {
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(1.5, 1.6, 0.16, 32),
      new THREE.MeshStandardMaterial({ color: 0x6d5845, roughness: 0.9 })
    );
    base.position.y = -0.08;
    this.volcanoGroup.add(base);

    // Cutaway volcano cone (half-cone so interior conduit is visible!)
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(1.15, 1.2, 28, 1, false, 0, Math.PI * 1.45),
      new THREE.MeshStandardMaterial({ color: 0x5c4b42, roughness: 0.88, side: THREE.DoubleSide })
    );
    cone.position.y = 0.6;
    this.volcanoGroup.add(cone);

    // Magma conduit & lava flow
    this.lavaMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.24, 1.25, 16),
      new THREE.MeshStandardMaterial({ color: 0xff5722, emissive: 0xd84315, emissiveIntensity: 1.2, roughness: 0.4 })
    );
    this.lavaMesh.position.y = 0.62;
    this.volcanoGroup.add(this.lavaMesh);

    // Ash plume
    for (let i = 0; i < 6; i++) {
      const p = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.14 + i * 0.03, 1),
        new THREE.MeshStandardMaterial({ color: 0x546e7a, roughness: 0.95 })
      );
      p.position.set(i * 0.14, 1.3 + i * 0.14, -i * 0.06);
      this.ashGroup.add(p);
    }
    this.volcanoGroup.add(this.ashGroup);

    // Volcanic gas stream
    for (let i = 0; i < 5; i++) {
      const g = new THREE.Mesh(
        new THREE.SphereGeometry(0.1 + i * 0.02, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0xe0f2f1, transparent: true, opacity: 0.5 })
      );
      g.position.set(-i * 0.1, 1.32 + i * 0.18, i * 0.05);
      this.gasGroup.add(g);
    }
    this.volcanoGroup.add(this.gasGroup);
    // Live volcanic smoke & glowing magma ember particle plumes!
    this.volcanoSmokeParticles = new LabParticleSystem({
      mode: 'smoke',
      count: 40,
      colorHex: 0x64748b,
      spreadRadius: 0.24,
      riseHeight: 1.15,
      speed: 0.36
    });
    this.volcanoSmokeParticles.points.position.set(0, 1.15, 0);
    this.volcanoGroup.add(this.volcanoSmokeParticles.points);

    this.volcanoEmberParticles = new LabParticleSystem({
      mode: 'fire',
      count: 34,
      colorHex: 0xff7043,
      spreadRadius: 0.16,
      riseHeight: 0.85,
      speed: 0.85
    });
    this.volcanoEmberParticles.points.position.set(0, 1.12, 0);
    this.volcanoGroup.add(this.volcanoEmberParticles.points);

    // Surround volcano foothill with CC0 cartoon trees & bushes for lively diorama scale
    this.placeCartoonEarthProp('/models/earth/tree_pine.glb', this.volcanoGroup, new THREE.Vector3(-1.12, 0.0, 0.72), 0.44);
    this.placeCartoonEarthProp('/models/earth/tree_oak.glb', this.volcanoGroup, new THREE.Vector3(1.18, 0.0, 0.65), 0.42);
    this.placeCartoonEarthProp('/models/earth/bush_cartoon.glb', this.volcanoGroup, new THREE.Vector3(-0.92, 0.0, -0.82), 0.18);
  }

  private placeCartoonEarthProp(url: string, parent: THREE.Group, pos: THREE.Vector3, targetH: number, tintHex?: string): void {
    const loader = new GLTFLoader();
    loader.load(
      url,
      (gltf) => {
        const m = gltf.scene;
        m.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(m);
        const sz = new THREE.Vector3();
        box.getSize(sz);
        const sc = targetH / Math.max(0.05, sz.y);
        m.scale.setScalar(sc);
        m.updateMatrixWorld(true);
        const sb = new THREE.Box3().setFromObject(m);
        const c = new THREE.Vector3();
        sb.getCenter(c);
        m.position.set(pos.x - c.x, pos.y - sb.min.y, pos.z - c.z);
        m.traverse((ch) => {
          const mesh = ch as THREE.Mesh;
          if (mesh.isMesh) {
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            if (tintHex && mesh.material) {
              const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material).clone() as THREE.MeshStandardMaterial;
              if (mat.color) mat.color.lerp(new THREE.Color(tintHex), 0.65);
              mesh.material = mat;
            }
          }
        });
        parent.add(m);
      },
      undefined,
      () => {}
    );
  }

  private buildRockLab(): void {
    const table = new THREE.Mesh(
      new THREE.BoxGeometry(3.1, 0.08, 1.4),
      new THREE.MeshStandardMaterial({ color: 0xeceff1, roughness: 0.5 })
    );
    table.position.y = -0.04;
    this.rockGroup.add(table);

    // Shared mm scale ruler along front edge
    const ruler = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.02, 0.14),
      new THREE.MeshStandardMaterial({ color: 0xfff59d, roughness: 0.4 })
    );
    ruler.position.set(0, 0.015, 0.52);
    this.rockGroup.add(ruler);

    ROCK_SPECIMENS.forEach((spec, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const x = (col - 1) * 0.92;
      const z = (row - 0.5) * 0.62;
      const rockUrl = `/models/earth/rock_${(idx % 3) + 1}.glb`;
      this.placeCartoonEarthProp(rockUrl, this.rockGroup, new THREE.Vector3(x, 0.0, z), 0.32, spec.colorHex);

      // Subtle display plaque under each cartoon rock specimen
      const plaque = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.015, 0.38),
        new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.55 })
      );
      plaque.position.set(x, 0.008, z);
      plaque.receiveShadow = true;
      this.rockGroup.add(plaque);
    });
  }

  private buildCoastAndAtmo(): void {
    // Sloped mudflat beach
    const beach = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 0.22, 1.6),
      new THREE.MeshStandardMaterial({ color: 0x8d7b68, roughness: 0.92 })
    );
    beach.rotation.z = 0.12;
    beach.position.set(-0.2, 0.05, 0);
    this.coastGroup.add(beach);

    // Fixed tidal measurement post
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 1.1, 12),
      new THREE.MeshStandardMaterial({ color: 0xff5252 })
    );
    post.position.set(0.15, 0.45, 0.35);
    this.coastGroup.add(post);

    // Dynamic sea water level
    this.seaMesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 0.35, 1.62),
      new THREE.MeshStandardMaterial({ color: 0x0288d1, transparent: true, opacity: 0.7, roughness: 0.15 })
    );
    this.seaMesh.position.set(0.25, 0.02, 0);
    this.coastGroup.add(this.seaMesh);

    // Atmosphere droplet indicators: dew (0m), fog (50m), cloud (2000m)
    this.dewMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0x80deea, emissive: 0x00838f, roughness: 0.1 })
    );
    this.dewMesh.position.set(-0.95, 0.32, 0.1);
    this.coastGroup.add(this.dewMesh);

    this.fogMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.18, 0.9),
      new THREE.MeshStandardMaterial({ color: 0xeceff1, transparent: true, opacity: 0.45 })
    );
    this.fogMesh.position.set(-0.6, 0.55, 0);
    this.coastGroup.add(this.fogMesh);

    for (let i = 0; i < 4; i++) {
      const c = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 14, 12),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 })
      );
      c.position.set(-0.45 + i * 0.26, 1.45 + (i % 2) * 0.08, 0);
      this.cloudGroup.add(c);
    }
    this.coastGroup.add(this.cloudGroup);
    // Add charming coastal village house & cartoon trees on the high shore!
    this.placeCartoonEarthProp('/models/earth/coast_house.glb', this.coastGroup, new THREE.Vector3(-1.12, 0.24, -0.35), 0.52);
    this.placeCartoonEarthProp('/models/earth/tree_oak.glb', this.coastGroup, new THREE.Vector3(-1.24, 0.25, 0.35), 0.48);
  }

  private buildClassroom(): void {
    // Classroom floor
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.08, 1.8),
      new THREE.MeshStandardMaterial({ color: 0xd7b996, roughness: 0.7 })
    );
    floor.position.y = -0.04;
    this.classroomGroup.add(floor);

    // Back wall (changes appearance with insulationGrade)
    this.wallMesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 1.2, 0.12),
      new THREE.MeshStandardMaterial({ color: 0xf5f5f5, roughness: 0.8 })
    );
    this.wallMesh.position.set(0, 0.6, -0.84);
    this.classroomGroup.add(this.wallMesh);

    // Side window wall
    const winWall = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 1.2, 1.8),
      new THREE.MeshStandardMaterial({ color: 0xb3e5fc, transparent: true, opacity: 0.45, roughness: 0.1 })
    );
    winWall.position.set(-1.16, 0.6, 0);
    this.classroomGroup.add(winWall);

    // Exterior awning shade (toggleable)
    this.awningMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.05, 1.6),
      new THREE.MeshStandardMaterial({ color: 0x00897b, roughness: 0.5 })
    );
    this.awningMesh.position.set(-1.42, 1.05, 0);
    this.awningMesh.rotation.z = 0.28;
    this.classroomGroup.add(this.awningMesh);

    // Ceiling light bar
    this.lampMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.06, 0.2),
      new THREE.MeshStandardMaterial({ color: 0xfffde7, emissive: 0xfff59d, emissiveIntensity: 0.8 })
    );
    this.lampMesh.position.set(0, 1.15, 0);
    this.classroomGroup.add(this.lampMesh);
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
    this.applyLightingAndQuality();
  }

  setGraphicsQuality(quality: GraphicsQuality): void {
    this.graphicsQuality = quality;
    this.lowSpec = quality === 'low';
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
        ? 0xf7e7cf
        : this.lightingPreset === 'evening'
        ? 0x24344c
        : this.lightingPreset === 'focus'
        ? 0xe8eff2
        : 0xd9ecf2;
    this.scene.background = new THREE.Color(bgHex);
    this.hemiLight.intensity = this.lightingPreset === 'evening' ? 0.55 : 0.95;
    this.sunLight.color.setHex(this.lightingPreset === 'warm' ? 0xffe0a8 : this.lightingPreset === 'evening' ? 0xbcd4ff : 0xfffdf2);
    this.sunLight.intensity = this.lightingPreset === 'evening' ? 0.85 : 1.3;
    this.sunLight.castShadow = allowShadows;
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
    this.camera.position.set(0.2, 2.2, 3.1);
    this.controls.target.set(0, 0.2, 0);
    this.controls.update();
  }

  syncState(state: EarthState): void {
    this.latestState = state;

    this.terrainGroup.visible = state.viewMode === 'terrain_strata';
    this.volcanoGroup.visible = state.viewMode === 'volcano';
    this.rockGroup.visible = state.viewMode === 'rock_lab';
    this.coastGroup.visible = state.viewMode === 'coast_atmo';
    this.classroomGroup.visible = state.viewMode === 'climate_classroom';

    // 1. Update sculpted terrain + erosion + synchronized strata cutaway
    if (state.viewMode === 'terrain_strata') {
      const er = computeErosionMetrics(state.slopeStep, state.flowStep, state.timeStep);
      const pos = this.terrainMesh.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i); // -1.05 .. +1.05
        const slopeBase = Math.max(0, (-x + 1.05) / 2.1) * (state.slopeStep * 0.075);
        const erosionCut = (er.eroded / 100) * 0.22 * (1 - Math.abs(pos.getZ(i)) / 0.8);
        const sculpt = (state.terrainOffsets[i] ?? 0) * 0.25;
        pos.setY(i, Math.max(0.01, slopeBase - erosionCut + sculpt));
      }
      pos.needsUpdate = true;
      this.terrainMesh.geometry.computeVertexNormals();

      this.streamMesh.visible = state.flowStep > 0;
      this.streamMesh.scale.set(1, 0.5 + state.flowStep * 0.14, 0.5 + state.flowStep * 0.15);
      this.depositMesh.scale.set(0.6 + er.deposit * 0.015, 0.4 + er.deposit * 0.03, 0.6 + er.deposit * 0.015);

      // Rebuild strata layers in bottom-up formationOrder (rotation NEVER mutates order!)
      this.strataBoxGroup.rotation.y = (state.strataRotation_deg * Math.PI) / 180;
      // Clear old layer meshes except fossilShellMesh
      for (let i = this.strataBoxGroup.children.length - 1; i >= 0; i--) {
        const ch = this.strataBoxGroup.children[i];
        if (ch !== this.fossilShellMesh) {
          this.strataBoxGroup.remove(ch);
        }
      }
      let curY = 0;
      const ordered = [...state.strataLayers].sort((a, b) => a.formationOrder - b.formationOrder);
      for (const layer of ordered) {
        const h = layer.thickness_cm * 0.012;
        const m = new THREE.Mesh(
          new THREE.BoxGeometry(0.65, h, 0.65),
          new THREE.MeshStandardMaterial({ color: new THREE.Color(layer.colorHex), roughness: 0.88 })
        );
        m.position.y = curY + h / 2;
        this.strataBoxGroup.add(m);
        curY += h;
      }
      this.fossilShellMesh.visible = state.fossilStep >= 1;
      this.fossilShellMesh.position.y = state.fossilStep === 1 ? curY + 0.04 : 0.18;
    }

    // 2. Update Volcano
    if (state.viewMode === 'volcano') {
      const f = state.volcanoPhase / 100;
      this.lavaMesh.visible = state.showLavaPath;
      this.lavaMesh.scale.set(1, 0.35 + f * 0.85, 1);
      this.ashGroup.visible = state.showAshPath && f > 0.1;
      this.ashGroup.scale.setScalar(0.5 + f * 0.8);
      this.gasGroup.visible = state.showGasPath && f > 0.05;
    }

    // 3. Update Rock Lab (common magnification!)
    if (state.viewMode === 'rock_lab') {
      const s = 0.65 + (state.rockMagnification / 40) * 1.1;
      this.rockMeshes.forEach((m) => m.scale.setScalar(s));
    }

    // 4. Update Coast & Atmosphere
    if (state.viewMode === 'coast_atmo') {
      const td = computeTideMetrics(state.tideHour);
      // Map waterLevel 0.7..4.3 m onto vertical y
      this.seaMesh.position.y = -0.1 + (td.waterLevel_m / 4.5) * 0.42;
      this.dewMesh.scale.setScalar(state.atmoAltitudeZone === 'leaf_0m' ? 1.8 : 0.7);
      this.fogMesh.visible = state.atmoAltitudeZone === 'ground_50m' || true;
      (this.fogMesh.material as THREE.MeshStandardMaterial).opacity = state.atmoAltitudeZone === 'ground_50m' ? 0.78 : 0.25;
      this.cloudGroup.scale.setScalar(state.atmoAltitudeZone === 'sky_2000m' ? 1.35 : 0.85);
    }

    // 5. Update Climate Classroom
    if (state.viewMode === 'climate_classroom') {
      const cl = computeClassroomMetrics(state);
      this.awningMesh.visible = state.hasAwningShade;
      this.wallMesh.scale.set(1, 1, state.insulationGrade === 'high' ? 2.2 : 1.0);
      (this.wallMesh.material as THREE.MeshStandardMaterial).color.setHex(
        state.insulationGrade === 'high' ? 0xffe0b2 : 0xf5f5f5
      );
      (this.lampMesh.material as THREE.MeshStandardMaterial).emissiveIntensity = Math.min(2.2, cl.illuminance_lux / 250);
    }
  }

  private bindPointer(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', (e) => {
      if (this.latestState?.viewMode !== 'terrain_strata') return;
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObject(this.terrainMesh, false);
      if (hits.length > 0 && hits[0].face) {
        this.callbacks.onSculptCell(hits[0].face.a);
      }
    });
  }

  private renderFrame(): void {
    this.timer.update();
    if (this.paused) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    const dt = Math.min(0.05, this.timer.getDelta());
    const elapsed = this.timer.getElapsed();
    this.controls.update();

    if (this.latestState?.viewMode === 'volcano') {
      const f = this.latestState.volcanoPhase / 100;
      const showSmoke = this.particlesEnabled && this.latestState.showAshPath && f > 0.08;
      const showEmbers = this.particlesEnabled && this.latestState.showLavaPath && f > 0.15;
      this.volcanoSmokeParticles?.setActive(showSmoke);
      this.volcanoEmberParticles?.setActive(showEmbers);
      this.volcanoSmokeParticles?.update(dt, elapsed);
      this.volcanoEmberParticles?.update(dt, elapsed);
    }
    if (this.latestState?.viewMode === 'coast_atmo') {
      this.coastWindParticles?.setActive(this.particlesEnabled && !this.lowSpec);
      this.coastWindParticles?.update(dt, elapsed);
    }
    if (this.latestState?.viewMode === 'rock_lab' && !this.lowSpec) {
      this.rockMeshes.forEach((m) => {
        m.rotation.y += dt * 0.45;
      });
    }
    this.renderer.render(this.scene, this.camera);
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
    this.volcanoSmokeParticles?.dispose();
    this.volcanoEmberParticles?.dispose();
    this.coastWindParticles?.dispose();
    this.timer.dispose();
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
