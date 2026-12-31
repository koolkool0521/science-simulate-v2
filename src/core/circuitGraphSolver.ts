/**
 * Real Modified Nodal Analysis (MNA / Norton Conductance) Electrical Circuit Graph Solver.
 * Supports arbitrary drag-and-drop placement & terminal-to-terminal wiring of:
 *   - Batteries (1.5V AA with strictly separated + red and - blue binding posts!)
 *   - Light bulbs (10 Ohm, separated A/B terminals, brightness % scales with exact branch power)
 *   - DC Motors (8 Ohm, separated +/- terminals, RPM & CW/CCW spin polarity reversal!)
 *   - Resistors (5/10/20/50 Ohm, separated A/B terminals)
 *   - Knife Switches (open = infinite Ohm, closed = 0.05 Ohm)
 *
 * Also provides elementary-science misconception diagnostics:
 *   - Direct short circuit across battery + and -
 *   - Single-terminal battery connection (open circuit)
 *   - Both wires attached to the SAME bulb terminal (bypassed bulb)
 *   - Opposing batteries cancelling each other's voltage
 */

export type CircuitCompType = 'battery' | 'bulb' | 'motor' | 'resistor' | 'switch';
export type TerminalId = 'pos' | 'neg';

export interface CircuitBoardComponent {
  id: string;
  type: CircuitCompType;
  labelKo: string;
  x: number; // normalized board coordinate 0.08 .. 0.92
  y: number; // normalized board coordinate 0.12 .. 0.88
  rotationDeg: 0 | 90 | 180 | 270;
  resistorOhm?: 5 | 10 | 20 | 50;
  switchClosed?: boolean;
}

export interface CircuitWireEdge {
  id: string;
  fromCompId: string;
  fromTerm: TerminalId;
  toCompId: string;
  toTerm: TerminalId;
  colorHex: string;
}

export interface CircuitBoardState {
  components: CircuitBoardComponent[];
  wires: CircuitWireEdge[];
}

export interface ComponentRuntimeMetrics {
  compId: string;
  voltageDrop_V: number; // V(pos) - V(neg)
  current_A: number; // positive when flowing pos -> neg inside load (or neg -> pos inside supplying battery)
  power_W: number;
  brightness_pct: number; // 0..150 for bulbs
  motorRpm: number; // 0..750 for motors
  motorDir: 1 | -1;
  isShorted: boolean;
  isSingleTerminalOnly: boolean;
}

export interface CircuitGraphSolution {
  compMetrics: Record<string, ComponentRuntimeMetrics>;
  wireCurrents: Record<string, { active: boolean; current_A: number; forward: boolean }>;
  totalBatteryCurrent_A: number;
  maxBulbBrightness_pct: number;
  maxMotorRpm: number;
  activeWireCount: number;
  isShortCircuit: boolean;
  hasLitBulb: boolean;
  hasSpinningMotor: boolean;
  misconceptionKo: string | null;
  statusKo: string;
  lessonKo: string;
}

const CELL_EMF_V = 1.5;
const CELL_R_INT = 0.3;
const BULB_R_OHM = 10.0;
const MOTOR_R_OHM = 8.0;
const SWITCH_CLOSED_R = 0.05;

/**
 * Returns the separated physical position of a component's '+' ('pos') or '-' ('neg') binding post
 * in normalized board coordinates [0..1] x [0..1].
 */
export function getTerminalBoardPos(
  comp: CircuitBoardComponent,
  term: TerminalId
): { x: number; y: number } {
  const halfSpan = comp.type === 'battery' ? 0.068 : 0.058;
  const rad = (comp.rotationDeg * Math.PI) / 180;
  // Local +X = 'pos' (+ red terminal), Local -X = 'neg' (- blue terminal)
  const sign = term === 'pos' ? 1 : -1;
  return {
    x: comp.x + Math.cos(rad) * halfSpan * sign,
    y: comp.y + Math.sin(rad) * halfSpan * sign
  };
}

/**
 * Gaussian elimination with partial pivoting for linear system A * x = b.
 */
