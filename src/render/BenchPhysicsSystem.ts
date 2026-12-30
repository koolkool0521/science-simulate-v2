import * as THREE from 'three';
import { TABLE_TOP_Y } from './ToonMaterials.ts';

export type BenchChemicalTag = 'acid' | 'base' | 'indicator' | 'bleach' | 'neutral';

export interface BenchPhysicsBodySpec {
  id: string;
  kind: 'engine' | 'manifest';
  labelKo: string;
  group: THREE.Object3D;
  radius: number;
  height: number;
  mass_g: number;
  tippable: boolean;
  tipSpeedThreshold: number;
  hasLiquid: boolean;
  liquidVolume_mL: number;
  liquidColorHex: number;
  chemicalTag: BenchChemicalTag;
  pinned?: boolean; // e.g., mounted on another object or fixed track
}

interface PhysicsBodyState extends BenchPhysicsBodySpec {
  x: number;
  z: number;
  vx: number;
  vz: number;
  state: 'upright' | 'tipping' | 'fallen';
  tiltAngle: number;
  tiltAngVel: number;
  tiltDirX: number;
  tiltDirZ: number;
  baseRotY: number;
  hasSpilled: boolean;
  cooldownS: number;
}

interface SpillPuddle {
  id: string;
  mesh: THREE.Group;
  materials: THREE.MeshPhysicalMaterial[];
  x: number;
  z: number;
  targetRadius: number;
  currentScale: number;
  colorHex: number;
  chemicalTag: BenchChemicalTag;
  reacted: boolean;
}

interface SplashDroplet {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
}

export interface BenchPhysicsCallbacks {
  onEngineBodyPushed?: (id: string, x: number, z: number) => void;
  onContainerSpilled?: (info: {
    id: string;
    kind: 'engine' | 'manifest';
    labelKo: string;
    volume_mL: number;
    colorHex: number;
    chemicalTag: BenchChemicalTag;
  }) => void;
  onPuddleReaction?: (messageKo: string, severity: 'info' | 'warning' | 'blocked') => void;
  onPhysicsSummaryChanged?: (tippedCount: number, puddleCount: number) => void;
}

export const BENCH_BOUNDS = {
  minX: -1.94,
  maxX: 2.04,
  minZ: -0.68,
  maxZ: 0.78
};

const GRAVITY = 9.81;

/**
 * BenchPhysicsSystem — Real-time Rigid-Body Collision, Domino Tipping & Liquid Spill Engine
 * Runs on TABLE_TOP_Y across BOTH ScienceLabEngine objects and Spawned 54-Apparatus Manifest models!
 */
export class BenchPhysicsSystem {
  private scene: THREE.Scene;
  private callbacks: BenchPhysicsCallbacks;
  private bodies = new Map<string, PhysicsBodyState>();
  private puddles: SpillPuddle[] = [];
  private droplets: SplashDroplet[] = [];
  private puddleCounter = 0;
  private lastTippedCount = 0;
  private lastPuddleCount = 0;

  private dragPrevPos = new Map<string, { x: number; z: number; t: number }>();
  private dropletGeo = new THREE.SphereGeometry(0.011, 8, 6);
  private puddleDiskGeo = new THREE.CylinderGeometry(1, 1.06, 0.004, 24);
  private tmpQuat = new THREE.Quaternion();
  private tmpAxis = new THREE.Vector3();
  private tmpYQuat = new THREE.Quaternion();
  private yAxis = new THREE.Vector3(0, 1, 0);

  constructor(scene: THREE.Scene, callbacks: BenchPhysicsCallbacks) {
    this.scene = scene;
    this.callbacks = callbacks;
  }

  getTippedCount(): number {
    let n = 0;
    for (const b of this.bodies.values()) {
      if (b.state !== 'upright') n += 1;
    }
    return n;
  }

  getPuddleCount(): number {
    return this.puddles.length;
  }

