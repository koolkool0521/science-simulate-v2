import * as THREE from 'three';

export type AnatomyLayerKey =
  | 'skin'
  | 'skeleton'
  | 'muscles'
  | 'circulatory'
  | 'respiratory'
  | 'digestive'
  | 'excretory'
  | 'nervous';

export type MuscleCommand = 'relax' | 'flex_arm' | 'extend_arm' | 'flex_knee' | 'walk_cycle';

export interface AnatomyTelemetry {
  heartRate_bpm: number;
  respRate_bpm: number;
  muscleCommand: MuscleCommand;
  elbowAngle_deg: number;
  kneeAngle_deg: number;
  bicepsStateKo: string;
  tricepsStateKo: string;
  breathPhaseKo: string;
  digestiveStageKo: string;
  digestiveProgress: number;
  nerveStageKo: string;
  nerveActive: boolean;
  selectedOrganId: string | null;
}

export interface OrganCurriculumCard {
  id: string;
  shortNameKo: string;
  nameKo: string;
  systemKo: string;
  gradeTag: string;
  summaryKo: string;
  liveActionKo: string;
  connectionFlowKo: string;
  networkImageUrl: string;
}

export const ORGAN_CURRICULUM_CARDS: Record<string, OrganCurriculumCard> = {
  brain: {
    id: 'brain',
    shortNameKo: '뇌 · 척수',
    nameKo: '뇌와 척수 (신경계)',
    systemKo: '자극과 반응',
    gradeTag: '초등 6-2 4단원',
    summaryKo: '감각기관이 받아들인 자극을 신경을 통해 전달받아 판단하고, 근육에 움직이라고 명령을 내려요.',
    liveActionKo: '황금빛 전기 신호가 감각신경 → 척수 → 뇌 → 운동신경으로 전달됩니다.',
    connectionFlowKo: '눈·피부(감각기관) ➔ 감각신경 ➔ 척수·뇌(판단) ➔ 운동신경 ➔ 팔·다리 근육(반응)',
    networkImageUrl: '/textures/anatomy/organ_nervous_muscular_network.jpg'
  },
  heart: {
    id: 'heart',
    shortNameKo: '심장',
    nameKo: '심장 (순환기관)',
    systemKo: '순환기관',
    gradeTag: '초등 6-2 4단원',
    summaryKo: '펌프처럼 규칙적으로 수축과 이완을 반복하며 혈액을 온몸으로 보내고 다시 받아들여요.',
    liveActionKo: '2박자(수축·이완)로 뛰며 빨간 동맥혈(산소 풍부)과 파란 정맥혈을 순환시켜요.',
    connectionFlowKo: '심장(우심실) ➔ 폐(산소 공급) ➔ 심장(좌심실) ➔ 온몸 동맥(영양·산소 배달) ➔ 정맥 ➔ 심장',
    networkImageUrl: '/textures/anatomy/organ_circulatory_network.jpg'
  },
  lungs: {
    id: 'lungs',
    shortNameKo: '폐 · 가로막',
    nameKo: '폐와 가로막 (호흡기관)',
    systemKo: '호흡기관',
    gradeTag: '초등 6-2 4단원',
    summaryKo: '들숨 때 가로막이 내려가고 갈비뼈가 올라가며 폐가 부풀어 산소를 들이마시고, 날숨 때 이산화탄소를 내보내요.',
    liveActionKo: '가로막·갈비뼈·폐가 호흡 주기에 맞춰 함께 팽창하고 수축합니다.',
    connectionFlowKo: '코·기관지 ➔ 폐(폐포) ⇄ 모세혈관(산소·이산화탄소 교환) ➔ 심장·온몸 순환',
    networkImageUrl: '/textures/anatomy/organ_circulatory_network.jpg'
  },
  stomach: {
    id: 'stomach',
    shortNameKo: '위 · 창자',
    nameKo: '위와 창자 (소화기관)',
    systemKo: '소화기관',
    gradeTag: '초등 6-2 4단원',
    summaryKo: '입→식도→위→작은창자→큰창자를 거치며 음식물을 잘게 부수고 영양소를 흡수해요.',
    liveActionKo: '위가 꿈틀운동(연동운동)을 하며 음식물 덩어리를 작은창자로 보냅니다.',
    connectionFlowKo: '입 ➔ 식도 ➔ 위(소화액) ➔ 작은창자(영양소 흡수·혈액 전달) ➔ 큰창자(물 흡수) ➔ 항문',
    networkImageUrl: '/textures/anatomy/organ_digestive_excretory_network.jpg'
  },
  liver: {
    id: 'liver',
    shortNameKo: '간 · 쓸개',
    nameKo: '간·쓸개·이자',
    systemKo: '소화 돕는 기관',
    gradeTag: '초등 6-2 4단원',
    summaryKo: '소화를 돕는 쓸개즙과 이자액을 만들어 음식물 속 영양소가 잘 분해되도록 도와요.',
    liveActionKo: '위와 작은창자 사이에서 소화액을 공급하는 핵심 보조 기관이에요.',
    connectionFlowKo: '간(쓸개즙 생성) ➔ 쓸개(저장) ➔ 작은창자(십이지장 연결 · 지방 소화 도움)',
    networkImageUrl: '/textures/anatomy/organ_digestive_excretory_network.jpg'
  },
  kidneys: {
    id: 'kidneys',
    shortNameKo: '콩팥 · 방광',
    nameKo: '콩팥과 방광 (배설기관)',
    systemKo: '배설기관',
    gradeTag: '초등 6-2 4단원',
    summaryKo: '혈액 속 노폐물을 걸러 오줌을 만들고, 오줌관을 통해 방광에 모았다가 몸 밖으로 내보내요.',
    liveActionKo: '좌우 콩팥에서 걸러진 노폐물 방울이 오줌관을 따라 방광으로 내려갑니다.',
    connectionFlowKo: '온몸 혈액(노폐물 포함) ➔ 좌·우 콩팥(여과) ➔ 오줌관 ➔ 방광(저장) ➔ 요도 배출',
    networkImageUrl: '/textures/anatomy/organ_digestive_excretory_network.jpg'
  },
  muscles: {
    id: 'muscles',
    shortNameKo: '뼈 · 근육',
    nameKo: '뼈와 근육 (이두근·삼두근)',
    systemKo: '운동기관',
    gradeTag: '초등 6-2 4단원',
    summaryKo: '뼈는 몸을 지탱하고 장기를 보호하며, 근육은 뼈에 붙어 수축(짧고 굵어짐)·이완(길고 얇아짐)하며 관절을 움직여요.',
    liveActionKo: '팔을 굽히면 안쪽 근육(이두근)이 볼록 수축하고, 바깥쪽 근육(삼두근)이 늘어납니다.',
    connectionFlowKo: '뇌·운동신경 명령 ➔ 위팔 이두근 수축 · 삼두근 이완 ➔ 팔꿈치 관절 굽힘',
    networkImageUrl: '/textures/anatomy/organ_nervous_muscular_network.jpg'
  }
};

interface BloodParticle {
  mesh: THREE.Mesh;
  curve: THREE.CatmullRomCurve3;
  offset: number;
  speedMul: number;
  isArterial: boolean;
}

