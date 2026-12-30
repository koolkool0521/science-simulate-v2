import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import {
  getMaterialProfileForAsset,
  type MaterialThermalProfile,
  stepMaterialThermodynamics
} from '../core/materialPhysics.ts';
import type { LabObject } from '../core/types.ts';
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
  profile: MaterialThermalProfile;
  isHeated: boolean;
  isEvaporating: boolean;
  isBoiling: boolean;
  isMelting: boolean;
  isBurning: boolean;
  isCharred: boolean;
  dryBoilWarned: boolean;
  meltWarned: boolean;
  mountedOnTripodId: string | null;
  mountedOnHotplateId: string | null;
  tempBadge?: CSS2DObject;
  tempBadgeEl?: HTMLDivElement;
  fireGroup?: THREE.Group;
  fireFlames?: THREE.Mesh[];
  fireSmoke?: LabParticleSystem;
  meltSmoke?: LabParticleSystem;
}

export interface EngineExternalHeatTarget {
  id: string;
  obj: LabObject;
  group: THREE.Object3D;
}

export interface ToolInteractionCallbacks {
  onAlert?: (
    messageKo: string,
    severity: 'info' | 'warning' | 'blocked',
    hazardCode?: 'HAZARD_ALCOHOL_FIRE' | 'HAZARD_FLAMMABLE_FIRE'
  ) => void;
  onStateChanged?: () => void;
  onManifestLiquidEvaporated?: (instanceId: string, nextFraction: number) => void;
  onEngineThermalSync?: (id: string, nextTempC: number, evaporated_g: number) => void;
}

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
 * Unified Universal Material Thermodynamics, Phase-Change, Fire Propagation & Cross-Tool Interaction Engine.
 * Drives gradual temperature evolution, boiling/evaporation, plastic melting/warping, ignition-point combustion,
 * hotplate <-> manifest heating, alcohol lamp <-> engine heating, filtration, magnet-compass, and prism rainbow!
 */
export class ToolInteractionSystem {
  private scene: THREE.Scene;
  private callbacks: ToolInteractionCallbacks;
  private thermalStates = new Map<string, ThermalObjectState>();
  private fireZones: BenchFireZone[] = [];
  private fireCounter = 0;

