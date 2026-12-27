import {
  exportProcessLogJson,
  generateAstronomyTeacherReview,
  generateEarthTeacherReview,
  generateLifeTeacherReview,
  generateTeacherRubricReview
} from '../core/assessment.ts';
import type { AstroCommand, AstronomyState } from '../core/astronomy.ts';
import { getTasksForRoom, ROOM_META, toStudentTaskView } from '../core/catalog.ts';
import {
  CHEMICAL_RULES,
  EXTRA_INQUIRY_CARDS,
  formatSpeciesAmountForStudent,
  isLiquidSpecies,
  SPECIES_CATALOG,
  verifyAllEquationsBalanced
} from '../core/chemistry.ts';
import { type DisambiguationOption, parseToolChat } from '../core/commandParser.ts';
import type { ActiveSessionContext, StudentSessionRecord } from '../core/classroom.ts';
import type { MistakeRecord } from '../core/diagnostics.ts';
import { computeErosionMetrics, type EarthCommand, type EarthState } from '../core/earth.ts';
import { analyzeFoodWeb, evaluatePlantGrowth, type LifeCommand, type LifeState } from '../core/life.ts';
import { getContentsMass_g, getRecursiveTotalMass_g, getSystemContentsMass_g, kelvinToCelsius } from '../core/physics.ts';
import type { ApparatusType, Command, GraphicsQuality, LabMode, LabObject, RoomId, RoomState } from '../core/types.ts';
import { drawGroundObserverCanvases } from '../render/AstronomySceneManager.ts';
import type { AdventureStateSnapshot, CarriedToolState, WebStationKind } from '../render/KidScientistAdventure.ts';
import { renderAstroLeftPanel, renderAstroRightPanel } from './AstroPanelRenderer.ts';
import { renderEarthLeftPanel, renderEarthRightPanel } from './EarthPanelRenderer.ts';
import { type LivingAnatomyUiActions, renderLifeLeftPanel, renderLifeRightPanel } from './LifePanelRenderer.ts';

export interface HudCallbacks {
  onCommand: (cmd: Command) => void;
  onAstroCommand: (cmd: AstroCommand) => void;
  onEarthCommand: (cmd: EarthCommand) => void;
  onLifeCommand: (cmd: LifeCommand) => void;
  onUndo: () => void;
  onSelectObject: (id: string | null) => void;
  onArmTapPlace: (type: ApparatusType | null, label?: string) => void;
  onFocusSelected: () => void;
  onResetCamera: () => void;
  onFocusEarth: () => void;
  onResetAstroCamera: () => void;
  onResetEarthCamera: () => void;
  onResetLifeCamera: () => void;
  onToggleSculptSign: (sign: 1 | -1) => void;
  onSetGraphicsQuality: (quality: GraphicsQuality) => void;
  onSwitchRoomTab: (roomId: RoomId) => void;
  onCopySunlightToB: () => void;
  onImportSunlightIntoB: () => void;
  onExportWeatherToD: () => void;
  onImportWeatherIntoD: () => void;
  onOpenPortal: (tab?: 'teacher' | 'student') => void;
  onSetExploreMode: (explore: boolean) => void;
  onAdventureDpad: (x: number, y: number) => void;
  onAdventureInteract: () => void;
  onAdventurePickFromCabinet: (tool: CarriedToolState) => void;
  onOpenLivingAnatomy: () => void;
  anatomyActions?: LivingAnatomyUiActions;
}

const CABINET_TOOLS: Array<{ type: ApparatusType; label: string; emoji: string; thumb?: string }> = [
  { type: 'beaker', label: '비커 (250mL)', emoji: '🧪', thumb: '/textures/tools/beaker.jpg' },
  { type: 'cup', label: '관찰 컵', emoji: '🥛', thumb: '/textures/tools/cup.jpg' },
  { type: 'dropper', label: '스포이트', emoji: '💧', thumb: '/textures/tools/dropper.jpg' },
  { type: 'cart', label: '실험 수레', emoji: '🚗', thumb: '/textures/tools/cart.jpg' },
  { type: 'scale', label: '전자저울', emoji: '⚖️', thumb: '/textures/tools/scale.jpg' },
  { type: 'thermometer', label: '알코올 온도계', emoji: '🌡️', thumb: '/textures/tools/thermometer.jpg' },
  { type: 'funnel', label: '거름 깔때기', emoji: '⏳', thumb: '/textures/tools/funnel.jpg' },
  { type: 'evaporating_dish', label: '증발 접시', emoji: '🍽️', thumb: '/textures/tools/evaporating_dish.jpg' },
  { type: 'hotplate', label: '가열판', emoji: '🔥', thumb: '/textures/tools/hotplate.jpg' },
  { type: 'gas_collector', label: '눈금실린더', emoji: '🫧', thumb: '/textures/tools/gas_collector.jpg' },
  { type: 'syringe', label: '주사기', emoji: '💉', thumb: '/textures/tools/syringe.jpg' },
  { type: 'reagent_bottle', label: '시약병', emoji: '🟣', thumb: '/textures/tools/reagent_bottle.jpg' },
  { type: 'battery', label: '전지 끼우개', emoji: '🔋', thumb: '/textures/tools/battery.jpg' },
  { type: 'switch', label: '스위치', emoji: '🔘', thumb: '/textures/tools/switch.jpg' },
  { type: 'bulb', label: '전구 끼우개', emoji: '💡', thumb: '/textures/tools/bulb.jpg' },
  { type: 'magnet', label: '막대자석', emoji: '🧲', thumb: '/textures/tools/magnet.jpg' },
  { type: 'compass', label: '나침반', emoji: '🧭', thumb: '/textures/tools/compass.jpg' },
  { type: 'color_chart', label: '지시약 색표', emoji: '🎨' }
];

const ROOM_ICONS: Record<RoomId, string> = {
  A: '🧪',
  C: '🌌',
  B: '🌋',
  D: '🌱'
};

export class HudController {
  private root: HTMLElement;
  private callbacks: HudCallbacks;
  private canvasHostA!: HTMLElement;
  private canvasHostC!: HTMLElement;
  private canvasHostB!: HTMLElement;
  private canvasHostD!: HTMLElement;
  private astroGroundStrip!: HTMLElement;
  private currentRoomTab: RoomId = 'A';
  private unityHqOpen = false;
  private adventureSnap: AdventureStateSnapshot = { exploreMode: true, nearbyStation: null, carried: null };
  private openStationModal: WebStationKind | null = null;
  private selectedId: string | null = null;
  private armedTool: ApparatusType | null = null;
  private armedToolLabel: string | null = null;
  private sculptSign: 1 | -1 = 1;
  private graphicsQuality: GraphicsQuality = 'high';
  private teacherModalOpen = false;
  private session: ActiveSessionContext = { role: 'guest' };
  private studentRecord: StudentSessionRecord | null = null;
  private disambiguation: DisambiguationOption[] | null = null;
  private chatFeedback = '💬 "비커 2개 줘", "스포이트 줘"처럼 말하거나 아래 도구 버튼을 톡 눌러 보세요!';
  private anonymousSessionId = `anon-${Math.random().toString(36).slice(2, 8)}`;

  constructor(root: HTMLElement, callbacks: HudCallbacks) {
    this.root = root;
    this.callbacks = callbacks;
    this.mountSkeleton();
  }

  getCanvasHost(): HTMLElement {
    return this.canvasHostA;
  }

  getAstroCanvasHost(): HTMLElement {
    return this.canvasHostC;
  }

  getEarthCanvasHost(): HTMLElement {
    return this.canvasHostB;
  }

  getLifeCanvasHost(): HTMLElement {
    return this.canvasHostD;
  }

  getPortalModalRoot(): HTMLElement {
    return this.root.querySelector('#portal-modal-root') as HTMLElement;
  }

  setSessionInfo(session: ActiveSessionContext, studentRecord: StudentSessionRecord | null): void {
    this.session = session;
    this.studentRecord = studentRecord;
  }

  setSculptSign(s: 1 | -1): void {
    this.sculptSign = s;
  }

  setSelectedId(id: string | null): void {
    this.selectedId = id;
  }

  setArmedTool(type: ApparatusType | null, label?: string): void {
    this.armedTool = type;
    this.armedToolLabel = type ? label ?? type : null;
  }

  setRoomTab(roomId: RoomId): void {
    this.currentRoomTab = roomId;
  }

  setAdventureSnapshot(snap: AdventureStateSnapshot): void {
    this.adventureSnap = snap;
  }

  openWebStationModal(kind: WebStationKind | null): void {
    this.openStationModal = kind;
  }

  private syncUnityStageVisibility(): void {
    const stage = this.root.querySelector('#unity-hq-stage') as HTMLElement | null;
    const iframe = this.root.querySelector('#unity-hq-iframe') as HTMLIFrameElement | null;
    if (!stage || !iframe) return;
    if (this.unityHqOpen) {
      stage.style.display = 'flex';
      if (!iframe.getAttribute('src')) {
        iframe.setAttribute('src', '/unity-hq/index.html');
      }
    } else {
      stage.style.display = 'none';
    }
  }