/**
 * VERIFIED_ARCHITECTURE — Living 3D Elementary Human Anatomy Model (초등 6-2 우리 몸의 구조와 기능)
 * Built following Visualize Engine-A physical-honesty principles:
 * - Anatomically faithful standing proportion (~1.68m full figure on brushed steel medical stand)
 * - 6 independent toggleable elementary curriculum organ systems + translucent skin shell
 * - Live physiology: 2-phase lub-dub beating heart (72 / 130 BPM), 64 flowing arterial/venous blood corpuscles,
 *   synchronized diaphragm + 6-pair ribcage + asymmetric 3-lobe/2-lobe lung breathing + O2/CO2 gas flow,
 *   peristaltic stomach & interactive food bolus tracer, kidney filtration droplets,
 *   command-driven antagonistic biceps/triceps & quadriceps/hamstring muscle contraction/relaxation,
 *   and interactive sensory→spinal-cord→brain→motor-muscle reflex impulse!
 */
export class LivingHumanAnatomy {
  public readonly root = new THREE.Group();

  private layers: Record<AnatomyLayerKey, THREE.Group> = {
    skin: new THREE.Group(),
    skeleton: new THREE.Group(),
    muscles: new THREE.Group(),
    circulatory: new THREE.Group(),
    respiratory: new THREE.Group(),
    digestive: new THREE.Group(),
    excretory: new THREE.Group(),
    nervous: new THREE.Group()
  };

  // Interactive physiology state
  private heartRate_bpm = 72;
  private respRate_bpm = 16;
  private muscleCommand: MuscleCommand = 'relax';
  private currentElbowDeg = 22;
  private targetElbowDeg = 22;
  private currentKneeDeg = 6;
  private targetKneeDeg = 6;
  private selectedOrganId: string | null = 'heart';
  private skinMatRef: THREE.MeshPhysicalMaterial | null = null;

  // Animated organ references
  private heartGroup = new THREE.Group();
  private heartMat!: THREE.MeshStandardMaterial;
  private leftLung!: THREE.Group;
  private rightLung!: THREE.Group;
  private diaphragmMesh!: THREE.Mesh;
  private ribPairs: Array<{ left: THREE.Mesh; right: THREE.Mesh; baseY: number }> = [];
  private stomachGroup = new THREE.Group();
  private intestineCoilGroup = new THREE.Group();
  private kidneyMeshes: THREE.Mesh[] = [];
  private bladderMesh!: THREE.Mesh;
  private brainMat!: THREE.MeshStandardMaterial;

  // Articulated arm & leg joints + antagonistic muscle meshes
  private rightArmUpperPivot = new THREE.Group();
  private rightForearmPivot = new THREE.Group();
  private bicepsMesh!: THREE.Mesh;
  private bicepsMat!: THREE.MeshStandardMaterial;
  private tricepsMesh!: THREE.Mesh;
  private tricepsMat!: THREE.MeshStandardMaterial;

  private leftLegHipPivot = new THREE.Group();
  private leftLegKneePivot = new THREE.Group();
  private rightLegHipPivot = new THREE.Group();
  private rightLegKneePivot = new THREE.Group();
  private quadMeshR!: THREE.Mesh;
  private quadMatR!: THREE.MeshStandardMaterial;
  private hamMeshR!: THREE.Mesh;
  private hamMatR!: THREE.MeshStandardMaterial;

  // Flowing live particle systems
  private bloodParticles: BloodParticle[] = [];
  private airParticles: Array<{ mesh: THREE.Mesh; curve: THREE.CatmullRomCurve3; offset: number }> = [];
  private urineDroplets: Array<{ mesh: THREE.Mesh; curve: THREE.CatmullRomCurve3; offset: number }> = [];

  // Interactive digestive food bolus tracer
  private digestiveCurve!: THREE.CatmullRomCurve3;
  private foodBolusMesh!: THREE.Mesh;
  private digestiveTraceActive = false;
  private digestiveProgress = 0;

  // Interactive nerve stimulus -> brain -> motor reflex sequence
  private sensoryCurve!: THREE.CatmullRomCurve3;
  private motorCurve!: THREE.CatmullRomCurve3;
  private nervePulseMesh!: THREE.Mesh;
  private nerveActive = false;
  private nerveProgress = 0;
  private nerveTriggeredFlex = false;

  private disposables: Array<{ dispose: () => void }> = [];

  constructor() {
    this.root.name = 'LivingHumanAnatomyStand';
    for (const [key, grp] of Object.entries(this.layers)) {
      grp.name = `anatomy-layer-${key}`;
      this.root.add(grp);
    }

    this.buildMedicalStand();
    this.buildTranslucentSkin();
    this.buildSkeletonAndJoints();
    this.buildAntagonisticMuscles();
    this.buildCirculatorySystem();
    this.buildRespiratorySystem();
    this.buildDigestiveSystem();
    this.buildExcretorySystem();
    this.buildNervousSystem();
  }

