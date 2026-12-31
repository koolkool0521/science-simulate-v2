import {
  type CircuitBoardComponent,
  type CircuitBoardState,
  type CircuitCompType,
  type CircuitWireEdge,
  getTerminalBoardPos,
  type TerminalId
} from './circuitGraphSolver.ts';

export type SketchBrushHint = 'auto' | 'wire' | 'battery' | 'bulb' | 'motor' | 'resistor' | 'switch';

export interface SketchPoint {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
}

export interface SketchStroke {
  points: SketchPoint[];
  hint: SketchBrushHint;
  colorHex?: string;
}

export interface SketchRecognitionReport {
  board: CircuitBoardState;
  recognizedCounts: Record<CircuitCompType, number>;
  wireCount: number;
  summaryKo: string;
}

function strokeMetrics(pts: SketchPoint[]) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let length = 0;

  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
    if (i > 0) {
      length += Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y);
    }
  }
  const w = Math.max(0.0001, maxX - minX);
  const h = Math.max(0.0001, maxY - minY);
  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const start = pts[0];
  const end = pts[pts.length - 1];
  const endDist = Math.hypot(end.x - start.x, end.y - start.y);

  // Count sharp direction reversals (zigzag detector for resistors!)
  let sharpTurns = 0;
  let prevDx = 0;
  let prevDy = 0;
  let hasPrev = false;
  let lastPt = pts[0];
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i].x - lastPt.x;
    const dy = pts[i].y - lastPt.y;
    const seg = Math.hypot(dx, dy);
    if (seg < 0.015) continue;
    const ndx = dx / seg;
    const ndy = dy / seg;
    if (hasPrev) {
      const dot = ndx * prevDx + ndy * prevDy;
      if (dot < 0.35) sharpTurns += 1;
    }
    prevDx = ndx;
    prevDy = ndy;
    hasPrev = true;
    lastPt = pts[i];
  }

  return { minX, maxX, minY, maxY, w, h, cx, cy, length, endDist, sharpTurns, start, end };
}

/**
 * Geometric Hand-Drawn Circuit Sketch Recognizer:
 * Converts freehand or symbol-brush strokes drawn on the sketchpad into a real, electrically valid
 * CircuitBoardState with separated + / - terminals and auto-snapped wires!
 *
 * Freehand Auto-Detection Rules ('auto' brush):
 *   - Compact closed circle (O) -> Light Bulb (꼬마전구)
 *   - Zigzag wave (>= 3 sharp turns) -> Resistor (저항기 10Ω)
 *   - Two close parallel short bars (| |, long + short) -> Battery (전지 끼우개 1.5V, + toward longer bar!)
 *   - Long/connecting lines -> Wires snapped to nearest component +/- terminals
 */