  private mountSkeleton(): void {
    this.root.innerHTML = `
      <div class="app-shell">
        <header class="topbar">
          <div class="brand">
            <img src="/textures/kid-scientist-portrait.jpg" alt="어린이 과학자" style="width:40px;height:40px;border-radius:50%;object-fit:cover;border:2px solid #ff922b;box-shadow:0 2px 6px rgba(0,0,0,0.15)" />
            <span>신나는 3D 과학실</span>
            <small>초등 탐구실</small>
          </div>
          <nav class="tab-group" id="room-tabs"></nav>
          <div class="action-group" id="top-actions"></div>
        </header>
        <main class="workspace">
          <aside class="sidebar left" id="left-panel"></aside>
          <section class="viewport-col">
            <div class="task-banner" id="task-banner"></div>
            <div class="canvas-host" id="canvas-host-wrapper">
              <div id="canvas-host-a" style="position:absolute;inset:0"></div>
              <div id="canvas-host-c" style="position:absolute;inset:0;display:none"></div>
              <div id="canvas-host-b" style="position:absolute;inset:0;display:none"></div>
              <div id="canvas-host-d" style="position:absolute;inset:0;display:none"></div>
              <div id="tap-place-banner-slot"></div>
              <div id="adventure-overlay-slot"></div>
              <div class="telemetry-pill" id="telemetry-pill"></div>
              <div class="viewport-overlay-bar" id="viewport-bar"></div>
              <div id="planned-overlay"></div>
            </div>
            <div class="astro-ground-strip" id="astro-ground-strip" style="display:none">
              <canvas id="astro-sky-cv" width="320" height="126"></canvas>
              <canvas id="astro-moon-cv" width="210" height="126"></canvas>
              <canvas id="astro-north-cv" width="210" height="126"></canvas>
            </div>
          </section>
          <aside class="sidebar right" id="right-panel"></aside>
          <section class="unity-hq-stage" id="unity-hq-stage" style="display:none">
            <div class="unity-hq-toolbar">
              <div>
                <div class="unity-hq-toolbar-title">🎮 Unity 6 고품질 모드 · 어린이 과학자 3D 탐험실</div>
                <small style="color:#5c4c7a;font-weight:700">WASD/방향키 또는 바닥 클릭으로 이동 · 칠판·도구함·실험 책상·수레 트랙·관찰 기록대 앞에서 [E] 또는 큰 버튼 클릭!</small>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                <button class="btn sm grape" id="btn-unity-fullscreen">🖥️ 전체 화면</button>
                <button class="btn sm primary" id="btn-unity-back">🧪 기본 과학실로 돌아가기</button>
              </div>
            </div>
            <iframe id="unity-hq-iframe" class="unity-hq-frame" title="Unity 6 고품질 어린이 과학자 탐험실" allow="fullscreen"></iframe>
          </section>
        </main>
        <div id="modal-root"></div>
        <div id="station-modal-root"></div>
        <div id="failure-modal-root"></div>
        <div id="portal-modal-root"></div>
      </div>
    `;
    this.canvasHostA = this.root.querySelector('#canvas-host-a') as HTMLElement;
    this.canvasHostC = this.root.querySelector('#canvas-host-c') as HTMLElement;
    this.canvasHostB = this.root.querySelector('#canvas-host-b') as HTMLElement;
    this.canvasHostD = this.root.querySelector('#canvas-host-d') as HTMLElement;
    this.astroGroundStrip = this.root.querySelector('#astro-ground-strip') as HTMLElement;

    this.root.querySelector('#btn-unity-back')?.addEventListener('click', () => {
      this.unityHqOpen = false;
      this.syncUnityStageVisibility();
      this.callbacks.onSwitchRoomTab(this.currentRoomTab);
    });

    this.root.querySelector('#btn-unity-fullscreen')?.addEventListener('click', () => {
      const iframe = this.root.querySelector('#unity-hq-iframe') as HTMLIFrameElement | null;
      iframe?.requestFullscreen?.();
    });

    // Support drag-and-drop from tool cabinet onto the 3D Lab A canvas!
    this.canvasHostA.addEventListener('dragover', (e) => e.preventDefault());
    this.canvasHostA.addEventListener('drop', (e) => {
      e.preventDefault();
      const rawType = e.dataTransfer?.getData('text/lab-tool') as ApparatusType | undefined;
      const rawLabel = e.dataTransfer?.getData('text/lab-label') || undefined;
      if (rawType) {
        this.callbacks.onCommand({
          action: 'spawn',
          source: 'drag',
          apparatusType: rawType,
          count: 1,
          label: rawLabel
        });
      }
    });
  }

  render(
    stateA: RoomState,
    stateC: AstronomyState,
    stateB: EarthState,
    stateD: LifeState,
    canUndoA: boolean,
    canUndoC: boolean,
    canUndoB: boolean,
    canUndoD: boolean
  ): void {
    const tab = this.currentRoomTab;
    this.canvasHostA.style.display = tab === 'A' ? 'block' : 'none';
    this.canvasHostC.style.display = tab === 'C' ? 'block' : 'none';
    this.canvasHostB.style.display = tab === 'B' ? 'block' : 'none';
    this.canvasHostD.style.display = tab === 'D' ? 'block' : 'none';
    this.astroGroundStrip.style.display = tab === 'C' ? 'grid' : 'none';

    const canUndo = tab === 'C' ? canUndoC : tab === 'B' ? canUndoB : tab === 'D' ? canUndoD : canUndoA;
    this.renderTopBar(stateA, stateC, stateB, stateD, canUndo);
    this.renderTaskBanner(stateA, stateC, stateB, stateD);

    if (tab === 'C') {
      renderAstroLeftPanel(
        this.root.querySelector('#left-panel')!,
        stateC,
        this.callbacks.onAstroCommand,
        this.callbacks.onFocusEarth,
        this.callbacks.onResetAstroCamera
      );
      renderAstroRightPanel(
        this.root.querySelector('#right-panel')!,
        stateC,
        this.callbacks.onAstroCommand,
        this.callbacks.onCopySunlightToB
      );
      this.renderAstroTelemetry(stateC);
      const skyCv = this.root.querySelector('#astro-sky-cv') as HTMLCanvasElement;
      const moonCv = this.root.querySelector('#astro-moon-cv') as HTMLCanvasElement;
      const northCv = this.root.querySelector('#astro-north-cv') as HTMLCanvasElement;
      drawGroundObserverCanvases(skyCv, moonCv, northCv, stateC);
    } else if (tab === 'B') {
      renderEarthLeftPanel(
        this.root.querySelector('#left-panel')!,
        stateB,
        this.sculptSign,
        this.callbacks.onToggleSculptSign,
        this.callbacks.onEarthCommand,
        this.callbacks.onResetEarthCamera
      );
      renderEarthRightPanel(
        this.root.querySelector('#right-panel')!,
        stateB,
        this.callbacks.onEarthCommand,
        this.callbacks.onImportSunlightIntoB,
        this.callbacks.onExportWeatherToD
      );
      this.renderEarthTelemetry(stateB);
    } else if (tab === 'D') {
      renderLifeLeftPanel(
        this.root.querySelector('#left-panel')!,
        stateD,
        this.callbacks.onLifeCommand,
        this.callbacks.onResetLifeCamera,
        this.callbacks.anatomyActions
      );
      renderLifeRightPanel(
        this.root.querySelector('#right-panel')!,
        stateD,
        this.callbacks.onLifeCommand,
        this.callbacks.onImportWeatherIntoD,
        this.callbacks.anatomyActions
      );
      this.renderLifeTelemetry(stateD);
    } else {
      this.renderLeftPanel(stateA);
      this.renderTelemetryAndOverlay(stateA);
      this.renderRightPanel(stateA);
    }
    this.renderTeacherModal(stateA, stateC, stateB, stateD);
    this.renderStationModal(stateA);
    this.renderFailureModal(stateA.activeFailure);
  }

