import type { WeatherHandoffToRoomD } from './earth.ts';
import type { LabMode } from './types.ts';

/**
 * Room D · Life Science Lab Core Engine (00_README.md & D_Lab.md, 14 tasks).
 *
 * Scientific & Pedagogical Guarantees:
 * - Organisms & cells are strictly fixed specimens / example observation datasets (never invented living simulations).
 * - Food web counts unique organism IDs across multiple chains (NEVER double-counts shared organisms).
 * - Plant growth model matches Preview.html & verify.cjs: water & light changed independently;
 *   changing BOTH water & light suspends single-cause judgment; height alone NEVER implies health.
 * - Elbow joint strictly obeys physiological ROM [0°, 135°] with antagonistic biceps/triceps lengths.
 * - Lung diaphragm downward pull increases chamber volume & draws air IN; upward release decreases volume.
 * - Fluorescent hand-contact tracer tracks contact steps ONLY — NEVER converts contact count to infection probability.
 * - Microorganism & plant cell observations display true physical scale bars (µm / mm) alongside magnification.
 */

export type LifeViewMode = 'eco_classify' | 'plant_growth' | 'cell_micro' | 'anatomy_health';

export interface OrganismSpecimen {
  id: string;
  group: 'animal' | 'leaf';
  nameKo: string;
  isNovelTest?: boolean;
  legsCount?: number;
  hasWings?: boolean;
  hasFins?: boolean;
  leafSerrated?: boolean;
  colorHex: string;
  featureNoteKo: string;
}

export interface FoodWebLink {
  preyId: string;
  predatorId: string;
}

export interface PlantPotResult {
  labelKo: string;
  water: 0 | 1;
  light: 0 | 1;
  dayIndex: 0 | 1 | 2; // 0=0일, 1=3일, 2=6일
  height_cm: number;
  leafStateKo: string;
  healthNoteKo: string;
}

export interface MicroSpecimen {
  id: string;
  nameKo: string;
  realSizeLabel: string;
  realSize_um: number;
  recommendedMag: number;
  noteKo: string;
}

export interface LifeObservation {
  id: string;
  branchId: string;
  taskId: string;
  tick: number;
  timestampIso: string;
  studentNote: string;
  viewMode: LifeViewMode;
  metricsSummary: string;
}

export interface LifeHistoryEntry {
  seq: number;
  branchId: string;
  tick: number;
  timestampIso: string;
  action: string;
  detail: string;
}

export interface LifeState {
  roomId: 'D';
  tick: number;
  activeTaskId: string;
  mode: LabMode;
  branchId: string;
  viewMode: LifeViewMode;
  // Ecology & Classification (3-1-06, 3-1-07, 3-1-08, 4-2-03)
  specimenRotation_deg: number;
  butterflyStageIdx: 0 | 1 | 2 | 3; // 알 -> 애벌레 -> 번데기 -> 어른벌레
  foodWebLinks: FoodWebLink[];
  // Plant Growth & Functions (3-1-09, 6-1-07, 6-1-08, 6-1-09, 6-1-10)
  expWater: 0 | 1;
  expLight: 0 | 1;
  plantDayIdx: 0 | 1 | 2; // 0, 3, 6일
  stemCutHeight_cm: 2 | 6 | 10; // 6-1-08 stained vascular bundle cross-section height
  rootWaterDay: 0 | 1 | 2; // 6-1-07 sealed control vs plant water cylinder
  transpirationHour: number; // 6-1-09 leafy vs leafless bag droplets
  leafStarchRevealed: boolean; // 6-1-10 foil-covered vs exposed starch overlay
  weatherFromB: WeatherHandoffToRoomD | null;
  // Cell & Microorganism Fixed Specimens (6-1-06, 4-1-11)
  activeMicroId: string;
  microMagnification: 40 | 100 | 400;
  microFocus_pct: number; // 0..100 (85..100 is sharp!)
  // Anatomy & Health (5-1-13, 5-1-14, 3-2-08)
  elbowAngle_deg: number; // strictly clamped [0, 135]
  diaphragmPull_pct: number; // 0..100 (higher = pulled DOWN -> larger volume -> inhale!)
  contactSteps: string[]; // fluorescent transfer trail ONLY (no infection probability!)
  // Logs
  observations: LifeObservation[];
  history: LifeHistoryEntry[];
  statusLog: Array<{ id: string; tick: number; severity: 'info' | 'scientific' | 'warning'; message: string }>;
}

