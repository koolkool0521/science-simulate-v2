import * as THREE from 'three';

export type ReactionParticleMode = 'bubbles' | 'steam' | 'smoke' | 'wind';

export interface ReactionParticleConfig {
  mode: ReactionParticleMode;
  count?: number;
  colorHex?: number;
  spreadRadius?: number;
  riseHeight?: number;
  speed?: number;
}

/**
 * Reusable THREE.Points particle system for elementary science reactions:
 * - bubbles: rising effervescent gas bubbles inside liquid vessels (CO2 / O2)
 * - steam: white billowing vapor rising from heated beakers / evaporating dishes
 * - smoke: warm dark/orange volcanic or heating reaction smoke plumes
 * - wind: horizontal directional airflow streams (land/sea breeze, weather)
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
    this.count = cfg.count ?? (cfg.mode === 'bubbles' ? 42 : cfg.mode === 'wind' ? 48 : 36);
    this.spreadRadius = cfg.spreadRadius ?? (cfg.mode === 'wind' ? 0.24 : 0.045);
    this.riseHeight = cfg.riseHeight ?? (cfg.mode === 'bubbles' ? 0.09 : cfg.mode === 'wind' ? 0.14 : 0.26);
    this.speed = cfg.speed ?? (cfg.mode === 'bubbles' ? 0.65 : cfg.mode === 'wind' ? 0.85 : 0.42);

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
        : 0x38bdf8;
    const defaultSize =
      cfg.mode === 'bubbles' ? 0.011 : cfg.mode === 'wind' ? 0.016 : cfg.mode === 'smoke' ? 0.032 : 0.024;

    this.material = new THREE.PointsMaterial({
      color: cfg.colorHex ?? defaultColor,
      size: defaultSize,
      transparent: true,
      opacity: cfg.mode === 'bubbles' ? 0.88 : 0.68,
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
      const ang = this.angles[i] + elapsed * (this.mode === 'bubbles' ? 1.1 : 0.5);

      if (this.mode === 'wind') {
        const x = (p - 0.5) * this.spreadRadius * 2.2;
        const y = 0.05 + Math.sin(p * Math.PI * 2 + this.angles[i]) * 0.022 + (i % 4) * 0.03;
        const z = Math.cos(this.angles[i]) * 0.07;
        this.positions[i * 3] = x;
        this.positions[i * 3 + 1] = y;
        this.positions[i * 3 + 2] = z;
      } else {
        const expand = this.mode === 'bubbles' ? 1.0 : 1.0 + p * 1.65;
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
