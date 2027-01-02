import './styles.css';
import {
  generateAstronomyTeacherReview,
  generateEarthTeacherReview,
  generateLifeTeacherReview,
  generateTeacherRubricReview
} from './core/assessment.ts';
import { type AstroCommand, AstronomyEngine, type AstronomyState, type SunlightHandoffPayload } from './core/astronomy.ts';
import { TASKS_BY_ID } from './core/catalog.ts';
import { type ActiveSessionContext, ClassroomStore, type StudentSessionRecord } from './core/classroom.ts';
import { type EarthCommand, EarthEngine, type EarthState, type WeatherHandoffToRoomD } from './core/earth.ts';
import { ScienceLabEngine } from './core/engine.ts';
import { FirebaseClassroomAdapter } from './core/firebaseSync.ts';
import { type LifeCommand, LifeEngine, type LifeState } from './core/life.ts';
import { type AppSettings, SettingsStore } from './core/settingsStore.ts';
import { soundManager } from './core/soundManager.ts';
import type { ApparatusType, Command, LabMode, LabObject, RoomId, RoomState } from './core/types.ts';
import { AstronomySceneManager, drawUnifiedObservatoryCanvas } from './render/AstronomySceneManager.ts';
import { EarthSceneManager } from './render/EarthSceneManager.ts';
import { LabSceneManager } from './render/LabSceneManager.ts';
import { LifeSceneManager } from './render/LifeSceneManager.ts';
import { ClassroomPortalModal } from './ui/ClassroomPortal.ts';
import { HudController } from './ui/HudController.ts';

const STORAGE_KEY_A = 'science-simulate-v2-room-A';
const STORAGE_KEY_C = 'science-simulate-v2-room-C';
const STORAGE_KEY_B = 'science-simulate-v2-room-B';
const STORAGE_KEY_D = 'science-simulate-v2-room-D';
const STORAGE_KEY_HANDOFF_CB = 'science-simulate-v2-handoff-C-to-B';
const STORAGE_KEY_HANDOFF_BD = 'science-simulate-v2-handoff-B-to-D';

function loadJson<T>(key: string): T | undefined {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return undefined;
    return JSON.parse(raw) as T;
  } catch {
    return undefined;
  }
}

function saveJson(key: string, val: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // ignore storage quota errors
  }
}

const appRoot = document.getElementById('app')!;
const settingsStore = new SettingsStore();
const classroomStore = new ClassroomStore(true);
const cloudAdapter = new FirebaseClassroomAdapter();
let activeSession: ActiveSessionContext = classroomStore.loadActiveSession();
let liveCloudStudentRec: StudentSessionRecord | null = null;
let isPaused = false;

const engineA = new ScienceLabEngine(loadJson<RoomState>(STORAGE_KEY_A));
const engineC = new AstronomyEngine(loadJson<AstronomyState>(STORAGE_KEY_C));
const engineB = new EarthEngine(loadJson<EarthState>(STORAGE_KEY_B));
const engineD = new LifeEngine(loadJson<LifeState>(STORAGE_KEY_D));

let activeRoomTab: RoomId = 'A';
let selectedObjectId: string | null = null;
let armedTapTool: { type: ApparatusType; label?: string } | null = null;
let sculptSign: 1 | -1 = 1;
let sceneA!: LabSceneManager;
let sceneC!: AstronomySceneManager;
let sceneB!: EarthSceneManager;
let sceneD!: LifeSceneManager;
let portalModal!: ClassroomPortalModal;

function pickLiquidColorHex(obj?: LabObject, speciesId?: string): number {
  if (speciesId === 'RED_CABBAGE_IND') return 0x7b4ba6;
  if (speciesId === 'IODINE_SOL') return 0x9c5a18;
  if (speciesId === 'CUSO4_SOL') return 0x2196f3;
  if (speciesId === 'OIL') return 0xe6c153;
  if (speciesId === 'SiO2') return 0xc8a46e;
  if (speciesId === 'NaCl' || speciesId === 'C12H22O11' || speciesId === 'NaHCO3' || speciesId === 'CaCO3') return 0xf2f4f7;

  if (obj) {
    if (obj.meta.chemicalVisual === 'iodine_blue_black') return 0x1a237e;
    if (obj.meta.chemicalVisual === 'limewater_milky') return 0xedf2f7;
    if (obj.meta.chemicalVisual === 'copper_blue') return 0x2196f3;
    if (obj.meta.indicatorColor && obj.meta.indicatorColor.family !== 'none') {
      const parsed = Number.parseInt(obj.meta.indicatorColor.hex.replace('#', ''), 16);
      if (!Number.isNaN(parsed)) return parsed;
    }
    if (obj.contents.some((c) => c.speciesId === 'RED_CABBAGE_IND')) return 0x7b4ba6;
    if (obj.contents.some((c) => c.speciesId === 'IODINE_SOL')) return 0x9c5a18;
    if (obj.contents.some((c) => c.speciesId === 'CUSO4_SOL')) return 0x2196f3;
    if (obj.contents.some((c) => c.speciesId === 'OIL')) return 0xe6c153;
  }
  return 0x4fc3f7;
}