  isBodyFallenOrTipping(id: string): boolean {
    const b = this.bodies.get(id);
    return Boolean(b && b.state !== 'upright');
  }

  isBodyMoving(id: string): boolean {
    const b = this.bodies.get(id);
    if (!b) return false;
    return b.state !== 'upright' || Math.hypot(b.vx, b.vz) > 0.015;
  }

  syncBody(spec: BenchPhysicsBodySpec): void {
    const existing = this.bodies.get(spec.id);
    if (!existing) {
      this.bodies.set(spec.id, {
        ...spec,
        x: spec.group.position.x,
        z: spec.group.position.z,
        vx: 0,
        vz: 0,
        state: 'upright',
        tiltAngle: 0,
        tiltAngVel: 0,
        tiltDirX: 1,
        tiltDirZ: 0,
        baseRotY: spec.group.rotation.y,
        hasSpilled: false,
        cooldownS: 0
      });
      return;
    }

    existing.group = spec.group;
    existing.labelKo = spec.labelKo;
    existing.radius = spec.radius;
    existing.height = spec.height;
    existing.mass_g = spec.mass_g;
    existing.tippable = spec.tippable;
    existing.tipSpeedThreshold = spec.tipSpeedThreshold;
    existing.hasLiquid = spec.hasLiquid;
    existing.liquidVolume_mL = spec.liquidVolume_mL;
    existing.liquidColorHex = spec.liquidColorHex;
    existing.chemicalTag = spec.chemicalTag;
    existing.pinned = spec.pinned;

    // Only pull external pose if body isn't currently sliding/falling under physics
    if (existing.state === 'upright' && Math.hypot(existing.vx, existing.vz) < 0.01) {
      existing.x = spec.group.position.x;
      existing.z = spec.group.position.z;
      existing.baseRotY = spec.group.rotation.y;
    }
  }

  pruneMissingIds(validIds: Set<string>): void {
    for (const id of [...this.bodies.keys()]) {
      if (!validIds.has(id)) {
        this.bodies.delete(id);
        this.dragPrevPos.delete(id);
      }
    }
    this.emitSummaryIfChanged();
  }

  /**
   * Called when the student grabs a body to drag it: gently stands it upright if it was fallen!
   */
  beginDrag(id: string): void {
    const b = this.bodies.get(id);
    if (!b) return;
    if (b.state !== 'upright') {
      this.standUpBody(id);
    }
    b.vx = 0;
    b.vz = 0;
    this.dragPrevPos.set(id, { x: b.group.position.x, z: b.group.position.z, t: performance.now() });
  }