export type LifeCommand =
  | { action: 'set_view'; viewMode: LifeViewMode }
  | { action: 'rotate_specimen'; deg: number }
  | { action: 'set_butterfly_stage'; stage: 0 | 1 | 2 | 3 }
  | { action: 'add_food_link'; preyId: string; predatorId: string }
  | { action: 'clear_food_web' }
  | { action: 'set_plant'; water?: 0 | 1; light?: 0 | 1; dayIdx?: 0 | 1 | 2 }
  | { action: 'set_plant_organs'; stemCutHeight_cm?: 2 | 6 | 10; rootWaterDay?: 0 | 1 | 2; transpirationHour?: number; leafStarchRevealed?: boolean }
  | { action: 'set_micro'; specimenId?: string; mag?: 40 | 100 | 400; focus_pct?: number }
  | { action: 'set_elbow'; angle_deg: number }
  | { action: 'set_diaphragm'; pull_pct: number }
  | { action: 'add_contact_step'; targetNameKo: string }
  | { action: 'reset_contact_trace' }
  | { action: 'import_weather_from_b'; payload: WeatherHandoffToRoomD }
  | { action: 'switch_task'; taskId: string }
  | { action: 'set_mode'; mode: LabMode }
  | { action: 'record_observation'; note: string }
  | { action: 'reset_room'; confirmReset?: boolean };

export const ORGANISM_SPECIMENS: OrganismSpecimen[] = [
  { id: 'org-ant', group: 'animal', nameKo: '개미', legsCount: 6, hasWings: false, colorHex: '#4e342e', featureNoteKo: '다리 6개, 머리·가슴·배 구분' },
  { id: 'org-spider', group: 'animal', nameKo: '거미', legsCount: 8, hasWings: false, colorHex: '#37474f', featureNoteKo: '다리 8개, 날개 없음' },
  { id: 'org-sparrow', group: 'animal', nameKo: '참새', legsCount: 2, hasWings: true, colorHex: '#8d6e63', featureNoteKo: '다리 2개, 날개와 깃털 있음' },
  { id: 'org-goldfish', group: 'animal', nameKo: '금붕어', legsCount: 0, hasFins: true, colorHex: '#ff7043', featureNoteKo: '다리 없음, 지느러미로 헤엄침' },
  { id: 'org-ladybug', group: 'animal', nameKo: '무당벌레 (새 표본)', isNovelTest: true, legsCount: 6, hasWings: true, colorHex: '#d32f2f', featureNoteKo: '다리 6개, 겉날개 있음' },
  { id: 'leaf-cherry', group: 'leaf', nameKo: '벚나무 잎', leafSerrated: true, colorHex: '#43a047', featureNoteKo: '가장자리에 톱니 있음' },
  { id: 'leaf-camellia', group: 'leaf', nameKo: '동백나무 잎', leafSerrated: false, colorHex: '#2e7d32', featureNoteKo: '가장자리가 매끈함(톱니 없음)' },
  { id: 'leaf-zelkova', group: 'leaf', nameKo: '느티나무 잎 (새 표본)', isNovelTest: true, leafSerrated: true, colorHex: '#558b2f', featureNoteKo: '가장자리에 톱니 있음' }
];

export const FOOD_WEB_NODES = [
  { id: 'rice', nameKo: '벼 (생산자)', trophic: 0 },
  { id: 'grasshopper', nameKo: '메뚜기', trophic: 1 },
  { id: 'snail', nameKo: '우렁이', trophic: 1 },
  { id: 'frog', nameKo: '개구리', trophic: 2 },
  { id: 'sparrow', nameKo: '참새', trophic: 2 },
  { id: 'snake', nameKo: '뱀', trophic: 3 }
];

export const BUTTERFLY_STAGES = [
  { stage: 0, dayLabel: '1일차', nameKo: '알', noteKo: '배춧잎 뒷면에 붙은 작고 노란 알 (실제 사육 관찰과 비교 필요)' },
  { stage: 1, dayLabel: '8일차', nameKo: '애벌레', noteKo: '잎을 갉아 먹으며 허물을 벗고 자람' },
  { stage: 2, dayLabel: '19일차', nameKo: '번데기', noteKo: '먹이를 먹지 않고 단단한 껍질 속에서 몸 구조가 바뀜' },
  { stage: 3, dayLabel: '28일차', nameKo: '어른벌레', noteKo: '날개와 6개의 다리, 더듬이를 가진 배추흰나비' }
];

