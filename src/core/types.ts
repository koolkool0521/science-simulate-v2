import type { MistakeRecord } from './diagnostics.ts';

export type RoomId = 'A' | 'B' | 'C' | 'D';
export type LabMode = 'free' | 'practice' | 'assessment';
export type GraphicsQuality = 'high' | 'standard' | 'low';
export type Phase = 'solid' | 'liquid' | 'aqueous' | 'gas' | 'immiscible';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Pose {
  position: Vec3;
  rotation: Vec3;
}

export interface SpeciesEntry {
  speciesId: string;
  phase: Phase;
  mmol: number;
  mass_g: number;
  originId: string;
}

export type ApparatusType =
  | 'beaker'
  | 'cup'
  | 'cart'
  | 'scale'
  | 'thermometer'
  | 'dropper'
  | 'funnel'
  | 'evaporating_dish'
  | 'hotplate'
  | 'gas_collector'
  | 'syringe'
  | 'reagent_bottle'
  | 'color_chart'
  | 'battery'
  | 'bulb'
  | 'switch'
  | 'magnet'
  | 'compass'
  | 'optical_bench'
  | 'string_board'
  | 'floater'
  | 'marble_dish';

export interface IndicatorColorResult {
  family: 'none' | 'acid_red' | 'neutral_purple' | 'base_teal' | 'mixed_transition' | 'unverified';
  labelKo: string;
  pattern: 'solid' | 'diagonal-stripe' | 'dots' | 'crosshatch' | 'none';
  hex: string;
  caveat: string;
}

export interface LabObjectMeta {
  // Cart & mechanics
  netForce_N?: number;
  velocity_m_s?: number;
  position_m?: number;
  accel_m_s2?: number;
  trackLength_m?: number;
  // Scale
  tareOffset_g?: number;
  zeroed?: boolean;
  lastReading_g?: number;
  // Thermometer
  reading_C?: number;
  probeTargetId?: string | null;
  probeTouchingBottom?: boolean;
  stabilized?: boolean;
  // Dropper / Pipette contamination
  lastTouchedSample?: string | null;
  contaminationWarning?: string | null;
  // Funnel / Separation
  hasFilterPaper?: boolean;
  valveOpen?: boolean;
  receiverId?: string | null;
  // Thermal / Hotplate / Circuit
  isVerifiedHeater?: boolean;
  power_W?: number;
  voltage_V?: number;
  resistance_ohm?: number;
  switchClosed?: boolean;
  circuitClosed?: boolean;
  brightness?: number; // 0..1
  polarity?: 1 | -1;
  batteryInserted?: boolean;
  // Magnet & Compass
  magnetActive?: boolean;
  compassHeading_deg?: number;
  // Reagent Locker custom bottle color
  reagentColorHex?: string;
  // Gas / Syringe / Collector
  isSealed?: boolean;
  isRigid?: boolean;
  pistonVolume_mL?: number;
  pressure_atm?: number;
  gasTemp_K?: number;
  connectedSourceId?: string | null;
  collectedGas_mmol?: number;
  collectedGasVolume_mL?: number;
  // Sample / Acid-Base
  sampleRole?: 'vinegar_sim' | 'soap_sim' | 'water' | 'indicator_cabbage' | 'mystery_A' | 'mystery_B' | 'saltwater_sand' | 'oil_water';
  displayCode?: string; // e.g. "시료 A", "시료 B" (swappable)
  indicatorColor?: IndicatorColorResult;
  // Sound
  stringLength_m?: number;
  stringTension_N?: number;
  stringLinearDensity_kg_m?: number;
  fundamentalFreq_Hz?: number;
  // Optics
  mirrorAngle_deg?: number;
  incidentAngle_deg?: number;
  refractedAngle_deg?: number | null;
  // Floater / Hydrometer
  floatHeight_cm?: number | null;
  densityStatus?: 'verified' | 'unverified_range';
  // Condensation & Phase
  outerCondensation_g?: number;
  // Marble / Solid reactivity
  hasMarbleChip?: boolean;
  bubblingIntensity?: number; // 0..1
  // Reaction status note & visual chemical effects
  lastReactionStatus?: string;
  chemicalVisual?: 'none' | 'iodine_blue_black' | 'limewater_milky' | 'copper_blue' | 'toxic_gas_hazard' | 'steam_boil';
  hazardCode?: string | null;
}

export interface LabObject {
  id: string;
  type: ApparatusType;
  label: string;
  containerId: string | null;
  pose: Pose;
  tare_g: number;
  contents: SpeciesEntry[];
  temp_K: number;
  capacity_mL: number;
  connections: string[];
  meta: LabObjectMeta;
}

