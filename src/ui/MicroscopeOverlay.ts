import {
  createDefaultMicroscopeState,
  evaluateMicroscopeOptics,
  MICROSCOPE_SPECIMENS,
  type MicroscopeState
} from '../core/microscopeSim.ts';
import { soundManager } from '../core/soundManager.ts';

export class MicroscopeOverlay {
  private isOpen = false;
  private state: MicroscopeState = createDefaultMicroscopeState('onion_epidermis');
  private selectedStructureName: string | null = null;
  private onStateRecorded?: (summaryKo: string) => void;
  private lastFocusedLoggedKey = '';

  constructor(onStateRecorded?: (summaryKo: string) => void) {
    this.onStateRecorded = onStateRecorded;
  }

  open(specimenId?: string): void {
    if (specimenId && MICROSCOPE_SPECIMENS.some((s) => s.id === specimenId)) {
      this.state = createDefaultMicroscopeState(specimenId);
    }
    this.isOpen = true;
    this.selectedStructureName = null;
    soundManager.play('zoom');
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    soundManager.play('click');
  }

  getIsOpen(): boolean {
    return this.isOpen;
  }

  getState(): MicroscopeState {
    return { ...this.state };
  }

  setSpecimen(specimenId: string): void {
    this.state = {
      ...createDefaultMicroscopeState(specimenId),
      showAnnotations: this.state.showAnnotations
    };
    this.selectedStructureName = null;
  }

