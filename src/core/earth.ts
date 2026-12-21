import type { SunlightHandoffPayload } from './astronomy.ts';
import type { LabMode } from './types.ts';

/**
 * Room B · Earth Environment Lab Core Engine (00_README.md & B_Lab.md, 13 tasks).
 *
 * Scientific & Pedagogical Guarantees:
 * - Sediment mass conservation: remain + deposit + out === 100 (matches Preview.html & verify.cjs to < 1e-8).
 * - Rotating the strata cutaway NEVER mutates any layer's formationOrder (1 = oldest/bottom).
 * - Tide water level is a deterministic reversible function of time; actual local tides require local tidal data.
 * - Weather map & cloud cover observations strictly share the same observation dateId.
 * - Energy calculation uses shared physics formula E_Wh = P_W * t_hr (2P * t/2 === P * t).
 * - Long-term climate trend NEVER judged from a single day's temperature.
 * - Cross-room C -> B sunlight import records original timestamp & unit, locked during assessment mode.
 */

export type EarthViewMode = 'terrain_strata' | 'volcano' | 'rock_lab' | 'coast_atmo' | 'climate_classroom';

export interface StrataLayer {
  id: string;
  formationOrder: number; // 1 = oldest (bottom), immutable under rotation!
  nameKo: string;
  grainSize_mm: number;
  specimenId: string;
  colorHex: string;
  thickness_cm: number;
  hasFossilMold?: boolean;
}

export interface RockSpecimen {
  id: string;
  category: 'igneous' | 'sedimentary';
  nameKo: string;
  grainSize_mm: number;
  colorHex: string;
  secondaryHex: string;
  hasVesicles: boolean;
  textureNoteKo: string;
}

export interface WeatherMapDay {
  dateId: string;
  labelKo: string;
  pressureSystem: 'high' | 'low';
  pressure_hPa: number;
  cloudCover_pct: number;
  temp_C: number;
  windDirKo: string;
  windSpeed_m_s: number;
  isExceptionCase: boolean;
  noteKo: string;
}

export interface ClimatePeriodStat {
  periodLabel: string;
  avgSummerTemp_C: number;
  heatwaveDaysPerYear: number;
  singleDaySample_C: number;
}

export interface WeatherHandoffToRoomD {
  sourceRoom: 'B';
  capturedAtIso: string;
  temp_C: number;
  skyState: 'sunny' | 'cloudy';
  humidity_pct: number;
  windSpeed_m_s: number;
  unitTemp: 'C';
  unitWind: 'm/s';
}

export interface EarthObservation {
  id: string;
  branchId: string;
  taskId: string;
  tick: number;
  timestampIso: string;
  studentNote: string;
  viewMode: EarthViewMode;
  metricsSummary: string;
}

export interface EarthHistoryEntry {
  seq: number;
  branchId: string;
  tick: number;
  timestampIso: string;
  action: string;
  detail: string;
}

export interface EarthState {
  roomId: 'B';
  tick: number;
  activeTaskId: string;
  mode: LabMode;
  branchId: string;
  viewMode: EarthViewMode;
  // Terrain & Erosion (4-1-08)
  slopeStep: number; // 0..10
  flowStep: number; // 0..10
  timeStep: number; // 0..100
  terrainOffsets: number[]; // 5x5 grid of student sculpt height offsets (-1..+1)
  // Strata & Fossil (5-1-01, 5-1-03)
  strataRotation_deg: number; // visual rotation ONLY — NEVER alters formationOrder!
  strataLayers: StrataLayer[];
  fossilStep: 0 | 1 | 2 | 3; // 0: ready, 1: shell pressed, 2: shell removed (mold), 3: covered & cutaway opened
  // Volcano (4-1-09)
  volcanoPhase: number; // 0..100
  showLavaPath: boolean;
  showAshPath: boolean;
  showGasPath: boolean;
  // Rock Lab (4-1-10, 5-1-02)
  selectedRockIds: string[];
  rockMagnification: number; // shared magnification for fair comparison!
  // Coast & Atmosphere (3-2-04, 5-2-04, 5-2-05, 5-2-06)
  tideHour: number; // 0..24
  atmoAltitudeZone: 'leaf_0m' | 'ground_50m' | 'sky_2000m';
  weatherDayIndex: number; // index into WEATHER_MAP_DAYS (same dateId for map & cloud)
  // Climate & Classroom Design (4-2-08, 5-2-13, 6-2-10)
  externalTemp_C: number;
  sunlightFromC: SunlightHandoffPayload | null;
  linkSunlightFromC: boolean;
  lampType: 'led' | 'fluorescent';
  lampPower_W: number;
  lampHours_hr: number;
  windowFacing: 'south' | 'west' | 'north';
  hasAwningShade: boolean;
  insulationGrade: 'basic' | 'high';
  // Logs
  observations: EarthObservation[];
  history: EarthHistoryEntry[];
  statusLog: Array<{ id: string; tick: number; severity: 'info' | 'scientific' | 'warning'; message: string }>;
}

