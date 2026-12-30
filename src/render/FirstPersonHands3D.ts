import * as THREE from 'three';

export type HandPoseKind =
  | 'idle'
  | 'grip_beaker'
  | 'pinch_dropper'
  | 'insert_battery'
  | 'press_switch'
  | 'hold_thermometer'
  | 'hold_magnet'
  | 'operate_syringe'
  | 'turn_knob'
  | 'push_palm'
  | 'stir_grip'
  | 'pour_powder';

interface ArticulatedHand {
  root: THREE.Group;
  wristPivot: THREE.Group;
  thumbPivot: THREE.Group;
  fingerPivots: THREE.Group[]; // index, middle, ring, pinky
  fingerTips: THREE.Group[];
  heldBatteryProp: THREE.Group;
}

/**
 * First-Person 3D Articulated Hands (왼손 · 오른손 + 흰 실험가운 소매)
 * Rests naturally in the lower foreground in Workbench mode and reaches directly onto
 * 3D laboratory apparatus during every experiment action (pouring, squeezing dropper,
 * inserting AA battery, toggling knife switch, dipping thermometer, sweeping magnet,
 * pushing syringe plunger, turning hotplate dial, pushing dynamics cart, stirring).
 */
export class FirstPersonHands3D {
  public readonly root = new THREE.Group();
  private leftHand: ArticulatedHand;
  private rightHand: ArticulatedHand;
  private enabled = true;
  private disposables: Array<{ dispose: () => void }> = [];

  private activePose: HandPoseKind = 'idle';
  private rightTargetWorld = new THREE.Vector3();
  private rightTargetEuler = new THREE.Euler();
  private rightActive = false;

  private leftTargetWorld = new THREE.Vector3();
  private leftTargetEuler = new THREE.Euler();
  private leftActive = false;

  private pinchAmount = 0; // 0..1 squeeze animation for dropper/knob/plunger
  private showHeldBattery = false;

  constructor(scene: THREE.Scene) {
    this.root.name = 'FirstPersonHands3D';
    this.leftHand = this.buildHand(-1);
    this.rightHand = this.buildHand(1);
    this.root.add(this.leftHand.root, this.rightHand.root);
    scene.add(this.root);
  }

