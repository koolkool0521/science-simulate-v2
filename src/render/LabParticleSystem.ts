import * as THREE from 'three';

export type ReactionParticleMode = 'bubbles' | 'steam' | 'smoke' | 'wind' | 'sparkle' | 'fire';

export interface ReactionParticleConfig {
  mode: ReactionParticleMode;
  count?: number;
  colorHex?: number;
  spreadRadius?: number;
  riseHeight?: number;
  speed?: number;
}

let cachedSoftDiscTexture: THREE.CanvasTexture | null = null;
let cachedRingBubbleTexture: THREE.CanvasTexture | null = null;

function getSoftDiscTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedSoftDiscTexture) return cachedSoftDiscTexture;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.75)');
  grad.addColorStop(0.8, 'rgba(255,255,255,0.22)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  cachedSoftDiscTexture = new THREE.CanvasTexture(c);
  cachedSoftDiscTexture.colorSpace = THREE.SRGBColorSpace;
  return cachedSoftDiscTexture;
}

function getRingBubbleTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedRingBubbleTexture) return cachedRingBubbleTexture;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 64, 64);
  const grad = ctx.createRadialGradient(24, 24, 3, 32, 32, 28);
  grad.addColorStop(0, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.35, 'rgba(235,250,255,0.35)');
  grad.addColorStop(0.78, 'rgba(255,255,255,0.72)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(32, 32, 28, 0, Math.PI * 2);
  ctx.fill();
  cachedRingBubbleTexture = new THREE.CanvasTexture(c);
  cachedRingBubbleTexture.colorSpace = THREE.SRGBColorSpace;
  return cachedRingBubbleTexture;
}

/**
 * Reusable soft-sprite THREE.Points particle system for elementary science reactions:
 * - bubbles: glossy translucent effervescent gas bubbles (CO2 / O2)
 * - steam: soft white billowing vapor rising from heated vessels
 * - smoke: warm dark/orange volcanic or heating reaction plumes
 * - wind: horizontal directional airflow streams (land/sea breeze, weather)
 * - sparkle: gentle floating golden/mint sparkles (photosynthesis, pollination, success)
 * - fire: glowing rising orange/yellow ember sparks
 */
export class LabParticleSystem {
  public readonly points: THREE.Points;
  private mode: ReactionParticleMode;
  private count: number;
  private spreadRadius: number;
  private riseHeight: number;
  private speed: number;
  private positions: Float32Array;
  private phases: Float32Array;
  private angles: Float32Array;
  private radii: Float32Array;
  private geometry: THREE.BufferGeometry;
  private material: THREE.PointsMaterial;
  private active = true;

  constructor(cfg: ReactionParticleConfig) {
    this.mode = cfg.mode;
    this.count = cfg.count ?? (cfg.mode === 'bubbles' ? 42 : cfg.mode === 'wind' ? 48 : cfg.mode === 'sparkle' ? 32 : 36);
    this.spreadRadius = cfg.spreadRadius ?? (cfg.mode === 'wind' ? 0.24 : cfg.mode === 'sparkle' ? 0.16 : 0.045);
    this.riseHeight = cfg.riseHeight ?? (cfg.mode === 'bubbles' ? 0.09 : cfg.mode === 'wind' ? 0.14 : 0.28);
    this.speed = cfg.speed ?? (cfg.mode === 'bubbles' ? 0.65 : cfg.mode === 'wind' ? 0.85 : cfg.mode === 'fire' ? 0.95 : 0.42);

    this.positions = new Float32Array(this.count * 3);
    this.phases = new Float32Array(this.count);
    this.angles = new Float32Array(this.count);
    this.radii = new Float32Array(this.count);

    for (let i = 0; i < this.count; i++) {
      this.phases[i] = Math.random();
      this.angles[i] = Math.random() * Math.PI * 2;
      this.radii[i] = (0.2 + Math.random() * 0.8) * this.spreadRadius;
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));

    const defaultColor =
      cfg.mode === 'bubbles'
        ? 0xffffff
        : cfg.mode === 'steam'
        ? 0xf1f8ff
        : cfg.mode === 'smoke'
        ? 0x6b7280
        : cfg.mode === 'sparkle'
        ? 0xffe066
        : cfg.mode === 'fire'
        ? 0xff7b29
        : 0x38bdf8;
    const defaultSize =
      cfg.mode === 'bubbles'
        ? 0.018
        : cfg.mode === 'wind'
        ? 0.022
        : cfg.mode === 'smoke'
        ? 0.055
        : cfg.mode === 'sparkle'
        ? 0.028
        : cfg.mode === 'fire'
        ? 0.032
        : 0.042;

    const spriteTex = cfg.mode === 'bubbles' ? getRingBubbleTexture() : getSoftDiscTexture();
    const isAdditive = cfg.mode === 'sparkle' || cfg.mode === 'fire';

