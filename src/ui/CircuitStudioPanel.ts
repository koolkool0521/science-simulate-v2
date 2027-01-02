import {
  type CircuitBoardComponent,
  type CircuitBoardPresetId,
  type CircuitBoardState,
  type CircuitCompType,
  type CircuitGraphSolution,
  createPresetCircuitBoard,
  getTerminalBoardPos,
  type TerminalId
} from '../core/circuitGraphSolver.ts';
import {
  generateDemoSketchStrokes,
  recognizeSketchToCircuit,
  type SketchBrushHint,
  type SketchStroke
} from '../core/sketchCircuitParser.ts';
import { soundManager } from '../core/soundManager.ts';

export interface CircuitStudioCallbacks {
  getBoardState: () => CircuitBoardState;
  getBoardSolution: () => CircuitGraphSolution;
  onBoardChanged: (nextBoard: CircuitBoardState, eventNoteKo?: string) => void;
  onClose: () => void;
}

const COMP_CATALOG: Array<{ type: CircuitCompType; icon: string; nameKo: string; subKo: string }> = [
  { type: 'battery', icon: '🔋', nameKo: '전지 끼우개', subKo: '+/− 1.5V' },
  { type: 'bulb', icon: '💡', nameKo: '꼬마전구', subKo: '밝기 변화' },
  { type: 'motor', icon: '⚙️', nameKo: '모터', subKo: '회전·극성' },
  { type: 'resistor', icon: '🎚️', nameKo: '저항기', subKo: '10Ω 조절' },
  { type: 'switch', icon: '🔘', nameKo: '스위치', subKo: 'ON / OFF' }
];

const BRUSH_OPTIONS: Array<{ hint: SketchBrushHint; label: string; color: string }> = [
  { hint: 'auto', label: '✨ 자동 인식', color: '#38bdf8' },
  { hint: 'wire', label: '🔌 전선', color: '#ef4444' },
  { hint: 'battery', label: '🔋 전지(∥)', color: '#22c55e' },
  { hint: 'bulb', label: '💡 전구(○)', color: '#facc15' },
  { hint: 'motor', label: '⚙️ 모터(M)', color: '#14b8a6' },
  { hint: 'resistor', label: '🎚️ 저항(∿)', color: '#fb923c' },
  { hint: 'switch', label: '🔘 스위치', color: '#a78bfa' }
];

export class CircuitStudioPanel {
  private tab: 'board' | 'sketch' = 'board';
  private selectedCompId: string | null = null;
  private compCounter = 20;
  private wireCounter = 20;
  private wireDraft: { fromCompId: string; fromTerm: TerminalId; curX: number; curY: number } | null = null;
  private dragComp: { id: string; offsetX: number; offsetY: number; moved: boolean } | null = null;
  private paletteDragType: CircuitCompType | null = null;

  // Sketchpad state
  private sketchBrush: SketchBrushHint = 'auto';
  private sketchStrokes: SketchStroke[] = [];
  private activeStroke: SketchStroke | null = null;
  private sketchReportKo = '도화지에 전지(∥), 전구(○), 저항(∿) 기호와 전선을 그린 뒤 [실제 3D 회로로 변환]을 눌러 보세요!';

  private callbacks: CircuitStudioCallbacks;

  constructor(callbacks: CircuitStudioCallbacks) {
    this.callbacks = callbacks;
  }

  private addComponentAt(type: CircuitCompType, nx: number, ny: number): void {
    const board = this.callbacks.getBoardState();
    this.compCounter += 1;
    const labelMap: Record<CircuitCompType, string> = {
      battery: `전지 ${this.compCounter} (1.5V)`,
      bulb: `꼬마전구 ${this.compCounter}`,
      motor: `모터 ${this.compCounter}`,
      resistor: '저항 10Ω',
      switch: `스위치 ${this.compCounter}`
    };
    const comp: CircuitBoardComponent = {
      id: `c-${type}-${this.compCounter}`,
      type,
      labelKo: labelMap[type],
      x: Math.max(0.11, Math.min(0.89, nx)),
      y: Math.max(0.15, Math.min(0.85, ny)),
      rotationDeg: 0,
      resistorOhm: type === 'resistor' ? 10 : undefined,
      switchClosed: type === 'switch' ? true : undefined
    };
    board.components.push(comp);
    this.selectedCompId = comp.id;
    soundManager.play('spawn');
    this.callbacks.onBoardChanged(board, `⚡ [${comp.labelKo}] 부품을 전기회로 보드에 꺼내 놓았습니다.`);
  }

