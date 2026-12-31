import type { SolarBodyId, SolarMoonId } from './solarSystemData.ts';
import type { LabMode } from './types.ts';

export type AstroViewMode = 'solar_system' | 'korea_sky' | 'earth_moon';

/**
 * Room C · Astronomy Manipulation Lab Core Engine (00_README.md § C & C_Lab.md).
 *
 * Scientific & Pedagogical Guarantees:
 * - Circular orbit and parallel sunlight learning model (explicitly disclosed; does NOT forecast real sky clock times).
 * - Axial tilt direction is FIXED in inertial space during orbital revolution (never rotated arbitrarily with orbit).
 * - Solar altitude is computed via dot product of sunlight direction unit vector and observer normal vector.
 * - Nighttime (altitude <= 0) ALWAYS yields shadowLength_m = null (no shadow displayed at night).
 * - Moon phase is computed strictly from sunlit hemisphere & Earth-facing intersection (NEVER Earth's shadow).
 * - Rotating the 3D observation camera is independent and NEVER changes moon phase, solar altitude, or day length.
 */

export interface AstronomyState {
  roomId: 'C';
  tick: number;
  activeTaskId: string;
  mode: LabMode;
  branchId: string;
  // Independent astronomical parameters
  observerLat_deg: number; // -85..85 (default 35° mid-latitude Korea)
  axialTilt_deg: number; // 0..45 (default 23.44°)
  orbitAngle_deg: number; // 0..360 (0 = vernal equinox, 90 = summer solstice, 180 = autumnal, 270 = winter)
  spinAngle_deg: number; // -180..180 (0 = solar noon / 남중, negative = morning, positive = afternoon)
  moonAngle_deg: number; // 0..360 (0 = new moon, 90 = first quarter, 180 = full moon, 270 = last quarter)
  // Independent camera orientation (NEVER affects sky/moon math!)
  cameraYaw_deg: number;
  cameraPitch_deg: number;
  // Task-specific independent inspection cursors (do not wipe orbit/spin)
  northSkyHourOffset: number; // 0..24 hr for 4-2-02 Big Dipper & Cassiopeia rotation
  moonDayIndex: number; // 0..14 index in 4-2-01 date observation log
  timePaused: boolean;
  // Enhanced Observatory modes: 3D Solar System 8 Planets + Famous Moons + Orbit Sim + Korea Night Sky (37.5°N)
  astroViewMode: AstroViewMode;
  selectedPlanetId: SolarBodyId | null;
  selectedMoonId: SolarMoonId | null;
  orbitSimPlaying: boolean;
  orbitSimSpeed: number; // 0.5 | 1 | 3 | 8
  koreaMonth: number; // 1..12
  koreaHour_kst: number; // 0..24 (e.g. 21 = 저녁 9시)
  koreaLookAzimuth_deg: number; // 0=N, 90=E, 180=S, 270=W
  // Observation & history logs
  observations: AstroObservation[];
  history: AstroHistoryEntry[];
  statusLog: Array<{ id: string; tick: number; severity: 'info' | 'scientific' | 'warning'; message: string }>;
}

export interface AstronomyMetrics {
  declination_deg: number;
  solarAltitude_deg: number;
  solarAzimuth_deg: number; // 0=N, 90=E, 180=S, 270=W
  meridianAltitude_deg: number;
  dayLength_hr: number;
  isDaytime: boolean;
  localSolarTime_hr: number; // 0..24 (12.0 when spinAngle = 0)
  shadowLength_m: number | null; // null at night!
  shadowAzimuth_deg: number | null;
  moonLitFraction: number; // 0..1
  moonPhaseNameKo: string;
  moonWaxing: boolean;
  seasonNorthKo: string;
  seasonSouthKo: string;
  midnightConstellationsKo: string;
  sunDirectionVec: { x: number; y: number; z: number };
  observerNormalVec: { x: number; y: number; z: number };
}

