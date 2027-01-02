import { TASKS_BY_ID } from './catalog.ts';
import {
  addOrMergeSpecies,
  applyC01IfPresent,
  describeDissolutionAndMixtureState,
  evaluateExtendedReactionsAndHazards,
  evaluateIndicatorColor,
  evaluateMarbleBubbling,
  pruneZeroSpecies,
  resolveDissolutionEquilibrium,
  SPECIES_CATALOG
} from './chemistry.ts';
import { evaluateGlassThermalShock, getMaterialProfileForAsset } from './materialPhysics.ts';
import { createMistakeRecord, type MistakeRecord } from './diagnostics.ts';
import {
  celsiusToKelvin,
  computeGasContainerState,
  evaluateCircuit,
  FIXED_DT_S,
  getContentsMass_g,
  getRecursiveTotalMass_g,
  getSystemContentsMass_g,
  kelvinToCelsius,
  stepPhysicsAndSensors
} from './physics.ts';
import type {
  ApparatusType,
  Command,
  ExecuteResult,
  LabObject,
  ObservationRecord,
  ObservationSnapshot,
  Phase,
  RoomId,
  RoomState,
  SpeciesEntry
} from './types.ts';

function cloneState<T>(obj: T): T {
  return structuredClone(obj);
}

const DEFAULT_TARE_G: Record<ApparatusType, number> = {
  beaker: 50,
  cup: 20,
  cart: 150,
  scale: 400,
  thermometer: 25,
  dropper: 8,
  funnel: 35,
  evaporating_dish: 45,
  hotplate: 900,
  gas_collector: 120,
  syringe: 18,
  reagent_bottle: 85,
  color_chart: 30,
  battery: 45,
  bulb: 12,
  switch: 25,
  magnet: 60,
  compass: 20,
  optical_bench: 250,
  string_board: 300,
  floater: 12,
  marble_dish: 30
};

const DEFAULT_CAPACITY_ML: Record<ApparatusType, number> = {
  beaker: 250,
  cup: 100,
  cart: 0,
  scale: 0,
  thermometer: 0,
  dropper: 10,
  funnel: 150,
  evaporating_dish: 120,
  hotplate: 0,
  gas_collector: 200,
  syringe: 60,
  reagent_bottle: 250,
  color_chart: 0,
  battery: 0,
  bulb: 0,
  switch: 0,
  magnet: 0,
  compass: 0,
  optical_bench: 0,
  string_board: 0,
  floater: 0,
  marble_dish: 50
};