function triggerSceneAnimationForCommand(cmd: Command, beforeState: RoomState, afterState: RoomState): void {
  const findBefore = (id?: string) => (id ? beforeState.objects.find((o) => o.id === id) : undefined);
  const findAfter = (id?: string) => (id ? afterState.objects.find((o) => o.id === id) : undefined);

  if (cmd.action === 'dip_dropper') {
    const src = findBefore(cmd.from);
    const vol = cmd.amount ?? 5;
    sceneA.playActionAnimation({
      kind: 'dip_dropper',
      actorId: cmd.id,
      targetId: cmd.from,
      colorHex: pickLiquidColorHex(src),
      labelKo: `빨아들이기! +${vol} mL`
    });
  } else if (cmd.action === 'apply_dropper') {
    const dropperId = cmd.id ?? cmd.from;
    const dropper = findBefore(dropperId);
    sceneA.playActionAnimation({
      kind: 'apply_dropper',
      actorId: dropperId,
      targetId: cmd.to,
      colorHex: pickLiquidColorHex(dropper),
      labelKo: '방울 떨어뜨리기!'
    });
  } else if (cmd.action === 'transfer') {
    const src = findBefore(cmd.from);
    const amt = cmd.amount ?? 20;
    sceneA.playActionAnimation({
      kind: 'transfer',
      actorId: cmd.from,
      targetId: cmd.to,
      colorHex: pickLiquidColorHex(src),
      labelKo: `${amt} mL 기울여 붓기!`
    });
  } else if (cmd.action === 'stir') {
    const tgt = findAfter(cmd.id);
    sceneA.playActionAnimation({
      kind: 'stir',
      targetId: cmd.id,
      colorHex: pickLiquidColorHex(tgt),
      labelKo: '유리막대로 젓기!'
    });
  } else if (cmd.action === 'filter') {
    const src = findBefore(cmd.from);
    sceneA.playActionAnimation({
      kind: 'filter',
      actorId: cmd.from,
      targetId: cmd.id ?? 'funnel-1',
      receiverId: cmd.to ?? 'dish-1',
      colorHex: pickLiquidColorHex(src),
      labelKo: '거름종이 여과 중!'
    });
  } else if (cmd.action === 'add_species' || cmd.action === 'add_marble') {
    const tgtId = cmd.to ?? cmd.id;
    sceneA.playActionAnimation({
      kind: 'add_species',
      targetId: tgtId,
      colorHex: pickLiquidColorHex(undefined, cmd.action === 'add_marble' ? 'CaCO3' : cmd.speciesId),
      labelKo: cmd.action === 'add_marble' ? '대리석 투입!' : '시료 넣기!'
    });
  } else if (cmd.action === 'mount') {
    sceneA.playActionAnimation({
      kind: 'mount',
      actorId: cmd.id,
      targetId: cmd.containerId ?? undefined,
      colorHex: 0x2589ff,
      labelKo: '손으로 올려놓기!'
    });
  } else if (cmd.action === 'set_param') {
    if (cmd.param === 'batteryInserted') {
      sceneA.playActionAnimation({
        kind: 'insert_battery',
        targetId: cmd.id,
        colorHex: 0x2f9e44,
        labelKo: cmd.value ? 'AA 건전지 끼우기!' : '건전지 빼기!'
      });
    } else if (cmd.param === 'switchClosed') {
      sceneA.playActionAnimation({
        kind: 'toggle_switch',
        targetId: cmd.id,
        colorHex: cmd.value ? 0xf59f00 : 0x868e96,
        labelKo: cmd.value ? '스위치 눌러 닫기 (ON)!' : '스위치 열어 끄기 (OFF)!'
      });
    } else if (cmd.param === 'probeTargetId' && cmd.value) {
      sceneA.playActionAnimation({
        kind: 'measure_temp',
        actorId: cmd.id,
        targetId: String(cmd.value),
        colorHex: 0xe03131,
        labelKo: '온도계 담가 측정 중!'
      });
    } else if (cmd.param === 'magnetScan') {
      const compass = afterState.objects.find((o) => o.type === 'compass');
      sceneA.playActionAnimation({
        kind: 'use_magnet',
        actorId: cmd.id,
        targetId: compass?.id ?? cmd.id,
        colorHex: 0xe03131,
        labelKo: '막대자석으로 자기장 탐색!'
      });
    } else if (cmd.param === 'pressure_atm') {
      sceneA.playActionAnimation({
        kind: 'operate_syringe',
        targetId: cmd.id,
        colorHex: 0x15aabf,
        labelKo: '주사기 피스톤 조작!'
      });
    } else if (cmd.param === 'power_W') {
      sceneA.playActionAnimation({
        kind: 'turn_hotplate',
        targetId: cmd.id,
        colorHex: 0xff5722,
        labelKo: `가열 다이얼 ${cmd.value}W 조절!`
      });
    }
  } else if (cmd.action === 'step_physics') {
    const cartBefore = findBefore('cart-1');
    const cartAfter = findAfter('cart-1');
    if (
      cartBefore &&
      cartAfter &&
      Math.abs((cartAfter.meta.position_m ?? 0) - (cartBefore.meta.position_m ?? 0)) > 1e-4
    ) {
      sceneA.playActionAnimation({
        kind: 'push_cart',
        targetId: 'cart-1',
        colorHex: 0xff7043,
        labelKo: '실험 수레 이동!'
      });
    }
  }
}

function syncStudentToClassroom(stA: RoomState, stC: AstronomyState, stB: EarthState, stD: LifeState): void {
  if (activeSession.role !== 'student' || !activeSession.classCode || !activeSession.studentKey) return;

  const tab = activeRoomTab;
  const payload =
    tab === 'A'
      ? {
          activeTaskId: stA.activeTaskId,
          recommendedLevel: generateTeacherRubricReview(stA).recommendedLevel,
          observations: stA.observations.map((o) => ({
            id: o.id,
            tick: o.tick,
            taskId: o.taskId,
            timestampIso: o.timestampIso,
            note: o.studentNote,
            classification: o.classification,
            summary: `시료/기구 ${o.snapshot.objectSummaries.length}개 스냅샷`
          })),
          mistakes: stA.mistakes,
          actionLog: stA.history.map((h) => ({
            seq: h.seq,
            tick: h.tick,
            action: h.command.action,
            detail: `${h.command.action} (${h.afterSummary})`,
            timestampIso: h.timestampIso
          }))
        }
      : tab === 'C'
      ? {
          activeTaskId: stC.activeTaskId,
          recommendedLevel: generateAstronomyTeacherReview(stC).recommendedLevel,
          observations: stC.observations.map((o) => ({
            id: o.id,
            tick: o.tick,
            taskId: o.taskId,
            timestampIso: o.timestampIso,
            note: o.studentNote,
            summary: `낮 ${o.metrics.dayLength_hr.toFixed(2)}h · 달 ${Math.round(o.metrics.moonLitFraction * 100)}%`
          })),
          mistakes: [],
          actionLog: stC.history
        }
      : tab === 'B'
      ? {
          activeTaskId: stB.activeTaskId,
          recommendedLevel: generateEarthTeacherReview(stB).recommendedLevel,
          observations: stB.observations.map((o) => ({
            id: o.id,
            tick: o.tick,
            taskId: o.taskId,
            timestampIso: o.timestampIso,
            note: o.studentNote,
            summary: o.metricsSummary
          })),
          mistakes: [],
          actionLog: stB.history
        }
      : {
          activeTaskId: stD.activeTaskId,
          recommendedLevel: generateLifeTeacherReview(stD).recommendedLevel,
          observations: stD.observations.map((o) => ({
            id: o.id,
            tick: o.tick,
            taskId: o.taskId,
            timestampIso: o.timestampIso,
            note: o.studentNote,
            summary: o.metricsSummary
          })),
          mistakes: [],
          actionLog: stD.history
        };

  if (cloudAdapter.isAvailable()) {
    void cloudAdapter.syncStudentProgress(activeSession.classCode, activeSession.studentKey, payload).catch(() => {});
  } else {
    classroomStore.syncStudentProgress(activeSession.classCode, activeSession.studentKey, payload);
  }
}

