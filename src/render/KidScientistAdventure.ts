import * as THREE from 'three';
import type { ApparatusType } from '../core/types.ts';

export type WebStationKind =
  | 'chalkboard'
  | 'cabinet'
  | 'reagent_cabinet'
  | 'workbench'
  | 'cart_track'
  | 'observation_desk'
  | 'anatomy_stand';

export interface WebStationInfo {
  kind: WebStationKind;
  titleKo: string;
  promptKo: string;
  pos: THREE.Vector3;
  radius: number;
  colorHex: number;
}

export interface CarriedToolState {
  type: ApparatusType;
  labelKo: string;
  colorHex: number;
}

export interface AdventureStateSnapshot {
  exploreMode: boolean;
  nearbyStation: WebStationInfo | null;
  carried: CarriedToolState | null;
}

function makeSignSprite(text: string, bg = '#2589ff'): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 360;
  c.height = 76;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(6, 6, 348, 64, 18);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px "Jua", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 180, 39);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
  sp.scale.set(0.95, 0.21, 1);
  return sp;
}

/**
 * Playable 3D Elementary Kid Scientist & 5 Interactive Classroom Stations
 * for Three.js Room A — works identically across High, Standard, and Low-Spec modes!
 */
export class KidScientistAdventure {
  private scene: THREE.Scene;
  private root = new THREE.Group();
  private avatarRoot = new THREE.Group();
  private bodyPivot = new THREE.Group();
  private leftArm!: THREE.Mesh;
  private rightArm!: THREE.Mesh;
  private leftLeg!: THREE.Mesh;
  private rightLeg!: THREE.Mesh;
  private carryAnchor = new THREE.Group();
  private carriedMesh: THREE.Object3D | null = null;
  private walkRing: THREE.Mesh;

  private floorY = -0.92;
  private exploreMode = true;
  private carried: CarriedToolState | null = null;
  private nearbyStation: WebStationInfo | null = null;
  private clickTarget: THREE.Vector3 | null = null;
  private keys = new Set<string>();
  private dpadDir = new THREE.Vector2(0, 0);
  private walkCycle = 0;

  private stations: Array<WebStationInfo & { ring: THREE.Mesh; orb: THREE.Mesh; orbBaseY: number }> = [];
  private onStateChanged: (snap: AdventureStateSnapshot) => void;
  private onInteract: (station: WebStationInfo) => void;

  constructor(
    scene: THREE.Scene,
    onStateChanged: (snap: AdventureStateSnapshot) => void,
    onInteract: (station: WebStationInfo) => void
  ) {
    this.scene = scene;
    this.onStateChanged = onStateChanged;
    this.onInteract = onInteract;
    this.scene.add(this.root);

    // Destination ring on classroom floor
    this.walkRing = new THREE.Mesh(
      new THREE.RingGeometry(0.14, 0.22, 24),
      new THREE.MeshBasicMaterial({ color: 0x1ec894, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    this.walkRing.rotation.x = -Math.PI / 2;
    this.walkRing.position.y = this.floorY + 0.015;
    this.walkRing.visible = false;
    this.root.add(this.walkRing);

    this.buildKidAvatar();
    this.buildStations();
    this.resetPlayerPosition(true);
  }

  private buildKidAvatar(): void {
    this.avatarRoot.position.set(0.05, this.floorY, 1.55);
    this.avatarRoot.rotation.y = Math.PI;
    this.root.add(this.avatarRoot);
    this.avatarRoot.add(this.bodyPivot);

    const skinMat = new THREE.MeshStandardMaterial({ color: 0xfad3b5, roughness: 0.42 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x2a1d15, roughness: 0.55 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: 0x38b2ac, roughness: 0.48 });

    // Mint collared shirt visible inside lab coat
    const innerShirt = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, 0.30, 8, 14), shirtMat);
    innerShirt.position.set(0, 0.58, 0.032);
    this.bodyPivot.add(innerShirt);

    // White science lab coat torso
    const coat = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.18, 0.34, 8, 14),
      new THREE.MeshStandardMaterial({ color: 0xf9fbff, roughness: 0.42 })
    );
    coat.position.set(0, 0.56, -0.008);
    coat.castShadow = true;
    this.bodyPivot.add(coat);