  private connectTerminals(cA: string, tA: TerminalId, cB: string, tB: TerminalId): void {
    if (cA === cB && tA === tB) return;
    const board = this.callbacks.getBoardState();
    const exists = board.wires.some(
      (w) =>
        (w.fromCompId === cA && w.fromTerm === tA && w.toCompId === cB && w.toTerm === tB) ||
        (w.fromCompId === cB && w.fromTerm === tB && w.toCompId === cA && w.toTerm === tA)
    );
    if (exists) return;
    this.wireCounter += 1;
    const colorHex = tA === 'pos' && tB === 'pos' ? '#ef4444' : tA === 'neg' && tB === 'neg' ? '#38bdf8' : tA === 'pos' || tB === 'pos' ? '#ef4444' : '#f59e0b';
    board.wires.push({
      id: `wire-${this.wireCounter}`,
      fromCompId: cA,
      fromTerm: tA,
      toCompId: cB,
      toTerm: tB,
      colorHex
    });
    soundManager.play('switch');
    this.callbacks.onBoardChanged(
      board,
      `🔌 전선 연결 완료 (${tA === 'pos' ? '+' : '−'} 단자 ↔ ${tB === 'pos' ? '+' : '−'} 단자)`
    );
  }

  renderHtml(): string {
    const board = this.callbacks.getBoardState();
    const sol = this.callbacks.getBoardSolution();
    const selComp = board.components.find((c) => c.id === this.selectedCompId) ?? null;
    const brightBarPct = Math.min(100, Math.round((sol.maxBulbBrightness_pct / 150) * 100));

    return `
      <div class="circuit-studio-panel" id="circuit-corner-panel" role="region" aria-label="인터랙티브 전기회로 조립 및 그림판">
        <div class="circuit-panel-head">
          <span>⚡ 전기회로 실험 코너</span>
          <div style="display:flex;gap:5px;align-items:center">
            <button type="button" class="circuit-chip ${this.tab === 'board' ? 'active' : ''}" id="btn-cc-tab-board">🔌 드래그 조립</button>
            <button type="button" class="circuit-chip ${this.tab === 'sketch' ? 'active' : ''}" id="btn-cc-tab-sketch">🎨 그림판 회로</button>
            <button type="button" class="btn sm" id="btn-close-circuit-corner" style="padding:3px 9px;min-height:28px">✕</button>
          </div>
        </div>

        ${
          this.tab === 'board'
            ? this.renderBoardTabHtml(board, sol, selComp, brightBarPct)
            : this.renderSketchTabHtml()
        }
      </div>
    `;
  }