function solveLinearSystem(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const v = Math.abs(M[r][col]);
      if (v > maxVal) {
        maxVal = v;
        pivotRow = r;
      }
    }
    if (maxVal < 1e-12) continue;
    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }
    const pivot = M[col][col];
    for (let r = col + 1; r < n; r++) {
      const factor = M[r][col] / pivot;
      if (Math.abs(factor) < 1e-15) continue;
      for (let c = col; c <= n; c++) {
        M[r][c] -= factor * M[col][c];
      }
    }
  }

  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    if (Math.abs(M[r][r]) < 1e-12) {
      x[r] = 0;
      continue;
    }
    let sum = M[r][n];
    for (let c = r + 1; c < n; c++) {
      sum -= M[r][c] * x[c];
    }
    x[r] = sum / M[r][r];
  }
  return x;
}

export function solveCircuitGraph(board: CircuitBoardState): CircuitGraphSolution {
  const comps = board.components;
  const wires = board.wires;

  // 1. Build terminal keys and Union-Find over wire edges
  const termKeys: string[] = [];
  const keyToIdx = new Map<string, number>();
  for (const c of comps) {
    for (const t of ['pos', 'neg'] as const) {
      const k = `${c.id}:${t}`;
      keyToIdx.set(k, termKeys.length);
      termKeys.push(k);
    }
  }

  const parent = termKeys.map((_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  const union = (a: number, b: number): void => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };

  // Track degree of each terminal for misconception checks
  const termWireCount = new Map<string, number>();
  for (const w of wires) {
    const ka = `${w.fromCompId}:${w.fromTerm}`;
    const kb = `${w.toCompId}:${w.toTerm}`;
    const ia = keyToIdx.get(ka);
    const ib = keyToIdx.get(kb);
    if (ia !== undefined && ib !== undefined && ia !== ib) {
      union(ia, ib);
      termWireCount.set(ka, (termWireCount.get(ka) ?? 0) + 1);
      termWireCount.set(kb, (termWireCount.get(kb) ?? 0) + 1);
    }
  }

  // Assign compact node IDs 0 .. nodeCount-1
  const rootToNode = new Map<number, number>();
  const getNode = (compId: string, term: TerminalId): number => {
    const idx = keyToIdx.get(`${compId}:${term}`);
    if (idx === undefined) return -1;
    const r = find(idx);
    let nid = rootToNode.get(r);
    if (nid === undefined) {
      nid = rootToNode.size;
      rootToNode.set(r, nid);
    }
    return nid;
  };
  for (const c of comps) {
    getNode(c.id, 'pos');
    getNode(c.id, 'neg');
  }
  const N = rootToNode.size;

  // 2. Assemble Nodal Conductance Matrix G * v = I using Norton-equivalent AA batteries (1.5V, 0.3 Ohm internal R)
  const G: number[][] = Array.from({ length: N }, () => new Array<number>(N).fill(0));
  const rhs = new Array<number>(N).fill(0);

  // Tiny grounding leakage conductance per node ensures floating sub-islands never create singular matrices
  for (let i = 0; i < N; i++) {
    G[i][i] += 1e-6;
  }

  const stampConductance = (nA: number, nB: number, gVal: number) => {
    if (nA < 0 || nB < 0 || nA === nB) return;
    G[nA][nA] += gVal;
    G[nB][nB] += gVal;
    G[nA][nB] -= gVal;
    G[nB][nA] -= gVal;
  };

  let directWireShort = false;
  for (const c of comps) {
    const nPos = getNode(c.id, 'pos');
    const nNeg = getNode(c.id, 'neg');
    if (c.type === 'battery') {
      if (nPos === nNeg) {
        directWireShort = true;
      } else {
        const gInt = 1 / CELL_R_INT;
        stampConductance(nPos, nNeg, gInt);
        // Norton current flows into + terminal (nPos) and out of - terminal (nNeg)
        const iNorton = CELL_EMF_V / CELL_R_INT;
        rhs[nPos] += iNorton;
        rhs[nNeg] -= iNorton;
      }
    } else if (c.type === 'bulb') {
      stampConductance(nPos, nNeg, 1 / BULB_R_OHM);
    } else if (c.type === 'motor') {
      stampConductance(nPos, nNeg, 1 / MOTOR_R_OHM);
    } else if (c.type === 'resistor') {
      stampConductance(nPos, nNeg, 1 / (c.resistorOhm ?? 10));
    } else if (c.type === 'switch') {
      if (c.switchClosed !== false) {
        stampConductance(nPos, nNeg, 1 / SWITCH_CLOSED_R);
      }
    }
  }

  const nodeVoltages = N > 0 ? solveLinearSystem(G, rhs) : [];

  // 3. Extract exact branch voltages, currents, bulb brightness & motor RPM!
  const compMetrics: Record<string, ComponentRuntimeMetrics> = {};
  let totalBatteryCurrent_A = 0;
  let maxBulbBrightness_pct = 0;
  let maxMotorRpm = 0;
  let isShortCircuit = directWireShort;
  let hasLitBulb = false;
  let hasSpinningMotor = false;
  let singleTermBattery = false;
  let singleTermBulb = false;
  let hasOpenSwitch = false;
  let batteryCount = 0;
  let batteryConnectedCount = 0;

  for (const c of comps) {
    const nPos = getNode(c.id, 'pos');
    const nNeg = getNode(c.id, 'neg');
    const vPos = nPos >= 0 ? nodeVoltages[nPos] : 0;
    const vNeg = nNeg >= 0 ? nodeVoltages[nNeg] : 0;
    const vDrop = vPos - vNeg;

    const posWires = termWireCount.get(`${c.id}:pos`) ?? 0;
    const negWires = termWireCount.get(`${c.id}:neg`) ?? 0;
    const onlyOneTerm = (posWires > 0 && negWires === 0) || (negWires > 0 && posWires === 0);

    let current_A = 0;
    let power_W = 0;
    let brightness_pct = 0;
    let motorRpm = 0;
    let motorDir: 1 | -1 = 1;
    let compShorted = false;

    if (c.type === 'battery') {
      batteryCount += 1;
      if (posWires > 0 && negWires > 0) batteryConnectedCount += 1;
      if (onlyOneTerm) singleTermBattery = true;
      if (nPos === nNeg) {
        current_A = CELL_EMF_V / CELL_R_INT;
        compShorted = true;
        isShortCircuit = true;
      } else {
        // Supplying current leaving + terminal: I = (E - (Vpos - Vneg)) / R_int
        current_A = (CELL_EMF_V - vDrop) / CELL_R_INT;
        if (Math.abs(current_A) > 2.3) {
          compShorted = true;
          isShortCircuit = true;
        }
      }
      power_W = Math.max(0, current_A * vDrop);
      totalBatteryCurrent_A += Math.max(0, current_A);
    } else if (c.type === 'bulb') {
      if (onlyOneTerm || (posWires > 0 && nPos === nNeg)) singleTermBulb = true;
      current_A = vDrop / BULB_R_OHM;
      power_W = Math.abs(vDrop * current_A);
      // Calibrated for elementary bulb brightness:
      // 1 cell (1.5V -> 0.21W) ≈ 36%, 2 series (3.0V -> 0.80W) ≈ 86%, 3 series (4.5V -> 1.75W) ≈ 138%
      const absV = Math.abs(vDrop);
      brightness_pct = absV < 0.12 ? 0 : Math.min(150, Math.round(Math.pow(absV / 3.2, 1.35) * 100));
      if (brightness_pct > 5) hasLitBulb = true;
      maxBulbBrightness_pct = Math.max(maxBulbBrightness_pct, brightness_pct);
    } else if (c.type === 'motor') {
      current_A = vDrop / MOTOR_R_OHM;
      power_W = Math.abs(vDrop * current_A);
      motorDir = current_A >= 0 ? 1 : -1;
      motorRpm = Math.abs(current_A) < 0.025 ? 0 : Math.min(760, Math.round(Math.abs(current_A) * 1650));
      if (motorRpm > 10) hasSpinningMotor = true;
      maxMotorRpm = Math.max(maxMotorRpm, motorRpm);
    } else if (c.type === 'resistor') {
      const r = c.resistorOhm ?? 10;
      current_A = vDrop / r;
      power_W = Math.abs(vDrop * current_A);
    } else if (c.type === 'switch') {
      if (c.switchClosed === false) {
        hasOpenSwitch = true;
        current_A = 0;
      } else {
        current_A = vDrop / SWITCH_CLOSED_R;
      }
    }

    compMetrics[c.id] = {
      compId: c.id,
      voltageDrop_V: Number(vDrop.toFixed(2)),
      current_A: Number(current_A.toFixed(3)),
      power_W: Number(power_W.toFixed(3)),
      brightness_pct,
      motorRpm,
      motorDir,
      isShorted: compShorted,
      isSingleTerminalOnly: onlyOneTerm
    };
  }

  // 4. Mark active wires (wires connected to an electrical node carrying active circuit current!)
  const activeNodes = new Set<number>();
  let referenceCurrent = 0;
  for (const c of comps) {
    const m = compMetrics[c.id];
    if (Math.abs(m.current_A) > 0.02) {
      activeNodes.add(getNode(c.id, 'pos'));
      activeNodes.add(getNode(c.id, 'neg'));
      referenceCurrent = Math.max(referenceCurrent, Math.abs(m.current_A));
    }
  }
  const wireCurrents: Record<string, { active: boolean; current_A: number; forward: boolean }> = {};
  let activeWireCount = 0;
  for (const w of wires) {
    const nA = getNode(w.fromCompId, w.fromTerm);
    const active = activeNodes.has(nA) && (hasLitBulb || hasSpinningMotor || isShortCircuit || referenceCurrent > 0.02);
    if (active) activeWireCount += 1;
    // Direction hint: current exits battery '+' terminal toward lower potential
    const fromComp = comps.find((c) => c.id === w.fromCompId);
    const forward = fromComp?.type === 'battery' ? w.fromTerm === 'pos' : true;
    wireCurrents[w.id] = {
      active,
      current_A: active ? Number(referenceCurrent.toFixed(2)) : 0,
      forward
    };
  }

  // 5. Clear elementary-science misconception detection & coaching!
  let misconceptionKo: string | null = null;
  let statusKo = '부품을 보드 위로 드래그하고 (+), (−) 단자끼리 전선으로 연결해 보세요!';
  let lessonKo = '건전지의 (+)극(빨강)과 (−)극(파랑)이 서로 다른 단자로 이어져 닫힌 회로를 만들어야 불이 켜집니다.';

  const opposingBatteries =
    batteryCount >= 2 &&
    batteryConnectedCount >= 2 &&
    !hasLitBulb &&
    !hasSpinningMotor &&
    !hasOpenSwitch &&
    !isShortCircuit &&
    wires.length >= 2 &&
    totalBatteryCurrent_A < 0.02;

  if (isShortCircuit) {
    misconceptionKo = '⚠️ 합선(단락) 위험! 전지의 (+)극과 (−)극이 전구·저항 없이 바로 연결되어 과전류가 흐릅니다!';
    statusKo = '⚠️ 합선 경고! 전선 사이에 전구·모터·저항을 꼭 연결하세요.';
    lessonKo = '전지의 (+)극과 (−)극을 전선만으로 직접 이으면 건전지가 뜨거워지고 위험합니다.';
  } else if (singleTermBattery) {
    misconceptionKo = '💡 오개념 주의: 전지의 (+)극과 (−)극 중 한쪽 극만 연결되어 있어요! 두 극 모두 분리해 연결해야 합니다.';
    statusKo = '회로가 열려 있어 전류가 흐르지 않습니다 (한쪽 극 미연결).';
    lessonKo = '전류는 전지 (+)극에서 출발해 부품을 지나 반드시 (−)극으로 돌아와야 흐릅니다.';
  } else if (singleTermBulb) {
    misconceptionKo = '💡 오개념 주의: 전구의 같은 단자에만 연결되거나 한쪽 단자가 비어 있어요! 양쪽 단자에 각각 연결하세요.';
    statusKo = '전구 양쪽 단자가 분리 연결되지 않아 불이 켜지지 않았습니다.';
    lessonKo = '꼬마전구도 꼭지쇠와 옆면 두 단자가 분리되어 있어 양쪽에 각각 전선을 연결해야 합니다.';
  } else if (opposingBatteries) {
    misconceptionKo = '🔋 오개념 발견: 건전지 2개의 같은 극(+와 +, 또는 −와 −)이 서로 마주 연결되어 전압이 0V로 상쇄되었습니다!';
    statusKo = '전압 상쇄 (0V): 건전지를 (+ → − → + → −) 직렬로 연결해 보세요.';
    lessonKo = '건전지를 직렬 연결할 때는 앞 건전지의 (+)극과 다음 건전지의 (−)극을 이어야 전압이 더해집니다.';
  } else if (hasOpenSwitch && !hasLitBulb && !hasSpinningMotor) {
    statusKo = '🔘 스위치가 열려(OFF) 회로가 끊어져 있습니다. 스위치를 클릭해 닫아 보세요!';
    lessonKo = '스위치를 닫아야 끊어진 길이 이어져 닫힌 회로가 됩니다.';
  } else if (hasLitBulb || hasSpinningMotor) {
    const parts: string[] = [];
    if (hasLitBulb) parts.push(`💡 전구 최대 밝기 ${maxBulbBrightness_pct}%`);
    if (hasSpinningMotor) parts.push(`⚙️ 모터 ${maxMotorRpm} RPM`);
    statusKo = `✨ 닫힌 회로 완성! ${parts.join(' · ')} (총 전류 ${totalBatteryCurrent_A.toFixed(2)} A)`;
    lessonKo =
      maxBulbBrightness_pct >= 110
        ? '건전지를 직렬로 연결해 전압이 높아졌어요! 전구가 훨씬 밝고 모터도 빨라집니다.'
        : '전지의 (+)극에서 출발한 전류가 부품을 지나 (−)극으로 안전하게 순환하고 있습니다!';
  } else if (comps.length > 0 && wires.length === 0) {
    statusKo = '단자 점(빨강 + / 파랑 −)을 드래그해서 다른 부품의 단자에 연결해 보세요!';
  }

  return {
    compMetrics,
    wireCurrents,
    totalBatteryCurrent_A: Number(totalBatteryCurrent_A.toFixed(2)),
    maxBulbBrightness_pct,
    maxMotorRpm,
    activeWireCount,
    isShortCircuit,
    hasLitBulb,
    hasSpinningMotor,
    misconceptionKo,
    statusKo,
    lessonKo
  };
}

export type CircuitBoardPresetId =
  | 'basic_series'
  | 'two_batteries_series'
  | 'two_batteries_parallel'
  | 'motor_resistor'
  | 'empty';

export function createPresetCircuitBoard(preset: CircuitBoardPresetId): CircuitBoardState {
  if (preset === 'empty') {
    return { components: [], wires: [] };
  }
  if (preset === 'two_batteries_series') {
    return {
      components: [
        { id: 'bat-1', type: 'battery', labelKo: '전지 1 (1.5V)', x: 0.24, y: 0.72, rotationDeg: 0 },
        { id: 'bat-2', type: 'battery', labelKo: '전지 2 (1.5V)', x: 0.48, y: 0.72, rotationDeg: 0 },
        { id: 'sw-1', type: 'switch', labelKo: '스위치', x: 0.76, y: 0.72, rotationDeg: 0, switchClosed: true },
        { id: 'bulb-1', type: 'bulb', labelKo: '꼬마전구', x: 0.34, y: 0.28, rotationDeg: 0 },
        { id: 'mot-1', type: 'motor', labelKo: '모터', x: 0.68, y: 0.28, rotationDeg: 0 }
      ],
      wires: [
        { id: 'w-1', fromCompId: 'bat-1', fromTerm: 'pos', toCompId: 'bat-2', toTerm: 'neg', colorHex: '#f59e0b' },
        { id: 'w-2', fromCompId: 'bat-2', fromTerm: 'pos', toCompId: 'sw-1', toTerm: 'neg', colorHex: '#ef4444' },
        { id: 'w-3', fromCompId: 'sw-1', fromTerm: 'pos', toCompId: 'mot-1', toTerm: 'pos', colorHex: '#ef4444' },
        { id: 'w-4', fromCompId: 'mot-1', fromTerm: 'neg', toCompId: 'bulb-1', toTerm: 'pos', colorHex: '#38bdf8' },
        { id: 'w-5', fromCompId: 'bulb-1', fromTerm: 'neg', toCompId: 'bat-1', toTerm: 'neg', colorHex: '#1e293b' }
      ]
    };
  }
  if (preset === 'two_batteries_parallel') {
    return {
      components: [
        { id: 'bat-1', type: 'battery', labelKo: '전지 1 (1.5V)', x: 0.26, y: 0.64, rotationDeg: 0 },
        { id: 'bat-2', type: 'battery', labelKo: '전지 2 (1.5V)', x: 0.26, y: 0.82, rotationDeg: 0 },
        { id: 'bulb-1', type: 'bulb', labelKo: '꼬마전구', x: 0.66, y: 0.30, rotationDeg: 0 },
        { id: 'sw-1', type: 'switch', labelKo: '스위치', x: 0.66, y: 0.72, rotationDeg: 0, switchClosed: true }
      ],
      wires: [
        { id: 'w-1', fromCompId: 'bat-1', fromTerm: 'pos', toCompId: 'bat-2', toTerm: 'pos', colorHex: '#ef4444' },
        { id: 'w-2', fromCompId: 'bat-1', fromTerm: 'neg', toCompId: 'bat-2', toTerm: 'neg', colorHex: '#1e293b' },
        { id: 'w-3', fromCompId: 'bat-1', fromTerm: 'pos', toCompId: 'sw-1', toTerm: 'neg', colorHex: '#ef4444' },
        { id: 'w-4', fromCompId: 'sw-1', fromTerm: 'pos', toCompId: 'bulb-1', toTerm: 'pos', colorHex: '#ef4444' },
        { id: 'w-5', fromCompId: 'bulb-1', fromTerm: 'neg', toCompId: 'bat-1', toTerm: 'neg', colorHex: '#1e293b' }
      ]
    };
  }
  if (preset === 'motor_resistor') {
    return {
      components: [
        { id: 'bat-1', type: 'battery', labelKo: '전지 1 (1.5V)', x: 0.24, y: 0.74, rotationDeg: 0 },
        { id: 'bat-2', type: 'battery', labelKo: '전지 2 (1.5V)', x: 0.50, y: 0.74, rotationDeg: 0 },
        { id: 'res-1', type: 'resistor', labelKo: '저항 10Ω', x: 0.78, y: 0.54, rotationDeg: 90, resistorOhm: 10 },
        { id: 'bulb-1', type: 'bulb', labelKo: '꼬마전구', x: 0.54, y: 0.26, rotationDeg: 0 },
        { id: 'mot-1', type: 'motor', labelKo: '모터', x: 0.26, y: 0.26, rotationDeg: 0 }
      ],
      wires: [
        { id: 'w-1', fromCompId: 'bat-1', fromTerm: 'pos', toCompId: 'bat-2', toTerm: 'neg', colorHex: '#f59e0b' },
        { id: 'w-2', fromCompId: 'bat-2', fromTerm: 'pos', toCompId: 'res-1', toTerm: 'pos', colorHex: '#ef4444' },
        { id: 'w-3', fromCompId: 'res-1', fromTerm: 'neg', toCompId: 'bulb-1', toTerm: 'pos', colorHex: '#ef4444' },
        { id: 'w-4', fromCompId: 'bulb-1', fromTerm: 'neg', toCompId: 'mot-1', toTerm: 'pos', colorHex: '#38bdf8' },
        { id: 'w-5', fromCompId: 'mot-1', fromTerm: 'neg', toCompId: 'bat-1', toTerm: 'neg', colorHex: '#1e293b' }
      ]
    };
  }
  // Default 'basic_series': 1 Battery (+,- separated) + Switch + Light Bulb + Motor
  return {
    components: [
      { id: 'bat-1', type: 'battery', labelKo: '전지 1 (1.5V)', x: 0.26, y: 0.74, rotationDeg: 0 },
      { id: 'sw-1', type: 'switch', labelKo: '스위치', x: 0.68, y: 0.74, rotationDeg: 0, switchClosed: true },
      { id: 'bulb-1', type: 'bulb', labelKo: '꼬마전구', x: 0.32, y: 0.28, rotationDeg: 0 },
      { id: 'mot-1', type: 'motor', labelKo: '모터', x: 0.68, y: 0.28, rotationDeg: 0 }
    ],
    wires: [
      { id: 'w-1', fromCompId: 'bat-1', fromTerm: 'pos', toCompId: 'sw-1', toTerm: 'neg', colorHex: '#ef4444' },
      { id: 'w-2', fromCompId: 'sw-1', fromTerm: 'pos', toCompId: 'mot-1', toTerm: 'pos', colorHex: '#ef4444' },
      { id: 'w-3', fromCompId: 'mot-1', fromTerm: 'neg', toCompId: 'bulb-1', toTerm: 'pos', colorHex: '#38bdf8' },
      { id: 'w-4', fromCompId: 'bulb-1', fromTerm: 'neg', toCompId: 'bat-1', toTerm: 'neg', colorHex: '#1e293b' }
    ]
  };
}