export interface DailySamplePoint {
  hour: number;
  solarAltitude_deg: number;
  shadowLength_m: number | null;
  exampleTemp_C: number;
}

export interface MonthlySolarRow {
  month: number;
  labelKo: string;
  orbitAngle_deg: number;
  declination_deg: number;
  meridianAltitude_deg: number;
  dayLength_hr: number;
  sunrise_hr: number | null;
  sunset_hr: number | null;
}

export interface MoonDateEntry {
  day: number;
  dateLabelKo: string;
  moonAngle_deg: number;
  weather: 'clear' | 'cloudy';
  status: 'visible' | 'new_moon_invisible' | 'weather_unobservable';
  litFraction: number;
  phaseNameKo: string;
  noteKo: string;
}

export interface AstroObservation {
  id: string;
  branchId: string;
  taskId: string;
  tick: number;
  timestampIso: string;
  studentNote: string;
  params: {
    observerLat_deg: number;
    axialTilt_deg: number;
    orbitAngle_deg: number;
    spinAngle_deg: number;
    moonAngle_deg: number;
  };
  metrics: AstronomyMetrics;
}

export interface AstroHistoryEntry {
  seq: number;
  branchId: string;
  tick: number;
  timestampIso: string;
  action: string;
  detail: string;
}

export interface SunlightHandoffPayload {
  sourceRoom: 'C';
  capturedAtIso: string;
  unit: 'hours';
  observerLat_deg: number;
  orbitAngle_deg: number;
  axialTilt_deg: number;
  dayLength_hr: number;
  meridianAltitude_deg: number;
}

export type AstroCommand =
  | { action: 'set_lat'; value: number }
  | { action: 'set_tilt'; value: number }
  | { action: 'set_orbit'; value: number }
  | { action: 'set_spin'; value: number }
  | { action: 'set_moon'; value: number }
  | { action: 'set_camera'; yaw_deg: number; pitch_deg: number }
  | { action: 'set_north_hour'; value: number }
  | { action: 'set_moon_day'; value: number }
  | { action: 'toggle_pause'; paused?: boolean }
  | { action: 'step_time'; deltaSpin_deg?: number; deltaOrbit_deg?: number }
  | { action: 'set_astro_view'; viewMode: AstroViewMode }
  | { action: 'select_planet'; planetId: SolarBodyId | null }
  | { action: 'select_moon'; moonId: SolarMoonId | null }
  | { action: 'set_orbit_sim'; playing?: boolean; speed?: number }
  | { action: 'set_korea_sky'; month?: number; hour_kst?: number; azimuth_deg?: number }
  | { action: 'switch_task'; taskId: string }
  | { action: 'set_mode'; mode: LabMode }
  | { action: 'record_observation'; note: string }
  | { action: 'reset_room'; confirmReset?: boolean };

const DEG = Math.PI / 180;