export interface ErosionMetrics {
  eroded: number;
  deposit: number;
  out: number;
  remain: number;
  totalCheck: number;
}

export interface TideMetrics {
  hour: number;
  waterLevel_m: number;
  directionKo: '밀물 (물이 들어오는 중)' | '썰물 (물이 빠져나가는 중)' | '정조 (높이 전환 시점)';
  caveatKo: string;
}

export interface ClassroomMetrics {
  energy_Wh: number;
  illuminance_lux: number;
  meetsMinBrightness: boolean; // >= 300 lux
  indoorTemp_C: number;
  designCost_krw: number;
}

export type EarthCommand =
  | { action: 'set_view'; viewMode: EarthViewMode }
  | { action: 'set_erosion'; slope?: number; flow?: number; time?: number }
  | { action: 'sculpt_terrain'; cellIndex: number; delta: number }
  | { action: 'rotate_strata'; deg: number }
  | { action: 'add_strata_layer'; nameKo: string; grainSize_mm: number; colorHex: string }
  | { action: 'set_fossil_step'; step: 0 | 1 | 2 | 3 }
  | { action: 'set_volcano'; phase?: number; showLava?: boolean; showAsh?: boolean; showGas?: boolean }
  | { action: 'set_rock_mag'; magnification: number }
  | { action: 'set_tide_hour'; hour: number }
  | { action: 'set_atmo_zone'; zone: EarthState['atmoAltitudeZone'] }
  | { action: 'set_weather_day'; index: number }
  | {
      action: 'set_classroom';
      lampType?: 'led' | 'fluorescent';
      lampPower_W?: number;
      lampHours_hr?: number;
      windowFacing?: 'south' | 'west' | 'north';
      hasAwningShade?: boolean;
      insulationGrade?: 'basic' | 'high';
    }
  | { action: 'import_sunlight_from_c'; payload: SunlightHandoffPayload }
  | { action: 'toggle_link_c'; linked: boolean }
  | { action: 'switch_task'; taskId: string }
  | { action: 'set_mode'; mode: LabMode }
  | { action: 'record_observation'; note: string }
  | { action: 'reset_room'; confirmReset?: boolean };