  /**
   * Called continuously while dragging an object across the bench.
   * Detects collisions with every other object on the table, transfers momentum,
   * separates overlap, and knocks over unstable bottles/beakers!
   */
  notifyDragMove(id: string, x: number, z: number): void {
    const actor = this.bodies.get(id);
    if (!actor) return;

    const now = performance.now();
    const prev = this.dragPrevPos.get(id) ?? { x: actor.x, z: actor.z, t: now - 16 };
    const dt = Math.max(0.008, Math.min(0.08, (now - prev.t) / 1000));
    const dragVx = (x - prev.x) / dt;
    const dragVz = (z - prev.z) / dt;
    const dragSpeed = Math.hypot(dragVx, dragVz);
    this.dragPrevPos.set(id, { x, z, t: now });

    actor.x = x;
    actor.z = z;

    for (const other of this.bodies.values()) {
      if (other.id === id || other.pinned) continue;
      const dx = other.x - actor.x;
      const dz = other.z - actor.z;
      const minDist = actor.radius + other.radius;
      const dist = Math.hypot(dx, dz);

      if (dist < minDist) {
        const nx = dist > 0.0005 ? dx / dist : dragSpeed > 0.01 ? dragVx / dragSpeed : 1;
        const nz = dist > 0.0005 ? dz / dist : dragSpeed > 0.01 ? dragVz / dragSpeed : 0;
        const overlap = minDist - dist;

        // Immediately push the struck object out of overlap
        other.x = THREE.MathUtils.clamp(other.x + nx * (overlap + 0.012), BENCH_BOUNDS.minX, BENCH_BOUNDS.maxX);
        other.z = THREE.MathUtils.clamp(other.z + nz * (overlap + 0.012), BENCH_BOUNDS.minZ, BENCH_BOUNDS.maxZ);

        // Compute momentum transfer based on mass ratio and drag speed
        const massRatio = THREE.MathUtils.clamp(actor.mass_g / Math.max(35, other.mass_g), 0.35, 2.4);
        const pushSpeed = Math.min(2.8, Math.max(0.32, dragSpeed * 0.65 * massRatio + overlap * 4.5));
        other.vx = nx * pushSpeed;
        other.vz = nz * pushSpeed;

        // Trigger tipping if unstable object is hit hard enough (or bumped squarely!)
        const impactStrength = dragSpeed * massRatio + overlap * 6.5;
        if (other.tippable && other.state === 'upright' && impactStrength >= other.tipSpeedThreshold) {
          this.triggerTip(other, nx, nz, Math.min(6.5, 2.2 + impactStrength * 1.4));
        }

        // Apply immediately so the pushed object responds on the exact same frame
        this.applyBodyTransform(other);
        if (other.kind === 'engine') {
          this.callbacks.onEngineBodyPushed?.(other.id, other.x, other.z);
        }
      }
    }
  }

  endDrag(id: string): void {
    this.dragPrevPos.delete(id);
    const b = this.bodies.get(id);
    if (!b) return;
    b.x = b.group.position.x;
    b.z = b.group.position.z;
  }

  /**
   * Called when the lab cart rolls along its rail — physically rams & knocks over anything in its path!
   */
  notifyCartSweep(cartId: string, cartX: number, cartZ: number, cartSpeedX: number): void {
    const cart = this.bodies.get(cartId);
    if (!cart || Math.abs(cartSpeedX) < 0.05) return;
    cart.x = cartX;
    cart.z = cartZ;

    for (const other of this.bodies.values()) {
      if (other.id === cartId || other.pinned) continue;
      const dx = other.x - cartX;
      const dz = other.z - cartZ;
      const minDist = cart.radius + other.radius + 0.02;
      const dist = Math.hypot(dx, dz);
      if (dist < minDist) {
        const dirX = Math.sign(cartSpeedX) || (dx >= 0 ? 1 : -1);
        const dirZ = Math.abs(dz) > 0.02 ? Math.sign(dz) * 0.45 : 0.25;
        const len = Math.hypot(dirX, dirZ) || 1;
        const nx = dirX / len;
        const nz = dirZ / len;

        other.vx = nx * Math.max(0.95, Math.abs(cartSpeedX) * 1.35);
        other.vz = nz * Math.max(0.55, Math.abs(cartSpeedX) * 0.75);
        if (other.tippable && other.state === 'upright') {
          this.triggerTip(other, nx, nz, 4.4);
        }
      }
    }
  }

  /**
   * Explicitly knocks over a body along a slight push direction (for physical fall/spill testing & demonstration).
   */
  knockOverBody(id: string, dirX = 0.85, dirZ = 0.52): void {
    const b = this.bodies.get(id);
    if (!b || b.pinned) return;
    if (b.state !== 'upright') return;
    this.triggerTip(b, dirX, dirZ, 4.2);
  }

  /**
   * Stands one fallen body back upright cleanly.
   */
  standUpBody(id: string): void {
    const b = this.bodies.get(id);
    if (!b) return;
    b.state = 'upright';
    b.tiltAngle = 0;
    b.tiltAngVel = 0;
    b.vx = 0;
    b.vz = 0;
    b.hasSpilled = false;
    b.group.position.set(b.x, TABLE_TOP_Y + (b.kind === 'engine' ? 0.002 : 0), b.z);
    b.group.rotation.set(0, b.baseRotY, 0);
    this.emitSummaryIfChanged();
  }

