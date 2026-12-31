import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  type AstroViewMode,
  type AstronomyMetrics,
  type AstronomyState,
  computeAstronomyMetrics
} from '../core/astronomy.ts';
import type { AppSettings } from '../core/settingsStore.ts';
import {
  computeKoreaLstHours,
  getMoonsForPlanet,
  getVisibleKoreaConstellations,
  SOLAR_BODY_BY_ID,
  SOLAR_MOON_BY_ID,
  SOLAR_MOONS,
  SOLAR_SYSTEM_BODIES,
  type SolarBodyId,
  type SolarBodyInfo,
  type SolarMoonId,
  type SolarMoonInfo
} from '../core/solarSystemData.ts';
import type { GraphicsQuality } from '../core/types.ts';
import { KoreaNightSkyDome } from './KoreaNightSkyDome.ts';

export interface AstroSceneCallbacks {
  onDragOrbit: (orbitAngle_deg: number) => void;
  onDragSpin: (spinAngle_deg: number) => void;
  onDragMoon: (moonAngle_deg: number) => void;
  onCameraChange: (yaw_deg: number, pitch_deg: number) => void;
  onSelectPlanet?: (planetId: SolarBodyId | null) => void;
  onSelectMoon?: (moonId: SolarMoonId | null) => void;
  onSkyVrStateChanged?: (status: KoreaSkyVrStatus) => void;
}

export interface KoreaSkyVrStatus {
  gyroEnabled: boolean;
  gyroHasReading: boolean;
  vrMode: 'off' | 'stereo' | 'webxr';
  constellationsVisible: boolean;
  fovDeg: number;
  messageKo?: string;
}

const ORBIT_RADIUS = 2.35;
const MOON_ORBIT_RADIUS = 0.62;
const EARTH_RADIUS = 0.30;
const DEG = Math.PI / 180;
const ROUNDED_FONT = '"Jua", "Noto Sans KR", system-ui, sans-serif';
const BODY_FONT = '"Noto Sans KR", "Jua", system-ui, sans-serif';

function makeEarthTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#15547a';
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = '#3b9b6a';
  const blobs: Array<[number, number, number, number]> = [
    [95, 78, 52, 34],
    [138, 165, 30, 44],
    [255, 72, 42, 26],
    [262, 140, 38, 46],
    [345, 78, 72, 38],
    [408, 172, 32, 22]
  ];
  for (const [cx, cy, rx, ry] of blobs) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffb74d';
  ctx.beginPath();
  ctx.ellipse(412, 78, 6, 11, 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8f4f8';
  ctx.fillRect(0, 0, 512, 14);
  ctx.fillRect(0, 242, 512, 14);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeMoonTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#cfd3d8';
  ctx.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 42; i++) {
    const x = ((i * 53 + 19) % 240) + 8;
    const y = ((i * 37 + 13) % 108) + 10;
    const r = 3 + (i % 6) * 2.1;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(95,102,112,0.45)' : 'rgba(155,160,168,0.42)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSaturnRingTexture(isUranus = false): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 512, 0);
  if (isUranus) {
    grad.addColorStop(0.0, 'rgba(158, 232, 245, 0)');
    grad.addColorStop(0.25, 'rgba(158, 232, 245, 0.25)');
    grad.addColorStop(0.55, 'rgba(198, 246, 255, 0.48)');
    grad.addColorStop(0.75, 'rgba(158, 232, 245, 0.18)');
    grad.addColorStop(1.0, 'rgba(158, 232, 245, 0)');
  } else {
    grad.addColorStop(0.0, 'rgba(218, 198, 152, 0)');
    grad.addColorStop(0.12, 'rgba(196, 174, 132, 0.45)');
    grad.addColorStop(0.26, 'rgba(244, 224, 176, 0.92)');
    grad.addColorStop(0.54, 'rgba(232, 206, 150, 0.88)');
    grad.addColorStop(0.61, 'rgba(30, 26, 22, 0.12)'); // Cassini Division
    grad.addColorStop(0.68, 'rgba(222, 198, 148, 0.78)');
    grad.addColorStop(0.90, 'rgba(202, 182, 142, 0.55)');
    grad.addColorStop(1.0, 'rgba(202, 182, 142, 0)');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRoundedLabelSprite(text: string, borderHex = '#67e8f9', bg = 'rgba(11, 23, 42, 0.86)', fontSize = 30): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 420;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(10, 10, 400, 76, 26);
  ctx.fill();
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${fontSize}px ${ROUNDED_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 210, 50);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sp.scale.set(1.35, 0.31, 1);
  return sp;
}

interface PlanetNode {
  info: SolarBodyInfo;
  orbitPivot: THREE.Group;
  tiltGroup: THREE.Group;
  sphereMesh: THREE.Mesh;
  hitboxMesh: THREE.Mesh;
  labelSprite: THREE.Sprite;
  orbitAngleRad: number;
}

interface MoonNode {
  info: SolarMoonInfo;
  orbitPlaneGroup: THREE.Group;
  moonPivot: THREE.Group;
  sphereMesh: THREE.Mesh;
  hitboxMesh: THREE.Mesh;
  orbitRing: THREE.Mesh;
  labelSprite: THREE.Sprite;
  orbitAngleRad: number;
}

export class AstronomySceneManager {
  private container: HTMLElement;
  private callbacks: AstroSceneCallbacks;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;
  private resizeObserver: ResizeObserver;
  private timer = new THREE.Timer();

  // Root groups per AstroViewMode
  private solarSystemGroup = new THREE.Group();
  private koreaSkyGroup = new THREE.Group();
  private earthMoonGroup = new THREE.Group();

  // Solar system 8 planets + Sun + 9 famous moons + Live Orbital Revolution Simulation
  private planetNodes = new Map<SolarBodyId, PlanetNode>();
  private moonNodes = new Map<SolarMoonId, MoonNode>();
  private solarSunPointLight!: THREE.PointLight;
  private solarAmbientLight!: THREE.AmbientLight;
  private activeZoomPlanetId: SolarBodyId | null = null;
  private activeZoomMoonId: SolarMoonId | null = null;
  private trackedWorldPrev = new THREE.Vector3();
  private hasTrackedPrev = false;
  private orbitSimPlaying = true;
  private orbitSimSpeed = 1;
  private simElapsedEarthDays = 0;
  private solarZoomLerpPos = new THREE.Vector3();
  private solarZoomLerpTarget = new THREE.Vector3();
  private isSolarCamTransitioning = false;

  // Korea Night Sky 3D Observatory Dome (37.5°N) + Gyroscope Sensor + WebXR / Stereo VR
  private koreaDome!: KoreaNightSkyDome;
  private koreaTargetLookDir = new THREE.Vector3(0, 0.35, 1);
  private koreaCamTransition = false;
  private koreaFovDeg = 58;
  private koreaConstellationsVisible = true;
  private gyroEnabled = false;
  private gyroHasReading = false;
  private gyroQuat = new THREE.Quaternion();
  private vrMode: 'off' | 'stereo' | 'webxr' = 'off';
  private stereoCam = new THREE.StereoCamera();
  private xrSession: { end: () => Promise<void> } | null = null;
  private orientationListener: ((e: DeviceOrientationEvent) => void) | null = null;

  // Classic Sun-Earth-Moon interactive orrery (earth_moon mode)
  private earthOrbitGroup!: THREE.Group;
  private earthTiltGroup!: THREE.Group;
  private earthSpinMesh!: THREE.Mesh;
  private observerPinGroup!: THREE.Group;
  private moonMesh!: THREE.Mesh;
  private orbitHandleMesh!: THREE.Mesh;
  private sunLight!: THREE.DirectionalLight;
  private midnightSightLine!: THREE.Line;
  private starPoints!: THREE.Points;

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private eclipticPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private dragRole: 'orbit' | 'spin' | 'moon' | null = null;
  private dragStartX = 0;
  private dragStartSpin = 0;
  private pointerDownPos = { x: 0, y: 0 };

  private latestState: AstronomyState | null = null;
  private currentViewMode: AstroViewMode = 'solar_system';
  private paused = false;
  private lowSpec = false;

  constructor(container: HTMLElement, callbacks: AstroSceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050b18);

    const w = Math.max(container.clientWidth, 320);
    const h = Math.max(container.clientHeight, 240);
    this.camera = new THREE.PerspectiveCamera(45, w / h, 0.08, 120);
    this.camera.position.set(0, 6.2, 10.6);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.xr.enabled = true;
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 0.38;
    this.controls.maxDistance = 22.0;
    this.controls.addEventListener('start', () => {
      this.isSolarCamTransitioning = false;
      this.koreaCamTransition = false;
    });
    this.controls.addEventListener('end', () => {
      const spherical = new THREE.Spherical().setFromVector3(this.camera.position);
      this.callbacks.onCameraChange((spherical.theta / DEG + 360) % 360, 90 - spherical.phi / DEG);
    });

    this.timer.connect(document);

    // Ambient space light so night hemispheres & outer planets remain gently legible
    this.solarAmbientLight = new THREE.AmbientLight(0x3a5272, 0.92);
    this.scene.add(this.solarAmbientLight);

