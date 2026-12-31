import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { type AstronomyMetrics, type AstronomyState, computeAstronomyMetrics } from '../core/astronomy.ts';
import type { AppSettings } from '../core/settingsStore.ts';
import type { GraphicsQuality } from '../core/types.ts';

export interface AstroSceneCallbacks {
  onDragOrbit: (orbitAngle_deg: number) => void;
  onDragSpin: (spinAngle_deg: number) => void;
  onDragMoon: (moonAngle_deg: number) => void;
  onCameraChange: (yaw_deg: number, pitch_deg: number) => void;
}

const ORBIT_RADIUS = 2.35;
const MOON_ORBIT_RADIUS = 0.62;
const EARTH_RADIUS = 0.30;
const DEG = Math.PI / 180;

function makeEarthTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  // Deep ocean
  ctx.fillStyle = '#15547a';
  ctx.fillRect(0, 0, 512, 256);

  // Subtle latitude/longitude grid
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= 512; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  for (let y = 0; y <= 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  // Equator highlight
  ctx.strokeStyle = 'rgba(255, 224, 130, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 128);
  ctx.lineTo(512, 128);
  ctx.stroke();

  // Stylized recognizable continents
  ctx.fillStyle = '#3b9b6a';
  const blobs: Array<[number, number, number, number]> = [
    [95, 78, 52, 34], // North America
    [138, 165, 30, 44], // South America
    [255, 72, 42, 26], // Europe
    [262, 140, 38, 46], // Africa
    [345, 78, 72, 38], // Asia
    [408, 172, 32, 22] // Australia
  ];
  for (const [cx, cy, rx, ry] of blobs) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Highlight Korea peninsula (~127°E -> x ≈ 436, 35-38°N -> y ≈ 76)
  ctx.fillStyle = '#ffb74d';
  ctx.beginPath();
  ctx.ellipse(412, 78, 6, 11, 0.12, 0, Math.PI * 2);
  ctx.fill();

  // Polar ice caps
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
    const x = (i * 53 + 19) % 240 + 8;
    const y = (i * 37 + 13) % 108 + 10;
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

function makeLabelSprite(text: string, color = '#cdeeff'): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'rgba(10, 22, 36, 0.72)';
  ctx.fillRect(6, 6, 244, 52);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.strokeRect(6, 6, 244, 52);
  ctx.fillStyle = color;
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(1.1, 0.28, 1);
  return sp;
}

export class AstronomySceneManager {
  private container: HTMLElement;
  private callbacks: AstroSceneCallbacks;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;
  private resizeObserver: ResizeObserver;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private eclipticPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  // Scene hierarchy
  private earthOrbitGroup: THREE.Group;
  private earthTiltGroup: THREE.Group;
  private earthSpinMesh: THREE.Mesh;
  private observerPinGroup: THREE.Group;
  private orbitHandleMesh: THREE.Mesh;
  private moonMesh: THREE.Mesh;
  private sunLight: THREE.DirectionalLight;
  private midnightSightLine: THREE.Line;
  private starPoints: THREE.Points;

  private dragRole: 'orbit' | 'spin' | 'moon' | null = null;
  private dragStartX = 0;
  private dragStartSpin = 0;
  private latestState: AstronomyState | null = null;
  private lowSpec = false;

  constructor(container: HTMLElement, callbacks: AstroSceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x071220);

    const w = Math.max(container.clientWidth, 320);
    const h = Math.max(container.clientHeight, 240);
    this.camera = new THREE.PerspectiveCamera(44, w / h, 0.1, 80);
    this.camera.position.set(0.3, 3.2, 4.9);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 1.8;
    this.controls.maxDistance = 10.5;
    this.controls.addEventListener('end', () => {
      const spherical = new THREE.Spherical().setFromVector3(this.camera.position);
      this.callbacks.onCameraChange((spherical.theta / DEG + 360) % 360, 90 - spherical.phi / DEG);
    });