export interface EnvironmentState {
  ambientTemp_K: number;
  pressure_atm: number;
  humidity_pct: number;
  gravity_m_s2: number;
  escapedGas_g: number;
  escapedGas_mmol: Record<string, number>;
  evaporatedWater_g: number;
  spilledMass_g: number;
  condensationSource_g: number;
}

export interface ObservationSnapshot {
  tick: number;
  timestampIso: string;
  objectSummaries: Array<{
    id: string;
    label: string;
    type: ApparatusType;
    containerId: string | null;
    totalMass_g: number;
    contentsMass_g: number;
    temp_C: number;
    indicatorColor?: IndicatorColorResult;
    accel_m_s2?: number;
    collectedGasVolume_mL?: number;
    speciesSummary: string;
  }>;
  environment: EnvironmentState;
}

export interface ObservationRecord {
  id: string;
  attemptId: string;
  branchId: string;
  taskId: string;
  tick: number;
  timestampIso: string;
  studentNote: string;
  classification?: Record<string, string>;
  snapshot: ObservationSnapshot;
}

export type CommandAction =
  | 'spawn'
  | 'remove'
  | 'move'
  | 'mount'
  | 'unmount'
  | 'transfer'
  | 'add_species'
  | 'set_param'
  | 'filter'
  | 'evaporate'
  | 'connect'
  | 'disconnect'
  | 'stir'
  | 'dip_dropper'
  | 'apply_dropper'
  | 'replace_dropper'
  | 'add_marble'
  | 'step_physics'
  | 'zero_scale'
  | 'swap_mystery_labels'
  | 'dismiss_failure'
  | 'switch_task'
  | 'reset_bench_for_task'
  | 'spill_container'
  | 'set_mode'
  | 'record_observation'
  | 'reset_room';

export interface Command {
  action: CommandAction;
  source?: 'chat' | 'drag' | 'tap' | 'keyboard' | 'ui' | 'physics' | 'test';
  // Common targets
  id?: string;
  from?: string;
  to?: string;
  // Spawn
  apparatusType?: ApparatusType;
  count?: number;
  label?: string;
  sampleRole?: LabObjectMeta['sampleRole'];
  // Transfer / species
  speciesId?: string;
  phase?: Phase;
  amount?: number;
  unit?: 'mL' | 'g' | 'mmol' | 'drops' | 'N' | 'C' | 'K' | 'atm' | 'deg' | 'm' | 'W' | 's';
  // Move / Mount
  pose?: Pose;
  containerId?: string | null;
  // Params
  param?: string;
  value?: number | string | boolean;
  // Task / Mode / Observation
  taskId?: string;
  mode?: LabMode;
  note?: string;
  classification?: Record<string, string>;
  // Explicit safety confirm for reset
  confirmReset?: boolean;
}

export interface StatusNotice {
  id: string;
  tick: number;
  severity: 'info' | 'warning' | 'blocked' | 'scientific';
  code: string;
  message: string;
}

export interface HistoryEntry {
  seq: number;
  branchId: string;
  tick: number;
  timestampIso: string;
  command: Command;
  ok: boolean;
  reason?: string;
  beforeSummary: string;
  afterSummary: string;
}

export interface RoomState {
  roomId: RoomId;
  tick: number;
  seed: number;
  activeTaskId: string;
  mode: LabMode;
  branchId: string;
  objects: LabObject[];
  environment: EnvironmentState;
  observations: ObservationRecord[];
  history: HistoryEntry[];
  statusLog: StatusNotice[];
  mistakes: MistakeRecord[];
  activeFailure: MistakeRecord | null;
}

export interface TaskSpec {
  id: string;
  roomId: RoomId;
  unit: string;
  t: string; // 실험 | 관찰 | 모형 | 설계 | 자료
  q: string; // 탐구 질문 (student-visible)
  code: string; // 성취기준 코드
  // Teacher-only fields — MUST NEVER be rendered in student view!
  p: string; // 구현/안내 기준
  m: string; // 2단계 기준
  h: string; // 3단계 기준
  low: string; // 1단계 부분 수행 예
  recommendedTools: ApparatusType[];
}

export interface StudentTaskView {
  id: string;
  roomId: RoomId;
  unit: string;
  type: string;
  question: string;
  recommendedTools: ApparatusType[];
  submissionGuide: string;
}

export interface ExecuteResult {
  ok: boolean;
  code: string;
  message: string;
  state: RoomState;
  warnings?: string[];
}