export function createInitialLabAState(seed = 20260601): RoomState {
  const ambientK = celsiusToKelvin(25);

  const objects: LabObject[] = [
    // --- Station 1: Cart + Beaker + Gas Collector (C01 & Force/Motion integrated station) ---
    {
      id: 'cart-1',
      type: 'cart',
      label: '실험 수레 1',
      containerId: null,
      pose: { position: { x: -1.15, y: 0.08, z: 0.25 }, rotation: { x: 0, y: 0, z: 0 } },
      tare_g: 150,
      contents: [],
      temp_K: ambientK,
      capacity_mL: 0,
      connections: [],
      meta: { netForce_N: 1.0, velocity_m_s: 0, position_m: 0, accel_m_s2: 0, trackLength_m: 2.0 }
    },
    {
      id: 'beaker-1',
      type: 'beaker',
      label: '반응 비커 1',
      containerId: 'cart-1', // Mounted ON cart-1! Cart(150g) + Beaker(50g) = 200g exact!
      pose: { position: { x: -1.15, y: 0.25, z: 0.25 }, rotation: { x: 0, y: 0, z: 0 } },
      tare_g: 50,
      contents: [
        { speciesId: 'H2O', phase: 'liquid', mmol: (150 / 18.015) * 1000, mass_g: 150, originId: 'init-water' }
      ],
      temp_K: ambientK,
      capacity_mL: 350,
      connections: ['gas-1'],
      meta: {}
    },
    {
      id: 'gas-1',
      type: 'gas_collector',
      label: '열린 기체 포집기',
      containerId: null,
      pose: { position: { x: -0.68, y: 0.14, z: -0.25 }, rotation: { x: 0, y: 0, z: 0 } },
      tare_g: 120,
      contents: [],
      temp_K: ambientK,
      capacity_mL: 250,
      connections: ['beaker-1'],
      meta: { connectedSourceId: 'beaker-1', collectedGas_mmol: 0, collectedGasVolume_mL: 0, gasTemp_K: ambientK }
    },

    // --- Station 2: Measurement & Separation (Scale, Thermometer, Funnel, Evaporating Dishes, Hotplate) ---
    {
      id: 'scale-1',
      type: 'scale',
      label: '정밀 전자저울',
      containerId: null,
      pose: { position: { x: -0.25, y: 0.04, z: 0.32 }, rotation: { x: 0, y: 0, z: 0 } },
      tare_g: 400,
      contents: [],
      temp_K: ambientK,
      capacity_mL: 0,
      connections: [],
      meta: { tareOffset_g: 0, zeroed: true, lastReading_g: 0 }
    },
    {
      id: 'thermo-1',
      type: 'thermometer',
      label: '디지털 온도계',
      containerId: null,
      pose: { position: { x: -0.02, y: 0.18, z: 0.35 }, rotation: { x: 0, y: 0, z: 0 } },
      tare_g: 25,
      contents: [],
      temp_K: ambientK,
      capacity_mL: 0,
      connections: [],
      meta: { probeTargetId: 'beaker-1', reading_C: 25, stabilized: true, probeTouchingBottom: false }
    },
    {
      id: 'beaker-mix',
      type: 'beaker',
      label: '소금·모래 혼합 비커',
      containerId: null,
      pose: { position: { x: -0.25, y: 0.12, z: -0.26 }, rotation: { x: 0, y: 0, z: 0 } },
      tare_g: 50,
      contents: [
        { speciesId: 'H2O', phase: 'liquid', mmol: (100 / 18.015) * 1000, mass_g: 100, originId: 'init-mix-water' },
        { speciesId: 'NaCl', phase: 'aqueous', mmol: (10 / 58.44) * 1000, mass_g: 10, originId: 'init-mix-salt' },
        { speciesId: 'SiO2', phase: 'solid', mmol: (12 / 60.08) * 1000, mass_g: 12, originId: 'init-mix-sand' }
      ],
      temp_K: ambientK,
      capacity_mL: 250,
      connections: [],
      meta: { sampleRole: 'saltwater_sand' }
    },
    {
      id: 'funnel-1',
      type: 'funnel',
      label: '거름장치(깔때기)',
      containerId: null,
      pose: { position: { x: 0.18, y: 0.24, z: -0.26 }, rotation: { x: 0, y: 0, z: 0 } },
      tare_g: 35,
      contents: [],
      temp_K: ambientK,
      capacity_mL: 150,
      connections: [],
      meta: { hasFilterPaper: true, receiverId: 'dish-1' }
    },
    {
      id: 'dish-1',
      type: 'evaporating_dish',
      label: '증발 접시 1',
      containerId: 'hotplate-1',
      pose: { position: { x: 0.56, y: 0.11, z: -0.26 }, rotation: { x: 0, y: 0, z: 0 } },
      tare_g: 45,
      contents: [],
      temp_K: ambientK,
      capacity_mL: 120,
      connections: [],
      meta: {}
    },
    {
      id: 'dish-2',
      type: 'evaporating_dish',
      label: '증발 접시 2(대조)',
      containerId: null,
      pose: { position: { x: 0.88, y: 0.04, z: -0.26 }, rotation: { x: 0, y: 0, z: 0 } },
      tare_g: 45,
      contents: [],
      temp_K: ambientK,
      capacity_mL: 120,
      connections: [],
      meta: {}
    },
    {
      id: 'hotplate-1',
      type: 'hotplate',
      label: '검증된 가상 발열판',
      containerId: null,
      pose: { position: { x: 0.56, y: 0.04, z: -0.26 }, rotation: { x: 0, y: 0, z: 0 } },
      tare_g: 900,
      contents: [],
      temp_K: ambientK,
      capacity_mL: 0,
      connections: [],
      meta: { isVerifiedHeater: true, power_W: 0, resistance_ohm: 4.5, circuitClosed: false }
    },

    // --- Station 3: Acid-Base & Indicator Station (6-1-01, 6-1-02, 6-1-03) ---
    {
      id: 'cup-A',
      type: 'cup',
      label: '관찰 컵 A (미지 시료 A)',
      containerId: null,
      pose: { position: { x: 0.42, y: 0.08, z: 0.32 }, rotation: { x: 0, y: 0, z: 0 } },
      tare_g: 20,
      contents: [
        { speciesId: 'VINEGAR_SIM', phase: 'liquid', mmol: 0, mass_g: 30, originId: 'bottle-vinegar' }
      ],
      temp_K: ambientK,
      capacity_mL: 100,
      connections: [],
      meta: { sampleRole: 'mystery_A', displayCode: '시료 A', indicatorColor: evaluateIndicatorColor([]) }
    },
    {
      id: 'cup-B',
      type: 'cup',
      label: '관찰 컵 B (미지 시료 B)',
      containerId: null,
      pose: { position: { x: 0.72, y: 0.08, z: 0.32 }, rotation: { x: 0, y: 0, z: 0 } },
      tare_g: 20,
      contents: [
        { speciesId: 'SOAP_SIM', phase: 'liquid', mmol: 0, mass_g: 30, originId: 'bottle-soap' }
      ],
      temp_K: ambientK,
      capacity_mL: 100,
      connections: [],
      meta: { sampleRole: 'mystery_B', displayCode: '시료 B', indicatorColor: evaluateIndicatorColor([]) }
    },
    {
      id: 'cup-ctrl',
      type: 'cup',
      label: '관찰 컵 C (물 대조군)',
      containerId: null,
      pose: { position: { x: 1.02, y: 0.08, z: 0.32 }, rotation: { x: 0, y: 0, z: 0 } },
      tare_g: 20,
      contents: [
        { speciesId: 'H2O', phase: 'liquid', mmol: (30 / 18.015) * 1000, mass_g: 30, originId: 'init-water-ctrl' }
      ],
      temp_K: ambientK,
      capacity_mL: 100,
      connections: [],
      meta: { sampleRole: 'water', displayCode: '물(대조)', indicatorColor: evaluateIndicatorColor([]) }
    },
    {
      id: 'bottle-ind',
      type: 'reagent_bottle',
      label: '자주색 양배추 지시약 병',
      containerId: null,
      pose: { position: { x: 1.24, y: 0.11, z: -0.22 }, rotation: { x: 0, y: 0, z: 0 } },
      tare_g: 85,
      contents: [
        { speciesId: 'RED_CABBAGE_IND', phase: 'liquid', mmol: 0, mass_g: 120, originId: 'bottle-ind' }
      ],
      temp_K: ambientK,
      capacity_mL: 250,
      connections: [],
      meta: { sampleRole: 'indicator_cabbage' }
    },
    {
      id: 'dropper-ind',
      type: 'dropper',
      label: '지시약 전용 스포이트',
      containerId: null,
      pose: { position: { x: 1.24, y: 0.16, z: 0.05 }, rotation: { x: 0, y: 0, z: 0 } },
      tare_g: 8,
      contents: [
        { speciesId: 'RED_CABBAGE_IND', phase: 'liquid', mmol: 0, mass_g: 5, originId: 'bottle-ind' }
      ],
      temp_K: ambientK,
      capacity_mL: 10,
      connections: [],
      meta: { lastTouchedSample: 'RED_CABBAGE_IND', contaminationWarning: null }
    },
    {
      id: 'dropper-1',
      type: 'dropper',
      label: '시료용 스포이트 1',
      containerId: null,
      pose: { position: { x: 1.08, y: 0.12, z: 0.05 }, rotation: { x: 0, y: 0, z: 0 } },
      tare_g: 8,
      contents: [],
      temp_K: ambientK,
      capacity_mL: 10,
      connections: [],
      meta: { lastTouchedSample: null, contaminationWarning: null }
    },
    {
      id: 'color-chart-1',
      type: 'color_chart',
      label: '지시약 기준 색표',
      containerId: null,
      pose: { position: { x: 1.32, y: 0.22, z: 0.30 }, rotation: { x: 0, y: -0.35, z: 0 } },
      tare_g: 30,
      contents: [],
      temp_K: ambientK,
      capacity_mL: 0,
      connections: [],
      meta: {}
    }
  ];

  const state: RoomState = {
    roomId: 'A',
    tick: 0,
    seed,
    activeTaskId: '6-1-01',
    mode: 'practice',
    branchId: 'branch-1',
    objects,
    environment: {
      ambientTemp_K: ambientK,
      pressure_atm: 1.0,
      humidity_pct: 55,
      gravity_m_s2: 9.81,
      escapedGas_g: 0,
      escapedGas_mmol: {},
      evaporatedWater_g: 0,
      spilledMass_g: 0,
      condensationSource_g: 0
    },
    observations: [],
    history: [],
    statusLog: [
      {
        id: 'notice-0',
        tick: 0,
        severity: 'info',
        code: 'READY',
        message: '물리·화학 통합실이 준비되었습니다. 주제를 바꾸어도 실험대 상태는 그대로 유지됩니다.'
      }
    ],
    mistakes: [],
    activeFailure: null
  };

  stepPhysicsAndSensors(state, 0);
  return state;
}

/**
 * ScienceLabEngine:
 * Deterministic, atomic, rollback-safe simulation kernel.
 * Follows the exact 7-step tick pipeline in 00_README.md:
 *   1. Unit & validity check
 *   2. Transfer deduct/add (proportional for homogeneous; outlet layer first for immiscible)
 *   3. Dissolution / chemical reaction (C01 only) / phase change
 *   4. Thermal & force reflection
 *   5. Sensor refresh
 *   6. Mass conservation check (rollback on violation!)
 *   7. Atomic commit & history log
 */
export class ScienceLabEngine {
  private state: RoomState;
  private undoStack: RoomState[] = [];
  private branchCounter = 1;
  private spawnCounter = 100;
  private seqCounter = 0;

  constructor(initialState?: RoomState) {
    this.state = initialState ? cloneState(initialState) : createInitialLabAState();
  }

  getState(): RoomState {
    return cloneState(this.state);
  }

  /**
   * Mutates cart position & wind acceleration directly in authoritative state so real-time
   * Wind Blower & Syringe Air-Blast smoothly roll the lab cart across the bench!
   */
  applyLiveWindCartPush(cartId: string, deltaPos_m: number, accel_m_s2: number): boolean {
    const cart = this.state.objects.find((o) => o.id === cartId && o.type === 'cart');
    if (!cart) return false;
    const prevPos = cart.meta.position_m ?? 0;
    const nextPos = Math.max(-0.55, Math.min(1.65, prevPos + deltaPos_m));
    cart.meta.position_m = Number(nextPos.toFixed(4));
    cart.meta.accel_m_s2 = Number(accel_m_s2.toFixed(2));
    return Math.abs(nextPos - prevPos) > 1e-5;
  }

  /**
   * Records a real-time 3D physics / thermal / GLB interaction notice or safety hazard
   * directly into the authoritative engine state so the student banner and teacher dashboard stay in sync!
   */
  recordExternalEvent(params: {
    code: string;
    messageKo: string;
    severity: 'info' | 'warning' | 'blocked';
    hazardCode?: 'HAZARD_ALCOHOL_FIRE' | 'HAZARD_FLAMMABLE_FIRE' | 'HAZARD_DRY_BOIL_SHOCK';
  }): void {
    if (params.hazardCode) {
      const rec = createMistakeRecord(
        params.hazardCode,
        'A',
        this.state.activeTaskId,
        this.state.tick,
        undefined,
        params.messageKo
      );
      this.state.mistakes.unshift(rec);
    }
    this.pushNotice(this.state, params.severity, params.code, params.messageKo);
  }