    // Gold name tag on lab coat chest
    const nameTag = new THREE.Mesh(
      new THREE.BoxGeometry(0.085, 0.045, 0.014),
      new THREE.MeshStandardMaterial({ color: 0xffca28, roughness: 0.35, metalness: 0.3 })
    );
    nameTag.position.set(0.10, 0.67, 0.145);
    this.bodyPivot.add(nameTag);

    // Cute orange backpack with front pocket
    const pack = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.28, 0.13),
      new THREE.MeshStandardMaterial({ color: 0xff922b, roughness: 0.45 })
    );
    pack.position.set(0, 0.58, -0.17);
    pack.castShadow = true;
    this.bodyPivot.add(pack);
    const pocket = new THREE.Mesh(
      new THREE.BoxGeometry(0.19, 0.11, 0.04),
      new THREE.MeshStandardMaterial({ color: 0xfcc419, roughness: 0.45 })
    );
    pocket.position.set(0, 0.52, -0.245);
    this.bodyPivot.add(pocket);

    // Neck + Head + Ears + Eyes + Rosy Cheeks
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.08, 12), skinMat);
    neck.position.y = 0.85;
    this.bodyPivot.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.185, 20, 16), skinMat);
    head.position.y = 1.03;
    head.castShadow = true;
    this.bodyPivot.add(head);

    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1a1a22, roughness: 0.15 });
    const cheekMat = new THREE.MeshStandardMaterial({ color: 0xf79d99, roughness: 0.5 });
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 10), skinMat);
      ear.scale.set(0.7, 1.1, 0.6);
      ear.position.set(sx * 0.175, 1.02, 0);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 10), eyeMat);
      eye.position.set(sx * 0.068, 1.045, 0.162);
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), cheekMat);
      cheek.scale.set(1.2, 0.65, 0.5);
      cheek.position.set(sx * 0.102, 0.995, 0.148);
      this.bodyPivot.add(ear, eye, cheek);
    }

    // Hair cap
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.198, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hairMat
    );
    hair.position.set(0, 1.07, -0.02);
    this.bodyPivot.add(hair);

    // Bright teal science goggles on forehead
    const goggles = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.085, 0.09),
      new THREE.MeshStandardMaterial({
        color: 0x22c3e8,
        roughness: 0.15,
        metalness: 0.25,
        emissive: 0x0b6b88,
        emissiveIntensity: 0.35
      })
    );
    goggles.position.set(0, 1.12, 0.16);
    this.bodyPivot.add(goggles);

    // Limbs + Hands + Sneakers
    const armGeo = new THREE.CapsuleGeometry(0.052, 0.20, 6, 10);
    const armMat = new THREE.MeshStandardMaterial({ color: 0xf4f7fa, roughness: 0.5 });
    this.leftArm = new THREE.Mesh(armGeo, armMat);
    this.leftArm.position.set(-0.24, 0.58, 0);
    this.rightArm = new THREE.Mesh(armGeo, armMat);
    this.rightArm.position.set(0.24, 0.58, 0);
    for (const arm of [this.leftArm, this.rightArm]) {
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 10), skinMat);
      hand.position.y = -0.15;
      arm.add(hand);
    }
    this.bodyPivot.add(this.leftArm, this.rightArm);

    const legGeo = new THREE.CapsuleGeometry(0.06, 0.18, 6, 10);
    const legMat = new THREE.MeshStandardMaterial({ color: 0x2c4a73, roughness: 0.65 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf05438, roughness: 0.45 });
    this.leftLeg = new THREE.Mesh(legGeo, legMat);
    this.leftLeg.position.set(-0.09, 0.21, 0);
    this.rightLeg = new THREE.Mesh(legGeo, legMat);
    this.rightLeg.position.set(0.09, 0.21, 0);
    for (const leg of [this.leftLeg, this.rightLeg]) {
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.065, 0.17), shoeMat);
      shoe.position.set(0, -0.15, 0.03);
      leg.add(shoe);
    }
    this.bodyPivot.add(this.leftLeg, this.rightLeg);

    // Floating name badge above kid
    const badge = makeSignSprite('어린이 과학자', '#ff8c19');
    badge.position.set(0, 1.48, 0);
    badge.scale.set(0.72, 0.16, 1);
    this.bodyPivot.add(badge);

    // Carry anchor in front of hands
    this.carryAnchor.position.set(0, 0.62, 0.32);
    this.bodyPivot.add(this.carryAnchor);
  }

  private buildStations(): void {
    // Realistic Nano Banana Korean Elementary Science Chalkboard on back wall!
    const chalkTex = new THREE.TextureLoader().load('/textures/classroom-chalkboard.jpg');
    chalkTex.colorSpace = THREE.SRGBColorSpace;
    const chalkFrame = new THREE.Mesh(
      new THREE.BoxGeometry(2.85, 1.38, 0.05),
      new THREE.MeshStandardMaterial({ color: 0xb98249, roughness: 0.52 })
    );
    chalkFrame.position.set(-0.25, 1.24, -3.26);
    this.root.add(chalkFrame);

    const chalkFace = new THREE.Mesh(
      new THREE.PlaneGeometry(2.74, 1.28),
      new THREE.MeshBasicMaterial({ map: chalkTex })
    );
    chalkFace.position.set(-0.25, 1.24, -3.23);
    this.root.add(chalkFace);

    const defs: Array<WebStationInfo & { signBg: string; signY: number }> = [
      {
        kind: 'chalkboard',
        titleKo: '칠판 (학습 목표)',
        promptKo: '📋 칠판에서 오늘의 학습 목표 보기!',
        pos: new THREE.Vector3(-0.25, this.floorY, -2.45),
        radius: 1.25,
        colorHex: 0x1ec894,
        signBg: '#0f8c66',
        signY: 1.78
      },
      {
        kind: 'cabinet',
        titleKo: '과학 도구함',
        promptKo: '🧰 도구함에서 실험 도구 꺼내기!',
        pos: new THREE.Vector3(-2.65, this.floorY, -2.28),
        radius: 1.25,
        colorHex: 0x2589ff,
        signBg: '#196bd4',
        signY: 1.65
      },
      {
        kind: 'reagent_cabinet',
        titleKo: '시약함 (약품 보관함)',
        promptKo: '🧪 시약함에서 산성·염기성·지시약·가루 꺼내기!',
        pos: new THREE.Vector3(-3.65, this.floorY, -0.45),
        radius: 1.30,
        colorHex: 0xae3ec9,
        signBg: '#9c36b5',
        signY: 1.72
      },
      {
        kind: 'workbench',
        titleKo: '중앙 실험 책상',
        promptKo: '🔬 실험 책상에서 실험 시작하기!',
        pos: new THREE.Vector3(0.05, this.floorY, 1.38),
        radius: 1.30,
        colorHex: 0xff922b,
        signBg: '#e07200',
        signY: 1.48
      },
      {
        kind: 'cart_track',
        titleKo: '실험 수레 트랙',
        promptKo: '🚗 실험 수레 힘·빠르기 실험하기!',
        pos: new THREE.Vector3(-2.15, this.floorY, 1.18),
        radius: 1.15,
        colorHex: 0x00acc1,
        signBg: '#00838f',
        signY: 1.42
      },
      {
        kind: 'observation_desk',
        titleKo: '관찰 기록대 · 세척대',
        promptKo: '📝 관찰 기록 작성 & 스포이트 세척!',
        pos: new THREE.Vector3(3.35, this.floorY, -2.05),
        radius: 1.25,
        colorHex: 0x845ef7,
        signBg: '#6741d9',
        signY: 1.60
      },
      {
        kind: 'anatomy_stand',
        titleKo: '인체구조모형 관찰대',
        promptKo: '🫀 살아 움직이는 인체구조모형 확대 관찰하기!',
        pos: new THREE.Vector3(3.25, this.floorY, 0.55),
        radius: 1.30,
        colorHex: 0xe63946,
        signBg: '#c92a2a',
        signY: 1.85
      }
    ];

    for (const d of defs) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.32, 0.44, 28),
        new THREE.MeshBasicMaterial({ color: d.colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(d.pos.x, this.floorY + 0.016, d.pos.z);
      this.root.add(ring);

      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.085, 14, 12),
        new THREE.MeshStandardMaterial({
          color: d.colorHex,
          emissive: d.colorHex,
          emissiveIntensity: 0.95,
          roughness: 0.2
        })
      );
      const orbBaseY = this.floorY + d.signY - 0.25;
      orb.position.set(d.pos.x, orbBaseY, d.pos.z);
      this.root.add(orb);

      const sign = makeSignSprite(d.titleKo, d.signBg);
      sign.position.set(d.pos.x, this.floorY + d.signY, d.pos.z);
      this.root.add(sign);

      this.stations.push({ ...d, ring, orb, orbBaseY });
    }
  }

  setExploreMode(explore: boolean): void {
    this.exploreMode = explore;
    this.avatarRoot.visible = explore;
    if (!explore) {
      this.clickTarget = null;
      this.walkRing.visible = false;
      this.dpadDir.set(0, 0);
      this.keys.clear();
    }
    this.notify();
  }

  isExploreMode(): boolean {
    return this.exploreMode;
  }

  setKey(key: string, pressed: boolean): void {
    const k = key.toLowerCase();
    if (pressed) {
      this.keys.add(k);
      if (this.exploreMode && (k === 'e' || k === ' ')) {
        this.triggerInteract();
      }
    } else {
      this.keys.delete(k);
    }
  }

  setDpad(x: number, y: number): void {
    this.dpadDir.set(x, y);
    if (x !== 0 || y !== 0) {
      this.clickTarget = null;
      this.walkRing.visible = false;
    }
  }

  walkToFloorPoint(pt: THREE.Vector3): void {
    if (!this.exploreMode) return;
    const clampedX = Math.max(-4.05, Math.min(4.05, pt.x));
    const clampedZ = Math.max(-2.75, Math.min(2.85, pt.z));
    this.clickTarget = new THREE.Vector3(clampedX, this.floorY, clampedZ);
    this.walkRing.position.set(clampedX, this.floorY + 0.018, clampedZ);
    this.walkRing.visible = true;
  }

  pickUpTool(tool: CarriedToolState): void {
    this.clearCarriedTool();
    this.carried = tool;
    const geo =
      tool.type === 'dropper'
        ? new THREE.CapsuleGeometry(0.035, 0.16, 6, 10)
        : new THREE.CylinderGeometry(0.08, 0.08, 0.16, 14);
    this.carriedMesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ color: tool.colorHex, roughness: 0.25, metalness: 0.1 })
    );
    this.carryAnchor.add(this.carriedMesh);
    this.notify();
  }

  consumeCarriedTool(): CarriedToolState | null {
    const c = this.carried;
    this.clearCarriedTool();
    this.notify();
    return c;
  }

  clearCarriedTool(): void {
    this.carried = null;
    if (this.carriedMesh) {
      this.carryAnchor.remove(this.carriedMesh);
      this.carriedMesh = null;
    }
  }

  triggerInteract(): void {
    if (!this.exploreMode || !this.nearbyStation) return;
    this.onInteract(this.nearbyStation);
  }

  resetPlayerPosition(silent = false): void {
    this.avatarRoot.position.set(0.05, this.floorY, 1.95);
    this.avatarRoot.rotation.y = Math.PI;
    this.clickTarget = null;
    this.walkRing.visible = false;
    this.checkNearbyStation(silent);
  }

  getPlayerPosition(): THREE.Vector3 {
    return this.avatarRoot.position.clone();
  }

  getSnapshot(): AdventureStateSnapshot {
    return {
      exploreMode: this.exploreMode,
      nearbyStation: this.nearbyStation,
      carried: this.carried
    };
  }

  update(dt: number, elapsed: number, camera: THREE.PerspectiveCamera, controlsTarget: THREE.Vector3): void {
    // Animate station beacons
    for (const s of this.stations) {
      const active = this.nearbyStation?.kind === s.kind;
      s.orb.position.y = s.orbBaseY + Math.sin(elapsed * (active ? 5.5 : 2.6)) * 0.06;
      const sc = active ? 1.35 : 1.0;
      s.orb.scale.setScalar(sc);
      (s.ring.material as THREE.MeshBasicMaterial).opacity = active ? 0.98 : 0.55;
    }

    if (!this.exploreMode) return;

    // Combine keyboard + touch D-pad
    let dx = this.dpadDir.x;
    let dz = -this.dpadDir.y;
    if (this.keys.has('a') || this.keys.has('arrowleft')) dx -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) dx += 1;
    if (this.keys.has('w') || this.keys.has('arrowup')) dz -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) dz += 1;

    const move = new THREE.Vector3(dx, 0, dz);
    if (move.lengthSq() > 0.01) {
      move.normalize();
      this.clickTarget = null;
      this.walkRing.visible = false;
    } else if (this.clickTarget) {
      const toT = new THREE.Vector3(
        this.clickTarget.x - this.avatarRoot.position.x,
        0,
        this.clickTarget.z - this.avatarRoot.position.z
      );
      if (toT.length() < 0.14) {
        this.clickTarget = null;
        this.walkRing.visible = false;
      } else {
        move.copy(toT.normalize());
      }
    }

    if (move.lengthSq() > 0.001) {
      const speed = 2.85;
      let nx = Math.max(-4.05, Math.min(4.05, this.avatarRoot.position.x + move.x * speed * dt));
      let nz = Math.max(-2.75, Math.min(2.85, this.avatarRoot.position.z + move.z * speed * dt));

      // Keep kid smoothly outside the expanded center workbench legs footprint (x in [-2.22, 2.32], z in [-0.94, 1.04])
      if (nx > -2.22 && nx < 2.32 && nz > -0.94 && nz < 1.04) {
        const distLeft = Math.abs(nx - -2.22);
        const distRight = Math.abs(2.32 - nx);
        const distBack = Math.abs(nz - -0.94);
        const distFront = Math.abs(1.04 - nz);
        const m = Math.min(distLeft, distRight, distBack, distFront);
        if (m === distFront) nz = 1.04;
        else if (m === distBack) nz = -0.94;
        else if (m === distLeft) nx = -2.22;
        else nx = 2.32;
      }

      this.avatarRoot.position.set(nx, this.floorY, nz);
      const targetYaw = Math.atan2(move.x, move.z);
      let diff = targetYaw - this.avatarRoot.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.avatarRoot.rotation.y += diff * Math.min(1, dt * 11);

      this.walkCycle += dt * 11;
      const swing = Math.sin(this.walkCycle) * 0.52;
      this.bodyPivot.position.y = Math.abs(Math.sin(this.walkCycle)) * 0.055;
      this.leftLeg.rotation.x = swing;
      this.rightLeg.rotation.x = -swing;
      if (this.carried) {
        this.leftArm.rotation.x = -0.95;
        this.rightArm.rotation.x = -0.95;
      } else {
        this.leftArm.rotation.x = -swing * 0.7;
        this.rightArm.rotation.x = swing * 0.7;
      }
    } else {
      this.bodyPivot.position.y = Math.sin(elapsed * 2.4) * 0.014;
      this.leftLeg.rotation.x = 0;
      this.rightLeg.rotation.x = 0;
      const armRot = this.carried ? -0.95 : 0;
      this.leftArm.rotation.x = armRot;
      this.rightArm.rotation.x = armRot;
    }

    // Smooth third-person classroom adventure camera following the Kid Scientist in expanded classroom!
    const p = this.avatarRoot.position;
    const desiredCamPos = new THREE.Vector3(p.x * 0.68, 1.98, p.z + 2.85);
    const desiredLook = new THREE.Vector3(p.x * 0.82, 0.08, p.z - 0.35);
    camera.position.lerp(desiredCamPos, Math.min(1, dt * 5.5));
    controlsTarget.lerp(desiredLook, Math.min(1, dt * 6.5));
    camera.lookAt(controlsTarget);

    this.checkNearbyStation();
  }

  private checkNearbyStation(silent = false): void {
    const p = this.avatarRoot.position;
    let best: WebStationInfo | null = null;
    let bestDist = Infinity;
    for (const s of this.stations) {
      const d = Math.hypot(p.x - s.pos.x, p.z - s.pos.z);
      if (d <= s.radius && d < bestDist) {
        bestDist = d;
        best = s;
      }
    }
    if (best?.kind !== this.nearbyStation?.kind) {
      this.nearbyStation = best;
      if (!silent) this.notify();
    }
  }

  private notify(): void {
    this.onStateChanged(this.getSnapshot());
  }

  dispose(): void {
    this.scene.remove(this.root);
  }
}