  private track<T extends { dispose: () => void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  private buildHand(side: -1 | 1): ArticulatedHand {
    const root = new THREE.Group();
    const wristPivot = new THREE.Group();
    root.add(wristPivot);

    const skinMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0xfbd3b8,
        roughness: 0.42,
        sheen: 0.42,
        sheenRoughness: 0.65,
        sheenColor: new THREE.Color(0xffb59b),
        clearcoat: 0.06
      })
    );
    const coatMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0xfbfdff,
        roughness: 0.48,
        sheen: 0.35,
        sheenColor: new THREE.Color(0xdbeafe)
      })
    );
    const cuffMat = this.track(new THREE.MeshPhysicalMaterial({ color: 0x38b2ac, roughness: 0.46, clearcoat: 0.12 }));

    // Forearm with crisp white lab-coat sleeve extending backward toward the student (+Z in hand local space)
    const sleeve = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.036, 0.044, 0.30, 18)), coatMat);
    sleeve.rotation.x = Math.PI / 2;
    sleeve.position.set(0, -0.008, 0.21);
    sleeve.castShadow = true;
    wristPivot.add(sleeve);

    const mintCuff = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.034, 0.035, 0.025, 18)), cuffMat);
    mintCuff.rotation.x = Math.PI / 2;
    mintCuff.position.set(0, -0.006, 0.068);
    wristPivot.add(mintCuff);

    const cuffBtn = new THREE.Mesh(
      this.track(new THREE.SphereGeometry(0.005, 10, 8)),
      this.track(new THREE.MeshPhysicalMaterial({ color: 0xf59f00, metalness: 0.7, roughness: 0.25 }))
    );
    cuffBtn.position.set(side * 0.032, 0.006, 0.072);
    wristPivot.add(cuffBtn);

    // Smooth sculpted palm cushion (extends forward toward -Z so fingertips reach target cleanly!)
    const palm = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.042, 18, 14)), skinMat);
    palm.scale.set(0.92, 0.36, 1.04);
    palm.position.set(0, 0, 0.01);
    palm.castShadow = true;
    wristPivot.add(palm);

    // Rounded wrist knuckle cushion
    const wrist = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.032, 12, 10)), skinMat);
    wrist.scale.set(1.05, 0.68, 0.9);
    wrist.position.set(0, -0.002, 0.052);
    wristPivot.add(wrist);

    // Articulated Thumb (inner side: -side * X)
    const thumbPivot = new THREE.Group();
    thumbPivot.position.set(-side * 0.036, -0.002, 0.012);
    const thumbBase = new THREE.Mesh(this.track(new THREE.CapsuleGeometry(0.010, 0.032, 6, 8)), skinMat);
    thumbBase.rotation.x = Math.PI / 2;
    thumbBase.rotation.z = side * 0.45;
    thumbBase.position.set(-side * 0.014, 0, -0.022);
    thumbBase.castShadow = true;
    thumbPivot.add(thumbBase);
    wristPivot.add(thumbPivot);

    // 4 Articulated Fingers (index, middle, ring, pinky)
    const fingerPivots: THREE.Group[] = [];
    const fingerTips: THREE.Group[] = [];
    const xOffsets = [-side * 0.027, -side * 0.009, side * 0.009, side * 0.026];
    const lengths = [0.036, 0.041, 0.038, 0.030];

    for (let i = 0; i < 4; i++) {
      const fp = new THREE.Group();
      fp.position.set(xOffsets[i], 0.002, -0.030);
      const prox = new THREE.Mesh(this.track(new THREE.CapsuleGeometry(0.0085, lengths[i] * 0.65, 6, 8)), skinMat);
      prox.rotation.x = Math.PI / 2;
      prox.position.set(0, 0, -lengths[i] * 0.5);
      prox.castShadow = true;
      fp.add(prox);

      const tipPivot = new THREE.Group();
      tipPivot.position.set(0, 0, -lengths[i] * 0.92);
      const dist = new THREE.Mesh(this.track(new THREE.CapsuleGeometry(0.0076, lengths[i] * 0.52, 6, 8)), skinMat);
      dist.rotation.x = Math.PI / 2;
      dist.position.set(0, 0, -lengths[i] * 0.38);
      dist.castShadow = true;
      tipPivot.add(dist);

      fp.add(tipPivot);
      wristPivot.add(fp);
      fingerPivots.push(fp);
      fingerTips.push(tipPivot);
    }

    // Optional mini AA Battery held between thumb & index during 'insert_battery' animation!
    const heldBatteryProp = new THREE.Group();
    const cellBody = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.011, 0.011, 0.068, 12)),
      this.track(new THREE.MeshStandardMaterial({ color: 0x1971c2, metalness: 0.45, roughness: 0.3 }))
    );
    cellBody.rotation.z = Math.PI / 2;
    const cellCap = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.005, 0.005, 0.008, 10)),
      this.track(new THREE.MeshStandardMaterial({ color: 0xfcc419, metalness: 0.85, roughness: 0.2 }))
    );
    cellCap.rotation.z = Math.PI / 2;
    cellCap.position.x = 0.037;
    heldBatteryProp.add(cellBody, cellCap);
    heldBatteryProp.position.set(0, -0.022, -0.065);
    heldBatteryProp.visible = false;
    wristPivot.add(heldBatteryProp);

    return { root, wristPivot, thumbPivot, fingerPivots, fingerTips, heldBatteryProp };
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.root.visible = enabled;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  setIdle(): void {
    this.activePose = 'idle';
    this.rightActive = false;
    this.leftActive = false;
    this.pinchAmount = 0;
    this.showHeldBattery = false;
  }

  setRightTarget(pos: THREE.Vector3, euler: THREE.Euler, pose: HandPoseKind, pinch = 0, heldBattery = false): void {
    this.activePose = pose;
    this.rightTargetWorld.copy(pos);
    this.rightTargetEuler.copy(euler);
    this.rightActive = true;
    this.pinchAmount = pinch;
    this.showHeldBattery = heldBattery;
  }

  setLeftTarget(pos: THREE.Vector3, euler: THREE.Euler): void {
    this.leftTargetWorld.copy(pos);
    this.leftTargetEuler.copy(euler);
    this.leftActive = true;
  }

  private applyFingerPose(hand: ArticulatedHand, pose: HandPoseKind, pinch: number, isRight: boolean): void {
    let curl = [0.22, 0.26, 0.30, 0.35];
    let tipCurl = [0.2, 0.24, 0.28, 0.32];
    let thumbY = 0;
    let thumbX = 0.15;

    if (pose === 'grip_beaker' || pose === 'stir_grip' || pose === 'hold_magnet') {
      curl = [0.85, 0.92, 0.95, 0.92];
      tipCurl = [0.75, 0.82, 0.85, 0.80];
      thumbX = 0.55;
      thumbY = isRight ? 0.45 : -0.45;
    } else if (pose === 'pinch_dropper' || pose === 'turn_knob' || pose === 'hold_thermometer' || pose === 'insert_battery') {
      const sq = 0.55 + pinch * 0.45;
      curl = [sq, 0.72, 0.85, 0.90];
      tipCurl = [sq * 0.85, 0.65, 0.75, 0.80];
      thumbX = 0.4 + pinch * 0.45;
      thumbY = isRight ? 0.55 : -0.55;
    } else if (pose === 'press_switch') {
      // Index finger pointing straight down to press switch lever!
      curl = [0.12, 1.15, 1.22, 1.25];
      tipCurl = [0.15, 0.95, 1.0, 1.0];
      thumbX = 0.5;
    } else if (pose === 'push_palm') {
      // Flat open palm pushing forward!
      curl = [-0.08, -0.05, -0.04, -0.02];
      tipCurl = [0.05, 0.05, 0.05, 0.05];
      thumbX = -0.15;
    } else if (pose === 'operate_syringe') {
      curl = isRight ? [0.75, 0.95, 1.05, 1.1] : [0.95, 1.0, 1.0, 0.95];
      tipCurl = [0.65, 0.85, 0.9, 0.9];
      thumbX = isRight ? 0.2 + pinch * 0.5 : 0.6;
    } else if (pose === 'pour_powder') {
      curl = [0.65, 0.78, 0.88, 0.92];
      tipCurl = [0.55, 0.68, 0.75, 0.8];
      thumbX = 0.45;
    }

    for (let i = 0; i < 4; i++) {
      hand.fingerPivots[i].rotation.x = THREE.MathUtils.lerp(hand.fingerPivots[i].rotation.x, -curl[i], 0.25);
      hand.fingerTips[i].rotation.x = THREE.MathUtils.lerp(hand.fingerTips[i].rotation.x, -tipCurl[i], 0.25);
    }
    hand.thumbPivot.rotation.x = THREE.MathUtils.lerp(hand.thumbPivot.rotation.x, -thumbX, 0.25);
    hand.thumbPivot.rotation.y = THREE.MathUtils.lerp(hand.thumbPivot.rotation.y, thumbY, 0.25);
  }

  update(dt: number, elapsed: number, camera: THREE.PerspectiveCamera, visibleInWorkbench: boolean): void {
    const show = this.enabled && visibleInWorkbench;
    this.root.visible = show;
    if (!show) return;

    const smooth = Math.min(1, dt * 11);

    // Compute subtle natural first-person resting positions relative to camera!
    const camRight = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    const camUp = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    const camFwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);

    const idleBob = Math.sin(elapsed * 2.1) * 0.008;
    const idleLeftPos = camera.position
      .clone()
      .addScaledVector(camFwd, 0.52)
      .addScaledVector(camRight, -0.26)
      .addScaledVector(camUp, -0.21 + idleBob);
    const idleRightPos = camera.position
      .clone()
      .addScaledVector(camFwd, 0.52)
      .addScaledVector(camRight, 0.26)
      .addScaledVector(camUp, -0.21 - idleBob);

    const baseCamQuat = camera.quaternion.clone();

    if (this.rightActive) {
      this.rightHand.root.position.lerp(this.rightTargetWorld, smooth);
      const q = new THREE.Quaternion().setFromEuler(this.rightTargetEuler);
      this.rightHand.root.quaternion.slerp(q, smooth);
      this.rightHand.heldBatteryProp.visible = this.showHeldBattery;
      this.applyFingerPose(this.rightHand, this.activePose, this.pinchAmount, true);
    } else {
      this.rightHand.root.position.lerp(idleRightPos, smooth);
      const restQ = baseCamQuat.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.28, -0.22, -0.15)));
      this.rightHand.root.quaternion.slerp(restQ, smooth);
      this.rightHand.heldBatteryProp.visible = false;
      this.applyFingerPose(this.rightHand, 'idle', 0, true);
    }

    if (this.leftActive) {
      this.leftHand.root.position.lerp(this.leftTargetWorld, smooth);
      const q = new THREE.Quaternion().setFromEuler(this.leftTargetEuler);
      this.leftHand.root.quaternion.slerp(q, smooth);
      this.applyFingerPose(this.leftHand, this.activePose, this.pinchAmount, false);
    } else {
      this.leftHand.root.position.lerp(idleLeftPos, smooth);
      const restQ = baseCamQuat.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.28, 0.22, 0.15)));
      this.leftHand.root.quaternion.slerp(restQ, smooth);
      this.applyFingerPose(this.leftHand, 'idle', 0, false);
    }
  }

  dispose(): void {
    this.disposables.forEach((d) => d.dispose());
  }
}