  /**
   * Applies continuous frame-level thermodynamic heating/cooling & gradual evaporation
   * onto an Engine LabObject (strictly conserving evaporated water in environment.evaporatedH2O_g).
   */
  applyLiveThermalDelta(id: string, nextTempC: number, evaporated_g: number): void {
    const obj = this.state.objects.find((o) => o.id === id);
    if (!obj) return;
    obj.temp_K = Math.max(268.15, Math.min(793.15, nextTempC + 273.15));
    if (evaporated_g > 0.0001 && obj.contents.length > 0) {
      let rem = evaporated_g;
      for (const c of obj.contents) {
        if (rem <= 0) break;
        if (c.phase === 'liquid' || c.phase === 'aqueous') {
          const take = Math.min(c.mass_g, rem);
          c.mass_g = Math.max(0, c.mass_g - take);
          rem -= take;
          this.state.environment.evaporatedWater_g += take;
        }
      }
      obj.contents = obj.contents.filter((c) => c.mass_g > 1e-4);
    }
  }

  loadState(saved: RoomState): void {
    this.state = cloneState(saved);
  }

  canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  undo(): ExecuteResult {
    const prev = this.undoStack.pop();
    if (!prev) {
      return { ok: false, code: 'NOTHING_TO_UNDO', message: '되돌릴 이전 단계가 없습니다.', state: this.getState() };
    }
    this.branchCounter += 1;
    prev.branchId = `branch-${this.branchCounter}`;
    prev.statusLog.unshift({
      id: `notice-${Date.now()}-${Math.random()}`,
      tick: prev.tick,
      severity: 'info',
      code: 'UNDO_BRANCH',
      message: `이전 상태로 되돌렸습니다. 이후 조작은 새 시도 가지(${prev.branchId})로 기록됩니다.`
    });
    this.state = prev;
    return {
      ok: true,
      code: 'UNDO_OK',
      message: `되돌리기 완료 (${prev.branchId})`,
      state: this.getState()
    };
  }