  private renderBoardTabHtml(
    board: CircuitBoardState,
    sol: CircuitGraphSolution,
    selComp: CircuitBoardComponent | null,
    brightBarPct: number
  ): string {
    const compMap = new Map(board.components.map((c) => [c.id, c]));

    const wiresSvg = board.wires
      .map((w) => {
        const cA = compMap.get(w.fromCompId);
        const cB = compMap.get(w.toCompId);
        if (!cA || !cB) return '';
        const pA = getTerminalBoardPos(cA, w.fromTerm);
        const pB = getTerminalBoardPos(cB, w.toTerm);
        const x1 = pA.x * 500;
        const y1 = pA.y * 270;
        const x2 = pB.x * 500;
        const y2 = pB.y * 270;
        const mx = (x1 + x2) * 0.5;
        const my = (y1 + y2) * 0.5 - Math.min(28, Math.hypot(x2 - x1, y2 - y1) * 0.14);
        const wc = sol.wireCurrents[w.id];
        const activeCls = wc?.active ? 'circuit-wire-active' : '';
        return `
          <g class="circuit-wire-group" data-wire-del="${w.id}" style="cursor:pointer">
            <path d="M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="transparent" stroke-width="14" fill="none" />
            <path d="M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="${w.colorHex}" stroke-width="4.5" stroke-linecap="round" fill="none" />
            ${
              wc?.active
                ? `<path class="${activeCls}" d="M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="${
                    sol.isShortCircuit ? '#ff5252' : '#7dd3fc'
                  }" stroke-width="3" stroke-dasharray="6 10" stroke-linecap="round" fill="none" />`
                : ''
            }
          </g>
        `;
      })
      .join('');

    const compsSvg = board.components
      .map((c) => {
        const cx = c.x * 500;
        const cy = c.y * 270;
        const cm = sol.compMetrics[c.id];
        const isSel = c.id === this.selectedCompId;
        const pPos = getTerminalBoardPos(c, 'pos');
        const pNeg = getTerminalBoardPos(c, 'neg');
        const px = pPos.x * 500;
        const py = pPos.y * 270;
        const nx = pNeg.x * 500;
        const ny = pNeg.y * 270;

        let bodyInner = '';
        if (c.type === 'battery') {
          bodyInner = `
            <rect x="-28" y="-15" width="56" height="30" rx="6" fill="#1e293b" stroke="${isSel ? '#fde047' : '#64748b'}" stroke-width="${isSel ? 2.5 : 1.5}" />
            <rect x="-22" y="-10" width="32" height="20" rx="3" fill="#15803d" />
            <rect x="10" y="-10" width="12" height="20" rx="2" fill="#f59e0b" />
            <rect x="22" y="-5" width="5" height="10" rx="1.5" fill="#fde047" />
            <text x="0" y="4" text-anchor="middle" fill="#ffffff" font-size="10" font-weight="800">1.5V</text>
          `;
        } else if (c.type === 'bulb') {
          const lit = (cm?.brightness_pct ?? 0) > 5;
          const glowR = lit ? 16 + Math.min(14, (cm.brightness_pct / 100) * 10) : 0;
          bodyInner = `
            ${lit ? `<circle cx="0" cy="-2" r="${glowR.toFixed(1)}" fill="rgba(253,224,71,0.45)" />` : ''}
            <rect x="-22" y="-14" width="44" height="28" rx="8" fill="#334155" stroke="${isSel ? '#fde047' : '#94a3b8'}" stroke-width="${isSel ? 2.5 : 1.5}" />
            <circle cx="0" cy="0" r="11" fill="${lit ? '#fef08a' : '#475569'}" stroke="#f59e0b" stroke-width="2" />
            <path d="M -5 2 L 0 -5 L 5 2" stroke="${lit ? '#ea580c' : '#94a3b8'}" stroke-width="2" fill="none" />
          `;
        } else if (c.type === 'motor') {
          const spinning = (cm?.motorRpm ?? 0) > 10;
          bodyInner = `
            <rect x="-24" y="-15" width="48" height="30" rx="8" fill="#0f172a" stroke="${isSel ? '#fde047' : '#38bdf8'}" stroke-width="${isSel ? 2.5 : 1.5}" />
            <circle cx="0" cy="0" r="11" fill="${spinning ? '#14b8a6' : '#334155'}" stroke="#e2e8f0" stroke-width="1.8" />
            <text x="0" y="4" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="900">M</text>
          `;
        } else if (c.type === 'resistor') {
          bodyInner = `
            <rect x="-25" y="-12" width="50" height="24" rx="6" fill="#1e293b" stroke="${isSel ? '#fde047' : '#94a3b8'}" stroke-width="${isSel ? 2.5 : 1.5}" />
            <path d="M -18 0 L -12 -7 L -6 7 L 0 -7 L 6 7 L 12 -7 L 18 0" stroke="#fb923c" stroke-width="2.6" fill="none" stroke-linejoin="round" />
            <text x="0" y="19" text-anchor="middle" fill="#fdba74" font-size="9.5" font-weight="800">${c.resistorOhm ?? 10}Ω</text>
          `;
        } else {
          const closed = c.switchClosed !== false;
          bodyInner = `
            <rect x="-24" y="-13" width="48" height="26" rx="6" fill="#1e3a8a" stroke="${isSel ? '#fde047' : '#60a5fa'}" stroke-width="${isSel ? 2.5 : 1.5}" />
            <line x1="-15" y1="2" x2="${closed ? 15 : 11}" y2="${closed ? 2 : -11}" stroke="#facc15" stroke-width="3.5" stroke-linecap="round" />
            <circle cx="-15" cy="2" r="3.5" fill="#fbbf24" />
            <circle cx="15" cy="2" r="3.5" fill="#fbbf24" />
          `;
        }

        const isPolar = c.type === 'battery' || c.type === 'motor';
        const posColor = isPolar ? '#ef4444' : '#f59e0b';
        const negColor = isPolar ? '#2563eb' : '#f59e0b';
        const posLabel = isPolar ? '+' : 'A';
        const negLabel = isPolar ? '−' : 'B';

        const metricTag =
          c.type === 'bulb' && cm && cm.brightness_pct > 0
            ? `${cm.brightness_pct}%`
            : c.type === 'motor' && cm && cm.motorRpm > 0
            ? `${cm.motorRpm}RPM`
            : c.type === 'switch'
            ? c.switchClosed !== false
              ? 'ON'
              : 'OFF'
            : '';

        return `
          <g class="circuit-comp-node" data-comp-id="${c.id}">
            <g transform="translate(${cx.toFixed(1)}, ${cy.toFixed(1)}) rotate(${c.rotationDeg})" style="cursor:grab" data-comp-drag="${c.id}">
              ${bodyInner}
            </g>
            ${
              metricTag
                ? `<text x="${cx.toFixed(1)}" y="${(cy - 20).toFixed(1)}" text-anchor="middle" fill="#fde047" font-size="10" font-weight="800">${metricTag}</text>`
                : ''
            }
            <!-- Separated (+) / A Terminal Binding Post -->
            <g class="circuit-term-post" data-term-comp="${c.id}" data-term-id="pos" style="cursor:crosshair">
              <circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="10.5" fill="${posColor}" stroke="#ffffff" stroke-width="2" />
              <text x="${px.toFixed(1)}" y="${(py + 3.8).toFixed(1)}" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="900" pointer-events="none">${posLabel}</text>
            </g>
            <!-- Separated (−) / B Terminal Binding Post -->
            <g class="circuit-term-post" data-term-comp="${c.id}" data-term-id="neg" style="cursor:crosshair">
              <circle cx="${nx.toFixed(1)}" cy="${ny.toFixed(1)}" r="10.5" fill="${negColor}" stroke="#ffffff" stroke-width="2" />
              <text x="${nx.toFixed(1)}" y="${(ny + 3.8).toFixed(1)}" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="900" pointer-events="none">${negLabel}</text>
            </g>
          </g>
        `;
      })
      .join('');

    const draftWireSvg = this.wireDraft
      ? (() => {
          const cA = compMap.get(this.wireDraft.fromCompId);
          if (!cA) return '';
          const pA = getTerminalBoardPos(cA, this.wireDraft.fromTerm);
          return `<line x1="${(pA.x * 500).toFixed(1)}" y1="${(pA.y * 270).toFixed(1)}" x2="${(
            this.wireDraft.curX * 500
          ).toFixed(1)}" y2="${(this.wireDraft.curY * 270).toFixed(1)}" stroke="#fde047" stroke-width="4" stroke-dasharray="6 5" stroke-linecap="round" pointer-events="none" />`;
        })()
      : '';

    return `
      <!-- Component Tray: Drag onto Board OR Click to Spawn! -->
      <div class="circuit-palette-bar" id="circuit-palette-bar">
        ${COMP_CATALOG.map(
          (item) => `
          <button type="button" class="circuit-pal-item" draggable="true" data-pal-type="${item.type}" title="보드 위로 드래그하거나 클릭해 꺼내세요">
            <span>${item.icon} ${item.nameKo}</span>
            <small>${item.subKo}</small>
          </button>
        `
        ).join('')}
      </div>

      <!-- Interactive Wiring Board SVG (Synced 1:1 with the 3D Lab Desk!) -->
      <div class="circuit-board-wrap">
        <svg id="circuit-board-svg" viewBox="0 0 500 270" class="circuit-board-svg">
          <defs>
            <pattern id="cc-grid" width="25" height="25" patternUnits="userSpaceOnUse">
              <path d="M 25 0 L 0 0 0 25" fill="none" stroke="rgba(125,211,252,0.12)" stroke-width="1" />
            </pattern>
          </defs>
          <rect x="0" y="0" width="500" height="270" rx="12" fill="#0d2138" />
          <rect x="0" y="0" width="500" height="270" rx="12" fill="url(#cc-grid)" />
          ${wiresSvg}
          ${draftWireSvg}
          ${compsSvg}
        </svg>
        <div class="circuit-board-hint">
          👆 부품 드래그=이동 · 🔴<b>+</b>/🔵<b>−</b> 단자 드래그=전선 연결 · 전선 클릭=삭제
        </div>
      </div>

      <!-- Selected Component Quick Controls & Presets -->
      <div class="circuit-action-strip">
        ${
          selComp
            ? `
          <span style="color:#fde047;font-weight:800;font-size:12px">선택: ${selComp.labelKo}</span>
          <button type="button" class="circuit-chip" id="btn-cc-sel-rot">🔄 90° 회전</button>
          ${
            selComp.type === 'switch'
              ? `<button type="button" class="circuit-chip ${selComp.switchClosed !== false ? 'active' : 'danger'}" id="btn-cc-sel-sw">🔘 ${
                  selComp.switchClosed !== false ? '열기(OFF)' : '닫기(ON)'
                }</button>`
              : ''
          }
          ${
            selComp.type === 'resistor'
              ? ([5, 10, 20, 50] as const)
                  .map(
                    (oh) =>
                      `<button type="button" class="circuit-chip ${selComp.resistorOhm === oh ? 'active' : ''}" data-cc-sel-ohm="${oh}">${oh}Ω</button>`
                  )
                  .join('')
              : ''
          }
          <button type="button" class="circuit-chip danger" id="btn-cc-sel-del">🗑️ 삭제</button>
        `
            : `
          <button type="button" class="circuit-chip" data-cc-preset="basic_series">예시: 기본 직렬</button>
          <button type="button" class="circuit-chip" data-cc-preset="two_batteries_series">전지 2개 직렬(밝게↑)</button>
          <button type="button" class="circuit-chip" data-cc-preset="two_batteries_parallel">전지 2개 병렬</button>
          <button type="button" class="circuit-chip" data-cc-preset="motor_resistor">저항+모터</button>
          <button type="button" class="circuit-chip danger" data-cc-preset="empty">🧹 보드 비우기</button>
        `
        }
      </div>

      <!-- Live Telemetry & Elementary Misconception Guard -->
      <div class="circuit-meter-box ${sol.isShortCircuit ? 'danger' : ''}">
        <div class="circuit-meter-grid">
          <div><span>부품</span><b>${board.components.length}개</b></div>
          <div><span>전선</span><b>${board.wires.length}가닥</b></div>
          <div><span>총 전류</span><b>${sol.totalBatteryCurrent_A.toFixed(2)} A</b></div>
          <div><span>모터</span><b>${sol.maxMotorRpm} RPM</b></div>
        </div>
        <div class="circuit-bright-row">
          <span>💡 전구 최대 밝기 <b>${sol.maxBulbBrightness_pct}%</b></span>
          <div class="circuit-bright-track">
            <div class="circuit-bright-fill" style="width:${brightBarPct}%"></div>
          </div>
        </div>
        ${
          sol.misconceptionKo
            ? `<div class="circuit-misconception-banner">${sol.misconceptionKo}</div>`
            : `<div class="circuit-status-text">${sol.statusKo}</div>`
        }
        <div class="circuit-lesson-text">📌 ${sol.lessonKo}</div>
      </div>
    `;
  }

  private renderSketchTabHtml(): string {
    return `
      <!-- Standard Korean Science Textbook Circuit Symbol Legend (회로도 기호 범례) -->
      <div class="circuit-legend-strip" aria-label="과학 교과서 회로도 기호 범례">
        <span class="circuit-legend-title">📘 회로도 범례:</span>
        <span class="circuit-legend-chip"><b>∥ / =</b> 전지(긴선+, 짧은선−)</span>
        <span class="circuit-legend-chip"><b>⊗ / ○</b> 전구</span>
        <span class="circuit-legend-chip"><b>∿</b> 저항</span>
        <span class="circuit-legend-chip"><b>Ⓜ</b> 모터</span>
        <span class="circuit-legend-chip"><b>/</b> 스위치</span>
        <span class="circuit-legend-chip"><b>▭</b> 전선</span>
      </div>

      <div class="circuit-sketch-toolbar">
        ${BRUSH_OPTIONS.map(
          (b) => `
          <button type="button" class="circuit-chip ${this.sketchBrush === b.hint ? 'active' : ''}" data-sk-brush="${b.hint}">
            ${b.label}
          </button>
        `
        ).join('')}
      </div>

      <div class="circuit-sketch-wrap">
        <canvas id="circuit-sketch-canvas" width="500" height="270" class="circuit-sketch-canvas"></canvas>
        <div class="circuit-board-hint">
          ✏️ 사각형 전선을 한 번에 그린 뒤 전지(∥ 또는 =)·전구(⊗/○)·저항(∿) 기호를 그려도 자동 인식됩니다!
        </div>
      </div>

      <div class="circuit-action-strip">
        <button type="button" class="btn sm primary" id="btn-sk-convert" style="flex:1">✨ 그림을 실제 3D 회로로 변환!</button>
        <button type="button" class="circuit-chip" id="btn-sk-demo-series">📖 직렬 예시</button>
        <button type="button" class="circuit-chip" id="btn-sk-demo-res">📖 저항 예시</button>
        <button type="button" class="circuit-chip" id="btn-sk-undo">↩️</button>
        <button type="button" class="circuit-chip danger" id="btn-sk-clear">🧹 지우기</button>
      </div>

      <div class="circuit-meter-box">
        <div class="circuit-status-text">${this.sketchReportKo}</div>
        <div class="circuit-lesson-text">📌 변환된 회로는 자동으로 <b>드래그 조립 보드</b>와 오른쪽 <b>3D 전기회로 실험대</b>에 그대로 구현됩니다!</div>
      </div>
    `;
  }

  bindEvents(container: Element, requestRerender: () => void): void {
    container.querySelector('#btn-close-circuit-corner')?.addEventListener('click', () => {
      this.callbacks.onClose();
    });
    container.querySelector('#btn-cc-tab-board')?.addEventListener('click', () => {
      this.tab = 'board';
      soundManager.play('click');
      requestRerender();
    });
    container.querySelector('#btn-cc-tab-sketch')?.addEventListener('click', () => {
      this.tab = 'sketch';
      soundManager.play('click');
      requestRerender();
    });

    if (this.tab === 'board') {
      this.bindBoardTabEvents(container, requestRerender);
    } else {
      this.bindSketchTabEvents(container, requestRerender);
    }
  }

  private bindBoardTabEvents(container: Element, requestRerender: () => void): void {
    const svg = container.querySelector('#circuit-board-svg') as SVGSVGElement | null;
    if (!svg) return;

    const toNorm = (clientX: number, clientY: number) => {
      const rect = svg.getBoundingClientRect();
      return {
        x: Math.max(0.05, Math.min(0.95, (clientX - rect.left) / Math.max(1, rect.width))),
        y: Math.max(0.08, Math.min(0.92, (clientY - rect.top) / Math.max(1, rect.height)))
      };
    };

    // Palette Drag-and-Drop OR Click-to-Add!
    container.querySelectorAll('[data-pal-type]').forEach((btn) => {
      const type = btn.getAttribute('data-pal-type') as CircuitCompType;
      btn.addEventListener('dragstart', (ev) => {
        this.paletteDragType = type;
        (ev as DragEvent).dataTransfer?.setData('text/circuit-comp', type);
      });
      btn.addEventListener('click', () => {
        const count = this.callbacks.getBoardState().components.length;
        const nx = 0.24 + ((count * 0.17) % 0.56);
        const ny = count % 2 === 0 ? 0.34 : 0.68;
        this.addComponentAt(type, nx, ny);
        requestRerender();
      });
    });

    svg.addEventListener('dragover', (e) => e.preventDefault());
    svg.addEventListener('drop', (e) => {
      e.preventDefault();
      const raw = (e.dataTransfer?.getData('text/circuit-comp') as CircuitCompType) || this.paletteDragType;
      this.paletteDragType = null;
      if (!raw) return;
      const pt = toNorm(e.clientX, e.clientY);
      this.addComponentAt(raw, pt.x, pt.y);
      requestRerender();
    });

    // Click existing wire to disconnect it cleanly
    svg.querySelectorAll('[data-wire-del]').forEach((wg) => {
      wg.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const wid = wg.getAttribute('data-wire-del');
        if (!wid) return;
        const board = this.callbacks.getBoardState();
        board.wires = board.wires.filter((w) => w.id !== wid);
        soundManager.play('delete');
        this.callbacks.onBoardChanged(board, '✂️ 전선 연결을 해제했습니다.');
        requestRerender();
      });
    });

    // Pointer-down on Terminal Post -> Drag-to-Wire!
    svg.querySelectorAll('[data-term-comp]').forEach((termEl) => {
      termEl.addEventListener('pointerdown', (ev) => {
        ev.stopPropagation();
        const pe = ev as PointerEvent;
        const compId = termEl.getAttribute('data-term-comp')!;
        const termId = termEl.getAttribute('data-term-id') as TerminalId;
        const pt = toNorm(pe.clientX, pe.clientY);
        this.wireDraft = { fromCompId: compId, fromTerm: termId, curX: pt.x, curY: pt.y };
        try {
          svg.setPointerCapture(pe.pointerId);
        } catch {
          // ignore
        }
        requestRerender();
      });
    });

    // Pointer-down on Component Body -> Drag to Move (or Click to Select / Toggle Switch)
    svg.querySelectorAll('[data-comp-drag]').forEach((bodyEl) => {
      bodyEl.addEventListener('pointerdown', (ev) => {
        ev.stopPropagation();
        const pe = ev as PointerEvent;
        const cid = bodyEl.getAttribute('data-comp-drag')!;
        const board = this.callbacks.getBoardState();
        const comp = board.components.find((c) => c.id === cid);
        if (!comp) return;
        const pt = toNorm(pe.clientX, pe.clientY);
        this.dragComp = { id: cid, offsetX: comp.x - pt.x, offsetY: comp.y - pt.y, moved: false };
        this.selectedCompId = cid;
        try {
          svg.setPointerCapture(pe.pointerId);
        } catch {
          // ignore
        }
      });
    });

    svg.addEventListener('pointermove', (pe) => {
      if (this.wireDraft) {
        const pt = toNorm(pe.clientX, pe.clientY);
        this.wireDraft.curX = pt.x;
        this.wireDraft.curY = pt.y;
        // Live update draft line DOM directly without full innerHTML thrash!
        let line = svg.querySelector('#cc-live-draft-line') as SVGLineElement | null;
        if (!line) {
          line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
          line.id = 'cc-live-draft-line';
          line.setAttribute('stroke', '#fde047');
          line.setAttribute('stroke-width', '4');
          line.setAttribute('stroke-dasharray', '6 5');
          line.setAttribute('stroke-linecap', 'round');
          line.setAttribute('pointer-events', 'none');
          svg.appendChild(line);
        }
        const cA = this.callbacks.getBoardState().components.find((c) => c.id === this.wireDraft!.fromCompId);
        if (cA) {
          const pA = getTerminalBoardPos(cA, this.wireDraft.fromTerm);
          line.setAttribute('x1', (pA.x * 500).toFixed(1));
          line.setAttribute('y1', (pA.y * 270).toFixed(1));
          line.setAttribute('x2', (pt.x * 500).toFixed(1));
          line.setAttribute('y2', (pt.y * 270).toFixed(1));
        }
      } else if (this.dragComp) {
        const pt = toNorm(pe.clientX, pe.clientY);
        const board = this.callbacks.getBoardState();
        const comp = board.components.find((c) => c.id === this.dragComp!.id);
        if (comp) {
          const nx = Math.max(0.10, Math.min(0.90, pt.x + this.dragComp.offsetX));
          const ny = Math.max(0.14, Math.min(0.86, pt.y + this.dragComp.offsetY));
          if (Math.hypot(nx - comp.x, ny - comp.y) > 0.008) {
            this.dragComp.moved = true;
            comp.x = Number(nx.toFixed(3));
            comp.y = Number(ny.toFixed(3));
            this.callbacks.onBoardChanged(board);
            requestRerender();
          }
        }
      }
    });

    svg.addEventListener('pointerup', (pe) => {
      if (this.wireDraft) {
        const pt = toNorm(pe.clientX, pe.clientY);
        const board = this.callbacks.getBoardState();
        // Snap to nearest target terminal within generous touch radius!
        let bestTarget: { compId: string; term: TerminalId; dist: number } | null = null;
        for (const c of board.components) {
          for (const t of ['pos', 'neg'] as const) {
            if (c.id === this.wireDraft.fromCompId && t === this.wireDraft.fromTerm) continue;
            const tp = getTerminalBoardPos(c, t);
            const d = Math.hypot(tp.x - pt.x, tp.y - pt.y);
            if (d < 0.085 && (!bestTarget || d < bestTarget.dist)) {
              bestTarget = { compId: c.id, term: t, dist: d };
            }
          }
        }
        const draft = this.wireDraft;
        this.wireDraft = null;
        if (bestTarget) {
          this.connectTerminals(draft.fromCompId, draft.fromTerm, bestTarget.compId, bestTarget.term);
        }
        requestRerender();
      } else if (this.dragComp) {
        const wasMoved = this.dragComp.moved;
        const cid = this.dragComp.id;
        this.dragComp = null;
        if (!wasMoved) {
          // Clicking a switch toggles ON/OFF directly for tactile joy!
          const board = this.callbacks.getBoardState();
          const comp = board.components.find((c) => c.id === cid);
          if (comp?.type === 'switch') {
            comp.switchClosed = comp.switchClosed === false ? true : false;
            soundManager.play('switch');
            this.callbacks.onBoardChanged(board, `🔘 스위치를 ${comp.switchClosed ? '닫았습니다(ON)' : '열었습니다(OFF)'}.`);
          }
        }
        requestRerender();
      }
    });

    // Click empty background clears selection
    svg.addEventListener('click', (e) => {
      if ((e.target as Element).tagName.toLowerCase() === 'rect') {
        this.selectedCompId = null;
        requestRerender();
      }
    });

    // Selected component controls
    container.querySelector('#btn-cc-sel-rot')?.addEventListener('click', () => {
      if (!this.selectedCompId) return;
      const board = this.callbacks.getBoardState();
      const c = board.components.find((x) => x.id === this.selectedCompId);
      if (c) {
        c.rotationDeg = ((c.rotationDeg + 90) % 360) as 0 | 90 | 180 | 270;
        soundManager.play('click');
        this.callbacks.onBoardChanged(board);
        requestRerender();
      }
    });
    container.querySelector('#btn-cc-sel-sw')?.addEventListener('click', () => {
      if (!this.selectedCompId) return;
      const board = this.callbacks.getBoardState();
      const c = board.components.find((x) => x.id === this.selectedCompId);
      if (c?.type === 'switch') {
        c.switchClosed = c.switchClosed === false ? true : false;
        soundManager.play('switch');
        this.callbacks.onBoardChanged(board, `🔘 스위치 ${c.switchClosed ? '닫힘(ON)' : '열림(OFF)'}`);
        requestRerender();
      }
    });
    container.querySelectorAll('[data-cc-sel-ohm]').forEach((b) => {
      b.addEventListener('click', () => {
        if (!this.selectedCompId) return;
        const oh = Number(b.getAttribute('data-cc-sel-ohm')) as 5 | 10 | 20 | 50;
        const board = this.callbacks.getBoardState();
        const c = board.components.find((x) => x.id === this.selectedCompId);
        if (c?.type === 'resistor') {
          c.resistorOhm = oh;
          c.labelKo = `저항 ${oh}Ω`;
          soundManager.play('click');
          this.callbacks.onBoardChanged(board, `🎚️ 저항값을 ${oh}Ω으로 변경했습니다.`);
          requestRerender();
        }
      });
    });
    container.querySelector('#btn-cc-sel-del')?.addEventListener('click', () => {
      if (!this.selectedCompId) return;
      const board = this.callbacks.getBoardState();
      const cid = this.selectedCompId;
      board.components = board.components.filter((c) => c.id !== cid);
      board.wires = board.wires.filter((w) => w.fromCompId !== cid && w.toCompId !== cid);
      this.selectedCompId = null;
      soundManager.play('delete');
      this.callbacks.onBoardChanged(board, '🗑️ 선택한 회로 부품을 제거했습니다.');
      requestRerender();
    });

    // Quick preset buttons
    container.querySelectorAll('[data-cc-preset]').forEach((b) => {
      b.addEventListener('click', () => {
        const pid = b.getAttribute('data-cc-preset') as CircuitBoardPresetId;
        this.selectedCompId = null;
        soundManager.play('click');
        this.callbacks.onBoardChanged(createPresetCircuitBoard(pid), `⚡ 전기회로 예시 [${pid}]를 불러왔습니다.`);
        requestRerender();
      });
    });
  }

  private drawSketchCanvas(cv: HTMLCanvasElement): void {
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const W = cv.width;
    const H = cv.height;
    ctx.fillStyle = '#0c1d33';
    ctx.fillRect(0, 0, W, H);

    // Subtle blueprint grid
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.14)';
    ctx.lineWidth = 1;
    for (let x = 25; x < W; x += 25) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 25; y < H; y += 25) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    const all = this.activeStroke ? [...this.sketchStrokes, this.activeStroke] : this.sketchStrokes;
    for (const st of all) {
      if (st.points.length < 2) continue;
      ctx.strokeStyle = st.colorHex ?? '#38bdf8';
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      st.points.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(p.x * W, p.y * H);
        else ctx.lineTo(p.x * W, p.y * H);
      });
      ctx.stroke();
    }
  }

  private bindSketchTabEvents(container: Element, requestRerender: () => void): void {
    const cv = container.querySelector('#circuit-sketch-canvas') as HTMLCanvasElement | null;
    if (!cv) return;
    this.drawSketchCanvas(cv);

    const toNorm = (clientX: number, clientY: number) => {
      const rect = cv.getBoundingClientRect();
      return {
        x: Math.max(0.02, Math.min(0.98, (clientX - rect.left) / Math.max(1, rect.width))),
        y: Math.max(0.02, Math.min(0.98, (clientY - rect.top) / Math.max(1, rect.height)))
      };
    };

    const brushColor = () => BRUSH_OPTIONS.find((b) => b.hint === this.sketchBrush)?.color ?? '#38bdf8';

    cv.addEventListener('pointerdown', (pe) => {
      pe.preventDefault();
      try {
        cv.setPointerCapture(pe.pointerId);
      } catch {
        // ignore
      }
      this.activeStroke = {
        hint: this.sketchBrush,
        colorHex: brushColor(),
        points: [toNorm(pe.clientX, pe.clientY)]
      };
      this.drawSketchCanvas(cv);
    });
    cv.addEventListener('pointermove', (pe) => {
      if (!this.activeStroke) return;
      pe.preventDefault();
      const pt = toNorm(pe.clientX, pe.clientY);
      const prev = this.activeStroke.points[this.activeStroke.points.length - 1];
      if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) > 0.006) {
        this.activeStroke.points.push(pt);
        this.drawSketchCanvas(cv);
      }
    });
    const finishStroke = () => {
      if (!this.activeStroke) return;
      if (this.activeStroke.points.length >= 2) {
        this.sketchStrokes.push(this.activeStroke);
      }
      this.activeStroke = null;
      this.drawSketchCanvas(cv);
    };
    cv.addEventListener('pointerup', finishStroke);
    cv.addEventListener('pointercancel', finishStroke);

    container.querySelectorAll('[data-sk-brush]').forEach((b) => {
      b.addEventListener('click', () => {
        this.sketchBrush = b.getAttribute('data-sk-brush') as SketchBrushHint;
        soundManager.play('click');
        requestRerender();
      });
    });

    container.querySelector('#btn-sk-demo-series')?.addEventListener('click', () => {
      this.sketchStrokes = generateDemoSketchStrokes('series');
      this.sketchReportKo = '📖 기본 직렬 회로 손그림 예시를 그렸습니다! [실제 3D 회로로 변환]을 눌러 보세요.';
      soundManager.play('click');
      requestRerender();
    });
    container.querySelector('#btn-sk-demo-res')?.addEventListener('click', () => {
      this.sketchStrokes = generateDemoSketchStrokes('resistor_loop');
      this.sketchReportKo = '📖 전지+저항(∿)+전구(○) 손그림 예시를 그렸습니다! [실제 3D 회로로 변환]을 눌러 보세요.';
      soundManager.play('click');
      requestRerender();
    });
    container.querySelector('#btn-sk-undo')?.addEventListener('click', () => {
      this.sketchStrokes.pop();
      soundManager.play('click');
      requestRerender();
    });
    container.querySelector('#btn-sk-clear')?.addEventListener('click', () => {
      this.sketchStrokes = [];
      this.sketchReportKo = '도화지를 깨끗이 지웠습니다. 새로운 회로를 자유롭게 그려 보세요!';
      soundManager.play('delete');
      requestRerender();
    });
    container.querySelector('#btn-sk-convert')?.addEventListener('click', () => {
      const report = recognizeSketchToCircuit(this.sketchStrokes);
      this.sketchReportKo = report.summaryKo;
      if (report.board.components.length > 0) {
        soundManager.play('success');
        this.tab = 'board';
        this.selectedCompId = null;
        this.callbacks.onBoardChanged(report.board, report.summaryKo);
      } else {
        soundManager.play('warning');
      }
      requestRerender();
    });
  }
}