  private renderTopBar(
    stateA: RoomState,
    stateC: AstronomyState,
    stateB: EarthState,
    stateD: LifeState,
    canUndo: boolean
  ): void {
    const tab = this.currentRoomTab;
    const activeMode = tab === 'C' ? stateC.mode : tab === 'B' ? stateB.mode : tab === 'D' ? stateD.mode : stateA.mode;
    const tabsEl = this.root.querySelector('#room-tabs')!;
    const roomOrder: RoomId[] = ['A', 'C', 'B', 'D'];
    tabsEl.innerHTML =
      roomOrder
        .map((rid) => {
          const meta = ROOM_META[rid];
          const active =
            !this.unityHqOpen &&
            this.currentRoomTab === rid &&
            !(rid === 'D' && stateD.viewMode === 'anatomy_health')
              ? 'active'
              : '';
          return `<button class="btn room-tab-btn ${active}" data-room="${rid}">${ROOM_ICONS[rid]} ${meta.name}</button>`;
        })
        .join('') +
      `<button class="btn room-tab-btn ${!this.unityHqOpen && this.currentRoomTab === 'D' && stateD.viewMode === 'anatomy_health' ? 'active' : ''}" id="btn-living-anatomy-tab">🫀 인체구조모형</button>` +
      `<button class="btn room-tab-btn ${this.unityHqOpen ? 'grape' : ''}" id="btn-unity-hq-tab">🎮 고품질 모드 (Unity)</button>`;

    tabsEl.querySelectorAll('[data-room]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rid = btn.getAttribute('data-room') as RoomId;
        this.unityHqOpen = false;
        this.syncUnityStageVisibility();
        this.currentRoomTab = rid;
        this.callbacks.onSwitchRoomTab(rid);
      });
    });

    tabsEl.querySelector('#btn-living-anatomy-tab')?.addEventListener('click', () => {
      this.unityHqOpen = false;
      this.syncUnityStageVisibility();
      this.currentRoomTab = 'D';
      this.callbacks.onOpenLivingAnatomy();
    });

    tabsEl.querySelector('#btn-unity-hq-tab')?.addEventListener('click', () => {
      this.unityHqOpen = true;
      this.syncUnityStageVisibility();
      this.renderTopBar(stateA, stateC, stateB, stateD, canUndo);
    });

    const actionsEl = this.root.querySelector('#top-actions')!;
    const modes: Array<[LabMode, string]> = [
      ['free', '자유 실험'],
      ['practice', '연습'],
      ['assessment', '평가']
    ];
    const isStudent = this.session.role === 'student';
    const roleLabel =
      isStudent
        ? `🎒 ${this.session.studentNumber}번 ${this.session.studentName}`
        : this.session.role === 'teacher'
        ? `👩‍🏫 ${this.session.teacherName}`
        : '🏫 학급 입장';

    actionsEl.innerHTML = `
      <button class="btn sm primary" id="btn-open-portal">${roleLabel}</button>
      ${
        isStudent
          ? ''
          : modes
              .map(
                ([m, lbl]) =>
                  `<button class="btn sm ${activeMode === m ? 'active' : ''}" data-mode="${m}">${lbl}</button>`
              )
              .join('')
      }
      <div class="quality-pill" role="group" aria-label="화면 화질 모드">
        <button class="${this.graphicsQuality === 'high' ? 'active-hq' : ''}" data-quality="high" title="스튜디오 반사광·유리 광택·부드러운 그림자">✨ 고품질</button>
        <button class="${this.graphicsQuality === 'standard' ? 'active-std' : ''}" data-quality="standard" title="균형 잡힌 일반 화질">⚡ 일반</button>
        <button class="${this.graphicsQuality === 'low' ? 'active-low' : ''}" data-quality="low" title="스마트패드 배터리 절약 모드">🔋 저사양</button>
      </div>
      <button class="btn sm" id="btn-undo" ${canUndo ? '' : 'disabled'}>↩️ 되돌리기</button>
      ${isStudent ? '' : '<button class="btn sm grape" id="btn-teacher">📊 평가표</button>'}
      <button class="btn sm danger" id="btn-reset">🔄 처음부터</button>
    `;

    actionsEl.querySelector('#btn-open-portal')?.addEventListener('click', () => {
      this.callbacks.onOpenPortal(isStudent ? 'student' : 'teacher');
    });

    actionsEl.querySelectorAll('[data-mode]').forEach((b) => {
      b.addEventListener('click', () => {
        const m = b.getAttribute('data-mode') as LabMode;
        if (tab === 'C') this.callbacks.onAstroCommand({ action: 'set_mode', mode: m });
        else if (tab === 'B') this.callbacks.onEarthCommand({ action: 'set_mode', mode: m });
        else if (tab === 'D') this.callbacks.onLifeCommand({ action: 'set_mode', mode: m });
        else this.callbacks.onCommand({ action: 'set_mode', source: 'ui', mode: m });
      });
    });
    actionsEl.querySelectorAll('[data-quality]').forEach((b) => {
      b.addEventListener('click', () => {
        const q = b.getAttribute('data-quality') as GraphicsQuality;
        this.graphicsQuality = q;
        this.callbacks.onSetGraphicsQuality(q);
      });
    });
    actionsEl.querySelector('#btn-undo')?.addEventListener('click', () => this.callbacks.onUndo());
    actionsEl.querySelector('#btn-teacher')?.addEventListener('click', () => {
      this.teacherModalOpen = true;
      this.renderTeacherModal(stateA, stateC, stateB, stateD);
    });
    actionsEl.querySelector('#btn-reset')?.addEventListener('click', () => {
      if (window.confirm('현재 실험실만 초기 상태로 되돌릴까요? (저장된 관찰 기록과 다른 방 상태는 보존됩니다)')) {
        if (tab === 'C') this.callbacks.onAstroCommand({ action: 'reset_room', confirmReset: true });
        else if (tab === 'B') this.callbacks.onEarthCommand({ action: 'reset_room', confirmReset: true });
        else if (tab === 'D') this.callbacks.onLifeCommand({ action: 'reset_room', confirmReset: true });
        else this.callbacks.onCommand({ action: 'reset_room', source: 'ui', confirmReset: true });
      }
    });
  }

  private renderTaskBanner(
    stateA: RoomState,
    stateC: AstronomyState,
    stateB: EarthState,
    stateD: LifeState
  ): void {
    const el = this.root.querySelector('#task-banner')!;
    const roomTasks = getTasksForRoom(this.currentRoomTab);
    const activeTaskId =
      this.currentRoomTab === 'C'
        ? stateC.activeTaskId
        : this.currentRoomTab === 'B'
        ? stateB.activeTaskId
        : this.currentRoomTab === 'D'
        ? stateD.activeTaskId
        : stateA.activeTaskId;
    const activeView = toStudentTaskView(activeTaskId);

    el.innerHTML = `
      <div>
        <div class="task-question"><span class="task-chip">오늘의 탐구</span> ${activeView.question}</div>
        <small style="color: var(--muted);font-weight:700">
          ${activeView.id} · ${activeView.unit} · 다른 주제를 골라도 실험대 위 도구는 그대로 남아요!
        </small>
      </div>
      <select id="task-select" aria-label="탐구 주제 선택">
        ${roomTasks
          .map(
            (t) =>
              `<option value="${t.id}" ${t.id === activeTaskId ? 'selected' : ''}>${t.id} · ${t.q}</option>`
          )
          .join('')}
      </select>
    `;

    const sel = el.querySelector('#task-select') as HTMLSelectElement;
    sel.addEventListener('change', () => {
      if (this.currentRoomTab === 'C') {
        this.callbacks.onAstroCommand({ action: 'switch_task', taskId: sel.value });
      } else if (this.currentRoomTab === 'B') {
        this.callbacks.onEarthCommand({ action: 'switch_task', taskId: sel.value });
      } else if (this.currentRoomTab === 'D') {
        this.callbacks.onLifeCommand({ action: 'switch_task', taskId: sel.value });
      } else {
        this.callbacks.onCommand({ action: 'switch_task', source: 'ui', taskId: sel.value });
      }
    });
  }

  private renderLifeTelemetry(stateD: LifeState): void {
    const plant = evaluatePlantGrowth(stateD.expWater, stateD.expLight, stateD.plantDayIdx);
    const fw = analyzeFoodWeb(stateD.foodWebLinks);
    const pill = this.root.querySelector('#telemetry-pill')!;
    pill.innerHTML = `
      <div><b>생명과학실 · tick ${stateD.tick}</b> (${stateD.branchId})</div>
      <div>화분: 실험 ${plant.pots[0].height_cm}cm(${plant.pots[0].leafStateKo}) / 기준 ${plant.pots[1].height_cm}cm</div>
      <div>먹이 그물: 고유 생물 ${fw.uniqueOrganismCount}종 · 팔 ${stateD.elbowAngle_deg}°</div>
      <small style="color:#a7ffeb">고정 표본·예시 자료 (실제 관찰 별도 확인)</small>
    `;
    const bar = this.root.querySelector('#viewport-bar')!;
    bar.innerHTML = '';
    const plannedEl = this.root.querySelector('#planned-overlay')!;
    plannedEl.innerHTML = '';
  }

  private renderEarthTelemetry(stateB: EarthState): void {
    const er = computeErosionMetrics(stateB.slopeStep, stateB.flowStep, stateB.timeStep);
    const pill = this.root.querySelector('#telemetry-pill')!;
    pill.innerHTML = `
      <div><b>지구환경실 · tick ${stateB.tick}</b> (${stateB.branchId})</div>
      <div>보존 합계: ${er.remain.toFixed(1)} + ${er.deposit.toFixed(1)} + ${er.out.toFixed(1)} = <b>100.0</b></div>
      <div>지층 ${stateB.strataLayers.length}층 (회전 ${stateB.strataRotation_deg.toFixed(0)}°)</div>
      <small style="color:#a7ffeb">지형 클릭 시 조각 가능</small>
    `;
    const bar = this.root.querySelector('#viewport-bar')!;
    bar.innerHTML = '';
    const plannedEl = this.root.querySelector('#planned-overlay')!;
    plannedEl.innerHTML = '';
  }

  private renderAstroTelemetry(stateC: AstronomyState): void {
    const pill = this.root.querySelector('#telemetry-pill')!;
    pill.innerHTML = `
      <div><b>천체 조작실 · tick ${stateC.tick}</b> (${stateC.branchId})</div>
      <div>축 ${stateC.axialTilt_deg.toFixed(2)}° · 공전 ${stateC.orbitAngle_deg.toFixed(0)}° · 자전 ${stateC.spinAngle_deg.toFixed(0)}°</div>
      <div>위도 ${stateC.observerLat_deg.toFixed(0)}° · 달 이각 ${stateC.moonAngle_deg.toFixed(0)}°</div>
      <small style="color:#a7ffeb">카메라 회전 시 달 위상·고도 불변</small>
    `;
    const bar = this.root.querySelector('#viewport-bar')!;
    bar.innerHTML = '';
    const plannedEl = this.root.querySelector('#planned-overlay')!;
    plannedEl.innerHTML = '';
  }

  private renderLeftPanel(state: RoomState): void {
    const el = this.root.querySelector('#left-panel')!;
    const studentView = toStudentTaskView(state.activeTaskId);
    const recommended = new Set(studentView.recommendedTools);

    el.innerHTML = `
      <div class="card">
        <h3>💬 말로 도구 꺼내기</h3>
        <div class="chat-row">
          <input id="chat-input" type="text" placeholder="예: 비커 두 개, 스포이트" aria-label="실험 도구 요청" />
          <button class="btn primary sm" id="chat-send">꺼내기</button>
        </div>
        <div class="notice">${this.chatFeedback}</div>
        ${
          this.disambiguation
            ? `<div class="inspector-row" id="disambig-list">
                ${this.disambiguation
                  .map(
                    (opt, idx) =>
                      `<button class="btn sm" data-disambig="${idx}">${opt.label}</button>`
                  )
                  .join('')}
              </div>`
            : ''
        }
      </div>

      <div class="card">
        <h3>🧰 도구 꺼내기 <small>톡 누르고 실험대 클릭!</small></h3>
        <div class="tool-grid" id="tool-grid">
          ${CABINET_TOOLS.map((t) => {
            const cls = [
              'tool-tile',
              recommended.has(t.type) ? 'recommended' : '',
              this.armedTool === t.type ? 'armed' : ''
            ]
              .filter(Boolean)
              .join(' ');
            return `<button class="${cls}" draggable="true" data-tool="${t.type}" data-label="${t.label}">
              ${
                t.thumb
                  ? `<img class="tool-photo" src="${t.thumb}" alt="${t.label}" loading="lazy" />`
                  : `<span class="tool-emoji">${t.emoji}</span>`
              }
              <span>${t.label}</span>
              ${recommended.has(t.type) ? '<small style="color:var(--primary-dark)">⭐ 추천</small>' : ''}
            </button>`;
          }).join('')}
        </div>
      </div>

      <div class="card">
        <h3>📋 실험대 위 도구 (${state.objects.length}) <small>🗑️로 치우기</small></h3>
        <div class="inspector-row" id="obj-list">
          ${state.objects
            .map((o) => {
              const liqMass = o.contents
                .filter((c) => isLiquidSpecies(c.speciesId))
                .reduce((s, c) => s + c.mass_g, 0);
              const totalM = getContentsMass_g(o);
              const amtLabel =
                totalM < 0.05 ? '비어 있음' : liqMass >= totalM * 0.5 ? `${liqMass.toFixed(0)} mL` : `${totalM.toFixed(1)} g`;
              return `<div style="display:flex;gap:6px;width:100%">
                <button class="btn sm ${this.selectedId === o.id ? 'active' : ''}" data-pick="${o.id}" style="flex:1;justify-content:space-between">
                  <span>${o.label}</span>
                  <small style="font-family:var(--font-body);font-weight:700">${amtLabel}</small>
                </button>
                <button class="btn sm danger" data-remove="${o.id}" title="${o.label} 실험대에서 치우기" aria-label="${o.label} 치우기" style="padding:0 12px">🗑️</button>
              </div>`;
            })
            .join('')}
        </div>
      </div>

      <details class="card">
        <summary style="cursor:pointer;font-family:var(--font-display);font-size:16px;color:#c85a12">📖 실험 조작·애니메이션 안내도 보기</summary>
        <img src="/textures/lab-action-flow.svg" alt="3D 실험 도구 상호작용 및 애니메이션 안내도" style="width:100%;border-radius:14px;border:2px solid var(--border)" />
      </details>
    `;

    // Chat submit
    const chatInput = el.querySelector('#chat-input') as HTMLInputElement;
    const submitChat = () => {
      const parsed = parseToolChat(chatInput.value);
      this.chatFeedback = parsed.message;
      chatInput.value = '';
      if (parsed.status === 'command' && parsed.command) {
        this.disambiguation = null;
        this.callbacks.onCommand(parsed.command);
      } else if (parsed.status === 'ambiguous' && parsed.candidates) {
        this.disambiguation = parsed.candidates;
        this.renderLeftPanel(state);
      } else {
        this.disambiguation = null;
        this.renderLeftPanel(state);
      }
    };
    el.querySelector('#chat-send')?.addEventListener('click', submitChat);
    chatInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') submitChat();
    });

    // Disambiguation pick
    el.querySelectorAll('[data-disambig]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-disambig'));
        const opt = this.disambiguation?.[idx];
        this.disambiguation = null;
        if (opt) {
          this.chatFeedback = `${opt.label}을(를) 실험대에 놓았습니다.`;
          this.callbacks.onCommand(opt.command);
        }
      });
    });

    // Tool cabinet drag & tap-to-place
    el.querySelectorAll('[data-tool]').forEach((tile) => {
      const type = tile.getAttribute('data-tool') as ApparatusType;
      const label = tile.getAttribute('data-label') || type;
      tile.addEventListener('dragstart', (ev) => {
        const de = ev as DragEvent;
        de.dataTransfer?.setData('text/lab-tool', type);
        de.dataTransfer?.setData('text/lab-label', label);
      });
      tile.addEventListener('click', () => {
        if (this.armedTool === type) {
          this.armedTool = null;
          this.armedToolLabel = null;
          this.callbacks.onArmTapPlace(null);
        } else {
          this.armedTool = type;
          this.armedToolLabel = label;
          this.callbacks.onArmTapPlace(type, label);
        }
        this.renderLeftPanel(state);
        this.renderTelemetryAndOverlay(state);
      });
    });

    // Pick object from list
    el.querySelectorAll('[data-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.callbacks.onSelectObject(btn.getAttribute('data-pick'));
      });
    });

    // Remove / put away object cleanly from lab bench!
    el.querySelectorAll('[data-remove]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-remove');
        if (!id) return;
        if (this.selectedId === id) this.callbacks.onSelectObject(null);
        this.callbacks.onCommand({ action: 'remove', source: 'ui', id });
      });
    });
  }

  private renderTelemetryAndOverlay(state: RoomState): void {
    const bannerSlot = this.root.querySelector('#tap-place-banner-slot');
    if (bannerSlot) {
      bannerSlot.innerHTML = this.armedTool
        ? `<div class="tap-place-banner">👆 <b>${this.armedToolLabel ?? '도구'}</b> 놓을 곳을 실험대에서 톡! 누르세요</div>`
        : '';
    }

    const advSlot = this.root.querySelector('#adventure-overlay-slot');
    if (advSlot) {
      if (this.currentRoomTab !== 'A') {
        advSlot.innerHTML = '';
      } else {
        const exp = this.adventureSnap.exploreMode;
        const near = this.adventureSnap.nearbyStation;
        const carry = this.adventureSnap.carried;
        const promptText =
          near?.kind === 'workbench' && carry
            ? `[E] 📦 ${carry.labelKo} 내려놓고 실험 시작!`
            : near
            ? `[E] ${near.promptKo}`
            : '';

        advSlot.innerHTML = `
          <div class="adv-mode-pill">
            <button class="btn sm ${exp ? 'active' : ''}" id="btn-adv-explore">🚶 교실 탐험 (캐릭터 조종)</button>
            <button class="btn sm ${!exp ? 'primary' : ''}" id="btn-adv-bench">🔬 실험 책상 집중</button>
          </div>
          ${
            exp
              ? `<div class="adv-dpad" id="adv-dpad">
                  <button data-dx="0" data-dy="1" style="left:54px;top:0">앞</button>
                  <button data-dx="0" data-dy="-1" style="left:54px;top:106px">뒤</button>
                  <button data-dx="-1" data-dy="0" style="left:0;top:53px">왼</button>
                  <button data-dx="1" data-dy="0" style="left:108px;top:53px">오른</button>
                </div>
                <div class="adv-carry-pill">🎒 손에 든 도구: <b>${carry ? carry.labelKo : '없음'}</b></div>
                ${
                  near
                    ? `<button class="btn active adv-interact-prompt" id="btn-adv-interact">${promptText}</button>`
                    : ''
                }`
              : ''
          }
        `;

        advSlot.querySelector('#btn-adv-explore')?.addEventListener('click', () => this.callbacks.onSetExploreMode(true));
        advSlot.querySelector('#btn-adv-bench')?.addEventListener('click', () => this.callbacks.onSetExploreMode(false));
        advSlot.querySelector('#btn-adv-interact')?.addEventListener('click', () => this.callbacks.onAdventureInteract());
        advSlot.querySelectorAll('#adv-dpad button').forEach((b) => {
          const dx = Number(b.getAttribute('data-dx'));
          const dy = Number(b.getAttribute('data-dy'));
          const start = (ev: Event) => {
            ev.preventDefault();
            this.callbacks.onAdventureDpad(dx, dy);
          };
          const stop = () => this.callbacks.onAdventureDpad(0, 0);
          b.addEventListener('pointerdown', start);
          b.addEventListener('pointerup', stop);
          b.addEventListener('pointerleave', stop);
          b.addEventListener('pointercancel', stop);
        });
      }
    }

    const pill = this.root.querySelector('#telemetry-pill')!;
    const sysMass = getSystemContentsMass_g(state.objects, state.environment);
    const cart = state.objects.find((o) => o.id === 'cart-1');
    const gas = state.objects.find((o) => o.id === 'gas-1');
    const scale = state.objects.find((o) => o.id === 'scale-1');
    const qLabel =
      this.graphicsQuality === 'high' ? '✨ 고품질' : this.graphicsQuality === 'standard' ? '⚡ 일반' : '🔋 저사양';
    pill.innerHTML = `
      <div style="font-family:var(--font-display);font-size:15px;color:#c85a12">📊 실험실 측정판 · ${qLabel}</div>
      <div>⚖️ 저울 무게: <b>${(scale?.meta.lastReading_g ?? 0).toFixed(1)} g</b></div>
      <div>🫧 모인 기체(CO₂): <b>${(gas?.meta.collectedGasVolume_mL ?? 0).toFixed(1)} mL</b></div>
      ${cart ? `<div>🚗 수레 빠르기 변화: <b>${(cart.meta.accel_m_s2 ?? 0).toFixed(2)} m/s²</b></div>` : ''}
      <small style="color:var(--muted)">전체 질량 보존: ${sysMass.toFixed(2)} g</small>
    `;

    const bar = this.root.querySelector('#viewport-bar')!;
    bar.innerHTML = `
      <button class="btn sm" id="btn-focus">🔍 가까이 보기</button>
      <button class="btn sm" id="btn-cam-reset">🏠 원래 시점</button>
      <button class="btn sm primary" id="btn-step">▶️ 실험 10단계 진행</button>
      <button class="btn sm mint" id="btn-preset-c01">🫧 탄산 기체 예시</button>
      <button class="btn sm" id="btn-swap-mystery">🔀 시료 A/B 바꾸기</button>
    `;
    bar.querySelector('#btn-focus')?.addEventListener('click', () => this.callbacks.onFocusSelected());
    bar.querySelector('#btn-cam-reset')?.addEventListener('click', () => this.callbacks.onResetCamera());
    bar.querySelector('#btn-step')?.addEventListener('click', () =>
      this.callbacks.onCommand({ action: 'step_physics', source: 'ui', amount: 10 })
    );
    bar.querySelector('#btn-preset-c01')?.addEventListener('click', () => {
      // Runs 00_README.md Scenario A1: 5 mmol C2H4O2 + 3 mmol NaHCO3 into beaker-1 (on cart-1, 150g water)
      this.callbacks.onCommand({ action: 'set_param', source: 'ui', id: 'beaker-1', param: 'set_solute_mmol', speciesId: 'C2H4O2', value: 5 });
      this.callbacks.onCommand({ action: 'set_param', source: 'ui', id: 'beaker-1', param: 'set_solute_mmol', speciesId: 'NaHCO3', value: 3 });
    });
    bar.querySelector('#btn-swap-mystery')?.addEventListener('click', () =>
      this.callbacks.onCommand({ action: 'swap_mystery_labels', source: 'ui' })
    );

    const plannedEl = this.root.querySelector('#planned-overlay')!;
    plannedEl.innerHTML = '';
  }

  private renderRightPanel(state: RoomState): void {
    const el = this.root.querySelector('#right-panel')!;
    const selected = this.selectedId ? state.objects.find((o) => o.id === this.selectedId) ?? null : null;
    const latestNotice = state.statusLog[0];

    const feedbackBanner =
      this.session.role === 'student' && this.studentRecord?.teacherFeedbackKo
        ? `<div class="notice" style="background:#e8f4ff;border-color:#5b9bd5;color:#0e3d6b">
            <b>선생님 피드백 (${this.studentRecord.teacherConfirmedLevel ?? this.studentRecord.recommendedLevel})</b>
            <div>${this.studentRecord.teacherFeedbackKo}</div>
           </div>`
        : '';

    const mistakeBadge =
      state.mistakes.length > 0
        ? `<details class="card">
            <summary style="cursor:pointer;font-weight:700;color:var(--danger)">실험 실수·실패 진단 기록 (${state.mistakes.length}건)</summary>
            ${state.mistakes
              .slice(0, 5)
              .map(
                (m) => `<div class="notice ${m.severity === 'failure' ? 'blocked' : 'warning'}">
                  <b>${m.titleKo}</b>
                  <div>${m.whyFailedKo}</div>
                  <small>해결: ${m.howToFixKo}</small>
                </div>`
              )
              .join('')}
          </details>`
        : '';

    el.innerHTML = `
      ${feedbackBanner}
      ${
        latestNotice
          ? `<div class="notice ${latestNotice.severity}">${latestNotice.message}</div>`
          : ''
      }
      ${mistakeBadge}
      <div class="card" id="inspector-card">
        <h3>🖐️ 선택한 도구 사용하기</h3>
        ${selected ? this.buildInspectorHtml(selected, state) : '<p style="margin:0;color:var(--muted);font-weight:700">👆 3D 실험대 위의 도구를 톡! 눌러서 바로 실험해 보세요!</p>'}
      </div>

      <div class="card">
        <h3>📝 관찰 노트 (${state.observations.length})</h3>
        ${
          state.activeTaskId === '6-1-01'
            ? `<div class="inspector-row">
                <label style="flex:1;font-weight:700">시료 A 판정
                  <select id="cls-a" style="width:100%">
                    <option value="">고르기</option>
                    <option value="산성">산성</option>
                    <option value="염기성">염기성</option>
                    <option value="중성">중성</option>
                  </select>
                </label>
                <label style="flex:1;font-weight:700">시료 B 판정
                  <select id="cls-b" style="width:100%">
                    <option value="">고르기</option>
                    <option value="산성">산성</option>
                    <option value="염기성">염기성</option>
                    <option value="중성">중성</option>
                  </select>
                </label>
              </div>`
            : ''
        }
        <textarea id="obs-note" rows="3" placeholder="색이 어떻게 변했나요? 무게나 기체는 어땠는지 적어 보세요!" style="width:100%;border:2px solid var(--border);border-radius:14px;padding:10px;font-size:15px"></textarea>
        <button class="btn lg mint" id="btn-save-obs">💾 관찰 기록 저장하기</button>
        <div style="display:flex;flex-direction:column;gap:6px;max-height:200px;overflow-y:auto">
          ${state.observations
            .slice(0, 6)
            .map(
              (o) => `<div class="obs-item">
                <b>[${o.taskId} · tick ${o.tick}]</b> ${o.studentNote}
                ${o.classification ? `<div>분류: ${Object.entries(o.classification).map(([k, v]) => `${k}=${v}`).join(', ')}</div>` : ''}
              </div>`
            )
            .join('')}
        </div>
      </div>

      <details class="card">
        <summary style="cursor:pointer;font-weight:700;color:var(--primary-dark)">교과 밖 자유 탐구 설명 카드</summary>
        ${EXTRA_INQUIRY_CARDS.map(
          (c) => `<div class="obs-item"><b>${c.title}</b><div>${c.summary}</div></div>`
        ).join('')}
      </details>
    `;

    this.bindInspectorEvents(el, selected, state);

    el.querySelector('#btn-save-obs')?.addEventListener('click', () => {
      const noteEl = el.querySelector('#obs-note') as HTMLTextAreaElement;
      const clsA = (el.querySelector('#cls-a') as HTMLSelectElement | null)?.value;
      const clsB = (el.querySelector('#cls-b') as HTMLSelectElement | null)?.value;
      const classification: Record<string, string> | undefined =
        clsA || clsB ? { '시료 A': clsA || '미선택', '시료 B': clsB || '미선택' } : undefined;
      this.callbacks.onCommand({
        action: 'record_observation',
        source: 'ui',
        note: noteEl.value,
        classification
      });
    });
  }

  private buildInspectorHtml(obj: LabObject, state: RoomState): string {
    const contentsMass = getContentsMass_g(obj);
    const totalMass = getRecursiveTotalMass_g(obj.id, state.objects);
    const tempC = kelvinToCelsius(obj.temp_K);
    const vessels = state.objects.filter(
      (o) => o.id !== obj.id && ['beaker', 'cup', 'evaporating_dish', 'funnel'].includes(o.type)
    );
    const mounts = state.objects.filter(
      (o) => o.id !== obj.id && ['cart', 'scale', 'hotplate'].includes(o.type)
    );

    const ind = obj.meta.indicatorColor;
    const indBadge =
      ind && ind.family !== 'none'
        ? `<div class="swatch" style="background:${ind.hex}">${ind.labelKo} · 무늬(${ind.pattern})</div>
           <small style="color:var(--muted)">${ind.caveat}</small>`
        : '';

    const contentsText =
      obj.contents.length === 0
        ? '비어 있음'
        : obj.contents.map((c) => formatSpeciesAmountForStudent(c.speciesId, c.mass_g)).join(', ');

    let specificControls = '';

    if (['beaker', 'cup', 'evaporating_dish'].includes(obj.type)) {
      specificControls = `
        <div class="step-box">
          <div class="step-title">🧪 자주 쓰는 시료 바로 넣기</div>
          <div class="quick-action-grid">
            <button class="quick-chip-btn" data-quick-add="H2O">💧 물 넣기<small>+20 mL</small></button>
            <button class="quick-chip-btn" data-quick-add="RED_CABBAGE_IND">🟣 양배추 지시약<small>+5 mL</small></button>
            <button class="quick-chip-btn" data-quick-add="VINEGAR_SIM">🍋 식초 (산성)<small>+20 mL</small></button>
            <button class="quick-chip-btn" data-quick-add="SOAP_SIM">🧼 비눗물 (염기성)<small>+20 mL</small></button>
            <button class="quick-chip-btn" data-quick-add="NaCl">🧂 소금 넣기<small>+5 g</small></button>
            <button class="quick-chip-btn" data-quick-add="OIL">🌻 식용유 넣기<small>+15 mL</small></button>
          </div>
          <div class="inspector-row">
            <select id="add-species-sel" style="flex:1">
              <option value="H2O">💧 물 (20 mL)</option>
              <option value="VINEGAR_SIM">🍋 가상 식초 · 산성 (20 mL)</option>
              <option value="SOAP_SIM">🧼 가상 비눗물 · 염기성 (20 mL)</option>
              <option value="RED_CABBAGE_IND">🟣 양배추 지시약 (5 mL)</option>
              <option value="STARCH_SOL">🥔 녹말 용액 (15 mL)</option>
              <option value="IODINE_SOL">🟤 아이오딘 용액 (3 mL)</option>
              <option value="LIMEWATER">🥛 석회수 (20 mL)</option>
              <option value="CUSO4_SOL">🔵 황산 구리 용액 (15 mL)</option>
              <option value="OIL">🌻 식용유 (15 mL)</option>
              <option value="NaCl">🧂 소금 · 고체 (5 g)</option>
              <option value="C12H22O11">🍬 설탕 · 고체 (10 g)</option>
              <option value="SiO2">🏖️ 모래 · 고체 (5 g)</option>
              <option value="BLEACH_SIM">⚠️ 염소계 표백제 · 안전 시료 (10 mL)</option>
            </select>
            <button class="btn sm primary" id="btn-add-species">넣기</button>
          </div>
        </div>
        <div class="quick-action-grid">
          <button class="btn sm" id="btn-stir">🥄 젓기</button>
          <button class="btn sm" id="btn-marble">🪨 대리석 넣기</button>
          <button class="btn sm" id="btn-evap">💨 물 증발</button>
          <button class="btn sm ${obj.meta.isSealed ? 'active' : ''}" id="btn-seal">${obj.meta.isSealed ? '🔓 뚜껑 열기' : '🔒 뚜껑 닫기'}</button>
        </div>
        <div class="inspector-row">
          <select id="pour-target" style="flex:1">
            ${vessels.map((v) => `<option value="${v.id}">${v.label}</option>`).join('')}
          </select>
          <button class="btn sm primary" id="btn-pour">🫗 20 mL 붓기</button>
        </div>
        <div class="inspector-row">
          <select id="mount-target" style="flex:1">
            <option value="">실험대 바닥</option>
            ${mounts.map((m) => `<option value="${m.id}" ${obj.containerId === m.id ? 'selected' : ''}>${m.label} 위에 올리기</option>`).join('')}
          </select>
          <button class="btn sm" id="btn-mount">⬆️ 올리기</button>
        </div>
      `;
    } else if (obj.type === 'dropper') {
      const sources = state.objects.filter((o) => ['reagent_bottle', 'cup', 'beaker'].includes(o.type));
      const targets = state.objects.filter((o) => ['cup', 'beaker', 'evaporating_dish'].includes(o.type));
      const fillVol = getContentsMass_g(obj);
      const filledPct = Math.min(100, Math.round((fillVol / Math.max(obj.capacity_mL, 5)) * 100));
      const statusBanner =
        fillVol > 0.05
          ? `<div class="notice" style="background:#e7f9f0;border-color:#20c997;color:#0b5d3f">
              <div style="font-family:var(--font-display);font-size:17px">✅ 스포이트 채워짐! (${contentsText})</div>
              <div style="margin-top:6px;height:12px;background:#c5f0dc;border-radius:99px;overflow:hidden">
                <div style="width:${Math.max(22, filledPct)}%;height:100%;background:linear-gradient(90deg,#1ec894,#0ea87a)"></div>
              </div>
              <small>이제 아래 <b>② 떨어뜨리기</b>에서 원하는 컵을 톡! 눌러 보세요.</small>
            </div>`
          : `<div class="notice warning">
              <div style="font-family:var(--font-display);font-size:17px">💧 스포이트가 비어 있어요!</div>
              <div>먼저 아래 <b>① 빨아들이기</b>에서 액체를 골라 톡! 누르세요.</div>
            </div>`;
      specificControls = `
        ${statusBanner}
        ${obj.meta.contaminationWarning ? `<div class="notice blocked">${obj.meta.contaminationWarning}</div>` : ''}
        <div class="step-box">
          <div class="step-title">① 어디서 빨아들일까? (+5 mL)</div>
          <div class="quick-action-grid">
            ${sources
              .slice(0, 6)
              .map(
                (s) =>
                  `<button class="quick-chip-btn" data-quick-dip="${s.id}">🟣 ${s.label}<small>빨아들이기</small></button>`
              )
              .join('')}
          </div>
        </div>
        <div class="step-box">
          <div class="step-title">② 어느 컵에 5방울 떨어뜨릴까?</div>
          <div class="quick-action-grid">
            ${targets
              .slice(0, 6)
              .map(
                (t) =>
                  `<button class="quick-chip-btn" data-quick-drop="${t.id}" style="${fillVol > 0.05 ? 'background:#eef8ff;border-color:#4ea5ff' : ''}">💧 ${t.label}<small>5방울 떨어뜨리기</small></button>`
              )
              .join('')}
          </div>
        </div>
        <button class="btn sm" id="btn-replace-dropper">✨ 새 스포이트로 바꾸기</button>
        <img src="/textures/dropper-guide.svg" alt="스포이트 채워짐 상태 비교 안내" style="width:100%;border-radius:14px;border:2px solid var(--border)" />
      `;
    } else if (obj.type === 'funnel') {
      const sources = state.objects.filter((o) => ['beaker', 'cup'].includes(o.type));
      const receivers = state.objects.filter((o) => ['evaporating_dish', 'beaker', 'cup'].includes(o.type));
      specificControls = `
        <div class="inspector-row">
          <select id="flt-src" style="flex:1">
            ${sources.map((s) => `<option value="${s.id}">${s.label}</option>`).join('')}
          </select>
          <select id="flt-dst" style="flex:1">
            ${receivers.map((r) => `<option value="${r.id}">${r.label}</option>`).join('')}
          </select>
        </div>
        <button class="btn lg primary" id="btn-filter">⏳ 거름종이로 걸러내기</button>
      `;
    } else if (obj.type === 'cart') {
      specificControls = `
        <div class="step-box">
          <div class="step-title">🚗 수레를 미는 힘: <b>${(obj.meta.netForce_N ?? 0).toFixed(1)} N</b></div>
          <input type="range" id="cart-force" min="0" max="5" step="0.5" value="${obj.meta.netForce_N ?? 1}" style="width:100%" />
          <div style="font-weight:700">가속도: ${(obj.meta.accel_m_s2 ?? 0).toFixed(2)} m/s² · 이동 거리: ${(obj.meta.position_m ?? 0).toFixed(2)} m</div>
          <button class="btn lg active" id="btn-push-cart-now">🚀 수레 밀어보기!</button>
        </div>
      `;
    } else if (obj.type === 'gas_collector') {
      const gTemp = kelvinToCelsius(obj.meta.gasTemp_K ?? obj.temp_K);
      specificControls = `
        <div class="step-box">
          <div class="step-title">🌡️ 기체 온도: <b>${gTemp.toFixed(1)} ℃</b></div>
          <input type="range" id="gas-temp" min="15" max="35" step="1" value="${gTemp.toFixed(0)}" style="width:100%" />
          <div style="font-weight:700">모인 기체 부피: <b>${(obj.meta.collectedGasVolume_mL ?? 0).toFixed(1)} mL</b></div>
        </div>
      `;
    } else if (obj.type === 'scale') {
      specificControls = `
        <div class="step-box">
          <div style="font-family:var(--font-display);font-size:22px;color:#1463c9">⚖️ ${(obj.meta.lastReading_g ?? 0).toFixed(2)} g</div>
          <button class="btn lg primary" id="btn-zero">0️⃣ 영점 맞추기 (0 g)</button>
        </div>
      `;
    } else if (obj.type === 'hotplate') {
      specificControls = `
        <div class="step-box">
          <div class="step-title">🔥 가열 세기: <b>${(obj.meta.power_W ?? 0).toFixed(0)} W</b></div>
          <input type="range" id="hp-power" min="0" max="300" step="50" value="${obj.meta.power_W ?? 0}" style="width:100%" />
        </div>
      `;
    } else if (obj.type === 'thermometer') {
      const targets = state.objects.filter((o) => ['beaker', 'cup', 'evaporating_dish'].includes(o.type));
      specificControls = `
        <div style="font-family:var(--font-display);font-size:22px;color:#d95d16">🌡️ ${tempC.toFixed(1)} ℃</div>
        <div class="inspector-row">
          <select id="probe-target" style="flex:1">
            <option value="">실내 공기</option>
            ${targets.map((t) => `<option value="${t.id}" ${obj.meta.probeTargetId === t.id ? 'selected' : ''}>${t.label}</option>`).join('')}
          </select>
          <button class="btn sm primary" id="btn-probe">재어보기</button>
        </div>
      `;
    }

    return `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
        <div style="font-family:var(--font-display);font-size:19px;color:#1f3d5c">${obj.label}</div>
        <button class="btn sm danger" id="btn-remove-selected">🗑️ 치우기</button>
      </div>
      <div style="font-size:14px;font-weight:700;color:var(--muted);background:#fff9eb;padding:8px 10px;border-radius:12px">
        📦 안에 들어있는 것: ${contentsText}<br/>
        ⚖️ 전체 무게: ${totalMass.toFixed(1)} g · 🌡️ 온도: ${tempC.toFixed(1)} ℃
      </div>
      ${indBadge}
      ${specificControls}
    `;
  }

  private bindInspectorEvents(el: Element, obj: LabObject | null, _state: RoomState): void {
    if (!obj) return;

    el.querySelector('#btn-remove-selected')?.addEventListener('click', () => {
      this.callbacks.onSelectObject(null);
      this.callbacks.onCommand({ action: 'remove', source: 'ui', id: obj.id });
    });

    const addSpeciesById = (sp: string) => {
      const defaultAmounts: Record<string, number> = {
        H2O: 20,
        VINEGAR_SIM: 20,
        SOAP_SIM: 20,
        RED_CABBAGE_IND: 5,
        STARCH_SOL: 15,
        IODINE_SOL: 3,
        LIMEWATER: 20,
        CUSO4_SOL: 15,
        NaCl: 5,
        C12H22O11: 10,
        SiO2: 5,
        OIL: 15,
        BLEACH_SIM: 10
      };
      this.callbacks.onCommand({
        action: 'add_species',
        source: 'ui',
        to: obj.id,
        speciesId: sp,
        amount: defaultAmounts[sp] ?? 10,
        unit: isLiquidSpecies(sp) ? 'mL' : 'g'
      });
    };

    el.querySelectorAll('[data-quick-add]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sp = btn.getAttribute('data-quick-add');
        if (sp) addSpeciesById(sp);
      });
    });

    el.querySelector('#btn-add-species')?.addEventListener('click', () => {
      const sp = (el.querySelector('#add-species-sel') as HTMLSelectElement).value;
      addSpeciesById(sp);
    });

    el.querySelector('#btn-pour')?.addEventListener('click', () => {
      const to = (el.querySelector('#pour-target') as HTMLSelectElement).value;
      if (to) this.callbacks.onCommand({ action: 'transfer', source: 'ui', from: obj.id, to, amount: 20, unit: 'mL' });
    });

    el.querySelector('#btn-mount')?.addEventListener('click', () => {
      const target = (el.querySelector('#mount-target') as HTMLSelectElement).value;
      if (target) {
        this.callbacks.onCommand({ action: 'mount', source: 'ui', id: obj.id, containerId: target });
      } else {
        this.callbacks.onCommand({ action: 'unmount', source: 'ui', id: obj.id });
      }
    });

    el.querySelector('#btn-stir')?.addEventListener('click', () =>
      this.callbacks.onCommand({ action: 'stir', source: 'ui', id: obj.id })
    );
    el.querySelector('#btn-marble')?.addEventListener('click', () =>
      this.callbacks.onCommand({ action: 'add_marble', source: 'ui', to: obj.id })
    );
    el.querySelector('#btn-evap')?.addEventListener('click', () =>
      this.callbacks.onCommand({ action: 'evaporate', source: 'ui', id: obj.id, value: 1.0 })
    );
    el.querySelector('#btn-seal')?.addEventListener('click', () =>
      this.callbacks.onCommand({ action: 'set_param', source: 'ui', id: obj.id, param: 'isSealed', value: !obj.meta.isSealed })
    );

    el.querySelectorAll('[data-quick-dip]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const from = btn.getAttribute('data-quick-dip');
        if (from) this.callbacks.onCommand({ action: 'dip_dropper', source: 'ui', id: obj.id, from, amount: 5 });
      });
    });
    el.querySelectorAll('[data-quick-drop]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const to = btn.getAttribute('data-quick-drop');
        if (to) this.callbacks.onCommand({ action: 'apply_dropper', source: 'ui', id: obj.id, to, amount: 5 });
      });
    });
    el.querySelector('#btn-replace-dropper')?.addEventListener('click', () =>
      this.callbacks.onCommand({ action: 'replace_dropper', source: 'ui', id: obj.id })
    );

    el.querySelector('#btn-filter')?.addEventListener('click', () => {
      const from = (el.querySelector('#flt-src') as HTMLSelectElement).value;
      const to = (el.querySelector('#flt-dst') as HTMLSelectElement).value;
      this.callbacks.onCommand({ action: 'filter', source: 'ui', id: obj.id, from, to });
    });

    el.querySelector('#cart-force')?.addEventListener('change', (e) => {
      const val = Number((e.target as HTMLInputElement).value);
      this.callbacks.onCommand({ action: 'set_param', source: 'ui', id: obj.id, param: 'netForce_N', value: val });
    });
    el.querySelector('#btn-push-cart-now')?.addEventListener('click', () => {
      this.callbacks.onCommand({ action: 'step_physics', source: 'ui', amount: 12 });
    });
    el.querySelector('#gas-temp')?.addEventListener('change', (e) => {
      const val = Number((e.target as HTMLInputElement).value);
      this.callbacks.onCommand({ action: 'set_param', source: 'ui', id: obj.id, param: 'gasTemp_C', value: val });
    });
    el.querySelector('#btn-zero')?.addEventListener('click', () =>
      this.callbacks.onCommand({ action: 'zero_scale', source: 'ui', id: obj.id })
    );
    el.querySelector('#hp-power')?.addEventListener('change', (e) => {
      const val = Number((e.target as HTMLInputElement).value);
      this.callbacks.onCommand({ action: 'set_param', source: 'ui', id: obj.id, param: 'power_W', value: val });
    });
    el.querySelector('#btn-probe')?.addEventListener('click', () => {
      const target = (el.querySelector('#probe-target') as HTMLSelectElement).value;
      this.callbacks.onCommand({ action: 'set_param', source: 'ui', id: obj.id, param: 'probeTargetId', value: target });
    });
  }

  private renderTeacherModal(
    stateA: RoomState,
    stateC: AstronomyState,
    stateB: EarthState,
    stateD: LifeState
  ): void {
    const root = this.root.querySelector('#modal-root')!;
    if (!this.teacherModalOpen) {
      root.innerHTML = '';
      return;
    }

    const tab = this.currentRoomTab;
    const review =
      tab === 'C'
        ? generateAstronomyTeacherReview(stateC)
        : tab === 'B'
        ? generateEarthTeacherReview(stateB)
        : tab === 'D'
        ? generateLifeTeacherReview(stateD)
        : generateTeacherRubricReview(stateA);
    const roomTitle =
      tab === 'C'
        ? 'C · 천체 조작실'
        : tab === 'B'
        ? 'B · 지구환경실'
        : tab === 'D'
        ? 'D · 생명과학실'
        : 'A · 물리·화학 통합실';
    const balancedCount = verifyAllEquationsBalanced();

    root.innerHTML = `
      <div class="modal-backdrop" id="teacher-backdrop">
        <div class="modal-panel">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <h2 style="margin:0">교사용 평가 및 확장 보기 (${roomTitle})</h2>
            <button class="btn sm" id="close-teacher">닫기</button>
          </div>
          <div class="notice">
            이 화면의 루브릭 기준·화학식·mmol 정보는 학생 화면으로 전달되지 않습니다. 최종 판정은 교사가 확정합니다.
          </div>

          <div class="card">
            <h3>${review.taskId} [${review.taskCode}] · ${review.question}</h3>
            <div><b>추천 단계:</b> ${review.recommendedLevel} (${review.recommendationReason})</div>
            <div><b>3단계:</b> ${review.criteriaHigh}</div>
            <div><b>2단계:</b> ${review.criteriaMid}</div>
            <div><b>1단계(부분 수행 예):</b> ${review.criteriaLow}</div>
          </div>

          <div class="card">
            <h3>수집된 학생 수행 증거 (관찰 ${review.observationCount}건 / 조작 ${review.actionCount}건)</h3>
            ${
              review.evidenceSummary.length === 0
                ? '<div style="color:var(--muted)">제출된 관찰 기록 없음 (보류)</div>'
                : review.evidenceSummary.map((s) => `<div class="obs-item">${s}</div>`).join('')
            }
            <div class="inspector-row">
              <button class="btn sm primary" id="btn-export-log">수행 기록 JSON 다운로드</button>
            </div>
          </div>

          <details class="card">
            <summary style="cursor:pointer;font-weight:700">교사용 화학식 수지 목록 (${balancedCount}개 검증 완료 · C01만 정량 자동 반응)</summary>
            ${CHEMICAL_RULES.map(
              (r) => `<div class="obs-item"><b>${r.id} [${r.mode}]</b> ${r.descriptionKo}</div>`
            ).join('')}
          </details>
        </div>
      </div>
    `;

    root.querySelector('#close-teacher')?.addEventListener('click', () => {
      this.teacherModalOpen = false;
      this.renderTeacherModal(stateA, stateC, stateB, stateD);
    });
    root.querySelector('#btn-export-log')?.addEventListener('click', () => {
      const json =
        tab === 'C'
          ? JSON.stringify({ schemaVersion: 'science-simulate-v2.0', anonymousSessionId: this.anonymousSessionId, roomC: stateC }, null, 2)
          : tab === 'B'
          ? JSON.stringify({ schemaVersion: 'science-simulate-v2.0', anonymousSessionId: this.anonymousSessionId, roomB: stateB }, null, 2)
          : tab === 'D'
          ? JSON.stringify({ schemaVersion: 'science-simulate-v2.0', anonymousSessionId: this.anonymousSessionId, roomD: stateD }, null, 2)
          : exportProcessLogJson(stateA, this.anonymousSessionId);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `science-simulate-${review.taskId}.json`;
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  private renderStationModal(stateA: RoomState): void {
    const root = this.root.querySelector('#station-modal-root');
    if (!root) return;
    if (!this.openStationModal || this.currentRoomTab !== 'A') {
      root.innerHTML = '';
      return;
    }

    const activeView = toStudentTaskView(stateA.activeTaskId);
    let bodyHtml = '';

    if (this.openStationModal === 'chalkboard') {
      bodyHtml = `
        <div style="background:#1c5942;color:#fff;padding:20px;border-radius:18px;border:5px solid #c9935b">
          <h2 style="margin:0 0 8px;color:#ffe97d">📋 오늘의 과학 탐구 목표 (칠판)</h2>
          <div style="font-size:20px;font-family:var(--font-display);margin-bottom:12px">${activeView.id} · ${activeView.question}</div>
          <div style="font-size:15px;line-height:1.7;background:rgba(0,0,0,0.18);padding:12px 14px;border-radius:12px">
            1. 왼쪽 파란색 <b>🧰 과학 도구함</b>에서 필요한 도구를 손에 들어 보세요!<br/>
            2. 가운데 <b>🔬 중앙 실험 책상</b>으로 가져가 내려놓고 실험을 진행하세요!<br/>
            3. 오른쪽 뒤 <b>📝 관찰 기록대</b>에서 관찰한 결과를 기록하고 마무리하세요!
          </div>
        </div>
        <button class="btn lg active" id="btn-close-station">✅ 목표 확인! 교실로 돌아가기</button>
      `;
    } else if (this.openStationModal === 'cabinet') {
      const picks: Array<{ type: ApparatusType; label: string; thumb: string; hex: number }> = [
        { type: 'dropper', label: '스포이트', thumb: '/textures/tools/dropper.jpg', hex: 0x1ec894 },
        { type: 'cup', label: '관찰 컵', thumb: '/textures/tools/cup.jpg', hex: 0xff981a },
        { type: 'beaker', label: '비커 (250mL)', thumb: '/textures/tools/beaker.jpg', hex: 0x2589ff },
        { type: 'scale', label: '전자저울', thumb: '/textures/tools/scale.jpg', hex: 0x845ef7 },
        { type: 'thermometer', label: '알코올 온도계', thumb: '/textures/tools/thermometer.jpg', hex: 0xff5b5b },
        { type: 'funnel', label: '거름 깔때기', thumb: '/textures/tools/funnel.jpg', hex: 0x00acc1 },
        { type: 'evaporating_dish', label: '증발 접시', thumb: '/textures/tools/evaporating_dish.jpg', hex: 0xf5f5f5 },
        { type: 'syringe', label: '주사기', thumb: '/textures/tools/syringe.jpg', hex: 0x4dd0e1 }
      ];
      bodyHtml = `
        <h2 style="margin:0;color:#1463c9">🧰 과학 도구함 · 실제 교과서 실험 도구를 손에 들어 보세요!</h2>
        <p style="margin:0;color:var(--muted);font-weight:700">도구를 고르면 어린이 과학자가 손에 들고 중앙 실험 책상으로 옮길 수 있어요!</p>
        <div class="quick-action-grid">
          ${picks
            .map(
              (p) =>
                `<button class="quick-chip-btn" data-cab-pick="${p.type}" data-cab-label="${p.label}" data-cab-hex="${p.hex}" style="min-height:106px">
                  <img class="tool-photo" src="${p.thumb}" alt="${p.label}" />
                  <span>${p.label} 꺼내기</span>
                </button>`
            )
            .join('')}
        </div>
        <button class="btn sm" id="btn-close-station">닫기</button>
      `;
    } else if (this.openStationModal === 'observation_desk') {
      bodyHtml = `
        <h2 style="margin:0;color:#6741d9">📝 관찰 기록대 · 세척대</h2>
        <p style="margin:0;color:var(--muted);font-weight:700">실험 책상에서 관찰한 결과를 바로 기록하거나 오염된 스포이트를 새것으로 교체할 수 있어요!</p>
        <textarea id="station-obs-note" rows="3" placeholder="예: 시료 A는 양배추 지시약을 넣으니 붉은색(산성), 시료 B는 청록색(염기성)으로 변했어요!" style="width:100%;border:2px solid var(--border);border-radius:14px;padding:10px;font-size:16px"></textarea>
        <div class="quick-action-grid">
          <button class="btn lg mint" id="btn-station-save-obs">💾 관찰 기록 저장</button>
          <button class="btn lg primary" id="btn-station-wash">🫧 스포이트 세척·교체</button>
        </div>
        <button class="btn sm" id="btn-close-station">교실로 돌아가기</button>
      `;
    }

    root.innerHTML = `<div class="modal-backdrop"><div class="modal-panel" style="max-width:660px">${bodyHtml}</div></div>`;

    root.querySelector('#btn-close-station')?.addEventListener('click', () => {
      this.openStationModal = null;
      this.renderStationModal(stateA);
    });
    root.querySelectorAll('[data-cab-pick]').forEach((b) => {
      b.addEventListener('click', () => {
        const type = b.getAttribute('data-cab-pick') as ApparatusType;
        const labelKo = b.getAttribute('data-cab-label') || type;
        const colorHex = Number(b.getAttribute('data-cab-hex') || 0x2589ff);
        this.openStationModal = null;
        this.callbacks.onAdventurePickFromCabinet({ type, labelKo, colorHex });
      });
    });
    root.querySelector('#btn-station-save-obs')?.addEventListener('click', () => {
      const note = (root.querySelector('#station-obs-note') as HTMLTextAreaElement)?.value || '관찰 기록대에서 결과를 제출했습니다.';
      this.openStationModal = null;
      this.callbacks.onCommand({ action: 'record_observation', source: 'ui', note });
    });
    root.querySelector('#btn-station-wash')?.addEventListener('click', () => {
      this.openStationModal = null;
      this.callbacks.onCommand({ action: 'replace_dropper', source: 'ui', id: 'dropper-1' });
    });
  }

  private renderFailureModal(failure: MistakeRecord | null): void {
    const root = this.root.querySelector('#failure-modal-root');
    if (!root) return;
    if (!failure) {
      root.innerHTML = '';
      return;
    }
    root.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-panel failure-panel" style="max-width:560px">
          <h2 style="margin:0;color:#b71c1c">${failure.titleKo}</h2>
          <div class="notice blocked">
            <b>왜 실패했을까요?</b>
            <div>${failure.whyFailedKo}</div>
          </div>
          <div class="card">
            <h3>과학적 원인</h3>
            <div>${failure.scientificReasonKo}</div>
          </div>
          <div class="card">
            <h3>안전하게 다시 수행하는 방법</h3>
            <div>${failure.howToFixKo}</div>
          </div>
          <small style="color:var(--muted)">이 실패 기록은 수행 과정 진단 로그에 저장되어 교사가 학습 피드백에 활용할 수 있습니다.</small>
          <div class="inspector-row" style="justify-content:flex-end">
            <button class="btn primary" id="btn-fail-undo">안전하게 되돌리기 (Undo)</button>
            <button class="btn" id="btn-fail-dismiss">원인 확인 후 닫기</button>
          </div>
        </div>
      </div>
    `;
    root.querySelector('#btn-fail-undo')?.addEventListener('click', () => {
      this.callbacks.onCommand({ action: 'dismiss_failure', source: 'ui' });
      this.callbacks.onUndo();
    });
    root.querySelector('#btn-fail-dismiss')?.addEventListener('click', () => {
      this.callbacks.onCommand({ action: 'dismiss_failure', source: 'ui' });
    });
  }
}
