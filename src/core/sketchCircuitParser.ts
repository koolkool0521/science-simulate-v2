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

interface StrokeMetrics {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
  length: number;
  endDist: number;
  sharpTurns: number;
  rightAngleCorners: number;
  start: SketchPoint;
  end: SketchPoint;
  isStraight: boolean;
}

function strokeMetrics(pts: SketchPoint[]): StrokeMetrics {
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

  // Resample direction vectors at 0.018 intervals to accurately distinguish sharp corners vs smooth circles!
  const sampled: SketchPoint[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const prev = sampled[sampled.length - 1];
    if (Math.hypot(pts[i].x - prev.x, pts[i].y - prev.y) >= 0.018) {
      sampled.push(pts[i]);
    }
  }
  if (sampled[sampled.length - 1] !== end) sampled.push(end);

  let sharpTurns = 0;
  let rightAngleCorners = 0;
  for (let i = 1; i < sampled.length - 1; i++) {
    const dx1 = sampled[i].x - sampled[i - 1].x;
    const dy1 = sampled[i].y - sampled[i - 1].y;
    const dx2 = sampled[i + 1].x - sampled[i].x;
    const dy2 = sampled[i + 1].y - sampled[i].y;
    const l1 = Math.hypot(dx1, dy1);
    const l2 = Math.hypot(dx2, dy2);
    if (l1 < 0.008 || l2 < 0.008) continue;
    const dot = (dx1 * dx2 + dy1 * dy2) / (l1 * l2);
    if (dot < 0.42) sharpTurns += 1;
    if (dot > -0.35 && dot < 0.35) rightAngleCorners += 1;
  }

  const isStraight = length > 0.001 && endDist / length > 0.86 && sharpTurns <= 1;

  return {
    minX,
    maxX,
    minY,
    maxY,
    w,
    h,
    cx,
    cy,
    length,
    endDist,
    sharpTurns,
    rightAngleCorners,
    start,
    end,
    isStraight
  };
}