  render(container: HTMLElement | null): void {
    if (!container) return;
    if (!this.isOpen) {
      container.innerHTML = '';
      return;
    }

    const opt = evaluateMicroscopeOptics(this.state);
    const sp = opt.specimen;

    if (opt.isInFocus) {
      const key = `${sp.id}-${this.state.magnification}`;
      if (this.lastFocusedLoggedKey !== key) {
        this.lastFocusedLoggedKey = key;
        soundManager.play('success');
        this.onStateRecorded?.(
          `🔬 광학 현미경 초점 완료: [${sp.nameKo}] ${this.state.magnification}× 배율 (조동 ${this.state.coarseKnob}, 미동 ${this.state.fineKnob >= 0 ? '+' : ''}${this.state.fineKnob}, 선명도 ${opt.sharpness_pct}%)`
        );
      }
    }

    const activeStruct =
      sp.structures.find((st) => st.nameKo === this.selectedStructureName) ?? sp.structures[0] ?? null;

    const blurStyle = opt.blur_px > 0.15 ? `blur(${opt.blur_px.toFixed(2)}px)` : 'none';
    const imgTransform = `translate(${this.state.stageX_pct}%, ${this.state.stageY_pct}%) scale(${opt.zoomScale})`;

    container.innerHTML = `
      <div class="micro-modal-backdrop" id="micro-modal-backdrop" role="dialog" aria-modal="true" aria-label="광학 현미경 실제 관찰">
        <div class="micro-modal-shell">
          <div class="micro-modal-header">
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
              <span class="micro-badge-pill">🔬 광학 현미경 접안렌즈</span>
              <h2 style="margin:0;font-size:20px;color:#f8fafc">${sp.nameKo}</h2>
              <span style="font-size:13px;color:#7dd3fc;font-weight:700">${sp.gradeTag} · ${sp.stainKo}</span>
            </div>
            <button type="button" class="btn sm danger" id="btn-micro-close">✕ 현미경 닫기 (ESC)</button>
          </div>

          <div class="micro-modal-body">
            <!-- Left: Realistic Circular Optical Eyepiece -->
            <div class="micro-eyepiece-col">
              <div class="micro-eyepiece-ring ${opt.isInFocus ? 'in-focus' : ''}" id="micro-eyepiece-lens" title="마우스 휠로 미동나사 초점을 조절할 수 있습니다">
                <div class="micro-eyepiece-stage" style="filter:${blurStyle} brightness(${this.state.brightness_pct}%)">
                  <img
                    src="${sp.imageUrl}"
                    alt="${sp.nameKo}"
                    class="micro-specimen-img"
                    style="transform:${imgTransform}"
                    draggable="false"
                  />
                  ${
                    this.state.showAnnotations && opt.sharpness_pct >= 72
                      ? sp.structures
                          .map(
                            (st) => `
                          <button
                            type="button"
                            class="micro-hotspot-pin ${activeStruct?.nameKo === st.nameKo ? 'active' : ''}"
                            data-micro-struct="${st.nameKo}"
                            style="left:${st.xPct}%;top:${st.yPct}%"
                            title="${st.nameKo}: ${st.descKo}"
                          >
                            <span class="micro-pin-dot"></span>
                            <span class="micro-pin-label">${st.nameKo}</span>
                          </button>
                        `
                          )
                          .join('')
                      : ''
                  }
                </div>
                <div class="micro-crosshair-h" aria-hidden="true"></div>
                <div class="micro-crosshair-v" aria-hidden="true"></div>
                <div class="micro-mag-badge">${this.state.magnification}× (접안 10× · 대물 ${this.state.magnification / 10}×)</div>
                <div class="micro-scale-bar">
                  <div class="micro-scale-line"></div>
                  <span>${opt.scaleBarLabel}</span>
                </div>
              </div>

              <div class="micro-focus-guidance ${opt.isInFocus ? 'sharp' : ''}">
                ${opt.guidanceKo}
              </div>

              <div class="micro-stage-bar">
                <span style="font-size:13px;color:#cbd5e1;font-weight:700">🧭 재물대 이동:</span>
                <button type="button" class="circuit-chip" id="btn-stage-left">◀</button>
                <button type="button" class="circuit-chip" id="btn-stage-up">▲</button>
                <button type="button" class="circuit-chip" id="btn-stage-down">▼</button>
                <button type="button" class="circuit-chip" id="btn-stage-right">▶</button>
                <button type="button" class="circuit-chip" id="btn-stage-center">🎯 중앙</button>
                <button type="button" class="circuit-chip ${this.state.showAnnotations ? 'active' : ''}" id="btn-micro-annot">
                  🏷️ 구조 이름표 ${this.state.showAnnotations ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>

            <!-- Right: Authentic Microscope Mechanical Controls & Specimen List -->
            <div class="micro-controls-col">
              <div class="micro-card">
                <div class="micro-card-title">🧫 교과서 관찰 표본 선택 (${MICROSCOPE_SPECIMENS.length}종)</div>
                <div class="micro-specimen-grid">
                  ${MICROSCOPE_SPECIMENS.map(
                    (item) => `
                    <button
                      type="button"
                      class="micro-spec-btn ${item.id === sp.id ? 'active' : ''}"
                      data-micro-spec="${item.id}"
                    >
                      <img src="${item.imageUrl}" alt="${item.nameKo}" />
                      <div>
                        <b>${item.nameKo.split(' (')[0]}</b>
                        <small>${item.categoryKo}</small>
                      </div>
                    </button>
                  `
                  ).join('')}
                </div>
              </div>

              <div class="micro-card">
                <div class="micro-card-title">🔭 대물렌즈 회전판 (화면 배율 조절)</div>
                <div class="circuit-btn-row">
                  ${([40, 100, 400] as const)
                    .map(
                      (mag) => `
                    <button type="button" class="circuit-chip ${this.state.magnification === mag ? 'active' : ''}" data-micro-mag="${mag}" style="flex:1">
                      ${mag}× ${mag === 40 ? '(저배율)' : mag === 100 ? '(중배율)' : '(고배율)'}
                    </button>
                  `
                    )
                    .join('')}
                </div>
              </div>

              <div class="micro-card">
                <div class="micro-card-title">
                  <span>⚙️ 조동나사 · 미동나사 (초점 조절)</span>
                  <span style="color:${opt.isInFocus ? '#4ade80' : '#fbbf24'}">선명도 ${opt.sharpness_pct}%</span>
                </div>
                <div class="micro-sharpness-track">
                  <div class="micro-sharpness-fill ${opt.isInFocus ? 'sharp' : ''}" style="width:${opt.sharpness_pct}%"></div>
                </div>

                <div class="micro-knob-row">
                  <div class="micro-knob-head">
                    <b>🔩 조동나사 (큰 초점 · 재물대 ${opt.stageLift_mm.toFixed(1)}mm)</b>
                    <span>${this.state.coarseKnob}</span>
                  </div>
                  <div class="micro-knob-ctrl">
                    <button type="button" class="circuit-chip" id="btn-coarse-minus">−5</button>
                    <input type="range" id="rng-micro-coarse" min="0" max="100" step="1" value="${this.state.coarseKnob}" />
                    <button type="button" class="circuit-chip" id="btn-coarse-plus">+5</button>
                  </div>
                </div>

                <div class="micro-knob-row">
                  <div class="micro-knob-head">
                    <b>🎯 미동나사 (미세 초점 · 0.035mm 단위)</b>
                    <span>${this.state.fineKnob >= 0 ? '+' : ''}${this.state.fineKnob}</span>
                  </div>
                  <div class="micro-knob-ctrl">
                    <button type="button" class="circuit-chip" id="btn-fine-minus">−1</button>
                    <input type="range" id="rng-micro-fine" min="-10" max="10" step="1" value="${this.state.fineKnob}" />
                    <button type="button" class="circuit-chip" id="btn-fine-plus">+1</button>
                  </div>
                </div>

                <div class="micro-knob-row">
                  <div class="micro-knob-head">
                    <b>💡 조리개 · 반사경 조명 밝기</b>
                    <span>${this.state.brightness_pct}%</span>
                  </div>
                  <div class="micro-knob-ctrl">
                    <input type="range" id="rng-micro-bright" min="50" max="135" step="5" value="${this.state.brightness_pct}" />
                  </div>
                </div>
              </div>

              <div class="micro-card">
                <div class="micro-card-title">📖 관찰 구조 해설 · 실제 크기 ${sp.realSizeLabel}</div>
                <div style="font-size:12.5px;color:#e2e8f0;line-height:1.45">${sp.summaryKo}</div>
                <div class="circuit-btn-row" style="margin-top:4px">
                  ${sp.structures
                    .map(
                      (st) => `
                    <button type="button" class="circuit-chip ${activeStruct?.nameKo === st.nameKo ? 'active' : ''}" data-micro-struct="${st.nameKo}">
                      🔍 ${st.nameKo}
                    </button>
                  `
                    )
                    .join('')}
                </div>
                ${
                  activeStruct
                    ? `<div class="micro-struct-detail">
                        <b>${activeStruct.nameKo}</b>: ${activeStruct.descKo}
                      </div>`
                    : ''
                }
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    this.bindEvents(container);
  }

  private bindEvents(container: HTMLElement): void {
    const rerender = () => this.render(container);

    container.querySelector('#btn-micro-close')?.addEventListener('click', () => {
      this.close();
      rerender();
    });
    container.querySelector('#micro-modal-backdrop')?.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) {
        this.close();
        rerender();
      }
    });

    container.querySelectorAll('[data-micro-spec]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-micro-spec');
        if (id) {
          soundManager.play('click');
          this.setSpecimen(id);
          rerender();
        }
      });
    });

    container.querySelectorAll('[data-micro-mag]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mag = Number(btn.getAttribute('data-micro-mag')) as 40 | 100 | 400;
        soundManager.play('switch');
        this.state.magnification = mag;
        rerender();
      });
    });

    const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

    container.querySelector('#rng-micro-coarse')?.addEventListener('input', (e) => {
      this.state.coarseKnob = clamp(Number((e.target as HTMLInputElement).value), 0, 100);
      rerender();
    });
    container.querySelector('#btn-coarse-minus')?.addEventListener('click', () => {
      soundManager.play('click');
      this.state.coarseKnob = clamp(this.state.coarseKnob - 5, 0, 100);
      rerender();
    });
    container.querySelector('#btn-coarse-plus')?.addEventListener('click', () => {
      soundManager.play('click');
      this.state.coarseKnob = clamp(this.state.coarseKnob + 5, 0, 100);
      rerender();
    });

    container.querySelector('#rng-micro-fine')?.addEventListener('input', (e) => {
      this.state.fineKnob = clamp(Number((e.target as HTMLInputElement).value), -10, 10);
      rerender();
    });
    container.querySelector('#btn-fine-minus')?.addEventListener('click', () => {
      soundManager.play('click');
      this.state.fineKnob = clamp(this.state.fineKnob - 1, -10, 10);
      rerender();
    });
    container.querySelector('#btn-fine-plus')?.addEventListener('click', () => {
      soundManager.play('click');
      this.state.fineKnob = clamp(this.state.fineKnob + 1, -10, 10);
      rerender();
    });

    container.querySelector('#rng-micro-bright')?.addEventListener('input', (e) => {
      this.state.brightness_pct = clamp(Number((e.target as HTMLInputElement).value), 50, 135);
      rerender();
    });

    // Mouse wheel on circular lens adjusts fine focus naturally!
    container.querySelector('#micro-eyepiece-lens')?.addEventListener(
      'wheel',
      (ev) => {
        ev.preventDefault();
        const we = ev as WheelEvent;
        const delta = we.deltaY < 0 ? 1 : -1;
        this.state.fineKnob = clamp(this.state.fineKnob + delta, -10, 10);
        rerender();
      },
      { passive: false }
    );

    container.querySelector('#btn-stage-left')?.addEventListener('click', () => {
      this.state.stageX_pct = clamp(this.state.stageX_pct + 7, -32, 32);
      rerender();
    });
    container.querySelector('#btn-stage-right')?.addEventListener('click', () => {
      this.state.stageX_pct = clamp(this.state.stageX_pct - 7, -32, 32);
      rerender();
    });
    container.querySelector('#btn-stage-up')?.addEventListener('click', () => {
      this.state.stageY_pct = clamp(this.state.stageY_pct + 7, -32, 32);
      rerender();
    });
    container.querySelector('#btn-stage-down')?.addEventListener('click', () => {
      this.state.stageY_pct = clamp(this.state.stageY_pct - 7, -32, 32);
      rerender();
    });
    container.querySelector('#btn-stage-center')?.addEventListener('click', () => {
      this.state.stageX_pct = 0;
      this.state.stageY_pct = 0;
      rerender();
    });
    container.querySelector('#btn-micro-annot')?.addEventListener('click', () => {
      this.state.showAnnotations = !this.state.showAnnotations;
      rerender();
    });

    container.querySelectorAll('[data-micro-struct]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const name = btn.getAttribute('data-micro-struct');
        if (name) {
          soundManager.play('click');
          this.selectedStructureName = name;
          rerender();
        }
      });
    });
  }
}