function normalizeDeg360(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

function normalizeDeg180(deg: number): number {
  let d = normalizeDeg360(deg);
  if (d > 180) d -= 360;
  return d;
}

export function getMoonPhaseName(angle_deg: number): { nameKo: string; waxing: boolean } {
  const a = normalizeDeg360(angle_deg);
  const waxing = a > 0 && a < 180;
  if (a < 15 || a >= 345) return { nameKo: '삭 (보이지 않는 위상)', waxing: true };
  if (a < 75) return { nameKo: '초승달', waxing: true };
  if (a < 105) return { nameKo: '상현달', waxing: true };
  if (a < 165) return { nameKo: '상현망간의 달 (차오르는 달)', waxing: true };
  if (a < 195) return { nameKo: '보름달 (망)', waxing: false };
  if (a < 255) return { nameKo: '하현망간의 달 (기우는 달)', waxing: false };
  if (a < 285) return { nameKo: '하현달', waxing: false };
  return { nameKo: '그믐달', waxing: false };
}

export function getSeasonAndConstellations(orbit_deg: number): {
  seasonNorthKo: string;
  seasonSouthKo: string;
  midnightConstellationsKo: string;
} {
  const o = normalizeDeg360(orbit_deg);
  if (o >= 315 || o < 45) {
    return {
      seasonNorthKo: '봄 (춘분 부근)',
      seasonSouthKo: '가을',
      midnightConstellationsKo: '사자자리 · 목동자리 · 처녀자리'
    };
  }
  if (o >= 45 && o < 135) {
    return {
      seasonNorthKo: '여름 (하지 부근)',
      seasonSouthKo: '겨울',
      midnightConstellationsKo: '백조자리 · 거문고자리 · 전갈자리'
    };
  }
  if (o >= 135 && o < 225) {
    return {
      seasonNorthKo: '가을 (추분 부근)',
      seasonSouthKo: '봄',
      midnightConstellationsKo: '페가수스자리 · 안드로메다자리 · 물고기자리'
    };
  }
  return {
    seasonNorthKo: '겨울 (동지 부근)',
    seasonSouthKo: '여름',
    midnightConstellationsKo: '오리온자리 · 큰개자리 · 쌍둥이자리'
  };
}

/**
 * Exact Astronomy computation using unit-vector dot product (matches Preview.html & verify.cjs to machine precision!).
 */
export function computeAstronomyMetrics(params: {
  observerLat_deg: number;
  axialTilt_deg: number;
  orbitAngle_deg: number;
  spinAngle_deg: number;
  moonAngle_deg: number;
}): AstronomyMetrics {
  const latRad = params.observerLat_deg * DEG;
  const tiltRad = params.axialTilt_deg * DEG;
  const orbitRad = normalizeDeg360(params.orbitAngle_deg) * DEG;
  const spinRad = normalizeDeg180(params.spinAngle_deg) * DEG;
  const moonRad = normalizeDeg360(params.moonAngle_deg) * DEG;

  const decRad = Math.asin(Math.max(-1, Math.min(1, Math.sin(tiltRad) * Math.sin(orbitRad))));
  const declination_deg = decRad / DEG;

  // Unit sunlight vector S and observer normal vector N in local meridian-equatorial frame
  const sunDirectionVec = {
    x: Math.cos(decRad),
    y: 0,
    z: Math.sin(decRad)
  };
  const observerNormalVec = {
    x: Math.cos(latRad) * Math.cos(spinRad),
    y: Math.cos(latRad) * Math.sin(spinRad),
    z: Math.sin(latRad)
  };

  // Dot product: S · N = sin(lat)sin(dec) + cos(lat)cos(dec)cos(hourAngle)
  const dot =
    sunDirectionVec.x * observerNormalVec.x +
    sunDirectionVec.y * observerNormalVec.y +
    sunDirectionVec.z * observerNormalVec.z;

  const altRad = Math.asin(Math.max(-1, Math.min(1, dot)));
  const solarAltitude_deg = altRad / DEG;

  // Exact horizon azimuth (0=N, 90=E, 180=S, 270=W)
  const sinAz = -Math.cos(decRad) * Math.sin(spinRad);
  const cosAz = Math.sin(decRad) * Math.cos(latRad) - Math.cos(decRad) * Math.sin(latRad) * Math.cos(spinRad);
  const solarAzimuth_deg = normalizeDeg360(Math.atan2(sinAz, cosAz) / DEG);

  // Meridian (solar noon) altitude
  const meridianAltitude_deg = 90 - Math.abs(params.observerLat_deg - declination_deg);

  // Day length (hours)
  const x = -Math.tan(latRad) * Math.tan(decRad);
  const dayLength_hr = (24 * Math.acos(Math.max(-1, Math.min(1, x)))) / Math.PI;

  const isDaytime = solarAltitude_deg > 1e-6;
  const shadowLength_m = isDaytime ? 1 / Math.tan(altRad) : null;
  const shadowAzimuth_deg = isDaytime ? normalizeDeg360(solarAzimuth_deg + 180) : null;

  // Local solar time (spin = 0 => 12:00 noon; -90 => 06:00; +90 => 18:00)
  const localSolarTime_hr = ((12 + normalizeDeg180(params.spinAngle_deg) / 15) % 24 + 24) % 24;

  // Moon lit fraction from sunlit-hemisphere / Earth-view intersection (NEVER Earth shadow!)
  const moonLitFraction = (1 - Math.cos(moonRad)) / 2;
  const { nameKo: moonPhaseNameKo, waxing: moonWaxing } = getMoonPhaseName(params.moonAngle_deg);
  const { seasonNorthKo, seasonSouthKo, midnightConstellationsKo } = getSeasonAndConstellations(params.orbitAngle_deg);

  return {
    declination_deg,
    solarAltitude_deg,
    solarAzimuth_deg,
    meridianAltitude_deg,
    dayLength_hr,
    isDaytime,
    localSolarTime_hr,
    shadowLength_m,
    shadowAzimuth_deg,
    moonLitFraction,
    moonPhaseNameKo,
    moonWaxing,
    seasonNorthKo,
    seasonSouthKo,
    midnightConstellationsKo,
    sunDirectionVec,
    observerNormalVec
  };
}

/**
 * 6-2-01 Daily curve: Solar altitude & shadow length peak/min at 12:00, while example air temperature peaks at ~14:00 (thermal lag).
 */
export function buildDailyObservationCurve(lat_deg: number, tilt_deg: number, orbit_deg: number): DailySamplePoint[] {
  const rows: DailySamplePoint[] = [];
  for (let hour = 6; hour <= 19; hour++) {
    const spin = (hour - 12) * 15;
    const m = computeAstronomyMetrics({
      observerLat_deg: lat_deg,
      axialTilt_deg: tilt_deg,
      orbitAngle_deg: orbit_deg,
      spinAngle_deg: spin,
      moonAngle_deg: 90
    });
    // Pedagogical example temperature curve showing ~2h thermal lag after solar noon (labeled as example data)
    const baseTemp = 16 + Math.max(0, m.meridianAltitude_deg - 30) * 0.14;
    const lagWave = Math.cos(((hour - 14.2) / 12) * Math.PI);
    const exampleTemp_C = Number((baseTemp + 5.2 * lagWave).toFixed(1));
    rows.push({
      hour,
      solarAltitude_deg: Number(m.solarAltitude_deg.toFixed(1)),
      shadowLength_m: m.shadowLength_m !== null ? Number(m.shadowLength_m.toFixed(2)) : null,
      exampleTemp_C
    });
  }
  return rows;
}

/**
 * 6-2-02 Monthly solar meridian altitude, sunrise, sunset, and day length table.
 */
export function buildMonthlySolarTable(lat_deg: number, tilt_deg: number): MonthlySolarRow[] {
  // Month 3 (March) ≈ Vernal Equinox (0°), Month 6 ≈ Summer Solstice (90°), Month 9 ≈ 180°, Month 12 ≈ 270°
  const rows: MonthlySolarRow[] = [];
  for (let month = 1; month <= 12; month++) {
    const orbit = normalizeDeg360((month - 3) * 30);
    const m = computeAstronomyMetrics({
      observerLat_deg: lat_deg,
      axialTilt_deg: tilt_deg,
      orbitAngle_deg: orbit,
      spinAngle_deg: 0,
      moonAngle_deg: 90
    });
    const halfDay = m.dayLength_hr / 2;
    const sunrise_hr = m.dayLength_hr > 0.01 && m.dayLength_hr < 23.99 ? Number((12 - halfDay).toFixed(2)) : null;
    const sunset_hr = m.dayLength_hr > 0.01 && m.dayLength_hr < 23.99 ? Number((12 + halfDay).toFixed(2)) : null;
    rows.push({
      month,
      labelKo: `${month}월`,
      orbitAngle_deg: orbit,
      declination_deg: Number(m.declination_deg.toFixed(2)),
      meridianAltitude_deg: Number(m.meridianAltitude_deg.toFixed(1)),
      dayLength_hr: Number(m.dayLength_hr.toFixed(2)),
      sunrise_hr,
      sunset_hr
    });
  }
  return rows;
}

/**
 * 4-2-01 Date-by-date moon observation dataset distinguishing:
 * - visible phase
 * - invisible phase (new moon / 삭)
 * - weather unobservable (cloudy / 흐림)
 */
export function buildMoonDateDataset(): MoonDateEntry[] {
  const entries: MoonDateEntry[] = [];
  const sampleDays = [1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23, 25, 27, 29];
  const cloudyDays = new Set([9, 21]);
  for (const day of sampleDays) {
    const angle = normalizeDeg360(((day - 1) / 29.5) * 360);
    const lit = (1 - Math.cos(angle * DEG)) / 2;
    const { nameKo } = getMoonPhaseName(angle);
    const weather = cloudyDays.has(day) ? 'cloudy' : 'clear';
    let status: MoonDateEntry['status'] = 'visible';
    let noteKo = `${nameKo} (밝은 면 ${(lit * 100).toFixed(0)}%)`;
    if (weather === 'cloudy') {
      status = 'weather_unobservable';
      noteKo = '구름이 많아 관측 불가 (달이 없는 것이 아니라 날씨 때문에 가려짐)';
    } else if (angle < 12 || angle > 348) {
      status = 'new_moon_invisible';
      noteKo = '삭 · 태양과 같은 방향에 있어 보이지 않는 위상';
    }
    entries.push({
      day,
      dateLabelKo: `음력 ${day}일`,
      moonAngle_deg: Number(angle.toFixed(1)),
      weather,
      status,
      litFraction: lit,
      phaseNameKo: nameKo,
      noteKo
    });
  }
  return entries;
}

export function createInitialLabCState(): AstronomyState {
  return {
    roomId: 'C',
    tick: 0,
    activeTaskId: '6-2-03',
    mode: 'practice',
    branchId: 'c-branch-1',
    observerLat_deg: 35,
    axialTilt_deg: 23.44,
    orbitAngle_deg: 90,
    spinAngle_deg: 30,
    moonAngle_deg: 90,
    cameraYaw_deg: 28,
    cameraPitch_deg: 24,
    northSkyHourOffset: 0,
    moonDayIndex: 3,
    timePaused: true,
    astroViewMode: 'solar_system',
    selectedPlanetId: null,
    selectedMoonId: null,
    orbitSimPlaying: true,
    orbitSimSpeed: 1,
    koreaMonth: 1,
    koreaHour_kst: 21,
    koreaLookAzimuth_deg: 180,
    observations: [],
    history: [],
    statusLog: [
      {
        id: 'c-ready',
        tick: 0,
        severity: 'info',
        message: '천체 조작실이 준비되었습니다. 원궤도와 평행광 가정의 학습 모형이며 실제 관측 시각을 예보하지 않습니다.'
      }
    ]
  };
}

export class AstronomyEngine {
  private state: AstronomyState;
  private undoStack: AstronomyState[] = [];
  private branchCounter = 1;
  private seqCounter = 0;

  constructor(initial?: AstronomyState) {
    const base = createInitialLabCState();
    this.state = initial ? { ...base, ...structuredClone(initial) } : base;
  }

  getState(): AstronomyState {
    return structuredClone(this.state);
  }

  getMetrics(): AstronomyMetrics {
    return computeAstronomyMetrics(this.state);
  }

  canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  undo(): AstronomyState {
    const prev = this.undoStack.pop();
    if (!prev) return this.getState();
    this.branchCounter += 1;
    prev.branchId = `c-branch-${this.branchCounter}`;
    prev.statusLog.unshift({
      id: `c-undo-${Date.now()}`,
      tick: prev.tick,
      severity: 'info',
      message: `이전 천체 상태로 되돌렸습니다 (${prev.branchId}).`
    });
    this.state = prev;
    return this.getState();
  }

  exportSunlightToRoomB(): SunlightHandoffPayload {
    const m = this.getMetrics();
    return {
      sourceRoom: 'C',
      capturedAtIso: new Date().toISOString(),
      unit: 'hours',
      observerLat_deg: this.state.observerLat_deg,
      orbitAngle_deg: this.state.orbitAngle_deg,
      axialTilt_deg: this.state.axialTilt_deg,
      dayLength_hr: Number(m.dayLength_hr.toFixed(2)),
      meridianAltitude_deg: Number(m.meridianAltitude_deg.toFixed(2))
    };
  }

  execute(cmd: AstroCommand): AstronomyState {
    const before = structuredClone(this.state);
    const next = structuredClone(this.state);
    let recordUndo = true;
    let detail = '';

    switch (cmd.action) {
      case 'set_lat':
        next.observerLat_deg = Math.max(-85, Math.min(85, cmd.value));
        detail = `관측 위도 ${next.observerLat_deg.toFixed(1)}°`;
        break;
      case 'set_tilt':
        next.axialTilt_deg = Math.max(0, Math.min(45, cmd.value));
        detail = `자전축 기울기 ${next.axialTilt_deg.toFixed(2)}°`;
        break;
      case 'set_orbit':
        next.orbitAngle_deg = normalizeDeg360(cmd.value);
        detail = `공전각 ${next.orbitAngle_deg.toFixed(1)}° (자전축 방향 공간 고정)`;
        break;
      case 'set_spin':
        next.spinAngle_deg = normalizeDeg180(cmd.value);
        detail = `자전각 ${next.spinAngle_deg.toFixed(1)}°`;
        break;
      case 'set_moon':
        next.moonAngle_deg = normalizeDeg360(cmd.value);
        detail = `달 이각 ${next.moonAngle_deg.toFixed(1)}°`;
        break;
      case 'set_camera':
        // Independent camera update — does NOT mutate any astronomical parameter or tick!
        next.cameraYaw_deg = normalizeDeg360(cmd.yaw_deg);
        next.cameraPitch_deg = Math.max(-75, Math.min(80, cmd.pitch_deg));
        recordUndo = false;
        detail = `관찰 카메라 (${next.cameraYaw_deg.toFixed(0)}°, ${next.cameraPitch_deg.toFixed(0)}°)`;
        break;
      case 'set_north_hour':
        next.northSkyHourOffset = ((cmd.value % 24) + 24) % 24;
        detail = `북쪽 하늘 경과 시각 +${next.northSkyHourOffset.toFixed(1)}시간`;
        break;
      case 'set_moon_day': {
        const ds = buildMoonDateDataset();
        const idx = Math.max(0, Math.min(ds.length - 1, Math.round(cmd.value)));
        next.moonDayIndex = idx;
        next.moonAngle_deg = ds[idx].moonAngle_deg;
        detail = `날짜별 달 관찰: ${ds[idx].dateLabelKo}`;
        break;
      }
      case 'toggle_pause':
        next.timePaused = cmd.paused !== undefined ? cmd.paused : !next.timePaused;
        recordUndo = false;
        detail = next.timePaused ? '시간 정지' : '시간 재생';
        break;
      case 'step_time':
        if (!next.timePaused || cmd.deltaSpin_deg || cmd.deltaOrbit_deg) {
          next.spinAngle_deg = normalizeDeg180(next.spinAngle_deg + (cmd.deltaSpin_deg ?? 15));
          next.orbitAngle_deg = normalizeDeg360(next.orbitAngle_deg + (cmd.deltaOrbit_deg ?? 0));
        }
        detail = `시간 진행 (자전 ${next.spinAngle_deg.toFixed(1)}°)`;
        break;
      case 'set_astro_view':
        next.astroViewMode = cmd.viewMode;
        recordUndo = false;
        detail = `천체 관측 모드: ${cmd.viewMode}`;
        break;
      case 'select_planet':
        next.selectedPlanetId = cmd.planetId;
        next.selectedMoonId = null;
        recordUndo = false;
        detail = cmd.planetId ? `행성 확대 관찰: ${cmd.planetId}` : '태양계 전체 보기';
        break;
      case 'select_moon':
        next.selectedMoonId = cmd.moonId;
        recordUndo = false;
        detail = cmd.moonId ? `위성 확대 관찰: ${cmd.moonId}` : '위성 확대 해제';
        break;
      case 'set_orbit_sim':
        if (typeof cmd.playing === 'boolean') next.orbitSimPlaying = cmd.playing;
        if (typeof cmd.speed === 'number') next.orbitSimSpeed = Math.max(0.25, Math.min(16, cmd.speed));
        recordUndo = false;
        detail = `공전 시뮬레이션 ${next.orbitSimPlaying ? '재생' : '정지'} (${next.orbitSimSpeed}×)`;
        break;
      case 'set_korea_sky':
        if (typeof cmd.month === 'number') next.koreaMonth = Math.max(1, Math.min(12, Math.round(cmd.month)));
        if (typeof cmd.hour_kst === 'number') next.koreaHour_kst = ((cmd.hour_kst % 24) + 24) % 24;
        if (typeof cmd.azimuth_deg === 'number') next.koreaLookAzimuth_deg = normalizeDeg360(cmd.azimuth_deg);
        // Keep northSkyHourOffset synchronized with Korea night clock delta from 21:00!
        next.northSkyHourOffset = ((next.koreaHour_kst - 21) % 24 + 24) % 24;
        detail = `대한민국 밤하늘 ${next.koreaMonth}월 ${next.koreaHour_kst.toFixed(1)}시`;
        break;
      case 'switch_task':
        // NEVER resets astronomical state when changing task!
        next.activeTaskId = cmd.taskId;
        recordUndo = false;
        detail = `천체 과제 전환: ${cmd.taskId} (기존 천체 상태 유지)`;
        next.statusLog.unshift({
          id: `c-task-${Date.now()}`,
          tick: next.tick,
          severity: 'info',
          message: detail
        });
        break;
      case 'set_mode':
        next.mode = cmd.mode;
        recordUndo = false;
        detail = `모드 변경: ${cmd.mode}`;
        break;
      case 'record_observation': {
        const m = computeAstronomyMetrics(next);
        const rec: AstroObservation = {
          id: `c-obs-${next.tick}-${next.observations.length + 1}`,
          branchId: next.branchId,
          taskId: next.activeTaskId,
          tick: next.tick,
          timestampIso: new Date().toISOString(),
          studentNote: cmd.note.trim() || '천체 상태 관찰 스냅샷 저장',
          params: {
            observerLat_deg: next.observerLat_deg,
            axialTilt_deg: next.axialTilt_deg,
            orbitAngle_deg: next.orbitAngle_deg,
            spinAngle_deg: next.spinAngle_deg,
            moonAngle_deg: next.moonAngle_deg
          },
          metrics: m
        };
        next.observations.unshift(rec);
        recordUndo = false;
        detail = `천체 관찰 기록 저장 (${rec.id})`;
        next.statusLog.unshift({
          id: `c-obslog-${Date.now()}`,
          tick: next.tick,
          severity: 'scientific',
          message: detail
        });
        break;
      }
      case 'reset_room': {
        if (!cmd.confirmReset) return this.getState();
        this.branchCounter += 1;
        const fresh = createInitialLabCState();
        fresh.activeTaskId = next.activeTaskId;
        fresh.mode = next.mode;
        fresh.branchId = `c-branch-${this.branchCounter}`;
        fresh.observations = structuredClone(next.observations);
        this.undoStack.push(before);
        this.state = fresh;
        return this.getState();
      }
    }

    if (
      cmd.action !== 'set_camera' &&
      cmd.action !== 'switch_task' &&
      cmd.action !== 'set_mode' &&
      cmd.action !== 'set_astro_view' &&
      cmd.action !== 'select_planet' &&
      cmd.action !== 'select_moon' &&
      cmd.action !== 'set_orbit_sim'
    ) {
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