/**
 * Standard Korean Science Textbook Circuit Symbol Recognizer (회로도 범례 인식기):
 * Accurately recognizes standard hand-drawn textbook symbols & continuous rectangular wire loops:
 *  1. Battery (전지):
 *     - Vertical parallel bars (| |, long = +, short = −) OR Horizontal parallel bars (=, long = +, short = −)
 *     - Ignores tiny '+'/'−' helper tick marks drawn beside the bars!
 *  2. Light Bulb (전구):
 *     - Compact smooth closed circle (○) OR circle with inner × (⊗) / filament arc
 *     - Explicitly distinguishes smooth compact bulb circles from large 4-corner rectangular circuit wires!
 *  3. Motor (모터):
 *     - Compact circle with an 'M'-like multi-peak stroke drawn inside it!
 *  4. Resistor (저항):
 *     - Compact zigzag wave (∿ / \/\/\) with >= 3 sharp turns (horizontal OR vertical)
 *  5. Switch (스위치):
 *     - Short slanted lever stroke (20°..70° angle) sitting between wire endpoints
 *  6. Wires (전선):
 *     - Splits long continuous/rectangular wire loops at every component they pass near,
 *       wiring separated (+) and (−) / A and B terminals cleanly around the circuit!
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
  ): CircuitBoardComponent => {
    compCounter += 1;
    const clampedX = Math.max(0.11, Math.min(0.89, x));
    const clampedY = Math.max(0.15, Math.min(0.85, y));
    const names: Record<CircuitCompType, string> = {
      battery: `전지 ${compCounter} (1.5V)`,
      bulb: `꼬마전구 ${compCounter}`,
      motor: `모터 ${compCounter}`,
      resistor: '저항 10Ω',
      switch: `스위치 ${compCounter}`
    };
    const comp: CircuitBoardComponent = {
      id: `sk-${type}-${compCounter}`,
      type,
      labelKo: names[type],
      x: Number(clampedX.toFixed(3)),
      y: Number(clampedY.toFixed(3)),
      rotationDeg,
      resistorOhm: type === 'resistor' ? 10 : undefined,
      switchClosed: type === 'switch' ? true : undefined
    };
    components.push(comp);
    return comp;
  };

  // Pass 1: Explicit symbol brushes (if student chose a specific symbol pen)
  const explicitClusters: Array<{ type: CircuitCompType; cx: number; cy: number; w: number; h: number }> = [];
  strokes.forEach((st, idx) => {
    if (st.points.length < 2) {
      consumed.add(idx);
      return;
    }
    if (st.hint !== 'auto' && st.hint !== 'wire') {
      const m = strokeMetrics(st.points);
      const existing = explicitClusters.find(
        (cl) => cl.type === st.hint && Math.hypot(cl.cx - m.cx, cl.cy - m.cy) < 0.14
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

  // Precompute metrics for all remaining 'auto' strokes
  const autoInfos = strokes
    .map((st, idx) => ({ st, idx, m: st.points.length >= 2 ? strokeMetrics(st.points) : null }))
    .filter((item) => !consumed.has(item.idx) && item.st.hint === 'auto' && item.m !== null);

  // Pass 2: Textbook Battery Symbol — BOTH Vertical Parallel Bars (| |) AND Horizontal Parallel Bars (=)
  for (let i = 0; i < autoInfos.length; i++) {
    const a = autoInfos[i];
    if (consumed.has(a.idx) || !a.m) continue;
    const ma = a.m;

    // 2a. Vertical parallel bar pair (| |)
    const isVertBarA = ma.isStraight && ma.h > ma.w * 2.0 && ma.h >= 0.032 && ma.h <= 0.26;
    if (isVertBarA) {
      for (let j = i + 1; j < autoInfos.length; j++) {
        const b = autoInfos[j];
        if (consumed.has(b.idx) || !b.m) continue;
        const mb = b.m;
        const isVertBarB = mb.isStraight && mb.h > mb.w * 2.0 && mb.h >= 0.032 && mb.h <= 0.26;
        if (!isVertBarB) continue;
        const dx = Math.abs(ma.cx - mb.cx);
        const dy = Math.abs(ma.cy - mb.cy);
        // Classic textbook battery: 2 parallel bars close together (allow slight height ratio difference!)
        if (dx > 0.008 && dx < 0.11 && dy < 0.07) {
          const longX = ma.h >= mb.h ? ma.cx : mb.cx;
          const shortX = ma.h >= mb.h ? mb.cx : ma.cx;
          const rot: 0 | 180 = longX >= shortX ? 0 : 180;
          pushComp('battery', (ma.cx + mb.cx) * 0.5, (ma.cy + mb.cy) * 0.5, rot);
          consumed.add(a.idx);
          consumed.add(b.idx);
          break;
        }
      }
      if (consumed.has(a.idx)) continue;
    }

    // 2b. Horizontal parallel bar pair (=, battery placed on left/right vertical branch!)
    const isHorizBarA = ma.isStraight && ma.w > ma.h * 2.0 && ma.w >= 0.032 && ma.w <= 0.26;
    if (isHorizBarA) {
      for (let j = i + 1; j < autoInfos.length; j++) {
        const b = autoInfos[j];
        if (consumed.has(b.idx) || !b.m) continue;
        const mb = b.m;
        const isHorizBarB = mb.isStraight && mb.w > mb.h * 2.0 && mb.w >= 0.032 && mb.w <= 0.26;
        if (!isHorizBarB) continue;
        const dx = Math.abs(ma.cx - mb.cx);
        const dy = Math.abs(ma.cy - mb.cy);
        if (dy > 0.008 && dy < 0.11 && dx < 0.07) {
          const longY = ma.w >= mb.w ? ma.cy : mb.cy;
          const shortY = ma.w >= mb.w ? mb.cy : ma.cy;
          const rot: 90 | 270 = longY >= shortY ? 90 : 270;
          pushComp('battery', (ma.cx + mb.cx) * 0.5, (ma.cy + mb.cy) * 0.5, rot);
          consumed.add(a.idx);
          consumed.add(b.idx);
          break;
        }
      }
    }
  }

  // Pass 3a: Compact Circles (Bulb ○ / ⊗ or Motor Ⓜ) FIRST so inner 'M' / '×' strokes are recognized inside circles!
  const circleComps: Array<{ comp: CircuitBoardComponent; radius: number }> = [];

  for (const item of autoInfos) {
    if (consumed.has(item.idx) || !item.m) continue;
    const m = item.m;
    const maxDim = Math.max(m.w, m.h);
    const minDim = Math.min(m.w, m.h);

    // Crucial: Distinguish compact round bulb circle from a large rectangular circuit wire loop!
    const isLikelyRectWire = maxDim > 0.23 || (m.rightAngleCorners >= 3 && maxDim > 0.15);
    const isClosedCircle =
      !isLikelyRectWire &&
      maxDim >= 0.038 &&
      maxDim <= 0.22 &&
      minDim / maxDim >= 0.52 &&
      m.endDist < maxDim * 0.58 &&
      m.length > maxDim * 2.25;

    if (isClosedCircle) {
      const existing = components.find((c) => Math.hypot(c.x - m.cx, c.y - m.cy) < 0.085);
      if (!existing) {
        const comp = pushComp('bulb', m.cx, m.cy, 0);
        circleComps.push({ comp, radius: maxDim * 0.62 });
      }
      consumed.add(item.idx);
    }
  }

  // Pass 3b: Inner strokes inside circles (⊗ Bulb cross vs Ⓜ Motor M-stroke) BEFORE zigzag resistor detection!
  for (const item of autoInfos) {
    if (consumed.has(item.idx) || !item.m) continue;
    const m = item.m;
    const maxDim = Math.max(m.w, m.h);
    const hostCircle = circleComps.find(
      (cc) => maxDim <= cc.radius * 2.2 && Math.hypot(cc.comp.x - m.cx, cc.comp.y - m.cy) < cc.radius * 1.05
    );
    if (hostCircle) {
      if (m.sharpTurns >= 3 && m.length > maxDim * 1.8) {
        hostCircle.comp.type = 'motor';
        hostCircle.comp.labelKo = hostCircle.comp.labelKo.replace('꼬마전구', '모터');
      }
      consumed.add(item.idx);
    }
  }

  // Pass 3c: Zigzag Resistors (∿) outside circles!
  for (const item of autoInfos) {
    if (consumed.has(item.idx) || !item.m) continue;
    const m = item.m;
    const maxDim = Math.max(m.w, m.h);
    const isZigzagResistor =
      maxDim >= 0.055 &&
      maxDim <= 0.30 &&
      m.sharpTurns >= 3 &&
      m.length > m.endDist * 1.32 &&
      m.endDist > maxDim * 0.42;

    if (isZigzagResistor) {
      const rot: 0 | 90 = m.h > m.w * 1.35 ? 90 : 0;
      pushComp('resistor', m.cx, m.cy, rot);
      consumed.add(item.idx);
    }
  }

  // Pass 4: Ignore tiny '+'/'−' ticks beside batteries & detect standalone diagonal Knife Switch levers (/)
  for (const item of autoInfos) {
    if (consumed.has(item.idx) || !item.m) continue;
    const m = item.m;
    const maxDim = Math.max(m.w, m.h);

    // Tiny '+' or '−' label stroke drawn near a battery? Ignore as annotation!
    const nearBattery = components.find(
      (c) => c.type === 'battery' && maxDim < 0.055 && Math.hypot(c.x - m.cx, c.y - m.cy) < 0.12
    );
    if (nearBattery) {
      consumed.add(item.idx);
      continue;
    }

    // Short diagonal lever stroke (22°..68° slope, 0.045..0.16 long, straight) NOT touching inside a battery -> Knife Switch!
    if (m.isStraight && m.length >= 0.045 && m.length <= 0.16) {
      const ang = Math.abs(Math.atan2(m.end.y - m.start.y, m.end.x - m.start.x)) * (180 / Math.PI);
      const diagDeg = ang > 90 ? 180 - ang : ang;
      if (diagDeg >= 22 && diagDeg <= 68) {
        const farFromOther = !components.some((c) => Math.hypot(c.x - m.cx, c.y - m.cy) < 0.09);
        if (farFromOther) {
          pushComp('switch', m.cx, m.cy, 0);
          consumed.add(item.idx);
          continue;
        }
      }
    }
  }

  // Pass 5: Collect all remaining strokes as Wires
  strokes.forEach((st, idx) => {
    if (!consumed.has(idx) && st.points.length >= 2) {
      wireStrokes.push(st);
    }
  });

  // Pass 6: Wire Routing & Continuous Loop Splitting (handles BOTH individual wires AND single closed-rectangle loops!)
  const wires: CircuitWireEdge[] = [];
  const wireKeys = new Set<string>();
  const addWireEdge = (cA: string, tA: TerminalId, cB: string, tB: TerminalId) => {
    if (cA === cB) return; // Never accidentally short a component to itself from rough hand drawing!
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
  const termUseCount = new Map<string, number>();
  for (const c of components) {
    for (const t of ['pos', 'neg'] as const) {
      const pos = getTerminalBoardPos(c, t);
      allTerms.push({ compId: c.id, term: t, x: pos.x, y: pos.y });
    }
  }

  const pickBestTerminalForComp = (compId: string, pt: SketchPoint): TerminalId => {
    const pPos = allTerms.find((t) => t.compId === compId && t.term === 'pos')!;
    const pNeg = allTerms.find((t) => t.compId === compId && t.term === 'neg')!;
    const dPos = Math.hypot(pPos.x - pt.x, pPos.y - pt.y);
    const dNeg = Math.hypot(pNeg.x - pt.x, pNeg.y - pt.y);
    // Slight preference for unused terminal if distances are nearly equal (prevents attaching both wires to same side!)
    const uPos = termUseCount.get(`${compId}:pos`) ?? 0;
    const uNeg = termUseCount.get(`${compId}:neg`) ?? 0;
    const scorePos = dPos + uPos * 0.035;
    const scoreNeg = dNeg + uNeg * 0.035;
    return scorePos <= scoreNeg ? 'pos' : 'neg';
  };

  const findNearestTerm = (pt: SketchPoint, maxDist = 0.24, excludeCompId?: string): TermRef | null => {
    let best: TermRef | null = null;
    let bestScore = maxDist;
    for (const tr of allTerms) {
      if (excludeCompId && tr.compId === excludeCompId) continue;
      const d = Math.hypot(tr.x - pt.x, tr.y - pt.y);
      const used = termUseCount.get(`${tr.compId}:${tr.term}`) ?? 0;
      const score = d + used * 0.025;
      if (d < maxDist && score < bestScore) {
        bestScore = score;
        best = tr;
      }
    }
    return best;
  };

  const recordEdge = (cA: string, tA: TerminalId, cB: string, tB: TerminalId) => {
    if (cA === cB) return;
    addWireEdge(cA, tA, cB, tB);
    termUseCount.set(`${cA}:${tA}`, (termUseCount.get(`${cA}:${tA}`) ?? 0) + 1);
    termUseCount.set(`${cB}:${tB}`, (termUseCount.get(`${cB}:${tB}`) ?? 0) + 1);
  };

  // Walk each wire stroke polyline to detect if it passes through >= 2 components (e.g. a big drawn circuit box!)
  const unmatchedEndpoints: Array<{ start: SketchPoint; end: SketchPoint }> = [];
  for (const ws of wireStrokes) {
    const visitedOrder: Array<{ compId: string; entryPt: SketchPoint; exitPt: SketchPoint }> = [];
    for (const pt of ws.points) {
      const hitComp = components.find((c) => Math.hypot(c.x - pt.x, c.y - pt.y) < 0.115);
      if (hitComp) {
        const last = visitedOrder[visitedOrder.length - 1];
        if (!last || last.compId !== hitComp.id) {
          visitedOrder.push({ compId: hitComp.id, entryPt: pt, exitPt: pt });
        } else {
          last.exitPt = pt;
        }
      }
    }

    if (visitedOrder.length >= 2) {
      for (let i = 0; i < visitedOrder.length - 1; i++) {
        const a = visitedOrder[i];
        const b = visitedOrder[i + 1];
        const tA = pickBestTerminalForComp(a.compId, a.exitPt);
        const tB = pickBestTerminalForComp(b.compId, b.entryPt);
        recordEdge(a.compId, tA, b.compId, tB);
      }
      // If stroke itself is a closed loop (start near end), also close the final link!
      const s = ws.points[0];
      const e = ws.points[ws.points.length - 1];
      if (Math.hypot(s.x - e.x, s.y - e.y) < 0.16 && visitedOrder[0].compId !== visitedOrder[visitedOrder.length - 1].compId) {
        const last = visitedOrder[visitedOrder.length - 1];
        const first = visitedOrder[0];
        const tA = pickBestTerminalForComp(last.compId, last.exitPt);
        const tB = pickBestTerminalForComp(first.compId, first.entryPt);
        recordEdge(last.compId, tA, first.compId, tB);
      }
    } else {
      const start = ws.points[0];
      const end = ws.points[ws.points.length - 1];
      const tA = findNearestTerm(start, 0.22);
      const tB = findNearestTerm(end, 0.22, tA?.compId);
      if (tA && tB) {
        recordEdge(tA.compId, tA.term, tB.compId, tB.term);
      } else {
        unmatchedEndpoints.push({ start, end });
      }
    }
  }

  // Chain multi-stroke L-shaped wire corners that touch each other!
  for (let i = 0; i < unmatchedEndpoints.length; i++) {
    for (let j = i + 1; j < unmatchedEndpoints.length; j++) {
      const a = unmatchedEndpoints[i];
      const b = unmatchedEndpoints[j];
      const pairs: Array<[SketchPoint, SketchPoint, SketchPoint, SketchPoint]> = [
        [a.end, b.start, a.start, b.end],
        [a.end, b.end, a.start, b.start],
        [a.start, b.start, a.end, b.end],
        [a.start, b.end, a.end, b.start]
      ];
      for (const [j1, j2, far1, far2] of pairs) {
        if (Math.hypot(j1.x - j2.x, j1.y - j2.y) < 0.11) {
          const tA = findNearestTerm(far1, 0.24);
          const tB = findNearestTerm(far2, 0.24, tA?.compId);
          if (tA && tB) {
            recordEdge(tA.compId, tA.term, tB.compId, tB.term);
          }
        }
      }
    }
  }

  // Fallback loop closure if user drew wire strokes around >= 2 components without touching exact centroids
  if (wires.length === 0 && components.length >= 2 && wireStrokes.length > 0) {
    const mx = components.reduce((s, c) => s + c.x, 0) / components.length;
    const my = components.reduce((s, c) => s + c.y, 0) / components.length;
    const ordered = [...components].sort(
      (a, b) => Math.atan2(a.y - my, a.x - mx) - Math.atan2(b.y - my, b.x - mx)
    );
    for (let i = 0; i < ordered.length; i++) {
      const cur = ordered[i];
      const next = ordered[(i + 1) % ordered.length];
      recordEdge(cur.id, 'pos', next.id, 'neg');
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
      ? '인식된 부품이 없습니다. 위 회로도 기호 범례(전지 ∥/=, 전구 ⊗/○, 저항 ∿, 스위치 /)대로 그려 보세요!'
      : `✨ 회로도 기호 인식 완료: ${summaryParts.join(' · ')} → 실제 3D 회로로 변환했습니다!`;

  return {
    board: { components, wires },
    recognizedCounts,
    wireCount: wires.length,
    summaryKo
  };
}

/**
 * Generates realistic textbook-standard hand-drawn circuit strokes (including ⊗ bulb & ∥ battery + rectangular wire loop!).
 */
