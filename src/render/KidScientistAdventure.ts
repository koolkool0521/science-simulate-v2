import * as THREE from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { soundManager } from '../core/soundManager.ts';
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
  private headGroup!: THREE.Group;
  private eyeGroups: THREE.Group[] = [];
  private blinkTimer = 2.6;
  private carryAnchor = new THREE.Group();
  private carriedMesh: THREE.Object3D | null = null;
  private walkRing: THREE.Mesh;

  // External Rigged GLB Character (THREE.AnimationMixer + smooth crossfade)
  private riggedRoot: THREE.Group | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private actions = new Map<string, THREE.AnimationAction>();
  private activeActionName: string | null = null;
  private emoteTimer = 0;
  private dracoLoader = new DRACOLoader();
  private gltfLoader = new GLTFLoader();

  private floorY = -0.92;
  private exploreMode = true;
  private carried: CarriedToolState | null = null;
  private nearbyStation: WebStationInfo | null = null;
  private clickTarget: THREE.Vector3 | null = null;
  private keys = new Set<string>();
  private dpadDir = new THREE.Vector2(0, 0);
  private walkCycle = 0;
  private moveSpeedMultiplier = 1.0;

  private stationsGroup = new THREE.Group();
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

    this.root.add(this.stationsGroup);
    this.buildKidAvatar();
    this.loadExternalRiggedCharacter('/models/kid_scientist.glb');
    this.buildStations();
    this.resetPlayerPosition(true);
  }

  /**
   * Loads an external skeletal-rigged .glb character (bundled MIT RobotExpressive.glb
   * or any drop-in Ready Player Me / Mixamo / VRoid .glb at /public/models/kid_scientist.glb),
   * normalizes height to 1.38m standing on y=0, enhances Studio PBR reflections, and wires
   * THREE.AnimationMixer with smooth Idle / Walking / Wave / ThumbsUp crossfading!
   */
  private loadExternalRiggedCharacter(url: string): void {
    this.dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
    this.gltfLoader.setDRACOLoader(this.dracoLoader);

    this.gltfLoader.load(
      url,
      (gltf) => {
        const model = gltf.scene;
        model.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        box.getSize(size);
        const scale = 1.38 / Math.max(0.1, size.y);
        model.scale.setScalar(scale);

        model.updateMatrixWorld(true);
        const scaledBox = new THREE.Box3().setFromObject(model);
        const center = new THREE.Vector3();
        scaledBox.getCenter(center);
        model.position.set(-center.x, -scaledBox.min.y, -center.z);

        model.traverse((ch) => {
          const mesh = ch as THREE.Mesh;
          if (mesh.isMesh) {
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const m of mats) {
              const std = m as THREE.MeshStandardMaterial;
              if (std && 'envMapIntensity' in std) {
                std.envMapIntensity = 1.35;
              }
            }
          }
        });

        const rigWrap = new THREE.Group();
        rigWrap.name = 'RiggedScientistGLB';
        rigWrap.add(model);

        // Floating name badge above the rigged character
        const badge = makeSignSprite('어린이 과학자', '#ff8c19');
        badge.position.set(0, 1.58, 0);
        badge.scale.set(0.76, 0.17, 1);
        rigWrap.add(badge);

        // Re-parent carryAnchor in front of the rigged avatar so carried tools show cleanly
        this.carryAnchor.position.set(0, 0.78, 0.42);
        rigWrap.add(this.carryAnchor);

        this.riggedRoot = rigWrap;
        this.avatarRoot.add(rigWrap);
        // Hide procedural fallback body once rigged GLB is ready
        this.bodyPivot.visible = false;

        if (gltf.animations && gltf.animations.length > 0) {
          this.mixer = new THREE.AnimationMixer(model);
          for (const clip of gltf.animations) {
            this.actions.set(clip.name.toLowerCase(), this.mixer.clipAction(clip));
          }
          // Play greeting Wave once on spawn, then smoothly settle into Idle!
          if (this.hasClip('wave')) {
            this.playEmote('wave', 1.3);
          } else {
            this.fadeToState('idle', 0.2);
          }
        }
      },
      undefined,
      () => {
        // Fallback procedural sculpted Pixar character remains visible seamlessly!
      }
    );
  }

  private findAction(keyword: string): { key: string; action: THREE.AnimationAction } | null {
    const kw = keyword.toLowerCase();
    for (const [name, act] of this.actions.entries()) {
      if (name === kw || name.includes(kw)) return { key: name, action: act };
    }
    return null;
  }

  private hasClip(keyword: string): boolean {
    return this.findAction(keyword) !== null;
  }

  private fadeToState(keyword: string, duration = 0.22): void {
    const found = this.findAction(keyword);
    if (!found) return;
    if (this.activeActionName === found.key) return;

    const prev = this.activeActionName ? this.actions.get(this.activeActionName) : null;
    found.action.enabled = true;
    found.action.setLoop(THREE.LoopRepeat, Infinity);
    found.action.setEffectiveTimeScale(keyword === 'walk' ? 1.25 : 1.0);
    found.action.setEffectiveWeight(1);
    found.action.reset();
    found.action.play();
    if (prev && prev !== found.action) {
      prev.crossFadeTo(found.action, duration, false);
    }
    this.activeActionName = found.key;
  }

  playEmote(keyword: string, durationS = 1.2): void {
    const found = this.findAction(keyword);
    if (!found) return;
    const prev = this.activeActionName ? this.actions.get(this.activeActionName) : null;
    found.action.enabled = true;
    found.action.setLoop(THREE.LoopOnce, 1);
    found.action.clampWhenFinished = true;
    found.action.reset();
    found.action.play();
    if (prev && prev !== found.action) {
      prev.crossFadeTo(found.action, 0.16, false);
    }
    this.activeActionName = found.key;
    this.emoteTimer = durationS;
  }

  private buildKidAvatar(): void {
    this.avatarRoot.position.set(0.05, this.floorY, 1.95);
    this.avatarRoot.rotation.y = Math.PI;
    this.root.add(this.avatarRoot);
    this.avatarRoot.add(this.bodyPivot);

    // Soft ambient occlusion ground contact shadow directly beneath sneakers!
    const shCanvas = document.createElement('canvas');
    shCanvas.width = 64;
    shCanvas.height = 64;
    const sctx = shCanvas.getContext('2d')!;
    const sgrad = sctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    sgrad.addColorStop(0, 'rgba(15, 23, 42, 0.45)');
    sgrad.addColorStop(0.65, 'rgba(15, 23, 42, 0.16)');
    sgrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    sctx.fillStyle = sgrad;
    sctx.fillRect(0, 0, 64, 64);
    const groundShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.62, 0.62),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shCanvas), transparent: true, depthWrite: false })
    );
    groundShadow.rotation.x = -Math.PI / 2;
    groundShadow.position.y = 0.008;
    this.avatarRoot.add(groundShadow);

    // High-Craft Pixar/Nintendo-inspired Studio PBR materials (soft sheen + clearcoat!)
    const skinMat = new THREE.MeshPhysicalMaterial({
      color: 0xfcd7bd,
      roughness: 0.44,
      sheen: 0.45,
      sheenRoughness: 0.65,
      sheenColor: new THREE.Color(0xffb8a0),
      clearcoat: 0.08
    });
    const hairMat = new THREE.MeshPhysicalMaterial({
      color: 0x2c1e16,
      roughness: 0.36,
      clearcoat: 0.32,
      clearcoatRoughness: 0.38,
      sheen: 0.35,
      sheenColor: new THREE.Color(0x6b4b38)
    });
    const shirtMat = new THREE.MeshPhysicalMaterial({
      color: 0x38b2ac,
      roughness: 0.52,
      sheen: 0.35
    });
    const coatMat = new THREE.MeshPhysicalMaterial({
      color: 0xfbfdff,
      roughness: 0.46,
      sheen: 0.4,
      sheenColor: new THREE.Color(0xdbeafe),
      clearcoat: 0.06
    });

    // Inner mint science shirt
    const innerShirt = new THREE.Mesh(new THREE.CapsuleGeometry(0.138, 0.30, 12, 20), shirtMat);
    innerShirt.position.set(0, 0.58, 0.036);
    this.bodyPivot.add(innerShirt);

    // Tailored white lab coat torso + open lapels + collar + buttons + pockets!
    const coat = new THREE.Mesh(new THREE.CapsuleGeometry(0.178, 0.34, 12, 22), coatMat);
    coat.position.set(0, 0.56, -0.006);
    coat.castShadow = true;
    this.bodyPivot.add(coat);

    // Lab coat flared lower hem skirt
    const coatHem = new THREE.Mesh(new THREE.CylinderGeometry(0.176, 0.212, 0.22, 24, 1, false), coatMat);
    coatHem.position.set(0, 0.36, -0.006);
    coatHem.castShadow = true;
    this.bodyPivot.add(coatHem);

    // Coat collar & V-lapels
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.022, 12, 22), coatMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.80, 0.01);
    this.bodyPivot.add(collar);
    for (const sx of [-1, 1]) {
      const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.14, 0.018), coatMat);
      lapel.position.set(sx * 0.072, 0.72, 0.148);
      lapel.rotation.z = -sx * 0.28;
      lapel.rotation.y = sx * 0.22;
      this.bodyPivot.add(lapel);
    }

    // 3 pearl coat buttons + two pockets (with mini red pen & test tube!)
    const buttonMat = new THREE.MeshPhysicalMaterial({ color: 0xe2e8f0, roughness: 0.22, clearcoat: 0.8 });
    for (let i = 0; i < 3; i++) {
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), buttonMat);
      btn.position.set(0.022, 0.62 - i * 0.075, 0.175);
      this.bodyPivot.add(btn);
    }
    for (const sx of [-1, 1]) {
      const pkt = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.085, 0.018), coatMat);
      pkt.position.set(sx * 0.105, 0.44, 0.165);
      pkt.rotation.y = sx * 0.32;
      this.bodyPivot.add(pkt);
    }
    const pocketPen = new THREE.Mesh(
      new THREE.CylinderGeometry(0.006, 0.006, 0.065, 10),
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.3 })
    );
    pocketPen.position.set(-0.10, 0.49, 0.168);
    pocketPen.rotation.z = 0.14;
    this.bodyPivot.add(pocketPen);

    // Gold name badge on coat chest
    const nameTag = new THREE.Mesh(
      new THREE.BoxGeometry(0.085, 0.044, 0.014),
      new THREE.MeshPhysicalMaterial({ color: 0xffca28, roughness: 0.25, metalness: 0.35, clearcoat: 0.6 })
    );
    nameTag.position.set(0.105, 0.67, 0.155);
    nameTag.rotation.y = 0.35;
    this.bodyPivot.add(nameTag);

    // Cute sculpted orange backpack with rounded front pouch
    const pack = new THREE.Mesh(
      new THREE.BoxGeometry(0.25, 0.27, 0.125),
      new THREE.MeshPhysicalMaterial({ color: 0xff922b, roughness: 0.45, clearcoat: 0.15 })
    );
    pack.position.set(0, 0.58, -0.175);
    pack.castShadow = true;
    this.bodyPivot.add(pack);
    const pocket = new THREE.Mesh(
      new THREE.BoxGeometry(0.185, 0.11, 0.042),
      new THREE.MeshPhysicalMaterial({ color: 0xfcc419, roughness: 0.42, clearcoat: 0.15 })
    );
    pocket.position.set(0, 0.52, -0.245);
    this.bodyPivot.add(pocket);

    // Neck + Expressive Sculpted Head Group (supports subtle look-at & blinking!)
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.085, 16), skinMat);
    neck.position.y = 0.855;
    this.bodyPivot.add(neck);

    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 1.04, 0);
    this.bodyPivot.add(this.headGroup);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.188, 28, 22), skinMat);
    head.scale.set(1.0, 0.98, 0.96);
    head.castShadow = true;
    this.headGroup.add(head);

    // Cute small sculpted nose + joyful smile arc
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 10), skinMat);
    nose.position.set(0, -0.012, 0.182);
    this.headGroup.add(nose);

    const smileCurve = new THREE.TorusGeometry(0.032, 0.0055, 8, 16, Math.PI * 0.72);
    const smile = new THREE.Mesh(
      smileCurve,
      new THREE.MeshStandardMaterial({ color: 0xc95b54, roughness: 0.4 })
    );
    smile.position.set(0, -0.046, 0.168);
    smile.rotation.z = Math.PI * 1.14;
    this.headGroup.add(smile);

    // Layered expressive Pixar-style eyes (white sclera + chestnut iris + black pupil + twin catchlights!) + eyebrows
    const scleraMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.12, clearcoat: 0.9 });
    const irisMat = new THREE.MeshPhysicalMaterial({ color: 0x4a2c18, roughness: 0.15, clearcoat: 1.0 });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0f1116 });
    const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const cheekMat = new THREE.MeshStandardMaterial({ color: 0xff8a80, roughness: 0.65, transparent: true, opacity: 0.52 });

    this.eyeGroups = [];
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.038, 12, 10), skinMat);
      ear.scale.set(0.68, 1.08, 0.58);
      ear.position.set(sx * 0.182, -0.01, -0.005);
      this.headGroup.add(ear);

      const eyeGrp = new THREE.Group();
      eyeGrp.position.set(sx * 0.068, 0.018, 0.162);
      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.028, 14, 12), scleraMat);
      sclera.scale.set(0.95, 1.12, 0.58);
      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.020, 14, 12), irisMat);
      iris.scale.set(0.92, 1.08, 0.45);
      iris.position.set(0, -0.002, 0.012);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 10), pupilMat);
      pupil.scale.set(0.92, 1.05, 0.35);
      pupil.position.set(0, -0.002, 0.019);
      const glintBig = new THREE.Mesh(new THREE.SphereGeometry(0.0052, 8, 8), glintMat);
      glintBig.position.set(0.0065, 0.008, 0.023);
      const glintSmall = new THREE.Mesh(new THREE.SphereGeometry(0.0028, 8, 8), glintMat);
      glintSmall.position.set(-0.005, -0.006, 0.023);
      eyeGrp.add(sclera, iris, pupil, glintBig, glintSmall);
      this.headGroup.add(eyeGrp);
      this.eyeGroups.push(eyeGrp);

      // Expressive curved eyebrow
      const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.006, 0.032, 6, 8), hairMat);
      brow.rotation.z = Math.PI / 2 - sx * 0.14;
      brow.position.set(sx * 0.068, 0.064, 0.165);
      this.headGroup.add(brow);

      // Soft rosy cheek blush
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), cheekMat);
      cheek.scale.set(1.25, 0.62, 0.4);
      cheek.position.set(sx * 0.105, -0.032, 0.15);
      this.headGroup.add(cheek);
    }

    // Layered sculpted hair (main dome + curved forehead bangs + side locks + bouncy top ahoge tuft!)
    const hairDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.202, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.62),
      hairMat
    );
    hairDome.position.set(0, 0.026, -0.018);
    hairDome.castShadow = true;
    this.headGroup.add(hairDome);

    const bangAngles = [-0.52, -0.26, 0.0, 0.26, 0.52];
    for (let i = 0; i < bangAngles.length; i++) {
      const ang = bangAngles[i];
      const bang = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.052, 8, 10), hairMat);
      bang.position.set(Math.sin(ang) * 0.155, 0.105 - Math.abs(ang) * 0.025, Math.cos(ang) * 0.162);
      bang.rotation.x = 0.42;
      bang.rotation.z = -ang * 0.65;
      this.headGroup.add(bang);
    }
    const hairTuft = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.078, 12), hairMat);
    hairTuft.position.set(0.02, 0.228, 0.01);
    hairTuft.rotation.z = -0.35;
    this.headGroup.add(hairTuft);

    // High-craft reflective Physical-Glass Science Goggles resting on forehead!
    const goggleRimMat = new THREE.MeshPhysicalMaterial({ color: 0x0ea5e9, roughness: 0.25, clearcoat: 0.85 });
    const goggleLensMat = new THREE.MeshPhysicalMaterial({
      color: 0xdff7ff,
      transmission: 0.82,
      ior: 1.5,
      roughness: 0.05,
      thickness: 0.015,
      transparent: true,
      opacity: 0.92
    });
    for (const sx of [-1, 1]) {
      const gRim = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.011, 12, 22), goggleRimMat);
      gRim.position.set(sx * 0.056, 0.115, 0.168);
      gRim.rotation.y = sx * 0.22;
      gRim.rotation.x = -0.25;
      const gLens = new THREE.Mesh(new THREE.CircleGeometry(0.041, 20), goggleLensMat);
      gLens.position.set(sx * 0.056, 0.115, 0.172);
      gLens.rotation.y = sx * 0.22;
      gLens.rotation.x = -0.25;
      this.headGroup.add(gRim, gLens);
    }
    const gBridge = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.016, 0.016), goggleRimMat);
    gBridge.position.set(0, 0.115, 0.175);
    this.headGroup.add(gBridge);

    // Articulated Limbs + Sculpted Hands + Detailed Sneakers (with white rubber soles & toe caps!)
    const armGeo = new THREE.CapsuleGeometry(0.052, 0.21, 10, 14);
    this.leftArm = new THREE.Mesh(armGeo, coatMat);
    this.leftArm.position.set(-0.24, 0.58, 0);
    this.rightArm = new THREE.Mesh(armGeo, coatMat);
    this.rightArm.position.set(0.24, 0.58, 0);
    const cuffAccentMat = new THREE.MeshPhysicalMaterial({ color: 0x38b2ac, roughness: 0.45 });
    for (const arm of [this.leftArm, this.rightArm]) {
      arm.castShadow = true;
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.046, 0.024, 14), cuffAccentMat);
      cuff.position.y = -0.115;
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.044, 14, 12), skinMat);
      hand.position.y = -0.158;
      arm.add(cuff, hand);
    }
    this.bodyPivot.add(this.leftArm, this.rightArm);

    const legGeo = new THREE.CapsuleGeometry(0.06, 0.18, 10, 14);
    const legMat = new THREE.MeshPhysicalMaterial({ color: 0x26446b, roughness: 0.62, sheen: 0.25 });
    const shoeMat = new THREE.MeshPhysicalMaterial({ color: 0xf05438, roughness: 0.36, clearcoat: 0.25 });
    const soleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
    this.leftLeg = new THREE.Mesh(legGeo, legMat);
    this.leftLeg.position.set(-0.09, 0.21, 0);
    this.rightLeg = new THREE.Mesh(legGeo, legMat);
    this.rightLeg.position.set(0.09, 0.21, 0);
    for (const leg of [this.leftLeg, this.rightLeg]) {
      leg.castShadow = true;
      const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.085, 8, 12), shoeMat);
      shoe.rotation.x = Math.PI / 2;
      shoe.scale.set(1.15, 1.0, 0.78);
      shoe.position.set(0, -0.145, 0.035);
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.022, 0.165), soleMat);
      sole.position.set(0, -0.175, 0.032);
      leg.add(shoe, sole);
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
      this.stationsGroup.add(ring);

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
      this.stationsGroup.add(orb);

      const sign = makeSignSprite(d.titleKo, d.signBg);
      sign.position.set(d.pos.x, this.floorY + d.signY, d.pos.z);
      this.stationsGroup.add(sign);

      this.stations.push({ ...d, ring, orb, orbBaseY });
    }
  }

  setExploreMode(explore: boolean): void {
    this.exploreMode = explore;
    this.avatarRoot.visible = explore;
    this.stationsGroup.visible = explore;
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

  setMoveSpeedMultiplier(mult: number): void {
    this.moveSpeedMultiplier = Math.max(0.5, Math.min(2.0, mult));
  }

  clearAllInputs(): void {
    this.keys.clear();
    this.dpadDir.set(0, 0);
    this.clickTarget = null;
    this.walkRing.visible = false;
  }

  triggerInteract(): void {
    if (!this.exploreMode || !this.nearbyStation) return;
    if (this.hasClip('thumbsup')) this.playEmote('thumbsup', 0.9);
    else if (this.hasClip('wave')) this.playEmote('wave', 0.9);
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

    if (this.mixer) {
      this.mixer.update(dt);
    }
    if (this.emoteTimer > 0) {
      this.emoteTimer = Math.max(0, this.emoteTimer - dt);
    }

    if (move.lengthSq() > 0.001) {
      if (this.mixer) {
        this.emoteTimer = 0;
        this.fadeToState('walk', 0.18);
      }
      const sprinting = this.keys.has('shift');
      const speed = 2.85 * this.moveSpeedMultiplier * (sprinting ? 1.42 : 1.0);
      soundManager.play('step');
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
      if (this.mixer && this.emoteTimer <= 0) {
        this.fadeToState('idle', 0.25);
      }
      this.bodyPivot.position.y = Math.sin(elapsed * 2.4) * 0.014;
      this.leftLeg.rotation.x = 0;
      this.rightLeg.rotation.x = 0;
      const armRot = this.carried ? -0.95 : 0;
      this.leftArm.rotation.x = armRot;
      this.rightArm.rotation.x = armRot;
    }

    // Natural automatic blinking & gentle curious head tilt!
    this.blinkTimer -= dt;
    if (this.blinkTimer <= -0.14) {
      this.blinkTimer = 2.8 + Math.random() * 2.4;
    }
    const blinkScaleY = this.blinkTimer < 0 ? 0.12 : 1.0;
    for (const eg of this.eyeGroups) {
      eg.scale.y = THREE.MathUtils.lerp(eg.scale.y, blinkScaleY, Math.min(1, dt * 28));
    }
    if (this.headGroup) {
      this.headGroup.rotation.z = Math.sin(elapsed * 1.4) * 0.035;
      this.headGroup.rotation.y = Math.sin(elapsed * 0.8) * 0.06;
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
    this.mixer?.stopAllAction();
    this.dracoLoader.dispose();
    this.scene.remove(this.root);
  }
}
