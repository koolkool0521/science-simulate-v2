import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import type { SpawnedManifestInstance } from './AssetManager.ts';
import { LabParticleSystem } from './LabParticleSystem.ts';
import { TABLE_TOP_Y } from './ToonMaterials.ts';

export interface BenchFireZone {
  id: string;
  x: number;
  z: number;
  radius: number;
  group: THREE.Group;
  flames: THREE.Mesh[];
  light: THREE.PointLight;
  smoke: LabParticleSystem;
  age: number;
}

export interface ThermalObjectState {
  tempC: number;
  isHeated: boolean;
  isBoiling: boolean;
  isBurning: boolean;
  isCharred: boolean;
  mountedOnTripodId: string | null;
  tempBadge?: CSS2DObject;
  tempBadgeEl?: HTMLDivElement;
  fireGroup?: THREE.Group;
  fireFlames?: THREE.Mesh[];
  fireSmoke?: LabParticleSystem;
  steamParticles?: LabParticleSystem;
}

export interface ToolInteractionCallbacks {
  onAlert?: (messageKo: string, severity: 'info' | 'warning' | 'blocked', hazardCode?: 'HAZARD_ALCOHOL_FIRE' | 'HAZARD_FLAMMABLE_FIRE') => void;
  onStateChanged?: () => void;
}

const FLAMMABLE_ASSET_IDS = new Set([
  'plant_pot_soil',
  'flower_anatomy',
  'human_torso',
  'human_skeleton',
  'funnel_filter',
  'rock_specimens',
  'magnifying_glass',
  'safety_goggles',
  'test_tube_rack',
  'plant_cell'
]);

const HEATABLE_VESSEL_IDS = new Set([
  'beaker_50',
  'beaker_100',
  'beaker_250',
  'beaker_500',
  'erlenmeyer_flask',
  'test_tube',
  'graduated_cylinder',
  'petri_dish'
]);

/**
 * Universal Cross-Tool Physical & Chemical Interaction Engine
 * Connects ALL 54 Manifest (.glb + procedural) apparatus AND engine bench objects:
 * - Lit Alcohol Lamp under Tripod -> heats Tripod gauze & raises temperature of any vessel on top (25°C -> 100°C steam & boil!)
 * - Flammable objects on heated Tripod or near open flame -> ignite, burn with 3D flames + black smoke, and char!
 * - Tipped Lit Alcohol Lamp -> creates a spreading 3D Bench Fire that ignites nearby flammables!
 * - Gas Lighter dragged near Alcohol Lamp -> sparks & ignites the lamp automatically!
 * - Beaker/Flask near Funnel -> performs visible filtration pouring stream!
 * - Magnet near Compass -> deflects compass needle continuously toward pole!
 * - Lit Flashlight aimed at Prism -> projects a 3D 7-color rainbow dispersion beam!
 */
export class ToolInteractionSystem {
  private scene: THREE.Scene;
  private callbacks: ToolInteractionCallbacks;
  private thermalStates = new Map<string, ThermalObjectState>();
  private fireZones: BenchFireZone[] = [];
  private fireCounter = 0;

  // Rainbow dispersion prism beam
  private rainbowGroup: THREE.Group | null = null;
  // Active funnel filtration pour stream
  private pourStreamMesh: THREE.Mesh | null = null;
  private pourStreamTimer = 0;
  // Lighter auto-ignite cooldown
  private lighterCooldown = 0;

  private flameGeo = new THREE.ConeGeometry(0.028, 0.095, 10);

  constructor(scene: THREE.Scene, callbacks: ToolInteractionCallbacks) {
    this.scene = scene;
    this.callbacks = callbacks;
  }

  getActiveFireCount(): number {
    let burningObjs = 0;
    for (const st of this.thermalStates.values()) {
      if (st.isBurning) burningObjs += 1;
    }
    return this.fireZones.length + burningObjs;
  }

  getThermalState(id: string): ThermalObjectState | undefined {
    return this.thermalStates.get(id);
  }

  isFlammableAsset(assetId: string): boolean {
    return FLAMMABLE_ASSET_IDS.has(assetId);
  }