export function recognizeSketchToCircuit(strokes: SketchStroke[]): SketchRecognitionReport {
  const components: CircuitBoardComponent[] = [];
  const wireStrokes: SketchStroke[] = [];
  const consumed = new Set<number>();

  let compCounter = 0;
  const pushComp = (
    type: CircuitCompType,
    x: number,
    y: number,
    rotationDeg: 0 | 90 | 180 | 270 = 0
  ) => {
    compCounter += 1;
    const clampedX = Math.max(0.12, Math.min(0.88, x));
    const clampedY = Math.max(0.16, Math.min(0.84, y));
    const names: Record<CircuitCompType, string> = {
      battery: `전지 ${compCounter} (1.5V)`,
      bulb: `꼬마전구 ${compCounter}`,
      motor: `모터 ${compCounter}`,
      resistor: `저항 10Ω`,
      switch: `스위치 ${compCounter}`
    };
    components.push({
      id: `sk-${type}-${compCounter}`,
      type,
      labelKo: names[type],
      x: Number(clampedX.toFixed(3)),
      y: Number(clampedY.toFixed(3)),
      rotationDeg,
      resistorOhm: type === 'resistor' ? 10 : undefined,
      switchClosed: type === 'switch' ? true : undefined
    });
  };

  // Pass 1: Explicit symbol brushes (if user picked Battery/Bulb/Motor/Resistor/Switch pen)
  // Group nearby strokes of the same explicit symbol type so a 2-stroke battery or bulb+X creates 1 component!
  const explicitClusters: Array<{ type: CircuitCompType; cx: number; cy: number; w: number; h: number }> = [];
  strokes.forEach((st, idx) => {
    if (st.points.length < 2) {
      consumed.add(idx);
      return;
    }
    if (st.hint !== 'auto' && st.hint !== 'wire') {
      const m = strokeMetrics(st.points);
      const existing = explicitClusters.find(
        (cl) => cl.type === st.hint && Math.hypot(cl.cx - m.cx, cl.cy - m.cy) < 0.13
      );
      if (existing) {
        existing.cx = (existing.cx + m.cx) * 0.5;
        existing.cy = (existing.cy + m.cy) * 0.5;
      } else {
        explicitClusters.push({ type: st.hint, cx: m.cx, cy: m.cy, w: m.w, h: m.h });
      }
      consumed.add(idx);
    }
  });
  for (const cl of explicitClusters) {
    const rot: 0 | 90 = cl.h > cl.w * 1.45 && cl.type !== 'battery' ? 90 : 0;
    pushComp(cl.type, cl.cx, cl.cy, rot);
  }

  // Pass 2: Freehand 'auto' parallel-bar pair detection for classic schematic Battery symbol (| |)
  const autoInfos = strokes
    .map((st, idx) => ({ st, idx, m: st.points.length >= 2 ? strokeMetrics(st.points) : null }))
    .filter((item) => !consumed.has(item.idx) && item.st.hint === 'auto' && item.m !== null);

  for (let i = 0; i < autoInfos.length; i++) {
    const a = autoInfos[i];
    if (consumed.has(a.idx) || !a.m) continue;
    const isShortVertical = a.m.h > a.m.w * 2.1 && a.m.h >= 0.045 && a.m.h <= 0.24 && a.m.sharpTurns <= 1;
    if (!isShortVertical) continue;
    for (let j = i + 1; j < autoInfos.length; j++) {
      const b = autoInfos[j];
      if (consumed.has(b.idx) || !b.m) continue;
      const isShortVerticalB = b.m.h > b.m.w * 2.1 && b.m.h >= 0.045 && b.m.h <= 0.24 && b.m.sharpTurns <= 1;
      if (!isShortVerticalB) continue;
      const dx = Math.abs(a.m.cx - b.m.cx);
      const dy = Math.abs(a.m.cy - b.m.cy);
      if (dx > 0.01 && dx < 0.10 && dy < 0.06) {
        // Longer vertical bar = positive (+) pole!
        const longX = a.m.h >= b.m.h ? a.m.cx : b.m.cx;
        const shortX = a.m.h >= b.m.h ? b.m.cx : a.m.cx;
        const rot: 0 | 180 = longX >= shortX ? 0 : 180;
        pushComp('battery', (a.m.cx + b.m.cx) * 0.5, (a.m.cy + b.m.cy) * 0.5, rot);
        consumed.add(a.idx);
        consumed.add(b.idx);
        break;
      }
    }
  }

  // Pass 3: Freehand 'auto' single-stroke geometric classification (Circle = Bulb, Zigzag = Resistor, else Wire)
  for (let idx = 0; idx < strokes.length; idx++) {
    if (consumed.has(idx)) continue;
    const st = strokes[idx];
    if (st.points.length < 2) continue;
    if (st.hint === 'wire') {
      wireStrokes.push(st);
      continue;
    }
    const m = strokeMetrics(st.points);
    const maxDim = Math.max(m.w, m.h);
    const isClosedCircle =
      maxDim >= 0.045 &&
      maxDim <= 0.24 &&
      m.endDist < maxDim * 0.52 &&
      m.length > maxDim * 2.35 &&
      Math.min(m.w, m.h) / maxDim > 0.52;

    const isZigzagResistor =
      maxDim >= 0.06 &&
      maxDim <= 0.30 &&
      m.sharpTurns >= 3 &&
      m.length > m.endDist * 1.38 &&
      m.endDist > maxDim * 0.45;

    if (isClosedCircle) {
      // Avoid duplicating if drawn right on top of an existing bulb/motor
      const nearComp = components.find((c) => Math.hypot(c.x - m.cx, c.y - m.cy) < 0.09);
      if (!nearComp) {
        pushComp('bulb', m.cx, m.cy, 0);
      }
      consumed.add(idx);
    } else if (isZigzagResistor) {
      const rot: 0 | 90 = m.h > m.w * 1.35 ? 90 : 0;
      pushComp('resistor', m.cx, m.cy, rot);
      consumed.add(idx);
    } else {
      // Check if it's a tiny cross-stroke inside an already-recognized Bulb circle (classic ⊗ bulb symbol!)
      const insideBulb = components.find(
        (c) => (c.type === 'bulb' || c.type === 'motor') && maxDim < 0.13 && Math.hypot(c.x - m.cx, c.y - m.cy) < 0.08
      );
      if (insideBulb) {
        consumed.add(idx);
      } else {
        wireStrokes.push(st);
      }
    }
  }

  // Pass 4: Snap wire strokes to separated component terminals (+ / -)
  const wires: CircuitWireEdge[] = [];
  const wireKeys = new Set<string>();
  const addWireEdge = (cA: string, tA: TerminalId, cB: string, tB: TerminalId) => {
    if (cA === cB && tA === tB) return;
    const k1 = `${cA}:${tA}-${cB}:${tB}`;
    const k2 = `${cB}:${tB}-${cA}:${tA}`;
    if (wireKeys.has(k1) || wireKeys.has(k2)) return;
    wireKeys.add(k1);
    const col = tA === 'pos' || tB === 'pos' ? '#ef4444' : '#1e293b';
    wires.push({
      id: `sk-w-${wires.length + 1}`,
      fromCompId: cA,
      fromTerm: tA,
      toCompId: cB,
      toTerm: tB,
      colorHex: col
    });
  };

  interface TermRef {
    compId: string;
    term: TerminalId;
    x: number;
    y: number;
  }
  const allTerms: TermRef[] = [];
  for (const c of components) {
    for (const t of ['pos', 'neg'] as const) {
      const pos = getTerminalBoardPos(c, t);
      allTerms.push({ compId: c.id, term: t, x: pos.x, y: pos.y });
    }
  }

  const findNearestTerm = (pt: SketchPoint, maxDist = 0.24, excludeCompId?: string): TermRef | null => {
    let best: TermRef | null = null;
    let bestD = maxDist;
    for (const tr of allTerms) {
      if (excludeCompId && tr.compId === excludeCompId) continue;
      const d = Math.hypot(tr.x - pt.x, tr.y - pt.y);
      if (d < bestD) {
        bestD = d;
        best = tr;
      }
    }
    return best;
  };

  // Match each wire stroke's endpoints (or junction-chained wire strokes!) to component terminals
  const unmatchedWires: Array<{ start: SketchPoint; end: SketchPoint }> = [];
  for (const ws of wireStrokes) {
    const start = ws.points[0];
    const end = ws.points[ws.points.length - 1];
    const tA = findNearestTerm(start, 0.22);
    const tB = findNearestTerm(end, 0.22, tA?.compId);
    if (tA && tB) {
      addWireEdge(tA.compId, tA.term, tB.compId, tB.term);
    } else {
      unmatchedWires.push({ start, end });
    }
  }

  // If user drew a multi-segment L-shaped wire with separate strokes meeting at a corner, chain endpoints!
  for (let i = 0; i < unmatchedWires.length; i++) {
    for (let j = i + 1; j < unmatchedWires.length; j++) {
      const a = unmatchedWires[i];
      const b = unmatchedWires[j];
      const pairs: Array<[SketchPoint, SketchPoint, SketchPoint, SketchPoint]> = [
        [a.end, b.start, a.start, b.end],
        [a.end, b.end, a.start, b.start],
        [a.start, b.start, a.end, b.end],
        [a.start, b.end, a.end, b.start]
      ];
      for (const [j1, j2, far1, far2] of pairs) {
        if (Math.hypot(j1.x - j2.x, j1.y - j2.y) < 0.10) {
          const tA = findNearestTerm(far1, 0.24);
          const tB = findNearestTerm(far2, 0.24, tA?.compId);
          if (tA && tB) {
            addWireEdge(tA.compId, tA.term, tB.compId, tB.term);
          }
        }
      }
    }
  }

  // Fallback helper: if user drew a single big continuous closed wire loop passing right through >=2 components!
  if (wires.length === 0 && components.length >= 2 && wireStrokes.length > 0) {
    // Sort components clockwise around their centroid and connect pos -> neg cleanly around the loop!
    const mx = components.reduce((s, c) => s + c.x, 0) / components.length;
    const my = components.reduce((s, c) => s + c.y, 0) / components.length;
    const ordered = [...components].sort(
      (a, b) => Math.atan2(a.y - my, a.x - mx) - Math.atan2(b.y - my, b.x - mx)
    );
    for (let i = 0; i < ordered.length; i++) {
      const cur = ordered[i];
      const next = ordered[(i + 1) % ordered.length];
      addWireEdge(cur.id, 'pos', next.id, 'neg');
    }
  }

  const recognizedCounts: Record<CircuitCompType, number> = {
    battery: 0,
    bulb: 0,
    motor: 0,
    resistor: 0,
    switch: 0
  };
  for (const c of components) recognizedCounts[c.type] += 1;

  const summaryParts: string[] = [];
  if (recognizedCounts.battery) summaryParts.push(`🔋 전지 ${recognizedCounts.battery}개`);
  if (recognizedCounts.bulb) summaryParts.push(`💡 전구 ${recognizedCounts.bulb}개`);
  if (recognizedCounts.motor) summaryParts.push(`⚙️ 모터 ${recognizedCounts.motor}개`);
  if (recognizedCounts.resistor) summaryParts.push(`🎚️ 저항 ${recognizedCounts.resistor}개`);
  if (recognizedCounts.switch) summaryParts.push(`🔘 스위치 ${recognizedCounts.switch}개`);
  summaryParts.push(`🔌 전선 ${wires.length}가닥`);

  const summaryKo =
    components.length === 0
      ? '인식된 부품이 없습니다. 전지(∥), 전구(○), 저항(∿) 기호와 전선을 그려 보세요!'
      : `✨ 그림판 회로 인식 완료: ${summaryParts.join(' · ')} → 실제 3D 회로로 변환했습니다!`;

  return {
    board: { components, wires },
    recognizedCounts,
    wireCount: wires.length,
    summaryKo
  };
}