export const ROCK_SPECIMENS: RockSpecimen[] = [
  {
    id: 'rock-basalt-1',
    category: 'igneous',
    nameKo: '현무암 표본 A (기포 있음)',
    grainSize_mm: 0.15,
    colorHex: '#3a3f44',
    secondaryHex: '#25282c',
    hasVesicles: true,
    textureNoteKo: '어두운 색, 알갱이가 매우 작아 맨눈으로 구별하기 어려움(기포 있음)'
  },
  {
    id: 'rock-basalt-2',
    category: 'igneous',
    nameKo: '현무암 표본 B (기포 거의 없음)',
    grainSize_mm: 0.18,
    colorHex: '#43484e',
    secondaryHex: '#2e3236',
    hasVesicles: false,
    textureNoteKo: '어두운 색, 알갱이가 매우 작음 — 기포 하나만으로 현무암 여부를 단정할 수 없음'
  },
  {
    id: 'rock-granite-1',
    category: 'igneous',
    nameKo: '화강암 표본 A',
    grainSize_mm: 3.2,
    colorHex: '#d9d4cb',
    secondaryHex: '#424242',
    hasVesicles: false,
    textureNoteKo: '밝은 색 바탕에 검은·투명 알갱이가 크고 뚜렷함'
  },
  {
    id: 'rock-conglomerate',
    category: 'sedimentary',
    nameKo: '역암 표본',
    grainSize_mm: 6.5,
    colorHex: '#a3896e',
    secondaryHex: '#6e5c4a',
    hasVesicles: false,
    textureNoteKo: '자갈 크기의 굵은 알갱이(> 2 mm)가 모래·진흙과 굳어짐'
  },
  {
    id: 'rock-sandstone',
    category: 'sedimentary',
    nameKo: '사암 표본',
    grainSize_mm: 0.8,
    colorHex: '#cfa978',
    secondaryHex: '#b38a5a',
    hasVesicles: false,
    textureNoteKo: '모래 크기 알갱이(0.06~2 mm), 만지면 까슬까슬함'
  },
  {
    id: 'rock-mudstone',
    category: 'sedimentary',
    nameKo: '이암(진흙암) 표본',
    grainSize_mm: 0.04,
    colorHex: '#7d8285',
    secondaryHex: '#63686b',
    hasVesicles: false,
    textureNoteKo: '진흙 크기 알갱이(< 0.06 mm), 표면이 매끄럽고 입자가 매우 고움'
  }
];

export const WEATHER_MAP_DAYS: WeatherMapDay[] = [
  {
    dateId: '2026-05-01',
    labelKo: '5월 1일 (고기압 중심)',
    pressureSystem: 'high',
    pressure_hPa: 1022,
    cloudCover_pct: 15,
    temp_C: 21.5,
    windDirKo: '북서풍',
    windSpeed_m_s: 2.8,
    isExceptionCase: false,
    noteKo: '고기압 영향권에서 대체로 맑고 구름이 적습니다.'
  },
  {
    dateId: '2026-05-03',
    labelKo: '5월 3일 (저기압 통과)',
    pressureSystem: 'low',
    pressure_hPa: 1001,
    cloudCover_pct: 92,
    temp_C: 17.8,
    windDirKo: '남동풍',
    windSpeed_m_s: 6.4,
    isExceptionCase: false,
    noteKo: '저기압 부근에서 상승 기류가 생겨 구름이 많고 비가 옵니다.'
  },
  {
    dateId: '2026-05-06',
    labelKo: '5월 6일 (고기압 가장자리 · 예외 사례)',
    pressureSystem: 'high',
    pressure_hPa: 1016,
    cloudCover_pct: 68,
    temp_C: 20.1,
    windDirKo: '동풍',
    windSpeed_m_s: 4.1,
    isExceptionCase: true,
    noteKo: '고기압 가장자리에서 바다의 습한 공기가 유입되어 구름이 많은 예외 사례입니다.'
  },
  {
    dateId: '2026-05-09',
    labelKo: '5월 9일 (저기압 후면)',
    pressureSystem: 'low',
    pressure_hPa: 1005,
    cloudCover_pct: 78,
    temp_C: 18.4,
    windDirKo: '서풍',
    windSpeed_m_s: 5.5,
    isExceptionCase: false,
    noteKo: '저기압 영향으로 흐리고 바람이 다소 강합니다.'
  }
];

export const CLIMATE_PERIOD_DATA: ClimatePeriodStat[] = [
  { periodLabel: '1981~1995 (과거 기준 예시)', avgSummerTemp_C: 23.6, heatwaveDaysPerYear: 9.2, singleDaySample_C: 29.8 },
  { periodLabel: '1996~2010 (중기 예시)', avgSummerTemp_C: 24.3, heatwaveDaysPerYear: 11.4, singleDaySample_C: 27.1 },
  { periodLabel: '2011~2025 (최근 예시)', avgSummerTemp_C: 25.4, heatwaveDaysPerYear: 16.8, singleDaySample_C: 28.4 }
];

export const ATMO_DROPLET_ZONES: Record<
  EarthState['atmoAltitudeZone'],
  { titleKo: string; altitude_m: number; phaseNoteKo: string; locationKo: string }