    // Deep cosmic background starfield
    const starGeo = new THREE.BufferGeometry();
    const starCount = 1400;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = ((i * 137.508) % 360) * DEG;
      const phi = Math.acos(1 - 2 * ((i + 0.5) / starCount));
      const r = 34 + (i % 7) * 1.2;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starPoints = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xe6f3ff, size: 0.14, sizeAttenuation: true })
    );
    this.scene.add(this.starPoints);

    this.buildSolarSystemMode();
    this.buildKoreaNightSkyMode();
    this.buildEarthMoonOrreryMode();

    this.scene.add(this.solarSystemGroup, this.koreaSkyGroup, this.earthMoonGroup);
    this.applyActiveViewMode('solar_system', true);

    this.bindPointerEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
    this.renderer.setAnimationLoop(() => this.renderFrame());
  }

  // ==================== 1. 3D SOLAR SYSTEM (SUN + 8 PLANETS WITH NANO BANANA TEXTURES) ====================
  private buildSolarSystemMode(): void {
    const texLoader = new THREE.TextureLoader();

    // Central Solar PointLight illuminating all 8 planets realistically
    this.solarSunPointLight = new THREE.PointLight(0xfff4dc, 5.2, 42, 0.35);
    this.solarSunPointLight.position.set(0, 0, 0);
    this.solarSystemGroup.add(this.solarSunPointLight);

    // Soft overhead space fill light for clear classroom inspection of dark sides
    const fill = new THREE.DirectionalLight(0x9ec5ff, 0.55);
    fill.position.set(5, 10, 8);
    this.solarSystemGroup.add(fill);

    // Initial staggered orbital angles so all 8 planets are nicely fanned out on entry!
    const initialAnglesDeg = [0, 28, 115, 205, 310, 48, 152, 244, 332];

    SOLAR_SYSTEM_BODIES.forEach((info, idx) => {
      const orbitPivot = new THREE.Group();
      const startRad = (initialAnglesDeg[idx] ?? idx * 45) * DEG;
      orbitPivot.position.set(
        Math.cos(startRad) * info.orbitRadius,
        0,
        -Math.sin(startRad) * info.orbitRadius
      );
      this.solarSystemGroup.add(orbitPivot);

      // Luminous orbital path ring
      if (info.orbitRadius > 0) {
        const ringGeo = new THREE.RingGeometry(info.orbitRadius - 0.014, info.orbitRadius + 0.014, 128);
        const ringMat = new THREE.MeshBasicMaterial({
          color: info.accentHex,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.34
        });
        const orbitLine = new THREE.Mesh(ringGeo, ringMat);
        orbitLine.rotation.x = -Math.PI / 2;
        this.solarSystemGroup.add(orbitLine);
      }

      const tiltGroup = new THREE.Group();
      tiltGroup.rotation.z = info.axialTiltDeg * DEG;
      orbitPivot.add(tiltGroup);

      const sphereGeo = new THREE.SphereGeometry(info.visualRadius, 64, 48);
      let mat: THREE.Material;
      if (info.id === 'sun') {
        const sunMat = new THREE.MeshBasicMaterial({ color: 0xffd56a });
        texLoader.load(info.textureUrl, (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.wrapS = THREE.RepeatWrapping;
          sunMat.map = tex;
          sunMat.color.setHex(0xffffff);
          sunMat.needsUpdate = true;
        });
        mat = sunMat;

        // Multi-layered additive solar corona glow
        const corona1 = new THREE.Mesh(
          new THREE.SphereGeometry(info.visualRadius * 1.16, 32, 24),
          new THREE.MeshBasicMaterial({
            color: 0xffa726,
            transparent: true,
            opacity: 0.24,
            blending: THREE.AdditiveBlending,
            depthWrite: false
          })
        );
        const corona2 = new THREE.Mesh(
          new THREE.SphereGeometry(info.visualRadius * 1.38, 28, 20),
          new THREE.MeshBasicMaterial({
            color: 0xff6f00,
            transparent: true,
            opacity: 0.11,
            blending: THREE.AdditiveBlending,
            depthWrite: false
          })
        );
        tiltGroup.add(corona1, corona2);
      } else {
        const stdMat = new THREE.MeshStandardMaterial({
          color: info.fallbackColorHex,
          roughness: info.id === 'earth' ? 0.62 : 0.78,
          metalness: 0.04
        });
        texLoader.load(info.textureUrl, (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.wrapS = THREE.RepeatWrapping;
          stdMat.map = tex;
          stdMat.color.setHex(0xffffff);
          stdMat.needsUpdate = true;
        });
        mat = stdMat;
      }

      const sphereMesh = new THREE.Mesh(sphereGeo, mat);
      sphereMesh.userData.planetId = info.id;
      tiltGroup.add(sphereMesh);

      // Saturn & Uranus textured 3D Rings!
      if (info.hasRing && info.ringInnerRatio && info.ringOuterRatio) {
        const innerR = info.visualRadius * info.ringInnerRatio;
        const outerR = info.visualRadius * info.ringOuterRatio;
        const ringGeo = new THREE.RingGeometry(innerR, outerR, 96, 1);
        // Remap radial UVs so 1D gradient texture runs smoothly from innerR to outerR!
        const posAttr = ringGeo.attributes.position as THREE.BufferAttribute;
        const uvAttr = ringGeo.attributes.uv as THREE.BufferAttribute;
        for (let i = 0; i < posAttr.count; i++) {
          const x = posAttr.getX(i);
          const y = posAttr.getY(i);
          const r = Math.hypot(x, y);
          const u = (r - innerR) / Math.max(0.001, outerR - innerR);
          uvAttr.setXY(i, u, 0.5);
        }
        uvAttr.needsUpdate = true;
        const ringMat = new THREE.MeshStandardMaterial({
          map: makeSaturnRingTexture(info.id === 'uranus'),
          transparent: true,
          opacity: info.id === 'uranus' ? 0.58 : 0.92,
          side: THREE.DoubleSide,
          roughness: 0.75,
          depthWrite: false
        });
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.rotation.x = Math.PI / 2;
        tiltGroup.add(ringMesh);
      }

      // Generous invisible click hitbox so even Mercury & Mars are super easy to tap on tablets!
      const hitRadius = Math.max(info.visualRadius * 1.45, 0.34);
      const hitboxMesh = new THREE.Mesh(
        new THREE.SphereGeometry(hitRadius, 14, 10),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitboxMesh.userData.planetId = info.id;
      orbitPivot.add(hitboxMesh);

      // Rounded bold Korean label badge floating gently above planet
      const labelSprite = makeRoundedLabelSprite(
        info.id === 'sun' ? '☀️ 태양' : `${info.orderFromSun}. ${info.nameKo}`,
        info.accentHex,
        'rgba(8, 18, 36, 0.88)',
        32
      );
      labelSprite.position.set(0, info.visualRadius + 0.34, 0);
      labelSprite.scale.set(1.15, 0.27, 1);
      orbitPivot.add(labelSprite);

      this.planetNodes.set(info.id, {
        info,
        orbitPivot,
        tiltGroup,
        sphereMesh,
        hitboxMesh,
        labelSprite,
        orbitAngleRad: startRad
      });
    });

    // Attach 9 Famous Moons orbiting their parent planets in 3D with Nano Banana / NASA textures!
    SOLAR_MOONS.forEach((mInfo, idx) => {
      const parentNode = this.planetNodes.get(mInfo.parentId);
      if (!parentNode) return;

      const orbitPlaneGroup = new THREE.Group();
      orbitPlaneGroup.rotation.x = mInfo.orbitInclinationDeg * DEG;
      orbitPlaneGroup.rotation.z = (mInfo.id === 'triton' ? 22 : (idx % 3) * 4) * DEG;
      parentNode.orbitPivot.add(orbitPlaneGroup);

      // Fine glowing orbital ring around parent planet
      const ringGeo = new THREE.RingGeometry(mInfo.orbitRadius - 0.006, mInfo.orbitRadius + 0.006, 64);
      const ringMat = new THREE.MeshBasicMaterial({
        color: mInfo.accentHex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.28
      });
      const orbitRing = new THREE.Mesh(ringGeo, ringMat);
      orbitRing.rotation.x = -Math.PI / 2;
      orbitPlaneGroup.add(orbitRing);

      const startRad = (idx * 78 + 25) * DEG;
      const moonPivot = new THREE.Group();
      moonPivot.position.set(
        Math.cos(startRad) * mInfo.orbitRadius,
        0,
        -Math.sin(startRad) * mInfo.orbitRadius
      );
      orbitPlaneGroup.add(moonPivot);

      const mMat = new THREE.MeshStandardMaterial({
        color: mInfo.fallbackColorHex,
        roughness: mInfo.id === 'europa' || mInfo.id === 'enceladus' ? 0.35 : 0.84,
        metalness: 0.03
      });
      texLoader.load(mInfo.textureUrl, (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        mMat.map = tex;
        mMat.color.setHex(0xffffff);
        mMat.needsUpdate = true;
      });

      const sphereMesh = new THREE.Mesh(new THREE.SphereGeometry(mInfo.visualRadius, 48, 36), mMat);
      if (mInfo.id === 'phobos') {
        // Phobos has an iconic irregular potato-like silhouette!
        sphereMesh.scale.set(1.22, 0.88, 0.94);
      }
      sphereMesh.userData.moonId = mInfo.id;
      moonPivot.add(sphereMesh);

      const hitR = Math.max(mInfo.visualRadius * 2.1, 0.14);
      const hitboxMesh = new THREE.Mesh(
        new THREE.SphereGeometry(hitR, 12, 10),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitboxMesh.userData.moonId = mInfo.id;
      moonPivot.add(hitboxMesh);

      const labelSprite = makeRoundedLabelSprite(`🛰️ ${mInfo.nameKo}`, mInfo.accentHex, 'rgba(8, 20, 42, 0.90)', 30);
      labelSprite.position.set(0, mInfo.visualRadius + 0.12, 0);
      labelSprite.scale.set(0.46, 0.11, 1);
      labelSprite.visible = false; // Shown cleanly when zoomed near its parent planet!
      moonPivot.add(labelSprite);

      this.moonNodes.set(mInfo.id, {
        info: mInfo,
        orbitPlaneGroup,
        moonPivot,
        sphereMesh,
        hitboxMesh,
        orbitRing,
        labelSprite,
        orbitAngleRad: startRad
      });
    });
  }

  // ==================== 2. 3D KOREA NIGHT SKY OBSERVATORY DOME (37.5°N) ====================
  private buildKoreaNightSkyMode(): void {
    this.koreaDome = new KoreaNightSkyDome();
    this.koreaSkyGroup.add(this.koreaDome.root);
    this.stereoCam.eyeSep = 0.064;
  }

  private rebuildKoreaNightSkyStars(month: number, kstHour: number): void {
    this.koreaDome.syncKoreaTime(month, kstHour);
  }

  triggerShootingStar(): void {
    const az = this.latestState?.koreaLookAzimuth_deg ?? 180;
    this.koreaDome.triggerMeteor(az);
  }

  toggleKoreaConstellations(): boolean {
    this.koreaConstellationsVisible = !this.koreaConstellationsVisible;
    this.koreaDome.setConstellationsVisible(this.koreaConstellationsVisible);
    this.emitSkyVrStatus();
    return this.koreaConstellationsVisible;
  }

  getKoreaSkyVrStatus(): KoreaSkyVrStatus {
    return {
      gyroEnabled: this.gyroEnabled,
      gyroHasReading: this.gyroHasReading,
      vrMode: this.vrMode,
      constellationsVisible: this.koreaConstellationsVisible,
      fovDeg: Math.round(this.koreaFovDeg)
    };
  }

  private emitSkyVrStatus(messageKo?: string): void {
    this.callbacks.onSkyVrStateChanged?.({
      ...this.getKoreaSkyVrStatus(),
      messageKo
    });
  }

  /**
   * Enables/disables mobile DeviceOrientation (Gyroscope + Compass) 360° VR look-around!
   * Facing North -> shows North & Polaris (37.5°); South -> South sky; Tilting up -> Zenith Milky Way!
   */
  async toggleGyroSensor(): Promise<KoreaSkyVrStatus> {
    if (this.gyroEnabled) {
      this.disableGyroSensor();
      this.emitSkyVrStatus('📱 자이로 센서 시점을 껐어요 (마우스·터치 드래그 조작)');
      return this.getKoreaSkyVrStatus();
    }

    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      this.emitSkyVrStatus('⚠️ 이 기기에서는 자이로 센서를 지원하지 않아 드래그로 360° 관찰할 수 있어요.');
      return this.getKoreaSkyVrStatus();
    }

    try {
      const devOri = window.DeviceOrientationEvent as unknown as {
        requestPermission?: () => Promise<'granted' | 'denied'>;
      };
      if (typeof devOri.requestPermission === 'function') {
        const res = await devOri.requestPermission();
        if (res !== 'granted') {
          this.emitSkyVrStatus('⚠️ 센서 권한이 거부되었습니다. 브라우저 설정에서 동작 센서를 허용해 주세요.');
          return this.getKoreaSkyVrStatus();
        }
      }
    } catch {
      // Non-iOS browsers do not require requestPermission
    }

    this.gyroEnabled = true;
    this.gyroHasReading = false;
    this.koreaCamTransition = false;
    this.controls.enabled = false;

    const zee = new THREE.Vector3(0, 0, 1);
    const euler = new THREE.Euler();
    const q0 = new THREE.Quaternion();
    const q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)); // -PI/2 around X

    this.orientationListener = (ev: DeviceOrientationEvent) => {
      if (ev.alpha === null && ev.beta === null && ev.gamma === null) return;
      this.gyroHasReading = true;
      const webkitHeading = (ev as unknown as { webkitCompassHeading?: number }).webkitCompassHeading;
      // Align alpha with true compass heading where 0° = North (-Z in Three.js)
      const alphaDeg = typeof webkitHeading === 'number' ? (360 - webkitHeading) % 360 : (ev.alpha ?? 0);
      const alpha = alphaDeg * DEG;
      const beta = (ev.beta ?? 90) * DEG;
      const gamma = (ev.gamma ?? 0) * DEG;
      const screenOrientDeg =
        typeof screen !== 'undefined' && screen.orientation
          ? screen.orientation.angle
          : ((window as unknown as { orientation?: number }).orientation ?? 0);
      const orient = screenOrientDeg * DEG;

      euler.set(beta, alpha, -gamma, 'YXZ');
      this.gyroQuat.setFromEuler(euler);
      this.gyroQuat.multiply(q1);
      this.gyroQuat.multiply(q0.setFromAxisAngle(zee, -orient));
    };

    window.addEventListener('deviceorientation', this.orientationListener, true);
    this.emitSkyVrStatus('📱 자이로 센서 VR 시점 ON! 패드나 스마트폰을 북·남·하늘 위로 움직여 보세요!');
    return this.getKoreaSkyVrStatus();
  }

  private disableGyroSensor(): void {
    this.gyroEnabled = false;
    this.gyroHasReading = false;
    if (this.orientationListener && typeof window !== 'undefined') {
      window.removeEventListener('deviceorientation', this.orientationListener, true);
      this.orientationListener = null;
    }
    this.controls.enabled = true;
  }

  /**
   * Enters Real VR Mode:
   * - Uses WebXR `immersive-vr` automatically when a VR headset is available
   * - Falls back seamlessly to Stereoscopic Dual-Eye Split-Screen VR (Cardboard / Mobile VR Goggles)
   *   so EVERY mobile device, tablet, and desktop can experience true stereoscopic VR!
   */
  async toggleVrMode(): Promise<KoreaSkyVrStatus> {
    if (this.vrMode !== 'off') {
      await this.exitVrMode();
      return this.getKoreaSkyVrStatus();
    }

    // Ensure camera is inside the Korea Night Sky dome if entering VR from another mode
    if (this.currentViewMode === 'korea_sky') {
      this.camera.position.set(0, 1.35, 0);
    }

    // 1. Try native WebXR immersive-vr first
    const navXr = (navigator as unknown as {
      xr?: {
        isSessionSupported: (mode: string) => Promise<boolean>;
        requestSession: (mode: string, opts?: Record<string, unknown>) => Promise<{
          end: () => Promise<void>;
          addEventListener: (ev: string, cb: () => void) => void;
        }>;
      };
    }).xr;

    if (navXr) {
      try {
        const supported = await navXr.isSessionSupported('immersive-vr');
        if (supported) {
          const session = await navXr.requestSession('immersive-vr', {
            optionalFeatures: ['local-floor', 'bounded-floor']
          });
          this.xrSession = session;
          this.vrMode = 'webxr';
          session.addEventListener('end', () => {
            this.xrSession = null;
            this.vrMode = 'off';
            this.emitSkyVrStatus('🥽 WebXR VR 모드를 종료했어요.');
          });
          await this.renderer.xr.setSession(session as unknown as XRSession);
          this.emitSkyVrStatus('🥽 WebXR 헤드셋 VR 모드가 시작되었습니다!');
          return this.getKoreaSkyVrStatus();
        }
      } catch {
        // Gracefully fall back to Stereoscopic Split-Screen VR below
      }
    }

    // 2. Universal Stereoscopic Dual-Eye Split-Screen VR Mode (works on phones, tablets & desktop!)
    this.vrMode = 'stereo';
    // Emit immediately BEFORE optional fullscreen request so VR divider & exit button appear on the very same frame!
    this.emitSkyVrStatus('🥽 입체 분할 VR 모드 ON! 카드보드/VR 고글에 끼우거나 360° 둘러보세요 (ESC 종료)');
    if (!this.gyroEnabled && typeof window !== 'undefined' && 'ontouchstart' in window) {
      void this.toggleGyroSensor();
    }
    try {
      if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
        void document.documentElement.requestFullscreen().catch(() => {});
      }
    } catch {
      // ignore if fullscreen blocked in embedded preview
    }
    return this.getKoreaSkyVrStatus();
  }

  async exitVrMode(): Promise<void> {
    if (this.xrSession) {
      try {
        await this.xrSession.end();
      } catch {
        // ignore
      }
      this.xrSession = null;
    }
    this.vrMode = 'off';
    this.renderer.setScissorTest(false);
    const w = Math.max(this.container.clientWidth, 320);
    const h = Math.max(this.container.clientHeight, 240);
    this.renderer.setViewport(0, 0, w, h);
    if (typeof document !== 'undefined' && document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // ignore
      }
    }
    this.emitSkyVrStatus('🥽 VR 모드를 종료했어요.');
  }

  // ==================== 3. CLASSIC SUN-EARTH-MOON ORRERY (EARTH_MOON MODE) ====================
  private buildEarthMoonOrreryMode(): void {
    const texLoader = new THREE.TextureLoader();

    // Parallel sunlight directional light (aligned from Sun to Earth each update)
    this.sunLight = new THREE.DirectionalLight(0xfff6dc, 2.8);
    this.earthMoonGroup.add(this.sunLight);
    this.earthMoonGroup.add(this.sunLight.target);

    const sunMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.46, 32, 24),
      new THREE.MeshBasicMaterial({ color: 0xffd56a })
    );
    texLoader.load('/textures/planets/sun.jpg', (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      (sunMesh.material as THREE.MeshBasicMaterial).map = tex;
      (sunMesh.material as THREE.MeshBasicMaterial).color.setHex(0xffffff);
      (sunMesh.material as THREE.MeshBasicMaterial).needsUpdate = true;
    });
    this.earthMoonGroup.add(sunMesh);

    const corona = new THREE.Mesh(
      new THREE.SphereGeometry(0.56, 24, 18),
      new THREE.MeshBasicMaterial({ color: 0xffa726, transparent: true, opacity: 0.22 })
    );
    this.earthMoonGroup.add(corona);

    const loader = new GLTFLoader();
    loader.load(
      '/models/orrery-base.glb',
      (gltf) => {
        const model = gltf.scene;
        model.position.set(0, -0.82, 0);
        this.earthMoonGroup.add(model);
      },
      undefined,
      () => {}
    );

    const orbitRing = new THREE.Mesh(
      new THREE.TorusGeometry(ORBIT_RADIUS, 0.014, 12, 96),
      new THREE.MeshBasicMaterial({ color: 0x4fc3f7, transparent: true, opacity: 0.55 })
    );
    orbitRing.rotation.x = Math.PI / 2;
    this.earthMoonGroup.add(orbitRing);

    const seasons: Array<{ deg: number; label: string; color: string }> = [
      { deg: 0, label: '🌸 봄 밤: 사자자리', color: '#ffd54f' },
      { deg: 90, label: '🌊 여름 밤: 백조·전갈', color: '#80deea' },
      { deg: 180, label: '🍁 가을 밤: 페가수스', color: '#ffab91' },
      { deg: 270, label: '❄️ 겨울 밤: 오리온자리', color: '#b39ddb' }
    ];
    for (const s of seasons) {
      const ang = s.deg * DEG;
      const sp = makeRoundedLabelSprite(s.label, s.color, 'rgba(10, 22, 42, 0.88)', 28);
      sp.position.set(4.55 * Math.cos(ang), 0.35, -4.55 * Math.sin(ang));
      sp.scale.set(1.65, 0.38, 1);
      this.earthMoonGroup.add(sp);
    }

    const polaris = makeRoundedLabelSprite('⭐ 북극성 방향 (자전축 고정)', '#fff59d', 'rgba(10, 22, 42, 0.88)', 26);
    polaris.position.set(0, 2.7, 0);
    polaris.scale.set(1.85, 0.42, 1);
    this.earthMoonGroup.add(polaris);

    this.earthOrbitGroup = new THREE.Group();
    this.earthMoonGroup.add(this.earthOrbitGroup);

    this.orbitHandleMesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.025, 12, 36),
      new THREE.MeshStandardMaterial({ color: 0x00e5ff, emissive: 0x006064, roughness: 0.3 })
    );
    this.orbitHandleMesh.rotation.x = Math.PI / 2;
    this.orbitHandleMesh.position.y = -0.34;
    this.orbitHandleMesh.userData.dragRole = 'orbit';
    this.earthOrbitGroup.add(this.orbitHandleMesh);

    this.earthTiltGroup = new THREE.Group();
    this.earthOrbitGroup.add(this.earthTiltGroup);

    const axisRod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, EARTH_RADIUS * 3.1, 12),
      new THREE.MeshStandardMaterial({ color: 0xffeb3b, emissive: 0x5d4037, metalness: 0.6, roughness: 0.3 })
    );
    this.earthTiltGroup.add(axisRod);

    const northTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.032, 0.08, 12),
      new THREE.MeshBasicMaterial({ color: 0xff5252 })
    );
    northTip.position.y = EARTH_RADIUS * 1.62;
    this.earthTiltGroup.add(northTip);

    const earthMat = new THREE.MeshStandardMaterial({ map: makeEarthTexture(), roughness: 0.72, metalness: 0.05 });
    texLoader.load('/textures/earth-albedo.jpg', (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      earthMat.map = tex;
      earthMat.needsUpdate = true;
    });
    this.earthSpinMesh = new THREE.Mesh(new THREE.SphereGeometry(EARTH_RADIUS, 40, 28), earthMat);
    this.earthSpinMesh.userData.dragRole = 'spin';
    this.earthTiltGroup.add(this.earthSpinMesh);

    this.observerPinGroup = new THREE.Group();
    const pinHead = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xff7043 })
    );
    pinHead.position.y = 0.055;
    const pinStem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.008, 0.06, 8),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    pinStem.position.y = 0.03;
    this.observerPinGroup.add(pinStem, pinHead);
    this.earthSpinMesh.add(this.observerPinGroup);

    const moonRing = new THREE.Mesh(
      new THREE.TorusGeometry(MOON_ORBIT_RADIUS, 0.008, 10, 64),
      new THREE.MeshBasicMaterial({ color: 0xb0bec5, transparent: true, opacity: 0.55 })
    );
    moonRing.rotation.x = Math.PI / 2;
    this.earthOrbitGroup.add(moonRing);

    const moonMat = new THREE.MeshStandardMaterial({ map: makeMoonTexture(), roughness: 0.9, metalness: 0.0 });
    texLoader.load('/textures/moon-surface.jpg', (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      moonMat.map = tex;
      moonMat.needsUpdate = true;
    });
    this.moonMesh = new THREE.Mesh(new THREE.SphereGeometry(0.11, 28, 20), moonMat);
    this.moonMesh.userData.dragRole = 'moon';
    this.earthOrbitGroup.add(this.moonMesh);

    const sightGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(1.4, 0, 0)
    ]);
    this.midnightSightLine = new THREE.Line(
      sightGeo,
      new THREE.LineBasicMaterial({ color: 0xce93d8, transparent: true, opacity: 0.75 })
    );
    this.earthMoonGroup.add(this.midnightSightLine);
  }

  private applyActiveViewMode(mode: AstroViewMode, forceCameraReset = false): void {
    const changed = this.currentViewMode !== mode || forceCameraReset;
    this.currentViewMode = mode;

    this.solarSystemGroup.visible = mode === 'solar_system';
    this.koreaSkyGroup.visible = mode === 'korea_sky';
    this.earthMoonGroup.visible = mode === 'earth_moon';
    this.starPoints.visible = !this.lowSpec && mode !== 'korea_sky';

    if (!changed) return;

    this.isSolarCamTransitioning = false;
    this.koreaCamTransition = false;

    if (mode === 'solar_system') {
      if (this.gyroEnabled) this.disableGyroSensor();
      this.camera.fov = 45;
      this.camera.updateProjectionMatrix();
      this.controls.enableZoom = true;
      this.controls.minDistance = 0.35;
      this.controls.maxDistance = 24.0;
      this.camera.position.set(0, 6.2, 10.6);
      this.controls.target.set(0, 0, 0);
      this.controls.update();
    } else if (mode === 'korea_sky') {
      this.koreaFovDeg = 58;
      this.camera.fov = this.koreaFovDeg;
      this.camera.updateProjectionMatrix();
      // Stand right above the calm mirror lake; OrbitControls rotates 360° smoothly while wheel adjusts telescope FOV zoom!
      this.controls.enableZoom = false;
      this.controls.minDistance = 0.1;
      this.controls.maxDistance = 0.1;
      const azRad = (this.latestState?.koreaLookAzimuth_deg ?? 180) * DEG;
      this.controls.target.set(0, 1.45, 0);
      this.camera.position.set(-Math.sin(azRad) * 0.1, 1.43, Math.cos(azRad) * 0.1);
      this.controls.update();
    } else {
      if (this.gyroEnabled) this.disableGyroSensor();
      this.camera.fov = 45;
      this.camera.updateProjectionMatrix();
      this.controls.enableZoom = true;
      this.controls.minDistance = 1.6;
      this.controls.maxDistance = 11.5;
      this.camera.position.set(0.3, 3.2, 4.9);
      this.controls.target.set(0, 0, 0);
      this.controls.update();
    }
  }

  getOrbitSimElapsedDays(): number {
    return this.simElapsedEarthDays;
  }

  private getTrackedObjectWorldPos(out: THREE.Vector3): boolean {
    if (this.activeZoomMoonId) {
      const mNode = this.moonNodes.get(this.activeZoomMoonId);
      if (mNode) {
        mNode.moonPivot.getWorldPosition(out);
        return true;
      }
    }
    if (this.activeZoomPlanetId) {
      const pNode = this.planetNodes.get(this.activeZoomPlanetId);
      if (pNode) {
        pNode.orbitPivot.getWorldPosition(out);
        return true;
      }
    }
    return false;
  }

  focusPlanet(planetId: SolarBodyId | null): void {
    this.activeZoomPlanetId = planetId;
    this.activeZoomMoonId = null;
    this.hasTrackedPrev = false;
    if (!planetId) {
      this.solarZoomLerpTarget.set(0, 0, 0);
      this.solarZoomLerpPos.set(0, 6.2, 10.6);
      this.isSolarCamTransitioning = true;
      return;
    }
    const node = this.planetNodes.get(planetId);
    if (!node) return;
    const p = new THREE.Vector3();
    node.orbitPivot.getWorldPosition(p);
    const hasMoons = getMoonsForPlanet(planetId).length > 0;
    const dist = Math.max(node.info.visualRadius * (node.info.hasRing ? 4.8 : hasMoons ? 4.5 : 3.4), 0.88);
    this.solarZoomLerpTarget.copy(p);
    this.solarZoomLerpPos.set(p.x + dist * 0.62, p.y + dist * 0.44, p.z + dist * 0.92);
    this.trackedWorldPrev.copy(p);
    this.hasTrackedPrev = true;
    this.isSolarCamTransitioning = true;
  }

  focusMoon(moonId: SolarMoonId | null): void {
    this.activeZoomMoonId = moonId;
    this.hasTrackedPrev = false;
    if (!moonId) {
      if (this.activeZoomPlanetId) this.focusPlanet(this.activeZoomPlanetId);
      return;
    }
    const mNode = this.moonNodes.get(moonId);
    if (!mNode) return;
    this.activeZoomPlanetId = mNode.info.parentId;
    const wp = new THREE.Vector3();
    mNode.moonPivot.getWorldPosition(wp);
    const dist = Math.max(mNode.info.visualRadius * 4.4, 0.32);
    this.solarZoomLerpTarget.copy(wp);
    this.solarZoomLerpPos.set(wp.x + dist * 0.62, wp.y + dist * 0.36, wp.z + dist * 0.88);
    this.trackedWorldPrev.copy(wp);
    this.hasTrackedPrev = true;
    this.isSolarCamTransitioning = true;
  }

  lookAtKoreaDirection(azimuthDeg: number): void {
    const azRad = azimuthDeg * DEG;
    // OrbitControls orbits camera around target (0, 1.45, 0) at r=0.1; placing camera opposite desired look direction looks straight at azRad & slightly upward (so BOTH lake reflection AND sky constellations frame cleanly!)
    this.controls.target.set(0, 1.45, 0);
    this.koreaTargetLookDir.set(-Math.sin(azRad) * 0.1, 1.425, Math.cos(azRad) * 0.1);
    this.koreaCamTransition = true;
  }

  setGraphicsQuality(quality: GraphicsQuality): void {
    const low = quality === 'low';
    this.lowSpec = low;
    this.renderer.setPixelRatio(
      quality === 'high' ? Math.min(window.devicePixelRatio, 2) : quality === 'standard' ? Math.min(window.devicePixelRatio, 1.5) : 1
    );
    this.renderer.toneMappingExposure = quality === 'high' ? 1.18 : 1.05;
    this.starPoints.visible = !low && this.currentViewMode !== 'korea_sky';
  }

  setLowSpec(enabled: boolean): void {
    this.setGraphicsQuality(enabled ? 'low' : 'standard');
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  applySettings(settings: AppSettings): void {
    this.controls.rotateSpeed = 0.85 * settings.cameraSensitivity;
    this.controls.zoomSpeed = 0.95 * settings.cameraSensitivity;
    this.starPoints.visible = settings.particlesEnabled && !this.lowSpec && this.currentViewMode !== 'korea_sky';
  }

  resetCamera(): void {
    this.activeZoomPlanetId = null;
    this.applyActiveViewMode(this.currentViewMode, true);
  }

  focusEarth(): void {
    if (this.currentViewMode === 'solar_system') {
      this.focusPlanet('earth');
      return;
    }
    const p = this.earthOrbitGroup.position;
    this.controls.target.copy(p);
    this.camera.position.set(p.x + 1.15, p.y + 0.85, p.z + 1.35);
    this.controls.update();
  }

  syncState(state: AstronomyState): void {
    const prevMode = this.latestState?.astroViewMode;
    const prevPlanet = this.latestState?.selectedPlanetId;
    const prevMoon = this.latestState?.selectedMoonId;
    const prevAz = this.latestState?.koreaLookAzimuth_deg;
    this.latestState = state;
    this.orbitSimPlaying = state.orbitSimPlaying;
    this.orbitSimSpeed = state.orbitSimSpeed;

    this.applyActiveViewMode(state.astroViewMode, prevMode !== state.astroViewMode);

    if (state.astroViewMode === 'solar_system') {
      if (state.selectedMoonId !== prevMoon && state.selectedMoonId) {
        this.focusMoon(state.selectedMoonId);
      } else if (state.selectedPlanetId !== prevPlanet || (prevMoon && !state.selectedMoonId)) {
        this.focusPlanet(state.selectedPlanetId);
      }
    }

    if (state.astroViewMode === 'korea_sky') {
      this.rebuildKoreaNightSkyStars(state.koreaMonth, state.koreaHour_kst);
      if (prevAz !== undefined && Math.abs(prevAz - state.koreaLookAzimuth_deg) > 0.5) {
        this.lookAtKoreaDirection(state.koreaLookAzimuth_deg);
      }
    }

    // Always keep Earth-Moon Orrery math synchronized
    const orbitRad = state.orbitAngle_deg * DEG;
    const tiltRad = state.axialTilt_deg * DEG;
    const latRad = state.observerLat_deg * DEG;
    const spinRad = state.spinAngle_deg * DEG;
    const moonRad = state.moonAngle_deg * DEG;

    const ex = ORBIT_RADIUS * Math.cos(orbitRad);
    const ez = -ORBIT_RADIUS * Math.sin(orbitRad);
    this.earthOrbitGroup.position.set(ex, 0, ez);
    this.earthTiltGroup.rotation.set(tiltRad, 0, 0);

    const sunBearingFromEarth = Math.atan2(-ez, -ex);
    this.earthSpinMesh.rotation.set(0, -sunBearingFromEarth + spinRad, 0);

    const pinX = EARTH_RADIUS * Math.cos(latRad);
    const pinY = EARTH_RADIUS * Math.sin(latRad);
    this.observerPinGroup.position.set(pinX, pinY, 0);
    this.observerPinGroup.rotation.set(0, 0, latRad - Math.PI / 2);

    this.sunLight.position.set(-ex * 2, 0, -ez * 2);
    this.sunLight.target.position.set(ex, 0, ez);
    this.sunLight.target.updateMatrixWorld();

    const moonWorldDir = sunBearingFromEarth - moonRad;
    this.moonMesh.position.set(
      MOON_ORBIT_RADIUS * Math.cos(moonWorldDir),
      0.04,
      MOON_ORBIT_RADIUS * Math.sin(moonWorldDir)
    );

    const dirX = Math.cos(orbitRad);
    const dirZ = -Math.sin(orbitRad);
    const pts = [
      new THREE.Vector3(ex + dirX * 0.35, 0, ez + dirZ * 0.35),
      new THREE.Vector3(ex + dirX * 1.9, 0.15, ez + dirZ * 1.9)
    ];
    this.midnightSightLine.geometry.setFromPoints(pts);
  }

  private updatePointer(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private bindPointerEvents(): void {
    const dom = this.renderer.domElement;

    dom.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      this.updatePointer(e);
      this.raycaster.setFromCamera(this.pointer, this.camera);

      if (this.currentViewMode === 'earth_moon') {
        const targets = [this.earthSpinMesh, this.orbitHandleMesh, this.moonMesh];
        const hits = this.raycaster.intersectObjects(targets, false);
        if (hits.length > 0) {
          const role = hits[0].object.userData.dragRole as 'orbit' | 'spin' | 'moon';
          this.dragRole = role;
          this.dragStartX = e.clientX;
          this.dragStartSpin = this.latestState?.spinAngle_deg ?? 0;
          this.controls.enabled = false;
          dom.setPointerCapture(e.pointerId);
        }
      }
    });

    dom.addEventListener('pointermove', (e) => {
      if (!this.dragRole || !this.latestState) return;
      this.updatePointer(e);

      if (this.dragRole === 'spin') {
        const deltaDeg = ((e.clientX - this.dragStartX) / Math.max(dom.clientWidth, 300)) * 360;
        this.callbacks.onDragSpin(this.dragStartSpin + deltaDeg);
        return;
      }

      this.raycaster.setFromCamera(this.pointer, this.camera);
      const pt = new THREE.Vector3();
      if (!this.raycaster.ray.intersectPlane(this.eclipticPlane, pt)) return;

      if (this.dragRole === 'orbit') {
        const ang = (Math.atan2(-pt.z, pt.x) / DEG + 360) % 360;
        this.callbacks.onDragOrbit(ang);
      } else if (this.dragRole === 'moon') {
        const ex = this.earthOrbitGroup.position.x;
        const ez = this.earthOrbitGroup.position.z;
        const sunBearing = Math.atan2(-ez, -ex);
        const moonBearing = Math.atan2(pt.z - ez, pt.x - ex);
        const phaseDeg = ((((sunBearing - moonBearing) / DEG) % 360) + 360) % 360;
        this.callbacks.onDragMoon(phaseDeg);
      }
    });

    const stopDrag = (e: PointerEvent) => {
      if (this.dragRole) {
        this.dragRole = null;
        this.controls.enabled = true;
        try {
          dom.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        return;
      }

      // Click-to-Zoom Planet OR Moon inspection in Solar System mode!
      if (this.currentViewMode === 'solar_system') {
        const moveDist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
        if (moveDist < 8) {
          this.updatePointer(e);
          this.raycaster.setFromCamera(this.pointer, this.camera);

          // Check moons first when zoomed into a planet so clicking an orbiting moon is effortless!
          if (this.activeZoomPlanetId) {
            const moonTargets: THREE.Object3D[] = [];
            for (const mn of this.moonNodes.values()) {
              if (mn.info.parentId === this.activeZoomPlanetId) {
                moonTargets.push(mn.sphereMesh, mn.hitboxMesh);
              }
            }
            const mHits = this.raycaster.intersectObjects(moonTargets, false);
            if (mHits.length > 0) {
              const mid = mHits[0].object.userData.moonId as SolarMoonId | undefined;
              if (mid) {
                this.focusMoon(mid);
                this.callbacks.onSelectMoon?.(mid);
                return;
              }
            }
          }

          const hitTargets: THREE.Object3D[] = [];
          for (const node of this.planetNodes.values()) {
            hitTargets.push(node.sphereMesh, node.hitboxMesh);
          }
          const hits = this.raycaster.intersectObjects(hitTargets, false);
          if (hits.length > 0) {
            const pid = hits[0].object.userData.planetId as SolarBodyId | undefined;
            if (pid) {
              this.focusPlanet(pid);
              this.callbacks.onSelectPlanet?.(pid);
            }
          }
        }
      }
    };
    dom.addEventListener('pointerup', stopDrag);
    dom.addEventListener('pointercancel', stopDrag);

    // Smooth optical telescope wheel zoom (FOV 22°..78°) inside the 360° Korea Night Sky dome!
    dom.addEventListener(
      'wheel',
      (e) => {
        if (this.currentViewMode !== 'korea_sky') return;
        e.preventDefault();
        this.koreaFovDeg = THREE.MathUtils.clamp(this.koreaFovDeg + e.deltaY * 0.04, 22, 78);
        this.camera.fov = this.koreaFovDeg;
        this.camera.updateProjectionMatrix();
        this.emitSkyVrStatus();
      },
      { passive: false }
    );
  }

  private renderFrame(): void {
    this.timer.update();
    if (this.paused) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    const dt = Math.min(0.05, this.timer.getDelta());
    const elapsed = this.timer.getElapsed();

    if (this.currentViewMode === 'solar_system') {
      const simFactor = this.orbitSimPlaying ? this.orbitSimSpeed : 0;

      // 1. Advance planets along their orbits + spin on their axes
      for (const node of this.planetNodes.values()) {
        node.sphereMesh.rotation.y += node.info.rotationSpeed * dt * (this.orbitSimPlaying ? 0.55 * Math.min(3, this.orbitSimSpeed) : 0.25);
        if (node.info.orbitRadius > 0 && simFactor > 0) {
          const dAng = node.info.orbitSpeed * dt * 0.42 * simFactor;
          node.orbitAngleRad += dAng;
          if (node.info.id === 'earth') {
            this.simElapsedEarthDays += (dAng / (Math.PI * 2)) * 365.25;
          }
          node.orbitPivot.position.set(
            Math.cos(node.orbitAngleRad) * node.info.orbitRadius,
            0,
            -Math.sin(node.orbitAngleRad) * node.info.orbitRadius
          );
        }
        node.labelSprite.visible = node.info.id !== this.activeZoomPlanetId && !this.activeZoomMoonId;
      }

      // 2. Advance all 9 famous moons around their parent planets (including Triton's retrograde orbit!)
      for (const mNode of this.moonNodes.values()) {
        mNode.sphereMesh.rotation.y += 0.45 * dt;
        if (simFactor > 0) {
          mNode.orbitAngleRad += mNode.info.orbitSpeed * dt * 0.65 * simFactor;
          mNode.moonPivot.position.set(
            Math.cos(mNode.orbitAngleRad) * mNode.info.orbitRadius,
            0,
            -Math.sin(mNode.orbitAngleRad) * mNode.info.orbitRadius
          );
        }
        const isParentFocused = this.activeZoomPlanetId === mNode.info.parentId;
        mNode.labelSprite.visible = isParentFocused && this.activeZoomMoonId !== mNode.info.id;
        (mNode.orbitRing.material as THREE.MeshBasicMaterial).opacity = isParentFocused ? 0.62 : 0.16;
      }

      // 3. Smooth cinema camera tracking: keeps camera locked smoothly on moving planet/moon during orbital simulation!
      const curTracked = new THREE.Vector3();
      if (this.getTrackedObjectWorldPos(curTracked)) {
        if (this.hasTrackedPrev) {
          const delta = curTracked.clone().sub(this.trackedWorldPrev);
          if (delta.lengthSq() > 1e-10) {
            this.camera.position.add(delta);
            this.controls.target.add(delta);
            this.solarZoomLerpPos.add(delta);
            this.solarZoomLerpTarget.add(delta);
          }
        }
        this.trackedWorldPrev.copy(curTracked);
        this.hasTrackedPrev = true;
      }

      if (this.isSolarCamTransitioning) {
        const k = Math.min(1, dt * 6.5);
        this.camera.position.lerp(this.solarZoomLerpPos, k);
        this.controls.target.lerp(this.solarZoomLerpTarget, k);
        if (
          this.camera.position.distanceTo(this.solarZoomLerpPos) < 0.03 &&
          this.controls.target.distanceTo(this.solarZoomLerpTarget) < 0.03
        ) {
          this.isSolarCamTransitioning = false;
        }
      }
    } else if (this.currentViewMode === 'korea_sky') {
      this.koreaDome.update(dt, elapsed);
      if (this.gyroEnabled && this.gyroHasReading) {
        this.camera.position.set(0, 1.45, 0);
        this.camera.quaternion.slerp(this.gyroQuat, Math.min(1, dt * 12));
      } else if (this.koreaCamTransition) {
        const k = Math.min(1, dt * 6.5);
        this.camera.position.lerp(this.koreaTargetLookDir, k);
        if (this.camera.position.distanceTo(this.koreaTargetLookDir) < 0.004) {
          this.koreaCamTransition = false;
        }
      }
    }

    if (!this.gyroEnabled || !this.gyroHasReading) {
      this.controls.update();
    }

    // Stereoscopic Dual-Eye Split-Screen VR rendering (Cardboard / Mobile VR Goggles)
    if (this.vrMode === 'stereo' && !this.renderer.xr.isPresenting) {
      const size = new THREE.Vector2();
      this.renderer.getSize(size);
      const halfW = Math.floor(size.x / 2);
      const h = Math.floor(size.y);
      this.camera.updateMatrixWorld();
      this.stereoCam.update(this.camera);

      this.renderer.setScissorTest(true);
      this.renderer.setScissor(0, 0, halfW, h);
      this.renderer.setViewport(0, 0, halfW, h);
      this.renderer.render(this.scene, this.stereoCam.cameraL);

      this.renderer.setScissor(halfW, 0, size.x - halfW, h);
      this.renderer.setViewport(halfW, 0, size.x - halfW, h);
      this.renderer.render(this.scene, this.stereoCam.cameraR);

      this.renderer.setScissorTest(false);
    } else {
      this.renderer.render(this.scene, this.camera);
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
    this.disableGyroSensor();
    void this.exitVrMode();
    this.renderer.setAnimationLoop(null);
    this.koreaDome?.dispose();
    this.timer.dispose();
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

// ==================== UNIFIED HIGH-DPI PROFESSIONAL OBSERVATORY CANVAS ====================

function drawCanvasPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  borderColor: string,
  bgTop = 'rgba(13, 27, 48, 0.96)',
  bgBot = 'rgba(8, 17, 34, 0.98)'
): void {
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, bgTop);
  grad.addColorStop(1, bgBot);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 18);
  ctx.fill();
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxW: number,
  lineH: number,
  maxLines = 3
): number {
  const chars = [...text];
  let idx = 0;
  let lineNum = 0;
  while (idx < chars.length && lineNum < maxLines) {
    let line = '';
    const isLast = lineNum === maxLines - 1;
    while (idx < chars.length) {
      const next = line + chars[idx];
      if (ctx.measureText(next).width > maxW && line.length > 0) {
        if (isLast) {
          while (ctx.measureText(`${line}…`).width > maxW && line.length > 1) {
            line = line.slice(0, -1);
          }
          line = `${line}…`;
        }
        break;
      }
      line = next;
      idx += 1;
    }
    ctx.fillText(line, x, y + lineNum * lineH);
    lineNum += 1;
  }
  return lineNum;
}