/**
 * Generates clean realistic hand-drawn strokes for instant "예시 스케치 그려보기" demonstrations!
 */
export function generateDemoSketchStrokes(kind: 'series' | 'resistor_loop'): SketchStroke[] {
  const strokes: SketchStroke[] = [];

  // 1. Battery parallel bars (short '-' bar at x=0.26, long '+' bar at x=0.31, y=0.74)
  strokes.push({
    hint: 'auto',
    colorHex: '#22c55e',
    points: [
      { x: 0.25, y: 0.69 },
      { x: 0.25, y: 0.79 }
    ]
  });
  strokes.push({
    hint: 'auto',
    colorHex: '#ef4444',
    points: [
      { x: 0.30, y: 0.65 },
      { x: 0.30, y: 0.83 }
    ]
  });

  // 2. Hand-drawn Bulb circle at (0.50, 0.26)
  const bulbPts: SketchPoint[] = [];
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    bulbPts.push({ x: 0.50 + Math.cos(a) * 0.055, y: 0.26 + Math.sin(a) * 0.055 });
  }
  strokes.push({ hint: 'auto', colorHex: '#facc15', points: bulbPts });

  if (kind === 'resistor_loop') {
    // 3. Hand-drawn Zigzag Resistor at (0.76, 0.52)
    strokes.push({
      hint: 'auto',
      colorHex: '#fb923c',
      points: [
        { x: 0.66, y: 0.72 },
        { x: 0.68, y: 0.67 },
        { x: 0.71, y: 0.77 },
        { x: 0.74, y: 0.67 },
        { x: 0.77, y: 0.77 },
        { x: 0.80, y: 0.67 },
        { x: 0.82, y: 0.72 }
      ]
    });
    // Wires connecting Battery(+) -> Resistor -> Bulb -> Battery(-)
    strokes.push({
      hint: 'wire',
      colorHex: '#ef4444',
      points: [
        { x: 0.34, y: 0.74 },
        { x: 0.66, y: 0.72 }
      ]
    });
    strokes.push({
      hint: 'wire',
      colorHex: '#ef4444',
      points: [
        { x: 0.82, y: 0.72 },
        { x: 0.82, y: 0.26 },
        { x: 0.56, y: 0.26 }
      ]
    });
    strokes.push({
      hint: 'wire',
      colorHex: '#1e293b',
      points: [
        { x: 0.44, y: 0.26 },
        { x: 0.19, y: 0.26 },
        { x: 0.20, y: 0.74 }
      ]
    });
  } else {
    // Simple series demo: Battery -> Bulb -> Battery closed loop!
    strokes.push({
      hint: 'wire',
      colorHex: '#ef4444',
      points: [
        { x: 0.35, y: 0.74 },
        { x: 0.78, y: 0.74 },
        { x: 0.78, y: 0.26 },
        { x: 0.56, y: 0.26 }
      ]
    });
    strokes.push({
      hint: 'wire',
      colorHex: '#1e293b',
      points: [
        { x: 0.44, y: 0.26 },
        { x: 0.18, y: 0.26 },
        { x: 0.20, y: 0.74 }
      ]
    });
  }

  return strokes;
}