export const MICRO_SPECIMENS: MicroSpecimen[] = [
  { id: 'micro-onion', nameKo: '양파 표피 세포 (6-1-06 고정 영상)', realSizeLabel: '약 150 µm (0.15 mm)', realSize_um: 150, recommendedMag: 100, noteKo: '반복되는 다각형 세포벽 경계와 핵이 관찰됨' },
  { id: 'micro-mushroom', nameKo: '버섯 표본 (4-1-11)', realSizeLabel: '약 50,000 µm (5 cm)', realSize_um: 50000, recommendedMag: 40, noteKo: '맨눈으로 관찰 가능한 균류(축척 비교 필수)' },
  { id: 'micro-paramecium', nameKo: '짚신벌레 원생생물 (4-1-11 고정 영상)', realSizeLabel: '약 200 µm (0.2 mm)', realSize_um: 200, recommendedMag: 100, noteKo: '단세포 원생생물, 섬모가 있음' },
  { id: 'micro-bacteria', nameKo: '대장균 세균 모형 (4-1-11 고정 영상)', realSizeLabel: '약 2 µm (0.002 mm)', realSize_um: 2, recommendedMag: 400, noteKo: '원생생물보다 약 100배 작음 — 확대 크기만으로 실제 크기를 판단 금지' }
];

/**
 * Exact Plant Growth Example Model (matches Preview.html & verify.cjs!).
 * Control pot always has water=1, light=1.
 * Changing BOTH water=0 & light=0 sets fairTestHold = true (suspends single-cause conclusion).
 */
export function evaluatePlantGrowth(
  water: 0 | 1,
  light: 0 | 1,
  dayIdx: 0 | 1 | 2
): {
  pots: [PlantPotResult, PlantPotResult];
  fairTestHold: boolean;
  messageKo: string;
} {
  const expTable =
    !water && !light
      ? { heights: [4, 4, 3], leaf6: '시듦', health: '물과 빛 모두 부족해 시듦' }
      : !water
      ? { heights: [4, 4, 3], leaf6: '시듦', health: '물 부족으로 잎과 줄기가 시듦' }
      : !light
      ? { heights: [4, 7, 8], leaf6: '잎이 옅어짐', health: '빛 부족으로 웃자라 키는 크지만 잎이 옅고 약함 (키만으로 건강 판단 금지)' }
      : { heights: [4, 6, 9], leaf6: '초록 잎', health: '물과 빛이 모두 있어 튼튼한 초록 잎 유지' };

  const ctrlTable = { heights: [4, 6, 9], leaf6: '초록 잎', health: '기준 화분(물 있음 · 빛 있음)' };

  const expPot: PlantPotResult = {
    labelKo: '실험 화분',
    water,
    light,
    dayIndex: dayIdx,
    height_cm: expTable.heights[dayIdx],
    leafStateKo: dayIdx === 2 ? expTable.leaf6 : '관찰 중',
    healthNoteKo: expTable.health
  };
  const ctrlPot: PlantPotResult = {
    labelKo: '기준 화분',
    water: 1,
    light: 1,
    dayIndex: dayIdx,
    height_cm: ctrlTable.heights[dayIdx],
    leafStateKo: dayIdx === 2 ? ctrlTable.leaf6 : '관찰 중',
    healthNoteKo: ctrlTable.health
  };

  const fairTestHold = water === 0 && light === 0;
  const messageKo = fairTestHold
    ? '물과 빛 두 조건을 동시에 바꾸어 단일 원인 판정을 보류합니다. 한 번에 한 조건만 다르게 설정하세요.'
    : `${dayIdx * 3}일차 예시 관찰 자료입니다. (실제 식물의 생장은 별도 장기 관찰 필요)`;

  return { pots: [expPot, ctrlPot], fairTestHold, messageKo };
}

/**
 * Counts unique organisms referenced across all food-web links.
 * Pass condition (D_Lab.md): "한 개체를 두 사슬에 연결해도 개체 수를 중복 집계하지 않는다."
 */
