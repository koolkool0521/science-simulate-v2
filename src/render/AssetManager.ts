import * as THREE from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import rawManifest from '../data/assetsManifest.json';
import { GlbActionController } from './GlbActionController.ts';
import { createProceduralApparatus, type ProceduralApparatusController } from './ProceduralApparatusLibrary.ts';
import { addToonOutline, createToonMaterial, TABLE_TOP_Y } from './ToonMaterials.ts';

export type AssetDomain = '물질' | '생명' | '에너지·물리' | '지구와 우주';

export interface InteractivePartInfo {
  meshKeyword: string;
  name: string;
  description: string;
}

export interface ManifestAssetEntry {
  id: string;
  name: string;
  domain: AssetDomain;
  type: 'procedural' | 'glb';
  filePath?: string;
  targetHeightM: number;
  interactiveParts?: InteractivePartInfo[];
  searchKeywords: string[];
}

export type AssetReadinessStatus = 'procedural' | 'glb_ready' | 'glb_missing' | 'glb_checking';

export interface SpawnedManifestInstance {
  instanceId: string;
  assetId: string;
  entry: ManifestAssetEntry;
  group: THREE.Group;
  isPlaceholder: boolean;
  proceduralCtrl?: ProceduralApparatusController;
  glbCtrl?: GlbActionController;
  partLabelObj?: CSS2DObject;
  highlightedMesh?: THREE.Mesh;
  highlightedOriginalEmissive?: number;
}

const MANIFEST_LIST: ManifestAssetEntry[] = rawManifest.assets as ManifestAssetEntry[];
const MANIFEST_BY_ID = new Map<string, ManifestAssetEntry>(MANIFEST_LIST.map((a) => [a.id, a]));

/**
 * Unified Elementary Science 3D Asset Pipeline (AssetManager):
 * - Supports GLTFLoader + DRACOLoader with safe graceful fallback when .glb is absent
 * - Box3 auto-normalization: uniform scale to entry.targetHeightM, centered X/Z, base resting at y = TABLE_TOP_Y
 * - Enables castShadow & receiveShadow on every child mesh
 * - Supports sub-mesh click inspection (e.g. human_torso.glb -> heart/lungs/stomach/liver/intestine)
 *   with emissive highlight + CSS2DRenderer 3D floating Korean label card!
 * - Tracks readiness status for every manifest asset & logs a neat console missing-files report.
 */
export class AssetManager {
  private gltfLoader: GLTFLoader;
  private dracoLoader: DRACOLoader;
  private glbTemplateCache = new Map<string, THREE.Group>();
  private readiness = new Map<string, AssetReadinessStatus>();
  private missingReported = new Set<string>();
  private availabilityChecked = false;
  private onReadinessChange?: () => void;

  constructor(onReadinessChange?: () => void) {
    this.onReadinessChange = onReadinessChange;
    this.dracoLoader = new DRACOLoader();
    // Standard Google CDN Draco decoder (gracefully skipped for non-Draco GLBs)
    this.dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
    this.gltfLoader = new GLTFLoader();
    this.gltfLoader.setDRACOLoader(this.dracoLoader);

    for (const entry of MANIFEST_LIST) {
      this.readiness.set(entry.id, entry.type === 'procedural' ? 'procedural' : 'glb_checking');
    }
  }

  getManifest(): ManifestAssetEntry[] {
    return MANIFEST_LIST;
  }

  getEntry(id: string): ManifestAssetEntry | undefined {
    return MANIFEST_BY_ID.get(id);
  }

  getStatus(id: string): AssetReadinessStatus {
    return this.readiness.get(id) ?? 'glb_missing';
  }