> = {
  leaf_0m: {
    titleKo: '이슬 (새벽 풀잎)',
    altitude_m: 0,
    phaseNoteKo: '공기 중 수증기가 차가워진 풀잎 표면에 응결한 작은 물방울',
    locationKo: '지표면의 차가운 물체 표면 (0 m)'
  },
  ground_50m: {
    titleKo: '안개 (지표 부근)',
    altitude_m: 50,
    phaseNoteKo: '공기 중 수증기가 지표 부근 공기 중에서 응결해 떠 있는 작은 물방울',
    locationKo: '지표 바로 위 공기 중 (약 50 m)'
  },
  sky_2000m: {
    titleKo: '구름 (높은 하늘)',
    altitude_m: 2000,
    phaseNoteKo: '공기 중 수증기가 높은 하늘에서 응결해 떠 있는 작은 물방울(또는 얼음 알갱이)',
    locationKo: '높은 대기 상공 (약 2,000 m)'
  }
};

/**
 * Exact sediment conservation model (matches Preview.html & verify.cjs to < 1e-8!).
 * remain + deposit + out === 100 ALWAYS.
 */
export function computeErosionMetrics(slopeStep: number, flowStep: number, timeStep: number): ErosionMetrics {
  const s = Math.max(0, Math.min(10, slopeStep));
  const f = Math.max(0, Math.min(10, flowStep));
  const t = Math.max(0, Math.min(100, timeStep));
  const eroded = Math.min(100, (s * f * t) / 100);
  const out = (eroded * f) / 20;
  const deposit = eroded - out;
  const remain = 100 - eroded;
  return {
    eroded,
    deposit,
    out,
    remain,
    totalCheck: remain + deposit + out
  };
}

/**
 * Deterministic, strictly time-reversible conceptual coastal tide model (3-2-04).
 * Rewinding hour returns the EXACT same water level.
 */
export function computeTideMetrics(hour: number): TideMetrics {
  const h = ((hour % 24) + 24) % 24;
  const period_hr = 12.42; // semidiurnal lunar cycle concept
  const rad = (2 * Math.PI * h) / period_hr;
  const waterLevel_m = Number((2.5 + 1.8 * Math.sin(rad)).toFixed(3));
  const slope = Math.cos(rad);
  const directionKo =
    Math.abs(slope) < 0.08
      ? '정조 (높이 전환 시점)'
      : slope > 0
      ? '밀물 (물이 들어오는 중)'
      : '썰물 (물이 빠져나가는 중)';
  return {
    hour: Number(h.toFixed(2)),
    waterLevel_m,
    directionKo,
    caveatKo: '수업용 주기 모형입니다. 실제 해안의 조위와 시각은 지역별 관측 자료가 필요합니다.'
  };
}

/**
 * Classroom energy & thermal design calculator (5-2-13, 6-2-10) using shared Lab A electrical energy formula.
 * E_Wh = P_W * t_hr  =>  (2*P) * (t/2) === P * t EXACTLY!
 */
export function computeClassroomMetrics(state: EarthState): ClassroomMetrics {
  const energy_Wh = state.lampPower_W * state.lampHours_hr;
  // Luminous efficacy (lm/W): LED ~105 lm/W, Fluorescent ~60 lm/W over 40 m² classroom -> lux
  const efficacy = state.lampType === 'led' ? 105 : 60;
  const illuminance_lux = Number(((state.lampPower_W * efficacy) / 40).toFixed(1));
  const meetsMinBrightness = illuminance_lux >= 300;

  // Example indoor thermal gain under identical external conditions
  const sunHours = state.sunlightFromC?.dayLength_hr ?? 14.0;
  const facingGain = state.windowFacing === 'west' ? 3.8 : state.windowFacing === 'south' ? 2.6 : 1.2;
  const shadeReduction = state.hasAwningShade ? 2.1 : 0;
  const insulationReduction = state.insulationGrade === 'high' ? 1.8 : 0;
  const sunFactor = sunHours / 14.0;
  const indoorTemp_C = Number(
    (state.externalTemp_C + (facingGain * sunFactor - shadeReduction - insulationReduction)).toFixed(1)
  );
  const designCost_krw =
    (state.hasAwningShade ? 1200000 : 0) +
    (state.insulationGrade === 'high' ? 2600000 : 0) +
    (state.lampType === 'led' ? 450000 : 180000);

  return {
    energy_Wh,
    illuminance_lux,
    meetsMinBrightness,
    indoorTemp_C,
    designCost_krw
  };
}

