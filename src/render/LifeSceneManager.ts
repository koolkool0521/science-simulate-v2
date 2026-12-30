import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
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
  type MuscleCommand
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

      if (!this.anatomyGroup.visible || !this.livingAnatomy) return;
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
      if (this.plantGroup.visible) {
        this.updateBotanyAnimations(dt, elapsed);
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
    this.labelRenderer.setSize(w, h);
  }

  dispose(): void {
    this.renderer.setAnimationLoop(null);
    this.timer.dispose();
    this.botanyWaterParticles?.dispose();
    this.botanyPhotoParticles?.dispose();
    this.livingAnatomy?.dispose();
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.labelRenderer.domElement.remove();
  }
}