  /**
   * Wipes away all spilled puddles and stands all fallen apparatus upright on the bench!
   */
  cleanAllSpillsAndStandAll(): void {
    for (const b of this.bodies.values()) {
      if (b.state !== 'upright' || b.hasSpilled) {
        this.standUpBody(b.id);
      }
    }
    for (const p of this.puddles) {
      this.scene.remove(p.mesh);
      for (const m of p.materials) m.dispose();
    }
    this.puddles = [];

    for (const d of this.droplets) {
      this.scene.remove(d.mesh);
      (d.mesh.material as THREE.Material).dispose();
    }
    this.droplets = [];
    this.emitSummaryIfChanged();
  }

  private triggerTip(body: PhysicsBodyState, dirX: number, dirZ: number, initialAngVel: number): void {
    const len = Math.hypot(dirX, dirZ) || 1;
    body.state = 'tipping';
    body.tiltDirX = dirX / len;
    body.tiltDirZ = dirZ / len;
    body.tiltAngle = Math.max(body.tiltAngle, 0.14);
    body.tiltAngVel = Math.max(body.tiltAngVel, initialAngVel);
    this.emitSummaryIfChanged();
  }

  step(dt: number): void {
    const safeDt = Math.min(0.05, dt);
    const bodyList = [...this.bodies.values()];

    // 1. Integrate linear slide + angular gravity tipping
    for (const b of bodyList) {
      if (b.pinned) continue;
      if (b.cooldownS > 0) b.cooldownS = Math.max(0, b.cooldownS - safeDt);

      const speed = Math.hypot(b.vx, b.vz);
      if (speed > 0.008) {
        b.x = THREE.MathUtils.clamp(b.x + b.vx * safeDt, BENCH_BOUNDS.minX, BENCH_BOUNDS.maxX);
        b.z = THREE.MathUtils.clamp(b.z + b.vz * safeDt, BENCH_BOUNDS.minZ, BENCH_BOUNDS.maxZ);

        // Kinetic friction deceleration on chemical-resistant bench mat
        const decel = 4.8 * safeDt;
        const nextSpeed = Math.max(0, speed - decel);
        const ratio = nextSpeed / speed;
        b.vx *= ratio;
        b.vz *= ratio;

        if (nextSpeed <= 0.012 && b.kind === 'engine') {
          this.callbacks.onEngineBodyPushed?.(b.id, b.x, b.z);
        }
      }

      if (b.state === 'tipping') {
        const maxTilt = Math.PI * 0.485; // ~87 degrees lying on its side
        // Gravity torque accelerates tipping as center of mass leans over
        const torqueAccel = (GRAVITY / Math.max(0.08, b.height * 0.8)) * Math.sin(Math.max(0.28, b.tiltAngle)) * 0.42;
        b.tiltAngVel += torqueAccel * safeDt;
        b.tiltAngle += b.tiltAngVel * safeDt;

        // Trigger liquid spill once tilted past ~47 degrees!
        if (!b.hasSpilled && b.tiltAngle >= 0.82 && b.hasLiquid && b.liquidVolume_mL > 0.5) {
          b.hasSpilled = true;
          this.spawnSpillAndSplashes(b);
        }

        if (b.tiltAngle >= maxTilt) {
          b.tiltAngle = maxTilt;
          if (Math.abs(b.tiltAngVel) > 1.8) {
            // Subtle realistic tabletop bounce when hitting the bench!
            b.tiltAngVel = -b.tiltAngVel * 0.22;
          } else {
            b.tiltAngVel = 0;
            b.state = 'fallen';
            if (b.kind === 'engine') {
              this.callbacks.onEngineBodyPushed?.(b.id, b.x, b.z);
            }
          }
        }
      }
    }

    // 2. Pairwise dynamic collision & Domino chain knock-over!
    for (let i = 0; i < bodyList.length; i++) {
      const a = bodyList[i];
      if (a.pinned) continue;
      const aSpeed = Math.hypot(a.vx, a.vz);
      const aFalling = a.state === 'tipping' && a.tiltAngle > 0.3;
      if (aSpeed < 0.04 && !aFalling) continue;

      // Project falling top center forward for realistic domino reach!
      const reachA = aFalling ? Math.sin(a.tiltAngle) * a.height * 0.58 : 0;
      const ax = a.x + (aFalling ? a.tiltDirX * reachA : 0);
      const az = a.z + (aFalling ? a.tiltDirZ * reachA : 0);

      for (let j = 0; j < bodyList.length; j++) {
        if (i === j) continue;
        const b = bodyList[j];
        if (b.pinned) continue;

        const dx = b.x - ax;
        const dz = b.z - az;
        const minDist = a.radius + b.radius;
        const dist = Math.hypot(dx, dz);

        if (dist < minDist) {
          const nx = dist > 0.0005 ? dx / dist : a.tiltDirX;
          const nz = dist > 0.0005 ? dz / dist : a.tiltDirZ;
          const overlap = minDist - dist;

          // Separate gently
          b.x = THREE.MathUtils.clamp(b.x + nx * overlap * 0.75, BENCH_BOUNDS.minX, BENCH_BOUNDS.maxX);
          b.z = THREE.MathUtils.clamp(b.z + nz * overlap * 0.75, BENCH_BOUNDS.minZ, BENCH_BOUNDS.maxZ);

          // Momentum transfer
          const impactSpeed = Math.max(aSpeed, aFalling ? Math.abs(a.tiltAngVel) * a.height * 0.5 : 0);
          b.vx += nx * Math.min(1.6, impactSpeed * 0.65);
          b.vz += nz * Math.min(1.6, impactSpeed * 0.65);

          // Domino knock-over!
          if (b.tippable && b.state === 'upright' && impactSpeed >= b.tipSpeedThreshold * 0.8) {
            this.triggerTip(b, nx, nz, Math.min(5.2, 2.0 + impactSpeed * 1.4));
          }
        }
      }
    }

    // 3. Apply transforms to all affected Three.js groups
    for (const b of bodyList) {
      if (b.pinned) continue;
      if (b.state !== 'upright' || Math.hypot(b.vx, b.vz) > 0.008) {
        this.applyBodyTransform(b);
      }
    }

    // 4. Animate spreading puddles & ballistic splash droplets
    for (const p of this.puddles) {
      if (p.currentScale < 1) {
        p.currentScale = Math.min(1, p.currentScale + safeDt * 1.05);
        const eased = 1 - Math.pow(1 - p.currentScale, 3);
        const s = 0.18 + eased * 0.82;
        p.mesh.scale.set(s, 1, s);
      }
    }

    for (let i = this.droplets.length - 1; i >= 0; i--) {
      const d = this.droplets[i];
      d.age += safeDt;
      d.vy -= GRAVITY * 0.65 * safeDt;
      d.mesh.position.x += d.vx * safeDt;
      d.mesh.position.y = Math.max(TABLE_TOP_Y + 0.005, d.mesh.position.y + d.vy * safeDt);
      d.mesh.position.z += d.vz * safeDt;
      if (d.mesh.position.y <= TABLE_TOP_Y + 0.006) {
        d.vx *= 0.82;
        d.vz *= 0.82;
        d.mesh.scale.set(1.5, 0.28, 1.5);
      }
      if (d.age >= d.maxAge) {
        this.scene.remove(d.mesh);
        (d.mesh.material as THREE.Material).dispose();
        this.droplets.splice(i, 1);
      }
    }
  }

