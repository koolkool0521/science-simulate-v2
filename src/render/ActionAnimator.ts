import * as THREE from 'three';

export type ActionAnimKind =
  | 'dip_dropper'
  | 'apply_dropper'
  | 'transfer'
  | 'stir'
  | 'filter'
  | 'add_species'
  | 'push_cart';

export interface ActiveActionAnim {
  kind: ActionAnimKind;
  actorId?: string;
  targetId?: string;
  receiverId?: string;
  colorHex: number;
  labelKo: string;
  elapsed: number;
  duration: number;
  actorRestPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  receiverPos?: THREE.Vector3;
}

function makeFloatingToastSprite(text: string, bg = '#00695c'): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 320;
  c.height = 72;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(6, 6, 308, 60, 16);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 160, 36);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(0.46, 0.11, 1);
  return sp;
}

/**
 * 3D Action Animator for Science Simulate v2:
 * Drives unmistakable, kid-friendly physical animations for every lab action
 * (dropper suction/dropping, beaker tilt-pouring, glass rod stirring, funnel filtering,
 *  falling reagent droplets, ripple rings, and floating Korean feedback badges).
 */
export class ActionAnimator {
  private scene: THREE.Scene;
  private fxGroup = new THREE.Group();
  private active: ActiveActionAnim | null = null;

  // Reusable 3D FX primitives
  private droplets: THREE.Mesh[] = [];
  private rippleRing: THREE.Mesh;
  private suctionRing: THREE.Mesh;
  private pourStream: THREE.Mesh;
  private stirRod: THREE.Mesh;
  private pushArrow: THREE.Group;
  private toastSprite: THREE.Sprite | null = null;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.scene.add(this.fxGroup);