export function analyzeFoodWeb(links: FoodWebLink[]): {
  linkCount: number;
  uniqueOrganismIds: string[];
  uniqueOrganismCount: number;
  sharedHubIds: string[];
} {
  const counts = new Map<string, number>();
  for (const l of links) {
    counts.set(l.preyId, (counts.get(l.preyId) ?? 0) + 1);
    counts.set(l.predatorId, (counts.get(l.predatorId) ?? 0) + 1);
  }
  const uniqueOrganismIds = [...counts.keys()];
  const sharedHubIds = uniqueOrganismIds.filter((id) => (counts.get(id) ?? 0) >= 2);
  return {
    linkCount: links.length,
    uniqueOrganismIds,
    uniqueOrganismCount: uniqueOrganismIds.length,
    sharedHubIds
  };
}

/**
 * Elbow joint & antagonistic muscle mechanics (5-1-13).
 * Strictly enforces physiological range [0°, 135°].
 */
export function evaluateElbowAnatomy(angle_deg: number): {
  clampedAngle_deg: number;
  bicepsLength_pct: number;
  tricepsLength_pct: number;
  stateKo: string;
} {
  const clamped = Math.max(0, Math.min(135, angle_deg));
  const frac = clamped / 135;
  return {
    clampedAngle_deg: clamped,
    bicepsLength_pct: Number((100 - frac * 28).toFixed(1)), // contracts (shortens) on flexion
    tricepsLength_pct: Number((76 + frac * 24).toFixed(1)), // extends (lengthens) on flexion
    stateKo: clamped < 25 ? '팔을 편 상태 (안쪽 근육 이완, 바깥쪽 근육 수축)' : clamped > 90 ? '팔을 굽힌 상태 (안쪽 근육 수축, 바깥쪽 근육 이완)' : '팔을 구부리는 중'
  };
}

/**
 * Lung bell-jar model mechanics (5-1-14).
 * Pulling bottom diaphragm DOWN increases internal chamber volume -> air flows IN -> balloons expand!
 */
export function evaluateRespiratoryModel(diaphragmPull_pct: number): {
  pull_pct: number;
  chamberVolume_mL: number;
  balloonRadiusScale: number;
  airflowKo: '공기가 안으로 들어옴 (들숨)' | '공기가 밖으로 나감 (날숨)' | '안정 상태';
} {
  const p = Math.max(0, Math.min(100, diaphragmPull_pct));
  const chamberVolume_mL = Number((300 + p * 2.5).toFixed(1)); // strictly increases when pulled down!
  const balloonRadiusScale = Number((0.72 + (p / 100) * 0.55).toFixed(2));
  const airflowKo =
    p >= 55 ? '공기가 안으로 들어옴 (들숨)' : p <= 35 ? '공기가 밖으로 나감 (날숨)' : '안정 상태';
  return { pull_pct: p, chamberVolume_mL, balloonRadiusScale, airflowKo };
}

/**
 * Fluorescent contact tracer summary (3-2-08).
 * Strict rule: NEVER computes or displays a real infection probability!
 */
export function evaluateContactTrace(steps: string[]): {
  stepCount: number;
  trailTextKo: string;
  safetyNoteKo: string;
} {
  return {
    stepCount: steps.length,
    trailTextKo: steps.length === 0 ? '아직 접촉 기록 없음' : steps.join(' → '),
    safetyNoteKo: '형광 가루 이동 경로 모형입니다. 접촉 횟수를 실제 감염 확률(%)로 환산하지 않습니다.'
  };
}

export function createInitialLabDState(): LifeState {
  return {
    roomId: 'D',
    tick: 0,
    activeTaskId: '3-1-09',
    mode: 'practice',
    branchId: 'd-branch-1',
    viewMode: 'plant_growth',
    specimenRotation_deg: 0,
    butterflyStageIdx: 0,
    foodWebLinks: [
      { preyId: 'rice', predatorId: 'grasshopper' },
      { preyId: 'grasshopper', predatorId: 'frog' },
      { preyId: 'frog', predatorId: 'snake' }
    ],
    expWater: 1,
    expLight: 0,
    plantDayIdx: 2,
    stemCutHeight_cm: 6,
    rootWaterDay: 2,
    transpirationHour: 4,
    leafStarchRevealed: false,
    weatherFromB: null,
    activeMicroId: 'micro-onion',
    microMagnification: 100,
    microFocus_pct: 60,
    elbowAngle_deg: 35,
    diaphragmPull_pct: 50,
    contactSteps: ['손(형광 표시)'],
    observations: [],
    history: [],
    statusLog: [
      {
        id: 'd-ready',
        tick: 0,
        severity: 'info',
        message: '생명과학실이 준비되었습니다. 모든 생물·세포 자료는 고정 표본 및 예시 자료이며 실제 관찰 활동은 별도 확인이 필요합니다.'
      }
    ]
  };
}