  execute(cmd: Command): ExecuteResult {
    // Deep snapshot for atomic rollback & undo stack
    const beforeSnapshot = cloneState(this.state);
    const working = cloneState(this.state);
    const warnings: string[] = [];

    const beforeMass_g = getSystemContentsMass_g(working.objects, working.environment);
    const beforeSummary = this.summarizeStateBrief(working);

    try {
      // Non-mutating or special meta commands
      if (cmd.action === 'switch_task') {
        if (!cmd.taskId) throw new Error('과제 ID가 필요합니다.');
        // CRITICAL PRINCIPLE: Changing topic NEVER resets lab state!
        working.activeTaskId = cmd.taskId;
        this.pushNotice(working, 'info', 'TASK_SWITCH', `탐구 주제를 ${cmd.taskId}로 전환했습니다. 기존 실험대 상태는 그대로 유지됩니다.`);
        return this.commit(beforeSnapshot, working, cmd, beforeSummary, 'TASK_SWITCHED', '주제 전환 완료', warnings, false);
      }

      if (cmd.action === 'dismiss_failure') {
        working.activeFailure = null;
        return this.commit(beforeSnapshot, working, cmd, beforeSummary, 'DISMISSED', '실패 안내를 닫았습니다.', warnings, false);
      }

      if (cmd.action === 'set_mode') {
        if (!cmd.mode) throw new Error('모드가 필요합니다.');
        working.mode = cmd.mode;
        this.pushNotice(working, 'info', 'MODE_SET', `실험실 모드를 '${cmd.mode}'(으)로 전환했습니다.`);
        return this.commit(beforeSnapshot, working, cmd, beforeSummary, 'MODE_CHANGED', '모드 변경 완료', warnings, false);
      }

      if (cmd.action === 'reset_room') {
        if (!cmd.confirmReset) {
          return {
            ok: false,
            code: 'RESET_CONFIRM_REQUIRED',
            message: '실험실 초기화는 명시적 확인(confirmReset)이 필요합니다.',
            state: this.getState()
          };
        }
        this.branchCounter += 1;
        const fresh = createInitialLabAState(working.seed + this.branchCounter);
        fresh.activeTaskId = working.activeTaskId;
        fresh.mode = working.mode;
        fresh.branchId = `branch-${this.branchCounter}`;
        // Preserve past observations & mistakes across resets so teacher can inspect previous attempts!
        fresh.observations = cloneState(working.observations);
        fresh.mistakes = cloneState(working.mistakes);
        this.undoStack.push(beforeSnapshot);
        this.state = fresh;
        return {
          ok: true,
          code: 'ROOM_RESET',
          message: '실험실을 초기 상태로 되돌렸습니다. 이전 관찰 기록은 보존됩니다.',
          state: this.getState()
        };
      }

      if (cmd.action === 'reset_bench_for_task') {
        if (!cmd.taskId || !TASKS_BY_ID[cmd.taskId]) {
          return { ok: false, code: 'INVALID_TASK', message: '유효하지 않은 실험 주제입니다.', state: this.getState() };
        }
        this.branchCounter += 1;
        const fresh = createInitialLabAState(working.seed + this.branchCounter);
        fresh.activeTaskId = cmd.taskId;
        fresh.mode = working.mode;
        fresh.branchId = `branch-${this.branchCounter}`;
        fresh.observations = cloneState(working.observations);
        fresh.mistakes = cloneState(working.mistakes);
        this.undoStack.push(beforeSnapshot);
        this.state = fresh;
        this.pushNotice(fresh, 'info', 'TASK_SWITCH_CLEAN', `실험대를 깨끗이 정리하고 [${cmd.taskId}] 주제로 시작했습니다.`);
        return {
          ok: true,
          code: 'TASK_SWITCH_CLEAN',
          message: `실험대를 정리하고 [${cmd.taskId}] 주제로 전환했습니다.`,
          state: this.getState()
        };
      }

      if (cmd.action === 'spill_container') {
        const obj = working.objects.find((o) => o.id === cmd.id);
        if (!obj) {
          return { ok: false, code: 'NOT_FOUND', message: '넘어진 용기를 찾을 수 없습니다.', state: this.getState() };
        }
        const spilledMass = getContentsMass_g(obj);
        if (spilledMass <= 0.05) {
          this.pushNotice(working, 'warning', 'CONTAINER_TIPPED', `⚠️ ${obj.label}이(가) 부딪혀 넘어졌습니다! '닦고 세우기'로 바로 세워 주세요.`);
          this.state = working;
          return { ok: true, code: 'CONTAINER_TIPPED', message: `${obj.label}이(가) 넘어졌습니다.`, state: this.getState() };
        }

        const hazardousIds = new Set(['HCL_DIL', 'NAOH_DIL', 'BLEACH_SIM', 'AMMONIA_SIM', 'H2O2_DIL', 'GLASS_CLEANER']);
        const hasHazard = obj.contents.some((c) => hazardousIds.has(c.speciesId));

        // Strictly conserve total system mass by transferring spilled contents to environment.spilledMass_g!
        working.environment.spilledMass_g = +(working.environment.spilledMass_g + spilledMass).toFixed(4);
        obj.contents = [];
        obj.meta.indicatorColor = undefined;

        if (hasHazard) {
          working.mistakes.unshift(
            createMistakeRecord(
              'HAZARD_REAGENT_SPILL',
              'A',
              working.activeTaskId,
              working.tick,
              obj.id,
              `${obj.label}이(가) 다른 기구와 부딪혀 넘어지면서 자극성/위험 시약(${spilledMass.toFixed(0)} mL)이 실험대에 쏟아졌습니다.`
            )
          );
        }

        this.pushNotice(
          working,
          hasHazard ? 'blocked' : 'warning',
          'CONTAINER_SPILLED',
          `💥 ${obj.label}이(가) 넘어져 내용물(${spilledMass.toFixed(0)} mL)이 실험대에 쏟아졌습니다! '🧹 닦고 세우기'로 정리해 주세요.`
        );
        this.undoStack.push(beforeSnapshot);
        working.tick += 1;
        this.state = working;
        return {
          ok: true,
          code: 'CONTAINER_SPILLED',
          message: `${obj.label}의 내용물(${spilledMass.toFixed(0)} mL)이 쏟아졌습니다.`,
          state: this.getState()
        };
      }

      if (cmd.action === 'record_observation') {
        const snap = this.captureSnapshot(working);
        const rec: ObservationRecord = {
          id: `obs-${working.tick}-${working.observations.length + 1}`,
          attemptId: `${working.branchId}-t${working.tick}`,
          branchId: working.branchId,
          taskId: working.activeTaskId,
          tick: working.tick,
          timestampIso: new Date().toISOString(),
          studentNote: (cmd.note ?? '').trim() || '관찰 상태 스냅샷 저장',
          classification: cmd.classification ? { ...cmd.classification } : undefined,
          snapshot: snap
        };
        working.observations.unshift(rec);
        this.pushNotice(working, 'info', 'OBS_SAVED', `관찰 기록 저장 완료 (${rec.id})`);
        return this.commit(beforeSnapshot, working, cmd, beforeSummary, 'OBS_RECORDED', '관찰 기록을 저장했습니다.', warnings, false);
      }

      // --- Step 1 & 2: Command validation & material/object operations ---
      let expectedExternalMassDelta_g = 0; // tracks intentionally added external reagent/species

      switch (cmd.action) {
        case 'spawn': {
          const type = cmd.apparatusType ?? 'beaker';
          const count = Math.max(1, Math.min(5, Math.floor(cmd.count ?? 1)));
          for (let i = 0; i < count; i++) {
            this.spawnCounter += 1;
            const id = `${type}-${this.spawnCounter}`;
            const offset = ((this.spawnCounter % 7) - 3) * 0.24;
            const newObj: LabObject = {
              id,
              type,
              label: cmd.label ? (count > 1 ? `${cmd.label} ${i + 1}` : cmd.label) : `${type} ${this.spawnCounter}`,
              containerId: null,
              pose: cmd.pose ?? { position: { x: offset, y: 0.12, z: 0.02 }, rotation: { x: 0, y: 0, z: 0 } },
              tare_g: DEFAULT_TARE_G[type] ?? 30,
              contents: [],
              temp_K: working.environment.ambientTemp_K,
              capacity_mL: DEFAULT_CAPACITY_ML[type] ?? 100,
              connections: [],
              meta: {}
            };
            if (type === 'reagent_bottle' && cmd.speciesId && SPECIES_CATALOG[cmd.speciesId]) {
              const spec = SPECIES_CATALOG[cmd.speciesId];
              const fillMass = Math.max(10, cmd.amount ?? 100);
              const mmol = spec.molarMass_g_mol ? (fillMass / spec.molarMass_g_mol) * 1000 : 0;
              newObj.contents.push({
                speciesId: spec.id,
                phase: spec.defaultPhase,
                mmol,
                mass_g: fillMass,
                originId: id
              });
              expectedExternalMassDelta_g += fillMass;
              if (typeof cmd.value === 'string') {
                newObj.meta.reagentColorHex = cmd.value;
              }
            } else if (type === 'reagent_bottle' && cmd.sampleRole) {
              newObj.meta.sampleRole = cmd.sampleRole;
              if (cmd.sampleRole === 'vinegar_sim') {
                newObj.contents.push({ speciesId: 'VINEGAR_SIM', phase: 'liquid', mmol: 0, mass_g: 120, originId: id });
                expectedExternalMassDelta_g += 120;
              } else if (cmd.sampleRole === 'soap_sim') {
                newObj.contents.push({ speciesId: 'SOAP_SIM', phase: 'liquid', mmol: 0, mass_g: 120, originId: id });
                expectedExternalMassDelta_g += 120;
              } else if (cmd.sampleRole === 'indicator_cabbage') {
                newObj.contents.push({ speciesId: 'RED_CABBAGE_IND', phase: 'liquid', mmol: 0, mass_g: 120, originId: id });
                expectedExternalMassDelta_g += 120;
              }
            }
            if (type === 'hotplate') newObj.meta.isVerifiedHeater = true;
            if (type === 'battery') {
              newObj.meta.voltage_V = 1.5;
              newObj.meta.polarity = 1;
              newObj.meta.batteryInserted = true;
            }
            if (type === 'bulb') newObj.meta.resistance_ohm = 6;
            if (type === 'switch') newObj.meta.switchClosed = false;
            if (type === 'compass') newObj.meta.compassHeading_deg = 0;
            if (type === 'magnet') newObj.meta.magnetActive = false;
            if (type === 'syringe') {
              newObj.meta.pistonVolume_mL = 40;
              newObj.meta.pressure_atm = 1.0;
              newObj.meta.isRigid = false;
              newObj.meta.isSealed = true;
            }
            if (type === 'funnel') newObj.meta.hasFilterPaper = true;
            working.objects.push(newObj);
          }
          // NOTE: Summoning a tool must NOT re-trigger chemical reactions in unrelated vessels!
          working.tick += 1;
          stepPhysicsAndSensors(working, 0);
          return this.commit(beforeSnapshot, working, cmd, beforeSummary, 'SPAWN_OK', `${count}개 도구를 실험대에 놓았습니다.`, warnings, true);
        }

        case 'remove': {
          const target = this.requireObj(working, cmd.id);
          // Unmount any child objects sitting on top of the removed apparatus
          for (const obj of working.objects) {
            if (obj.containerId === target.id) {
              obj.containerId = null;
              obj.pose.position.y = 0.05;
            }
            if (obj.connections.includes(target.id)) {
              obj.connections = obj.connections.filter((cid) => cid !== target.id);
            }
            if (obj.meta.probeTargetId === target.id) {
              obj.meta.probeTargetId = null;
            }
          }
          // Account for any disposed contents in environment so mass conservation holds strictly!
          const discarded_g = getContentsMass_g(target) + (target.meta.outerCondensation_g ?? 0);
          working.environment.spilledMass_g += discarded_g;
          working.objects = working.objects.filter((o) => o.id !== target.id);
          working.tick += 1;
          stepPhysicsAndSensors(working, 0);
          this.pushNotice(working, 'info', 'REMOVE_OK', `${target.label}을(를) 실험대에서 정리(제거)했습니다.`);
          return this.commit(beforeSnapshot, working, cmd, beforeSummary, 'REMOVE_OK', `${target.label} 정리 완료`, warnings, true);
        }

        case 'move': {
          const obj = this.requireObj(working, cmd.id);
          if (!cmd.pose) throw new Error('이동할 좌표(pose)가 필요합니다.');
          obj.pose = cloneState(cmd.pose);
          // Moving an object or camera does NOT re-execute reactions!
          return this.commit(beforeSnapshot, working, cmd, beforeSummary, 'MOVE_OK', `${obj.label} 위치 이동`, warnings, true);
        }

        case 'mount': {
          const child = this.requireObj(working, cmd.id);
          const parent = this.requireObj(working, cmd.containerId ?? cmd.to);
          if (child.id === parent.id) throw new Error('자기 자신 위에 올릴 수 없습니다.');
          // Prevent cycle
          let cursor: LabObject | undefined = parent;
          while (cursor?.containerId) {
            if (cursor.containerId === child.id) throw new Error('순환 배치는 허용되지 않습니다.');
            cursor = working.objects.find((o) => o.id === cursor!.containerId);
          }
          child.containerId = parent.id;
          child.pose.position = {
            x: parent.pose.position.x,
            y: parent.pose.position.y + 0.14,
            z: parent.pose.position.z
          };
          break;
        }

        case 'unmount': {
          const child = this.requireObj(working, cmd.id);
          child.containerId = null;
          if (cmd.pose) child.pose = cloneState(cmd.pose);
          break;
        }

        case 'add_species': {
          const target = this.requireObj(working, cmd.to ?? cmd.id);
          if (!cmd.speciesId || !SPECIES_CATALOG[cmd.speciesId]) {
            throw new Error(`등록되지 않은 물질입니다: ${cmd.speciesId}`);
          }
          const amount = cmd.amount ?? 0;
          if (!Number.isFinite(amount) || amount < 0) throw new Error('투입량은 0 이상의 숫자여야 합니다.');
          const spec = SPECIES_CATALOG[cmd.speciesId];
          let mass_g = 0;
          let mmol = 0;
          if (cmd.unit === 'mmol') {
            if (spec.molarMass_g_mol === null) {
              throw new Error(`${spec.studentNameKo}은(는) 단일 분자식으로 고정할 수 없어 mmol 단위를 사용하지 않습니다.`);
            }
            mmol = amount;
            mass_g = amount * (spec.molarMass_g_mol / 1000);
          } else {
            // g or mL (density fallback 1.0 for aqueous/liquid)
            const density = cmd.unit === 'mL' ? (spec.density_g_mL ?? 1.0) : 1.0;
            mass_g = amount * density;
            mmol = spec.molarMass_g_mol ? (mass_g / spec.molarMass_g_mol) * 1000 : 0;
          }
          if (mass_g > 0) {
            // Check real glass thermal shock when pouring cold liquid into a dry overheated glass vessel (>= 185°C, ΔT >= 150°C)!
            const wasEmpty = getContentsMass_g(target) <= 1.0;
            const targetTempC = kelvinToCelsius(target.temp_K);
            if (wasEmpty && (spec.defaultPhase === 'liquid' || spec.defaultPhase === 'aqueous')) {
              const shock = evaluateGlassThermalShock({
                materialId: getMaterialProfileForAsset(target.type).materialId,
                glassTempC: targetTempC,
                isEmptyGlass: true,
                directFlameContact: false,
                incomingLiquidTempC: 25
              });
              if (shock.status === 'shattered' && shock.reasonKo) {
                const fail = createMistakeRecord('HAZARD_DRY_BOIL_SHOCK', 'A', working.activeTaskId, working.tick, target.id);
                working.mistakes.unshift(fail);
                working.activeFailure = fail;
                this.pushNotice(working, 'blocked', 'HAZARD_DRY_BOIL_SHOCK', shock.reasonKo);
              }
            }
            addOrMergeSpecies(target.contents, {
              speciesId: cmd.speciesId,
              phase: cmd.phase ?? spec.defaultPhase,
              mmol,
              mass_g,
              originId: `add-${working.tick}-${target.id}`
            });
            expectedExternalMassDelta_g += mass_g;
            // Immediately evaluate dissolution / mixture explanation for salt, sugar, sand, or water additions!
            if (['NaCl', 'C12H22O11', 'SiO2', 'H2O'].includes(cmd.speciesId)) {
              resolveDissolutionEquilibrium(target.contents, target.temp_K);
              const diss = describeDissolutionAndMixtureState(target.contents, target.temp_K);
              if (diss.kind !== 'empty' && diss.kind !== 'pure_liquid') {
                this.pushNotice(
                  working,
                  diss.kind === 'solution_saturated' ? 'warning' : 'scientific',
                  'DISSOLUTION_STATE',
                  `${target.label}: ${diss.badgeKo} — ${diss.detailKo}`
                );
              }
            }
          }
          break;
        }

        case 'transfer': {
          const src = this.requireObj(working, cmd.from);
          const dst = this.requireObj(working, cmd.to);
          if (src.id === dst.id) throw new Error('같은 용기로는 옮길 수 없습니다.');
          const reqAmount = cmd.amount ?? 0;
          if (!Number.isFinite(reqAmount) || reqAmount <= 0) throw new Error('옮길 양은 0보다 커야 합니다.');

          const unit = cmd.unit ?? 'mL';
          const reqMass_g = unit === 'drops' ? reqAmount * 0.05 : reqAmount; // ~1 g/mL aqueous approximation
          this.performTransfer(src, dst, reqMass_g, working.environment, warnings);
          break;
        }

        case 'filter': {
          // Filtration: src -> funnel (with filter paper) -> receiver!
          // Insoluble solids (SiO2, GRAVEL, CaCO3, undissolved solid NaCl) stay on filter paper;
          // Liquid water + dissolved aqueous solutes pass 100% into receiver!
          const src = this.requireObj(working, cmd.from);
          const funnel = this.requireObj(working, cmd.id ?? 'funnel-1');
          const receiver = this.requireObj(working, cmd.to ?? funnel.meta.receiverId ?? 'dish-1');
          if (!funnel.meta.hasFilterPaper) {
            throw new Error('거름종이가 깔때기에 장착되어 있지 않습니다.');
          }

          const remainingInSrc: SpeciesEntry[] = [];
          for (const entry of src.contents) {
            if (entry.phase === 'solid') {
              // Retained on filter paper inside funnel!
              addOrMergeSpecies(funnel.contents, { ...entry });
            } else if (entry.phase === 'liquid' || entry.phase === 'aqueous') {
              // Passes through filter paper into receiver!
              addOrMergeSpecies(receiver.contents, { ...entry });
            } else {
              remainingInSrc.push(entry);
            }
          }
          src.contents = remainingInSrc;
          funnel.meta.receiverId = receiver.id;
          this.pushNotice(working, 'scientific', 'FILTER_DONE', `${src.label} 여과 완료: 고체 잔류물은 ${funnel.label}에 남고, 여액은 ${receiver.label}로 통과했습니다.`);
          break;
        }

        case 'evaporate': {
          // Evaporate water from a vessel (e.g. evaporating dish on hotplate), crystallizing dissolved solutes!
          const vessel = this.requireObj(working, cmd.id);
          const fraction = Math.max(0, Math.min(1, Number(cmd.value ?? 1)));
          const waterEntries = vessel.contents.filter((c) => c.speciesId === 'H2O' && c.phase === 'liquid');
          let evapTotal = 0;
          for (const w of waterEntries) {
            const takeMass = w.mass_g * fraction;
            const takeMmol = w.mmol * fraction;
            w.mass_g -= takeMass;
            w.mmol -= takeMmol;
            evapTotal += takeMass;
          }
          working.environment.evaporatedWater_g += evapTotal;
          pruneZeroSpecies(vessel.contents);
          // Update dissolution equilibrium -> remaining aqueous NaCl/sucrose precipitates as solid crystals!
          resolveDissolutionEquilibrium(vessel.contents, vessel.temp_K);
          this.pushNotice(working, 'scientific', 'EVAP_DONE', `${vessel.label}에서 물 ${evapTotal.toFixed(2)} g이 증발했습니다 (환경 수증기 기록에 보존됨).`);
          break;
        }

        case 'dip_dropper': {
          const dropper = this.requireObj(working, cmd.id);
          const source = this.requireObj(working, cmd.from);
          const sourceSpecies = source.contents.find((c) => c.phase === 'liquid')?.speciesId ?? null;
          if (!sourceSpecies) throw new Error(`${source.label}에 채취할 액체가 없습니다.`);

          if (dropper.meta.lastTouchedSample && dropper.meta.lastTouchedSample !== sourceSpecies) {
            const warn = `오염 가능성 경고: 이 스포이트는 이미 다른 시료에 사용되었습니다. 새 스포이트로 교체해 주세요!`;
            dropper.meta.contaminationWarning = warn;
            warnings.push(warn);
            this.pushNotice(working, 'warning', 'CONTAMINATION', warn);
            const rec = createMistakeRecord('ERROR_CONTAMINATION', 'A', working.activeTaskId, working.tick, dropper.id);
            working.mistakes.unshift(rec);
          }

          const take_g = Math.min(cmd.amount ?? 5, getContentsMass_g(source), dropper.capacity_mL - getContentsMass_g(dropper));
          if (take_g > 0) {
            this.performTransfer(source, dropper, take_g, working.environment, warnings);
            dropper.meta.lastTouchedSample = sourceSpecies;
          }
          break;
        }

        case 'apply_dropper': {
          const dropper = this.requireObj(working, cmd.id ?? cmd.from);
          const target = this.requireObj(working, cmd.to);
          const dropCount = Math.max(1, Math.min(40, cmd.amount ?? 5));
          const massToDrop = Math.min(dropCount * 0.2, getContentsMass_g(dropper));
          if (massToDrop <= 1e-9) {
            throw new Error('스포이트가 비어 있습니다. 먼저 시약 병에서 액체를 채취하세요.');
          }
          // Check if dropper was contaminated by another sample
          if (dropper.meta.contaminationWarning) {
            warnings.push(dropper.meta.contaminationWarning);
          }
          this.performTransfer(dropper, target, massToDrop, working.environment, warnings);
          break;
        }

        case 'replace_dropper': {
          const dropper = this.requireObj(working, cmd.id);
          // Dispose residual contents cleanly into spilled/waste tracking for mass conservation?
          // Better: record discarded dropper residue in environment.spilledMass_g so mass stays strictly balanced!
          const discarded_g = getContentsMass_g(dropper);
          working.environment.spilledMass_g += discarded_g;
          dropper.contents = [];
          dropper.meta.lastTouchedSample = null;
          dropper.meta.contaminationWarning = null;
          this.pushNotice(working, 'info', 'DROPPER_REPLACED', `${dropper.label}을(를) 새 스포이트로 교체했습니다.`);
          break;
        }

        case 'add_marble': {
          const target = this.requireObj(working, cmd.to ?? cmd.id);
          target.meta.hasMarbleChip = true;
          const chipMass = 2.0;
          addOrMergeSpecies(target.contents, {
            speciesId: 'CaCO3',
            phase: 'solid',
            mmol: (chipMass / 100.09) * 1000,
            mass_g: chipMass,
            originId: `marble-${working.tick}`
          });
          expectedExternalMassDelta_g += chipMass;
          break;
        }

        case 'connect': {
          const a = this.requireObj(working, cmd.from);
          const b = this.requireObj(working, cmd.to);
          if (a.id === b.id) throw new Error('같은 장치끼리는 연결할 수 없습니다.');
          if (!a.connections.includes(b.id)) a.connections.push(b.id);
          if (!b.connections.includes(a.id)) b.connections.push(a.id);

          // Validate circuit safety IMMEDIATELY before committing (00_README.md!)
          const circuitCheck = evaluateCircuit(working.objects);
          if (!circuitCheck.ok) {
            const failCode =
              circuitCheck.code === 'liquid_contact_blocked' ? 'HAZARD_LIQUID_ELECTRIC' : 'HAZARD_SHORT_CIRCUIT';
            const failure = createMistakeRecord(failCode, 'A', working.activeTaskId, working.tick, b.id, circuitCheck.message);
            this.state.mistakes.unshift(failure);
            this.state.activeFailure = failure;
            this.pushNotice(this.state, 'blocked', circuitCheck.code.toUpperCase(), circuitCheck.message);
            return {
              ok: false,
              code: circuitCheck.code,
              message: circuitCheck.message,
              state: this.getState()
            };
          }
          break;
        }

        case 'disconnect': {
          const a = this.requireObj(working, cmd.from);
          const b = this.requireObj(working, cmd.to);
          a.connections = a.connections.filter((id) => id !== b.id);
          b.connections = b.connections.filter((id) => id !== a.id);
          break;
        }

        case 'set_param': {
          const obj = this.requireObj(working, cmd.id);
          const p = cmd.param ?? '';
          const v = cmd.value;
          if (p === 'netForce_N') {
            obj.meta.netForce_N = Number(v);
            obj.meta.velocity_m_s = 0;
            obj.meta.position_m = 0;
          } else if (p === 'gasTemp_C') {
            // Changing ONLY gas temperature changes ONLY displayed volume (00_README.md test A2!)
            obj.meta.gasTemp_K = celsiusToKelvin(Number(v));
            obj.temp_K = obj.meta.gasTemp_K;
            stepPhysicsAndSensors(working, 0);
            return this.commit(beforeSnapshot, working, cmd, beforeSummary, 'GAS_TEMP_UPDATED', `기체 온도를 ${Number(v).toFixed(1)} ℃로 변경했습니다.`, warnings, true);
          } else if (p === 'temp_C') {
            obj.temp_K = celsiusToKelvin(Number(v));
          } else if (p === 'power_W') {
            if (obj.type === 'hotplate' && !obj.meta.isVerifiedHeater) {
              throw new Error('검증되지 않은 가열 장치는 사용할 수 없습니다.');
            }
            const nextP = Math.max(0, Math.min(500, Number(v)));
            obj.meta.power_W = nextP;
            // Safety failure check: dry-heating an empty glass beaker at high power (>= 200 W)!
            if (nextP >= 200) {
              const mountedEmpty = working.objects.find(
                (child) =>
                  child.containerId === obj.id &&
                  (child.type === 'beaker' || child.type === 'cup' || child.type === 'evaporating_dish') &&
                  getContentsMass_g(child) < 0.5
              );
              if (mountedEmpty) {
                obj.meta.power_W = 0;
                const fail = createMistakeRecord('HAZARD_DRY_BOIL_SHOCK', 'A', working.activeTaskId, working.tick, mountedEmpty.id);
                working.mistakes.unshift(fail);
                working.activeFailure = fail;
                this.pushNotice(working, 'blocked', fail.code, fail.titleKo);
                return this.commit(beforeSnapshot, working, cmd, beforeSummary, fail.code, fail.whyFailedKo, warnings, true);
              }
            }
          } else if (p === 'isSealed') {
            obj.meta.isSealed = Boolean(v);
          } else if (p === 'switchClosed') {
            obj.meta.switchClosed = Boolean(v);
            const circuitCheck = evaluateCircuit(working.objects);
            if (!circuitCheck.ok) {
              const failCode =
                circuitCheck.code === 'liquid_contact_blocked' ? 'HAZARD_LIQUID_ELECTRIC' : 'HAZARD_SHORT_CIRCUIT';
              const failure = createMistakeRecord(failCode, 'A', working.activeTaskId, working.tick, obj.id, circuitCheck.message);
              this.state.mistakes.unshift(failure);
              this.state.activeFailure = failure;
              this.pushNotice(this.state, 'blocked', failCode, failure.titleKo);
              return { ok: false, code: circuitCheck.code, message: circuitCheck.message, state: this.getState() };
            }
          } else if (p === 'polarity') {
            obj.meta.polarity = Number(v) >= 0 ? 1 : -1;
          } else if (p === 'batteryInserted') {
            const ins = Boolean(v);
            obj.meta.batteryInserted = ins;
            obj.meta.voltage_V = ins ? 1.5 : 0;
          } else if (p === 'magnetScan') {
            obj.meta.magnetActive = true;
            const heading = Number(v ?? 135);
            for (const other of working.objects) {
              if (other.type === 'compass') {
                other.meta.compassHeading_deg = heading;
              }
            }
            this.pushNotice(working, 'scientific', 'MAGNET_SCAN', '막대자석을 가까이 가져가자 주변 나침반 바늘과 철가루가 자기장에 반응했습니다!');
          } else if (p === 'probeTargetId') {
            obj.meta.probeTargetId = v ? String(v) : null;
          } else if (p === 'pressure_atm' && obj.type === 'syringe') {
            const targetP = Math.max(0.2, Math.min(5, Number(v)));
            const res = computeGasContainerState(
              obj.meta.pistonVolume_mL ?? 40,
              obj.meta.pressure_atm ?? 1.0,
              obj.temp_K,
              targetP,
              obj.temp_K,
              Boolean(obj.meta.isRigid)
            );
            obj.meta.pistonVolume_mL = res.volume_mL;
            obj.meta.pressure_atm = res.pressure_atm;
          } else if (p === 'isRigid' && obj.type === 'syringe') {
            obj.meta.isRigid = Boolean(v);
          } else if (p === 'stringLength_m') {
            obj.meta.stringLength_m = Math.max(0.1, Math.min(2.0, Number(v)));
          } else if (p === 'stringTension_N') {
            obj.meta.stringTension_N = Math.max(1, Math.min(100, Number(v)));
          } else if (p === 'incidentAngle_deg') {
            obj.meta.incidentAngle_deg = Math.max(-80, Math.min(80, Number(v)));
          } else if (p === 'set_solute_mmol') {
            // Helper for exact C01 setup on a vessel
            const speciesId = cmd.speciesId;
            if (!speciesId || !SPECIES_CATALOG[speciesId] || SPECIES_CATALOG[speciesId].molarMass_g_mol === null) {
              throw new Error('유효한 정량 용질이 필요합니다.');
            }
            const targetMmol = Math.max(0, Number(v));
            const prevMass = obj.contents.filter((c) => c.speciesId === speciesId).reduce((s, c) => s + c.mass_g, 0);
            obj.contents = obj.contents.filter((c) => c.speciesId !== speciesId);
            const newMass = targetMmol * (SPECIES_CATALOG[speciesId].molarMass_g_mol! / 1000);
            if (targetMmol > 0) {
              obj.contents.push({
                speciesId,
                phase: 'aqueous',
                mmol: targetMmol,
                mass_g: newMass,
                originId: `set-${speciesId}`
              });
            }
            expectedExternalMassDelta_g += newMass - prevMass;
          } else {
            throw new Error(`알 수 없는 매개변수입니다: ${p}`);
          }
          break;
        }

        case 'zero_scale': {
          const scale = this.requireObj(working, cmd.id ?? 'scale-1');
          const mounted = working.objects.filter((child) => child.containerId === scale.id);
          const load_g = mounted.reduce((s, child) => s + getRecursiveTotalMass_g(child.id, working.objects), 0);
          scale.meta.tareOffset_g = load_g;
          scale.meta.zeroed = true;
          break;
        }

        case 'swap_mystery_labels': {
          const a = working.objects.find((o) => o.id === 'cup-A');
          const b = working.objects.find((o) => o.id === 'cup-B');
          if (a && b) {
            const tmpPos = cloneState(a.pose.position);
            a.pose.position = cloneState(b.pose.position);
            b.pose.position = tmpPos;
            const tmpCode = a.meta.displayCode;
            a.meta.displayCode = b.meta.displayCode;
            b.meta.displayCode = tmpCode;
            a.label = `관찰 컵 (${a.meta.displayCode})`;
            b.label = `관찰 컵 (${b.meta.displayCode})`;
          }
          break;
        }

        case 'stir': {
          const vessel = this.requireObj(working, cmd.id);
          // Stirring reaches dissolution equilibrium faster without changing equilibrium solubility limit!
          resolveDissolutionEquilibrium(vessel.contents, vessel.temp_K);
          this.pushNotice(working, 'info', 'STIRRED', `${vessel.label}을(를) 저어 용해 평형에 도달했습니다.`);
          break;
        }

        case 'step_physics': {
          const steps = Math.max(1, Math.min(200, Math.round(cmd.amount ?? 1)));
          for (let s = 0; s < steps; s++) {
            working.tick += 1;
            stepPhysicsAndSensors(working, FIXED_DT_S);
            // Sealed container overheating safety check (> 85 °C while sealed!)
            const overheatedSealed = working.objects.find(
              (o) => o.meta.isSealed && kelvinToCelsius(o.temp_K) >= 85
            );
            if (overheatedSealed) {
              // Shut off hotplates & record immediate experiment failure
              working.objects.forEach((o) => {
                if (o.type === 'hotplate') o.meta.power_W = 0;
              });
              const fail = createMistakeRecord('HAZARD_SEALED_OVERHEAT', 'A', working.activeTaskId, working.tick, overheatedSealed.id);
              working.mistakes.unshift(fail);
              working.activeFailure = fail;
              this.pushNotice(working, 'blocked', fail.code, fail.titleKo);
              break;
            }
          }
          return this.commit(beforeSnapshot, working, cmd, beforeSummary, 'STEP_OK', `시뮬레이션 ${steps}틱 진행`, warnings, false);
        }

        default:
          throw new Error(`지원하지 않는 명령입니다: ${cmd.action}`);
      }

      // --- Step 3: Dissolution, C01 Chemical Reaction, Indicator & Marble evaluation ---
      for (const obj of working.objects) {
        if (obj.contents.length === 0) {
          obj.meta.indicatorColor = evaluateIndicatorColor(obj.contents);
          obj.meta.bubblingIntensity = 0;
          continue;
        }

        // Dissolution equilibrium (NaCl, sucrose)
        resolveDissolutionEquilibrium(obj.contents, obj.temp_K);

        // C01 Idealized Open-System Reaction (ONLY C01 auto-reacts; C02-C16 never auto-react!)
        const c01 = applyC01IfPresent(obj.contents, `c01-tick-${working.tick + 1}`);
        if (c01.status === 'reacted') {
          working.environment.escapedGas_g += c01.co2Released_g;
          working.environment.escapedGas_mmol.CO2 = (working.environment.escapedGas_mmol.CO2 ?? 0) + c01.co2Released_mmol;
          obj.meta.lastReactionStatus = c01.message;
          // Route escaped CO2 to any connected open gas collector
          for (const connId of obj.connections) {
            const collector = working.objects.find((o) => o.id === connId && o.type === 'gas_collector');
            if (collector) {
              collector.meta.collectedGas_mmol = (collector.meta.collectedGas_mmol ?? 0) + c01.co2Released_mmol;
            }
          }
          this.pushNotice(working, 'scientific', 'C01_REACTED', c01.message);
        } else if (c01.status === 'out_of_range') {
          warnings.push(c01.message);
          this.pushNotice(working, 'warning', 'C01_RANGE', c01.message);
        }

        // Indicator color evaluation
        obj.meta.indicatorColor = evaluateIndicatorColor(obj.contents);
        // Marble bubbling evaluation (6-1-02)
        obj.meta.bubblingIntensity = evaluateMarbleBubbling(obj.contents, Boolean(obj.meta.hasMarbleChip));
        // Extended qualitative reactions & lab safety hazard check (toxic gas, iodine-starch, limewater, CuSO4)
        const ext = evaluateExtendedReactionsAndHazards(obj.contents, working.environment.escapedGas_g > 0.01);
        obj.meta.chemicalVisual = kelvinToCelsius(obj.temp_K) >= 95 ? 'steam_boil' : ext.chemicalVisual;
        obj.meta.hazardCode = ext.hazardCode;
        if (ext.neutralizationDeltaK > 0) {
          obj.temp_K = Math.min(obj.temp_K + ext.neutralizationDeltaK, celsiusToKelvin(45));
        }
        if (ext.reactionNoteKo) {
          obj.meta.lastReactionStatus = ext.reactionNoteKo;
        }
        if (ext.hazardCode) {
          const fail: MistakeRecord = createMistakeRecord(
            ext.hazardCode,
            'A',
            working.activeTaskId,
            working.tick + 1,
            obj.id
          );
          working.mistakes.unshift(fail);
          working.activeFailure = fail;
          this.pushNotice(working, 'blocked', fail.code, fail.titleKo);
        }
      }

      // --- Step 4 & 5: Thermal, force, and sensor refresh ---
      working.tick += 1;
      stepPhysicsAndSensors(working, FIXED_DT_S);

      // --- Step 6: Strict Mass Conservation Check (rollback if violated!) ---
      const afterMass_g = getSystemContentsMass_g(working.objects, working.environment);
      const massDiscrepancy_g = Math.abs(afterMass_g - (beforeMass_g + expectedExternalMassDelta_g));
      if (massDiscrepancy_g > 1e-6) {
        throw new Error(
          `질량 보존 검사 실패 (오차 ${massDiscrepancy_g.toExponential(3)} g). 안전을 위해 이번 틱을 전체 취소했습니다.`
        );
      }

      // --- Step 7: Atomic Commit ---
      return this.commit(beforeSnapshot, working, cmd, beforeSummary, 'OK', '명령을 실행했습니다.', warnings, true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      // Full rollback: this.state remains untouched!
      return {
        ok: false,
        code: 'ROLLED_BACK',
        message: msg,
        state: this.getState()
      };
    }
  }

  /**
   * Transfers material from src -> dst:
   * - If immiscible layers exist (e.g. OIL on top of water): pouring transfers TOP layer first;
   *   if src is a separatory funnel with bottom valve open, drains BOTTOM layer first!
   * - If homogeneous solution: splits every soluble/liquid component strictly proportionally!
   * - Overflow above dst.capacity_mL is recorded in environment.spilledMass_g (mass conserved!).
   */
  private performTransfer(
    src: LabObject,
    dst: LabObject,
    reqMass_g: number,
    env: RoomState['environment'],
    warnings: string[]
  ): void {
    const hasTopImmiscible = src.contents.some((c) => c.phase === 'immiscible' && c.mass_g > 1e-9);
    const hasWaterLayer = src.contents.some((c) => (c.phase === 'liquid' || c.phase === 'aqueous') && c.mass_g > 1e-9);

    const dstFree_g = Math.max(0, dst.capacity_mL - getContentsMass_g(dst));
    let movedTotal = 0;

    const pushToDstOrSpill = (entry: SpeciesEntry, takeMass: number, takeMmol: number) => {
      entry.mass_g -= takeMass;
      entry.mmol -= takeMmol;
      const roomLeft = Math.max(0, dstFree_g - movedTotal);
      const intoDst = Math.min(takeMass, roomLeft);
      const spilled = takeMass - intoDst;
      if (intoDst > 1e-12) {
        const frac = intoDst / takeMass;
        addOrMergeSpecies(dst.contents, {
          speciesId: entry.speciesId,
          phase: entry.phase,
          mass_g: intoDst,
          mmol: takeMmol * frac,
          originId: entry.originId
        });
        movedTotal += intoDst;
      }
      if (spilled > 1e-12) {
        env.spilledMass_g += spilled;
        warnings.push(`${dst.label} 용량을 초과해 ${spilled.toFixed(2)} g이 실험대로 흘렀습니다.`);
      }
    };

    if (hasTopImmiscible && hasWaterLayer) {
      // Layered transfer: funnel bottom valve drains aqueous/liquid bottom first; regular pouring pours top oil first!
      const drainBottomFirst = src.type === 'funnel' && Boolean(src.meta.valveOpen);
      const primary = src.contents.filter((c) =>
        drainBottomFirst ? c.phase === 'liquid' || c.phase === 'aqueous' : c.phase === 'immiscible'
      );
      const secondary = src.contents.filter((c) =>
        drainBottomFirst ? c.phase === 'immiscible' : c.phase === 'liquid' || c.phase === 'aqueous'
      );

      let rem = reqMass_g;
      for (const group of [primary, secondary]) {
        if (rem <= 1e-12) break;
        const groupMass = group.reduce((s, c) => s + c.mass_g, 0);
        if (groupMass <= 1e-12) continue;
        const takeGroup = Math.min(rem, groupMass);
        const ratio = takeGroup / groupMass;
        for (const e of group) {
          pushToDstOrSpill(e, e.mass_g * ratio, e.mmol * ratio);
        }
        rem -= takeGroup;
      }
    } else {
      // Homogeneous liquid/aqueous transfer (proportional split; insoluble solids stay behind unless solid-only)
      const mobile = src.contents.filter((c) => c.phase === 'liquid' || c.phase === 'aqueous' || c.phase === 'immiscible');
      const pool = mobile.length > 0 ? mobile : src.contents;
      const poolMass = pool.reduce((s, c) => s + c.mass_g, 0);
      if (poolMass <= 1e-12) {
        throw new Error(`${src.label}에 옮길 수 있는 물질이 없습니다.`);
      }
      const takeTotal = Math.min(reqMass_g, poolMass);
      const ratio = takeTotal / poolMass;
      for (const e of pool) {
        pushToDstOrSpill(e, e.mass_g * ratio, e.mmol * ratio);
      }
    }

    pruneZeroSpecies(src.contents);
  }

  private requireObj(state: RoomState, id?: string | null): LabObject {
    if (!id) throw new Error('대상 물체 ID가 지정되지 않았습니다.');
    const found = state.objects.find((o) => o.id === id);
    if (!found) throw new Error(`물체를 찾을 수 없습니다: ${id}`);
    return found;
  }

  private pushNotice(state: RoomState, severity: 'info' | 'warning' | 'blocked' | 'scientific', code: string, message: string): void {
    state.statusLog.unshift({
      id: `n-${state.tick}-${state.statusLog.length + 1}`,
      tick: state.tick,
      severity,
      code,
      message
    });
    if (state.statusLog.length > 40) state.statusLog.length = 40;
  }

  private summarizeStateBrief(state: RoomState): string {
    const mass = getSystemContentsMass_g(state.objects, state.environment);
    return `tick=${state.tick}, objs=${state.objects.length}, sysMass=${mass.toFixed(4)}g, CO2=${state.environment.escapedGas_g.toFixed(4)}g, evap=${state.environment.evaporatedWater_g.toFixed(2)}g`;
  }

  private captureSnapshot(state: RoomState): ObservationSnapshot {
    return {
      tick: state.tick,
      timestampIso: new Date().toISOString(),
      objectSummaries: state.objects.map((o) => ({
        id: o.id,
        label: o.label,
        type: o.type,
        containerId: o.containerId,
        totalMass_g: Number(getRecursiveTotalMass_g(o.id, state.objects).toFixed(4)),
        contentsMass_g: Number(getContentsMass_g(o).toFixed(4)),
        temp_C: Number(kelvinToCelsius(o.temp_K).toFixed(2)),
        indicatorColor: o.meta.indicatorColor,
        accel_m_s2: o.meta.accel_m_s2 !== undefined ? Number(o.meta.accel_m_s2.toFixed(3)) : undefined,
        collectedGasVolume_mL:
          o.meta.collectedGasVolume_mL !== undefined ? Number(o.meta.collectedGasVolume_mL.toFixed(2)) : undefined,
        speciesSummary:
          o.contents.length === 0
            ? '비어 있음'
            : o.contents
                .map((c) => `${SPECIES_CATALOG[c.speciesId]?.studentNameKo ?? c.speciesId} ${c.mass_g.toFixed(2)}g`)
                .join(', ')
      })),
      environment: cloneState(state.environment)
    };
  }

  private commit(
    beforeSnapshot: RoomState,
    working: RoomState,
    cmd: Command,
    beforeSummary: string,
    code: string,
    message: string,
    warnings: string[],
    recordUndo: boolean
  ): ExecuteResult {
    this.seqCounter += 1;
    working.history.push({
      seq: this.seqCounter,
      branchId: working.branchId,
      tick: working.tick,
      timestampIso: new Date().toISOString(),
      command: cloneState(cmd),
      ok: true,
      beforeSummary,
      afterSummary: this.summarizeStateBrief(working)
    });
    if (recordUndo) {
      this.undoStack.push(beforeSnapshot);
      if (this.undoStack.length > 50) this.undoStack.shift();
    }
    this.state = working;
    return { ok: true, code, message, state: this.getState(), warnings };
  }
}
