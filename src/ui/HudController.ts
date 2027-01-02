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
  describeDissolutionAndMixtureState,
  EXTRA_INQUIRY_CARDS,
  formatSpeciesAmountForStudent,
  isLiquidSpecies,
  SPECIES_CATALOG,
  verifyAllEquationsBalanced
} from '../core/chemistry.ts';
import { type DisambiguationOption, parseToolChat } from '../core/commandParser.ts';
import type { CircuitBoardState, CircuitGraphSolution } from '../core/circuitGraphSolver.ts';
import type { CircuitCornerConfig, CircuitCornerMetrics } from '../core/circuitSim.ts';
import type { ActiveSessionContext, StudentSessionRecord } from '../core/classroom.ts';
import type { MistakeRecord } from '../core/diagnostics.ts';
import { computeErosionMetrics, type EarthCommand, type EarthState } from '../core/earth.ts';
import { analyzeFoodWeb, evaluatePlantGrowth, type LifeCommand, type LifeState } from '../core/life.ts';
import { getMaterialProfileForAsset } from '../core/materialPhysics.ts';
import { getContentsMass_g, getRecursiveTotalMass_g, getSystemContentsMass_g, kelvinToCelsius } from '../core/physics.ts';
import { DEFAULT_APP_SETTINGS, type AppSettings, type LightingPreset } from '../core/settingsStore.ts';
import { soundManager } from '../core/soundManager.ts';
import type { ApparatusType, Command, GraphicsQuality, LabMode, LabObject, RoomId, RoomState } from '../core/types.ts';
import { drawUnifiedObservatoryCanvas, type KoreaSkyVrStatus } from '../render/AstronomySceneManager.ts';
import {
  getMoonsForPlanet,
  SOLAR_SYSTEM_BODIES,
  type SolarBodyId,
  type SolarMoonId
} from '../core/solarSystemData.ts';
import type {
  AssetDomain,
  AssetReadinessStatus,
  ManifestAssetEntry,
  SpawnedManifestInstance
} from '../render/AssetManager.ts';
import type { AdventureStateSnapshot, CarriedToolState, WebStationKind } from '../render/KidScientistAdventure.ts';
import type { ReactionParticleMode } from '../render/LabParticleSystem.ts';
import type { ThermalObjectState } from '../render/ToolInteractionSystem.ts';
import { renderAstroLeftPanel, renderAstroRightPanel } from './AstroPanelRenderer.ts';
import {
  getTaskBriefGuideKo,
  type PublisherId,
  PUBLISHERS,
  sortTasksByPublisher
} from '../core/publishers.ts';
import {
  REAGENT_CABINET_ITEMS,
  REAGENT_SHELVES,
  type ReagentShelfCategory
} from '../core/reagentCabinet.ts';
import { renderEarthLeftPanel, renderEarthRightPanel } from './EarthPanelRenderer.ts';
import { CircuitStudioPanel } from './CircuitStudioPanel.ts';
import { type LivingAnatomyUiActions, renderLifeLeftPanel, renderLifeRightPanel } from './LifePanelRenderer.ts';
import { MicroscopeOverlay } from './MicroscopeOverlay.ts';

export interface ManifestUiActions {
  getManifest: () => ManifestAssetEntry[];
  getAssetStatus: (id: string) => AssetReadinessStatus;
  getSpawnedInstances: () => SpawnedManifestInstance[];
  getSelectedManifestId: () => string | null;
  onSpawnManifest: (assetId: string) => void;
  onSelectManifest: (instanceId: string | null) => void;
  onDeleteManifest: (instanceId: string) => void;
  onClearManifest: () => void;
  onSetManifestLiquid: (fraction: number, colorHex: number) => void;
  onSetManifestTemp: (tempC: number) => void;
  onSetManifestReaction: (mode: ReactionParticleMode | null, colorHex?: number) => void;
  onTriggerManifestGlbAction?: (actionId: string) => void;
  getThermalState?: (instanceId: string) => ThermalObjectState | undefined;
  isFlammable?: (assetId: string) => boolean;
  onRotateManifest90?: () => void;
  onTipManifestOver?: () => void;
  onFocusManifest?: () => void;
  onSmartManifestInteract?: (
    action: 'mount_tripod' | 'mount_hotplate' | 'lamp_under_tripod' | 'ignite_lamp' | 'filter_funnel'
  ) => void;
}