  isHeatableVessel(assetId: string): boolean {
    return HEATABLE_VESSEL_IDS.has(assetId);
  }

  /**
   * Spawns a dramatic 3D spreading alcohol fire on the lab bench (e.g. when a lit alcohol lamp tips over!).
   */
  spawnBenchAlcoholFire(x: number, z: number, sourceLabelKo: string): void {
    // Avoid duplicating fire right on top of an existing fire
    for (const f of this.fireZones) {
      if (Math.hypot(f.x - x, f.z - z) < 0.14) return;
    }

    const group = new THREE.Group();
    group.position.set(x, TABLE_TOP_Y + 0.004, z);

    // Burning blue-alcohol base ring
    const basePool = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.16, 0.004, 24),
      new THREE.MeshBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.65 })
    );
    group.add(basePool);

    const flames: THREE.Mesh[] = [];
    const offsets = [
      [0, 0, 1.25, 0xff6b00],
      [0.06, 0.04, 0.95, 0xffa94d],
      [-0.06, 0.03, 1.0, 0xff4500],
      [0.03, -0.06, 0.9, 0x38bdf8],
      [-0.04, -0.05, 0.85, 0xff922b]
    ] as const;

    for (const [ox, oz, sc, col] of offsets) {
      const mat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.88
      });
      const fl = new THREE.Mesh(this.flameGeo, mat);
      fl.position.set(ox, 0.045 * sc, oz);
      fl.scale.set(sc, sc * 1.15, sc);
      fl.raycast = () => {};
      group.add(fl);
      flames.push(fl);
    }

    const light = new THREE.PointLight(0xff6b1a, 3.6, 2.2, 1.4);
    light.position.set(0, 0.16, 0);
    group.add(light);

    const smoke = new LabParticleSystem({ mode: 'smoke', colorHex: 0x2b2d34, count: 32, spreadRadius: 0.11, riseHeight: 0.42 });
    smoke.points.position.set(0, 0.09, 0);
    group.add(smoke.points);

    this.scene.add(group);
    this.fireZones.push({
      id: `fire-${++this.fireCounter}`,
      x,
      z,
      radius: 0.18,
      group,
      flames,
      light,
      smoke,
      age: 0
    });

    this.callbacks.onAlert?.(
      `🔥 위험! 불이 켜진 ${sourceLabelKo}이(가) 넘어져 알코올에 불이 붙어 화재가 발생했습니다! 즉시 '🧯 소화 · 닦고 세우기' 버튼을 눌러 불을 끄세요!`,
      'blocked',
      'HAZARD_ALCOHOL_FIRE'
    );
    this.callbacks.onStateChanged?.();
  }

  /**
   * Snaps a vessel/tool cleanly onto a tripod's top wire gauze (or snaps an alcohol lamp right underneath the tripod!).
   */
  trySnapManifestDrop(
    dropped: SpawnedManifestInstance,
    allManifests: Map<string, SpawnedManifestInstance>
  ): string | null {
    const pos = dropped.group.position;

    // 1. Dropping Alcohol Lamp near Tripod -> slide right underneath the tripod!
    if (dropped.assetId === 'alcohol_lamp') {
      for (const other of allManifests.values()) {
        if (other.assetId !== 'tripod_gauze') continue;
        const d = Math.hypot(other.group.position.x - pos.x, other.group.position.z - pos.z);
        if (d < 0.24) {
          dropped.group.position.set(other.group.position.x, TABLE_TOP_Y, other.group.position.z);
          this.callbacks.onAlert?.('🔥 알코올램프를 삼발이 아래 중앙에 정확히 배치했습니다!', 'info');
          return 'aligned_lamp_under_tripod';
        }
      }
    }

    // 2. Dropping Gas Lighter near Alcohol Lamp -> spark & ignite!
    if (dropped.assetId === 'gas_lighter') {
      for (const other of allManifests.values()) {
        if (other.assetId !== 'alcohol_lamp') continue;
        const d = Math.hypot(other.group.position.x - pos.x, other.group.position.z - pos.z);
        if (d < 0.26) {
          dropped.glbCtrl?.triggerAction('spark');
          if (!other.glbCtrl?.isActionActive('ignite')) {
            other.glbCtrl?.triggerAction('ignite');
            this.callbacks.onAlert?.('⚡ 가스 점화기 불꽃으로 알코올램프에 불을 붙였습니다!', 'info');
            this.callbacks.onStateChanged?.();
            return 'ignited_lamp';
          }
        }
      }
    }

    // 3. Dropping Vessel or Flammable Object onto Tripod -> perch on top of the wire gauze!
    if (dropped.assetId !== 'tripod_gauze' && dropped.assetId !== 'alcohol_lamp') {
      for (const other of allManifests.values()) {
        if (other.assetId !== 'tripod_gauze') continue;
        const d = Math.hypot(other.group.position.x - pos.x, other.group.position.z - pos.z);
        if (d < 0.19) {
          const gauzeY = TABLE_TOP_Y + other.entry.targetHeightM * 0.99;
          dropped.group.position.set(other.group.position.x, gauzeY, other.group.position.z);
          const ts = this.ensureThermalState(dropped.instanceId);
          ts.mountedOnTripodId = other.instanceId;
          this.callbacks.onAlert?.(`⬆️ ${dropped.entry.name}을(를) 삼발이 쇠그물 위에 올려놓았습니다!`, 'info');
          this.callbacks.onStateChanged?.();
          return 'mounted_on_tripod';
        }
      }
      // Clear tripod mount if moved away
      const ts = this.thermalStates.get(dropped.instanceId);
      if (ts && ts.mountedOnTripodId) {
        ts.mountedOnTripodId = null;
        dropped.group.position.y = TABLE_TOP_Y;
      }
    }

    // 4. Dropping a Liquid Beaker/Flask near Funnel -> trigger filtration stream!
    if (HEATABLE_VESSEL_IDS.has(dropped.assetId)) {
      for (const other of allManifests.values()) {
        if (other.assetId !== 'funnel_filter') continue;
        const d = Math.hypot(other.group.position.x - pos.x, other.group.position.z - pos.z);
        if (d < 0.24) {
          this.triggerFunnelFiltration(dropped, other, allManifests);
          return 'filtered_through_funnel';
        }
      }
    }

    return null;
  }

  /**
   * Executes visible 3D funnel filtration pouring stream into a receiving beaker!
   */
  triggerFunnelFiltration(
    source: SpawnedManifestInstance,
    funnel: SpawnedManifestInstance,
    allManifests: Map<string, SpawnedManifestInstance>
  ): void {
    const fPos = funnel.group.position;
    // Show translucent pouring stream through funnel stem
    if (this.pourStreamMesh) {
      this.scene.remove(this.pourStreamMesh);
      this.pourStreamMesh.geometry.dispose();
      (this.pourStreamMesh.material as THREE.Material).dispose();
    }
    this.pourStreamMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.005, 0.004, 0.16, 10),
      new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.78, roughness: 0.08 })
    );
    this.pourStreamMesh.position.set(fPos.x, TABLE_TOP_Y + 0.10, fPos.z);
    this.scene.add(this.pourStreamMesh);
    this.pourStreamTimer = 1.8;

    // Drain source slightly and fill any nearby receiving vessel with clear filtrate!
    source.proceduralCtrl?.setLiquid?.(0.15, 0x74c0fc);
    let receiverFound = false;
    for (const other of allManifests.values()) {
      if (other.instanceId === source.instanceId || other.instanceId === funnel.instanceId) continue;
      if (!HEATABLE_VESSEL_IDS.has(other.assetId)) continue;
      const d = Math.hypot(other.group.position.x - fPos.x, other.group.position.z - fPos.z);
      if (d < 0.35) {
        other.proceduralCtrl?.setLiquid?.(0.65, 0xbae6fd);
        receiverFound = true;
        break;
      }
    }

    this.callbacks.onAlert?.(
      receiverFound
        ? `⏳ ${source.entry.name}의 용액을 깔때기 거름종이에 통과시켜 맑은 거른 용액을 아래 비커로 모았습니다!`
        : `⏳ ${source.entry.name}의 용액을 깔때기 거름종이로 걸러냈습니다! (아래에 빈 비커를 가까이 두면 거른 액체가 모입니다)`,
      'info'
    );
    this.callbacks.onStateChanged?.();
  }

  /**
   * Extinguishes all bench fires & burning objects and cools everything safely!
   */
  extinguishAllFires(allManifests: Map<string, SpawnedManifestInstance>): void {
    for (const f of this.fireZones) {
      this.scene.remove(f.group);
      f.smoke.dispose();
    }
    this.fireZones = [];

    for (const [id, ts] of this.thermalStates.entries()) {
      ts.isBurning = false;
      ts.isHeated = false;
      ts.isBoiling = false;
      ts.tempC = 25;
      if (ts.fireGroup) {
        ts.fireGroup.parent?.remove(ts.fireGroup);
        ts.fireGroup = undefined;
        ts.fireFlames = undefined;
      }
      if (ts.fireSmoke) {
        ts.fireSmoke.points.parent?.remove(ts.fireSmoke.points);
        ts.fireSmoke.dispose();
        ts.fireSmoke = undefined;
      }
      if (ts.steamParticles) {
        ts.steamParticles.setActive(false);
      }
      if (ts.tempBadge) {
        ts.tempBadge.visible = false;
      }
      // Also extinguish any alcohol lamp that was burning
      const inst = allManifests.get(id);
      if (inst?.assetId === 'alcohol_lamp' && inst.glbCtrl?.isActionActive('ignite')) {
        inst.glbCtrl.triggerAction('cap_cover');
      }
    }
    this.callbacks.onStateChanged?.();
  }

  pruneMissing(validIds: Set<string>): void {
    for (const [id, ts] of [...this.thermalStates.entries()]) {
      if (!validIds.has(id)) {
        ts.fireSmoke?.dispose();
        ts.steamParticles?.dispose();
        this.thermalStates.delete(id);
      }
    }
  }

  private ensureThermalState(id: string): ThermalObjectState {
    let st = this.thermalStates.get(id);
    if (!st) {
      st = {
        tempC: 25,
        isHeated: false,
        isBoiling: false,
        isBurning: false,
        isCharred: false,
        mountedOnTripodId: null
      };
      this.thermalStates.set(id, st);
    }
    return st;
  }

  private attachObjectFire(inst: SpawnedManifestInstance, ts: ThermalObjectState): void {
    if (ts.fireGroup) return;
    const fg = new THREE.Group();
    const h = Math.max(0.08, inst.entry.targetHeightM * 0.72);
    fg.position.set(0, h, 0);
    const flames: THREE.Mesh[] = [];
    for (const [ox, oz, sc, col] of [
      [0, 0, 1.05, 0xff5a00],
      [0.03, 0.02, 0.8, 0xffb703],
      [-0.03, -0.02, 0.85, 0xe63946]
    ] as const) {
      const m = new THREE.Mesh(
        this.flameGeo,
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9 })
      );
      m.position.set(ox, 0.03 * sc, oz);
      m.scale.set(sc, sc * 1.1, sc);
      m.raycast = () => {};
      fg.add(m);
      flames.push(m);
    }
    const smoke = new LabParticleSystem({ mode: 'smoke', colorHex: 0x222226, count: 28, spreadRadius: 0.07, riseHeight: 0.34 });
    smoke.points.position.set(0, h + 0.04, 0);
    inst.group.add(fg, smoke.points);
    ts.fireGroup = fg;
    ts.fireFlames = flames;
    ts.fireSmoke = smoke;

    // Char the object's opaque meshes dark so the student visually sees it burned!
    inst.group.traverse((ch) => {
      const mesh = ch as THREE.Mesh;
      if (mesh.isMesh && mesh.name !== '__hitbox__' && !flames.includes(mesh)) {
        const mat = mesh.material as THREE.MeshStandardMaterial;
        if (mat && mat.color && !mat.transparent) {
          mat.color.multiplyScalar(0.32);
        }
      }
    });
  }

  private ensureTempBadge(inst: SpawnedManifestInstance, ts: ThermalObjectState): void {
    if (ts.tempBadge) return;
    const el = document.createElement('div');
    el.className = 'css2d-hover-bubble';
    el.style.fontSize = '12px';
    el.style.padding = '3px 8px';
    const badge = new CSS2DObject(el);
    badge.position.set(0, inst.entry.targetHeightM + 0.06, 0);
    inst.group.add(badge);
    ts.tempBadge = badge;
    ts.tempBadgeEl = el;
  }

  update(dt: number, elapsed: number, allManifests: Map<string, SpawnedManifestInstance>): void {
    const safeDt = Math.min(0.05, dt);
    if (this.lighterCooldown > 0) this.lighterCooldown = Math.max(0, this.lighterCooldown - safeDt);

    // 1. Animate pouring stream timer
    if (this.pourStreamTimer > 0) {
      this.pourStreamTimer = Math.max(0, this.pourStreamTimer - safeDt);
      if (this.pourStreamTimer === 0 && this.pourStreamMesh) {
        this.scene.remove(this.pourStreamMesh);
        this.pourStreamMesh.geometry.dispose();
        (this.pourStreamMesh.material as THREE.Material).dispose();
        this.pourStreamMesh = null;
      }
    }

    // 2. Collect all active heat sources (lit alcohol lamps + active bench fire zones)
    const heatSources: Array<{ x: number; z: number; radius: number; power: number; isOpenFire: boolean }> = [];
    const tripods: SpawnedManifestInstance[] = [];
    const magnets: SpawnedManifestInstance[] = [];
    const compasses: SpawnedManifestInstance[] = [];
    const litFlashlights: SpawnedManifestInstance[] = [];
    const prisms: SpawnedManifestInstance[] = [];

    for (const inst of allManifests.values()) {
      if (inst.assetId === 'alcohol_lamp' && inst.glbCtrl?.isActionActive('ignite')) {
        heatSources.push({
          x: inst.group.position.x,
          z: inst.group.position.z,
          radius: 0.22,
          power: 1.0,
          isOpenFire: true
        });
      } else if (inst.assetId === 'tripod_gauze') {
        tripods.push(inst);
      } else if (inst.assetId === 'bar_magnet' || inst.assetId === 'horseshoe_magnet') {
        magnets.push(inst);
      } else if (inst.assetId === 'compass') {
        compasses.push(inst);
      } else if (inst.assetId === 'flashlight' && inst.glbCtrl?.isActionActive('beam')) {
        litFlashlights.push(inst);
      } else if (inst.assetId === 'prism') {
        prisms.push(inst);
      }
    }

    for (const f of this.fireZones) {
      f.age += safeDt;
      f.smoke.update(safeDt, elapsed);
      f.light.intensity = 3.2 + Math.sin(elapsed * 22 + f.age) * 1.1;
      f.flames.forEach((fl, idx) => {
        const flick = 0.85 + Math.sin(elapsed * 18 + idx * 2.1) * 0.22;
        fl.scale.y = flick * (1.05 + (idx === 0 ? 0.3 : 0));
      });
      heatSources.push({ x: f.x, z: f.z, radius: f.radius + 0.08, power: 1.6, isOpenFire: true });
    }

    // 3. Check Tripods heated by an Alcohol Lamp underneath -> glow ceramic gauze & propagate heat upward!
    const heatedTripodIds = new Set<string>();
    for (const tp of tripods) {
      let hasLampUnder = tp.glbCtrl?.isActionActive('heat_on') ?? false;
      for (const hs of heatSources) {
        if (Math.hypot(tp.group.position.x - hs.x, tp.group.position.z - hs.z) < 0.22) {
          hasLampUnder = true;
          break;
        }
      }
      if (hasLampUnder) {
        heatedTripodIds.add(tp.instanceId);
        // Make the tripod's ceramic gauze glow warm red-orange!
        tp.group.traverse((ch) => {
          const m = ch as THREE.Mesh;
          if (m.isMesh && m.name.toLowerCase().includes('ceramic')) {
            const mat = m.material as THREE.MeshStandardMaterial;
            if (mat && mat.emissive) {
              mat.emissive.setHex(0xff4500);
              mat.emissiveIntensity = 0.75 + Math.sin(elapsed * 6) * 0.2;
            }
          }
        });
      }
    }

    // 4. Update Thermal Heating, Boiling, Thermometer Readings & Flammable Ignition on EVERY Manifest Instance!
    let highestNearbyHeatC = 25;
    for (const inst of allManifests.values()) {
      if (inst.assetId === 'alcohol_lamp' || inst.assetId === 'tripod_gauze') continue;

      const ts = this.ensureThermalState(inst.instanceId);
      let receivingHeatPower = 0;

      // Check if perched on a heated tripod
      if (ts.mountedOnTripodId && heatedTripodIds.has(ts.mountedOnTripodId)) {
        receivingHeatPower = 1.35;
      } else {
        // Check proximity to open flame / bench fire / heated tripod
        for (const hs of heatSources) {
          const d = Math.hypot(inst.group.position.x - hs.x, inst.group.position.z - hs.z);
          if (d < hs.radius) {
            receivingHeatPower = Math.max(receivingHeatPower, hs.power * (1 - d / (hs.radius * 1.15)));
          }
        }
        for (const tp of tripods) {
          if (!heatedTripodIds.has(tp.instanceId)) continue;
          const d = Math.hypot(inst.group.position.x - tp.group.position.x, inst.group.position.z - tp.group.position.z);
          if (d < 0.16 && inst.group.position.y >= TABLE_TOP_Y + 0.1) {
            receivingHeatPower = Math.max(receivingHeatPower, 1.35);
          }
        }
      }

      ts.isHeated = receivingHeatPower > 0.12;
      if (ts.isHeated) {
        const maxT = FLAMMABLE_ASSET_IDS.has(inst.assetId) ? 260 : 100;
        ts.tempC = Math.min(maxT, ts.tempC + receivingHeatPower * 16.5 * safeDt);
      } else if (!ts.isBurning) {
        ts.tempC = Math.max(25, ts.tempC - 4.5 * safeDt);
      }

      if (ts.tempC > highestNearbyHeatC) highestNearbyHeatC = ts.tempC;

      // Liquid vessel boiling + steam & bubble particles!
      if (HEATABLE_VESSEL_IDS.has(inst.assetId)) {
        const wasBoiling = ts.isBoiling;
        ts.isBoiling = ts.tempC >= 95;
        if (ts.tempC >= 60) {
          inst.proceduralCtrl?.setReactionEffect?.(ts.isBoiling ? 'bubbles' : 'steam', ts.isBoiling ? 0xffffff : 0xeaf6ff);
        } else if (wasBoiling && ts.tempC < 58) {
          inst.proceduralCtrl?.setReactionEffect?.(null);
        }
      }

      // Flammable object ignition & charring!
      if (FLAMMABLE_ASSET_IDS.has(inst.assetId) && !ts.isBurning && ts.tempC >= 115) {
        ts.isBurning = true;
        ts.isCharred = true;
        this.attachObjectFire(inst, ts);
        this.callbacks.onAlert?.(
          `🔥 화재 주의! 가연성 물체인 '${inst.entry.name}'이(가) 열기에 불이 붙어 타버렸습니다! 즉시 '🧯 소화 · 닦고 세우기'로 불을 끄세요!`,
          'blocked',
          'HAZARD_FLAMMABLE_FIRE'
        );
        this.callbacks.onStateChanged?.();
      }

      // Animate object's own fire if burning
      if (ts.isBurning && ts.fireFlames) {
        ts.fireSmoke?.update(safeDt, elapsed);
        ts.fireFlames.forEach((fl, idx) => {
          fl.scale.y = 0.85 + Math.sin(elapsed * 20 + idx * 1.9) * 0.25;
        });
      }

      // Show crisp floating temperature/status badge when noticeably warm or burning
      if (ts.tempC >= 30 || ts.isBurning) {
        this.ensureTempBadge(inst, ts);
        if (ts.tempBadge && ts.tempBadgeEl) {
          ts.tempBadge.visible = true;
          ts.tempBadgeEl.textContent = ts.isBurning
            ? `🔥 연소 중! (${ts.tempC.toFixed(0)}°C)`
            : ts.isBoiling
            ? `🫧 끓는 중! ${ts.tempC.toFixed(1)}°C`
            : `🌡️ ${ts.tempC.toFixed(1)}°C${ts.isHeated ? ' 🔥' : ''}`;
          ts.tempBadgeEl.style.borderColor = ts.isBurning ? '#e03131' : ts.isHeated ? '#ff922b' : '#263238';
        }
      } else if (ts.tempBadge) {
        ts.tempBadge.visible = false;
      }

      // Real-time Thermometer reacts to nearby heated vessels or flames!
      if (inst.assetId === 'thermometer') {
        let localTemp = 25;
        for (const other of allManifests.values()) {
          if (other.instanceId === inst.instanceId) continue;
          const d = Math.hypot(other.group.position.x - inst.group.position.x, other.group.position.z - inst.group.position.z);
          if (d < 0.24) {
            const oTs = this.thermalStates.get(other.instanceId);
            if (oTs) localTemp = Math.max(localTemp, oTs.tempC);
            if (other.assetId === 'alcohol_lamp' && other.glbCtrl?.isActionActive('ignite')) {
              localTemp = Math.max(localTemp, 92);
            }
          }
        }
        inst.proceduralCtrl?.setTemperatureC?.(localTemp);
      }
    }

    // 5. Magnet <-> Compass continuous magnetic field deflection!
    for (const comp of compasses) {
      let nearestMag: SpawnedManifestInstance | null = null;
      let nearestDist = 0.55;
      for (const mag of magnets) {
        const d = Math.hypot(mag.group.position.x - comp.group.position.x, mag.group.position.z - comp.group.position.z);
        if (d < nearestDist) {
          nearestDist = d;
          nearestMag = mag;
        }
      }
      if (nearestMag) {
        const angle = Math.atan2(
          nearestMag.group.position.x - comp.group.position.x,
          nearestMag.group.position.z - comp.group.position.z
        );
        comp.group.rotation.y = THREE.MathUtils.lerp(comp.group.rotation.y, angle, Math.min(1, safeDt * 7));
      }
    }

    // 6. Lit Flashlight <-> Prism 7-color Rainbow Spectrum Beam!
    let activePrism: SpawnedManifestInstance | null = null;
    for (const fl of litFlashlights) {
      for (const pr of prisms) {
        const d = Math.hypot(fl.group.position.x - pr.group.position.x, fl.group.position.z - pr.group.position.z);
        if (d < 0.45) {
          activePrism = pr;
          break;
        }
      }
    }
    if (activePrism) {
      if (!this.rainbowGroup) {
        this.rainbowGroup = new THREE.Group();
        const spectrum = [0xff2a2a, 0xff8c00, 0xffe600, 0x22c55e, 0x0ea5e9, 0x3b82f6, 0x8b5cf6];
        spectrum.forEach((col, i) => {
          const ray = new THREE.Mesh(
            new THREE.PlaneGeometry(0.45, 0.016),
            new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false })
          );
          ray.rotation.x = -Math.PI / 2;
          const spread = (i - 3) * 0.075;
          ray.rotation.z = spread;
          ray.position.set(0.24, 0.032, spread * 0.25);
          this.rainbowGroup!.add(ray);
        });
        this.scene.add(this.rainbowGroup);
      }
      this.rainbowGroup.visible = true;
      this.rainbowGroup.position.copy(activePrism.group.position);
    } else if (this.rainbowGroup) {
      this.rainbowGroup.visible = false;
    }
  }

  dispose(): void {
    for (const f of this.fireZones) {
      this.scene.remove(f.group);
      f.smoke.dispose();
    }
    this.fireZones = [];
    for (const ts of this.thermalStates.values()) {
      ts.fireSmoke?.dispose();
      ts.steamParticles?.dispose();
    }
    this.thermalStates.clear();
    if (this.rainbowGroup) {
      this.scene.remove(this.rainbowGroup);
      this.rainbowGroup = null;
    }
    if (this.pourStreamMesh) {
      this.scene.remove(this.pourStreamMesh);
      this.pourStreamMesh = null;
    }
    this.flameGeo.dispose();
  }
}