    this.material = new THREE.PointsMaterial({
      color: cfg.colorHex ?? defaultColor,
      map: spriteTex ?? undefined,
      size: defaultSize,
      transparent: true,
      opacity: cfg.mode === 'bubbles' ? 0.92 : cfg.mode === 'smoke' ? 0.56 : 0.82,
      blending: isAdditive ? THREE.AdditiveBlending : THREE.NormalBlending,
      depthWrite: false
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.name = `LabParticles_${cfg.mode}`;
    this.update(0.016, 0);
  }

  setActive(active: boolean): void {
    this.active = active;
    this.points.visible = active;
  }

  setColor(colorHex: number): void {
    this.material.color.setHex(colorHex);
  }

  update(dt: number, elapsed: number): void {
    if (!this.active) return;
    const safeDt = Math.min(dt, 0.05);

    for (let i = 0; i < this.count; i++) {
      this.phases[i] = (this.phases[i] + safeDt * this.speed) % 1;
      const p = this.phases[i];
      const ang = this.angles[i] + elapsed * (this.mode === 'bubbles' ? 1.1 : this.mode === 'sparkle' ? 0.8 : 0.5);

      if (this.mode === 'wind') {
        const x = (p - 0.5) * this.spreadRadius * 2.2;
        const y = 0.05 + Math.sin(p * Math.PI * 2 + this.angles[i]) * 0.022 + (i % 4) * 0.03;
        const z = Math.cos(this.angles[i]) * 0.07;
        this.positions[i * 3] = x;
        this.positions[i * 3 + 1] = y;
        this.positions[i * 3 + 2] = z;
      } else if (this.mode === 'sparkle') {
        const r = this.radii[i] * (0.75 + 0.35 * Math.sin(elapsed * 2 + i));
        this.positions[i * 3] = Math.cos(ang) * r;
        this.positions[i * 3 + 1] = p * this.riseHeight + Math.sin(elapsed * 3 + i) * 0.015;
        this.positions[i * 3 + 2] = Math.sin(ang) * r;
      } else {
        const expand = this.mode === 'bubbles' ? 1.0 : this.mode === 'fire' ? 1.0 - p * 0.35 : 1.0 + p * 1.65;
        const r = this.radii[i] * expand;
        this.positions[i * 3] = Math.cos(ang) * r;
        this.positions[i * 3 + 1] = p * this.riseHeight;
        this.positions[i * 3 + 2] = Math.sin(ang) * r;
      }
    }

    (this.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}

interface ActiveBurst {
  points: THREE.Points;
  velocities: Float32Array;
  age: number;
  maxAge: number;
  gravity: number;
}

/**
 * Lightweight one-shot 3D burst particle manager for tactile feedback
 * (tool spawn sparkles, liquid splashes, reaction pops, observation celebration).
 */
export class BurstParticleManager {
  private scene: THREE.Scene;
  private bursts: ActiveBurst[] = [];
  private enabled = true;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      for (const b of this.bursts) {
        this.scene.remove(b.points);
        b.points.geometry.dispose();
        (b.points.material as THREE.Material).dispose();
      }
      this.bursts = [];
    }
  }

  spawn(
    origin: THREE.Vector3,
    opts?: { colorHex?: number; count?: number; speed?: number; size?: number; gravity?: number; maxAge?: number }
  ): void {
    if (!this.enabled) return;
    const count = opts?.count ?? 22;
    const speed = opts?.speed ?? 0.65;
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.65;
      const sp = speed * (0.4 + Math.random() * 0.8);
      positions[i * 3] = origin.x + (Math.random() - 0.5) * 0.04;
      positions[i * 3 + 1] = origin.y + Math.random() * 0.04;
      positions[i * 3 + 2] = origin.z + (Math.random() - 0.5) * 0.04;
      velocities[i * 3] = Math.cos(theta) * Math.sin(phi) * sp;
      velocities[i * 3 + 1] = Math.cos(phi) * sp * 1.15 + 0.15;
      velocities[i * 3 + 2] = Math.sin(theta) * Math.sin(phi) * sp;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: opts?.colorHex ?? 0xffe066,
      map: getSoftDiscTexture() ?? undefined,
      size: opts?.size ?? 0.042,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const points = new THREE.Points(geo, mat);
    this.scene.add(points);
    this.bursts.push({
      points,
      velocities,
      age: 0,
      maxAge: opts?.maxAge ?? 0.72,
      gravity: opts?.gravity ?? -1.35
    });
  }

  update(dt: number): void {
    if (this.bursts.length === 0) return;
    const safeDt = Math.min(dt, 0.05);

    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.age += safeDt;
      if (b.age >= b.maxAge) {
        this.scene.remove(b.points);
        b.points.geometry.dispose();
        (b.points.material as THREE.Material).dispose();
        this.bursts.splice(i, 1);
        continue;
      }

      const attr = b.points.geometry.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let p = 0; p < arr.length; p += 3) {
        b.velocities[p + 1] += b.gravity * safeDt;
        arr[p] += b.velocities[p] * safeDt;
        arr[p + 1] += b.velocities[p + 1] * safeDt;
        arr[p + 2] += b.velocities[p + 2] * safeDt;
      }
      attr.needsUpdate = true;
      const mat = b.points.material as THREE.PointsMaterial;
      mat.opacity = Math.max(0, 1 - b.age / b.maxAge);
    }
  }

  dispose(): void {
    this.setEnabled(false);
  }
}