export function generateDemoSketchStrokes(kind: 'series' | 'resistor_loop'): SketchStroke[] {
  const strokes: SketchStroke[] = [];

  // 1. Textbook Battery symbol (short '-' bar at x=0.25, long '+' bar at x=0.30, y=0.74)
  strokes.push({
    hint: 'auto',
    colorHex: '#38bdf8',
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

  // 2. Textbook Bulb symbol (circle + inner X -> ⊗) at (0.50, 0.26)
  const bulbPts: SketchPoint[] = [];
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    bulbPts.push({ x: 0.50 + Math.cos(a) * 0.055, y: 0.26 + Math.sin(a) * 0.055 });
  }
  strokes.push({ hint: 'auto', colorHex: '#facc15', points: bulbPts });
  strokes.push({
    hint: 'auto',
    colorHex: '#facc15',
    points: [
      { x: 0.468, y: 0.228 },
      { x: 0.532, y: 0.292 }
    ]
  });
  strokes.push({
    hint: 'auto',
    colorHex: '#facc15',
    points: [
      { x: 0.532, y: 0.228 },
      { x: 0.468, y: 0.292 }
    ]
  });

  if (kind === 'resistor_loop') {
    // 3. Textbook Zigzag Resistor (∿) at (0.74, 0.72)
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
      hint: 'auto',
      colorHex: '#ef4444',
      points: [
        { x: 0.34, y: 0.74 },
        { x: 0.66, y: 0.72 }
      ]
    });
    strokes.push({
      hint: 'auto',
      colorHex: '#ef4444',
      points: [
        { x: 0.82, y: 0.72 },
        { x: 0.82, y: 0.26 },
        { x: 0.56, y: 0.26 }
      ]
    });
    strokes.push({
      hint: 'auto',
      colorHex: '#94a3b8',
      points: [
        { x: 0.44, y: 0.26 },
        { x: 0.19, y: 0.26 },
        { x: 0.20, y: 0.74 }
      ]
    });
  } else {
    // Single continuous rectangular wire loop drawn right through Battery & Bulb (classic student drawing!)
    strokes.push({
      hint: 'auto',
      colorHex: '#ef4444',
      points: [
        { x: 0.31, y: 0.74 },
        { x: 0.78, y: 0.74 },
        { x: 0.78, y: 0.26 },
        { x: 0.50, y: 0.26 },
        { x: 0.18, y: 0.26 },
        { x: 0.18, y: 0.74 },
        { x: 0.25, y: 0.74 }
      ]
    });
  }

  return strokes;
}