/**
 * Unified High-DPI Professional Observatory Dashboard Canvas.
 * Replaces fragmented HTML boxes & tiny 11px canvases with ONE crisp,
 * canvas-partitioned dark observatory dashboard using large bold rounded Korean typography!
 */
export function drawUnifiedObservatoryCanvas(
  canvas: HTMLCanvasElement | null,
  state: AstronomyState,
  elapsedEarthDays = 0
): AstronomyMetrics {
  const m = computeAstronomyMetrics(state);
  if (!canvas) return m;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssW = Math.max(canvas.clientWidth || 960, 640);
  const cssH = Math.max(canvas.clientHeight || 206, 188);
  const targetW = Math.round(cssW * dpr);
  const targetH = Math.round(cssH * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const ctx = canvas.getContext('2d')!;
  ctx.save();
  ctx.scale(dpr, dpr);

  // Deep space observatory dashboard backdrop
  const bg = ctx.createLinearGradient(0, 0, cssW, cssH);
  bg.addColorStop(0, '#071122');
  bg.addColorStop(0.5, '#0b1930');
  bg.addColorStop(1, '#081326');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, cssW, cssH);

  const pad = 12;
  const gap = 12;
  const innerH = cssH - pad * 2;

  if (state.astroViewMode === 'solar_system') {
    const p1W = Math.round((cssW - pad * 2 - gap * 2) * 0.48);
    const p2W = Math.round((cssW - pad * 2 - gap * 2) * 0.26);
    const p3W = cssW - pad * 2 - gap * 2 - p1W - p2W;

    const selMoon = state.selectedMoonId ? SOLAR_MOON_BY_ID[state.selectedMoonId] : null;
    const selBody = state.selectedPlanetId ? SOLAR_BODY_BY_ID[state.selectedPlanetId] : null;

    // Zone 1: Elementary Curriculum Planet OR Moon Inspector Card
    drawCanvasPanel(ctx, pad, pad, p1W, innerH, selMoon ? selMoon.accentHex : selBody ? selBody.accentHex : '#38bdf8');
    if (selMoon) {
      ctx.fillStyle = selMoon.accentHex;
      ctx.font = `700 20px ${ROUNDED_FONT}`;
      ctx.fillText(`🛰️ ${selMoon.parentNameKo}의 위성 · ${selMoon.nameKo} (${selMoon.nameEn})`, pad + 16, pad + 30);

      ctx.fillStyle = '#93c5fd';
      ctx.font = `700 13px ${BODY_FONT}`;
      ctx.fillText(
        `${selMoon.curriculumGradeKo}  |  공전 주기 ${selMoon.orbitPeriodKo}  |  지구 지름의 ${selMoon.relativeDiameterEarth}배`,
        pad + 16,
        pad + 52
      );

      ctx.fillStyle = '#f8fafc';
      ctx.font = `700 15px ${BODY_FONT}`;
      drawWrappedText(ctx, selMoon.summaryKo, pad + 16, pad + 76, p1W - 32, 21, 2);

      ctx.fillStyle = '#fde68a';
      ctx.font = `700 14px ${BODY_FONT}`;
      drawWrappedText(ctx, `★ 핵심: ${selMoon.keyFactsKo[0]}`, pad + 16, pad + 124, p1W - 32, 19, 2);

      ctx.fillStyle = '#67e8f9';
      ctx.font = `700 14px ${ROUNDED_FONT}`;
      drawWrappedText(ctx, `🔎 관찰 포인트: ${selMoon.observePointKo}`, pad + 16, pad + 166, p1W - 32, 18, 1);
    } else if (selBody) {
      ctx.fillStyle = selBody.accentHex;
      ctx.font = `700 20px ${ROUNDED_FONT}`;
      ctx.fillText(`🪐 ${selBody.nameKo} (${selBody.nameEn}) · ${selBody.categoryKo}`, pad + 16, pad + 30);

      ctx.fillStyle = '#93c5fd';
      ctx.font = `700 13px ${BODY_FONT}`;
      ctx.fillText(
        `${selBody.curriculumGradeKo}  |  자전 ${selBody.rotationPeriodKo}  |  공전 ${selBody.revolutionPeriodKo}  |  ${selBody.moonCountKo}`,
        pad + 16,
        pad + 52
      );

      ctx.fillStyle = '#f8fafc';
      ctx.font = `700 15px ${BODY_FONT}`;
      drawWrappedText(ctx, selBody.summaryKo, pad + 16, pad + 76, p1W - 32, 21, 2);

      ctx.fillStyle = '#fde68a';
      ctx.font = `700 14px ${BODY_FONT}`;
      drawWrappedText(ctx, `★ 핵심: ${selBody.keyFactsKo[0]}`, pad + 16, pad + 124, p1W - 32, 19, 2);

      ctx.fillStyle = '#67e8f9';
      ctx.font = `700 14px ${ROUNDED_FONT}`;
      drawWrappedText(ctx, `🔎 관찰 포인트: ${selBody.observePointKo}`, pad + 16, pad + 166, p1W - 32, 18, 1);
    } else {
      ctx.fillStyle = '#fde047';
      ctx.font = `700 21px ${ROUNDED_FONT}`;
      ctx.fillText('🪐 태양계 8행성 · 유명 위성 9종 공전 시뮬레이션', pad + 16, pad + 32);

      ctx.fillStyle = '#e2e8f0';
      ctx.font = `700 15px ${BODY_FONT}`;
      drawWrappedText(
        ctx,
        '행성이나 위성(달·포보스·이오·유로파·가니메데·칼리스토·타이탄·엔셀라두스·트리톤)을 클릭하면 실시간 공전하는 모습을 따라가며 확대 관찰할 수 있어요!',
        pad + 16,
        pad + 64,
        p1W - 32,
        23,
        3
      );

      ctx.fillStyle = '#67e8f9';
      ctx.font = `700 15px ${ROUNDED_FONT}`;
      ctx.fillText(
        `공전 시뮬레이션: ${state.orbitSimPlaying ? `▶ 재생 중 (${state.orbitSimSpeed}×)` : '⏸ 일시정지'}  ·  지구 공전 경과 +${Math.round(elapsedEarthDays)}일`,
        pad + 16,
        pad + 156
      );
    }

    // Zone 2: Visual Size Comparison Scale (Moon vs Earth's Moon OR Planet vs Earth)
    const x2 = pad + p1W + gap;
    drawCanvasPanel(ctx, x2, pad, p2W, innerH, '#60a5fa');
    const cy = pad + innerH * 0.56;
    const maxR = Math.min(44, innerH * 0.25);

    if (selMoon) {
      ctx.fillStyle = '#7dd3fc';
      ctx.font = `700 17px ${ROUNDED_FONT}`;
      ctx.fillText('📏 지구의 달과 크기 비교', x2 + 14, pad + 28);
      const vsMoon = selMoon.relativeDiameterEarth / 0.27;
      const moonRefR = vsMoon >= 1 ? Math.max(14, maxR / Math.sqrt(Math.min(vsMoon, 4))) : maxR * 0.72;
      const targetR = vsMoon >= 1 ? maxR : Math.max(8, moonRefR * Math.sqrt(Math.max(vsMoon, 0.05)));

      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.arc(x2 + p2W * 0.28, cy, moonRefR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e0f2fe';
      ctx.font = `700 14px ${ROUNDED_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('지구의 달 (1배)', x2 + p2W * 0.28, pad + innerH - 16);

      ctx.fillStyle = selMoon.accentHex;
      ctx.beginPath();
      ctx.arc(x2 + p2W * 0.72, cy, targetR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`${selMoon.nameKo} (${vsMoon < 0.05 ? '약 0.01' : vsMoon.toFixed(2)}배)`, x2 + p2W * 0.72, pad + innerH - 16);
      ctx.textAlign = 'left';
    } else {
      ctx.fillStyle = '#7dd3fc';
      ctx.font = `700 17px ${ROUNDED_FONT}`;
      ctx.fillText('📏 지구와 크기 비교', x2 + 14, pad + 28);

      const compareBody = selBody ?? SOLAR_BODY_BY_ID.jupiter;
      const ratio = compareBody.relativeDiameterEarth;
      const earthR = ratio >= 1 ? Math.max(8, maxR / Math.sqrt(Math.min(ratio, 18))) : maxR * 0.72;
      const targetR = ratio >= 1 ? maxR : Math.max(10, earthR * ratio);

      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(x2 + p2W * 0.28, cy, earthR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e0f2fe';
      ctx.font = `700 14px ${ROUNDED_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('지구 (1배)', x2 + p2W * 0.28, pad + innerH - 16);

      ctx.fillStyle = compareBody.accentHex;
      ctx.beginPath();
      ctx.arc(x2 + p2W * 0.72, cy, targetR, 0, Math.PI * 2);
      ctx.fill();
      if (compareBody.hasRing) {
        ctx.strokeStyle = '#fde68a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(x2 + p2W * 0.72, cy, targetR * 1.55, targetR * 0.42, -0.25, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`${compareBody.nameKo} (${ratio}배)`, x2 + p2W * 0.72, pad + innerH - 16);
      ctx.textAlign = 'left';
    }

    // Zone 3: Distance from Sun + Live Orbit Days / Parent Moons Strip
    const x3 = x2 + p2W + gap;
    drawCanvasPanel(ctx, x3, pad, p3W, innerH, '#f59e0b');
    ctx.fillStyle = '#fcd34d';
    ctx.font = `700 17px ${ROUNDED_FONT}`;
    ctx.fillText(
      `🔄 공전 시뮬레이션 (${state.orbitSimPlaying ? `${state.orbitSimSpeed}×` : '정지'})`,
      x3 + 14,
      pad + 28
    );

    const lineY = pad + innerH * 0.54;
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x3 + 22, lineY);
    ctx.lineTo(x3 + p3W - 22, lineY);
    ctx.stroke();

    const activePlanetForBar = selMoon?.parentId ?? state.selectedPlanetId;
    SOLAR_SYSTEM_BODIES.forEach((b, i) => {
      const px = x3 + 22 + (i / (SOLAR_SYSTEM_BODIES.length - 1)) * (p3W - 44);
      const isSel = b.id === activePlanetForBar;
      const rad = b.id === 'sun' ? 11 : Math.max(5, Math.min(9, b.visualRadius * 24));
      ctx.fillStyle = b.accentHex;
      ctx.beginPath();
      ctx.arc(px, lineY, isSel ? rad + 3 : rad, 0, Math.PI * 2);
      ctx.fill();
      if (isSel) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
      ctx.fillStyle = isSel ? '#fde047' : '#cbd5e1';
      ctx.font = `700 12px ${ROUNDED_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(b.nameKo.slice(0, 2), px, lineY + (i % 2 === 0 ? -18 : 26));
    });
    ctx.textAlign = 'left';
    ctx.fillStyle = '#bae6fd';
    ctx.font = `700 13px ${BODY_FONT}`;
    ctx.fillText(
      selMoon
        ? `${selMoon.parentNameKo} 주위 공전: ${selMoon.orbitPeriodKo}`
        : `지구 공전 경과: +${Math.round(elapsedEarthDays)}일${selBody && selBody.distanceAU > 0 ? ` · 거리 ${selBody.distanceAU}AU` : ''}`,
      x3 + 14,
      pad + innerH - 14
    );
  } else if (state.astroViewMode === 'korea_sky') {
    const p1W = Math.round((cssW - pad * 2 - gap * 2) * 0.40);
    const p2W = Math.round((cssW - pad * 2 - gap * 2) * 0.30);
    const p3W = cssW - pad * 2 - gap * 2 - p1W - p2W;

    const visible = getVisibleKoreaConstellations(state.koreaMonth, state.koreaHour_kst, 37.5);
    const lst = computeKoreaLstHours(state.koreaMonth, state.koreaHour_kst);
    const hInt = Math.floor(state.koreaHour_kst) % 24;
    const periodLabel = hInt >= 18 ? `저녁/밤 ${hInt}시` : hInt < 6 ? `새벽 ${hInt}시` : `낮 ${hInt}시`;

    // Zone 1: Korea Live Constellation Report
    drawCanvasPanel(ctx, pad, pad, p1W, innerH, '#38bdf8');
    ctx.fillStyle = '#7dd3fc';
    ctx.font = `700 19px ${ROUNDED_FONT}`;
    ctx.fillText(`🇰🇷 대한민국 밤하늘 · ${state.koreaMonth}월 ${periodLabel} (북위 37.5°)`, pad + 14, pad + 30);

    ctx.fillStyle = '#fde68a';
    ctx.font = `700 14px ${BODY_FONT}`;
    ctx.fillText(`지구가 서→동 자전하므로 별자리는 1시간마다 동→남→서로 15°씩 이동해요!`, pad + 14, pad + 54);

    visible.slice(0, 4).forEach((v, idx) => {
      const yRow = pad + 82 + idx * 24;
      ctx.fillStyle = v.def.colorHex;
      ctx.font = `700 15px ${ROUNDED_FONT}`;
      ctx.fillText(`★ ${v.def.nameKo}`, pad + 16, yRow);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = `700 13px ${BODY_FONT}`;
      ctx.fillText(`${v.directionKo} 하늘 · 고도 ${v.centerAlt_deg.toFixed(0)}°`, pad + 188, yRow);
    });

    // Zone 2: North Sky Polaris & Counterclockwise Rotation Dial
    const x2 = pad + p1W + gap;
    drawCanvasPanel(ctx, x2, pad, p2W, innerH, '#fde047');
    ctx.fillStyle = '#fde047';
    ctx.font = `700 16px ${ROUNDED_FONT}`;
    ctx.fillText('🧭 북쪽 하늘 (북극성 37.5° 고정)', x2 + 12, pad + 26);

    const ncx = x2 + p2W * 0.5;
    const ncy = pad + innerH * 0.58;
    const dialR = Math.min(p2W * 0.36, innerH * 0.35);

    ctx.strokeStyle = 'rgba(253, 224, 71, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(ncx, ncy, dialR, 0, Math.PI * 2);
    ctx.stroke();

    // Rotate Big Dipper & Cassiopeia by exact Korea LST!
    const rotRad = -(lst * 15) * DEG;
    const rotPt = (px: number, py: number): [number, number] => [
      ncx + px * Math.cos(rotRad) - py * Math.sin(rotRad),
      ncy + px * Math.sin(rotRad) + py * Math.cos(rotRad)
    ];

    // Polaris center
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(ncx, ncy, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `700 13px ${ROUNDED_FONT}`;
    ctx.fillText('북극성', ncx + 9, ncy + 4);

    // Big Dipper
    const dipper: Array<[number, number]> = [
      [-40, -14],
      [-28, -24],
      [-15, -20],
      [-9, -30],
      [4, -36],
      [5, -22],
      [-8, -19]
    ];
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    dipper.forEach(([dx, dy], i) => {
      const [rx, ry] = rotPt(dx * (dialR / 52), dy * (dialR / 52));
      if (i === 0) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
    });
    ctx.stroke();
    dipper.forEach(([dx, dy]) => {
      const [rx, ry] = rotPt(dx * (dialR / 52), dy * (dialR / 52));
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(rx, ry, 3, 0, Math.PI * 2);
      ctx.fill();
    });

    // Cassiopeia W
    const cass: Array<[number, number]> = [
      [-20, 30],
      [-9, 39],
      [2, 30],
      [13, 39],
      [22, 28]
    ];
    ctx.strokeStyle = '#fda4af';
    ctx.beginPath();
    cass.forEach(([dx, dy], i) => {
      const [rx, ry] = rotPt(dx * (dialR / 52), dy * (dialR / 52));
      if (i === 0) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
    });
    ctx.stroke();
    cass.forEach(([dx, dy]) => {
      const [rx, ry] = rotPt(dx * (dialR / 52), dy * (dialR / 52));
      ctx.fillStyle = '#ffe4e6';
      ctx.beginPath();
      ctx.arc(rx, ry, 3, 0, Math.PI * 2);
      ctx.fill();
    });

    // Zone 3: South Sky Horizon Arc (East -> South -> West)
    const x3 = x2 + p2W + gap;
    drawCanvasPanel(ctx, x3, pad, p3W, innerH, '#fb923c');
    ctx.fillStyle = '#fdba74';
    ctx.font = `700 16px ${ROUNDED_FONT}`;
    ctx.fillText('🌌 남쪽 하늘 (동 → 남 → 서)', x3 + 12, pad + 26);

    const horizY = pad + innerH - 28;
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x3 + 16, horizY);
    ctx.lineTo(x3 + p3W - 16, horizY);
    ctx.stroke();

    ctx.fillStyle = '#bae6fd';
    ctx.font = `700 14px ${ROUNDED_FONT}`;
    ctx.fillText('동(E)', x3 + 16, horizY + 18);
    ctx.textAlign = 'center';
    ctx.fillText('남(S)', x3 + p3W / 2, horizY + 18);
    ctx.textAlign = 'right';
    ctx.fillText('서(W)', x3 + p3W - 16, horizY + 18);
    ctx.textAlign = 'left';

    const southVis = visible.filter((v) => v.centerAz_deg >= 75 && v.centerAz_deg <= 285);
    southVis.slice(0, 4).forEach((v) => {
      const u = (v.centerAz_deg - 75) / 210; // 0=East, 0.5=South, 1=West
      const px = x3 + 22 + u * (p3W - 44);
      const py = horizY - (Math.min(82, v.centerAlt_deg) / 85) * (innerH - 76);
      ctx.fillStyle = v.def.colorHex;
      ctx.beginPath();
      ctx.arc(px, py, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = `700 13px ${ROUNDED_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(v.def.nameKo.split(' ')[0], px, py - 9);
    });
    ctx.textAlign = 'left';
  } else {
    // Classic Earth-Moon-Sun Mode: 3 crisp High-DPI Observatory Panels with bold rounded fonts!
    const p1W = Math.round((cssW - pad * 2 - gap * 2) * 0.42);
    const p2W = Math.round((cssW - pad * 2 - gap * 2) * 0.29);
    const p3W = cssW - pad * 2 - gap * 2 - p1W - p2W;

    // Zone 1: Ground Sky Dome & 1m Shadow Stick
    drawCanvasPanel(ctx, pad, pad, p1W, innerH, '#38bdf8');
    const skyTop = pad + 8;
    const skyH = Math.round((innerH - 16) * 0.68);
    const skyGrad = ctx.createLinearGradient(0, skyTop, 0, skyTop + skyH);
    if (m.solarAltitude_deg > 10) {
      skyGrad.addColorStop(0, '#1e88e5');
      skyGrad.addColorStop(1, '#bae6fd');
    } else if (m.solarAltitude_deg > -6) {
      skyGrad.addColorStop(0, '#283593');
      skyGrad.addColorStop(1, '#ffab91');
    } else {
      skyGrad.addColorStop(0, '#071124');
      skyGrad.addColorStop(1, '#152a45');
    }
    ctx.fillStyle = skyGrad;
    ctx.beginPath();
    ctx.roundRect(pad + 8, skyTop, p1W - 16, skyH, 12);
    ctx.fill();

    ctx.fillStyle = m.isDaytime ? '#4f7a58' : '#1b2a25';
    ctx.fillRect(pad + 8, skyTop + skyH - 6, p1W - 16, innerH - 16 - skyH + 6);

    if (m.isDaytime) {
      const sunX = pad + p1W / 2 + ((m.solarAzimuth_deg - 180) / 110) * (p1W * 0.4);
      const sunY = skyTop + skyH - (m.solarAltitude_deg / 90) * (skyH * 0.85);
      ctx.fillStyle = '#ffeb3b';
      ctx.beginPath();
      ctx.arc(Math.max(pad + 26, Math.min(pad + p1W - 26, sunX)), Math.max(skyTop + 20, sunY), 14, 0, Math.PI * 2);
      ctx.fill();
    }

    const baseX = pad + p1W / 2;
    const baseY = pad + innerH - 18;
    if (m.shadowLength_m !== null && m.shadowAzimuth_deg !== null) {
      const clampedLen = Math.min(p1W * 0.38, m.shadowLength_m * 42);
      const dir = Math.sin((m.shadowAzimuth_deg - 180) * DEG);
      ctx.strokeStyle = 'rgba(10, 18, 28, 0.85)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(baseX, baseY);
      ctx.lineTo(baseX + dir * clampedLen, baseY + 4);
      ctx.stroke();
    }
    ctx.strokeStyle = '#ff5252';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(baseX, baseY);
    ctx.lineTo(baseX, baseY - 46);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = `700 16px ${ROUNDED_FONT}`;
    ctx.fillText(
      m.shadowLength_m === null
        ? '🌙 밤 · 그림자 없음'
        : `☀️ 태양 고도 ${m.solarAltitude_deg.toFixed(1)}° · 1m 그림자 ${m.shadowLength_m.toFixed(2)}m`,
      pad + 18,
      pad + 30
    );
    ctx.font = `700 14px ${ROUNDED_FONT}`;
    ctx.fillText('동(E)', pad + 18, skyTop + skyH - 10);
    ctx.textAlign = 'center';
    ctx.fillText('남(S)', baseX, skyTop + skyH - 10);
    ctx.textAlign = 'right';
    ctx.fillText('서(W)', pad + p1W - 18, skyTop + skyH - 10);
    ctx.textAlign = 'left';

    // Zone 2: Moon Phase Panel
    const x2 = pad + p1W + gap;
    drawCanvasPanel(ctx, x2, pad, p2W, innerH, '#fde047');
    ctx.fillStyle = '#fde047';
    ctx.font = `700 16px ${ROUNDED_FONT}`;
    ctx.fillText('🌙 지구에서 본 달 모양', x2 + 14, pad + 26);

    const mr = Math.min(p2W * 0.28, innerH * 0.28);
    const mcx = x2 + p2W / 2;
    const mcy = pad + innerH * 0.54;
    const phaseRad = state.moonAngle_deg * DEG;
    const sunX = Math.sin(phaseRad);
    const sunZ = -Math.cos(phaseRad);
    for (let py = -mr; py <= mr; py += 2) {
      for (let px = -mr; px <= mr; px += 2) {
        const z2 = mr * mr - px * px - py * py;
        if (z2 < 0) continue;
        const pz = Math.sqrt(z2);
        const lit = (px / mr) * sunX + (pz / mr) * sunZ > 0;
        ctx.fillStyle = lit ? '#fcecc7' : '#263345';
        ctx.fillRect(mcx + px, mcy + py, 2, 2);
      }
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 15px ${ROUNDED_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`${m.moonPhaseNameKo} (${Math.round(m.moonLitFraction * 100)}%)`, mcx, pad + innerH - 14);
    ctx.textAlign = 'left';

    // Zone 3: North Sky Star Chart Panel
    const x3 = x2 + p2W + gap;
    drawCanvasPanel(ctx, x3, pad, p3W, innerH, '#a78bfa');
    ctx.fillStyle = '#c4b5fd';
    ctx.font = `700 16px ${ROUNDED_FONT}`;
    ctx.fillText(`⭐ 북쪽 하늘 (+${state.northSkyHourOffset.toFixed(0)}시간)`, x3 + 14, pad + 26);

    const ncx = x3 + p3W / 2;
    const ncy = pad + innerH * 0.58;
    const rotRad = -(state.northSkyHourOffset * 15) * DEG;
    const rotPt = (px: number, py: number): [number, number] => [
      ncx + px * Math.cos(rotRad) - py * Math.sin(rotRad),
      ncy + px * Math.sin(rotRad) + py * Math.cos(rotRad)
    ];

    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(ncx, ncy, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `700 13px ${ROUNDED_FONT}`;
    ctx.fillText('북극성', ncx + 8, ncy + 4);

    const dipper: Array<[number, number]> = [
      [-44, -16],
      [-32, -26],
      [-18, -22],
      [-10, -32],
      [4, -38],
      [4, -24],
      [-10, -20]
    ];
    ctx.strokeStyle = '#64b5f6';
    ctx.lineWidth = 2;
    ctx.beginPath();
    dipper.forEach(([dx, dy], i) => {
      const [rx, ry] = rotPt(dx, dy);
      if (i === 0) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
    });
    ctx.stroke();
    dipper.forEach(([dx, dy]) => {
      const [rx, ry] = rotPt(dx, dy);
      ctx.fillStyle = '#e3f2fd';
      ctx.beginPath();
      ctx.arc(rx, ry, 3, 0, Math.PI * 2);
      ctx.fill();
    });

    const cass: Array<[number, number]> = [
      [-20, 32],
      [-9, 41],
      [2, 32],
      [13, 41],
      [22, 30]
    ];
    ctx.strokeStyle = '#ffab91';
    ctx.beginPath();
    cass.forEach(([dx, dy], i) => {
      const [rx, ry] = rotPt(dx, dy);
      if (i === 0) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
    });
    ctx.stroke();
    cass.forEach(([dx, dy]) => {
      const [rx, ry] = rotPt(dx, dy);
      ctx.fillStyle = '#fff3e0';
      ctx.beginPath();
      ctx.arc(rx, ry, 3, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  ctx.restore();
  return m;
}