    // Subtle dark-side ambient so night hemisphere is legible without washing out terminator
    this.scene.add(new THREE.AmbientLight(0x23384d, 0.55));

    // Parallel sunlight directional light (aligned from Sun to Earth each update)
    this.sunLight = new THREE.DirectionalLight(0xfff6dc, 2.8);
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Starfield
    const starGeo = new THREE.BufferGeometry();
    const starCount = 900;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = ((i * 137.508) % 360) * DEG;
      const phi = Math.acos(1 - 2 * ((i + 0.5) / starCount));
      const r = 18;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starPoints = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xe6f3ff, size: 0.09, sizeAttenuation: true })
    );
    this.scene.add(this.starPoints);

    // Central Sun + Sculta watertight brass orrery pedestal underneath
    const sunMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.46, 32, 24),
      new THREE.MeshBasicMaterial({ color: 0xffd56a })
    );
    this.scene.add(sunMesh);

    const corona = new THREE.Mesh(
      new THREE.SphereGeometry(0.56, 24, 18),
      new THREE.MeshBasicMaterial({ color: 0xffa726, transparent: true, opacity: 0.22 })
    );
    this.scene.add(corona);

    this.loadScultaPedestal();

    // Circular Earth Orbit Ring
    const orbitRing = new THREE.Mesh(
      new THREE.TorusGeometry(ORBIT_RADIUS, 0.014, 12, 96),
      new THREE.MeshBasicMaterial({ color: 0x4fc3f7, transparent: true, opacity: 0.55 })
    );
    orbitRing.rotation.x = Math.PI / 2;
    this.scene.add(orbitRing);

    // 4 Seasonal Constellation markers on distant outer ring (6-1-13)
    const seasons: Array<{ deg: number; label: string; color: string }> = [
      { deg: 0, label: '봄 밤: 사자자리', color: '#ffd54f' },
      { deg: 90, label: '여름 밤: 백조·전갈', color: '#80deea' },
      { deg: 180, label: '가을 밤: 페가수스', color: '#ffab91' },
      { deg: 270, label: '겨울 밤: 오리온자리', color: '#b39ddb' }
    ];
    for (const s of seasons) {
      const ang = s.deg * DEG;
      const sp = makeLabelSprite(s.label, s.color);
      sp.position.set(4.55 * Math.cos(ang), 0.35, -4.55 * Math.sin(ang));
      this.scene.add(sp);
    }

    // North Celestial Pole (Polaris) indicator
    const polaris = makeLabelSprite('북극성 방향 (자전축 고정)', '#fff59d');
    polaris.position.set(0, 2.7, 0);
    this.scene.add(polaris);

    // Earth Orbit Group (translates along orbit; does NOT rotate inertial axial tilt!)
    this.earthOrbitGroup = new THREE.Group();
    this.scene.add(this.earthOrbitGroup);

    // Orbit Grab Handle (drag along orbit ring -> changes orbitAngle_deg ONLY)
    this.orbitHandleMesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.025, 12, 36),
      new THREE.MeshStandardMaterial({ color: 0x00e5ff, emissive: 0x006064, roughness: 0.3 })
    );
    this.orbitHandleMesh.rotation.x = Math.PI / 2;
    this.orbitHandleMesh.position.y = -0.34;
    this.orbitHandleMesh.userData.dragRole = 'orbit';
    this.earthOrbitGroup.add(this.orbitHandleMesh);

    // Inertially Fixed Axial Tilt Group
    this.earthTiltGroup = new THREE.Group();
    this.earthOrbitGroup.add(this.earthTiltGroup);

    // Axis Rod (N-S poles)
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

    // Spinning Earth Globe upgraded with Nano Banana photorealistic Earth albedo texture!
    const texLoader = new THREE.TextureLoader();
    const earthMat = new THREE.MeshStandardMaterial({ map: makeEarthTexture(), roughness: 0.72, metalness: 0.05 });
    texLoader.load('/textures/earth-albedo.jpg', (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      earthMat.map = tex;
      earthMat.needsUpdate = true;
    });
    this.earthSpinMesh = new THREE.Mesh(new THREE.SphereGeometry(EARTH_RADIUS, 40, 28), earthMat);
    this.earthSpinMesh.userData.dragRole = 'spin';
    this.earthTiltGroup.add(this.earthSpinMesh);

    // Observer Latitude Pin attached to Earth surface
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

    // Lunar Orbit Ring around Earth
    const moonRing = new THREE.Mesh(
      new THREE.TorusGeometry(MOON_ORBIT_RADIUS, 0.008, 10, 64),
      new THREE.MeshBasicMaterial({ color: 0xb0bec5, transparent: true, opacity: 0.55 })
    );
    moonRing.rotation.x = Math.PI / 2;
    this.earthOrbitGroup.add(moonRing);

    // Moon Sphere upgraded with Nano Banana photorealistic lunar surface texture!
    const moonMat = new THREE.MeshStandardMaterial({ map: makeMoonTexture(), roughness: 0.9, metalness: 0.0 });
    texLoader.load('/textures/moon-surface.jpg', (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      moonMat.map = tex;
      moonMat.needsUpdate = true;
    });
    this.moonMesh = new THREE.Mesh(new THREE.SphereGeometry(0.11, 28, 20), moonMat);
    this.moonMesh.userData.dragRole = 'moon';
    this.earthOrbitGroup.add(this.moonMesh);

    // Midnight anti-solar sightline (from Earth outward away from Sun toward midnight constellation)
    const sightGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(1.4, 0, 0)
    ]);
    this.midnightSightLine = new THREE.Line(
      sightGeo,
      new THREE.LineBasicMaterial({ color: 0xce93d8, transparent: true, opacity: 0.75 })
    );
    this.scene.add(this.midnightSightLine);

    this.bindPointerEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
    this.renderer.setAnimationLoop(() => this.renderFrame());
  }

  private loadScultaPedestal(): void {
    const loader = new GLTFLoader();
    loader.load(
      '/models/orrery-base.glb',
      (gltf) => {
        const model = gltf.scene;
        // Sculta exports glTF 2.0 Y-up meters (min.y === 0)
        model.position.set(0, -0.82, 0);
        this.scene.add(model);
      },
      undefined,
      () => {
        // Silent fallback if GLB is unavailable in non-server environments
      }
    );
  }

  setGraphicsQuality(quality: GraphicsQuality): void {
    const low = quality === 'low';
    this.lowSpec = low;
    this.renderer.setPixelRatio(
      quality === 'high' ? Math.min(window.devicePixelRatio, 2) : quality === 'standard' ? Math.min(window.devicePixelRatio, 1.5) : 1
    );
    this.renderer.toneMappingExposure = quality === 'high' ? 1.18 : 1.05;
    this.starPoints.visible = !low;
  }

  setLowSpec(enabled: boolean): void {
    this.setGraphicsQuality(enabled ? 'low' : 'standard');
  }

  resetCamera(): void {
    this.camera.position.set(0.3, 3.2, 4.9);
    this.controls.target.set(0, 0, 0);
    this.controls.update();
  }

  focusEarth(): void {
    const p = this.earthOrbitGroup.position;
    this.controls.target.copy(p);
    this.camera.position.set(p.x + 1.15, p.y + 0.85, p.z + 1.35);
    this.controls.update();
  }

  syncState(state: AstronomyState): void {
    this.latestState = state;
    const orbitRad = state.orbitAngle_deg * DEG;
    const tiltRad = state.axialTilt_deg * DEG;
    const latRad = state.observerLat_deg * DEG;
    const spinRad = state.spinAngle_deg * DEG;
    const moonRad = state.moonAngle_deg * DEG;

    // 1. Earth position on circular orbit (0°=+X vernal equinox, 90°=-Z summer solstice)
    const ex = ORBIT_RADIUS * Math.cos(orbitRad);
    const ez = -ORBIT_RADIUS * Math.sin(orbitRad);
    this.earthOrbitGroup.position.set(ex, 0, ez);

    // 2. Axial tilt direction FIXED in inertial space!
    // At orbit=90° (Earth at -Z, Sun at +Z from Earth), tilting North pole toward +Z (+tilt around X)
    // makes Northern Hemisphere lean directly toward the Sun at Summer Solstice!
    this.earthTiltGroup.rotation.set(tiltRad, 0, 0);

    // 3. Earth spin (West-to-East counterclockwise viewed from North Pole):
    // Align solar noon (spin=0) so observer pin faces Sun direction (-ex, -ez)!
    const sunBearingFromEarth = Math.atan2(-ez, -ex);
    // Pin sits at local +X on globe when lat=0; rotating Y sets local meridian toward Sun + spinAngle
    this.earthSpinMesh.rotation.set(0, -sunBearingFromEarth + spinRad, 0);

    // Position observer pin at observerLat_deg on Earth's surface (+X meridian)
    const pinX = EARTH_RADIUS * Math.cos(latRad);
    const pinY = EARTH_RADIUS * Math.sin(latRad);
    this.observerPinGroup.position.set(pinX, pinY, 0);
    this.observerPinGroup.rotation.set(0, 0, latRad - Math.PI / 2);

    // 4. Parallel sunlight aligned strictly from Sun (0,0,0) through Earth (ex,0,ez)
    this.sunLight.position.set(-ex * 2, 0, -ez * 2);
    this.sunLight.target.position.set(ex, 0, ez);
    this.sunLight.target.updateMatrixWorld();

    // 5. Moon position relative to Sun-Earth line:
    // moonAngle = 0° -> toward Sun (New Moon); 180° -> opposite Sun (Full Moon)
    const moonWorldDir = sunBearingFromEarth - moonRad;
    this.moonMesh.position.set(
      MOON_ORBIT_RADIUS * Math.cos(moonWorldDir),
      0.04,
      MOON_ORBIT_RADIUS * Math.sin(moonWorldDir)
    );

    // 6. Midnight sightline pointing directly away from Sun toward seasonal constellation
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
      this.updatePointer(e);
      this.raycaster.setFromCamera(this.pointer, this.camera);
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
        const phaseDeg = (((sunBearing - moonBearing) / DEG) % 360 + 360) % 360;
        this.callbacks.onDragMoon(phaseDeg);
      }
    });

    const stopDrag = (e: PointerEvent) => {
      if (!this.dragRole) return;
      this.dragRole = null;
      this.controls.enabled = true;
      try {
        dom.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    };
    dom.addEventListener('pointerup', stopDrag);
    dom.addEventListener('pointercancel', stopDrag);
  }

  private paused = false;

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  applySettings(settings: AppSettings): void {
    this.controls.rotateSpeed = 0.85 * settings.cameraSensitivity;
    this.controls.zoomSpeed = 0.95 * settings.cameraSensitivity;
    this.starPoints.visible = settings.particlesEnabled;
  }

  private renderFrame(): void {
    if (this.paused) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    this.controls.update();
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
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

/**
 * Synchronized Ground Observer Canvas Renderer:
 * Simultaneously draws:
 *  1) Ground sky dome + Sun + 1 m vertical gnomon stick + exact shadow (hidden at night!)
 *  2) Earth-view Moon Phase (true sunlit ∩ Earth-facing intersection, camera-invariant!)
 *  3) North Sky Star Chart (Polaris center + Big Dipper & Cassiopeia rotating counterclockwise)
 */
export function drawGroundObserverCanvases(
  skyCanvas: HTMLCanvasElement,
  moonCanvas: HTMLCanvasElement,
  northCanvas: HTMLCanvasElement,
  state: AstronomyState
): AstronomyMetrics {
  const m = computeAstronomyMetrics(state);

  // 1. Ground Horizon & 1 m Shadow Stick
  const sctx = skyCanvas.getContext('2d')!;
  const sw = skyCanvas.width;
  const sh = skyCanvas.height;
  sctx.clearRect(0, 0, sw, sh);

  // Sky gradient depends smoothly on solar altitude
  const grad = sctx.createLinearGradient(0, 0, 0, sh * 0.7);
  if (m.solarAltitude_deg > 10) {
    grad.addColorStop(0, '#1e88e5');
    grad.addColorStop(1, '#b3e5fc');
  } else if (m.solarAltitude_deg > -6) {
    grad.addColorStop(0, '#283593');
    grad.addColorStop(1, '#ffab91');
  } else {
    grad.addColorStop(0, '#071124');
    grad.addColorStop(1, '#152a45');
  }
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, sw, sh * 0.72);

  // Ground plane
  sctx.fillStyle = m.isDaytime ? '#5e7e63' : '#1e2c26';
  sctx.fillRect(0, sh * 0.72, sw, sh * 0.28);

  // Horizon labels (East left, South center, West right)
  sctx.fillStyle = '#ffffff';
  sctx.font = 'bold 12px system-ui, sans-serif';
  sctx.fillText('동(E)', 12, sh * 0.72 - 6);
  sctx.fillText('남(S)', sw / 2 - 14, sh * 0.72 - 6);
  sctx.fillText('서(W)', sw - 42, sh * 0.72 - 6);

  // Plot Sun if above horizon
  if (m.isDaytime) {
    // Map azimuth 90°(E)..180°(S)..270°(W) onto x
    const sunX = sw / 2 + ((m.solarAzimuth_deg - 180) / 110) * (sw * 0.42);
    const sunY = sh * 0.72 - (m.solarAltitude_deg / 90) * (sh * 0.62);
    sctx.fillStyle = '#ffeb3b';
    sctx.beginPath();
    sctx.arc(Math.max(16, Math.min(sw - 16, sunX)), Math.max(16, sunY), 12, 0, Math.PI * 2);
    sctx.fill();
  }

  // 1 m vertical gnomon stick at center
  const baseX = sw / 2;
  const baseY = sh * 0.85;
  const stickH = 38;

  // Shadow (ONLY during daytime! Nighttime => null, NO shadow drawn!)
  if (m.shadowLength_m !== null && m.shadowAzimuth_deg !== null) {
    const clampedLenPx = Math.min(sw * 0.42, m.shadowLength_m * 36);
    const dir = Math.sin((m.shadowAzimuth_deg - 180) * DEG);
    sctx.strokeStyle = 'rgba(15, 22, 26, 0.78)';
    sctx.lineWidth = 6;
    sctx.beginPath();
    sctx.moveTo(baseX, baseY);
    sctx.lineTo(baseX + dir * clampedLenPx, baseY + 4);
    sctx.stroke();
  }

  sctx.strokeStyle = '#ff5252';
  sctx.lineWidth = 4;
  sctx.beginPath();
  sctx.moveTo(baseX, baseY);
  sctx.lineTo(baseX, baseY - stickH);
  sctx.stroke();

  sctx.fillStyle = '#ffffff';
  sctx.font = 'bold 12px system-ui, sans-serif';
  sctx.fillText(
    m.shadowLength_m === null ? '밤 · 그림자 없음' : `고도 ${m.solarAltitude_deg.toFixed(1)}° · 1m 그림자 ${m.shadowLength_m.toFixed(2)}m`,
    10,
    18
  );

  // 2. Earth-View Moon Phase (true sunlit ∩ Earth-facing intersection, camera-invariant!)
  const mctx = moonCanvas.getContext('2d')!;
  const mw = moonCanvas.width;
  const mh = moonCanvas.height;
  mctx.fillStyle = '#091524';
  mctx.fillRect(0, 0, mw, mh);

  const r = Math.min(mw, mh) * 0.34;
  const cx = mw / 2;
  const cy = mh / 2 - 4;
  const phaseRad = state.moonAngle_deg * DEG;
  const sunX = Math.sin(phaseRad);
  const sunZ = -Math.cos(phaseRad);

  for (let py = -r; py <= r; py += 2) {
    for (let px = -r; px <= r; px += 2) {
      const z2 = r * r - px * px - py * py;
      if (z2 < 0) continue;
      const pz = Math.sqrt(z2);
      const nx = px / r;
      const nz = pz / r;
      const lit = nx * sunX + nz * sunZ > 0;
      mctx.fillStyle = lit ? '#fcecc7' : '#263345';
      mctx.fillRect(cx + px, cy + py, 2, 2);
    }
  }
  mctx.fillStyle = '#e0f2f1';
  mctx.font = 'bold 12px system-ui, sans-serif';
  mctx.textAlign = 'center';
  mctx.fillText(`${m.moonPhaseNameKo} (${Math.round(m.moonLitFraction * 100)}%)`, cx, mh - 8);
  mctx.textAlign = 'left';

  // 3. North Sky Star Chart (Polaris center + Big Dipper & Cassiopeia rotating counterclockwise)
  const nctx = northCanvas.getContext('2d')!;
  const nw = northCanvas.width;
  const nh = northCanvas.height;
  nctx.fillStyle = '#071121';
  nctx.fillRect(0, 0, nw, nh);

  const ncx = nw / 2;
  const ncy = nh / 2;
  const rotRad = -(state.northSkyHourOffset * 15) * DEG; // 15°/hr counterclockwise!

  const rotPt = (x: number, y: number): [number, number] => [
    ncx + x * Math.cos(rotRad) - y * Math.sin(rotRad),
    ncy + x * Math.sin(rotRad) + y * Math.cos(rotRad)
  ];

  // Polaris (fixed center!)
  nctx.fillStyle = '#fff176';
  nctx.beginPath();
  nctx.arc(ncx, ncy, 4.5, 0, Math.PI * 2);
  nctx.fill();
  nctx.font = '11px system-ui, sans-serif';
  nctx.fillText('북극성', ncx + 7, ncy + 4);

  // Big Dipper (7 stars)
  const dipper: Array<[number, number]> = [
    [-46, -18],
    [-34, -28],
    [-20, -24],
    [-12, -34],
    [2, -40],
    [2, -26],
    [-12, -22]
  ];
  nctx.strokeStyle = '#64b5f6';
  nctx.lineWidth = 1.5;
  nctx.beginPath();
  dipper.forEach(([x, y], i) => {
    const [rx, ry] = rotPt(x, y);
    if (i === 0) nctx.moveTo(rx, ry);
    else nctx.lineTo(rx, ry);
  });
  nctx.stroke();
  nctx.fillStyle = '#e3f2fd';
  dipper.forEach(([x, y]) => {
    const [rx, ry] = rotPt(x, y);
    nctx.beginPath();
    nctx.arc(rx, ry, 2.5, 0, Math.PI * 2);
    nctx.fill();
  });

  // Cassiopeia (W shape opposite Big Dipper)
  const cass: Array<[number, number]> = [
    [-22, 34],
    [-10, 44],
    [2, 34],
    [14, 44],
    [24, 32]
  ];
  nctx.strokeStyle = '#ffab91';
  nctx.beginPath();
  cass.forEach(([x, y], i) => {
    const [rx, ry] = rotPt(x, y);
    if (i === 0) nctx.moveTo(rx, ry);
    else nctx.lineTo(rx, ry);
  });
  nctx.stroke();
  nctx.fillStyle = '#fff3e0';
  cass.forEach(([x, y]) => {
    const [rx, ry] = rotPt(x, y);
    nctx.beginPath();
    nctx.arc(rx, ry, 2.5, 0, Math.PI * 2);
    nctx.fill();
  });

  nctx.fillStyle = '#b3e5fc';
  nctx.fillText(`북쪽 하늘 (+${state.northSkyHourOffset.toFixed(0)}h)`, 8, 15);

  return m;
}