const refreshAll = (syncToClass = true) => {
  const stA = engineA.getState();
  const stC = engineC.getState();
  const stB = engineB.getState();
  const stD = engineD.getState();
  saveJson(STORAGE_KEY_A, stA);
  saveJson(STORAGE_KEY_C, stC);
  saveJson(STORAGE_KEY_B, stB);
  saveJson(STORAGE_KEY_D, stD);

  if (syncToClass) {
    syncStudentToClassroom(stA, stC, stB, stD);
  }

  const studentRec =
    activeSession.role === 'student' && activeSession.classCode && activeSession.studentKey
      ? cloudAdapter.isAvailable()
        ? liveCloudStudentRec
        : classroomStore.getStudentDetail(activeSession.classCode, activeSession.studentKey)
      : null;

  hud.setSessionInfo(activeSession, studentRec);
  sceneA?.syncState(stA);
  sceneC?.syncState(stC);
  sceneB?.syncState(stB);
  sceneD?.syncState(stD);
  hud.render(stA, stC, stB, stD, engineA.canUndo(), engineC.canUndo(), engineB.canUndo(), engineD.canUndo());
  portalModal.setSession(activeSession);
  portalModal.render(hud.getPortalModalRoot());
};

function playSfxForCommand(cmd: Command, ok: boolean): void {
  if (!ok) {
    soundManager.play('warning');
    return;
  }
  if (cmd.action === 'spawn') soundManager.play('spawn');
  else if (cmd.action === 'remove') soundManager.play('delete');
  else if (cmd.action === 'dip_dropper' || cmd.action === 'apply_dropper') soundManager.play('dropper');
  else if (cmd.action === 'transfer' || cmd.action === 'filter') soundManager.play('pour');
  else if (cmd.action === 'stir' || cmd.action === 'add_species' || cmd.action === 'add_marble') soundManager.play('bubble');
  else if (cmd.action === 'record_observation') {
    soundManager.play('success');
    sceneA?.spawnCenterCelebrationBurst(0x4ade80);
  } else if (cmd.action === 'spill_container') soundManager.play('spill');
  else if (cmd.action === 'set_param' && (cmd.param === 'switchClosed' || cmd.param === 'batteryInserted')) {
    soundManager.play('switch');
  } else if (cmd.action === 'set_param' || cmd.action === 'mount') {
    soundManager.play('click');
  }
}

function applyAppSettings(s: AppSettings): void {
  soundManager.configure({
    sfxEnabled: s.sfxEnabled,
    sfxVolume: s.sfxVolume,
    bgmEnabled: s.bgmEnabled,
    bgmVolume: s.bgmVolume
  });
  hud?.setAppSettings(s);
  sceneA?.applySettings(s);
  sceneB?.applySettings(s);
  sceneC?.applySettings(s);
  sceneD?.applySettings(s);
}

function setSimulationPaused(nextPaused: boolean): void {
  if (isPaused === nextPaused) return;
  isPaused = nextPaused;
  soundManager.play(nextPaused ? 'pause' : 'resume');
  soundManager.setPaused(nextPaused);
  sceneA?.setPaused(nextPaused);
  sceneB?.setPaused(nextPaused);
  sceneC?.setPaused(nextPaused);
  sceneD?.setPaused(nextPaused);
  hud.setPauseMenuOpen(nextPaused);
  refreshAll(false);
}