export class LifeEngine {
  private state: LifeState;
  private undoStack: LifeState[] = [];
  private branchCounter = 1;
  private seqCounter = 0;

  constructor(initial?: LifeState) {
    this.state = initial ? structuredClone(initial) : createInitialLabDState();
  }

  getState(): LifeState {
    return structuredClone(this.state);
  }

  canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  undo(): LifeState {
    const prev = this.undoStack.pop();
    if (!prev) return this.getState();
    this.branchCounter += 1;
    prev.branchId = `d-branch-${this.branchCounter}`;
    prev.statusLog.unshift({
      id: `d-undo-${Date.now()}`,
      tick: prev.tick,
      severity: 'info',
      message: `이전 생명과학 상태로 되돌렸습니다 (${prev.branchId}).`
    });
    this.state = prev;
    return this.getState();
  }

  execute(cmd: LifeCommand): LifeState {
    const before = structuredClone(this.state);
    const next = structuredClone(this.state);
    let recordUndo = true;
    let detail = '';

    switch (cmd.action) {
      case 'set_view':
        next.viewMode = cmd.viewMode;
        recordUndo = false;
        detail = `관찰 영역 전환: ${cmd.viewMode}`;
        break;
      case 'rotate_specimen':
        next.specimenRotation_deg = ((cmd.deg % 360) + 360) % 360;
        recordUndo = false;
        detail = `표본 회전 ${next.specimenRotation_deg.toFixed(0)}°`;
        break;
      case 'set_butterfly_stage':
        next.butterflyStageIdx = cmd.stage;
        detail = `배추흰나비 단계: ${BUTTERFLY_STAGES[cmd.stage].nameKo}`;
        break;
      case 'add_food_link': {
        if (cmd.preyId === cmd.predatorId) break;
        const exists = next.foodWebLinks.some((l) => l.preyId === cmd.preyId && l.predatorId === cmd.predatorId);
        if (!exists) {
          next.foodWebLinks.push({ preyId: cmd.preyId, predatorId: cmd.predatorId });
        }
        detail = `먹이 관계 연결: ${cmd.preyId} → ${cmd.predatorId}`;
        break;
      }
      case 'clear_food_web':
        next.foodWebLinks = [];
        detail = '먹이 그물 연결 초기화';
        break;
      case 'set_plant':
        if (cmd.water !== undefined) next.expWater = cmd.water;
        if (cmd.light !== undefined) next.expLight = cmd.light;
        if (cmd.dayIdx !== undefined) next.plantDayIdx = cmd.dayIdx;
        detail = `실험 화분 물=${next.expWater}, 빛=${next.expLight}, ${next.plantDayIdx * 3}일차`;
        break;
      case 'set_plant_organs':
        if (cmd.stemCutHeight_cm !== undefined) next.stemCutHeight_cm = cmd.stemCutHeight_cm;
        if (cmd.rootWaterDay !== undefined) next.rootWaterDay = cmd.rootWaterDay;
        if (cmd.transpirationHour !== undefined) next.transpirationHour = Math.max(0, Math.min(12, cmd.transpirationHour));
        if (cmd.leafStarchRevealed !== undefined) next.leafStarchRevealed = cmd.leafStarchRevealed;
        detail = `식물 기관 관찰 갱신 (줄기 ${next.stemCutHeight_cm}cm, 증산 ${next.transpirationHour}h)`;
        break;
      case 'set_micro':
        if (cmd.specimenId !== undefined) next.activeMicroId = cmd.specimenId;
        if (cmd.mag !== undefined) next.microMagnification = cmd.mag;
        if (cmd.focus_pct !== undefined) next.microFocus_pct = Math.max(0, Math.min(100, cmd.focus_pct));
        detail = `현미경 ${next.activeMicroId} (${next.microMagnification}x, 초점 ${next.microFocus_pct}%)`;
        break;
      case 'set_elbow':
        // Strictly clamp joint ROM [0, 135]
        next.elbowAngle_deg = Math.max(0, Math.min(135, cmd.angle_deg));
        detail = `팔 관절 각도 ${next.elbowAngle_deg.toFixed(0)}°`;
        break;
      case 'set_diaphragm':
        next.diaphragmPull_pct = Math.max(0, Math.min(100, cmd.pull_pct));
        detail = `폐 모형 아래 막 당김 ${next.diaphragmPull_pct.toFixed(0)}%`;
        break;
      case 'add_contact_step':
        if (next.contactSteps.length < 10) {
          next.contactSteps.push(cmd.targetNameKo);
        }
        detail = `형광 접촉 추가: ${cmd.targetNameKo}`;
        break;
      case 'reset_contact_trace':
        next.contactSteps = ['손(형광 표시)'];
        detail = '형광 접촉 경로 초기화';
        break;
      case 'import_weather_from_b':
        if (next.mode === 'assessment' && next.weatherFromB !== null) {
          next.statusLog.unshift({
            id: `d-lock-${Date.now()}`,
            tick: next.tick,
            severity: 'warning',
            message: '평가 모드에서는 B실에서 가져온 외부 날씨 조건이 고정됩니다.'
          });
          this.state = next;
          return this.getState();
        }
        next.weatherFromB = structuredClone(cmd.payload);
        detail = `B실 날씨(${cmd.payload.temp_C}℃, ${cmd.payload.skyState}) 복사 완료`;
        break;
      case 'switch_task':
        next.activeTaskId = cmd.taskId;
        recordUndo = false;
        detail = `생명과학 과제 전환: ${cmd.taskId} (기존 상태 유지)`;
        break;
      case 'set_mode':
        next.mode = cmd.mode;
        recordUndo = false;
        detail = `모드 변경: ${cmd.mode}`;
        break;
      case 'record_observation': {
        const plant = evaluatePlantGrowth(next.expWater, next.expLight, next.plantDayIdx);
        const fw = analyzeFoodWeb(next.foodWebLinks);
        const resp = evaluateRespiratoryModel(next.diaphragmPull_pct);
        const summary =
          next.viewMode === 'plant_growth'
            ? `실험 ${plant.pots[0].height_cm}cm(${plant.pots[0].leafStateKo}) vs 기준 ${plant.pots[1].height_cm}cm`
            : next.viewMode === 'eco_classify'
            ? `먹이 관계 ${fw.linkCount}개 · 고유 생물 ${fw.uniqueOrganismCount}종 · 나비 ${BUTTERFLY_STAGES[next.butterflyStageIdx].nameKo}`
            : next.viewMode === 'anatomy_health'
            ? `팔 ${next.elbowAngle_deg}° · 폐 용적 ${resp.chamberVolume_mL}mL · 형광 접촉 ${next.contactSteps.length}단계`
            : `현미경 ${next.activeMicroId} (${next.microMagnification}x · 초점 ${next.microFocus_pct}%)`;

        next.observations.unshift({
          id: `d-obs-${next.tick}-${next.observations.length + 1}`,
          branchId: next.branchId,
          taskId: next.activeTaskId,
          tick: next.tick,
          timestampIso: new Date().toISOString(),
          studentNote: cmd.note.trim() || '생명과학 관찰 기록 저장',
          viewMode: next.viewMode,
          metricsSummary: summary
        });
        recordUndo = false;
        detail = '생명과학 관찰 스냅샷 저장';
        break;
      }
      case 'reset_room': {
        if (!cmd.confirmReset) return this.getState();
        this.branchCounter += 1;
        const fresh = createInitialLabDState();
        fresh.activeTaskId = next.activeTaskId;
        fresh.mode = next.mode;
        fresh.branchId = `d-branch-${this.branchCounter}`;
        fresh.observations = structuredClone(next.observations);
        this.undoStack.push(before);
        this.state = fresh;
        return this.getState();
      }
    }

    if (cmd.action !== 'switch_task' && cmd.action !== 'set_mode' && cmd.action !== 'set_view' && cmd.action !== 'rotate_specimen') {
      next.tick += 1;
    }

    this.seqCounter += 1;
    next.history.push({
      seq: this.seqCounter,
      branchId: next.branchId,
      tick: next.tick,
      timestampIso: new Date().toISOString(),
      action: cmd.action,
      detail
    });
    if (next.history.length > 200) next.history.shift();
    if (next.statusLog.length > 30) next.statusLog.length = 30;
    if (recordUndo) {
      this.undoStack.push(before);
      if (this.undoStack.length > 50) this.undoStack.shift();
    }

    this.state = next;
    return this.getState();
  }
}