  /**
   * Probes /public/models/*.glb via lightweight HEAD requests once at startup so the UI drawer
   * accurately badges ".glb 로드 완료" vs ".glb 파일 필요" and prints a neat missing checklist in console.
   */
  async probeAllGlbAvailability(): Promise<void> {
    if (this.availabilityChecked) return;
    this.availabilityChecked = true;
    const missingEntries: ManifestAssetEntry[] = [];

    const glbEntries = MANIFEST_LIST.filter((e) => e.type === 'glb' && e.filePath);
    await Promise.all(
      glbEntries.map(async (entry) => {
        try {
          const res = await fetch(entry.filePath!, { method: 'HEAD' });
          const ct = res.headers.get('content-type') || '';
          const ok = res.ok && !ct.includes('text/html');
          this.readiness.set(entry.id, ok ? 'glb_ready' : 'glb_missing');
          if (!ok) missingEntries.push(entry);
        } catch {
          this.readiness.set(entry.id, 'glb_missing');
          missingEntries.push(entry);
        }
      })
    );

    if (missingEntries.length > 0) {
      console.info(
        `[ScienceLab AssetManager] 외부 .glb 파일 ${missingEntries.length}개 미배치 (폴백 Placeholder로 정상 작동 중)\n` +
          `권장 경로: /public/models/<파일명>\n` +
          missingEntries
            .map((m) => `  - ${m.filePath} (${m.name}, 목표 높이 ${m.targetHeightM}m) | 검색어: ${m.searchKeywords.join(', ')}`)
            .join('\n')
      );
    }
    this.onReadinessChange?.();
  }