const hud = new HudController(appRoot, {
  onCommand: (cmd: Command) => {
    const beforeState = engineA.getState();
    const res = engineA.execute(cmd);
    if (cmd.action === 'remove' && cmd.id && cmd.id === selectedObjectId) {
      selectedObjectId = null;
      hud.setSelectedId(null);
      sceneA.setSelectedObject(null);
    }
    playSfxForCommand(cmd, res.ok);
    if (!res.ok && res.message) {
      hud.showCenterWarningPopup('⚠️ 실험 조작 안내', res.message, 'warning');
    } else if (res.ok) {
      const latestNotice = res.state.statusLog[0];
      if (latestNotice && (latestNotice.severity === 'warning' || latestNotice.severity === 'blocked')) {
        hud.showCenterWarningPopup(
          latestNotice.severity === 'blocked' ? '🚨 실험 안전 경고!' : '⚠️ 과학 실험 주의',
          latestNotice.message,
          latestNotice.severity
        );
      }
    }
    refreshAll();
    if (res.ok) {
      triggerSceneAnimationForCommand(cmd, beforeState, res.state);
    }
  },
  onAstroCommand: (cmd: AstroCommand) => {
    engineC.execute(cmd);
    soundManager.play(cmd.action === 'record_observation' ? 'success' : 'click');
    refreshAll();
  },
  onEarthCommand: (cmd: EarthCommand) => {
    engineB.execute(cmd);
    soundManager.play(cmd.action === 'record_observation' ? 'success' : cmd.action === 'set_volcano' ? 'ignite' : 'click');
    refreshAll();
  },
  onLifeCommand: (cmd: LifeCommand) => {
    engineD.execute(cmd);
    soundManager.play(cmd.action === 'record_observation' ? 'success' : 'click');
    refreshAll();
  },
  onUndo: () => {
    if (activeRoomTab === 'C') engineC.undo();
    else if (activeRoomTab === 'B') engineB.undo();
    else if (activeRoomTab === 'D') engineD.undo();
    else engineA.undo();
    soundManager.play('click');
    refreshAll();
  },
  onSelectObject: (id) => {
    selectedObjectId = id;
    hud.setSelectedId(id);
    sceneA.setSelectedObject(id);
    refreshAll(false);
  },
  onArmTapPlace: (type, label) => {
    armedTapTool = type ? { type, label } : null;
    sceneA.setTapPlaceArmed(Boolean(type));
  },
  onFocusSelected: () => sceneA.focusSelected(),
  onResetCamera: () => sceneA.resetCamera(),
  onFocusEarth: () => sceneC.focusEarth(),
  onResetAstroCamera: () => sceneC.resetCamera(),
  onResetEarthCamera: () => sceneB.resetCamera(),
  onResetLifeCamera: () => sceneD.resetCamera(),
  onToggleSculptSign: (sign) => {
    sculptSign = sign;
    hud.setSculptSign(sign);
    refreshAll(false);
  },
  onSetGraphicsQuality: (quality) => {
    sceneA.setGraphicsQuality(quality);
    sceneC.setGraphicsQuality(quality);
    sceneB.setGraphicsQuality(quality);
    sceneD.setGraphicsQuality(quality);
    refreshAll(false);
  },
  onSwitchRoomTab: (roomId) => {
    activeRoomTab = roomId;
    soundManager.setRoom(roomId);
    soundManager.play('click');
    hud.setRoomTab(roomId);
    refreshAll(false);
  },
  onCopySunlightToB: () => {
    const payload = engineC.exportSunlightToRoomB();
    saveJson(STORAGE_KEY_HANDOFF_CB, payload);
    engineB.execute({ action: 'import_sunlight_from_c', payload });
    refreshAll();
  },
  onImportSunlightIntoB: () => {
    const stored = loadJson<SunlightHandoffPayload>(STORAGE_KEY_HANDOFF_CB) ?? engineC.exportSunlightToRoomB();
    engineB.execute({ action: 'import_sunlight_from_c', payload: stored });
    refreshAll();
  },
  onExportWeatherToD: () => {
    const payload = engineB.exportWeatherToRoomD();
    saveJson(STORAGE_KEY_HANDOFF_BD, payload);
    engineD.execute({ action: 'import_weather_from_b', payload });
    refreshAll();
  },
  onImportWeatherIntoD: () => {
    const stored = loadJson<WeatherHandoffToRoomD>(STORAGE_KEY_HANDOFF_BD) ?? engineB.exportWeatherToRoomD();
    engineD.execute({ action: 'import_weather_from_b', payload: stored });
    refreshAll();
  },
  onOpenPortal: (tab) => {
    portalModal.open(tab);
    portalModal.render(hud.getPortalModalRoot());
  },
  onSetExploreMode: (explore) => {
    sceneA.setExploreMode(explore);
    hud.setAdventureSnapshot(sceneA.getAdventureSnapshot());
    refreshAll(false);
  },
  onAdventureDpad: (x, y) => {
    sceneA.setAdventureDpad(x, y);
  },
  onAdventureInteract: () => {
    sceneA.triggerAdventureInteract();
  },
  onAdventurePickFromCabinet: (tool) => {
    sceneA.pickUpAdventureTool(tool);
    hud.setAdventureSnapshot(sceneA.getAdventureSnapshot());
    refreshAll(false);
  },
  onOpenLivingAnatomy: () => {
    activeRoomTab = 'D';
    soundManager.setRoom('D');
    soundManager.play('zoom');
    hud.setRoomTab('D');
    engineD.execute({ action: 'set_view', viewMode: 'anatomy_health' });
    sceneD?.focusAnatomyView();
    refreshAll(false);
  },
  onToggleFirstPersonHands: (enabled) => {
    sceneA.setFirstPersonHandsEnabled(enabled);
    soundManager.play('click');
  },
  onCleanBenchSpills: () => {
    sceneA?.cleanAllSpillsAndStandAll();
    soundManager.play('success');
    refreshAll(false);
  },
  getBenchPhysicsSummary: () => sceneA?.getBenchPhysicsSummary() ?? { tippedCount: 0, puddleCount: 0, fireCount: 0 },
  onTogglePause: () => {
    setSimulationPaused(!isPaused);
  },
  onUpdateSettings: (patch) => {
    const next = settingsStore.update(patch);
    applyAppSettings(next);
    refreshAll(false);
  },
  onResetSettings: () => {
    const next = settingsStore.reset();
    applyAppSettings(next);
    refreshAll(false);
  },
  getAstroOrbitSimDays: () => sceneC?.getOrbitSimElapsedDays() ?? 0,
  getKoreaSkyVrStatus: () =>
    sceneC?.getKoreaSkyVrStatus() ?? {
      gyroEnabled: false,
      gyroHasReading: false,
      vrMode: 'off',
      constellationsVisible: true,
      fovDeg: 58
    },
  onToggleKoreaGyro: () => {
    void sceneC?.toggleGyroSensor();
  },
  onToggleKoreaVr: () => {
    void sceneC?.toggleVrMode();
  },
  onExitKoreaVr: () => {
    void sceneC?.exitVrMode();
  },
  onTriggerMeteor: () => {
    sceneC?.triggerShootingStar();
  },
  onToggleKoreaConstellations: () => {
    sceneC?.toggleKoreaConstellations();
  },
  anatomyActions: {
    getTelemetry: () => sceneD?.getAnatomyTelemetry() ?? null,
    getLayers: () =>
      sceneD?.getAnatomyLayerState() ?? {
        skin: true,
        skeleton: true,
        muscles: true,
        circulatory: true,
        respiratory: true,
        digestive: true,
        excretory: true,
        nervous: true
      },
    onToggleLayer: (layer, visible) => {
      sceneD?.setAnatomyLayer(layer, visible);
      refreshAll(false);
    },
    onMuscleCommand: (cmd) => {
      sceneD?.setAnatomyMuscleCommand(cmd);
      if (cmd === 'flex_arm') engineD.execute({ action: 'set_elbow', angle_deg: 125 });
      else if (cmd === 'extend_arm') engineD.execute({ action: 'set_elbow', angle_deg: 10 });
      refreshAll(false);
    },
    onActivityMode: (mode) => {
      sceneD?.setAnatomyActivity(mode);
      engineD.execute({ action: 'set_diaphragm', pull_pct: mode === 'exercise' ? 85 : 30 });
      refreshAll(false);
    },
    onDigestiveTrace: () => {
      sceneD?.startAnatomyDigestiveTrace();
      refreshAll(false);
    },
    onNerveReflex: () => {
      sceneD?.triggerAnatomyNerveReflex();
      refreshAll(false);
    },
    onSelectOrgan: (organId) => {
      sceneD?.selectAnatomyOrgan(organId);
      soundManager.play('zoom');
      refreshAll(false);
    },
    onResetAnatomyZoom: () => {
      sceneD?.resetAnatomyZoom();
      soundManager.play('click');
      refreshAll(false);
    },
    isOrganZoomed: () => sceneD?.isAnatomyOrganZoomed() ?? false,
    getBotanyInfo: () => sceneD?.getBotanyInfo() ?? null,
    onSetBotanySpecies: (species) => {
      sceneD?.setBotanySpecies(species);
      refreshAll(false);
    },
    onWaterBotany: () => {
      sceneD?.triggerBotanyWatering();
      refreshAll(false);
    },
    onToggleBotanyPhoto: () => {
      sceneD?.toggleBotanyPhotosynthesis();
      refreshAll(false);
    },
    onOpenOpticalMicroscope: (specimenId) => {
      hud.openOpticalMicroscope(specimenId);
    }
  },
  manifestActions: {
    getManifest: () => sceneA?.getAssetManager().getManifest() ?? [],
    getAssetStatus: (id) => sceneA?.getAssetManager().getStatus(id) ?? 'glb_checking',
    getSpawnedInstances: () => sceneA?.getSpawnedManifestInstances() ?? [],
    getSelectedManifestId: () => sceneA?.getSelectedManifestId() ?? null,
    onSpawnManifest: (assetId) => {
      soundManager.play('spawn');
      void sceneA?.spawnManifestAsset(assetId);
    },
    onSelectManifest: (instanceId) => {
      sceneA?.selectManifestInstance(instanceId);
    },
    onDeleteManifest: (instanceId) => {
      soundManager.play('delete');
      sceneA?.deleteManifestInstance(instanceId);
    },
    onClearManifest: () => {
      soundManager.play('delete');
      sceneA?.clearAllManifestInstances();
    },
    onSetManifestLiquid: (fraction, colorHex) => {
      soundManager.play('pour');
      sceneA?.setSelectedManifestLiquid(fraction, colorHex);
    },
    onSetManifestTemp: (tempC) => {
      sceneA?.setSelectedManifestTemperature(tempC);
    },
    onSetManifestReaction: (mode, colorHex) => {
      soundManager.play(mode === 'bubbles' ? 'bubble' : 'click');
      sceneA?.setSelectedManifestReaction(mode, colorHex);
    },
    onTriggerManifestGlbAction: (actionId) => {
      const msg = sceneA?.triggerSelectedManifestGlbAction(actionId);
      soundManager.play(actionId === 'ignite' || actionId === 'spark' ? 'ignite' : 'click');
      if (msg) {
        engineA.recordExternalEvent({ code: 'GLB_ACTION', messageKo: msg, severity: msg.includes('⚠️') ? 'warning' : 'info' });
        if (msg.includes('⚠️')) {
          hud.showCenterWarningPopup('⚠️ 올바른 실험 방법 안내', msg, 'warning');
        }
        refreshAll(false);
      }
    },
    getThermalState: (instanceId) => sceneA?.getManifestThermalState(instanceId),
    isFlammable: (assetId) => sceneA?.isManifestFlammable(assetId) ?? false,
    onRotateManifest90: () => {
      sceneA?.rotateSelectedManifest90();
    },
    onTipManifestOver: () => {
      sceneA?.tipSelectedManifestOver();
    },
    onFocusManifest: () => {
      sceneA?.focusSelectedManifest();
    },
    onSmartManifestInteract: (action) => {
      const msg = sceneA?.runSelectedManifestSmartInteraction(action);
      if (msg) {
        engineA.recordExternalEvent({
          code: 'SMART_INTERACT',
          messageKo: msg,
          severity: msg.includes('⚠️') ? 'warning' : 'info'
        });
        if (msg.includes('⚠️')) {
          hud.showCenterWarningPopup('⚠️ 실험 도구 안내', msg, 'warning');
        }
        refreshAll(false);
      }
    }
  },
  circuitCornerActions: {
    getConfig: () =>
      sceneA?.getCircuitCornerConfig() ?? {
        batteryCount: 2,
        batteryConnection: 'series',
        resistorOhm: 0,
        hasBulb: true,
        bulbCount: 1,
        bulbConnection: 'series',
        hasMotor: true,
        switchClosed: true,
        polarityReversed: false
      },
    getMetrics: () =>
      sceneA?.getCircuitCornerMetrics() ?? {
        totalVoltage_V: 3,
        totalResistance_Ohm: 18.6,
        totalCurrent_A: 0.16,
        bulbCurrent_A: 0.16,
        bulbPower_W: 0.26,
        bulbBrightness_pct: 58,
        motorRpm: 138,
        flowDirection: 1,
        isCircuitClosed: true,
        isShortCircuit: false,
        isOverheated: false,
        statusKo: '회로가 정상 작동 중입니다.',
        lessonKo: '건전지·저항·모터·전구를 조합해 보세요.'
      },
    getBoardState: () => sceneA?.getCircuitBoardState() ?? { components: [], wires: [] },
    getBoardSolution: () =>
      sceneA?.getCircuitBoardSolution() ?? {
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
    onSetBoardState: (board, noteKo) => {
      const sol = sceneA?.setCircuitBoardState(board);
      if (sol?.isShortCircuit) {
        hud.showCenterWarningPopup(
          '🚨 합선(단락) 위험 경고!',
          sol.misconceptionKo ?? '전지의 (+)극과 (−)극이 전구·저항 없이 직접 연결되었습니다!',
          'blocked'
        );
      }
      if (noteKo) {
        engineA.recordExternalEvent({
          code: sol?.isShortCircuit ? 'CIRCUIT_SHORT' : 'CIRCUIT_BOARD',
          messageKo: noteKo,
          severity: sol?.isShortCircuit ? 'warning' : 'info'
        });
      }
    },
    onUpdateConfig: (patch) => {
      const m = sceneA?.updateCircuitCornerConfig(patch);
      if (m?.isShortCircuit || m?.isOverheated) {
        soundManager.play('warning');
      } else if ('switchClosed' in patch || 'polarityReversed' in patch) {
        soundManager.play('switch');
      } else {
        soundManager.play('click');
      }
      if (m) {
        engineA.recordExternalEvent({
          code: m.isShortCircuit ? 'CIRCUIT_SHORT' : 'CIRCUIT_CORNER',
          messageKo: `⚡ 전기회로 코너: ${m.totalVoltage_V.toFixed(1)}V · 전류 ${m.totalCurrent_A.toFixed(2)}A · 전구 밝기 ${m.bulbBrightness_pct}% · 모터 ${m.motorRpm}RPM (${m.statusKo})`,
          severity: m.isShortCircuit ? 'warning' : 'info'
        });
      }
      refreshAll(false);
    },
    onFocusCircuitCorner: () => {
      soundManager.play('zoom');
      sceneA?.focusCircuitCorner();
      hud.setAdventureSnapshot(sceneA.getAdventureSnapshot());
      hud.showToast('⚡ 전기회로 코너로 이동했습니다! 건전지·저항·모터·전구를 조합해 보세요.');
      refreshAll(false);
    },
    onSpawnMagnetKit: () => {
      soundManager.play('spawn');
      void sceneA?.spawnMagnetExperimentKit().then(() => {
        hud.setAdventureSnapshot(sceneA.getAdventureSnapshot());
        engineA.recordExternalEvent({
          code: 'MAGNET_KIT',
          messageKo: '🧲 막대자석 · 침핀 · 철가루 관찰판 · 철 클립 · 나침반 실험 세트를 배치했습니다! 자석을 드래그해 보세요.',
          severity: 'info'
        });
        hud.showToast('🧲 자석·침핀·철가루·클립·나침반 세트를 꺼냈습니다! 자석을 가까이 드래그해 보세요.');
        refreshAll(false);
      });
    },
    onSpawnWindKit: () => {
      soundManager.play('spawn');
      void sceneA?.spawnWindExperimentKit().then(() => {
        hud.setAdventureSnapshot(sceneA.getAdventureSnapshot());
        engineA.recordExternalEvent({
          code: 'WIND_KIT',
          messageKo: '💨 전동 바람 발생기 · 색종이 조각 · 실험 가루 더미를 수레 앞에 배치했습니다! 바람 세기를 조절하거나 무거운 물체로 바람을 막아 보세요.',
          severity: 'info'
        });
        hud.showToast('💨 바람 실험 세트를 배치했습니다! 수레가 밀리고 가벼운 종이·가루가 날아갑니다.');
        refreshAll(false);
      });
    },
    onSetWindBlowerSpeed: (level) => {
      soundManager.play('switch');
      sceneA?.setWindBlowerSpeed(level);
      const speedKo = level === 0 ? '정지 (0 m/s)' : level === 1 ? '약풍 (4.2 m/s)' : level === 2 ? '중풍 (8.2 m/s)' : '강풍 (12.6 m/s)';
      engineA.recordExternalEvent({
        code: 'WIND_SPEED',
        messageKo: `💨 전동 바람 발생기 세기 변경: ${speedKo}`,
        severity: 'info'
      });
      refreshAll(false);
    },
    getWindBlowerSpeed: () => sceneA?.getWindBlowerSpeed() ?? 0,
    onSyringeAirBlast: (syringeId) => {
      const ok = sceneA?.triggerSyringeAirBlast(syringeId);
      if (ok) {
        engineA.recordExternalEvent({
          code: 'SYRINGE_AIR_BLAST',
          messageKo: '💨 주사기 피스톤을 빠르게 밀어 압축 공기를 발사했습니다! 앞쪽 수레와 가벼운 물체에 바람 힘이 전달됩니다.',
          severity: 'info'
        });
        hud.showToast('💨 주사기에서 강한 바람을 발사했습니다!');
        refreshAll(false);
      }
    },
    onRecordMicroscopeFocus: (summaryKo) => {
      engineA.recordExternalEvent({
        code: 'MICROSCOPE_OBSERVE',
        messageKo: summaryKo,
        severity: 'info'
      });
      hud.showToast('✨ 현미경 초점이 선명하게 맞았습니다!');
      refreshAll(false);
    },
    getSelectedScreenAnchor: () => sceneA?.getSelectedObjectScreenAnchor() ?? null
  }
});

portalModal = new ClassroomPortalModal(classroomStore, cloudAdapter, activeSession, {
  onSessionChanged: (ctx, assignedTaskId, assignedMode) => {
    activeSession = ctx;
    if (cloudAdapter.isAvailable() && ctx.role === 'student' && ctx.classCode && ctx.studentKey) {
      cloudAdapter.subscribeMyStudentRecord(ctx.classCode, ctx.studentKey, (rec) => {
        liveCloudStudentRec = rec;
        refreshAll(false);
      });
    } else if (ctx.role !== 'student') {
      liveCloudStudentRec = null;
    }
    if (assignedTaskId && TASKS_BY_ID[assignedTaskId]) {
      const targetRoom = TASKS_BY_ID[assignedTaskId].roomId;
      activeRoomTab = targetRoom;
      hud.setRoomTab(targetRoom);
      const mode: LabMode = assignedMode ?? 'assessment';
      if (targetRoom === 'A') {
        engineA.execute({ action: 'switch_task', taskId: assignedTaskId });
        engineA.execute({ action: 'set_mode', mode });
      } else if (targetRoom === 'C') {
        engineC.execute({ action: 'switch_task', taskId: assignedTaskId });
        engineC.execute({ action: 'set_mode', mode });
      } else if (targetRoom === 'B') {
        engineB.execute({ action: 'switch_task', taskId: assignedTaskId });
        engineB.execute({ action: 'set_mode', mode });
      } else {
        engineD.execute({ action: 'switch_task', taskId: assignedTaskId });
        engineD.execute({ action: 'set_mode', mode });
      }
    }
    refreshAll(false);
  },
  onClose: () => {
    portalModal.render(hud.getPortalModalRoot());
  }
});

// Live cross-tab sync (Teacher sees Student progress & Student sees Teacher feedback immediately!)
classroomStore.subscribe(() => {
  if (portalModal.isPortalOpen()) {
    portalModal.render(hud.getPortalModalRoot());
  } else if (activeSession.role === 'student') {
    refreshAll(false);
  }
});

sceneA = new LabSceneManager(hud.getCanvasHost(), {
  onSelectObject: (id) => {
    selectedObjectId = id;
    hud.setSelectedId(id);
    sceneA.setSelectedObject(id);
    refreshAll(false);
  },
  onMoveObject: (id, pose) => {
    engineA.execute({ action: 'move', source: 'drag', id, pose });
    refreshAll();
  },
  onDropMount: (childId, parentId) => {
    engineA.execute({ action: 'mount', source: 'drag', id: childId, containerId: parentId });
    refreshAll();
  },
  onDropPour: (fromId, toId) => {
    const beforeState = engineA.getState();
    const cmd: Command = { action: 'transfer', source: 'drag', from: fromId, to: toId, amount: 20, unit: 'mL' };
    const res = engineA.execute(cmd);
    refreshAll();
    if (res.ok) {
      triggerSceneAnimationForCommand(cmd, beforeState, res.state);
    }
  },
  onTapBenchPlace: (worldPos) => {
    if (!armedTapTool) return;
    const { type, label } = armedTapTool;
    armedTapTool = null;
    hud.setArmedTool(null);
    engineA.execute({
      action: 'spawn',
      source: 'tap',
      apparatusType: type,
      count: 1,
      label,
      pose: { position: worldPos, rotation: { x: 0, y: 0, z: 0 } }
    });
    refreshAll();
  },
  onAdventureStateChanged: (snap) => {
    hud.setAdventureSnapshot(snap);
    refreshAll(false);
  },
  onAdventureStationInteract: (station) => {
    if (
      station.kind === 'chalkboard' ||
      station.kind === 'cabinet' ||
      station.kind === 'reagent_cabinet' ||
      station.kind === 'observation_desk'
    ) {
      hud.openWebStationModal(station.kind);
      refreshAll(false);
    } else if (station.kind === 'workbench') {
      const carried = sceneA.consumeCarriedAdventureTool();
      if (carried) {
        engineA.execute({
          action: 'spawn',
          source: 'ui',
          apparatusType: carried.type,
          count: 1,
          label: carried.labelKo
        });
      }
      sceneA.setExploreMode(false);
      hud.setAdventureSnapshot(sceneA.getAdventureSnapshot());
      refreshAll();
    } else if (station.kind === 'cart_track') {
      sceneA.setExploreMode(false);
      selectedObjectId = 'cart-1';
      hud.setSelectedId('cart-1');
      sceneA.setSelectedObject('cart-1');
      sceneA.focusSelected();
      hud.setAdventureSnapshot(sceneA.getAdventureSnapshot());
      refreshAll(false);
    } else if (station.kind === 'anatomy_stand') {
      activeRoomTab = 'D';
      hud.setRoomTab('D');
      engineD.execute({ action: 'set_view', viewMode: 'anatomy_health' });
      sceneD?.focusAnatomyView();
      refreshAll(false);
    }
  },
  onManifestStateChanged: () => {
    refreshAll(false);
  },
  onContainerSpilled: (id) => {
    soundManager.play('spill');
    engineA.execute({ action: 'spill_container', source: 'physics', id });
    refreshAll();
  },
  onBenchPhysicsChanged: (_tipped, _puddles, alertKo) => {
    if (alertKo) {
      const isWarn = alertKo.includes('⚠️') || alertKo.includes('💥') || alertKo.includes('위험') || alertKo.includes('날아갔');
      soundManager.play(alertKo.includes('위험') || alertKo.includes('⚠️') ? 'warning' : 'spill');
      engineA.recordExternalEvent({
        code: 'BENCH_PHYSICS',
        messageKo: alertKo,
        severity: alertKo.includes('위험') ? 'blocked' : 'warning'
      });
      if (isWarn) {
        hud.showCenterWarningPopup(
          alertKo.includes('위험') ? '🚨 실험실 안전 경고!' : '⚠️ 실험 주의 안내',
          alertKo,
          alertKo.includes('위험') ? 'blocked' : 'warning'
        );
      }
    }
    refreshAll(false);
  },
  onFireHazard: (code, messageKo) => {
    soundManager.play(code === 'HAZARD_DRY_BOIL_SHOCK' ? 'spill' : 'ignite');
    soundManager.play('warning');
    engineA.recordExternalEvent({
      code,
      messageKo,
      severity: 'blocked',
      hazardCode: code
    });
    hud.showCenterWarningPopup(
      code === 'HAZARD_DRY_BOIL_SHOCK' ? '💥 유리 비커 열충격 파손!' : '🔥 실험실 화재 경보!',
      messageKo,
      'blocked'
    );
    refreshAll();
  },
  onEngineThermalSync: (id, nextTempC, evaporated_g) => {
    engineA.applyLiveThermalDelta(id, nextTempC, evaporated_g);
  },
  onWindPushCart: (cartId, deltaPos_m, accel_m_s2) => {
    const moved = engineA.applyLiveWindCartPush(cartId, deltaPos_m, accel_m_s2);
    if (moved) {
      sceneA.syncState(engineA.getState());
    }
  }
});

sceneC = new AstronomySceneManager(hud.getAstroCanvasHost(), {
  onDragOrbit: (orbitDeg) => {
    engineC.execute({ action: 'set_orbit', value: orbitDeg });
    refreshAll();
  },
  onDragSpin: (spinDeg) => {
    engineC.execute({ action: 'set_spin', value: spinDeg });
    refreshAll();
  },
  onDragMoon: (moonDeg) => {
    engineC.execute({ action: 'set_moon', value: moonDeg });
    refreshAll();
  },
  onCameraChange: (yaw, pitch) => {
    engineC.execute({ action: 'set_camera', yaw_deg: yaw, pitch_deg: pitch });
  },
  onSelectPlanet: (planetId) => {
    soundManager.play(planetId ? 'zoom' : 'click');
    engineC.execute({ action: 'select_planet', planetId });
    refreshAll(false);
  },
  onSelectMoon: (moonId) => {
    soundManager.play(moonId ? 'zoom' : 'click');
    engineC.execute({ action: 'select_moon', moonId });
    refreshAll(false);
  },
  onSkyVrStateChanged: (status) => {
    if (status.messageKo) {
      hud.showToast(status.messageKo);
    }
    refreshAll(false);
  }
});

sceneB = new EarthSceneManager(hud.getEarthCanvasHost(), {
  onSculptCell: (cellIndex) => {
    engineB.execute({ action: 'sculpt_terrain', cellIndex, delta: sculptSign * 0.25 });
    refreshAll();
  }
});

sceneD = new LifeSceneManager(hud.getLifeCanvasHost(), () => {
  refreshAll(false);
});

// Default to High-Quality Studio Mode across all 4 labs & apply saved user settings!
sceneA.setGraphicsQuality('high');
sceneC.setGraphicsQuality('high');
sceneB.setGraphicsQuality('high');
sceneD.setGraphicsQuality('high');
applyAppSettings(settingsStore.get());
soundManager.setRoom(activeRoomTab);
hud.setAdventureSnapshot(sceneA.getAdventureSnapshot());

// Clear stuck movement keys whenever window loses focus or tab hides
window.addEventListener('blur', () => sceneA.clearAllInputs());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) sceneA.clearAllInputs();
});