export function createInitialLabBState(): EarthState {
  return {
    roomId: 'B',
    tick: 0,
    activeTaskId: '4-1-08',
    mode: 'practice',
    branchId: 'b-branch-1',
    viewMode: 'terrain_strata',
    slopeStep: 5,
    flowStep: 6,
    timeStep: 40,
    terrainOffsets: Array(25).fill(0),
    strataRotation_deg: 0,
    strataLayers: [
      { id: 'layer-1', formationOrder: 1, nameKo: '자갈층(역암 모형)', grainSize_mm: 5.5, specimenId: 'rock-conglomerate', colorHex: '#8d745c', thickness_cm: 12 },
      { id: 'layer-2', formationOrder: 2, nameKo: '모래층(사암 모형)', grainSize_mm: 0.8, specimenId: 'rock-sandstone', colorHex: '#cfa56e', thickness_cm: 10 },
      { id: 'layer-3', formationOrder: 3, nameKo: '진흙층(이암 모형)', grainSize_mm: 0.04, specimenId: 'rock-mudstone', colorHex: '#7d878c', thickness_cm: 8 }
    ],
    fossilStep: 0,
    volcanoPhase: 35,
    showLavaPath: true,
    showAshPath: true,
    showGasPath: true,
    selectedRockIds: ['rock-basalt-1', 'rock-basalt-2', 'rock-granite-1', 'rock-conglomerate', 'rock-sandstone', 'rock-mudstone'],
    rockMagnification: 10,
    tideHour: 3,
    atmoAltitudeZone: 'sky_2000m',
    weatherDayIndex: 0,
    externalTemp_C: 31.0,
    sunlightFromC: null,
    linkSunlightFromC: false,
    lampType: 'fluorescent',
    lampPower_W: 240,
    lampHours_hr: 6,
    windowFacing: 'south',
    hasAwningShade: false,
    insulationGrade: 'basic',
    observations: [],
    history: [],
    statusLog: [
      {
        id: 'b-ready',
        tick: 0,
        severity: 'info',
        message: '지구환경실이 준비되었습니다. 지형·지층·화산·암석·해양·대기·교실 기후 설계를 자유롭게 탐구할 수 있습니다.'
      }
    ]
  };
}

export class EarthEngine {
  private state: EarthState;
  private undoStack: EarthState[] = [];
  private branchCounter = 1;
  private seqCounter = 0;

  constructor(initial?: EarthState) {
    this.state = initial ? structuredClone(initial) : createInitialLabBState();
  }

  getState(): EarthState {
    return structuredClone(this.state);
  }

  canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  undo(): EarthState {
    const prev = this.undoStack.pop();
    if (!prev) return this.getState();
    this.branchCounter += 1;
    prev.branchId = `b-branch-${this.branchCounter}`;
    prev.statusLog.unshift({
      id: `b-undo-${Date.now()}`,
      tick: prev.tick,
      severity: 'info',
      message: `이전 지구환경 상태로 되돌렸습니다 (${prev.branchId}).`
    });
    this.state = prev;
    return this.getState();
  }

  exportWeatherToRoomD(): WeatherHandoffToRoomD {
    const day = WEATHER_MAP_DAYS[this.state.weatherDayIndex] ?? WEATHER_MAP_DAYS[0];
    return {
      sourceRoom: 'B',
      capturedAtIso: new Date().toISOString(),
      temp_C: day.temp_C,
      skyState: day.cloudCover_pct < 50 ? 'sunny' : 'cloudy',
      humidity_pct: Math.min(95, Math.round(35 + day.cloudCover_pct * 0.55)),
      windSpeed_m_s: day.windSpeed_m_s,
      unitTemp: 'C',
      unitWind: 'm/s'
    };
  }