  /**
   * Normalizes any loaded .glb scene via Box3:
   * - Scales uniformly so total height equals targetHeightM
   * - Centers X/Z around 0 and snaps bottom (min.y) cleanly onto y = TABLE_TOP_Y
   * - Enables castShadow & receiveShadow on all sub-meshes
   */
  static normalizeModelToTableTop(model: THREE.Object3D, targetHeightM: number): void {
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    if (box.isEmpty()) return;

    const size = new THREE.Vector3();
    box.getSize(size);
    const maxH = Math.max(size.y, 0.001);
    const scaleFactor = targetHeightM / maxH;
    model.scale.multiplyScalar(scaleFactor);

    model.updateMatrixWorld(true);
    const scaledBox = new THREE.Box3().setFromObject(model);
    const center = new THREE.Vector3();
    scaledBox.getCenter(center);

    model.position.x -= center.x;
    model.position.z -= center.z;
    model.position.y += TABLE_TOP_Y - scaledBox.min.y;

    model.traverse((ch) => {
      const mesh = ch as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        // High-craft Studio PBR material enhancement: rich environment reflection + subtle clearcoat on sleek lab tools!
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          const std = m as THREE.MeshStandardMaterial;
          if (std && 'envMapIntensity' in std) {
            std.envMapIntensity = 1.25;
            if (std.roughness !== undefined && std.roughness < 0.55) {
              std.roughness = Math.max(0.06, std.roughness * 0.88);
            }
          }
        }
      }
    });

    // Subtle soft ambient occlusion contact shadow disk resting directly on TABLE_TOP_Y!
    const contactR = Math.max(0.045, Math.min(0.16, Math.max(size.x * scaleFactor, size.z * scaleFactor) * 0.58));
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 64;
    shadowCanvas.height = 64;
    const sctx = shadowCanvas.getContext('2d')!;
    const grad = sctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    grad.addColorStop(0, 'rgba(10, 18, 28, 0.42)');
    grad.addColorStop(0.6, 'rgba(10, 18, 28, 0.16)');
    grad.addColorStop(1, 'rgba(10, 18, 28, 0)');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 64, 64);
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    const contactDisk = new THREE.Mesh(
      new THREE.PlaneGeometry(contactR * 2, contactR * 2),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
    );
    contactDisk.rotation.x = -Math.PI / 2;
    contactDisk.position.set(0, TABLE_TOP_Y + 0.0015, 0);
    contactDisk.raycast = () => {};
    model.add(contactDisk);

    // Generous invisible click/drag hitbox proxy so thin .glb tools (tripod legs, lighter, magnifying glass) are effortless to grab!
    const hitW = Math.max(0.11, size.x * scaleFactor * 1.15);
    const hitH = Math.max(0.11, targetHeightM * 1.05);
    const hitD = Math.max(0.11, size.z * scaleFactor * 1.15);
    const hitBox = new THREE.Mesh(
      new THREE.BoxGeometry(hitW, hitH, hitD),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    hitBox.name = '__hitbox__';
    hitBox.position.set(0, TABLE_TOP_Y + hitH * 0.5, 0);
    model.add(hitBox);
  }

  private buildSafePlaceholder(entry: ManifestAssetEntry): THREE.Group {
    const g = new THREE.Group();
    g.name = `placeholder_${entry.id}`;

    const domainColors: Record<AssetDomain, number> = {
      물질: 0x3b82f6,
      생명: 0x10b981,
      '에너지·물리': 0xf59e0b,
      '지구와 우주': 0x8b5cf6
    };
    const h = Math.max(0.06, Math.min(0.32, entry.targetHeightM));
    const w = Math.max(0.06, Math.min(0.18, h * 0.68));

    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(w * 0.62, w * 0.68, 0.012, 20),
      createToonMaterial(0x37474f)
    );
    pedestal.position.y = 0.006;
    pedestal.castShadow = true;
    pedestal.receiveShadow = true;

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(w, h - 0.012, w),
      createToonMaterial(domainColors[entry.domain] ?? 0x64748b, { transparent: true, opacity: 0.88 })
    );
    body.position.y = 0.012 + (h - 0.012) * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;

    g.add(pedestal, body);
    addToonOutline(g, 1.035, 0x1e293b);

    // Crisp CSS2D nameplate showing missing .glb filename clearly
    const tagEl = document.createElement('div');
    tagEl.className = 'css2d-placeholder-tag';
    tagEl.innerHTML = `<b>📦 ${entry.name}</b><small>${entry.filePath?.replace('/models/', '') ?? ''} 필요</small>`;
    const tagObj = new CSS2DObject(tagEl);
    tagObj.position.set(0, h + 0.04, 0);
    g.add(tagObj);

    return g;
  }

  /**
   * Spawns a manifest asset (either Procedural or external GLB with safe placeholder fallback).
   */
  async loadOrCreateAsset(assetId: string, instanceId: string): Promise<SpawnedManifestInstance | null> {
    const entry = MANIFEST_BY_ID.get(assetId);
    if (!entry) return null;

    const wrapper = new THREE.Group();
    wrapper.name = instanceId;
    wrapper.userData.manifestInstanceId = instanceId;
    wrapper.userData.manifestAssetId = entry.id;
    wrapper.userData.hoverLabelKo = entry.name;

    // Bright cyan-orange selection ring under every spawned manifest/.glb tool!
    const ringR = Math.max(0.068, Math.min(0.15, entry.targetHeightM * 0.44));
    const selRing = new THREE.Mesh(
      new THREE.RingGeometry(ringR, ringR + 0.014, 32),
      new THREE.MeshBasicMaterial({
        color: 0xff922b,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0
      })
    );
    selRing.name = 'manifest-selection-ring';
    selRing.rotation.x = -Math.PI / 2;
    selRing.position.y = TABLE_TOP_Y + 0.004;
    selRing.raycast = () => {};
    wrapper.add(selRing);

    // High-accuracy custom scientific 3D cutaway models replacing generic mismatched cartoon GLBs!
    if (entry.type === 'procedural' || entry.id === 'plant_cell' || entry.id === 'flower_anatomy') {
      const ctrl = createProceduralApparatus(entry.id);
      if (ctrl) {
        wrapper.add(ctrl.group);
        const glbCtrl =
          entry.id === 'plant_cell' || entry.id === 'flower_anatomy'
            ? new GlbActionController(entry.id, wrapper, ctrl.group)
            : undefined;
        return {
          instanceId,
          assetId: entry.id,
          entry,
          group: wrapper,
          isPlaceholder: false,
          proceduralCtrl: ctrl,
          glbCtrl
        };
      }
    }

    // External GLB path with cache + Draco + Box3 normalization + safe placeholder fallback!
    if (entry.filePath) {
      try {
        let template = this.glbTemplateCache.get(entry.filePath);
        if (!template) {
          const gltf = await this.gltfLoader.loadAsync(entry.filePath);
          template = gltf.scene;
          AssetManager.normalizeModelToTableTop(template, entry.targetHeightM);
          this.glbTemplateCache.set(entry.filePath, template);
        }
        const cloned = template.clone(true);
        // Ensure unique materials per instance for safe hover/click emissive highlighting
        cloned.traverse((ch) => {
          const mesh = ch as THREE.Mesh;
          if (mesh.isMesh && mesh.material) {
            if (Array.isArray(mesh.material)) {
              mesh.material = mesh.material.map((m) => m.clone());
            } else {
              mesh.material = mesh.material.clone();
            }
          }
        });
        wrapper.add(cloned);
        const glbCtrl = new GlbActionController(entry.id, wrapper, cloned);
        this.readiness.set(entry.id, 'glb_ready');
        this.onReadinessChange?.();
        return {
          instanceId,
          assetId: entry.id,
          entry,
          group: wrapper,
          isPlaceholder: false,
          glbCtrl
        };
      } catch {
        this.readiness.set(entry.id, 'glb_missing');
        if (!this.missingReported.has(entry.id)) {
          this.missingReported.add(entry.id);
          console.warn(
            `[AssetManager] '${entry.name}' 모델 누락 (${entry.filePath}). 임시 placeholder로 대체했습니다. 검색어: ${entry.searchKeywords.join(', ')}`
          );
        }
        this.onReadinessChange?.();
      }
    }

    const ph = this.buildSafePlaceholder(entry);
    wrapper.add(ph);
    return {
      instanceId,
      assetId: entry.id,
      entry,
      group: wrapper,
      isPlaceholder: true
    };
  }

  /**
   * Handles clicking a sub-mesh of a complex .glb (e.g. human_torso.glb, microscope.glb, plant_cell.glb):
   * Highlights the clicked sub-mesh with emissive glow and attaches a CSS2DObject Korean explanation label!
   */
  inspectClickedSubMesh(instance: SpawnedManifestInstance, hitMesh: THREE.Mesh, hitWorldPoint: THREE.Vector3): InteractivePartInfo | null {
    // Clear prior highlight & label
    if (instance.highlightedMesh && instance.highlightedOriginalEmissive !== undefined) {
      const prevMat = instance.highlightedMesh.material as THREE.MeshStandardMaterial;
      if (prevMat && prevMat.emissive) {
        prevMat.emissive.setHex(instance.highlightedOriginalEmissive);
        prevMat.emissiveIntensity = 0;
      }
      instance.highlightedMesh = undefined;
    }
    if (instance.partLabelObj) {
      instance.group.remove(instance.partLabelObj);
      instance.partLabelObj = undefined;
    }

    const parts = instance.entry.interactiveParts;
    if (!parts || parts.length === 0) return null;

    // Match sub-mesh name or parent node name against interactiveParts keywords
    let matched: InteractivePartInfo | null = null;
    let cur: THREE.Object3D | null = hitMesh;
    while (cur && cur !== instance.group && !matched) {
      const nm = cur.name.toLowerCase();
      matched = parts.find((p) => nm.includes(p.meshKeyword.toLowerCase())) ?? null;
      cur = cur.parent;
    }
    // Fallback to cycling/first part if placeholder or unnamed mesh was clicked
    if (!matched) {
      matched = parts[0];
    }

    // Apply emissive highlight to clicked sub-mesh
    const mat = hitMesh.material as THREE.MeshStandardMaterial;
    if (mat && mat.emissive) {
      instance.highlightedOriginalEmissive = mat.emissive.getHex();
      mat.emissive.setHex(0xff922b);
      mat.emissiveIntensity = 0.55;
      instance.highlightedMesh = hitMesh;
    }

    // Attach crisp CSS2DObject 3D educational callout right above the clicked part!
    const el = document.createElement('div');
    el.className = 'css2d-part-callout';
    el.innerHTML = `<div class="css2d-part-title">🔎 ${matched.name}</div><div class="css2d-part-desc">${matched.description}</div>`;
    const labelObj = new CSS2DObject(el);
    const localPt = instance.group.worldToLocal(hitWorldPoint.clone());
    labelObj.position.set(localPt.x, localPt.y + 0.08, localPt.z);
    instance.group.add(labelObj);
    instance.partLabelObj = labelObj;

    return matched;
  }

  dispose(): void {
    this.dracoLoader.dispose();
    this.glbTemplateCache.clear();
  }
}