window.addEventListener('keydown', (e) => {
  const isTyping =
    e.target instanceof HTMLInputElement ||
    e.target instanceof HTMLTextAreaElement ||
    e.target instanceof HTMLSelectElement;

  const k = e.key.toLowerCase();

  // ESC always works cleanly: close open modal -> exit organ zoom -> cancel armed tool -> toggle Pause/Settings!
  if (k === 'escape') {
    e.preventDefault();
    if (portalModal.isPortalOpen()) {
      portalModal.close();
      portalModal.render(hud.getPortalModalRoot());
      return;
    }
    if (isPaused) {
      setSimulationPaused(false);
      return;
    }
    if (hud.hasAnyModalOpen()) {
      hud.closeTopModal();
      refreshAll(false);
      return;
    }
    if (activeRoomTab === 'C' && sceneC.getKoreaSkyVrStatus().vrMode !== 'off') {
      void sceneC.exitVrMode();
      soundManager.play('click');
      return;
    }
    if (activeRoomTab === 'C' && engineC.getState().selectedMoonId) {
      engineC.execute({ action: 'select_moon', moonId: null });
      soundManager.play('click');
      refreshAll(false);
      return;
    }
    if (activeRoomTab === 'C' && engineC.getState().selectedPlanetId) {
      engineC.execute({ action: 'select_planet', planetId: null });
      soundManager.play('click');
      refreshAll(false);
      return;
    }
    if (activeRoomTab === 'D' && sceneD.isAnatomyOrganZoomed()) {
      sceneD.resetAnatomyZoom();
      soundManager.play('click');
      refreshAll(false);
      return;
    }
    if (armedTapTool) {
      armedTapTool = null;
      hud.setArmedTool(null);
      sceneA.setTapPlaceArmed(false);
      refreshAll(false);
      return;
    }
    setSimulationPaused(true);
    return;
  }

  if (isTyping) return;

  // Global Pause (P) & Audio Mute (M)
  if (k === 'p' && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    setSimulationPaused(!isPaused);
    return;
  }
  if (k === 'm' && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    const cur = settingsStore.get();
    const anyOn = cur.sfxEnabled || cur.bgmEnabled;
    const next = settingsStore.update({ sfxEnabled: !anyOn, bgmEnabled: !anyOn });
    applyAppSettings(next);
    hud.showToast(!anyOn ? '🔊 효과음·BGM 켜짐' : '🔇 소리 음소거됨');
    refreshAll(false);
    return;
  }

  if (isPaused) return;

  // Quick room switching (1~5)
  if (!e.ctrlKey && !e.metaKey && !e.altKey) {
    if (k === '1' || k === '2' || k === '3' || k === '4') {
      const roomMap: Record<string, RoomId> = { '1': 'A', '2': 'C', '3': 'B', '4': 'D' };
      const target = roomMap[k];
      activeRoomTab = target;
      soundManager.setRoom(target);
      soundManager.play('click');
      hud.setRoomTab(target);
      refreshAll(false);
      return;
    }
    if (k === '5') {
      activeRoomTab = 'D';
      soundManager.setRoom('D');
      soundManager.play('zoom');
      hud.setRoomTab('D');
      engineD.execute({ action: 'set_view', viewMode: 'anatomy_health' });
      sceneD.focusAnatomyView();
      refreshAll(false);
      return;
    }
  }

  // Tab toggles Explore <-> Workbench Focus mode in Room A
  if (k === 'tab' && activeRoomTab === 'A') {
    e.preventDefault();
    const nextExplore = !sceneA.isExploreMode();
    sceneA.setExploreMode(nextExplore);
    hud.setAdventureSnapshot(sceneA.getAdventureSnapshot());
    soundManager.play('click');
    hud.showToast(nextExplore ? '🚶 교실 탐험 모드 (WASD 이동)' : '🔬 실험 책상 집중 모드');
    refreshAll(false);
    return;
  }

  // Kid Scientist Explore Mode movement + sprint + interact
  if (activeRoomTab === 'A' && sceneA.isExploreMode()) {
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift', 'e', ' ', 'enter'].includes(k)) {
      e.preventDefault();
      if (k === 'enter') {
        sceneA.triggerAdventureInteract();
      } else {
        sceneA.setAdventureKey(k, true);
      }
      return;
    }
  }

  // Workbench keyboard helpers: Arrow nudge, Q/E rotate, +/- zoom, F focus, H hands
  if (activeRoomTab === 'A' && !sceneA.isExploreMode()) {
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
      e.preventDefault();
      const step = e.shiftKey ? 0.12 : 0.05;
      const dx = k === 'arrowleft' ? -step : k === 'arrowright' ? step : 0;
      const dz = k === 'arrowup' ? -step : k === 'arrowdown' ? step : 0;
      const movedEngine = sceneA.nudgeSelectedBy(dx, dz);
      if (movedEngine) {
        engineA.execute({ action: 'move', source: 'keyboard', id: movedEngine.id, pose: movedEngine.pose });
        refreshAll();
      }
      return;
    }
    if (k === 'q' || k === 'e') {
      e.preventDefault();
      sceneA.rotateSelectedBy(k === 'q' ? -Math.PI / 12 : Math.PI / 12);
      soundManager.play('click');
      return;
    }
    if (k === '+' || k === '=') {
      e.preventDefault();
      sceneA.zoomCameraBy(0.86);
      return;
    }
    if (k === '-' || k === '_') {
      e.preventDefault();
      sceneA.zoomCameraBy(1.16);
      return;
    }
    if (k === 'f') {
      e.preventDefault();
      if (sceneA.getSelectedManifestId()) sceneA.focusSelectedManifest();
      else sceneA.focusSelected();
      soundManager.play('zoom');
      return;
    }
    if (k === 'h') {
      e.preventDefault();
      const nextH = !sceneA.isFirstPersonHandsEnabled();
      sceneA.setFirstPersonHandsEnabled(nextH);
      soundManager.play('click');
      hud.showToast(nextH ? '🖐️ 1인칭 손 표시 ON' : '🖐️ 1인칭 손 표시 OFF');
      return;
    }
  }

  if ((e.ctrlKey || e.metaKey) && k === 'z') {
    e.preventDefault();
    if (activeRoomTab === 'C') engineC.undo();
    else if (activeRoomTab === 'B') engineB.undo();
    else if (activeRoomTab === 'D') engineD.undo();
    else engineA.undo();
    soundManager.play('click');
    refreshAll();
  } else if ((k === 'delete' || k === 'backspace') && activeRoomTab === 'A') {
    const selManifest = sceneA.getSelectedManifestId();
    if (selManifest) {
      e.preventDefault();
      sceneA.deleteManifestInstance(selManifest);
      soundManager.play('delete');
    } else if (selectedObjectId) {
      e.preventDefault();
      const targetId = selectedObjectId;
      selectedObjectId = null;
      hud.setSelectedId(null);
      sceneA.setSelectedObject(null);
      engineA.execute({ action: 'remove', source: 'keyboard', id: targetId });
      soundManager.play('delete');
      refreshAll();
    }
  } else if (k === 'r') {
    if (activeRoomTab === 'C') sceneC.resetCamera();
    else if (activeRoomTab === 'B') sceneB.resetCamera();
    else if (activeRoomTab === 'D') sceneD.resetCamera();
    else sceneA.resetCamera();
    soundManager.play('zoom');
  }
});

window.addEventListener('keyup', (e) => {
  if (activeRoomTab === 'A') {
    sceneA.setAdventureKey(e.key.toLowerCase(), false);
  }
});

refreshAll(false);

// Refresh live elapsed orbital days on the unified observatory canvas when orbital simulation is running!
window.setInterval(() => {
  if (activeRoomTab !== 'C' || isPaused) return;
  const stC = engineC.getState();
  if (stC.astroViewMode !== 'solar_system' || !stC.orbitSimPlaying) return;
  const cv = document.getElementById('astro-unified-canvas') as HTMLCanvasElement | null;
  if (cv) drawUnifiedObservatoryCanvas(cv, stC, sceneC.getOrbitSimElapsedDays());
}, 450);