  private applyBodyTransform(b: PhysicsBodyState): void {
    const baseY = TABLE_TOP_Y + (b.kind === 'engine' ? 0.002 : 0);
    // Lift center slightly as cylinder tilts onto its side so it rests flush on TABLE_TOP_Y!
    const liftY = Math.sin(b.tiltAngle) * Math.min(b.radius * 0.92, 0.052);
    b.group.position.set(b.x, baseY + liftY, b.z);

    if (b.tiltAngle > 0.001) {
      // Axis perpendicular to horizontal fall direction (tiltDirX, 0, tiltDirZ)
      this.tmpAxis.set(-b.tiltDirZ, 0, b.tiltDirX).normalize();
      this.tmpQuat.setFromAxisAngle(this.tmpAxis, b.tiltAngle);
      this.tmpYQuat.setFromAxisAngle(this.yAxis, b.baseRotY);
      b.group.quaternion.copy(this.tmpQuat).multiply(this.tmpYQuat);
    } else {
      b.group.rotation.set(0, b.baseRotY, 0);
    }
  }

  private spawnSpillAndSplashes(b: PhysicsBodyState): void {
    // Mouth position where liquid pours out
    const mouthDist = Math.min(0.24, Math.max(0.08, b.height * 0.88));
    const spillX = THREE.MathUtils.clamp(b.x + b.tiltDirX * mouthDist, BENCH_BOUNDS.minX, BENCH_BOUNDS.maxX);
    const spillZ = THREE.MathUtils.clamp(b.z + b.tiltDirZ * mouthDist, BENCH_BOUNDS.minZ, BENCH_BOUNDS.maxZ);
    const targetRadius = THREE.MathUtils.clamp(0.11 + Math.sqrt(Math.max(10, b.liquidVolume_mL)) * 0.014, 0.13, 0.27);

    // Build organic multi-lobe glossy translucent 3D liquid puddle
    const puddleGroup = new THREE.Group();
    const puddleMats: THREE.MeshPhysicalMaterial[] = [];
    const mainMat = new THREE.MeshPhysicalMaterial({
      color: b.liquidColorHex,
      roughness: 0.08,
      metalness: 0.02,
      transmission: 0.32,
      transparent: true,
      opacity: 0.84,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06
    });
    puddleMats.push(mainMat);

    const lobes = [
      { ox: 0, oz: 0, sx: targetRadius, sz: targetRadius * 0.88 },
      { ox: b.tiltDirX * targetRadius * 0.45, oz: b.tiltDirZ * targetRadius * 0.45, sx: targetRadius * 0.65, sz: targetRadius * 0.58 },
      { ox: -b.tiltDirZ * targetRadius * 0.35, oz: b.tiltDirX * targetRadius * 0.35, sx: targetRadius * 0.54, sz: targetRadius * 0.48 },
      { ox: b.tiltDirZ * targetRadius * 0.32, oz: -b.tiltDirX * targetRadius * 0.32, sx: targetRadius * 0.48, sz: targetRadius * 0.55 }
    ];
    for (const lb of lobes) {
      const m = new THREE.Mesh(this.puddleDiskGeo, mainMat);
      m.position.set(lb.ox, 0, lb.oz);
      m.scale.set(lb.sx, 1, lb.sz);
      m.receiveShadow = true;
      puddleGroup.add(m);
    }

    puddleGroup.position.set(spillX, TABLE_TOP_Y + 0.003 + (this.puddles.length % 5) * 0.0005, spillZ);
    puddleGroup.scale.set(0.18, 1, 0.18);
    this.scene.add(puddleGroup);

    const newPuddle: SpillPuddle = {
      id: `puddle-${++this.puddleCounter}`,
      mesh: puddleGroup,
      materials: puddleMats,
      x: spillX,
      z: spillZ,
      targetRadius,
      currentScale: 0,
      colorHex: b.liquidColorHex,
      chemicalTag: b.chemicalTag,
      reacted: false
    };
    this.puddles.push(newPuddle);

    // Emit 16 ballistic splash droplets shooting out from the tipped mouth
    for (let i = 0; i < 16; i++) {
      const spread = (Math.random() - 0.5) * 1.1;
      const cos = Math.cos(spread);
      const sin = Math.sin(spread);
      const dirX = b.tiltDirX * cos - b.tiltDirZ * sin;
      const dirZ = b.tiltDirX * sin + b.tiltDirZ * cos;
      const spd = 0.25 + Math.random() * 0.55;
      const dropMat = new THREE.MeshStandardMaterial({
        color: b.liquidColorHex,
        roughness: 0.15,
        transparent: true,
        opacity: 0.88
      });
      const drop = new THREE.Mesh(this.dropletGeo, dropMat);
      drop.position.set(spillX - b.tiltDirX * 0.03, TABLE_TOP_Y + 0.045, spillZ - b.tiltDirZ * 0.03);
      this.scene.add(drop);
      this.droplets.push({
        mesh: drop,
        vx: dirX * spd,
        vy: 0.45 + Math.random() * 0.45,
        vz: dirZ * spd,
        age: 0,
        maxAge: 0.85 + Math.random() * 0.4
      });
    }

    // Check cross-puddle benchtop chemical reaction!
    this.checkCrossPuddleReactions(newPuddle);

    // Notify engine / procedural controller that contents spilled!
    this.callbacks.onContainerSpilled?.({
      id: b.id,
      kind: b.kind,
      labelKo: b.labelKo,
      volume_mL: b.liquidVolume_mL,
      colorHex: b.liquidColorHex,
      chemicalTag: b.chemicalTag
    });

    this.emitSummaryIfChanged();
  }