  execute(cmd: EarthCommand): EarthState {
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
      case 'set_erosion':
        if (cmd.slope !== undefined) next.slopeStep = Math.max(0, Math.min(10, cmd.slope));
        if (cmd.flow !== undefined) next.flowStep = Math.max(0, Math.min(10, cmd.flow));
        if (cmd.time !== undefined) next.timeStep = Math.max(0, Math.min(100, cmd.time));
        detail = `경사 ${next.slopeStep}, 유량 ${next.flowStep}, 시간 ${next.timeStep}`;
        break;
      case 'sculpt_terrain': {
        const idx = Math.max(0, Math.min(24, Math.floor(cmd.cellIndex)));
        next.terrainOffsets[idx] = Math.max(-1, Math.min(1, next.terrainOffsets[idx] + cmd.delta));
        detail = `지형 셀 #${idx} 높이 조정 (${next.terrainOffsets[idx].toFixed(2)})`;
        break;
      }
      case 'rotate_strata':
        // Visual rotation ONLY — NEVER alters layer formationOrder!
        next.strataRotation_deg = ((cmd.deg % 360) + 360) % 360;
        recordUndo = false;
        detail = `지층 관찰 회전 ${next.strataRotation_deg.toFixed(0)}° (생성 순서 불변)`;
        break;
      case 'add_strata_layer': {
        const nextOrder = next.strataLayers.length + 1;
        next.strataLayers.push({
          id: `layer-${nextOrder}`,
          formationOrder: nextOrder,
          nameKo: cmd.nameKo,
          grainSize_mm: cmd.grainSize_mm,
          specimenId: cmd.grainSize_mm >= 2 ? 'rock-conglomerate' : cmd.grainSize_mm >= 0.06 ? 'rock-sandstone' : 'rock-mudstone',
          colorHex: cmd.colorHex,
          thickness_cm: 8
        });
        detail = `${nextOrder}번째 지층 추가: ${cmd.nameKo}`;
        break;
      }
      case 'set_fossil_step':
        next.fossilStep = cmd.step;
        if (cmd.step >= 2 && next.strataLayers[1]) {
          next.strataLayers[1].hasFossilMold = true;
        }
        detail = `화석 모형 단계 ${cmd.step}`;
        break;
      case 'set_volcano':
        if (cmd.phase !== undefined) next.volcanoPhase = Math.max(0, Math.min(100, cmd.phase));
        if (cmd.showLava !== undefined) next.showLavaPath = cmd.showLava;
        if (cmd.showAsh !== undefined) next.showAshPath = cmd.showAsh;
        if (cmd.showGas !== undefined) next.showGasPath = cmd.showGas;
        detail = `화산 모형 진행 ${next.volcanoPhase}%`;
        break;
      case 'set_rock_mag':
        next.rockMagnification = Math.max(1, Math.min(40, cmd.magnification));
        detail = `암석 공통 확대 배율 ${next.rockMagnification}x`;
        break;
      case 'set_tide_hour':
        next.tideHour = ((cmd.hour % 24) + 24) % 24;
        detail = `해안 관측 시각 ${next.tideHour.toFixed(1)}시`;
        break;
      case 'set_atmo_zone':
        next.atmoAltitudeZone = cmd.zone;
        detail = `대기 높이 전환: ${ATMO_DROPLET_ZONES[cmd.zone].titleKo}`;
        break;
      case 'set_weather_day':
        next.weatherDayIndex = Math.max(0, Math.min(WEATHER_MAP_DAYS.length - 1, Math.round(cmd.index)));
        detail = `일기도 날짜 변경: ${WEATHER_MAP_DAYS[next.weatherDayIndex].dateId}`;
        break;
      case 'set_classroom':
        if (cmd.lampType !== undefined) next.lampType = cmd.lampType;
        if (cmd.lampPower_W !== undefined) next.lampPower_W = Math.max(20, Math.min(600, cmd.lampPower_W));
        if (cmd.lampHours_hr !== undefined) next.lampHours_hr = Math.max(0.5, Math.min(24, cmd.lampHours_hr));
        if (cmd.windowFacing !== undefined) next.windowFacing = cmd.windowFacing;
        if (cmd.hasAwningShade !== undefined) next.hasAwningShade = cmd.hasAwningShade;
        if (cmd.insulationGrade !== undefined) next.insulationGrade = cmd.insulationGrade;
        detail = `교실 설계 갱신 (${next.lampType}, ${next.lampPower_W}W × ${next.lampHours_hr}h)`;
        break;
      case 'import_sunlight_from_c':
        if (next.mode === 'assessment' && next.sunlightFromC !== null) {
          // 00_README.md: "평가 중에는 조건을 고정한다."
          next.statusLog.unshift({
            id: `b-lock-${Date.now()}`,
            tick: next.tick,
            severity: 'warning',
            message: '평가 모드에서는 외부 조건(C실 일조 시간)이 공정 비교를 위해 고정됩니다.'
          });
          this.state = next;
          return this.getState();
        }
        next.sunlightFromC = structuredClone(cmd.payload);
        detail = `C실 일조 시간(${cmd.payload.dayLength_hr}h, ${cmd.payload.capturedAtIso}) 복사 완료`;
        next.statusLog.unshift({
          id: `b-imp-${Date.now()}`,
          tick: next.tick,
          severity: 'scientific',
          message: detail
        });
        break;
      case 'toggle_link_c':
        next.linkSunlightFromC = next.mode === 'assessment' ? false : cmd.linked;
        recordUndo = false;
        detail = `C실 자동 연동: ${next.linkSunlightFromC ? 'ON' : 'OFF'}`;
        break;
      case 'switch_task':
        // NEVER resets Room B state! Only updates taskId & gently suggests relevant viewMode.
        next.activeTaskId = cmd.taskId;
        recordUndo = false;
        detail = `지구환경 과제 전환: ${cmd.taskId} (기존 상태 유지)`;
        next.statusLog.unshift({
          id: `b-task-${Date.now()}`,
          tick: next.tick,
          severity: 'info',
          message: detail
        });
        break;
      case 'set_mode':
        next.mode = cmd.mode;
        if (cmd.mode === 'assessment') next.linkSunlightFromC = false;
        recordUndo = false;
        detail = `모드 변경: ${cmd.mode}`;
        break;
      case 'record_observation': {
        const er = computeErosionMetrics(next.slopeStep, next.flowStep, next.timeStep);
        const td = computeTideMetrics(next.tideHour);
        const cl = computeClassroomMetrics(next);
        const summary =
          next.viewMode === 'terrain_strata'
            ? `남음 ${er.remain.toFixed(1)} + 퇴적 ${er.deposit.toFixed(1)} + 유출 ${er.out.toFixed(1)} = 100 | 지층 ${next.strataLayers.length}층`
            : next.viewMode === 'coast_atmo'
            ? `조위 ${td.waterLevel_m}m(${td.directionKo}) | 일기도 ${WEATHER_MAP_DAYS[next.weatherDayIndex].dateId}`
            : next.viewMode === 'climate_classroom'
            ? `에너지 ${cl.energy_Wh}Wh · 밝기 ${cl.illuminance_lux}lux · 실내 ${cl.indoorTemp_C}℃`
            : `관찰 모드 ${next.viewMode} · 배율 ${next.rockMagnification}x`;

        const rec: EarthObservation = {
          id: `b-obs-${next.tick}-${next.observations.length + 1}`,
          branchId: next.branchId,
          taskId: next.activeTaskId,
          tick: next.tick,
          timestampIso: new Date().toISOString(),
          studentNote: cmd.note.trim() || '지구환경 관찰 기록 저장',
          viewMode: next.viewMode,
          metricsSummary: summary
        };
        next.observations.unshift(rec);
        recordUndo = false;
        detail = `관찰 기록 저장 (${rec.id})`;
        break;
      }
      case 'reset_room': {
        if (!cmd.confirmReset) return this.getState();
        this.branchCounter += 1;
        const fresh = createInitialLabBState();
        fresh.activeTaskId = next.activeTaskId;
        fresh.mode = next.mode;
        fresh.branchId = `b-branch-${this.branchCounter}`;
        fresh.observations = structuredClone(next.observations);
        this.undoStack.push(before);
        this.state = fresh;
        return this.getState();
      }
    }

    if (cmd.action !== 'switch_task' && cmd.action !== 'set_mode' && cmd.action !== 'set_view' && cmd.action !== 'rotate_strata') {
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