export interface CircuitCornerUiActions {
  getConfig: () => CircuitCornerConfig;
  getMetrics: () => CircuitCornerMetrics;
  getBoardState: () => CircuitBoardState;
  getBoardSolution: () => CircuitGraphSolution;
  onSetBoardState: (board: CircuitBoardState, noteKo?: string) => void;
  onUpdateConfig: (patch: Partial<CircuitCornerConfig>) => void;
  onFocusCircuitCorner: () => void;
  onSpawnMagnetKit: () => void;
  onSpawnWindKit: () => void;
  onSetWindBlowerSpeed: (level: 0 | 1 | 2 | 3) => void;
  getWindBlowerSpeed: () => number;
  onSyringeAirBlast: (syringeId: string) => void;
  onRecordMicroscopeFocus?: (summaryKo: string) => void;
  getSelectedScreenAnchor?: () => { x: number; y: number; kind: 'engine' | 'manifest'; id: string } | null;
}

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
  onToggleFirstPersonHands: (enabled: boolean) => void;
  onCleanBenchSpills?: () => void;
  getBenchPhysicsSummary?: () => { tippedCount: number; puddleCount: number; fireCount: number };
  onTogglePause?: () => void;
  onUpdateSettings?: (patch: Partial<AppSettings>) => void;
  onResetSettings?: () => void;
  getAstroOrbitSimDays?: () => number;
  getKoreaSkyVrStatus?: () => KoreaSkyVrStatus;
  onToggleKoreaGyro?: () => void;
  onToggleKoreaVr?: () => void;
  onExitKoreaVr?: () => void;
  onTriggerMeteor?: () => void;
  onToggleKoreaConstellations?: () => void;
  anatomyActions?: LivingAnatomyUiActions;
  manifestActions?: ManifestUiActions;
  circuitCornerActions?: CircuitCornerUiActions;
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
  private adventureSnap: AdventureStateSnapshot = { exploreMode: true, nearbyStation: null, carried: null };
  private openStationModal: WebStationKind | null = null;
  private selectedPublisher: PublisherId = (() => {
    try {
      const saved = localStorage.getItem('science-sim-v2-publisher') as PublisherId | null;
      if (saved && PUBLISHERS.some((p) => p.id === saved)) return saved;
    } catch {
      // ignore storage errors
    }
    return 'standard';
  })();
  private activeReagentShelf: ReagentShelfCategory = 'acid';
  private pendingTopicSwitchId: string | null = null;
  private firstPersonHandsOn = true;
  private manifestDrawerOpen = true;
  private activeManifestDomain: AssetDomain = '물질';
  private manifestLiquidPct = 60;
  private manifestLiquidColor = 0x4fc3f7;
  private manifestTempC = 25;
  private selectedId: string | null = null;
  private armedTool: ApparatusType | null = null;
  private armedToolLabel: string | null = null;
  private sculptSign: 1 | -1 = 1;
  private graphicsQuality: GraphicsQuality = 'high';
  private teacherModalOpen = false;
  private pauseMenuOpen = false;
  private appSettings: AppSettings = { ...DEFAULT_APP_SETTINGS };
  private mobilePane: 'canvas' | 'left' | 'right' = 'canvas';
  private mobileFullscreen = false;
  private benchFullscreen = false;
  private benchLeftDrawerOpen = false;
  private benchRightDrawerOpen = false;
  private circuitCornerOpen = false;
  private circuitStudio: CircuitStudioPanel | null = null;
  private microscopeOverlay: MicroscopeOverlay;
  private astroLeftDrawerOpen = false;
  private astroRightDrawerOpen = false;
  private toastTimer: number | null = null;
  private centerWarningPopup: { titleKo: string; messageKo: string; severity: 'warning' | 'blocked' | 'info' } | null = null;
  private session: ActiveSessionContext = { role: 'guest' };
  private studentRecord: StudentSessionRecord | null = null;
  private disambiguation: DisambiguationOption[] | null = null;
  private chatFeedback = '💬 "비커 2개 줘", "스포이트 줘"처럼 말하거나 아래 도구 버튼을 톡 눌러 보세요!';
  private anonymousSessionId = `anon-${Math.random().toString(36).slice(2, 8)}`;

  constructor(root: HTMLElement, callbacks: HudCallbacks) {
    this.root = root;
    this.callbacks = callbacks;
    this.microscopeOverlay = new MicroscopeOverlay((summaryKo) => {
      this.callbacks.circuitCornerActions?.onRecordMicroscopeFocus?.(summaryKo);
    });
    this.mountSkeleton();
  }

  openOpticalMicroscope(specimenId?: string): void {
    this.microscopeOverlay.open(specimenId);
    this.microscopeOverlay.render(this.root.querySelector('#microscope-modal-root'));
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
    if (roomId !== 'A') {
      this.benchFullscreen = false;
      this.benchLeftDrawerOpen = false;
      this.benchRightDrawerOpen = false;
    } else if (!this.adventureSnap.exploreMode) {
      this.benchFullscreen = true;
    }
    this.syncBenchFullscreenDom();
  }

  setAdventureSnapshot(snap: AdventureStateSnapshot): void {
    const prevExplore = this.adventureSnap.exploreMode;
    this.adventureSnap = snap;
    if (prevExplore !== snap.exploreMode) {
      // Automatically expand the lab workbench to FULLSCREEN when entering the desk,
      // and return to normal classroom view when walking back out into Explore Mode!
      this.benchFullscreen = !snap.exploreMode;
      this.benchLeftDrawerOpen = false;
      this.benchRightDrawerOpen = false;
      this.syncBenchFullscreenDom();
    }
  }

  setBenchFullscreen(enabled: boolean): void {
    this.benchFullscreen = enabled;
    if (!enabled) {
      this.benchLeftDrawerOpen = false;
      this.benchRightDrawerOpen = false;
    }
    this.syncBenchFullscreenDom();
  }

  private syncBenchFullscreenDom(): void {
    const shell = this.root.querySelector('.app-shell');
    if (!shell) return;
    const active = this.currentRoomTab === 'A' && this.benchFullscreen;
    shell.setAttribute('data-bench-fullscreen', active ? 'true' : 'false');
    shell.setAttribute('data-left-drawer', active && this.benchLeftDrawerOpen ? 'open' : 'closed');
    shell.setAttribute('data-right-drawer', active && this.benchRightDrawerOpen ? 'open' : 'closed');

    const astroActive = this.currentRoomTab === 'C';
    shell.setAttribute('data-astro-studio', astroActive ? 'true' : 'false');
    shell.setAttribute('data-astro-left', astroActive && this.astroLeftDrawerOpen ? 'open' : 'closed');
    shell.setAttribute('data-astro-right', astroActive && this.astroRightDrawerOpen ? 'open' : 'closed');
  }

  openWebStationModal(kind: WebStationKind | null): void {
    this.openStationModal = kind;
  }

  setPauseMenuOpen(open: boolean): void {
    this.pauseMenuOpen = open;
    this.renderPauseSettingsModal();
  }

  isPauseMenuOpen(): boolean {
    return this.pauseMenuOpen;
  }

  closeTopModal(): boolean {
    if (this.pendingTopicSwitchId !== null) {
      this.pendingTopicSwitchId = null;
      return true;
    }
    if (this.openStationModal !== null) {
      this.openStationModal = null;
      return true;
    }
    if (this.teacherModalOpen) {
      this.teacherModalOpen = false;
      return true;
    }
    if (this.centerWarningPopup) {
      this.centerWarningPopup = null;
      this.renderCenterWarningPopup();
      return true;
    }
    if (this.mobileFullscreen) {
      this.setMobileFullscreen(false);
      return true;
    }
    if (this.microscopeOverlay.getIsOpen()) {
      this.microscopeOverlay.close();
      this.microscopeOverlay.render(this.root.querySelector('#microscope-modal-root'));
      return true;
    }
    if (this.circuitCornerOpen) {
      this.circuitCornerOpen = false;
      return true;
    }
    if (this.benchLeftDrawerOpen || this.benchRightDrawerOpen || this.astroLeftDrawerOpen || this.astroRightDrawerOpen) {
      this.benchLeftDrawerOpen = false;
      this.benchRightDrawerOpen = false;
      this.astroLeftDrawerOpen = false;
      this.astroRightDrawerOpen = false;
      this.syncBenchFullscreenDom();
      return true;
    }
    if (this.pauseMenuOpen) {
      this.pauseMenuOpen = false;
      return true;
    }
    return false;
  }

  hasAnyModalOpen(): boolean {
    return (
      this.pauseMenuOpen ||
      this.teacherModalOpen ||
      this.openStationModal !== null ||
      this.pendingTopicSwitchId !== null ||
      this.microscopeOverlay.getIsOpen() ||
      this.circuitCornerOpen ||
      this.benchLeftDrawerOpen ||
      this.benchRightDrawerOpen ||
      this.astroLeftDrawerOpen ||
      this.astroRightDrawerOpen
    );
  }

  setAppSettings(settings: AppSettings): void {
    this.appSettings = { ...settings };
    if (this.pauseMenuOpen) {
      this.renderPauseSettingsModal();
    }
  }

  showCenterWarningPopup(
    titleKo: string,
    messageKo: string,
    severity: 'warning' | 'blocked' | 'info' = 'warning'
  ): void {
    this.centerWarningPopup = { titleKo, messageKo, severity };
    if (severity === 'blocked') {
      soundManager.play('warning');
    } else if (severity === 'warning') {
      soundManager.play('warning');
    } else {
      soundManager.play('click');
    }
    this.renderCenterWarningPopup();
  }

  private renderCenterWarningPopup(): void {
    const slot = this.root.querySelector('#center-warn-modal-root');
    if (!slot) return;
    if (!this.centerWarningPopup) {
      slot.innerHTML = '';
      return;
    }
    const p = this.centerWarningPopup;
    slot.innerHTML = `
      <div class="center-warn-backdrop" id="center-warn-backdrop" role="alertdialog" aria-modal="true" aria-label="${p.titleKo}">
        <div class="center-warn-card ${p.severity}">
          <div class="center-warn-title">${p.titleKo}</div>
          <div class="center-warn-body">${p.messageKo}</div>
          <button type="button" class="btn lg ${p.severity === 'blocked' ? 'danger' : 'primary'}" id="btn-center-warn-ok" style="width:100%">
            ✓ 확인했어요
          </button>
        </div>
      </div>
    `;
    const dismiss = () => {
      this.centerWarningPopup = null;
      soundManager.play('click');
      this.renderCenterWarningPopup();
    };
    slot.querySelector('#btn-center-warn-ok')?.addEventListener('click', dismiss);
    slot.querySelector('#center-warn-backdrop')?.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) dismiss();
    });
  }

  showToast(messageKo: string): void {
    const slot = this.root.querySelector('#toast-root');
    if (!slot) return;
    slot.innerHTML = `<div class="lab-toast-banner">${messageKo}</div>`;
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      slot.innerHTML = '';
      this.toastTimer = null;
    }, 1800);
  }

  setMobileFullscreen(enabled: boolean): void {
    this.mobileFullscreen = enabled;
    const shell = this.root.querySelector('.app-shell');
    if (shell) shell.classList.toggle('mobile-lab-fullscreen', enabled);
    if (enabled) {
      this.mobilePane = 'canvas';
      const ws = this.root.querySelector('#workspace-root');
      if (ws) ws.setAttribute('data-mobile-pane', 'canvas');
    }
    window.setTimeout(() => window.dispatchEvent(new Event('resize')), 40);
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
        <main class="workspace" id="workspace-root" data-mobile-pane="canvas">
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
              <div id="object-floating-menu-slot"></div>
              <div class="telemetry-pill" id="telemetry-pill"></div>
              <div class="viewport-overlay-bar" id="viewport-bar"></div>
              <div id="planned-overlay"></div>
            </div>
            <div class="astro-studio-canvas-strip" id="astro-ground-strip" style="display:none">
              <canvas id="astro-unified-canvas"></canvas>
            </div>
          </section>
          <aside class="sidebar right" id="right-panel"></aside>
        </main>
        <nav class="mobile-bottom-dock" id="mobile-bottom-dock" aria-label="모바일 화면 전환">
          <button class="mobile-dock-btn active" data-mpane="canvas">🎬 3D 화면</button>
          <button class="mobile-dock-btn" data-mpane="left">🧰 도구·시약</button>
          <button class="mobile-dock-btn" data-mpane="right">🎛️ 조작·기록</button>
          <button class="mobile-dock-btn" id="btn-mobile-fs-dock">⛶ 전체화면</button>
        </nav>
        <div id="modal-root"></div>
        <div id="station-modal-root"></div>
        <div id="failure-modal-root"></div>
        <div id="portal-modal-root"></div>
        <div id="pause-modal-root"></div>
        <div id="microscope-modal-root"></div>
        <div id="center-warn-modal-root"></div>
        <div id="toast-root"></div>
      </div>
    `;
    this.canvasHostA = this.root.querySelector('#canvas-host-a') as HTMLElement;
    this.canvasHostC = this.root.querySelector('#canvas-host-c') as HTMLElement;
    this.canvasHostB = this.root.querySelector('#canvas-host-b') as HTMLElement;
    this.canvasHostD = this.root.querySelector('#canvas-host-d') as HTMLElement;
    this.astroGroundStrip = this.root.querySelector('#astro-ground-strip') as HTMLElement;

    // Bind responsive mobile bottom dock drawer switcher
    this.root.querySelectorAll('#mobile-bottom-dock [data-mpane]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextPane = btn.getAttribute('data-mpane') as 'canvas' | 'left' | 'right';
        this.mobilePane = nextPane;
        const ws = this.root.querySelector('#workspace-root');
        if (ws) ws.setAttribute('data-mobile-pane', nextPane);
        this.root.querySelectorAll('#mobile-bottom-dock [data-mpane]').forEach((b) => {
          b.classList.toggle('active', b.getAttribute('data-mpane') === nextPane);
        });
        soundManager.play('click');
      });
    });

    this.root.querySelector('#btn-mobile-fs-dock')?.addEventListener('click', () => {
      this.setMobileFullscreen(!this.mobileFullscreen);
      soundManager.play('click');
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
    this.astroGroundStrip.style.display = tab === 'C' ? 'block' : 'none';

    const canUndo = tab === 'C' ? canUndoC : tab === 'B' ? canUndoB : tab === 'D' ? canUndoD : canUndoA;
    this.renderTopBar(stateA, stateC, stateB, stateD, canUndo);
    this.renderTaskBanner(stateA, stateC, stateB, stateD);

    if (tab === 'C') {
      renderAstroLeftPanel(
        this.root.querySelector('#left-panel')!,
        stateC,
        this.callbacks.onAstroCommand,
        this.callbacks.onFocusEarth,
        this.callbacks.onResetAstroCamera,
        () => {
          this.astroLeftDrawerOpen = false;
          this.syncBenchFullscreenDom();
        }
      );
      renderAstroRightPanel(
        this.root.querySelector('#right-panel')!,
        stateC,
        this.callbacks.onAstroCommand,
        this.callbacks.onCopySunlightToB,
        () => {
          this.astroRightDrawerOpen = false;
          this.syncBenchFullscreenDom();
        }
      );
      this.renderAstroTelemetry(stateC);
      const unifiedCv = this.root.querySelector('#astro-unified-canvas') as HTMLCanvasElement | null;
      drawUnifiedObservatoryCanvas(unifiedCv, stateC, this.callbacks.getAstroOrbitSimDays?.() ?? 0);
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
    this.renderPauseSettingsModal();
    this.syncBenchFullscreenDom();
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
            this.currentRoomTab === rid &&
            !(rid === 'D' && stateD.viewMode === 'anatomy_health')
              ? 'active'
              : '';
          return `<button class="btn room-tab-btn ${active}" data-room="${rid}">${ROOM_ICONS[rid]} ${meta.name}</button>`;
        })
        .join('') +
      `<button class="btn room-tab-btn ${this.currentRoomTab === 'D' && stateD.viewMode === 'anatomy_health' ? 'active' : ''}" id="btn-living-anatomy-tab">❤️ 인체구조모형</button>`;

    tabsEl.querySelectorAll('[data-room]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rid = btn.getAttribute('data-room') as RoomId;
        this.currentRoomTab = rid;
        this.callbacks.onSwitchRoomTab(rid);
      });
    });

    tabsEl.querySelector('#btn-living-anatomy-tab')?.addEventListener('click', () => {
      this.currentRoomTab = 'D';
      this.callbacks.onOpenLivingAnatomy();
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
      <button class="btn sm ${this.appSettings.sfxEnabled || this.appSettings.bgmEnabled ? '' : 'danger'}" id="btn-quick-mute" title="소리 켜기/끄기 (단축키 M)">
        ${this.appSettings.sfxEnabled || this.appSettings.bgmEnabled ? '🔊' : '🔇'}
      </button>
      <button class="btn sm ${this.pauseMenuOpen ? 'active' : ''}" id="btn-pause-settings" title="일시정지 및 환경 설정 (단축키 ESC / P)">
        ${this.pauseMenuOpen ? '▶️ 계속' : '⏸️ 설정'}
      </button>
      <button class="btn sm danger" id="btn-reset">🔄 처음부터</button>
    `;

    actionsEl.querySelector('#btn-quick-mute')?.addEventListener('click', () => {
      const anyOn = this.appSettings.sfxEnabled || this.appSettings.bgmEnabled;
      this.callbacks.onUpdateSettings?.({ sfxEnabled: !anyOn, bgmEnabled: !anyOn });
      this.showToast(!anyOn ? '🔊 효과음과 배경음악을 켰어요!' : '🔇 모든 소리를 껐어요 (음소거)');
    });
    actionsEl.querySelector('#btn-pause-settings')?.addEventListener('click', () => {
      this.callbacks.onTogglePause?.();
    });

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
    const sortedTasks = sortTasksByPublisher(roomTasks, this.selectedPublisher);
    const activeTaskId =
      this.currentRoomTab === 'C'
        ? stateC.activeTaskId
        : this.currentRoomTab === 'B'
        ? stateB.activeTaskId
        : this.currentRoomTab === 'D'
        ? stateD.activeTaskId
        : stateA.activeTaskId;
    const activeView = toStudentTaskView(activeTaskId);
    const activeTaskObj = roomTasks.find((t) => t.id === activeTaskId) ?? roomTasks[0];
    const briefGuide = activeTaskObj ? getTaskBriefGuideKo(activeTaskObj) : activeView.submissionGuide;

    el.innerHTML = `
      <div style="flex:1;min-width:240px">
        <div class="task-question"><span class="task-chip">오늘의 탐구</span> ${activeView.question}</div>
        <div style="font-size:13px;color:#1b4965;font-weight:700;margin-top:4px;line-height:1.45">
          💡 <b>실험 안내:</b> ${briefGuide}
        </div>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
        <select id="publisher-select" aria-label="교과서 출판사 선택" style="min-height:42px;border-radius:12px;border:2px solid #d0bfff;background:#f8f0fc;color:#4a2574;font-weight:700;padding:0 10px">
          ${PUBLISHERS.map(
            (p) =>
              `<option value="${p.id}" ${p.id === this.selectedPublisher ? 'selected' : ''}>📚 ${p.nameKo}</option>`
          ).join('')}
        </select>
        <select id="task-select" aria-label="탐구 주제 선택">
          ${sortedTasks
            .map(
              (item) =>
                `<option value="${item.task.id}" ${item.task.id === activeTaskId ? 'selected' : ''}>${item.badgeText} · ${item.task.q}</option>`
            )
            .join('')}
        </select>
      </div>
    `;

    const pubSel = el.querySelector('#publisher-select') as HTMLSelectElement;
    pubSel.addEventListener('change', () => {
      this.selectedPublisher = pubSel.value as PublisherId;
      try {
        localStorage.setItem('science-sim-v2-publisher', this.selectedPublisher);
      } catch {
        // ignore storage errors
      }
      this.renderTaskBanner(stateA, stateC, stateB, stateD);
    });

    const sel = el.querySelector('#task-select') as HTMLSelectElement;
    sel.addEventListener('change', () => {
      const nextId = sel.value;
      if (this.currentRoomTab === 'C') {
        this.callbacks.onAstroCommand({ action: 'switch_task', taskId: nextId });
      } else if (this.currentRoomTab === 'B') {
        this.callbacks.onEarthCommand({ action: 'switch_task', taskId: nextId });
      } else if (this.currentRoomTab === 'D') {
        this.callbacks.onLifeCommand({ action: 'switch_task', taskId: nextId });
      } else {
        if (nextId !== stateA.activeTaskId) {
          this.pendingTopicSwitchId = nextId;
          this.renderStationModal(stateA);
        }
      }
    });
  }

  private renderLifeTelemetry(stateD: LifeState): void {
    const plant = evaluatePlantGrowth(stateD.expWater, stateD.expLight, stateD.plantDayIdx);
    const fw = analyzeFoodWeb(stateD.foodWebLinks);
    const pill = this.root.querySelector('#telemetry-pill') as HTMLElement;
    pill.style.display = 'block';
    const advSlot = this.root.querySelector('#adventure-overlay-slot');
    if (advSlot) advSlot.innerHTML = '';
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
    const pill = this.root.querySelector('#telemetry-pill') as HTMLElement;
    pill.style.display = 'block';
    const advSlot = this.root.querySelector('#adventure-overlay-slot');
    if (advSlot) advSlot.innerHTML = '';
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
    const pill = this.root.querySelector('#telemetry-pill') as HTMLElement;
    pill.innerHTML = '';
    pill.style.display = 'none';

    const advSlot = this.root.querySelector('#adventure-overlay-slot');
    if (advSlot) {
      const vm = stateC.astroViewMode;
      const hDisplay = Math.floor(stateC.koreaHour_kst);
      const mDisplay = Math.round((stateC.koreaHour_kst % 1) * 60);
      const sliderHrVal = stateC.koreaHour_kst < 12 ? stateC.koreaHour_kst + 24 : stateC.koreaHour_kst;

      const activePlanetMoons = stateC.selectedPlanetId ? getMoonsForPlanet(stateC.selectedPlanetId) : [];
      const simSpeeds = [0.5, 1, 3, 8];
      const vrStatus = this.callbacks.getKoreaSkyVrStatus?.() ?? {
        gyroEnabled: false,
        gyroHasReading: false,
        vrMode: 'off' as const,
        constellationsVisible: true,
        fovDeg: 58
      };
      const isStereoVr = vrStatus.vrMode === 'stereo';

      const bottomControlsHtml =
        vm === 'solar_system'
          ? `
            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:6px;width:100%">
              <button class="astro-pill-btn ${stateC.orbitSimPlaying ? 'active' : ''}" id="hud-orbit-play-toggle" style="border-color:#4ade80">
                ${stateC.orbitSimPlaying ? '⏸️ 공전 정지' : '▶️ 공전 시작'}
              </button>
              ${simSpeeds
                .map(
                  (sp) =>
                    `<button class="astro-pill-btn ${Math.abs(stateC.orbitSimSpeed - sp) < 0.05 ? 'active' : ''}" data-hud-orbit-spd="${sp}" style="min-height:36px;padding:3px 10px;font-size:13px">${sp}×</button>`
                )
                .join('')}
              <span style="opacity:0.45">|</span>
              ${SOLAR_SYSTEM_BODIES.map(
                (b) =>
                  `<button class="astro-pill-btn ${stateC.selectedPlanetId === b.id && !stateC.selectedMoonId ? 'active' : ''}" data-hud-planet="${b.id}">${b.id === 'sun' ? '☀️ ' : ''}${b.nameKo}</button>`
              ).join('')}
              ${
                stateC.selectedPlanetId || stateC.selectedMoonId
                  ? '<button class="astro-pill-btn" id="hud-planet-reset" style="border-color:#38bdf8;color:#7dd3fc">🔙 태양계 전체</button>'
                  : ''
              }
            </div>
            ${
              activePlanetMoons.length > 0
                ? `<div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:6px;width:100%;padding-top:4px;border-top:1px solid rgba(125,211,252,0.22)">
                    <span style="color:#7dd3fc;font-size:14px">🛰️ 유명 위성 확대:</span>
                    ${activePlanetMoons
                      .map(
                        (mn) =>
                          `<button class="astro-pill-btn ${stateC.selectedMoonId === mn.id ? 'active' : ''}" data-hud-moon="${mn.id}" style="min-height:36px;padding:4px 12px;font-size:14px;border-color:${mn.accentHex}">🌙 ${mn.nameKo}</button>`
                      )
                      .join('')}
                    ${
                      stateC.selectedMoonId
                        ? `<button class="astro-pill-btn" id="hud-moon-back-planet" style="min-height:36px;padding:4px 12px;font-size:13px;border-color:#fde047;color:#fde68a">↩️ 행성으로 돌아가기</button>`
                        : ''
                    }
                  </div>`
                : ''
            }
          `
          : vm === 'korea_sky'
          ? `
            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:6px;width:100%">
              <span style="color:#fde047">🇰🇷 대한민국</span>
              <select id="hud-korea-month" style="min-height:38px;border-radius:12px;border:2px solid #38bdf8;background:#0e2444;color:#ffffff;font-family:var(--font-display);font-size:15px;padding:0 10px">
                ${Array.from({ length: 12 }, (_, i) => i + 1)
                  .map(
                    (mo) =>
                      `<option value="${mo}" ${mo === stateC.koreaMonth ? 'selected' : ''}>${mo}월 (${
                        mo >= 3 && mo <= 5 ? '봄' : mo >= 6 && mo <= 8 ? '여름' : mo >= 9 && mo <= 11 ? '가을' : '겨울'
                      })</option>`
                  )
                  .join('')}
              </select>
              <span style="color:#7dd3fc;min-width:74px;text-align:center">${hDisplay}시 ${mDisplay === 0 ? '정각' : `${mDisplay}분`}</span>
              <input type="range" class="astro-sky-slider" id="hud-korea-hour" min="18" max="30" step="0.5" value="${sliderHrVal}" aria-label="대한민국 밤하늘 시각" />
              <button class="astro-pill-btn" id="hud-korea-step">+1시간 ▶</button>
              <button class="astro-pill-btn ${Math.abs(stateC.koreaLookAzimuth_deg - 180) < 25 ? 'active' : ''}" data-hud-az="180">남쪽</button>
              <button class="astro-pill-btn ${stateC.koreaLookAzimuth_deg < 25 || stateC.koreaLookAzimuth_deg > 335 ? 'active' : ''}" data-hud-az="0">북쪽(북극성)</button>
              <button class="astro-pill-btn ${Math.abs(stateC.koreaLookAzimuth_deg - 90) < 25 ? 'active' : ''}" data-hud-az="90">동쪽</button>
              <button class="astro-pill-btn ${Math.abs(stateC.koreaLookAzimuth_deg - 270) < 25 ? 'active' : ''}" data-hud-az="270">서쪽</button>
            </div>
            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:6px;width:100%;padding-top:4px;border-top:1px solid rgba(125,211,252,0.22)">
              <button class="astro-pill-btn ${vrStatus.gyroEnabled ? 'active' : ''}" id="hud-korea-gyro" style="border-color:#38bdf8" title="모바일·태블릿을 들고 북·남·하늘 위로 움직이면 돔 시점이 따라갑니다">
                📱 ${vrStatus.gyroEnabled ? '자이로 센서 ON' : '모바일 센서 시점'}
              </button>
              <button class="astro-pill-btn ${vrStatus.vrMode !== 'off' ? 'active' : ''}" id="hud-korea-vr" style="border-color:#c084fc" title="WebXR 헤드셋 또는 입체 분할 VR 고글 모드">
                🥽 ${vrStatus.vrMode !== 'off' ? 'VR 종료' : '실제 VR 모드'}
              </button>
              <button class="astro-pill-btn" id="hud-korea-meteor" style="border-color:#fde047;color:#fde68a">🌠 별똥별</button>
              <button class="astro-pill-btn ${vrStatus.constellationsVisible ? 'active' : ''}" id="hud-korea-const-toggle" style="min-height:36px;font-size:13px">
                ✨ 별자리 선 ${vrStatus.constellationsVisible ? 'ON' : 'OFF'}
              </button>
              <span style="font-size:13px;color:#93c5fd">🔍 휠 줌 · 화각 ${vrStatus.fovDeg}°</span>
            </div>
          `
          : `
            <button class="astro-pill-btn" id="hud-em-step">+1시간 자전</button>
            <button class="astro-pill-btn" id="hud-em-tilt0">축 0°</button>
            <button class="astro-pill-btn" id="hud-em-tilt23">축 23.44°</button>
            <button class="astro-pill-btn" id="hud-em-focus">🌍 지구 확대</button>
            <button class="astro-pill-btn" id="hud-em-reset">🏠 원위치</button>
          `;

      advSlot.innerHTML = isStereoVr
        ? `
          <div class="vr-stereo-divider" aria-hidden="true"></div>
          <div class="vr-stereo-reticle left" aria-hidden="true"></div>
          <div class="vr-stereo-reticle right" aria-hidden="true"></div>
          <button class="btn sm active vr-exit-fab" id="btn-vr-exit">✕ VR 모드 종료 (ESC)</button>
        `
        : `
        <div class="astro-top-hud">
          <button class="astro-pill-btn" id="btn-astro-left-drawer" style="border-color:#38bdf8">🎛️ 상세 조작</button>
          <div class="astro-mode-switcher" role="tablist" aria-label="천체 관측 모드">
            <button class="astro-mode-btn ${vm === 'solar_system' ? 'active' : ''}" data-astro-mode="solar_system">🪐 태양계 8행성</button>
            <button class="astro-mode-btn ${vm === 'korea_sky' ? 'active' : ''}" data-astro-mode="korea_sky">🇰🇷 대한민국 밤하늘 별자리</button>
            <button class="astro-mode-btn ${vm === 'earth_moon' ? 'active' : ''}" data-astro-mode="earth_moon">🌍 계절·달·그림자</button>
          </div>
          <button class="astro-pill-btn" id="btn-astro-right-drawer" style="border-color:#fde047;color:#fde68a">📝 해설 · 관찰노트</button>
        </div>
        <div class="astro-bottom-dock">
          ${bottomControlsHtml}
        </div>
      `;

      advSlot.querySelector('#btn-vr-exit')?.addEventListener('click', () => {
        this.callbacks.onExitKoreaVr?.();
      });
      advSlot.querySelector('#hud-korea-gyro')?.addEventListener('click', () => {
        this.callbacks.onToggleKoreaGyro?.();
      });
      advSlot.querySelector('#hud-korea-vr')?.addEventListener('click', () => {
        this.callbacks.onToggleKoreaVr?.();
      });
      advSlot.querySelector('#hud-korea-meteor')?.addEventListener('click', () => {
        soundManager.play('zoom');
        this.callbacks.onTriggerMeteor?.();
      });
      advSlot.querySelector('#hud-korea-const-toggle')?.addEventListener('click', () => {
        soundManager.play('click');
        this.callbacks.onToggleKoreaConstellations?.();
      });

      advSlot.querySelector('#btn-astro-left-drawer')?.addEventListener('click', () => {
        this.astroLeftDrawerOpen = !this.astroLeftDrawerOpen;
        if (this.astroLeftDrawerOpen) this.astroRightDrawerOpen = false;
        this.syncBenchFullscreenDom();
        soundManager.play('click');
      });
      advSlot.querySelector('#btn-astro-right-drawer')?.addEventListener('click', () => {
        this.astroRightDrawerOpen = !this.astroRightDrawerOpen;
        if (this.astroRightDrawerOpen) this.astroLeftDrawerOpen = false;
        this.syncBenchFullscreenDom();
        soundManager.play('click');
      });
      advSlot.querySelectorAll('[data-astro-mode]').forEach((b) => {
        b.addEventListener('click', () => {
          const nextMode = b.getAttribute('data-astro-mode') as AstronomyState['astroViewMode'];
          this.callbacks.onAstroCommand({ action: 'set_astro_view', viewMode: nextMode });
        });
      });
      advSlot.querySelector('#hud-orbit-play-toggle')?.addEventListener('click', () => {
        soundManager.play('click');
        this.callbacks.onAstroCommand({ action: 'set_orbit_sim', playing: !stateC.orbitSimPlaying });
      });
      advSlot.querySelectorAll('[data-hud-orbit-spd]').forEach((b) => {
        b.addEventListener('click', () => {
          const sp = Number(b.getAttribute('data-hud-orbit-spd'));
          soundManager.play('click');
          this.callbacks.onAstroCommand({ action: 'set_orbit_sim', playing: true, speed: sp });
        });
      });
      advSlot.querySelectorAll('[data-hud-planet]').forEach((b) => {
        b.addEventListener('click', () => {
          const pid = b.getAttribute('data-hud-planet') as SolarBodyId;
          soundManager.play('zoom');
          this.callbacks.onAstroCommand({ action: 'select_planet', planetId: pid });
        });
      });
      advSlot.querySelectorAll('[data-hud-moon]').forEach((b) => {
        b.addEventListener('click', () => {
          const mid = b.getAttribute('data-hud-moon') as SolarMoonId;
          soundManager.play('zoom');
          this.callbacks.onAstroCommand({ action: 'select_moon', moonId: mid });
        });
      });
      advSlot.querySelector('#hud-moon-back-planet')?.addEventListener('click', () => {
        soundManager.play('click');
        this.callbacks.onAstroCommand({ action: 'select_moon', moonId: null });
      });
      advSlot.querySelector('#hud-planet-reset')?.addEventListener('click', () => {
        soundManager.play('click');
        this.callbacks.onAstroCommand({ action: 'select_planet', planetId: null });
      });
      advSlot.querySelector('#hud-korea-month')?.addEventListener('change', (e) => {
        this.callbacks.onAstroCommand({
          action: 'set_korea_sky',
          month: Number((e.target as HTMLSelectElement).value)
        });
      });
      advSlot.querySelector('#hud-korea-hour')?.addEventListener('input', (e) => {
        this.callbacks.onAstroCommand({
          action: 'set_korea_sky',
          hour_kst: Number((e.target as HTMLInputElement).value) % 24
        });
      });
      advSlot.querySelector('#hud-korea-step')?.addEventListener('click', () => {
        this.callbacks.onAstroCommand({
          action: 'set_korea_sky',
          hour_kst: (stateC.koreaHour_kst + 1) % 24
        });
      });
      advSlot.querySelectorAll('[data-hud-az]').forEach((b) => {
        b.addEventListener('click', () => {
          this.callbacks.onAstroCommand({
            action: 'set_korea_sky',
            azimuth_deg: Number(b.getAttribute('data-hud-az'))
          });
        });
      });
      advSlot.querySelector('#hud-em-step')?.addEventListener('click', () => {
        this.callbacks.onAstroCommand({ action: 'step_time', deltaSpin_deg: 15 });
      });
      advSlot.querySelector('#hud-em-tilt0')?.addEventListener('click', () => {
        this.callbacks.onAstroCommand({ action: 'set_tilt', value: 0 });
      });
      advSlot.querySelector('#hud-em-tilt23')?.addEventListener('click', () => {
        this.callbacks.onAstroCommand({ action: 'set_tilt', value: 23.44 });
      });
      advSlot.querySelector('#hud-em-focus')?.addEventListener('click', () => this.callbacks.onFocusEarth());
      advSlot.querySelector('#hud-em-reset')?.addEventListener('click', () => this.callbacks.onResetAstroCamera());
    }

    const bar = this.root.querySelector('#viewport-bar')!;
    bar.innerHTML = '';
    const plannedEl = this.root.querySelector('#planned-overlay')!;
    plannedEl.innerHTML = '';
  }

  private renderLeftPanel(state: RoomState): void {
    const el = this.root.querySelector('#left-panel')!;
    const studentView = toStudentTaskView(state.activeTaskId);
    const recommended = new Set(studentView.recommendedTools);

    const drawerHeaderHtml =
      this.benchFullscreen && !this.adventureSnap.exploreMode
        ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding-bottom:6px;border-bottom:2px solid var(--border)">
            <b style="font-family:var(--font-display);font-size:17px;color:#1463c9">🧰 도구 · 시약 서랍</b>
            <button class="btn sm" id="btn-close-left-drawer" style="min-height:38px;padding:4px 12px">✕ 닫기</button>
          </div>`
        : '';

    el.innerHTML = `
      ${drawerHeaderHtml}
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

      <div class="card" style="background:linear-gradient(135deg,#f8f0fc,#eef5ff);border-color:#c5a3ff">
        <h3>🧪 시약함 · 약품 보관함</h3>
        <small style="color:#4a2574;font-weight:700;display:block;margin-bottom:8px">산성·염기성·지시약·중성액체·고체가루 30종을 보관함에서 바로 꺼내세요!</small>
        <button class="btn lg grape" id="btn-open-reagent-locker" style="width:100%">🧪 시약함 열기 (약품 꺼내기)</button>
      </div>

      ${this.renderManifestDrawerCard()}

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

    el.querySelector('#btn-close-left-drawer')?.addEventListener('click', () => {
      this.benchLeftDrawerOpen = false;
      this.syncBenchFullscreenDom();
      this.renderTelemetryAndOverlay(state);
    });

    // Reagent Locker button
    el.querySelector('#btn-open-reagent-locker')?.addEventListener('click', () => {
      this.benchLeftDrawerOpen = false;
      this.syncBenchFullscreenDom();
      this.openStationModal = 'reagent_cabinet';
      this.renderStationModal(state);
    });

    this.bindManifestDrawerEvents(el, state);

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
          if (this.benchFullscreen) {
            this.benchLeftDrawerOpen = false;
            this.syncBenchFullscreenDom();
          }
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

        const isFullBench = !exp && this.benchFullscreen;
        const activeView = toStudentTaskView(state.activeTaskId);
        const selObj = this.selectedId ? state.objects.find((o) => o.id === this.selectedId) : null;
        const selManifestInst = this.callbacks.manifestActions
          ?.getSpawnedInstances()
          .find((m) => m.instanceId === this.callbacks.manifestActions?.getSelectedManifestId());
        const selLabel = selManifestInst?.entry.name ?? selObj?.label ?? null;

        const hintHtml =
          this.appSettings.showShortcutHints && !this.pauseMenuOpen && !isFullBench
            ? `<div class="shortcut-hint-strip">${
                exp
                  ? '⌨️ WASD/방향키 이동 · Shift 달리기 · E 상호작용 · Tab 실험대 · ESC 설정'
                  : '⌨️ 드래그 이동 · 방향키 미세조정 · Q/E 회전 · F 확대 · R 원위치 · ESC 설정'
              }</div>`
            : '';

        const missionPillHtml = isFullBench
          ? `<div class="bench-mission-pill"><span class="task-chip">오늘의 탐구</span> ${activeView.question}</div>`
          : '';

        const drawerEdgeBtnsHtml = isFullBench
          ? `
            <button class="bench-drawer-toggle left-edge" id="btn-bench-left-drawer" title="도구·시약 서랍 열기/닫기">
              ${this.benchLeftDrawerOpen ? '◀ 도구함 닫기' : '🧰 도구함'}
            </button>
            <button class="bench-drawer-toggle right-edge" id="btn-bench-right-drawer" title="도구 조작·관찰 기록 서랍 열기/닫기">
              ${
                this.benchRightDrawerOpen
                  ? '조작 닫기 ▶'
                  : selLabel
                  ? `🎛️ ${selLabel} 조작`
                  : '🎛️ 조작·기록'
              }
            </button>
          `
          : '';

        const circuitCornerDockHtml =
          this.circuitCornerOpen && this.callbacks.circuitCornerActions
            ? this.ensureCircuitStudio().renderHtml()
            : '';

        const mobileFsExitHtml = this.mobileFullscreen
          ? `<button class="btn sm active mobile-fs-exit-btn" id="btn-mobile-fs-exit">✕ 전체화면 나가기</button>`
          : '';

        advSlot.innerHTML = `
          ${hintHtml}
          ${missionPillHtml}
          ${drawerEdgeBtnsHtml}
          ${mobileFsExitHtml}
          ${circuitCornerDockHtml}
          <div class="adv-mode-pill">
            <button class="btn sm ${exp ? 'active' : ''}" id="btn-adv-explore">🚶 ${exp ? '교실 탐험 중' : '교실로 나가기'}</button>
            <button class="btn sm ${!exp ? 'primary' : ''}" id="btn-adv-bench">🔬 실험 책상 집중</button>
            ${
              !exp
                ? `<button class="btn sm ${isFullBench ? 'active' : ''}" id="btn-toggle-bench-fs" title="실험 책상 전체화면 / 양쪽 패널 고정 전환">
                    ${isFullBench ? '📐 패널 고정' : '⛶ 책상 전체화면'}
                  </button>`
                : ''
            }
          </div>
          ${
            exp
              ? `<div class="adv-joystick-pad" id="adv-joystick" aria-label="가상 이동 조이스틱">
                  <div class="adv-joystick-ring-labels">
                    <span style="top:6px;left:50%;transform:translateX(-50%)">앞</span>
                    <span style="bottom:6px;left:50%;transform:translateX(-50%)">뒤</span>
                    <span style="left:8px;top:50%;transform:translateY(-50%)">왼</span>
                    <span style="right:8px;top:50%;transform:translateY(-50%)">오른</span>
                  </div>
                  <div class="adv-joystick-knob" id="adv-joystick-knob"></div>
                </div>
                <div class="adv-carry-pill">🎒 손에 든 도구: <b>${carry ? carry.labelKo : '없음'}</b></div>
                ${
                  near
                    ? `<button class="btn active adv-interact-prompt" id="btn-adv-interact">${promptText}</button>
                       <button class="adv-action-fab" id="btn-adv-fab-interact" title="가까운 구역 상호작용 (E)">⚡<span>열기</span></button>`
                    : ''
                }`
              : ''
          }
        `;

        advSlot.querySelector('#btn-adv-explore')?.addEventListener('click', () => this.callbacks.onSetExploreMode(true));
        advSlot.querySelector('#btn-mobile-fs-exit')?.addEventListener('click', () => {
          this.setMobileFullscreen(false);
          soundManager.play('click');
          this.renderTelemetryAndOverlay(state);
        });
        advSlot.querySelector('#btn-adv-bench')?.addEventListener('click', () => this.callbacks.onSetExploreMode(false));
        advSlot.querySelector('#btn-toggle-bench-fs')?.addEventListener('click', () => {
          this.setBenchFullscreen(!this.benchFullscreen);
          soundManager.play('click');
          this.renderTelemetryAndOverlay(state);
        });
        advSlot.querySelector('#btn-bench-left-drawer')?.addEventListener('click', () => {
          this.benchLeftDrawerOpen = !this.benchLeftDrawerOpen;
          if (this.benchLeftDrawerOpen) this.benchRightDrawerOpen = false;
          this.syncBenchFullscreenDom();
          soundManager.play('click');
          this.renderTelemetryAndOverlay(state);
        });
        advSlot.querySelector('#btn-bench-right-drawer')?.addEventListener('click', () => {
          this.benchRightDrawerOpen = !this.benchRightDrawerOpen;
          if (this.benchRightDrawerOpen) this.benchLeftDrawerOpen = false;
          this.syncBenchFullscreenDom();
          soundManager.play('click');
          this.renderTelemetryAndOverlay(state);
        });
        advSlot.querySelector('#btn-adv-interact')?.addEventListener('click', () => this.callbacks.onAdventureInteract());
        advSlot.querySelector('#btn-adv-fab-interact')?.addEventListener('click', () => this.callbacks.onAdventureInteract());
        if (this.circuitCornerOpen && this.callbacks.circuitCornerActions) {
          this.ensureCircuitStudio().bindEvents(advSlot, () => this.renderTelemetryAndOverlay(state));
        }

        // Smooth 360-degree touch & mouse virtual analog thumbstick!
        const joyPad = advSlot.querySelector('#adv-joystick') as HTMLElement | null;
        const joyKnob = advSlot.querySelector('#adv-joystick-knob') as HTMLElement | null;
        if (joyPad && joyKnob) {
          let activePointerId: number | null = null;
          const maxR = 42;
          const updateFromPointer = (clientX: number, clientY: number) => {
            const rect = joyPad.getBoundingClientRect();
            const cx = rect.left + rect.width * 0.5;
            const cy = rect.top + rect.height * 0.5;
            let dx = clientX - cx;
            let dy = clientY - cy;
            const dist = Math.hypot(dx, dy);
            if (dist > maxR) {
              dx = (dx / dist) * maxR;
              dy = (dy / dist) * maxR;
            }
            joyKnob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
            const nx = Math.abs(dx) < 5 ? 0 : dx / maxR;
            const ny = Math.abs(dy) < 5 ? 0 : -dy / maxR;
            this.callbacks.onAdventureDpad(nx, ny);
          };
          const resetJoy = () => {
            activePointerId = null;
            joyKnob.style.transform = 'translate(0px, 0px)';
            this.callbacks.onAdventureDpad(0, 0);
          };
          joyPad.addEventListener('pointerdown', (ev) => {
            ev.preventDefault();
            activePointerId = ev.pointerId;
            try {
              joyPad.setPointerCapture(ev.pointerId);
            } catch {
              // ignore
            }
            updateFromPointer(ev.clientX, ev.clientY);
          });
          joyPad.addEventListener('pointermove', (ev) => {
            if (activePointerId !== ev.pointerId) return;
            ev.preventDefault();
            updateFromPointer(ev.clientX, ev.clientY);
          });
          joyPad.addEventListener('pointerup', (ev) => {
            if (activePointerId !== ev.pointerId) return;
            resetJoy();
          });
          joyPad.addEventListener('pointercancel', resetJoy);
        }
      }
    }

    const pill = this.root.querySelector('#telemetry-pill') as HTMLElement;
    pill.style.display = 'block';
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

    const phys = this.callbacks.getBenchPhysicsSummary?.() ?? { tippedCount: 0, puddleCount: 0, fireCount: 0 };
    const spillAlertCount = phys.tippedCount + phys.puddleCount + phys.fireCount;
    const bar = this.root.querySelector('#viewport-bar')!;
    bar.innerHTML = `
      <button class="btn sm ${this.circuitCornerOpen ? 'active' : 'primary'}" id="btn-open-circuit-corner" title="건전지·저항·모터·전구·전선을 조합하는 3D 전기회로 코너로 이동합니다">⚡ 전기회로 코너</button>
      <button class="btn sm mint" id="btn-spawn-magnet-kit" title="막대자석·침핀·철가루 관찰판·클립·나침반 세트를 한 번에 꺼냅니다">🧲 자석·철가루</button>
      <button class="btn sm" id="btn-spawn-wind-kit" style="border-color:#0ea5e9;color:#0369a1" title="전동 바람 발생기·색종이 조각·실험 가루를 수레 앞에 배치해 바람 실험을 시작합니다">💨 바람 실험</button>
      <button class="btn sm" id="btn-open-microscope" style="border-color:#10b981;color:#047857" title="조동나사·미동나사·배율(40x/100x/400x)로 식물·동물 표피 세포 8종을 실제 현미경처럼 관찰합니다">🔬 현미경 관찰</button>
      <button class="btn sm grape" id="btn-bar-reagents">🧪 시약함</button>
      <button class="btn sm ${spillAlertCount > 0 ? 'danger' : ''}" id="btn-clean-spills" title="화재를 소화하고 넘어진 기구를 바로 세우며 쏟아진 용액을 깨끗이 닦습니다">
        ${phys.fireCount > 0 ? `🧯 소화 · 닦기 (🔥${phys.fireCount})` : `🧹 닦고 세우기${spillAlertCount > 0 ? ` (${spillAlertCount})` : ''}`}
      </button>
      <button class="btn sm ${this.firstPersonHandsOn ? 'active' : ''}" id="btn-toggle-fp-hands">🖐️ 1인칭 손 ${this.firstPersonHandsOn ? 'ON' : 'OFF'}</button>
      <button class="btn sm" id="btn-focus">🔍 가까이</button>
      <button class="btn sm" id="btn-cam-reset">🏠 원래 시점</button>
      <button class="btn sm" id="btn-step">▶️ 10단계</button>
    `;
    bar.querySelector('#btn-open-circuit-corner')?.addEventListener('click', () => {
      this.circuitCornerOpen = !this.circuitCornerOpen;
      if (this.circuitCornerOpen) {
        this.benchLeftDrawerOpen = false;
        this.benchRightDrawerOpen = false;
        this.syncBenchFullscreenDom();
        this.callbacks.circuitCornerActions?.onFocusCircuitCorner();
      }
      this.renderTelemetryAndOverlay(state);
    });
    bar.querySelector('#btn-spawn-magnet-kit')?.addEventListener('click', () => {
      this.circuitCornerOpen = false;
      this.callbacks.circuitCornerActions?.onSpawnMagnetKit();
    });
    bar.querySelector('#btn-spawn-wind-kit')?.addEventListener('click', () => {
      this.circuitCornerOpen = false;
      this.callbacks.circuitCornerActions?.onSpawnWindKit();
    });
    bar.querySelector('#btn-open-microscope')?.addEventListener('click', () => {
      this.openOpticalMicroscope();
    });
    bar.querySelector('#btn-bar-reagents')?.addEventListener('click', () => {
      this.openStationModal = 'reagent_cabinet';
      this.renderStationModal(state);
    });
    bar.querySelector('#btn-clean-spills')?.addEventListener('click', () => {
      this.callbacks.onCleanBenchSpills?.();
    });
    bar.querySelector('#btn-toggle-fp-hands')?.addEventListener('click', () => {
      this.firstPersonHandsOn = !this.firstPersonHandsOn;
      this.callbacks.onToggleFirstPersonHands(this.firstPersonHandsOn);
      this.renderTelemetryAndOverlay(state);
    });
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

    this.renderFloatingObjectActionMenu(state);
  }

  /**
   * Renders an intuitive Floating Contextual Quick-Action Popover anchored directly ABOVE
   * the currently clicked 3D object so students can act & choose reaction targets right on the bench
   * without opening the right sidebar!
   */
  private renderFloatingObjectActionMenu(state: RoomState): void {
    const slot = this.root.querySelector('#object-floating-menu-slot');
    if (!slot) return;
    if (this.currentRoomTab !== 'A' || this.adventureSnap.exploreMode || this.circuitCornerOpen) {
      slot.innerHTML = '';
      return;
    }

    const ma = this.callbacks.manifestActions;
    const selEngine = this.selectedId ? state.objects.find((o) => o.id === this.selectedId) ?? null : null;
    const selManifest =
      !selEngine && ma
        ? ma.getSpawnedInstances().find((m) => m.instanceId === ma.getSelectedManifestId()) ?? null
        : null;

    if (!selEngine && !selManifest) {
      slot.innerHTML = '';
      return;
    }

    const anchor = this.callbacks.circuitCornerActions?.getSelectedScreenAnchor?.() ?? { x: 340, y: 210 };
    let titleText = '';
    let subText = '';
    let actionsHtml = '';

    if (selEngine) {
      const tempC = kelvinToCelsius(selEngine.temp_K).toFixed(1);
      titleText = selEngine.label;
      const vessels = state.objects.filter(
        (o) => o.id !== selEngine.id && ['beaker', 'cup', 'evaporating_dish', 'funnel'].includes(o.type)
      );
      if (['beaker', 'cup', 'evaporating_dish'].includes(selEngine.type)) {
        const vol = getContentsMass_g(selEngine);
        const diss = describeDissolutionAndMixtureState(selEngine.contents, selEngine.temp_K);
        subText = `${vol.toFixed(0)} mL · ${tempC}℃`;
        const hasFunnel = state.objects.some((o) => o.type === 'funnel');
        const dissBanner =
          diss.kind !== 'empty' && diss.kind !== 'pure_liquid'
            ? `<div class="ofm-diss-badge" style="width:100%">${diss.badgeKo}</div>`
            : '';
        actionsHtml = `
          ${dissBanner}
          <button type="button" class="ofm-btn" data-ofm-add="H2O">💧 물 +20mL</button>
          <button type="button" class="ofm-btn" data-ofm-add-solid="NaCl">🧂 소금 +5g</button>
          <button type="button" class="ofm-btn" data-ofm-add-solid="C12H22O11">🍬 설탕 +10g</button>
          <button type="button" class="ofm-btn" data-ofm-add-solid="SiO2">🏖️ 모래 +5g</button>
          <button type="button" class="ofm-btn" data-ofm-add="RED_CABBAGE_IND">🟣 지시약</button>
          <button type="button" class="ofm-btn" data-ofm-add="VINEGAR_SIM">🍋 식초</button>
          <button type="button" class="ofm-btn" data-ofm-add="SOAP_SIM">🧼 비눗물</button>
          ${
            hasFunnel && diss.kind === 'heterogeneous_mixture'
              ? `<button type="button" class="ofm-btn primary" id="ofm-btn-filter-now">⏳ 거름 깔때기로 분리!</button>`
              : ''
          }
          ${
            vessels.length > 0 && vol > 0.1
              ? `<span class="ofm-react-pair">
                   <select id="ofm-pour-target" class="ofm-select">
                     ${vessels.map((v) => `<option value="${v.id}">${v.label}</option>`).join('')}
                   </select>
                   <button type="button" class="ofm-btn primary" id="ofm-btn-pour">🫧 붓기</button>
                 </span>`
              : ''
          }
        `;
      } else if (selEngine.type === 'dropper') {
        const vol = getContentsMass_g(selEngine);
        subText = vol > 0.1 ? `채워짐 ${vol.toFixed(1)}mL` : '비어 있음';
        actionsHtml = `
          <button type="button" class="ofm-btn" data-ofm-dip="bottle-ind">⬆️ 지시약 채취</button>
          <button type="button" class="ofm-btn primary" data-ofm-drop="cup-A">⬇️ 시료 A</button>
          <button type="button" class="ofm-btn primary" data-ofm-drop="cup-B">⬇️ 시료 B</button>
          <button type="button" class="ofm-btn" id="ofm-btn-rep-drop">🧼 새 스포이트</button>
        `;
      } else if (selEngine.type === 'syringe') {
        subText = `${(selEngine.meta.pistonVolume_mL ?? 40).toFixed(0)}mL · ${(selEngine.meta.pressure_atm ?? 1).toFixed(2)}atm`;
        actionsHtml = `
          <button type="button" class="ofm-btn primary" id="ofm-btn-syr-blast">💨 바람 쏘기!</button>
          <button type="button" class="ofm-btn" id="ofm-btn-syr-push">⬇️ 압축</button>
          <button type="button" class="ofm-btn" id="ofm-btn-syr-pull">⬆️ 팽창</button>
        `;
      } else if (selEngine.type === 'cart') {
        subText = `이동 ${(selEngine.meta.position_m ?? 0).toFixed(2)}m · ${(selEngine.meta.accel_m_s2 ?? 0).toFixed(2)}m/s²`;
        actionsHtml = `
          <button type="button" class="ofm-btn primary" id="ofm-btn-cart-push">🚀 밀어보기</button>
          <button type="button" class="ofm-btn" id="ofm-btn-cart-more">💪 힘 +1N</button>
          <button type="button" class="ofm-btn" id="ofm-btn-cart-less">🔽 힘 −1N</button>
        `;
      } else if (selEngine.type === 'hotplate') {
        const pw = selEngine.meta.power_W ?? 0;
        subText = `가열 세기 ${pw.toFixed(0)}W`;
        actionsHtml = `
          <button type="button" class="ofm-btn ${pw > 0 ? 'danger' : 'primary'}" id="ofm-btn-hp-toggle">${pw > 0 ? '⏹️ 가열 끄기' : '🔥 가열 켜기 (200W)'}</button>
        `;
      } else if (selEngine.type === 'scale') {
        subText = `측정 ${(selEngine.meta.lastReading_g ?? 0).toFixed(1)} g`;
        actionsHtml = `<button type="button" class="ofm-btn primary" id="ofm-btn-scale-zero">0️⃣ 영점 맞추기</button>`;
      } else if (selEngine.type === 'thermometer') {
        subText = `${tempC} ℃`;
        actionsHtml = `
          <button type="button" class="ofm-btn primary" data-ofm-probe="beaker-1">🌡️ 비커1 온도</button>
          <button type="button" class="ofm-btn" data-ofm-probe="cup-A">🌡️ 시료A</button>
          <button type="button" class="ofm-btn" data-ofm-probe="">🌬️ 공기</button>
        `;
      } else if (selEngine.type === 'magnet') {
        subText = 'N극(빨강) · S극(파랑)';
        actionsHtml = `
          <button type="button" class="ofm-btn primary" id="ofm-btn-mag-n">🧲 N극 스캔</button>
          <button type="button" class="ofm-btn" id="ofm-btn-mag-s">🧲 S극 스캔</button>
        `;
      } else {
        subText = `${tempC}℃`;
        actionsHtml = `<button type="button" class="ofm-btn primary" id="ofm-btn-open-detail">🎛️ 자세히 조작</button>`;
      }
    } else if (selManifest) {
      titleText = selManifest.entry.name;
      const th = ma?.getThermalState?.(selManifest.instanceId);
      subText = th ? `${th.tempC.toFixed(1)}℃` : `${selManifest.entry.domain} 교구`;

      if (selManifest.assetId === 'wind_blower') {
        const curLvl = this.callbacks.circuitCornerActions?.getWindBlowerSpeed() ?? 2;
        actionsHtml = `
          <button type="button" class="ofm-btn ${curLvl === 0 ? 'danger' : ''}" data-ofm-wind="0">⏹️ 끄기</button>
          <button type="button" class="ofm-btn ${curLvl === 1 ? 'primary' : ''}" data-ofm-wind="1">🍃 약풍</button>
          <button type="button" class="ofm-btn ${curLvl === 2 ? 'primary' : ''}" data-ofm-wind="2">💨 중풍</button>
          <button type="button" class="ofm-btn ${curLvl === 3 ? 'primary' : ''}" data-ofm-wind="3">🌪️ 강풍</button>
        `;
      } else if (selManifest.assetId === 'microscope') {
        actionsHtml = `<button type="button" class="ofm-btn primary" id="ofm-btn-micro">🔬 현미경 접안렌즈 관찰!</button>`;
      } else if (selManifest.assetId === 'alcohol_lamp') {
        const lit = selManifest.glbCtrl?.isActionActive('ignite') ?? false;
        actionsHtml = `
          <button type="button" class="ofm-btn ${lit ? 'danger' : 'primary'}" data-ofm-glb="ignite">${lit ? '🧯 불 끄기' : '🔥 불 켜기'}</button>
          <button type="button" class="ofm-btn" data-ofm-smart="lamp_under_tripod">⬆️ 삼발이 아래로</button>
        `;
      } else if (selManifest.assetId === 'gas_lighter') {
        actionsHtml = `<button type="button" class="ofm-btn primary" data-ofm-smart="ignite_lamp">⚡ 알코올램프 점화!</button>`;
      } else if (['beaker_50', 'beaker_100', 'beaker_250', 'beaker_500', 'erlenmeyer_flask', 'test_tube'].includes(selManifest.assetId)) {
        actionsHtml = `
          <button type="button" class="ofm-btn" data-ofm-smart="mount_tripod">⬆️ 삼발이 위</button>
          <button type="button" class="ofm-btn" data-ofm-smart="mount_hotplate">🔥 가열판 위</button>
          <button type="button" class="ofm-btn" data-ofm-smart="filter_funnel">⏳ 깔때기 거르기</button>
          <button type="button" class="ofm-btn primary" id="ofm-btn-fill-water">💧 물 채우기</button>
        `;
      } else {
        const glbActs = selManifest.glbCtrl?.getActions() ?? [];
        actionsHtml = glbActs
          .slice(0, 3)
          .map((act) => `<button type="button" class="ofm-btn primary" data-ofm-glb="${act.id}">${act.labelKo}</button>`)
          .join('');
      }
    }

    slot.innerHTML = `
      <div class="object-floating-menu" id="object-floating-menu" style="left:${anchor.x.toFixed(1)}px;top:${anchor.y.toFixed(1)}px">
        <div class="ofm-head">
          <span class="ofm-title">${titleText}</span>
          <span class="ofm-sub">${subText}</span>
          <button type="button" class="ofm-close" id="ofm-btn-close" title="닫기">✕</button>
        </div>
        <div class="ofm-actions">
          ${actionsHtml}
          ${selManifest ? `<button type="button" class="ofm-btn" id="ofm-btn-rot">🔄 회전</button>` : ''}
          <button type="button" class="ofm-btn" id="ofm-btn-focus">🔍 확대</button>
          <button type="button" class="ofm-btn" id="ofm-btn-detail">⚙️ 상세</button>
          <button type="button" class="ofm-btn danger" id="ofm-btn-del">🗑️</button>
        </div>
      </div>
    `;

    slot.querySelector('#ofm-btn-close')?.addEventListener('click', () => {
      if (selEngine) this.callbacks.onSelectObject(null);
      if (selManifest) ma?.onSelectManifest(null);
    });
    slot.querySelector('#ofm-btn-focus')?.addEventListener('click', () => {
      if (selEngine) this.callbacks.onFocusSelected();
      else ma?.onFocusManifest?.();
    });
    slot.querySelector('#ofm-btn-detail')?.addEventListener('click', () => {
      if (this.benchFullscreen) {
        this.benchRightDrawerOpen = true;
        this.benchLeftDrawerOpen = false;
        this.syncBenchFullscreenDom();
      } else {
        this.mobilePane = 'right';
        this.root.querySelector('#workspace-root')?.setAttribute('data-mobile-pane', 'right');
      }
      this.renderTelemetryAndOverlay(state);
    });
    slot.querySelector('#ofm-btn-open-detail')?.addEventListener('click', () => {
      (slot.querySelector('#ofm-btn-detail') as HTMLButtonElement | null)?.click();
    });
    slot.querySelector('#ofm-btn-del')?.addEventListener('click', () => {
      if (selEngine) {
        this.callbacks.onSelectObject(null);
        this.callbacks.onCommand({ action: 'remove', source: 'ui', id: selEngine.id });
      } else if (selManifest) {
        ma?.onDeleteManifest(selManifest.instanceId);
      }
    });

    if (selEngine) {
      slot.querySelectorAll('[data-ofm-add]').forEach((b) => {
        b.addEventListener('click', () => {
          const sp = b.getAttribute('data-ofm-add')!;
          const amt = sp === 'RED_CABBAGE_IND' ? 5 : 20;
          this.callbacks.onCommand({ action: 'add_species', source: 'ui', id: selEngine.id, speciesId: sp, amount: amt, unit: 'mL' });
        });
      });
      slot.querySelectorAll('[data-ofm-add-solid]').forEach((b) => {
        b.addEventListener('click', () => {
          const sp = b.getAttribute('data-ofm-add-solid')!;
          const amt = sp === 'C12H22O11' ? 10 : 5;
          this.callbacks.onCommand({ action: 'add_species', source: 'ui', id: selEngine.id, speciesId: sp, amount: amt, unit: 'g' });
        });
      });
      slot.querySelector('#ofm-btn-filter-now')?.addEventListener('click', () => {
        const funnel = state.objects.find((o) => o.type === 'funnel');
        const dish = state.objects.find((o) => o.type === 'evaporating_dish') ?? state.objects.find((o) => o.type === 'beaker' && o.id !== selEngine.id);
        if (funnel && dish) {
          this.callbacks.onCommand({ action: 'filter', source: 'ui', id: funnel.id, from: selEngine.id, to: dish.id });
        }
      });
      slot.querySelector('#ofm-btn-pour')?.addEventListener('click', () => {
        const to = (slot.querySelector('#ofm-pour-target') as HTMLSelectElement | null)?.value;
        if (to) this.callbacks.onCommand({ action: 'transfer', source: 'ui', from: selEngine.id, to, amount: 20, unit: 'mL' });
      });
      slot.querySelectorAll('[data-ofm-dip]').forEach((b) => {
        b.addEventListener('click', () => {
          this.callbacks.onCommand({ action: 'dip_dropper', source: 'ui', id: selEngine.id, from: b.getAttribute('data-ofm-dip')!, amount: 5 });
        });
      });
      slot.querySelectorAll('[data-ofm-drop]').forEach((b) => {
        b.addEventListener('click', () => {
          this.callbacks.onCommand({ action: 'apply_dropper', source: 'ui', id: selEngine.id, to: b.getAttribute('data-ofm-drop')!, amount: 5 });
        });
      });
      slot.querySelector('#ofm-btn-rep-drop')?.addEventListener('click', () => {
        this.callbacks.onCommand({ action: 'replace_dropper', source: 'ui', id: selEngine.id });
      });
      slot.querySelector('#ofm-btn-syr-blast')?.addEventListener('click', () => {
        this.callbacks.circuitCornerActions?.onSyringeAirBlast(selEngine.id);
      });
      slot.querySelector('#ofm-btn-syr-push')?.addEventListener('click', () => {
        this.callbacks.onCommand({ action: 'set_param', source: 'ui', id: selEngine.id, param: 'pressure_atm', value: Math.min(4.0, (selEngine.meta.pressure_atm ?? 1) + 0.65) });
      });
      slot.querySelector('#ofm-btn-syr-pull')?.addEventListener('click', () => {
        this.callbacks.onCommand({ action: 'set_param', source: 'ui', id: selEngine.id, param: 'pressure_atm', value: Math.max(0.5, (selEngine.meta.pressure_atm ?? 1) - 0.45) });
      });
      slot.querySelector('#ofm-btn-cart-push')?.addEventListener('click', () => {
        this.callbacks.onCommand({ action: 'step_physics', source: 'ui', amount: 12 });
      });
      slot.querySelector('#ofm-btn-cart-more')?.addEventListener('click', () => {
        this.callbacks.onCommand({ action: 'set_param', source: 'ui', id: selEngine.id, param: 'netForce_N', value: Math.min(5, (selEngine.meta.netForce_N ?? 1) + 1) });
      });
      slot.querySelector('#ofm-btn-cart-less')?.addEventListener('click', () => {
        this.callbacks.onCommand({ action: 'set_param', source: 'ui', id: selEngine.id, param: 'netForce_N', value: Math.max(0, (selEngine.meta.netForce_N ?? 1) - 1) });
      });
      slot.querySelector('#ofm-btn-hp-toggle')?.addEventListener('click', () => {
        const nextW = (selEngine.meta.power_W ?? 0) > 0 ? 0 : 200;
        this.callbacks.onCommand({ action: 'set_param', source: 'ui', id: selEngine.id, param: 'power_W', value: nextW });
      });
      slot.querySelector('#ofm-btn-scale-zero')?.addEventListener('click', () => {
        this.callbacks.onCommand({ action: 'zero_scale', source: 'ui', id: selEngine.id });
      });
      slot.querySelectorAll('[data-ofm-probe]').forEach((b) => {
        b.addEventListener('click', () => {
          this.callbacks.onCommand({ action: 'set_param', source: 'ui', id: selEngine.id, param: 'probeTargetId', value: b.getAttribute('data-ofm-probe') ?? '' });
        });
      });
      slot.querySelector('#ofm-btn-mag-n')?.addEventListener('click', () => {
        this.callbacks.onCommand({ action: 'set_param', source: 'ui', id: selEngine.id, param: 'magnetScan', value: 120 });
      });
      slot.querySelector('#ofm-btn-mag-s')?.addEventListener('click', () => {
        this.callbacks.onCommand({ action: 'set_param', source: 'ui', id: selEngine.id, param: 'magnetScan', value: -120 });
      });
    } else if (selManifest) {
      slot.querySelector('#ofm-btn-rot')?.addEventListener('click', () => ma?.onRotateManifest90?.());
      slot.querySelector('#ofm-btn-micro')?.addEventListener('click', () => this.openOpticalMicroscope());
      slot.querySelector('#ofm-btn-fill-water')?.addEventListener('click', () => ma?.onSetManifestLiquid(0.75, 0x4fc3f7));
      slot.querySelectorAll('[data-ofm-wind]').forEach((b) => {
        b.addEventListener('click', () => {
          this.callbacks.circuitCornerActions?.onSetWindBlowerSpeed(Number(b.getAttribute('data-ofm-wind')) as 0 | 1 | 2 | 3);
        });
      });
      slot.querySelectorAll('[data-ofm-glb]').forEach((b) => {
        b.addEventListener('click', () => ma?.onTriggerManifestGlbAction?.(b.getAttribute('data-ofm-glb')!));
      });
      slot.querySelectorAll('[data-ofm-smart]').forEach((b) => {
        b.addEventListener('click', () =>
          ma?.onSmartManifestInteract?.(
            b.getAttribute('data-ofm-smart') as 'mount_tripod' | 'mount_hotplate' | 'lamp_under_tripod' | 'ignite_lamp' | 'filter_funnel'
          )
        );
      });
    }
  }

  private ensureCircuitStudio(): CircuitStudioPanel {
    if (!this.circuitStudio) {
      this.circuitStudio = new CircuitStudioPanel({
        getBoardState: () =>
          this.callbacks.circuitCornerActions?.getBoardState() ?? { components: [], wires: [] },
        getBoardSolution: () =>
          this.callbacks.circuitCornerActions?.getBoardSolution() ?? {
            compMetrics: {},
            wireCurrents: {},
            totalBatteryCurrent_A: 0,
            maxBulbBrightness_pct: 0,
            maxMotorRpm: 0,
            activeWireCount: 0,
            isShortCircuit: false,
            hasLitBulb: false,
            hasSpinningMotor: false,
            misconceptionKo: null,
            statusKo: '',
            lessonKo: ''
          },
        onBoardChanged: (nextBoard, noteKo) => {
          this.callbacks.circuitCornerActions?.onSetBoardState(nextBoard, noteKo);
        },
        onClose: () => {
          this.circuitCornerOpen = false;
          soundManager.play('click');
          this.callbacks.onResetCamera();
        }
      });
    }
    return this.circuitStudio;
  }

  private renderManifestDrawerCard(): string {
    const ma = this.callbacks.manifestActions;
    if (!ma) return '';
    const allItems = ma.getManifest();
    const domains: AssetDomain[] = ['물질', '생명', '에너지·물리', '지구와 우주'];
    const filtered = allItems.filter((item) => item.domain === this.activeManifestDomain);
    const spawned = ma.getSpawnedInstances();
    const selectedInstId = ma.getSelectedManifestId();
    const selectedInst = spawned.find((s) => s.instanceId === selectedInstId) ?? null;

    const hasLiquidCtrl = Boolean(selectedInst?.proceduralCtrl?.setLiquid);
    const hasTempCtrl = Boolean(selectedInst?.proceduralCtrl?.setTemperatureC);
    const hasReactionCtrl = Boolean(selectedInst?.proceduralCtrl?.setReactionEffect);
    const glbActions = selectedInst?.glbCtrl?.getActions() ?? [];
    const hasGlbActions = glbActions.length > 0;

    return `
      <div class="card" id="manifest-drawer-card" style="background:linear-gradient(180deg,#ffffff,#f3f8ff);border-color:#93c5fd">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px">
          <h3 style="margin:0">📚 과학 교구 도감 (${allItems.length}종)</h3>
          <button class="btn sm" id="btn-toggle-manifest-drawer" type="button" style="padding:4px 10px">
            ${this.manifestDrawerOpen ? '접기 ▲' : '펼치기 ▼'}
          </button>
        </div>
        ${
          this.manifestDrawerOpen
            ? `
          <div class="manifest-drawer-tabs" role="tablist">
            ${domains
              .map(
                (d) =>
                  `<button type="button" class="manifest-tab-btn ${d === this.activeManifestDomain ? 'active' : ''}" data-manifest-domain="${d}">${d}</button>`
              )
              .join('')}
          </div>
          <div class="manifest-list" id="manifest-item-list">
            ${filtered
              .map(
                (entry) => `<button type="button" class="manifest-item-btn" data-manifest-spawn="${entry.id}" title="클릭하여 실험대 위에 꺼내기">
                  <span style="text-align:left;line-height:1.3">
                    <strong>${entry.name}</strong>
                    <small style="display:block;color:#64748b;font-size:12px">${entry.domain} 실험 교구</small>
                  </span>
                  <span class="manifest-badge procedural">+ 꺼내기</span>
                </button>`
              )
              .join('')}
          </div>

          ${
            spawned.length > 0
              ? `
            <div style="margin-top:10px;padding-top:8px;border-top:1.5px dashed #cbd5e1">
              <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px">
                <strong style="font-size:12px;color:#1e3a8a">🔬 소환된 도감 교구 (${spawned.length})</strong>
                <button type="button" class="btn sm danger" id="btn-manifest-clear-all" style="padding:3px 9px;font-size:11px">전체 초기화</button>
              </div>
              <div style="display:flex;flex-direction:column;gap:4px;max-height:130px;overflow-y:auto">
                ${spawned
                  .map(
                    (inst) => `
                  <div style="display:flex;gap:4px;align-items:center">
                    <button type="button" class="btn sm ${inst.instanceId === selectedInstId ? 'active' : ''}" data-manifest-select="${inst.instanceId}" style="flex:1;justify-content:space-between;padding:4px 8px;font-size:12px">
                      <span>${inst.entry.name}${inst.isPlaceholder ? ' (임시)' : ''}</span>
                      <small>${inst.entry.domain}</small>
                    </button>
                    <button type="button" class="btn sm danger" data-manifest-delete="${inst.instanceId}" title="삭제" style="padding:4px 8px">🗑️</button>
                  </div>`
                  )
                  .join('')}
              </div>
              ${
                selectedInst && (hasLiquidCtrl || hasTempCtrl || hasReactionCtrl || hasGlbActions)
                  ? `
                <div style="margin-top:8px;padding:8px;border-radius:10px;background:#eef6ff;border:1px solid #bfdbfe;display:flex;flex-direction:column;gap:6px">
                  <div style="font-size:12px;font-weight:800;color:#1d4ed8">🎛️ 선택 교구 동작 · 제어: ${selectedInst.entry.name}</div>
                  ${
                    hasGlbActions
                      ? `
                    <div style="display:flex;gap:5px;flex-wrap:wrap">
                      ${glbActions
                        .map((act) => {
                          const isOn = selectedInst.glbCtrl?.isActionActive(act.id) ?? false;
                          return `<button type="button" class="btn sm ${isOn ? 'mint' : 'primary'}" data-manifest-glb-action="${act.id}" style="font-size:12px;padding:5px 10px;color:#ffffff">
                            ${act.icon} ${act.labelKo}${act.toggle ? (isOn ? ' (ON)' : ' (OFF)') : ''}
                          </button>`;
                        })
                        .join('')}
                    </div>`
                      : ''
                  }
                  ${
                    hasLiquidCtrl
                      ? `
                    <label style="font-size:11px;font-weight:700;color:#334155">
                      액체 수위 (${this.manifestLiquidPct}%)
                      <input type="range" id="manifest-liquid-range" min="0" max="100" value="${this.manifestLiquidPct}" style="width:100%" />
                    </label>
                    <div style="display:flex;gap:4px;flex-wrap:wrap">
                      <button type="button" class="btn sm" data-manifest-color="0xef4444" style="font-size:11px;padding:3px 7px">🔴 산성(붉은색)</button>
                      <button type="button" class="btn sm" data-manifest-color="0x7b4ba6" style="font-size:11px;padding:3px 7px">🟣 중성(보라색)</button>
                      <button type="button" class="btn sm" data-manifest-color="0xfacc15" style="font-size:11px;padding:3px 7px">🟡 염기(노란색)</button>
                      <button type="button" class="btn sm" data-manifest-color="0x4fc3f7" style="font-size:11px;padding:3px 7px">💧 맑은 물</button>
                    </div>`
                      : ''
                  }
                  ${
                    hasReactionCtrl
                      ? `
                    <div style="display:flex;gap:4px;flex-wrap:wrap">
                      <button type="button" class="btn sm" data-manifest-particle="bubbles" style="font-size:11px;padding:3px 7px">🫧 기포</button>
                      <button type="button" class="btn sm" data-manifest-particle="steam" style="font-size:11px;padding:3px 7px">☁️ 수증기</button>
                      <button type="button" class="btn sm" data-manifest-particle="smoke" style="font-size:11px;padding:3px 7px">🌋 연기</button>
                      <button type="button" class="btn sm" data-manifest-particle="off" style="font-size:11px;padding:3px 7px">⏹️ 정지</button>
                    </div>`
                      : ''
                  }
                  ${
                    hasTempCtrl
                      ? `
                    <label style="font-size:11px;font-weight:700;color:#334155">
                      온도계 액체 기둥 (${this.manifestTempC}°C)
                      <input type="range" id="manifest-temp-range" min="-10" max="100" value="${this.manifestTempC}" style="width:100%" />
                    </label>`
                      : ''
                  }
                </div>`
                  : ''
              }
            </div>`
              : '<small style="display:block;margin-top:6px;color:#64748b;font-size:13px">교구를 클릭하면 실험대 위에 놓이며, 물체를 누르면 바로 위에 조작 메뉴가 나타납니다.</small>'
          }
        `
            : `<small style="color:#64748b;font-size:13px">펼치기를 눌러 물질·생명·에너지·지구 ${allItems.length}종 교구를 꺼내 보세요.</small>`
        }
      </div>
    `;
  }

  private bindManifestDrawerEvents(el: Element, state: RoomState): void {
    const ma = this.callbacks.manifestActions;
    if (!ma) return;

    el.querySelector('#btn-toggle-manifest-drawer')?.addEventListener('click', () => {
      this.manifestDrawerOpen = !this.manifestDrawerOpen;
      this.renderLeftPanel(state);
    });

    el.querySelectorAll('[data-manifest-domain]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeManifestDomain = btn.getAttribute('data-manifest-domain') as AssetDomain;
        this.renderLeftPanel(state);
      });
    });

    el.querySelectorAll('[data-manifest-spawn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const assetId = btn.getAttribute('data-manifest-spawn');
        if (assetId) {
          if (this.benchFullscreen) {
            this.benchLeftDrawerOpen = false;
            this.syncBenchFullscreenDom();
          }
          ma.onSpawnManifest(assetId);
        }
      });
    });

    el.querySelectorAll('[data-manifest-select]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const instId = btn.getAttribute('data-manifest-select');
        if (instId) ma.onSelectManifest(instId);
      });
    });

    el.querySelectorAll('[data-manifest-delete]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const instId = btn.getAttribute('data-manifest-delete');
        if (instId) ma.onDeleteManifest(instId);
      });
    });

    el.querySelector('#btn-manifest-clear-all')?.addEventListener('click', () => {
      ma.onClearManifest();
    });

    const liqRange = el.querySelector('#manifest-liquid-range') as HTMLInputElement | null;
    liqRange?.addEventListener('input', () => {
      this.manifestLiquidPct = Number(liqRange.value);
      ma.onSetManifestLiquid(this.manifestLiquidPct / 100, this.manifestLiquidColor);
    });

    el.querySelectorAll('[data-manifest-color]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hex = Number(btn.getAttribute('data-manifest-color'));
        if (!Number.isNaN(hex)) {
          this.manifestLiquidColor = hex;
          if (this.manifestLiquidPct < 10) this.manifestLiquidPct = 60;
          ma.onSetManifestLiquid(this.manifestLiquidPct / 100, this.manifestLiquidColor);
        }
      });
    });

    el.querySelectorAll('[data-manifest-particle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.getAttribute('data-manifest-particle');
        if (mode === 'off') {
          ma.onSetManifestReaction(null);
        } else if (mode === 'bubbles' || mode === 'steam' || mode === 'smoke' || mode === 'wind') {
          ma.onSetManifestReaction(mode);
        }
      });
    });

    const tempRange = el.querySelector('#manifest-temp-range') as HTMLInputElement | null;
    tempRange?.addEventListener('input', () => {
      this.manifestTempC = Number(tempRange.value);
      ma.onSetManifestTemp(this.manifestTempC);
    });

    el.querySelectorAll('[data-manifest-glb-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const actionId = btn.getAttribute('data-manifest-glb-action');
        if (actionId) ma.onTriggerManifestGlbAction?.(actionId);
      });
    });
  }

  private renderRightPanel(state: RoomState): void {
    const el = this.root.querySelector('#right-panel')!;
    const selected = this.selectedId ? state.objects.find((o) => o.id === this.selectedId) ?? null : null;
    const ma = this.callbacks.manifestActions;
    const selectedManifestId = ma?.getSelectedManifestId() ?? null;
    const selectedManifest =
      !selected && selectedManifestId
        ? ma?.getSpawnedInstances().find((s) => s.instanceId === selectedManifestId) ?? null
        : null;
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

    const rightDrawerHeaderHtml =
      this.benchFullscreen && !this.adventureSnap.exploreMode
        ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding-bottom:6px;border-bottom:2px solid var(--border)">
            <b style="font-family:var(--font-display);font-size:17px;color:#d97200">🎛️ 도구 조작 · 관찰 기록</b>
            <button class="btn sm" id="btn-close-right-drawer" style="min-height:38px;padding:4px 12px">✕ 닫기</button>
          </div>`
        : '';

    el.innerHTML = `
      ${rightDrawerHeaderHtml}
      ${feedbackBanner}
      ${
        latestNotice
          ? `<div class="notice ${latestNotice.severity}">${latestNotice.message}</div>`
          : ''
      }
      ${mistakeBadge}
      <div class="card" id="inspector-card">
        <h3>🖐️ 선택한 도구 사용하기</h3>
        ${
          selected
            ? this.buildInspectorHtml(selected, state)
            : selectedManifest
            ? this.buildManifestInspectorHtml(selectedManifest)
            : '<p style="margin:0;color:var(--muted);font-weight:700;font-size:15px">👆 3D 실험대 위의 도구를 톡! 누르면 물체 바로 위에 조작 메뉴가 나타납니다.</p>'
        }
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

    el.querySelector('#btn-close-right-drawer')?.addEventListener('click', () => {
      this.benchRightDrawerOpen = false;
      this.syncBenchFullscreenDom();
      this.renderTelemetryAndOverlay(state);
    });

    this.bindInspectorEvents(el, selected, state);
    if (selectedManifest) {
      this.bindManifestInspectorEvents(el, selectedManifest);
    }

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

  private buildManifestInspectorHtml(inst: SpawnedManifestInstance): string {
    const ma = this.callbacks.manifestActions;
    const ts = ma?.getThermalState?.(inst.instanceId);
    const profile = ts?.profile ?? getMaterialProfileForAsset(inst.assetId);
    const flammable = ma?.isFlammable?.(inst.assetId) ?? false;
    const glbActions = inst.glbCtrl?.getActions() ?? [];
    const hasLiquid = Boolean(inst.proceduralCtrl?.setLiquid);
    const hasTemp = Boolean(inst.proceduralCtrl?.setTemperatureC);
    const hasReaction = Boolean(inst.proceduralCtrl?.setReactionEffect);

    const tempVal = ts ? ts.tempC : 25;
    const statusChip = ts?.isBurning
      ? '<span style="background:#ffe3e3;color:#c92a2a;padding:2px 8px;border-radius:99px;font-weight:800">🔥 불이 붙어 타는 중!</span>'
      : ts?.isMelting
      ? '<span style="background:#fff3bf;color:#d9480f;padding:2px 8px;border-radius:99px;font-weight:800">🫠 열변형·녹는 중!</span>'
      : ts?.isBoiling
      ? '<span style="background:#fff3bf;color:#d9480f;padding:2px 8px;border-radius:99px;font-weight:800">🫧 끓는 중 · 증발!</span>'
      : ts?.isEvaporating
      ? '<span style="background:#e7f5ff;color:#0b7285;padding:2px 8px;border-radius:99px;font-weight:800">☁️ 증발 중</span>'
      : ts?.isHeated
      ? '<span style="background:#fff4e6;color:#e8590c;padding:2px 8px;border-radius:99px;font-weight:800">🔥 서서히 가열 중</span>'
      : flammable
      ? '<span style="background:#fff9db;color:#b05a00;padding:2px 8px;border-radius:99px;font-weight:700">⚠️ 가연성 (불 주의)</span>'
      : '<span style="background:#e7f5ff;color:#1864ab;padding:2px 8px;border-radius:99px;font-weight:700">✅ 안정 상태</span>';

    const smartBtns: string[] = [];
    if (inst.assetId === 'alcohol_lamp') {
      smartBtns.push('<button type="button" class="btn sm primary" data-smart-act="lamp_under_tripod">🔥 삼발이 아래로 놓기</button>');
    } else if (inst.assetId === 'gas_lighter') {
      smartBtns.push('<button type="button" class="btn sm primary" data-smart-act="ignite_lamp">⚡ 알코올램프에 불 붙이기</button>');
    } else if (inst.assetId !== 'tripod_gauze') {
      smartBtns.push('<button type="button" class="btn sm primary" data-smart-act="mount_tripod">⬆️ 삼발이 위에 올리기</button>');
      smartBtns.push('<button type="button" class="btn sm active" data-smart-act="mount_hotplate">🔥 전기 가열판 위에 올리기</button>');
    }
    if (hasLiquid) {
      smartBtns.push('<button type="button" class="btn sm mint" data-smart-act="filter_funnel">⏳ 깔때기에 부어 거르기</button>');
    }

    const ignText = profile.ignitionPoint_C
      ? `${profile.ignitionPoint_C}℃${profile.flashPoint_C ? ` (인화 ${profile.flashPoint_C}℃)` : ''}`
      : '불연성';
    const meltOrBoilText = profile.boilingPoint_C
      ? `끓는점 ${profile.boilingPoint_C}℃`
      : profile.meltingPoint_C && profile.meltingPoint_C < 400
      ? `연화·녹는점 ${profile.meltingPoint_C}℃`
      : `비열 ${profile.specificHeat_J_gK} J/g·K`;

    return `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
        <div style="font-family:var(--font-display);font-size:19px;color:#1f3d5c">${inst.entry.name}</div>
        <button type="button" class="btn sm danger" id="btn-right-manifest-delete">🗑️ 치우기</button>
      </div>
      <div style="font-size:13px;font-weight:700;color:var(--muted);background:#f3f8ff;padding:8px 10px;border-radius:12px;display:flex;flex-direction:column;gap:4px">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:4px">
          <span>🌡️ 현재 온도: <b>${tempVal.toFixed(1)} ℃</b></span>
          ${statusChip}
        </div>
        <div style="font-size:12px;color:#334155">
          🧱 재질: <b>${profile.nameKo}</b><br/>
          🔥 발화점: <b>${ignText}</b> · 💧 ${meltOrBoilText}
        </div>
        <small>💡 가열판이나 삼발이 위에 올리면 비열에 따라 온도가 서서히 변하고 끓음·증발·연소·변형이 일어납니다!</small>
      </div>

      ${
        glbActions.length > 0
          ? `
        <div class="step-box">
          <div class="step-title">🎬 전용 동작 · 모션 실행</div>
          <div style="display:flex;flex-direction:column;gap:6px">
            ${glbActions
              .map((act) => {
                const isOn = inst.glbCtrl?.isActionActive(act.id) ?? false;
                return `<button type="button" class="btn lg ${isOn ? 'mint' : 'primary'}" data-right-glb-action="${act.id}" style="color:#ffffff">
                  ${act.icon} ${act.labelKo}${act.toggle ? (isOn ? ' (켜짐 ON)' : ' (꺼짐 OFF)') : ''}
                </button>`;
              })
              .join('')}
          </div>
        </div>`
          : ''
      }

      ${
        smartBtns.length > 0
          ? `
        <div class="step-box">
          <div class="step-title">🔗 다른 도구와 상호작용</div>
          <div class="inspector-row" style="flex-wrap:wrap">
            ${smartBtns.join('')}
          </div>
        </div>`
          : ''
      }

      ${
        hasLiquid || hasReaction || hasTemp
          ? `
        <div class="step-box">
          <div class="step-title">🧪 액체 · 반응 · 눈금 제어</div>
          ${
            hasLiquid
              ? `
            <label style="font-size:12px;font-weight:700">액체 수위 (${this.manifestLiquidPct}%)
              <input type="range" id="right-manifest-liq" min="0" max="100" value="${this.manifestLiquidPct}" style="width:100%" />
            </label>
            <div class="inspector-row" style="flex-wrap:wrap">
              <button type="button" class="btn sm" data-right-liq-color="0xef4444">🔴 산성</button>
              <button type="button" class="btn sm" data-right-liq-color="0x7b4ba6">🟣 중성</button>
              <button type="button" class="btn sm" data-right-liq-color="0xfacc15">🟡 염기</button>
              <button type="button" class="btn sm" data-right-liq-color="0x4fc3f7">💧 물</button>
            </div>`
              : ''
          }
          ${
            hasReaction
              ? `
            <div class="inspector-row" style="flex-wrap:wrap">
              <button type="button" class="btn sm" data-right-particle="bubbles">🫧 기포</button>
              <button type="button" class="btn sm" data-right-particle="steam">☁️ 수증기</button>
              <button type="button" class="btn sm" data-right-particle="smoke">🌋 연기</button>
              <button type="button" class="btn sm" data-right-particle="off">⏹️ 정지</button>
            </div>`
              : ''
          }
          ${
            hasTemp
              ? `
            <label style="font-size:12px;font-weight:700">온도 조절 (${this.manifestTempC}℃)
              <input type="range" id="right-manifest-temp" min="-10" max="100" value="${this.manifestTempC}" style="width:100%" />
            </label>`
              : ''
          }
        </div>`
          : ''
      }

      ${
        inst.assetId === 'wind_blower'
          ? `
        <div class="step-box" style="background:#f0f9ff;border-color:#7dd3fc">
          <div class="step-title">💨 전동 바람 발생기 세기 조절</div>
          <div class="inspector-row" style="flex-wrap:wrap">
            ${([0, 1, 2, 3] as const)
              .map((lvl) => {
                const cur = this.callbacks.circuitCornerActions?.getWindBlowerSpeed() ?? 2;
                const lbl = lvl === 0 ? '⏹️ 끄기' : lvl === 1 ? '🍃 약풍 (4m/s)' : lvl === 2 ? '💨 중풍 (8m/s)' : '🌪️ 강풍 (12.6m/s)';
                return `<button type="button" class="btn sm ${cur === lvl ? 'active' : ''}" data-wind-lvl="${lvl}">${lbl}</button>`;
              })
              .join('')}
          </div>
          <small style="color:#0369a1;font-weight:700">90° 회전하거나 드래그해서 실험 수레·종이 조각·가루 쪽으로 바람을 불어 보세요!</small>
        </div>`
          : ''
      }
      ${
        inst.assetId === 'microscope'
          ? `
        <div class="step-box" style="background:#ecfdf5;border-color:#6ee7b7">
          <div class="step-title">🔬 실제 현미경 접안렌즈 관찰</div>
          <button type="button" class="btn lg primary" id="btn-right-open-microscope" style="width:100%">
            🔬 접안렌즈 들여다보기 (조동·미동나사 · 배율)
          </button>
        </div>`
          : ''
      }

      <div class="inspector-row" style="flex-wrap:wrap">
        <button type="button" class="btn sm" id="btn-right-manifest-rotate">🔄 90° 회전</button>
        <button type="button" class="btn sm" id="btn-right-manifest-focus">🔍 가까이 보기</button>
        <button type="button" class="btn sm danger" id="btn-right-manifest-tip">💥 넘어뜨리기 테스트</button>
      </div>
    `;
  }

  private bindManifestInspectorEvents(el: Element, inst: SpawnedManifestInstance): void {
    const ma = this.callbacks.manifestActions;
    if (!ma) return;

    el.querySelector('#btn-right-manifest-delete')?.addEventListener('click', () => {
      ma.onDeleteManifest(inst.instanceId);
    });
    el.querySelector('#btn-right-manifest-rotate')?.addEventListener('click', () => {
      ma.onRotateManifest90?.();
    });
    el.querySelector('#btn-right-manifest-focus')?.addEventListener('click', () => {
      ma.onFocusManifest?.();
    });
    el.querySelector('#btn-right-manifest-tip')?.addEventListener('click', () => {
      ma.onTipManifestOver?.();
    });
    el.querySelectorAll('[data-wind-lvl]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lvl = Number(btn.getAttribute('data-wind-lvl')) as 0 | 1 | 2 | 3;
        this.callbacks.circuitCornerActions?.onSetWindBlowerSpeed(lvl);
      });
    });
    el.querySelector('#btn-right-open-microscope')?.addEventListener('click', () => {
      this.openOpticalMicroscope();
    });

    el.querySelectorAll('[data-right-glb-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const actId = btn.getAttribute('data-right-glb-action');
        if (actId) ma.onTriggerManifestGlbAction?.(actId);
      });
    });

    el.querySelectorAll('[data-smart-act]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.getAttribute('data-smart-act') as
          | 'mount_tripod'
          | 'mount_hotplate'
          | 'lamp_under_tripod'
          | 'ignite_lamp'
          | 'filter_funnel';
        if (act) ma.onSmartManifestInteract?.(act);
      });
    });

    const liqRange = el.querySelector('#right-manifest-liq') as HTMLInputElement | null;
    liqRange?.addEventListener('input', () => {
      this.manifestLiquidPct = Number(liqRange.value);
      ma.onSetManifestLiquid(this.manifestLiquidPct / 100, this.manifestLiquidColor);
    });
    el.querySelectorAll('[data-right-liq-color]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hex = Number(btn.getAttribute('data-right-liq-color'));
        if (!Number.isNaN(hex)) {
          this.manifestLiquidColor = hex;
          if (this.manifestLiquidPct < 10) this.manifestLiquidPct = 60;
          ma.onSetManifestLiquid(this.manifestLiquidPct / 100, this.manifestLiquidColor);
        }
      });
    });
    el.querySelectorAll('[data-right-particle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.getAttribute('data-right-particle');
        if (mode === 'off') ma.onSetManifestReaction(null);
        else if (mode === 'bubbles' || mode === 'steam' || mode === 'smoke' || mode === 'wind') {
          ma.onSetManifestReaction(mode);
        }
      });
    });
    const tempRange = el.querySelector('#right-manifest-temp') as HTMLInputElement | null;
    tempRange?.addEventListener('input', () => {
      this.manifestTempC = Number(tempRange.value);
      ma.onSetManifestTemp(this.manifestTempC);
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
        <div class="step-box">
          <div style="font-family:var(--font-display);font-size:22px;color:#d95d16">🌡️ ${tempC.toFixed(1)} ℃</div>
          <div class="inspector-row">
            <select id="probe-target" style="flex:1">
              <option value="">실내 공기</option>
              ${targets.map((t) => `<option value="${t.id}" ${obj.meta.probeTargetId === t.id ? 'selected' : ''}>${t.label}</option>`).join('')}
            </select>
            <button class="btn sm primary" id="btn-probe">🖐️ 담가서 온도 재기</button>
          </div>
        </div>
      `;
    } else if (obj.type === 'battery') {
      const inserted = obj.meta.batteryInserted !== false && (obj.meta.voltage_V ?? 1.5) > 0.1;
      const targets = state.objects.filter((o) => ['bulb', 'switch', 'hotplate'].includes(o.type));
      specificControls = `
        <div class="step-box">
          <div class="step-title">🔋 건전지 상태: <b>${inserted ? '끼워짐 (1.5 V)' : '비어 있음 (0 V)'}</b></div>
          <button class="btn lg ${inserted ? '' : 'active'}" id="btn-toggle-battery">
            ${inserted ? '🖐️ 건전지 빼기' : '🖐️ AA 건전지 끼우기!'}
          </button>
          ${
            targets.length > 0
              ? `<div class="inspector-row" style="margin-top:6px">
                  <select id="circuit-target" style="flex:1">
                    ${targets.map((t) => `<option value="${t.id}">${t.label}</option>`).join('')}
                  </select>
                  <button class="btn sm primary" id="btn-connect-wire">🔌 전선 연결</button>
                </div>`
              : `<small style="color:var(--muted)">도구함에서 전구·스위치를 꺼내 전선을 연결해 보세요!</small>`
          }
        </div>
      `;
    } else if (obj.type === 'switch') {
      const closed = Boolean(obj.meta.switchClosed);
      const targets = state.objects.filter((o) => ['battery', 'bulb', 'hotplate'].includes(o.type));
      specificControls = `
        <div class="step-box">
          <div class="step-title">⚡ 스위치 상태: <b>${closed ? '닫힘 (전류 흐름 ON)' : '열림 (전류 차단 OFF)'}</b></div>
          <button class="btn lg ${closed ? 'danger' : 'active'}" id="btn-toggle-switch">
            ${closed ? '🖐️ 스위치 올려서 열기 (OFF)' : '🖐️ 손으로 스위치 누르기 (ON)'}
          </button>
          ${
            targets.length > 0
              ? `<div class="inspector-row" style="margin-top:6px">
                  <select id="circuit-target" style="flex:1">
                    ${targets.map((t) => `<option value="${t.id}">${t.label}</option>`).join('')}
                  </select>
                  <button class="btn sm primary" id="btn-connect-wire">🔌 전선 연결</button>
                </div>`
              : ''
          }
        </div>
      `;
    } else if (obj.type === 'magnet') {
      specificControls = `
        <div class="step-box">
          <div class="step-title">🧲 막대자석 (N극 빨강 · S극 파랑)</div>
          <div class="inspector-row">
            <button class="btn lg active" id="btn-magnet-scan-n">🖐️ N극으로 자석 움직이기</button>
            <button class="btn lg primary" id="btn-magnet-scan-s">🖐️ S극으로 반대로 움직이기</button>
          </div>
          <small style="color:var(--muted)">실험대 위 나침반이나 철가루 근처에서 자석을 움직여 반응을 관찰하세요!</small>
        </div>
      `;
    } else if (obj.type === 'compass') {
      specificControls = `
        <div class="step-box">
          <div class="step-title">🧭 나침반 바늘 각도: <b>${(obj.meta.compassHeading_deg ?? 0).toFixed(0)}°</b></div>
          <small style="color:var(--muted)">막대자석을 꺼내 움직이면 나침반 바늘이 자기장을 따라 회전해요!</small>
        </div>
      `;
    } else if (obj.type === 'syringe') {
      const vol = obj.meta.pistonVolume_mL ?? 40;
      const pAtm = obj.meta.pressure_atm ?? 1.0;
      specificControls = `
        <div class="step-box">
          <div class="step-title">💉 주사기 공기 부피: <b>${vol.toFixed(1)} mL</b> · 압력: <b>${pAtm.toFixed(2)} atm</b></div>
          <div class="inspector-row">
            <button class="btn lg active" id="btn-syringe-push">🖐️ 피스톤 꾹 밀기 (압축)</button>
            <button class="btn lg primary" id="btn-syringe-pull">🖐️ 피스톤 당기기 (팽창)</button>
          </div>
          <button class="btn lg mint" id="btn-syringe-blast" style="width:100%;margin-top:6px">
            💨 주사기로 바람(공기) 쏘기! (수레·종이 밀기)
          </button>
        </div>
      `;
    } else if (obj.type === 'bulb') {
      const lit = (obj.meta.brightness ?? 0) > 0.05;
      specificControls = `
        <div class="step-box">
          <div class="step-title">💡 꼬마전구: <b>${lit ? '환하게 켜짐!' : '꺼짐 (전지·스위치 연결 필요)'}</b></div>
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

    el.querySelector('#btn-toggle-battery')?.addEventListener('click', () => {
      const currentlyIn = obj.meta.batteryInserted !== false && (obj.meta.voltage_V ?? 1.5) > 0.1;
      this.callbacks.onCommand({ action: 'set_param', source: 'ui', id: obj.id, param: 'batteryInserted', value: !currentlyIn });
    });
    el.querySelector('#btn-toggle-switch')?.addEventListener('click', () => {
      this.callbacks.onCommand({ action: 'set_param', source: 'ui', id: obj.id, param: 'switchClosed', value: !obj.meta.switchClosed });
    });
    el.querySelector('#btn-connect-wire')?.addEventListener('click', () => {
      const target = (el.querySelector('#circuit-target') as HTMLSelectElement)?.value;
      if (target) this.callbacks.onCommand({ action: 'connect', source: 'ui', from: obj.id, to: target });
    });
    el.querySelector('#btn-magnet-scan-n')?.addEventListener('click', () => {
      this.callbacks.onCommand({ action: 'set_param', source: 'ui', id: obj.id, param: 'magnetScan', value: 120 });
    });
    el.querySelector('#btn-magnet-scan-s')?.addEventListener('click', () => {
      this.callbacks.onCommand({ action: 'set_param', source: 'ui', id: obj.id, param: 'magnetScan', value: -120 });
    });
    el.querySelector('#btn-syringe-push')?.addEventListener('click', () => {
      const nextP = Math.min(4.0, (obj.meta.pressure_atm ?? 1.0) + 0.65);
      this.callbacks.onCommand({ action: 'set_param', source: 'ui', id: obj.id, param: 'pressure_atm', value: nextP });
    });
    el.querySelector('#btn-syringe-pull')?.addEventListener('click', () => {
      const nextP = Math.max(0.5, (obj.meta.pressure_atm ?? 1.0) - 0.45);
      this.callbacks.onCommand({ action: 'set_param', source: 'ui', id: obj.id, param: 'pressure_atm', value: nextP });
    });
    el.querySelector('#btn-syringe-blast')?.addEventListener('click', () => {
      this.callbacks.circuitCornerActions?.onSyringeAirBlast(obj.id);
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

    // 1. Topic-Switch Bench Cleanup Confirmation Modal (highest priority!)
    if (this.pendingTopicSwitchId && this.currentRoomTab === 'A') {
      const nextTask = getTasksForRoom('A').find((t) => t.id === this.pendingTopicSwitchId);
      const nextGuide = nextTask ? getTaskBriefGuideKo(nextTask) : '';
      root.innerHTML = `
        <div class="modal-backdrop">
          <div class="modal-panel" style="max-width:560px">
            <h2 style="margin:0;color:#1463c9">🧹 실험 주제를 바꿀까요?</h2>
            <div class="card" style="background:#fff9eb;border-color:#ffd43b">
              <div style="font-family:var(--font-display);font-size:18px;color:#102e38">${nextTask ? `${nextTask.id} · ${nextTask.q}` : this.pendingTopicSwitchId}</div>
              <div style="font-size:14px;color:#1b4965;margin-top:6px;font-weight:700">💡 ${nextGuide}</div>
            </div>
            <p style="margin:0;font-weight:700;color:var(--muted)">새 실험을 시작하기 전에 실험대 위 도구들을 모두 정리할까요?</p>
            <div style="display:flex;flex-direction:column;gap:8px">
              <button class="btn lg active" id="btn-topic-clean">🧹 실험대 깨끗이 정리하고 새 주제 시작</button>
              <button class="btn lg primary" id="btn-topic-keep">🧪 기존 도구 그대로 두고 주제만 바꾸기</button>
              <button class="btn sm" id="btn-topic-cancel">취소 (현재 주제 유지)</button>
            </div>
          </div>
        </div>
      `;
      root.querySelector('#btn-topic-clean')?.addEventListener('click', () => {
        const targetId = this.pendingTopicSwitchId!;
        this.pendingTopicSwitchId = null;
        this.callbacks.onCommand({ action: 'reset_bench_for_task', source: 'ui', taskId: targetId });
      });
      root.querySelector('#btn-topic-keep')?.addEventListener('click', () => {
        const targetId = this.pendingTopicSwitchId!;
        this.pendingTopicSwitchId = null;
        this.callbacks.onCommand({ action: 'switch_task', source: 'ui', taskId: targetId });
      });
      root.querySelector('#btn-topic-cancel')?.addEventListener('click', () => {
        this.pendingTopicSwitchId = null;
        this.renderStationModal(stateA);
        const sel = this.root.querySelector('#task-select') as HTMLSelectElement | null;
        if (sel) sel.value = stateA.activeTaskId;
      });
      return;
    }

    if (!this.openStationModal || this.currentRoomTab !== 'A') {
      root.innerHTML = '';
      return;
    }

    const activeView = toStudentTaskView(stateA.activeTaskId);
    let bodyHtml = '';

    if (this.openStationModal === 'reagent_cabinet') {
      const shelfItems = REAGENT_CABINET_ITEMS.filter((r) => r.category === this.activeReagentShelf);
      const targetVessel =
        (this.selectedId &&
          stateA.objects.find((o) => o.id === this.selectedId && ['beaker', 'cup', 'evaporating_dish'].includes(o.type))) ||
        stateA.objects.find((o) => ['beaker', 'cup', 'evaporating_dish'].includes(o.type)) ||
        null;

      bodyHtml = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
          <h2 style="margin:0;color:#6741d9">🧪 과학실 시약함 · 약품 보관함 (${REAGENT_CABINET_ITEMS.length}종)</h2>
          <button class="btn sm" id="btn-close-station">닫기</button>
        </div>
        <p style="margin:0;color:var(--muted);font-weight:700;font-size:14px">
          원하는 약품의 <b>시약병을 실험대로 가져오거나</b>, 현재 용기(<b>${targetVessel ? targetVessel.label : '비커 없음'}</b>)에 바로 넣을 수 있어요!
        </p>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          ${REAGENT_SHELVES.map(
            (s) =>
              `<button class="btn sm ${this.activeReagentShelf === s.id ? 'active' : ''}" data-shelf-tab="${s.id}">${s.icon} ${s.titleKo}</button>`
          ).join('')}
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px;max-height:420px;overflow-y:auto;padding-right:4px">
          ${shelfItems
            .map((item) => {
              const safetyBg =
                item.safety === 'danger' ? '#ffe3e3' : item.safety === 'caution' ? '#fff3bf' : '#e6fcf5';
              const safetyFg =
                item.safety === 'danger' ? '#c92a2a' : item.safety === 'caution' ? '#b05a00' : '#087f5b';
              return `
                <div class="card" style="padding:10px;gap:6px;background:#ffffff">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:6px">
                    <div style="display:flex;align-items:center;gap:8px">
                      <span style="width:20px;height:20px;border-radius:50%;background:${item.colorHex};border:2px solid #adb5bd;display:inline-block;flex-shrink:0"></span>
                      <b style="font-size:15px">${item.nameKo}</b>
                    </div>
                    <span style="font-size:11px;font-weight:800;padding:2px 7px;border-radius:999px;background:${safetyBg};color:${safetyFg}">${item.safetyLabelKo}</span>
                  </div>
                  <small style="color:var(--muted);line-height:1.4">${item.hintKo}</small>
                  <div style="display:flex;gap:6px;margin-top:4px">
                    <button class="btn sm primary" style="flex:1;font-size:12px" data-spawn-reagent="${item.speciesId}" data-reagent-name="${item.nameKo}" data-reagent-color="${item.colorHex}">🧪 시약병 꺼내기</button>
                    ${
                      targetVessel
                        ? `<button class="btn sm mint" style="flex:1;font-size:12px" data-direct-reagent="${item.speciesId}" data-reagent-amt="${item.defaultAmount}" data-reagent-unit="${item.unit}">💧 ${item.defaultAmount}${item.unit} 넣기</button>`
                        : ''
                    }
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      `;
    } else if (this.openStationModal === 'chalkboard') {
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

    root.innerHTML = `<div class="modal-backdrop"><div class="modal-panel" style="max-width:${this.openStationModal === 'reagent_cabinet' ? '820px' : '660px'}">${bodyHtml}</div></div>`;

    root.querySelectorAll('[data-shelf-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        this.activeReagentShelf = b.getAttribute('data-shelf-tab') as ReagentShelfCategory;
        this.renderStationModal(stateA);
      });
    });

    root.querySelectorAll('[data-spawn-reagent]').forEach((b) => {
      b.addEventListener('click', () => {
        const sp = b.getAttribute('data-spawn-reagent')!;
        const nameKo = b.getAttribute('data-reagent-name') || sp;
        const colorHex = b.getAttribute('data-reagent-color') || '#7ccce5';
        this.openStationModal = null;
        this.callbacks.onSetExploreMode(false);
        this.callbacks.onCommand({
          action: 'spawn',
          source: 'ui',
          apparatusType: 'reagent_bottle',
          count: 1,
          label: `${nameKo} 시약병`,
          speciesId: sp,
          amount: 100,
          value: colorHex
        });
      });
    });

    root.querySelectorAll('[data-direct-reagent]').forEach((b) => {
      b.addEventListener('click', () => {
        const sp = b.getAttribute('data-direct-reagent')!;
        const amt = Number(b.getAttribute('data-reagent-amt') || 20);
        const unit = (b.getAttribute('data-reagent-unit') || 'mL') as 'mL' | 'g';
        const targetVessel =
          (this.selectedId &&
            stateA.objects.find((o) => o.id === this.selectedId && ['beaker', 'cup', 'evaporating_dish'].includes(o.type))) ||
          stateA.objects.find((o) => ['beaker', 'cup', 'evaporating_dish'].includes(o.type));
        if (!targetVessel) return;
        this.openStationModal = null;
        this.callbacks.onSetExploreMode(false);
        this.callbacks.onCommand({
          action: 'add_species',
          source: 'ui',
          to: targetVessel.id,
          speciesId: sp,
          amount: amt,
          unit
        });
      });
    });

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

  private renderPauseSettingsModal(): void {
    const root = this.root.querySelector('#pause-modal-root');
    if (!root) return;
    if (!this.pauseMenuOpen) {
      root.innerHTML = '';
      return;
    }

    const s = this.appSettings;
    const lightingOptions: Array<{ id: LightingPreset; label: string }> = [
      { id: 'sunny', label: '☀️ 맑은 오전' },
      { id: 'warm', label: '🌅 따스한 오후' },
      { id: 'evening', label: '🌙 저녁 램프' },
      { id: 'focus', label: '🔬 정밀 관찰' }
    ];

    root.innerHTML = `
      <div class="modal-backdrop" id="pause-backdrop">
        <div class="modal-panel" style="max-width:740px">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
            <h2 style="margin:0;color:#1f3d5c">⏸️ 일시정지 · 과학실 환경 설정</h2>
            <button class="btn primary" id="btn-pause-resume">▶️ 실험 계속하기 (ESC)</button>
          </div>
          <div class="notice">시뮬레이션 시간·열전달·물리 움직임이 안전하게 일시정지되었습니다. 설정은 자동 저장됩니다.</div>

          <div class="settings-section">
            <h3>🔊 소리 · 배경음악 (BGM / 효과음)</h3>
            <div class="settings-row">
              <button class="btn sm ${s.bgmEnabled ? 'active' : ''}" id="set-bgm-toggle" style="min-width:136px">
                ${s.bgmEnabled ? '🎵 배경음악 ON' : '🔇 배경음악 OFF'}
              </button>
              <div class="settings-slider-wrap">
                <input type="range" id="set-bgm-vol" min="0" max="100" value="${Math.round(s.bgmVolume * 100)}" aria-label="배경음악 볼륨" />
                <b id="set-bgm-vol-val" style="min-width:44px;text-align:right">${Math.round(s.bgmVolume * 100)}%</b>
              </div>
            </div>
            <div class="settings-row">
              <button class="btn sm ${s.sfxEnabled ? 'active' : ''}" id="set-sfx-toggle" style="min-width:136px">
                ${s.sfxEnabled ? '🔔 효과음 ON' : '🔕 효과음 OFF'}
              </button>
              <div class="settings-slider-wrap">
                <input type="range" id="set-sfx-vol" min="0" max="100" value="${Math.round(s.sfxVolume * 100)}" aria-label="효과음 볼륨" />
                <b id="set-sfx-vol-val" style="min-width:44px;text-align:right">${Math.round(s.sfxVolume * 100)}%</b>
              </div>
              <button class="btn sm mint" id="set-sfx-test">🎵 소리 테스트</button>
            </div>
          </div>

          <div class="settings-section">
            <h3>☀️ 조명 · 그림자 · 파티클 · 화질</h3>
            <div class="settings-row">
              <b>교실 조명 분위기</b>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                ${lightingOptions
                  .map(
                    (opt) =>
                      `<button class="btn sm ${s.lightingPreset === opt.id ? 'active' : ''}" data-lighting="${opt.id}">${opt.label}</button>`
                  )
                  .join('')}
              </div>
            </div>
            <div class="settings-row">
              <button class="btn sm ${s.shadowsEnabled ? 'active' : ''}" id="set-shadows-toggle">
                ${s.shadowsEnabled ? '🌗 부드러운 그림자 ON' : '🌗 그림자 OFF'}
              </button>
              <button class="btn sm ${s.particlesEnabled ? 'active' : ''}" id="set-particles-toggle">
                ${s.particlesEnabled ? '✨ 파티클·빛줄기 ON' : '✨ 파티클 OFF'}
              </button>
              <button class="btn sm ${s.showShortcutHints ? 'active' : ''}" id="set-hints-toggle">
                ${s.showShortcutHints ? '⌨️ 단축키 안내 ON' : '⌨️ 단축키 안내 OFF'}
              </button>
            </div>
            <div class="settings-row">
              <b>그래픽 화질</b>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <button class="btn sm ${this.graphicsQuality === 'high' ? 'grape' : ''}" data-set-quality="high">✨ 고품질</button>
                <button class="btn sm ${this.graphicsQuality === 'standard' ? 'primary' : ''}" data-set-quality="standard">⚡ 일반</button>
                <button class="btn sm ${this.graphicsQuality === 'low' ? 'mint' : ''}" data-set-quality="low">🔋 저사양</button>
              </div>
            </div>
          </div>

          <div class="settings-section">
            <h3>🎮 조작 감도 · 키보드 단축키 안내</h3>
            <div class="settings-row">
              <b style="min-width:128px">카메라 회전 감도</b>
              <div class="settings-slider-wrap">
                <input type="range" id="set-cam-sens" min="50" max="200" step="10" value="${Math.round(s.cameraSensitivity * 100)}" aria-label="카메라 회전 감도" />
                <b id="set-cam-sens-val" style="min-width:48px;text-align:right">${s.cameraSensitivity.toFixed(1)}×</b>
              </div>
            </div>
            <div class="settings-row">
              <b style="min-width:128px">캐릭터 이동 속도</b>
              <div class="settings-slider-wrap">
                <input type="range" id="set-move-spd" min="60" max="160" step="10" value="${Math.round(s.moveSpeed * 100)}" aria-label="캐릭터 이동 속도" />
                <b id="set-move-spd-val" style="min-width:48px;text-align:right">${s.moveSpeed.toFixed(1)}×</b>
              </div>
            </div>
            <div class="shortcut-grid">
              <div class="shortcut-item"><span>일시정지 · 설정</span><kbd>ESC / P</kbd></div>
              <div class="shortcut-item"><span>소리 음소거 토글</span><kbd>M</kbd></div>
              <div class="shortcut-item"><span>탐험 ↔ 실험대 전환</span><kbd>Tab</kbd></div>
              <div class="shortcut-item"><span>캐릭터 이동 / 달리기</span><kbd>WASD + Shift</kbd></div>
              <div class="shortcut-item"><span>구역 상호작용</span><kbd>E / Space</kbd></div>
              <div class="shortcut-item"><span>선택 도구 미세 이동</span><kbd>방향키</kbd></div>
              <div class="shortcut-item"><span>선택 도구 회전</span><kbd>Q / E</kbd></div>
              <div class="shortcut-item"><span>카메라 확대·축소</span><kbd>+ / -</kbd></div>
              <div class="shortcut-item"><span>선택 도구 확대 / 원위치</span><kbd>F / R</kbd></div>
              <div class="shortcut-item"><span>1인칭 손 표시</span><kbd>H</kbd></div>
              <div class="shortcut-item"><span>실행 취소 / 도구 치우기</span><kbd>Ctrl+Z / Del</kbd></div>
              <div class="shortcut-item"><span>실험실 빠른 전환</span><kbd>1 ~ 5</kbd></div>
            </div>
          </div>

          <div class="inspector-row" style="justify-content:space-between">
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button class="btn sm" id="btn-pause-cam-reset">🏠 카메라 원위치</button>
              <button class="btn sm" id="btn-pause-clean">🧹 실험대 정리</button>
              <button class="btn sm danger" id="btn-pause-reset-settings">🔄 설정 기본값</button>
            </div>
            <button class="btn primary" id="btn-pause-resume-bottom">▶️ 계속하기</button>
          </div>
        </div>
      </div>
    `;

    const resume = () => this.callbacks.onTogglePause?.();
    root.querySelector('#btn-pause-resume')?.addEventListener('click', resume);
    root.querySelector('#btn-pause-resume-bottom')?.addEventListener('click', resume);
    root.querySelector('#pause-backdrop')?.addEventListener('click', (e) => {
      if (e.target === root.querySelector('#pause-backdrop')) resume();
    });

    root.querySelector('#set-bgm-toggle')?.addEventListener('click', () => {
      this.callbacks.onUpdateSettings?.({ bgmEnabled: !s.bgmEnabled });
      soundManager.play('click');
    });
    root.querySelector('#set-sfx-toggle')?.addEventListener('click', () => {
      this.callbacks.onUpdateSettings?.({ sfxEnabled: !s.sfxEnabled });
    });
    root.querySelector('#set-bgm-vol')?.addEventListener('input', (e) => {
      const pct = Number((e.target as HTMLInputElement).value);
      const valEl = root.querySelector('#set-bgm-vol-val');
      if (valEl) valEl.textContent = `${pct}%`;
      this.callbacks.onUpdateSettings?.({ bgmVolume: pct / 100 });
    });
    root.querySelector('#set-sfx-vol')?.addEventListener('input', (e) => {
      const pct = Number((e.target as HTMLInputElement).value);
      const valEl = root.querySelector('#set-sfx-vol-val');
      if (valEl) valEl.textContent = `${pct}%`;
      this.callbacks.onUpdateSettings?.({ sfxVolume: pct / 100 });
    });
    root.querySelector('#set-sfx-test')?.addEventListener('click', () => {
      soundManager.unlock();
      soundManager.play('success');
    });

    root.querySelectorAll('[data-lighting]').forEach((b) => {
      b.addEventListener('click', () => {
        const preset = b.getAttribute('data-lighting') as LightingPreset;
        this.callbacks.onUpdateSettings?.({ lightingPreset: preset });
        soundManager.play('click');
      });
    });

    root.querySelector('#set-shadows-toggle')?.addEventListener('click', () => {
      this.callbacks.onUpdateSettings?.({ shadowsEnabled: !s.shadowsEnabled });
      soundManager.play('click');
    });
    root.querySelector('#set-particles-toggle')?.addEventListener('click', () => {
      this.callbacks.onUpdateSettings?.({ particlesEnabled: !s.particlesEnabled });
      soundManager.play('click');
    });
    root.querySelector('#set-hints-toggle')?.addEventListener('click', () => {
      this.callbacks.onUpdateSettings?.({ showShortcutHints: !s.showShortcutHints });
      soundManager.play('click');
    });
    root.querySelectorAll('[data-set-quality]').forEach((b) => {
      b.addEventListener('click', () => {
        const q = b.getAttribute('data-set-quality') as GraphicsQuality;
        this.graphicsQuality = q;
        this.callbacks.onSetGraphicsQuality(q);
        soundManager.play('click');
        this.renderPauseSettingsModal();
      });
    });

    root.querySelector('#set-cam-sens')?.addEventListener('input', (e) => {
      const v = Number((e.target as HTMLInputElement).value) / 100;
      const valEl = root.querySelector('#set-cam-sens-val');
      if (valEl) valEl.textContent = `${v.toFixed(1)}×`;
      this.callbacks.onUpdateSettings?.({ cameraSensitivity: v });
    });
    root.querySelector('#set-move-spd')?.addEventListener('input', (e) => {
      const v = Number((e.target as HTMLInputElement).value) / 100;
      const valEl = root.querySelector('#set-move-spd-val');
      if (valEl) valEl.textContent = `${v.toFixed(1)}×`;
      this.callbacks.onUpdateSettings?.({ moveSpeed: v });
    });

    root.querySelector('#btn-pause-cam-reset')?.addEventListener('click', () => {
      this.callbacks.onResetCamera();
      this.callbacks.onResetAstroCamera();
      this.callbacks.onResetEarthCamera();
      this.callbacks.onResetLifeCamera();
      soundManager.play('zoom');
      this.showToast('🏠 카메라를 원래 위치로 맞췄어요!');
    });
    root.querySelector('#btn-pause-clean')?.addEventListener('click', () => {
      this.callbacks.onCleanBenchSpills?.();
      soundManager.play('success');
      this.showToast('🧹 실험대를 깨끗하게 정리했어요!');
    });
    root.querySelector('#btn-pause-reset-settings')?.addEventListener('click', () => {
      this.callbacks.onResetSettings?.();
      soundManager.play('click');
      this.showToast('🔄 설정을 기본값으로 되돌렸어요!');
    });
  }
}