  private checkCrossPuddleReactions(newest: SpillPuddle): void {
    for (const other of this.puddles) {
      if (other.id === newest.id) continue;
      const d = Math.hypot(other.x - newest.x, other.z - newest.z);
      if (d > other.targetRadius + newest.targetRadius + 0.04) continue;

      const tags = new Set<BenchChemicalTag>([newest.chemicalTag, other.chemicalTag]);
      if (tags.has('bleach') && tags.has('acid')) {
        for (const m of [...newest.materials, ...other.materials]) {
          m.color.setHex(0xc8e620);
        }
        this.callbacks.onPuddleReaction?.(
          '☠️ 위험! 실험대에 쏟아진 표백제와 산성 용액이 섞여 유독 염소 기체가 발생하고 있습니다! 즉시 환기 후 닦아내세요!',
          'blocked'
        );
        return;
      }
      if (tags.has('indicator') && tags.has('acid')) {
        for (const m of [...newest.materials, ...other.materials]) {
          m.color.setHex(0xe03131);
        }
        this.callbacks.onPuddleReaction?.(
          '🧪 실험대에 쏟아진 산성 용액과 지시약이 만나 붉은색으로 변했습니다!',
          'warning'
        );
        return;
      }
      if (tags.has('indicator') && tags.has('base')) {
        for (const m of [...newest.materials, ...other.materials]) {
          m.color.setHex(0x12b886);
        }
        this.callbacks.onPuddleReaction?.(
          '🧪 실험대에 쏟아진 염기성 용액과 지시약이 만나 청록색·노란색 계열로 변했습니다!',
          'warning'
        );
        return;
      }
    }
  }

  private emitSummaryIfChanged(): void {
    const tc = this.getTippedCount();
    const pc = this.puddles.length;
    if (tc !== this.lastTippedCount || pc !== this.lastPuddleCount) {
      this.lastTippedCount = tc;
      this.lastPuddleCount = pc;
      this.callbacks.onPhysicsSummaryChanged?.(tc, pc);
    }
  }

  dispose(): void {
    this.cleanAllSpillsAndStandAll();
    this.dropletGeo.dispose();
    this.puddleDiskGeo.dispose();
    this.bodies.clear();
  }
}