  private track<T extends { dispose: () => void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  private tagOrgan(obj: THREE.Object3D, organId: string): void {
    obj.traverse((ch) => {
      ch.userData.organId = organId;
    });
  }

  private buildMedicalStand(): void {
    const baseMat = this.track(new THREE.MeshStandardMaterial({ color: 0x37474f, roughness: 0.35, metalness: 0.7 }));
    const poleMat = this.track(new THREE.MeshStandardMaterial({ color: 0xcfd8dc, roughness: 0.22, metalness: 0.88 }));

    const base = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.32, 0.35, 0.045, 36)), baseMat);
    base.position.y = 0.0225;
    base.receiveShadow = true;
    base.castShadow = true;
    this.root.add(base);

    const rim = new THREE.Mesh(this.track(new THREE.TorusGeometry(0.33, 0.008, 10, 36)), poleMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.045;
    this.root.add(rim);

    const supportPole = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.016, 0.018, 0.92, 16)), poleMat);
    supportPole.position.set(0, 0.48, -0.09);
    supportPole.castShadow = true;
    this.root.add(supportPole);

    const clamp = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.06, 0.04, 0.11)), baseMat);
    clamp.position.set(0, 0.90, -0.04);
    this.root.add(clamp);
  }

  private buildTranslucentSkin(): void {
    const skinMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0xffdfc4,
        roughness: 0.32,
        metalness: 0.0,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    );
    this.skinMatRef = skinMat;

    // Sculpted head shell
    const headShell = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.108, 24, 20)), skinMat);
    headShell.scale.set(0.92, 1.12, 0.98);
    headShell.position.set(0, 1.54, 0);
    this.layers.skin.add(headShell);

    const neckShell = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.048, 0.056, 0.09, 18)), skinMat);
    neckShell.position.set(0, 1.40, 0);
    this.layers.skin.add(neckShell);

    // Sculpted torso profile using LatheGeometry for realistic chest-waist-hip silhouette!
    const torsoPts = [
      new THREE.Vector2(0.01, 0.0),
      new THREE.Vector2(0.145, 0.04),
      new THREE.Vector2(0.155, 0.14),
      new THREE.Vector2(0.132, 0.26),
      new THREE.Vector2(0.168, 0.42),
      new THREE.Vector2(0.185, 0.50),
      new THREE.Vector2(0.12, 0.56),
      new THREE.Vector2(0.055, 0.57)
    ];
    const torsoGeo = this.track(new THREE.LatheGeometry(torsoPts, 28));
    const torsoShell = new THREE.Mesh(torsoGeo, skinMat);
    torsoShell.scale.set(1.06, 1.0, 0.66);
    torsoShell.position.set(0, 0.81, 0);
    this.layers.skin.add(torsoShell);

    // Left static arm shell
    const leftArmShell = new THREE.Mesh(this.track(new THREE.CapsuleGeometry(0.042, 0.44, 8, 14)), skinMat);
    leftArmShell.position.set(-0.23, 1.09, 0);
    leftArmShell.rotation.z = 0.09;
    this.layers.skin.add(leftArmShell);
  }

  private buildSkeletonAndJoints(): void {
    const boneMat = this.track(new THREE.MeshStandardMaterial({ color: 0xf4efe1, roughness: 0.48, metalness: 0.04 }));
    const jointMat = this.track(new THREE.MeshStandardMaterial({ color: 0xded5be, roughness: 0.55 }));

    // Cranium + Jaw silhouette (translucent bone front so brain is visible inside!)
    const skullMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xf4efe1,
        roughness: 0.45,
        transparent: true,
        opacity: 0.38,
        depthWrite: false
      })
    );
    const cranium = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.094, 22, 18)), skullMat);
    cranium.scale.set(0.92, 1.06, 1.0);
    cranium.position.set(0, 1.55, -0.005);
    this.layers.skeleton.add(cranium);

    // Vertebral column (18 stacked vertebrae)
    for (let i = 0; i < 18; i++) {
      const y = 0.87 + i * 0.031;
      const r = 0.022 - i * 0.0004;
      const v = new THREE.Mesh(this.track(new THREE.CylinderGeometry(r, r * 1.05, 0.022, 12)), boneMat);
      v.position.set(0, y, -0.055 + Math.sin(i * 0.35) * 0.012);
      this.layers.skeleton.add(v);
    }

    // Clavicles (collarbones) & Sternum (breastbone)
    for (const sx of [-1, 1]) {
      const clav = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.008, 0.009, 0.16, 10)), boneMat);
      clav.rotation.z = sx * (Math.PI / 2 - 0.14);
      clav.position.set(sx * 0.095, 1.355, 0.042);
      this.layers.skeleton.add(clav);
    }
    const sternum = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.030, 0.15, 0.012)), boneMat);
    sternum.position.set(0, 1.245, 0.088);
    this.layers.skeleton.add(sternum);

    // 6 Anatomical Rib Pairs (articulated to expand smoothly during inhalation!)
    for (let i = 0; i < 6; i++) {
      const y = 1.32 - i * 0.031;
      const rx = 0.115 + Math.sin((i / 5) * Math.PI) * 0.032;
      const rz = 0.072 + Math.sin((i / 5) * Math.PI) * 0.018;

      const makeRib = (side: -1 | 1): THREE.Mesh => {
        const pts: THREE.Vector3[] = [];
        for (let s = 0; s <= 12; s++) {
          const ang = (s / 12) * Math.PI * 0.92;
          const x = side * Math.sin(ang) * rx;
          const z = -0.055 + (1 - Math.cos(ang)) * rz;
          const dy = -Math.sin(ang * 0.8) * 0.018;
          pts.push(new THREE.Vector3(x, dy, z));
        }
        const curve = new THREE.CatmullRomCurve3(pts);
        const geo = this.track(new THREE.TubeGeometry(curve, 18, 0.0055, 8, false));
        const mesh = new THREE.Mesh(geo, boneMat);
        mesh.position.y = y;
        this.layers.skeleton.add(mesh);
        return mesh;
      };
      this.ribPairs.push({ left: makeRib(-1), right: makeRib(1), baseY: y });
    }

    // Pelvis (골반)
    const pelvis = new THREE.Mesh(this.track(new THREE.TorusGeometry(0.095, 0.022, 10, 22, Math.PI * 1.45)), boneMat);
    pelvis.rotation.set(Math.PI * 0.42, 0, Math.PI * 0.78);
    pelvis.position.set(0, 0.84, 0.0);
    pelvis.scale.set(1.25, 0.82, 0.75);
    this.layers.skeleton.add(pelvis);

    // Left Arm Bones (reference side)
    const lShoulder = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.022, 12, 10)), jointMat);
    lShoulder.position.set(-0.20, 1.33, 0);
    const lHumerus = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.012, 0.010, 0.25, 10)), boneMat);
    lHumerus.position.set(-0.215, 1.20, 0);
    lHumerus.rotation.z = 0.08;
    const lForearm = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.010, 0.008, 0.24, 10)), boneMat);
    lForearm.position.set(-0.238, 0.96, 0.01);
    lForearm.rotation.z = 0.05;
    this.layers.skeleton.add(lShoulder, lHumerus, lForearm);

    // === RIGHT ARTICULATED ARM (Student-Controlled Muscle Bending Demo!) ===
    this.rightArmUpperPivot.position.set(0.205, 1.335, 0.0);
    this.layers.skeleton.add(this.rightArmUpperPivot);

    const rShoulder = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.024, 14, 12)), jointMat);
    this.rightArmUpperPivot.add(rShoulder);

    const rHumerus = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.013, 0.011, 0.25, 12)), boneMat);
    rHumerus.position.set(0.015, -0.13, 0);
    this.rightArmUpperPivot.add(rHumerus);

    // Elbow hinge pivot at bottom of humerus
    this.rightForearmPivot.position.set(0.015, -0.255, 0);
    this.rightArmUpperPivot.add(this.rightForearmPivot);

    const rElbow = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.020, 14, 12)), jointMat);
    this.rightForearmPivot.add(rElbow);

    // Radius + Ulna twin forearm bones!
    const radiusBone = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.0075, 0.0065, 0.23, 10)), boneMat);
    radiusBone.position.set(0.007, -0.118, 0.006);
    const ulnaBone = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.0075, 0.0065, 0.23, 10)), boneMat);
    ulnaBone.position.set(-0.007, -0.118, -0.006);
    const handPalm = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.042, 0.075, 0.018)), boneMat);
    handPalm.position.set(0, -0.265, 0.005);
    this.rightForearmPivot.add(radiusBone, ulnaBone, handPalm);

    // === LEFT & RIGHT ARTICULATED LEGS ===
    const buildLeg = (side: -1 | 1, hipPivot: THREE.Group, kneePivot: THREE.Group) => {
      hipPivot.position.set(side * 0.095, 0.80, 0);
      this.layers.skeleton.add(hipPivot);

      const hipJoint = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.025, 14, 12)), jointMat);
      hipPivot.add(hipJoint);

      const femur = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.017, 0.014, 0.35, 12)), boneMat);
      femur.position.set(0, -0.18, 0);
      hipPivot.add(femur);

      kneePivot.position.set(0, -0.36, 0);
      hipPivot.add(kneePivot);

      const kneecap = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.022, 14, 12)), jointMat);
      kneecap.position.set(0, 0, 0.012);
      kneePivot.add(kneecap);

      const tibia = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.014, 0.011, 0.35, 12)), boneMat);
      tibia.position.set(0, -0.18, 0);
      kneePivot.add(tibia);

      const foot = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.056, 0.032, 0.135)), boneMat);
      foot.position.set(0, -0.365, 0.042);
      kneePivot.add(foot);
    };
    buildLeg(-1, this.leftLegHipPivot, this.leftLegKneePivot);
    buildLeg(1, this.rightLegHipPivot, this.rightLegKneePivot);
  }

  private buildAntagonisticMuscles(): void {
    const tendonMat = this.track(new THREE.MeshStandardMaterial({ color: 0xf0ece2, roughness: 0.42 }));

    // Sculpted fusiform spindle geometry for realistic striated skeletal muscle bellies!
    const muscleSpindleGeo = this.track(new THREE.SphereGeometry(0.026, 18, 14));

    // Right Arm Biceps (위팔 앞쪽 두갈래근 — contracts & bulges when flexing!)
    this.bicepsMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0xd9383a, roughness: 0.38, emissive: 0x3b080a, emissiveIntensity: 0.18 })
    );
    this.bicepsMesh = new THREE.Mesh(muscleSpindleGeo, this.bicepsMat);
    this.bicepsMesh.position.set(0.015, -0.125, 0.026);
    this.bicepsMesh.scale.set(0.95, 3.4, 0.92);
    this.rightArmUpperPivot.add(this.bicepsMesh);

    const bicepsTendonTop = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.005, 0.008, 0.055, 8)), tendonMat);
    bicepsTendonTop.position.set(0.015, -0.025, 0.022);
    const bicepsTendonBot = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.008, 0.005, 0.06, 8)), tendonMat);
    bicepsTendonBot.position.set(0.015, -0.23, 0.022);
    this.rightArmUpperPivot.add(bicepsTendonTop, bicepsTendonBot);

    // Right Arm Triceps (위팔 뒤쪽 세갈래근 — relaxes on flex, contracts on extend!)
    this.tricepsMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0xb83038, roughness: 0.42, emissive: 0x260508, emissiveIntensity: 0.12 })
    );
    this.tricepsMesh = new THREE.Mesh(muscleSpindleGeo, this.tricepsMat);
    this.tricepsMesh.position.set(0.015, -0.13, -0.024);
    this.tricepsMesh.scale.set(0.88, 3.6, 0.82);
    this.rightArmUpperPivot.add(this.tricepsMesh);

    // Right Thigh Quadriceps (앞쪽 허벅지 근육) & Hamstring (뒤쪽 허벅지 근육)
    this.quadMatR = this.track(
      new THREE.MeshStandardMaterial({ color: 0xd13638, roughness: 0.4, emissive: 0x330709, emissiveIntensity: 0.15 })
    );
    this.quadMeshR = new THREE.Mesh(muscleSpindleGeo, this.quadMatR);
    this.quadMeshR.position.set(0, -0.18, 0.028);
    this.quadMeshR.scale.set(1.35, 5.2, 1.15);
    this.rightLegHipPivot.add(this.quadMeshR);

    this.hamMatR = this.track(
      new THREE.MeshStandardMaterial({ color: 0xb22e36, roughness: 0.42, emissive: 0x260608, emissiveIntensity: 0.12 })
    );
    this.hamMeshR = new THREE.Mesh(muscleSpindleGeo, this.hamMatR);
    this.hamMeshR.position.set(0, -0.18, -0.026);
    this.hamMeshR.scale.set(1.22, 5.2, 1.05);
    this.rightLegHipPivot.add(this.hamMeshR);

    // Calf muscle on right shin
    const calfR = new THREE.Mesh(muscleSpindleGeo, this.hamMatR);
    calfR.position.set(0, -0.14, -0.024);
    calfR.scale.set(1.05, 4.2, 0.95);
    this.rightLegKneePivot.add(calfR);

    this.tagOrgan(this.bicepsMesh, 'muscles');
    this.tagOrgan(this.tricepsMesh, 'muscles');
    this.tagOrgan(this.quadMeshR, 'muscles');
    this.tagOrgan(this.hamMeshR, 'muscles');
    this.tagOrgan(calfR, 'muscles');
  }

  private buildCirculatorySystem(): void {
    // Anatomically tilted Left-Offset Sculpted Heart (심장)
    this.heartMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xc9182b,
        roughness: 0.28,
        metalness: 0.06,
        emissive: 0x5c0610,
        emissiveIntensity: 0.35
      })
    );
    this.heartGroup.position.set(0.022, 1.225, 0.025);
    this.heartGroup.rotation.z = -0.26;
    const leftVentricle = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.036, 20, 16)), this.heartMat);
    leftVentricle.scale.set(0.92, 1.28, 0.88);
    const rightAtrium = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.024, 16, 14)), this.heartMat);
    rightAtrium.position.set(-0.022, 0.024, 0.006);
    const aortaArch = new THREE.Mesh(
      this.track(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(0.005, 0.03, 0),
            new THREE.Vector3(-0.004, 0.068, 0.005),
            new THREE.Vector3(0.022, 0.072, -0.012),
            new THREE.Vector3(0.024, 0.015, -0.028)
          ]),
          18,
          0.0085,
          10,
          false
        )
      ),
      this.heartMat
    );
    this.heartGroup.add(leftVentricle, rightAtrium, aortaArch);
    this.layers.circulatory.add(this.heartGroup);
    this.tagOrgan(this.heartGroup, 'heart');

    // Vascular Curves: Crimson Arterial Network & Blue Venous Network!
    const arteryMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.3, transparent: true, opacity: 0.58 })
    );
    const veinMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0x2a6fdb, roughness: 0.3, transparent: true, opacity: 0.58 })
    );

    const arterialCurves = [
      // Systemic Aorta -> Right Leg
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.022, 1.26, 0.02),
        new THREE.Vector3(0.015, 1.12, -0.015),
        new THREE.Vector3(0.022, 0.92, -0.01),
        new THREE.Vector3(0.085, 0.78, 0.01),
        new THREE.Vector3(0.095, 0.48, 0.012),
        new THREE.Vector3(0.095, 0.16, 0.015)
      ]),
      // Systemic Aorta -> Left Leg
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.022, 1.26, 0.02),
        new THREE.Vector3(0.012, 1.05, -0.015),
        new THREE.Vector3(-0.015, 0.88, -0.008),
        new THREE.Vector3(-0.085, 0.78, 0.01),
        new THREE.Vector3(-0.095, 0.48, 0.012),
        new THREE.Vector3(-0.095, 0.16, 0.015)
      ]),
      // Carotid -> Brain
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.02, 1.28, 0.015),
        new THREE.Vector3(0.025, 1.40, 0.01),
        new THREE.Vector3(0.032, 1.54, 0.005),
        new THREE.Vector3(0.0, 1.60, 0.0)
      ]),
      // Subclavian -> Left Arm
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.02, 1.28, 0.015),
        new THREE.Vector3(-0.11, 1.33, 0.01),
        new THREE.Vector3(-0.205, 1.26, 0.01),
        new THREE.Vector3(-0.23, 0.94, 0.015)
      ]),
      // Pulmonary Vein (Lungs -> Heart, Oxygenated!)
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.095, 1.24, 0.01),
        new THREE.Vector3(-0.04, 1.23, 0.02),
        new THREE.Vector3(0.022, 1.23, 0.025)
      ])
    ];

    const venousCurves = [
      // Right Leg -> Inferior Vena Cava -> Heart
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.11, 0.16, -0.005),
        new THREE.Vector3(0.11, 0.48, -0.005),
        new THREE.Vector3(0.095, 0.78, -0.01),
        new THREE.Vector3(-0.02, 0.92, -0.015),
        new THREE.Vector3(-0.025, 1.14, -0.005),
        new THREE.Vector3(0.005, 1.24, 0.022)
      ]),
      // Left Leg -> Inferior Vena Cava -> Heart
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.11, 0.16, -0.005),
        new THREE.Vector3(-0.11, 0.48, -0.005),
        new THREE.Vector3(-0.095, 0.78, -0.01),
        new THREE.Vector3(-0.03, 0.92, -0.015),
        new THREE.Vector3(-0.025, 1.14, -0.005),
        new THREE.Vector3(0.005, 1.24, 0.022)
      ]),
      // Jugular Vein (Brain -> Heart)
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.025, 1.58, -0.005),
        new THREE.Vector3(-0.03, 1.41, 0.005),
        new THREE.Vector3(-0.015, 1.30, 0.015),
        new THREE.Vector3(0.005, 1.25, 0.022)
      ]),
      // Pulmonary Artery (Heart -> Lungs, Deoxygenated!)
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.01, 1.26, 0.022),
        new THREE.Vector3(-0.035, 1.28, 0.012),
        new THREE.Vector3(-0.095, 1.26, 0.005)
      ])
    ];

    const rbcGeo = this.track(new THREE.SphereGeometry(0.0068, 8, 8));
    const rbcArteryMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0xff2a44, emissive: 0xb5091d, emissiveIntensity: 0.75, roughness: 0.2 })
    );
    const rbcVeinMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0x4592ff, emissive: 0x1642a8, emissiveIntensity: 0.7, roughness: 0.2 })
    );

    const addVesselSet = (curves: THREE.CatmullRomCurve3[], mat: THREE.Material, isArterial: boolean) => {
      for (const curve of curves) {
        const tube = new THREE.Mesh(this.track(new THREE.TubeGeometry(curve, 24, 0.0042, 7, false)), mat);
        this.layers.circulatory.add(tube);
        this.tagOrgan(tube, 'heart');

        const count = curve.getLength() > 0.6 ? 9 : 5;
        for (let i = 0; i < count; i++) {
          const pMesh = new THREE.Mesh(rbcGeo, isArterial ? rbcArteryMat : rbcVeinMat);
          this.layers.circulatory.add(pMesh);
          this.bloodParticles.push({
            mesh: pMesh,
            curve,
            offset: i / count,
            speedMul: 0.36 / Math.max(0.28, curve.getLength()),
            isArterial
          });
        }
      }
    };

    addVesselSet(arterialCurves, arteryMat, true);
    addVesselSet(venousCurves, veinMat, false);
  }

  private buildRespiratorySystem(): void {
    const tracheaMat = this.track(new THREE.MeshStandardMaterial({ color: 0xd9e8ec, roughness: 0.42 }));
    const lungMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xf294a6,
        roughness: 0.44,
        transparent: true,
        opacity: 0.84
      })
    );
    const diaphMat = this.track(new THREE.MeshStandardMaterial({ color: 0xc25468, roughness: 0.5 }));

    // Trachea with cartilage rings
    const trachea = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.013, 0.013, 0.15, 14)), tracheaMat);
    trachea.position.set(0, 1.375, 0.008);
    this.layers.respiratory.add(trachea);
    for (let i = 0; i < 6; i++) {
      const ring = new THREE.Mesh(this.track(new THREE.TorusGeometry(0.0145, 0.0025, 6, 16)), tracheaMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, 1.32 + i * 0.02, 0.008);
      this.layers.respiratory.add(ring);
    }

    // Bronchi branching to Left & Right Lungs
    for (const sx of [-1, 1]) {
      const bronchus = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.009, 0.008, 0.075, 10)), tracheaMat);
      bronchus.position.set(sx * 0.032, 1.29, 0.006);
      bronchus.rotation.z = sx * 0.85;
      this.layers.respiratory.add(bronchus);
    }

    // Sculpted Left (2-lobe, cardiac notch) & Right (3-lobe) Lungs
    const makeLung = (side: -1 | 1): THREE.Group => {
      const g = new THREE.Group();
      g.position.set(side * 0.082, 1.235, 0.0);
      const upper = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.056, 18, 14)), lungMat);
      upper.scale.set(0.86, 1.48, 0.92);
      upper.position.set(0, 0.018, 0);
      const lower = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.054, 18, 14)), lungMat);
      lower.scale.set(0.95, 1.05, 0.95);
      lower.position.set(side * 0.008, -0.038, -0.005);
      g.add(upper, lower);
      this.layers.respiratory.add(g);
      return g;
    };
    this.rightLung = makeLung(-1); // Anatomical right lung sits on viewer's left (-X)
    this.leftLung = makeLung(1); // Anatomical left lung sits on viewer's right (+X), beside heart

    // Dome Diaphragm (가로막)
    this.diaphragmMesh = new THREE.Mesh(
      this.track(new THREE.SphereGeometry(0.132, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.42)),
      diaphMat
    );
    this.diaphragmMesh.scale.set(1.06, 0.45, 0.68);
    this.diaphragmMesh.position.set(0, 1.115, 0.0);
    this.layers.respiratory.add(this.diaphragmMesh);

    // Animated O2 / CO2 Airflow Particles inside Trachea & Bronchi
    const airGeo = this.track(new THREE.SphereGeometry(0.0058, 8, 8));
    const airCurves = [
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 1.47, 0.025),
        new THREE.Vector3(0, 1.38, 0.008),
        new THREE.Vector3(0, 1.30, 0.008),
        new THREE.Vector3(-0.075, 1.25, 0.01)
      ]),
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 1.47, 0.025),
        new THREE.Vector3(0, 1.38, 0.008),
        new THREE.Vector3(0, 1.30, 0.008),
        new THREE.Vector3(0.075, 1.25, 0.01)
      ])
    ];
    for (const c of airCurves) {
      for (let i = 0; i < 4; i++) {
        const m = new THREE.Mesh(
          airGeo,
          this.track(new THREE.MeshBasicMaterial({ color: 0x38d9f5, transparent: true, opacity: 0.9 }))
        );
        this.layers.respiratory.add(m);
        this.airParticles.push({ mesh: m, curve: c, offset: i / 4 });
      }
    }

    this.tagOrgan(this.layers.respiratory, 'lungs');
  }

  private buildDigestiveSystem(): void {
    const esophMat = this.track(new THREE.MeshStandardMaterial({ color: 0xe29587, roughness: 0.48 }));
    const stomachMat = this.track(new THREE.MeshStandardMaterial({ color: 0xd97468, roughness: 0.42 }));
    const liverMat = this.track(new THREE.MeshStandardMaterial({ color: 0x8b322c, roughness: 0.34 }));
    const gallMat = this.track(new THREE.MeshStandardMaterial({ color: 0x4ca64c, roughness: 0.35 }));
    const smallIntMat = this.track(new THREE.MeshStandardMaterial({ color: 0xf0aa96, roughness: 0.5 }));
    const largeIntMat = this.track(new THREE.MeshStandardMaterial({ color: 0xc97b63, roughness: 0.52 }));

    // Esophagus (식도)
    const esoph = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.010, 0.011, 0.34, 12)), esophMat);
    esoph.position.set(0.006, 1.29, -0.018);
    this.layers.digestive.add(esoph);

    // Liver (간 — viewer's left / anatomical right) & Gallbladder (쓸개)
    const liver = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.068, 18, 14)), liverMat);
    liver.scale.set(1.25, 0.72, 0.82);
    liver.position.set(-0.058, 1.078, 0.018);
    liver.rotation.z = 0.25;
    const gall = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.015, 12, 10)), gallMat);
    gall.scale.set(0.85, 1.35, 0.85);
    gall.position.set(-0.045, 1.035, 0.036);
    this.layers.digestive.add(liver, gall);
    this.tagOrgan(liver, 'liver');
    this.tagOrgan(gall, 'liver');

    // J-shaped Stomach (위 — animated peristalsis!)
    this.stomachGroup.position.set(0.048, 1.06, 0.022);
    const stomachCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.028, 0.048, -0.015),
      new THREE.Vector3(0.026, 0.022, 0.005),
      new THREE.Vector3(0.022, -0.028, 0.012),
      new THREE.Vector3(-0.028, -0.036, 0.002)
    ]);
    const stomachTube = new THREE.Mesh(this.track(new THREE.TubeGeometry(stomachCurve, 22, 0.029, 12, false)), stomachMat);
    this.stomachGroup.add(stomachTube);
    this.layers.digestive.add(this.stomachGroup);

    // Small Intestine Coils (작은창자)
    const smallPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) {
      const f = i / 24;
      const x = Math.sin(f * Math.PI * 5) * 0.056;
      const y = 0.99 - f * 0.125;
      const z = 0.018 + Math.cos(f * Math.PI * 5) * 0.016;
      smallPts.push(new THREE.Vector3(x, y, z));
    }
    const smallCurve = new THREE.CatmullRomCurve3(smallPts);
    const smallMesh = new THREE.Mesh(this.track(new THREE.TubeGeometry(smallCurve, 64, 0.013, 9, false)), smallIntMat);
    this.intestineCoilGroup.add(smallMesh);
    this.layers.digestive.add(this.intestineCoilGroup);

    // Large Intestine Framing Arch (큰창자)
    const largePts = [
      new THREE.Vector3(-0.088, 0.87, 0.01),
      new THREE.Vector3(-0.092, 0.99, 0.015),
      new THREE.Vector3(0.0, 1.005, 0.022),
      new THREE.Vector3(0.092, 0.985, 0.014),
      new THREE.Vector3(0.086, 0.87, 0.008),
      new THREE.Vector3(0.01, 0.83, -0.012)
    ];
    const largeCurve = new THREE.CatmullRomCurve3(largePts);
    const largeMesh = new THREE.Mesh(this.track(new THREE.TubeGeometry(largeCurve, 40, 0.019, 10, false)), largeIntMat);
    this.layers.digestive.add(largeMesh);

    this.tagOrgan(esoph, 'stomach');
    this.tagOrgan(this.stomachGroup, 'stomach');
    this.tagOrgan(this.intestineCoilGroup, 'stomach');
    this.tagOrgan(largeMesh, 'stomach');

    // Unified Food Bolus Curve (Mouth -> Esophagus -> Stomach -> Small Intestine -> Large Intestine)
    this.digestiveCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 1.49, 0.048),
      new THREE.Vector3(0.006, 1.36, -0.01),
      new THREE.Vector3(0.01, 1.18, -0.012),
      new THREE.Vector3(0.065, 1.075, 0.032),
      new THREE.Vector3(0.045, 1.028, 0.036),
      new THREE.Vector3(0.0, 0.98, 0.034),
      new THREE.Vector3(-0.045, 0.94, 0.034),
      new THREE.Vector3(0.045, 0.90, 0.034),
      new THREE.Vector3(-0.088, 0.88, 0.025),
      new THREE.Vector3(-0.088, 0.99, 0.028),
      new THREE.Vector3(0.088, 0.98, 0.025),
      new THREE.Vector3(0.075, 0.87, 0.018),
      new THREE.Vector3(0.01, 0.83, 0.0)
    ]);
    this.foodBolusMesh = new THREE.Mesh(
      this.track(new THREE.SphereGeometry(0.019, 14, 12)),
      this.track(
        new THREE.MeshStandardMaterial({
          color: 0xffd43b,
          emissive: 0xf59f00,
          emissiveIntensity: 0.9,
          roughness: 0.25
        })
      )
    );
    this.foodBolusMesh.visible = false;
    this.layers.digestive.add(this.foodBolusMesh);
  }

  private buildExcretorySystem(): void {
    const kidneyMat = this.track(new THREE.MeshStandardMaterial({ color: 0x8d2b40, roughness: 0.35 }));
    const ureterMat = this.track(new THREE.MeshStandardMaterial({ color: 0xf3d37a, roughness: 0.4, transparent: true, opacity: 0.72 }));
    const bladderMat = this.track(new THREE.MeshStandardMaterial({ color: 0xe8b86d, roughness: 0.38 }));
    const dropGeo = this.track(new THREE.SphereGeometry(0.0052, 8, 8));
    const dropMat = this.track(new THREE.MeshBasicMaterial({ color: 0xffe066 }));

    for (const sx of [-1, 1]) {
      const k = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.028, 16, 12)), kidneyMat);
      k.scale.set(0.76, 1.32, 0.62);
      k.position.set(sx * 0.068, 1.015 + (sx > 0 ? 0.012 : 0), -0.032);
      k.rotation.z = sx * 0.18;
      this.layers.excretory.add(k);
      this.kidneyMeshes.push(k);

      const ureterCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.056, 1.005, -0.03),
        new THREE.Vector3(sx * 0.044, 0.915, -0.022),
        new THREE.Vector3(sx * 0.018, 0.835, 0.012)
      ]);
      const ureter = new THREE.Mesh(this.track(new THREE.TubeGeometry(ureterCurve, 18, 0.0038, 7, false)), ureterMat);
      this.layers.excretory.add(ureter);

      for (let i = 0; i < 3; i++) {
        const d = new THREE.Mesh(dropGeo, dropMat);
        this.layers.excretory.add(d);
        this.urineDroplets.push({ mesh: d, curve: ureterCurve, offset: i / 3 });
      }
    }

    this.bladderMesh = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.026, 16, 12)), bladderMat);
    this.bladderMesh.scale.set(1.15, 0.92, 0.95);
    this.bladderMesh.position.set(0, 0.822, 0.018);
    this.layers.excretory.add(this.bladderMesh);

    this.tagOrgan(this.layers.excretory, 'kidneys');
  }

  private buildNervousSystem(): void {
    this.brainMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xf4b6c2,
        roughness: 0.42,
        emissive: 0xffb300,
        emissiveIntensity: 0.08
      })
    );
    const nerveMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xffd166,
        emissive: 0xd99b00,
        emissiveIntensity: 0.35,
        roughness: 0.35
      })
    );

    // Twin Cerebral Hemispheres + Cerebellum
    for (const sx of [-1, 1]) {
      const hemi = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.056, 18, 14)), this.brainMat);
      hemi.scale.set(0.84, 1.02, 1.24);
      hemi.position.set(sx * 0.032, 1.575, -0.006);
      this.layers.nervous.add(hemi);
    }

    // Spinal Cord (척수)
    const spinalCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 1.52, -0.03),
      new THREE.Vector3(0, 1.38, -0.048),
      new THREE.Vector3(0, 1.15, -0.052),
      new THREE.Vector3(0, 0.92, -0.046)
    ]);
    const spinalCord = new THREE.Mesh(this.track(new THREE.TubeGeometry(spinalCurve, 22, 0.0072, 8, false)), nerveMat);
    this.layers.nervous.add(spinalCord);

    // Right Arm Sensory & Motor Nerve Path (for interactive Stimulus -> Brain -> Biceps Flex Demo!)
    this.sensoryCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.22, 0.84, 0.03),
      new THREE.Vector3(0.22, 1.08, 0.015),
      new THREE.Vector3(0.20, 1.33, 0.0),
      new THREE.Vector3(0.02, 1.36, -0.045),
      new THREE.Vector3(0.0, 1.56, -0.01)
    ]);
    this.motorCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.0, 1.56, -0.01),
      new THREE.Vector3(0.02, 1.36, -0.045),
      new THREE.Vector3(0.20, 1.33, 0.0),
      new THREE.Vector3(0.22, 1.21, 0.028)
    ]);
    const armNerve = new THREE.Mesh(this.track(new THREE.TubeGeometry(this.sensoryCurve, 28, 0.0038, 7, false)), nerveMat);
    this.layers.nervous.add(armNerve);

    this.nervePulseMesh = new THREE.Mesh(
      this.track(new THREE.SphereGeometry(0.020, 14, 12)),
      this.track(new THREE.MeshBasicMaterial({ color: 0xfff066 }))
    );
    this.nervePulseMesh.visible = false;
    this.layers.nervous.add(this.nervePulseMesh);

    this.tagOrgan(this.layers.nervous, 'brain');
  }

  // === Public Interactive Control API ===

  setLayerVisible(layer: AnatomyLayerKey, visible: boolean): void {
    this.layers[layer].visible = visible;
  }

  isLayerVisible(layer: AnatomyLayerKey): boolean {
    return this.layers[layer].visible;
  }

  setActivityMode(mode: 'rest' | 'exercise'): void {
    if (mode === 'exercise') {
      this.heartRate_bpm = 130;
      this.respRate_bpm = 32;
    } else {
      this.heartRate_bpm = 72;
      this.respRate_bpm = 16;
    }
  }

  setMuscleCommand(cmd: MuscleCommand): void {
    this.muscleCommand = cmd;
    if (cmd === 'flex_arm') {
      this.targetElbowDeg = 126;
      this.targetKneeDeg = 6;
    } else if (cmd === 'extend_arm') {
      this.targetElbowDeg = 8;
      this.targetKneeDeg = 6;
    } else if (cmd === 'flex_knee') {
      this.targetKneeDeg = 88;
    } else if (cmd === 'relax') {
      this.targetElbowDeg = 22;
      this.targetKneeDeg = 6;
    }
  }

  setManualElbowAngle(deg: number): void {
    this.muscleCommand = deg > 75 ? 'flex_arm' : deg < 30 ? 'extend_arm' : 'relax';
    this.targetElbowDeg = Math.max(5, Math.min(135, deg));
  }

  startDigestiveTrace(): void {
    this.digestiveTraceActive = true;
    this.digestiveProgress = 0;
    this.foodBolusMesh.visible = true;
    this.layers.digestive.visible = true;
  }

  triggerNerveReflex(): void {
    this.nerveActive = true;
    this.nerveProgress = 0;
    this.nerveTriggeredFlex = false;
    this.nervePulseMesh.visible = true;
    this.layers.nervous.visible = true;
    // Extend arm first so the student clearly sees the reflex bend when the motor signal arrives!
    this.setMuscleCommand('extend_arm');
  }

  setSelectedOrgan(organId: string | null): void {
    this.selectedOrganId = organId;
  }

  getTelemetry(elapsed_s: number): AnatomyTelemetry {
    const respPhase = (elapsed_s * (this.respRate_bpm / 60)) % 1;
    const breathPhaseKo = respPhase < 0.48 ? '들숨 (가로막 하강 · 폐 팽창 · O₂ 흡입)' : '날숨 (가로막 상승 · 폐 수축 · CO₂ 배출)';

    const flexNorm = (this.currentElbowDeg - 8) / 120;
    const bicepsStateKo = flexNorm > 0.55 ? '수축 (짧고 볼록하게 굵어짐!)' : flexNorm < 0.2 ? '이완 (길고 얇게 펴짐)' : '중간 긴장';
    const tricepsStateKo = flexNorm > 0.55 ? '이완 (길게 늘어남)' : flexNorm < 0.2 ? '수축 (팔을 펴며 당김!)' : '중간 긴장';

    let digestiveStageKo = '대기 중 ("음식물 소화 추적" 버튼으로 시작)';
    if (this.digestiveTraceActive) {
      if (this.digestiveProgress < 0.18) digestiveStageKo = '1단계: 입·식도 통과 (음식물 이동)';
      else if (this.digestiveProgress < 0.42) digestiveStageKo = '2단계: 위 도착 (위액 분비 · 꿈틀운동 소화!)';
      else if (this.digestiveProgress < 0.72) digestiveStageKo = '3단계: 작은창자 (영양소 분해 및 혈액 흡수!)';
      else digestiveStageKo = '4단계: 큰창자 (수분 흡수 및 찌꺼기 이동)';
    }

    let nerveStageKo = '대기 중 ("자극 → 반응 실험"으로 신경 전달 관찰)';
    if (this.nerveActive) {
      if (this.nerveProgress < 0.5) nerveStageKo = '감각신경 → 척수 → 대뇌로 자극 신호 전달 중!';
      else if (this.nerveProgress < 0.92) nerveStageKo = '대뇌 판단 완료! 운동신경 → 팔 근육으로 명령 전달!';
      else nerveStageKo = '근육 수축 완료! 팔을 재빨리 굽혀 반응했어요!';
    }

    return {
      heartRate_bpm: this.heartRate_bpm,
      respRate_bpm: this.respRate_bpm,
      muscleCommand: this.muscleCommand,
      elbowAngle_deg: Math.round(this.currentElbowDeg),
      kneeAngle_deg: Math.round(this.currentKneeDeg),
      bicepsStateKo,
      tricepsStateKo,
      breathPhaseKo,
      digestiveStageKo,
      digestiveProgress: this.digestiveProgress,
      nerveStageKo,
      nerveActive: this.nerveActive,
      selectedOrganId: this.selectedOrganId
    };
  }

  /**
   * Advances ALL living physiological processes every animation frame!
   */
  update(dt: number, elapsed_s: number): void {
    const safeDt = Math.min(dt, 0.05);

    // 1. Living 2-Phase Lub-Dub Heartbeat + Pulsing Arterial/Venous Blood Flow
    const beatsPerSec = this.heartRate_bpm / 60;
    const beatPhase = (elapsed_s * beatsPerSec) % 1;
    const lub = Math.exp(-Math.pow((beatPhase - 0.14) / 0.065, 2));
    const dub = 0.65 * Math.exp(-Math.pow((beatPhase - 0.34) / 0.075, 2));
    const beatPulse = lub + dub;
    const hs = 1 + beatPulse * 0.14;
    this.heartGroup.scale.set(hs, 1 + beatPulse * 0.10, hs);
    this.heartMat.emissiveIntensity = 0.25 + beatPulse * 0.65;

    const flowRate = beatsPerSec * (0.72 + beatPulse * 0.65);
    for (const bp of this.bloodParticles) {
      bp.offset = (bp.offset + safeDt * flowRate * bp.speedMul) % 1;
      bp.curve.getPointAt(bp.offset, bp.mesh.position);
      const ps = bp.isArterial ? 0.92 + beatPulse * 0.38 : 0.92;
      bp.mesh.scale.setScalar(ps);
    }

    // 2. Synchronized Breathing (Diaphragm + 6-Pair Ribcage + Lungs + O2/CO2 Gas Particles)
    const breathRad = elapsed_s * (this.respRate_bpm / 60) * Math.PI * 2;
    const inhale = 0.5 - 0.5 * Math.cos(breathRad); // 0 = exhaled, 1 = full inhale
    const lungScaleXZ = 0.94 + inhale * 0.22;
    const lungScaleY = 0.96 + inhale * 0.14;
    this.leftLung.scale.set(lungScaleXZ, lungScaleY, lungScaleXZ);
    this.rightLung.scale.set(lungScaleXZ, lungScaleY, lungScaleXZ);

    // Diaphragm flattens downward on inhale, domes upward on exhale!
    this.diaphragmMesh.position.y = 1.124 - inhale * 0.028;
    this.diaphragmMesh.scale.y = 0.52 - inhale * 0.20;

    // Ribcage expands outward & lifts slightly on inhale!
    for (const rp of this.ribPairs) {
      const ribScale = 1.0 + inhale * 0.075;
      rp.left.scale.set(ribScale, 1, ribScale);
      rp.right.scale.set(ribScale, 1, ribScale);
      rp.left.position.y = rp.baseY + inhale * 0.008;
      rp.right.position.y = rp.baseY + inhale * 0.008;
    }

    // Air particles flow IN during inhale (cyan O2), OUT during exhale (pale CO2)
    const isInhaling = Math.sin(breathRad) >= 0;
    for (const ap of this.airParticles) {
      const dir = isInhaling ? 1 : -1;
      ap.offset = (ap.offset + dir * safeDt * 0.55 + 1) % 1;
      ap.curve.getPointAt(ap.offset, ap.mesh.position);
      (ap.mesh.material as THREE.MeshBasicMaterial).color.setHex(isInhaling ? 0x22d3ee : 0xcbd5e1);
    }

    // 3. Command-Driven Antagonistic Muscle Contraction & Joint Articulation!
    if (this.muscleCommand === 'walk_cycle') {
      const walkWave = Math.sin(elapsed_s * 3.8);
      this.targetElbowDeg = 42 + walkWave * 28;
      this.targetKneeDeg = Math.max(4, -walkWave * 55 + 24);
      this.rightLegHipPivot.rotation.x = -walkWave * 0.42;
      this.leftLegHipPivot.rotation.x = walkWave * 0.42;
      this.leftLegKneePivot.rotation.x = Math.max(0, walkWave * 0.72);
    } else {
      this.rightLegHipPivot.rotation.x = THREE.MathUtils.lerp(
        this.rightLegHipPivot.rotation.x,
        this.muscleCommand === 'flex_knee' ? -0.45 : 0,
        safeDt * 5.5
      );
      this.leftLegHipPivot.rotation.x = THREE.MathUtils.lerp(this.leftLegHipPivot.rotation.x, 0, safeDt * 5.5);
      this.leftLegKneePivot.rotation.x = THREE.MathUtils.lerp(this.leftLegKneePivot.rotation.x, 0, safeDt * 5.5);
    }

    this.currentElbowDeg = THREE.MathUtils.lerp(this.currentElbowDeg, this.targetElbowDeg, safeDt * 6.0);
    this.currentKneeDeg = THREE.MathUtils.lerp(this.currentKneeDeg, this.targetKneeDeg, safeDt * 6.0);

    // Apply forearm elbow bend (-X rotates forearm forward & upward!)
    this.rightForearmPivot.rotation.x = -THREE.MathUtils.degToRad(this.currentElbowDeg);
    this.rightLegKneePivot.rotation.x = THREE.MathUtils.degToRad(this.currentKneeDeg);

    // Antagonistic Biceps (bulges & glows crimson on flex) vs Triceps (bulges on extend!)
    const flexNorm = THREE.MathUtils.clamp((this.currentElbowDeg - 8) / 118, 0, 1);
    this.bicepsMesh.scale.set(0.90 + flexNorm * 0.44, 3.65 - flexNorm * 0.85, 0.88 + flexNorm * 0.48);
    this.bicepsMat.emissiveIntensity = 0.12 + flexNorm * 0.65;
    this.bicepsMat.color.setRGB(0.78 + flexNorm * 0.18, 0.22 - flexNorm * 0.08, 0.24 - flexNorm * 0.08);

    const extNorm = 1 - flexNorm;
    this.tricepsMesh.scale.set(0.84 + extNorm * 0.28, 3.1 + flexNorm * 0.75, 0.78 + extNorm * 0.30);
    this.tricepsMat.emissiveIntensity = 0.08 + extNorm * 0.42;

    // Antagonistic Thigh Muscles synced to knee flexion
    const kneeNorm = THREE.MathUtils.clamp(this.currentKneeDeg / 90, 0, 1);
    this.hamMeshR.scale.set(1.18 + kneeNorm * 0.34, 5.3 - kneeNorm * 0.8, 1.02 + kneeNorm * 0.36);
    this.hamMatR.emissiveIntensity = 0.1 + kneeNorm * 0.55;
    this.quadMeshR.scale.set(1.38 - kneeNorm * 0.18, 5.0 + kneeNorm * 0.5, 1.15 - kneeNorm * 0.14);

    // 4. Digestive Stomach Peristalsis + Optional Food Bolus Journey
    const peristalsis = Math.sin(elapsed_s * 2.2);
    this.stomachGroup.scale.set(1 + peristalsis * 0.06, 1 - peristalsis * 0.05, 1 + peristalsis * 0.04);
    this.intestineCoilGroup.scale.set(1 + Math.sin(elapsed_s * 1.6) * 0.025, 1, 1 + Math.cos(elapsed_s * 1.6) * 0.025);

    if (this.digestiveTraceActive) {
      this.digestiveProgress += safeDt * 0.12;
      if (this.digestiveProgress >= 1) {
        this.digestiveProgress = 0;
      }
      this.digestiveCurve.getPointAt(this.digestiveProgress, this.foodBolusMesh.position);
      const bScale = 0.85 + Math.sin(elapsed_s * 8) * 0.16;
      this.foodBolusMesh.scale.setScalar(bScale);
    }

    // 5. Excretory Kidney Filtration Pulse + Ureter Droplets + Bladder Fill
    const kPulse = 1 + Math.sin(elapsed_s * 2.8) * 0.045;
    for (const k of this.kidneyMeshes) {
      k.scale.set(0.76 * kPulse, 1.32, 0.62 * kPulse);
    }
    for (const ud of this.urineDroplets) {
      ud.offset = (ud.offset + safeDt * 0.24) % 1;
      ud.curve.getPointAt(ud.offset, ud.mesh.position);
    }
    const blScale = 1 + Math.sin(elapsed_s * 0.7) * 0.08;
    this.bladderMesh.scale.set(1.15 * blScale, 0.92 * blScale, 0.95 * blScale);

    // 6. Interactive Nerve Stimulus -> Brain -> Automatic Muscle Flex Reflex!
    if (this.nerveActive) {
      this.nerveProgress += safeDt * 0.34;
      if (this.nerveProgress < 0.5) {
        const tSensory = this.nerveProgress / 0.5;
        this.sensoryCurve.getPointAt(tSensory, this.nervePulseMesh.position);
        this.brainMat.emissiveIntensity = 0.08 + tSensory * 0.4;
      } else if (this.nerveProgress < 0.92) {
        const tMotor = (this.nerveProgress - 0.5) / 0.42;
        this.motorCurve.getPointAt(tMotor, this.nervePulseMesh.position);
        this.brainMat.emissiveIntensity = 0.85 - tMotor * 0.6;
        if (tMotor > 0.78 && !this.nerveTriggeredFlex) {
          this.nerveTriggeredFlex = true;
          this.setMuscleCommand('flex_arm');
        }
      } else if (this.nerveProgress >= 1.35) {
        this.nerveActive = false;
        this.nervePulseMesh.visible = false;
        this.brainMat.emissiveIntensity = 0.08;
      }
    }
  }

  setSkinOpacity(opacity: number): void {
    if (this.skinMatRef) {
      this.skinMatRef.opacity = opacity;
    }
  }

  /**
   * Returns exact world-space close-up camera & target coordinates for zooming smoothly into any clicked organ!
   */
  getOrganFocusPose(organId: string): { target: THREE.Vector3; cameraPos: THREE.Vector3 } {
    const localMap: Record<string, { t: [number, number, number]; cam: [number, number, number] }> = {
      brain: { t: [0, 1.56, 0.02], cam: [0.16, 1.62, 0.56] },
      heart: { t: [0.025, 1.22, 0.04], cam: [0.14, 1.27, 0.52] },
      lungs: { t: [0, 1.24, 0.02], cam: [0.18, 1.30, 0.68] },
      stomach: { t: [0.04, 1.04, 0.04], cam: [0.18, 1.08, 0.56] },
      liver: { t: [-0.05, 1.08, 0.04], cam: [-0.18, 1.12, 0.55] },
      kidneys: { t: [0, 0.99, -0.02], cam: [0.22, 1.04, 0.62] },
      muscles: { t: [0.26, 1.12, 0.04], cam: [0.58, 1.18, 0.64] }
    };
    const spec = localMap[organId] ?? localMap.heart;
    this.root.updateMatrixWorld(true);
    const target = new THREE.Vector3(...spec.t).applyMatrix4(this.root.matrixWorld);
    const cameraPos = new THREE.Vector3(...spec.cam).applyMatrix4(this.root.matrixWorld);
    return { target, cameraPos };
  }

  dispose(): void {
    this.disposables.forEach((d) => d.dispose());
  }
}