    const dropGeo = new THREE.SphereGeometry(0.014, 12, 10);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(
        dropGeo,
        new THREE.MeshStandardMaterial({ color: 0x7b4ba6, roughness: 0.15, emissive: 0x2a1040, emissiveIntensity: 0.3 })
      );
      m.visible = false;
      this.fxGroup.add(m);
      this.droplets.push(m);
    }

    this.rippleRing = new THREE.Mesh(
      new THREE.RingGeometry(0.02, 0.036, 28),
      new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    this.rippleRing.rotation.x = -Math.PI / 2;
    this.rippleRing.visible = false;
    this.fxGroup.add(this.rippleRing);

    this.suctionRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.048, 0.008, 10, 28),
      new THREE.MeshBasicMaterial({ color: 0x4dd0e1, transparent: true, opacity: 0.85 })
    );
    this.suctionRing.rotation.x = Math.PI / 2;
    this.suctionRing.visible = false;
    this.fxGroup.add(this.suctionRing);

    this.pourStream = new THREE.Mesh(
      new THREE.CylinderGeometry(0.011, 0.016, 0.24, 12),
      new THREE.MeshStandardMaterial({ color: 0x4fc3f7, transparent: true, opacity: 0.82, roughness: 0.1 })
    );
    this.pourStream.visible = false;
    this.fxGroup.add(this.pourStream);

    this.stirRod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.006, 0.006, 0.28, 10),
      new THREE.MeshPhysicalMaterial({ color: 0xe3f6ff, transparent: true, opacity: 0.78, roughness: 0.08 })
    );
    this.stirRod.visible = false;
    this.fxGroup.add(this.stirRod);

    this.pushArrow = new THREE.Group();
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.22, 12),
      new THREE.MeshStandardMaterial({ color: 0xff7043, emissive: 0xd84315, emissiveIntensity: 0.5 })
    );
    shaft.rotation.z = -Math.PI / 2;
    const head = new THREE.Mesh(
      new THREE.ConeGeometry(0.045, 0.1, 14),
      new THREE.MeshStandardMaterial({ color: 0xff7043, emissive: 0xd84315, emissiveIntensity: 0.5 })
    );
    head.rotation.z = -Math.PI / 2;
    head.position.x = 0.14;
    this.pushArrow.add(shaft, head);
    this.pushArrow.visible = false;
    this.fxGroup.add(this.pushArrow);
  }

  trigger(spec: {
    kind: ActionAnimKind;
    actorId?: string;
    targetId?: string;
    receiverId?: string;
    actorPos: THREE.Vector3;
    targetPos: THREE.Vector3;
    receiverPos?: THREE.Vector3;
    colorHex: number;
    labelKo: string;
  }): void {
    this.clearVisuals();
    const durationMap: Record<ActionAnimKind, number> = {
      dip_dropper: 1.55,
      apply_dropper: 1.45,
      transfer: 1.45,
      stir: 1.3,
      filter: 1.7,
      add_species: 1.0,
      push_cart: 1.1
    };
    this.active = {
      kind: spec.kind,
      actorId: spec.actorId,
      targetId: spec.targetId,
      receiverId: spec.receiverId,
      colorHex: spec.colorHex,
      labelKo: spec.labelKo,
      elapsed: 0,
      duration: durationMap[spec.kind],
      actorRestPos: spec.actorPos.clone(),
      targetPos: spec.targetPos.clone(),
      receiverPos: spec.receiverPos?.clone()
    };

    // Update FX colors to match actual liquid color!
    this.droplets.forEach((d) => {
      (d.material as THREE.MeshStandardMaterial).color.setHex(spec.colorHex);
    });
    (this.pourStream.material as THREE.MeshStandardMaterial).color.setHex(spec.colorHex);
    (this.rippleRing.material as THREE.MeshBasicMaterial).color.setHex(spec.colorHex);
    (this.suctionRing.material as THREE.MeshBasicMaterial).color.setHex(spec.colorHex);

    // Floating 3D feedback toast above target!
    this.toastSprite = makeFloatingToastSprite(
      spec.labelKo,
      spec.kind === 'dip_dropper' ? '#00796b' : spec.kind === 'apply_dropper' ? '#6a1b9a' : '#1565c0'
    );
    this.toastSprite.position.set(spec.targetPos.x, spec.targetPos.y + 0.44, spec.targetPos.z);
    this.fxGroup.add(this.toastSprite);
  }

  private clearVisuals(): void {
    this.droplets.forEach((d) => (d.visible = false));
    this.rippleRing.visible = false;
    this.suctionRing.visible = false;
    this.pourStream.visible = false;
    this.stirRod.visible = false;
    this.pushArrow.visible = false;
    if (this.toastSprite) {
      this.fxGroup.remove(this.toastSprite);
      (this.toastSprite.material as THREE.SpriteMaterial).map?.dispose();
      this.toastSprite.material.dispose();
      this.toastSprite = null;
    }
  }

  isAnimatingActor(id: string): boolean {
    return this.active !== null && this.active.actorId === id;
  }

  update(dt: number, getVisualGroup: (id: string) => THREE.Group | undefined): void {
    if (!this.active) return;
    const anim = this.active;
    anim.elapsed += dt;
    const u = Math.min(1, anim.elapsed / anim.duration);

    const actor = anim.actorId ? getVisualGroup(anim.actorId) : undefined;
    const smooth = (t: number) => t * t * (3 - 2 * t);

    if (this.toastSprite) {
      this.toastSprite.position.y = anim.targetPos.y + 0.40 + Math.sin(u * Math.PI) * 0.12;
      (this.toastSprite.material as THREE.SpriteMaterial).opacity = u < 0.8 ? 1 : (1 - u) * 5;
    }

    if (anim.kind === 'dip_dropper' && actor) {
      // Phase 1 (0..0.3): fly above source bottle
      // Phase 2 (0.3..0.68): dip tip into liquid, pulse bulb & show rising suction glow ring!
      // Phase 3 (0.68..1.0): lift up filled & return to resting spot
      const hoverPos = new THREE.Vector3(anim.targetPos.x, anim.targetPos.y + 0.28, anim.targetPos.z);
      const dipPos = new THREE.Vector3(anim.targetPos.x, anim.targetPos.y + 0.13, anim.targetPos.z);

      if (u < 0.3) {
        actor.position.lerpVectors(anim.actorRestPos, hoverPos, smooth(u / 0.3));
      } else if (u < 0.68) {
        const sub = (u - 0.3) / 0.38;
        const dipCurve = Math.sin(sub * Math.PI);
        actor.position.lerpVectors(hoverPos, dipPos, dipCurve);
        // Squeeze & puff scale pulse on dropper
        const pulse = 1 + Math.sin(sub * Math.PI * 3) * 0.12;
        actor.scale.set(pulse, 1, pulse);

        this.suctionRing.visible = true;
        this.suctionRing.position.set(anim.targetPos.x, anim.targetPos.y + 0.08 + sub * 0.14, anim.targetPos.z);
        this.suctionRing.scale.setScalar(1.3 - sub * 0.55);
      } else {
        this.suctionRing.visible = false;
        actor.scale.set(1, 1, 1);
        actor.position.lerpVectors(hoverPos, anim.actorRestPos, smooth((u - 0.68) / 0.32));
      }
    } else if (anim.kind === 'apply_dropper' && actor) {
      // Phase 1 (0..0.25): fly over target cup
      // Phase 2 (0.25..0.75): squeeze drops falling into cup + expanding color ripple ring!
      // Phase 3 (0.75..1.0): return to resting spot
      const hoverPos = new THREE.Vector3(anim.targetPos.x, anim.targetPos.y + 0.26, anim.targetPos.z);
      if (u < 0.25) {
        actor.position.lerpVectors(anim.actorRestPos, hoverPos, smooth(u / 0.25));
      } else if (u < 0.75) {
        const sub = (u - 0.25) / 0.5;
        actor.position.copy(hoverPos);
        const sq = 1 - Math.sin(sub * Math.PI * 4) * 0.1;
        actor.scale.set(sq, 1.05, sq);

        this.droplets.forEach((d, idx) => {
          const dropPhase = (sub * 2.4 + idx * 0.22) % 1;
          d.visible = true;
          d.position.set(
            anim.targetPos.x + Math.sin(idx * 2) * 0.008,
            hoverPos.y - 0.02 - dropPhase * 0.20,
            anim.targetPos.z + Math.cos(idx * 2) * 0.008
          );
        });
        this.rippleRing.visible = true;
        const rip = (sub * 3) % 1;
        this.rippleRing.position.set(anim.targetPos.x, anim.targetPos.y + 0.075, anim.targetPos.z);
        this.rippleRing.scale.setScalar(0.5 + rip * 2.2);
        (this.rippleRing.material as THREE.MeshBasicMaterial).opacity = 1 - rip;
      } else {
        this.droplets.forEach((d) => (d.visible = false));
        this.rippleRing.visible = false;
        actor.scale.set(1, 1, 1);
        actor.position.lerpVectors(hoverPos, anim.actorRestPos, smooth((u - 0.75) / 0.25));
      }
    } else if (anim.kind === 'transfer' && actor) {
      // Lift source beaker beside target, tilt 52°, draw liquid stream arc, return!
      const sideDir = anim.actorRestPos.x <= anim.targetPos.x ? -1 : 1;
      const pourPos = new THREE.Vector3(anim.targetPos.x + sideDir * 0.14, anim.targetPos.y + 0.25, anim.targetPos.z);
      if (u < 0.25) {
        actor.position.lerpVectors(anim.actorRestPos, pourPos, smooth(u / 0.25));
        actor.rotation.z = 0;
      } else if (u < 0.75) {
        const sub = (u - 0.25) / 0.5;
        actor.position.copy(pourPos);
        actor.rotation.z = -sideDir * Math.sin(sub * Math.PI) * 0.92;
        this.pourStream.visible = true;
        this.pourStream.position.set(anim.targetPos.x + sideDir * 0.03, anim.targetPos.y + 0.15, anim.targetPos.z);
        this.pourStream.rotation.z = sideDir * 0.18;
        this.rippleRing.visible = true;
        const rip = (sub * 3) % 1;
        this.rippleRing.position.set(anim.targetPos.x, anim.targetPos.y + 0.07, anim.targetPos.z);
        this.rippleRing.scale.setScalar(0.6 + rip * 2.1);
        (this.rippleRing.material as THREE.MeshBasicMaterial).opacity = 1 - rip;
      } else {
        this.pourStream.visible = false;
        this.rippleRing.visible = false;
        actor.rotation.z = 0;
        actor.position.lerpVectors(pourPos, anim.actorRestPos, smooth((u - 0.75) / 0.25));
      }
    } else if (anim.kind === 'stir') {
      // Glass stirring rod orbits smoothly inside beaker!
      this.stirRod.visible = true;
      const ang = u * Math.PI * 6;
      this.stirRod.position.set(
        anim.targetPos.x + Math.cos(ang) * 0.032,
        anim.targetPos.y + 0.16,
        anim.targetPos.z + Math.sin(ang) * 0.032
      );
      this.stirRod.rotation.z = Math.sin(ang) * 0.15;
      this.rippleRing.visible = true;
      this.rippleRing.position.set(anim.targetPos.x, anim.targetPos.y + 0.09, anim.targetPos.z);
      this.rippleRing.scale.setScalar(0.8 + ((u * 4) % 1) * 1.4);
    } else if (anim.kind === 'filter') {
      // Pour into funnel + dripping filtrate into receiving evaporating dish!
      this.pourStream.visible = u < 0.65;
      this.pourStream.position.set(anim.targetPos.x, anim.targetPos.y + 0.28, anim.targetPos.z);
      if (anim.receiverPos && u > 0.2) {
        this.droplets.forEach((d, idx) => {
          const ph = (u * 2.5 + idx * 0.2) % 1;
          d.visible = true;
          d.position.set(
            anim.receiverPos!.x,
            anim.receiverPos!.y + 0.18 - ph * 0.14,
            anim.receiverPos!.z
          );
        });
      }
    } else if (anim.kind === 'add_species') {
      // Falling droplets / powder grains into vessel + ripple
      this.droplets.forEach((d, idx) => {
        const ph = (u * 2.2 + idx * 0.16) % 1;
        d.visible = true;
        d.position.set(
          anim.targetPos.x + Math.cos(idx * 1.9) * 0.025,
          anim.targetPos.y + 0.30 - ph * 0.24,
          anim.targetPos.z + Math.sin(idx * 1.9) * 0.025
        );
      });
      this.rippleRing.visible = true;
      this.rippleRing.position.set(anim.targetPos.x, anim.targetPos.y + 0.08, anim.targetPos.z);
      this.rippleRing.scale.setScalar(0.6 + ((u * 2.5) % 1) * 1.8);
    } else if (anim.kind === 'push_cart') {
      this.pushArrow.visible = true;
      this.pushArrow.position.set(anim.targetPos.x - 0.28 + u * 0.18, anim.targetPos.y + 0.12, anim.targetPos.z);
    }

    if (u >= 1) {
      if (actor) {
        actor.position.copy(anim.actorRestPos);
        actor.rotation.z = 0;
        actor.scale.set(1, 1, 1);
      }
      this.clearVisuals();
      this.active = null;
    }
  }

  dispose(): void {
    this.clearVisuals();
    this.scene.remove(this.fxGroup);
  }
}