  private rainbowGroup: THREE.Group | null = null;
  private pourStreamMesh: THREE.Mesh | null = null;
  private pourStreamTimer = 0;
  private hudRefreshAccum = 0;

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
    const p = getMaterialProfileForAsset(assetId);
    return p.ignitionPoint_C !== null || p.flashPoint_C !== null;
  }

  isHeatableVessel(assetId: string): boolean {
    return HEATABLE_VESSEL_IDS.has(assetId);
  }

  spawnBenchAlcoholFire(x: number, z: number, sourceLabelKo: string): void {
    for (const f of this.fireZones) {
      if (Math.hypot(f.x - x, f.z - z) < 0.14) return;
    }

    const group = new THREE.Group();
    group.position.set(x, TABLE_TOP_Y + 0.004, z);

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
      const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.88 });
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
      radius: 0.22,
      group,
      flames,
      light,
      smoke,
      age: 0
    });

    this.callbacks.onAlert?.(
      `🔥 위험! 불이 켜진 ${sourceLabelKo}이(가) 넘어져 알코올(인화점 13℃)에 불이 붙어 화재가 발생했습니다! 즉시 '🧯 소화 · 닦고 세우기' 버튼을 눌러 불을 끄세요!`,
      'blocked',
      'HAZARD_ALCOHOL_FIRE'
    );
    this.callbacks.onStateChanged?.();
  }

  trySnapManifestDrop(
    dropped: SpawnedManifestInstance,
    allManifests: Map<string, SpawnedManifestInstance>,
    engineObjects?: EngineExternalHeatTarget[]
  ): string | null {
    const pos = dropped.group.position;

    // 1. Alcohol Lamp -> under Tripod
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

    // 2. Gas Lighter -> near Alcohol Lamp -> spark & ignite!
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

    // 3. Drop onto Engine Hotplate!
    if (engineObjects && dropped.assetId !== 'tripod_gauze') {
      for (const eng of engineObjects) {
        if (eng.obj.type !== 'hotplate') continue;
        const d = Math.hypot(eng.group.position.x - pos.x, eng.group.position.z - pos.z);
        if (d < 0.19) {
          dropped.group.position.set(eng.group.position.x, TABLE_TOP_Y + 0.088, eng.group.position.z);
          const ts = this.ensureThermalState(dropped.instanceId, dropped.assetId);
          ts.mountedOnHotplateId = eng.id;
          ts.mountedOnTripodId = null;
          this.callbacks.onAlert?.(`🔥 ${dropped.entry.name}을(를) 전기 가열판 위에 올렸습니다! 가열판 출력을 높이면 온도가 서서히 올라갑니다.`, 'info');
          this.callbacks.onStateChanged?.();
          return 'mounted_on_hotplate';
        }
      }
    }

    // 4. Drop onto Tripod gauze!
    if (dropped.assetId !== 'tripod_gauze' && dropped.assetId !== 'alcohol_lamp') {
      for (const other of allManifests.values()) {
        if (other.assetId !== 'tripod_gauze') continue;
        const d = Math.hypot(other.group.position.x - pos.x, other.group.position.z - pos.z);
        if (d < 0.19) {
          const gauzeY = TABLE_TOP_Y + other.entry.targetHeightM * 0.99;
          dropped.group.position.set(other.group.position.x, gauzeY, other.group.position.z);
          const ts = this.ensureThermalState(dropped.instanceId, dropped.assetId);
          ts.mountedOnTripodId = other.instanceId;
          ts.mountedOnHotplateId = null;
          this.callbacks.onAlert?.(`⬆️ ${dropped.entry.name}을(를) 삼발이 쇠그물 위에 올려놓았습니다!`, 'info');
          this.callbacks.onStateChanged?.();
          return 'mounted_on_tripod';
        }
      }
      const ts = this.thermalStates.get(dropped.instanceId);
      if (ts && (ts.mountedOnTripodId || ts.mountedOnHotplateId)) {
        ts.mountedOnTripodId = null;
        ts.mountedOnHotplateId = null;
        dropped.group.position.y = TABLE_TOP_Y;
      }
    }

    // 5. Beaker/Flask near Funnel -> filtration!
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

  triggerFunnelFiltration(
    source: SpawnedManifestInstance,
    funnel: SpawnedManifestInstance,
    allManifests: Map<string, SpawnedManifestInstance>
  ): void {
    const fPos = funnel.group.position;
    if (this.pourStreamMesh) {
      this.scene.remove(this.pourStreamMesh);
      this.pourStreamMesh.geometry.dispose();
      (this.pourStreamMesh.material as THREE.Material).dispose();
    }
    this.pourStreamMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.005, 0.004, 0.16, 10),
      new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.78, roughness: 0.08 })
    );
    this.pourStreamMesh.position.set(fPos.x, TABLE_TOP_Y + 0.1, fPos.z);
    this.scene.add(this.pourStreamMesh);
    this.pourStreamTimer = 1.8;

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
      ts.isEvaporating = false;
      ts.isMelting = false;
      ts.dryBoilWarned = false;
      ts.meltWarned = false;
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
      if (ts.meltSmoke) {
        ts.meltSmoke.points.parent?.remove(ts.meltSmoke.points);
        ts.meltSmoke.dispose();
        ts.meltSmoke = undefined;
      }
      if (ts.tempBadge) {
        ts.tempBadge.visible = false;
      }
      const inst = allManifests.get(id);
      if (inst) {
        inst.group.scale.set(1, 1, 1);
        inst.proceduralCtrl?.setReactionEffect?.(null);
        if (inst.assetId === 'alcohol_lamp' && inst.glbCtrl?.isActionActive('ignite')) {
          inst.glbCtrl.triggerAction('cap_cover');
        }
      }
    }
    this.callbacks.onStateChanged?.();
  }

  pruneMissing(validIds: Set<string>): void {
    for (const [id, ts] of [...this.thermalStates.entries()]) {
      if (!validIds.has(id)) {
        ts.fireSmoke?.dispose();
        ts.meltSmoke?.dispose();
        this.thermalStates.delete(id);
      }
    }
  }

  private ensureThermalState(id: string, assetIdOrType: string): ThermalObjectState {
    let st = this.thermalStates.get(id);
    if (!st) {
      st = {
        tempC: 25,
        profile: getMaterialProfileForAsset(assetIdOrType),
        isHeated: false,
        isEvaporating: false,
        isBoiling: false,
        isMelting: false,
        isBurning: false,
        isCharred: false,
        dryBoilWarned: false,
        meltWarned: false,
        mountedOnTripodId: null,
        mountedOnHotplateId: null
      };
      this.thermalStates.set(id, st);
    }
    return st;
  }

  private attachObjectFire(group: THREE.Object3D, heightM: number, ts: ThermalObjectState): void {
    if (ts.fireGroup) return;
    const fg = new THREE.Group();
    const h = Math.max(0.08, heightM * 0.72);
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
    group.add(fg, smoke.points);
    ts.fireGroup = fg;
    ts.fireFlames = flames;
    ts.fireSmoke = smoke;

    group.traverse((ch) => {
      const mesh = ch as THREE.Mesh;
      if (mesh.isMesh && mesh.name !== '__hitbox__' && !flames.includes(mesh)) {
        const mat = mesh.material as THREE.MeshStandardMaterial;
        if (mat && mat.color && !mat.transparent) {
          mat.color.multiplyScalar(0.32);
        }
      }
    });
  }

  private ensureTempBadge(group: THREE.Object3D, heightM: number, ts: ThermalObjectState): void {
    if (ts.tempBadge) return;
    const el = document.createElement('div');
    el.className = 'css2d-hover-bubble';
    el.style.fontSize = '12px';
    el.style.padding = '3px 8px';
    const badge = new CSS2DObject(el);
    badge.position.set(0, heightM + 0.06, 0);
    group.add(badge);
    ts.tempBadge = badge;
    ts.tempBadgeEl = el;
  }

  update(
    dt: number,
    elapsed: number,
    allManifests: Map<string, SpawnedManifestInstance>,
    manifestLiquids: Map<string, { fraction: number; colorHex: number }>,
    engineObjects: EngineExternalHeatTarget[] = []
  ): void {
    const safeDt = Math.min(0.05, dt);

    if (this.pourStreamTimer > 0) {
      this.pourStreamTimer = Math.max(0, this.pourStreamTimer - safeDt);
      if (this.pourStreamTimer === 0 && this.pourStreamMesh) {
        this.scene.remove(this.pourStreamMesh);
        this.pourStreamMesh.geometry.dispose();
        (this.pourStreamMesh.material as THREE.Material).dispose();
        this.pourStreamMesh = null;
      }
    }

    // 1. Gather ALL unified heat sources across BOTH Engine (hotplate-1) and Manifest (lamp, volcano, fires, burning objects!)
    interface HeatSource {
      id: string;
      x: number;
      z: number;
      radius: number;
      power_W: number;
      isOpenFlame: boolean;
    }
    const heatSources: HeatSource[] = [];
    const tripods: SpawnedManifestInstance[] = [];
    const magnets: SpawnedManifestInstance[] = [];
    const compasses: SpawnedManifestInstance[] = [];
    const litFlashlights: SpawnedManifestInstance[] = [];
    const prisms: SpawnedManifestInstance[] = [];

    // Engine Hotplates (power_W > 0)!
    const activeHotplates = new Map<string, { x: number; z: number; power_W: number }>();
    for (const eng of engineObjects) {
      if (eng.obj.type === 'hotplate' && (eng.obj.meta.power_W ?? 0) > 5) {
        const pw = eng.obj.meta.power_W ?? 0;
        activeHotplates.set(eng.id, { x: eng.group.position.x, z: eng.group.position.z, power_W: pw });
        heatSources.push({
          id: eng.id,
          x: eng.group.position.x,
          z: eng.group.position.z,
          radius: 0.28,
          power_W: pw,
          isOpenFlame: false
        });
      }
    }

    for (const inst of allManifests.values()) {
      if (inst.assetId === 'alcohol_lamp' && inst.glbCtrl?.isActionActive('ignite')) {
        heatSources.push({
          id: inst.instanceId,
          x: inst.group.position.x,
          z: inst.group.position.z,
          radius: 0.28,
          power_W: 380,
          isOpenFlame: true
        });
      } else if (inst.assetId === 'volcano_model' && inst.glbCtrl?.isActionActive('erupt')) {
        heatSources.push({
          id: inst.instanceId,
          x: inst.group.position.x,
          z: inst.group.position.z,
          radius: 0.34,
          power_W: 520,
          isOpenFlame: true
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

      // Burning objects also radiate heat to neighbors (fire spread)!
      const ts = this.thermalStates.get(inst.instanceId);
      if (ts?.isBurning) {
        heatSources.push({
          id: inst.instanceId,
          x: inst.group.position.x,
          z: inst.group.position.z,
          radius: 0.26,
          power_W: 340,
          isOpenFlame: true
        });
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
      heatSources.push({ id: f.id, x: f.x, z: f.z, radius: f.radius + 0.14, power_W: 560, isOpenFlame: true });
    }

    // 2. Heated Tripods (from lamp or fire underneath)
    const heatedTripodPower = new Map<string, number>();
    for (const tp of tripods) {
      let pw = tp.glbCtrl?.isActionActive('heat_on') ? 340 : 0;
      for (const hs of heatSources) {
        if (hs.id === tp.instanceId) continue;
        if (Math.hypot(tp.group.position.x - hs.x, tp.group.position.z - hs.z) < 0.24) {
          pw = Math.max(pw, hs.power_W * 1.1);
        }
      }
      if (pw > 20) {
        heatedTripodPower.set(tp.instanceId, pw);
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

    let anyThermalChanged = false;

    // 3. Step Material Thermodynamics on EVERY Manifest Instance!
    for (const inst of allManifests.values()) {
      if (inst.assetId === 'alcohol_lamp' || inst.assetId === 'tripod_gauze') continue;

      const ts = this.ensureThermalState(inst.instanceId, inst.assetId);
      let heatPower_W = 0;
      let directFlame = false;

      if (ts.mountedOnTripodId && heatedTripodPower.has(ts.mountedOnTripodId)) {
        heatPower_W = heatedTripodPower.get(ts.mountedOnTripodId)!;
        directFlame = true;
      } else if (ts.mountedOnHotplateId && activeHotplates.has(ts.mountedOnHotplateId)) {
        heatPower_W = activeHotplates.get(ts.mountedOnHotplateId)!.power_W * 1.15;
      } else {
        for (const hs of heatSources) {
          if (hs.id === inst.instanceId) continue;
          const d = Math.hypot(inst.group.position.x - hs.x, inst.group.position.z - hs.z);
          if (d < hs.radius) {
            const falloff = Math.max(0.12, 1 - d / (hs.radius * 1.05));
            heatPower_W = Math.max(heatPower_W, hs.power_W * falloff);
            if (hs.isOpenFlame && d < 0.16) directFlame = true;
          }
        }
        for (const tp of tripods) {
          const tpw = heatedTripodPower.get(tp.instanceId);
          if (!tpw) continue;
          const d = Math.hypot(inst.group.position.x - tp.group.position.x, inst.group.position.z - tp.group.position.z);
          if (d < 0.17 && inst.group.position.y >= TABLE_TOP_Y + 0.1) {
            heatPower_W = Math.max(heatPower_W, tpw);
            directFlame = true;
          }
        }
      }

      const liqState = manifestLiquids.get(inst.instanceId);
      const isVessel = HEATABLE_VESSEL_IDS.has(inst.assetId);
      const curLiqMass_g = isVessel && liqState ? liqState.fraction * 180 : 0;

      const stepOut = stepMaterialThermodynamics({
        tempC: ts.tempC,
        heatPower_W: ts.isBurning ? Math.max(heatPower_W, 420) : heatPower_W,
        directFlameContact: directFlame,
        profile: ts.profile,
        liquidMass_g: curLiqMass_g,
        dt_s: safeDt
      });

      if (Math.abs(stepOut.nextTempC - ts.tempC) > 0.05) anyThermalChanged = true;
      ts.tempC = stepOut.nextTempC;
      ts.isHeated = heatPower_W > 18;
      ts.isEvaporating = stepOut.isEvaporating;
      ts.isBoiling = stepOut.isBoiling;
      ts.isMelting = stepOut.isMelting;

      // Apply real gradual evaporation to vessel liquid mesh!
      if (isVessel && liqState && stepOut.evaporated_g > 0.001) {
        const nextMass = Math.max(0, curLiqMass_g - stepOut.evaporated_g);
        const nextFrac = nextMass / 180;
        liqState.fraction = nextFrac;
        inst.proceduralCtrl?.setLiquid?.(nextFrac, liqState.colorHex);
        this.callbacks.onManifestLiquidEvaporated?.(inst.instanceId, nextFrac);
        if (nextFrac <= 0.01 && !ts.dryBoilWarned && heatPower_W > 50) {
          ts.dryBoilWarned = true;
          this.callbacks.onAlert?.(
            `⚠️ ${inst.entry.name}의 액체가 모두 증발해 비었습니다! 빈 유리 용기를 계속 가열하면 열충격으로 깨질 수 있습니다.`,
            'warning'
          );
        }
      }

      // Vessel boiling/steam particles
      if (isVessel) {
        if (ts.isBoiling && (liqState?.fraction ?? 0) > 0.01) {
          inst.proceduralCtrl?.setReactionEffect?.('bubbles', 0xffffff);
        } else if (ts.isEvaporating && (liqState?.fraction ?? 0) > 0.01) {
          inst.proceduralCtrl?.setReactionEffect?.('steam', 0xeaf6ff);
        } else if (ts.tempC < 55) {
          inst.proceduralCtrl?.setReactionEffect?.(null);
        }
      }

      // Plastic softening / warping above meltingPoint_C (155°C)!
      if (ts.isMelting && !ts.isBurning) {
        const meltDepth = Math.min(0.28, (ts.tempC - (ts.profile.meltingPoint_C ?? 155)) * 0.003);
        inst.group.scale.set(1 + meltDepth * 0.45, Math.max(0.74, 1 - meltDepth), 1 + meltDepth * 0.45);
        if (!ts.meltSmoke) {
          ts.meltSmoke = new LabParticleSystem({ mode: 'smoke', colorHex: 0x94a3b8, count: 18, spreadRadius: 0.05, riseHeight: 0.25 });
          ts.meltSmoke.points.position.set(0, inst.entry.targetHeightM * 0.8, 0);
          inst.group.add(ts.meltSmoke.points);
        }
        ts.meltSmoke.update(safeDt, elapsed);
        if (!ts.meltWarned) {
          ts.meltWarned = true;
          this.callbacks.onAlert?.(
            `⚠️ 열변형 주의! ${inst.entry.name}(${ts.profile.nameKo})이(가) 연화점(${ts.profile.meltingPoint_C}℃)을 넘어 녹으며 변형되고 있습니다!`,
            'warning'
          );
        }
      }

      // Spontaneous Ignition at Material Ignition/Flash Point!
      if (!ts.isBurning && stepOut.shouldIgnite) {
        ts.isBurning = true;
        ts.isCharred = true;
        this.attachObjectFire(inst.group, inst.entry.targetHeightM, ts);
        const ptLabel = directFlame && ts.profile.flashPoint_C ? `인화점 ${ts.profile.flashPoint_C}℃` : `발화점 ${ts.profile.ignitionPoint_C}℃`;
        this.callbacks.onAlert?.(
          `🔥 화재 발생! '${inst.entry.name}'(${ts.profile.nameKo})이(가) ${ptLabel}에 도달해 불이 붙어 타버렸습니다! 즉시 '🧯 소화 · 닦고 세우기'로 불을 끄세요!`,
          'blocked',
          'HAZARD_FLAMMABLE_FIRE'
        );
        this.callbacks.onStateChanged?.();
      }

      if (ts.isBurning && ts.fireFlames) {
        ts.fireSmoke?.update(safeDt, elapsed);
        ts.fireFlames.forEach((fl, idx) => {
          fl.scale.y = 0.85 + Math.sin(elapsed * 20 + idx * 1.9) * 0.25;
        });
      }

      // Crisp CSS2D floating live temperature & phase badge
      if (ts.tempC >= 30 || ts.isBurning || ts.isMelting) {
        this.ensureTempBadge(inst.group, inst.entry.targetHeightM, ts);
        if (ts.tempBadge && ts.tempBadgeEl) {
          ts.tempBadge.visible = true;
          const liqPct = isVessel && liqState ? ` · ${Math.round(liqState.fraction * 100)}%` : '';
          ts.tempBadgeEl.textContent = ts.isBurning
            ? `🔥 연소 중! ${ts.tempC.toFixed(0)}℃`
            : ts.isMelting
            ? `🫠 열변형! ${ts.tempC.toFixed(0)}℃`
            : ts.isBoiling
            ? `🫧 끓음·증발 ${ts.tempC.toFixed(1)}℃${liqPct}`
            : ts.isEvaporating
            ? `☁️ 증발 중 ${ts.tempC.toFixed(1)}℃${liqPct}`
            : `🌡️ ${ts.tempC.toFixed(1)}℃${ts.isHeated ? ' 🔥' : ''}`;
          ts.tempBadgeEl.style.borderColor = ts.isBurning ? '#e03131' : ts.isMelting ? '#f59f00' : ts.isHeated ? '#ff922b' : '#263238';
        }
      } else if (ts.tempBadge) {
        ts.tempBadge.visible = false;
      }

      // Real-time Thermometer reads nearest hot object/flame/hotplate!
      if (inst.assetId === 'thermometer') {
        let localTemp = 25;
        for (const other of allManifests.values()) {
          if (other.instanceId === inst.instanceId) continue;
          const d = Math.hypot(other.group.position.x - inst.group.position.x, other.group.position.z - inst.group.position.z);
          if (d < 0.24) {
            const oTs = this.thermalStates.get(other.instanceId);
            if (oTs) localTemp = Math.max(localTemp, oTs.tempC);
            if (other.assetId === 'alcohol_lamp' && other.glbCtrl?.isActionActive('ignite')) {
              localTemp = Math.max(localTemp, 96);
            }
          }
        }
        for (const hp of activeHotplates.values()) {
          if (Math.hypot(hp.x - inst.group.position.x, hp.z - inst.group.position.z) < 0.24) {
            localTemp = Math.max(localTemp, 98);
          }
        }
        inst.proceduralCtrl?.setTemperatureC?.(localTemp);
      }
    }

    // 4. Also radiate heat from flames/fires/hotplates into Engine LabObjects (beakers, cups, bottles)!
    for (const eng of engineObjects) {
      if (eng.obj.type === 'hotplate' || eng.obj.type === 'cart') continue;
      let heatW = 0;
      let directFlame = false;
      for (const hs of heatSources) {
        if (hs.id === eng.id) continue;
        const d = Math.hypot(eng.group.position.x - hs.x, eng.group.position.z - hs.z);
        if (d < hs.radius) {
          const falloff = Math.max(0.15, 1 - d / (hs.radius * 1.05));
          heatW = Math.max(heatW, hs.power_W * falloff);
          if (hs.isOpenFlame && d < 0.16) directFlame = true;
        }
      }
      const ts = this.ensureThermalState(eng.id, eng.obj.type);
      const curTempC = eng.obj.temp_K - 273.15;
      if (heatW > 12 || curTempC > 26.5) {
        const liqMass = eng.obj.contents.reduce((s, c) => s + c.mass_g, 0);
        const out = stepMaterialThermodynamics({
          tempC: curTempC,
          heatPower_W: heatW,
          directFlameContact: directFlame,
          profile: ts.profile,
          liquidMass_g: liqMass,
          dt_s: safeDt
        });
        ts.tempC = out.nextTempC;
        ts.isHeated = heatW > 15;
        ts.isBoiling = out.isBoiling;
        ts.isEvaporating = out.isEvaporating;
        if (Math.abs(out.nextTempC - curTempC) > 0.02 || out.evaporated_g > 0.001) {
          this.callbacks.onEngineThermalSync?.(eng.id, out.nextTempC, out.evaporated_g);
        }
        if (!ts.isBurning && out.shouldIgnite) {
          ts.isBurning = true;
          ts.isCharred = true;
          this.attachObjectFire(eng.group, 0.15, ts);
          this.callbacks.onAlert?.(
            `🔥 화재 발생! '${eng.obj.label}'이(가) 발화점에 도달해 불이 붙었습니다! 즉시 '🧯 소화 · 닦고 세우기'로 불을 끄세요!`,
            'blocked',
            'HAZARD_FLAMMABLE_FIRE'
          );
        }
      }
      if (ts.isBurning && ts.fireFlames) {
        ts.fireSmoke?.update(safeDt, elapsed);
        ts.fireFlames.forEach((fl, idx) => {
          fl.scale.y = 0.85 + Math.sin(elapsed * 20 + idx * 1.9) * 0.25;
        });
      }
    }

    // 5. Periodic gentle HUD refresh when temperatures are actively changing (~2.5 Hz)
    if (anyThermalChanged) {
      this.hudRefreshAccum += safeDt;
      if (this.hudRefreshAccum >= 0.45) {
        this.hudRefreshAccum = 0;
        this.callbacks.onStateChanged?.();
      }
    }

    // 6. Magnet <-> Compass continuous deflection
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

    // 7. Lit Flashlight <-> Prism 7-color Rainbow Spectrum Beam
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
      ts.meltSmoke?.dispose();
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
