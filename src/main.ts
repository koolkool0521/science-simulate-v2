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
import type { ApparatusType, Command, LabMode, LabObject, RoomId, RoomState } from './core/types.ts';
import { AstronomySceneManager } from './render/AstronomySceneManager.ts';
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
const classroomStore = new ClassroomStore(true);
const cloudAdapter = new FirebaseClassroomAdapter();
let activeSession: ActiveSessionContext = classroomStore.loadActiveSession();
let liveCloudStudentRec: StudentSessionRecord | null = null;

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

const hud = new HudController(appRoot, {
  onCommand: (cmd: Command) => {
    const beforeState = engineA.getState();
    const res = engineA.execute(cmd);
    if (cmd.action === 'remove' && cmd.id && cmd.id === selectedObjectId) {
      selectedObjectId = null;
      hud.setSelectedId(null);
      sceneA.setSelectedObject(null);
    }
    refreshAll();
    if (res.ok) {
      triggerSceneAnimationForCommand(cmd, beforeState, res.state);
    }
  },
  onAstroCommand: (cmd: AstroCommand) => {
    engineC.execute(cmd);
    refreshAll();
  },
  onEarthCommand: (cmd: EarthCommand) => {
    engineB.execute(cmd);
    refreshAll();
  },
  onLifeCommand: (cmd: LifeCommand) => {
    engineD.execute(cmd);
    refreshAll();
  },
  onUndo: () => {
    if (activeRoomTab === 'C') engineC.undo();
    else if (activeRoomTab === 'B') engineB.undo();
    else if (activeRoomTab === 'D') engineD.undo();
    else engineA.undo();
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
    hud.setRoomTab('D');
    engineD.execute({ action: 'set_view', viewMode: 'anatomy_health' });
    sceneD?.focusAnatomyView();
    refreshAll(false);
  },
  onToggleFirstPersonHands: (enabled) => {
    sceneA.setFirstPersonHandsEnabled(enabled);
  },
  onCleanBenchSpills: () => {
    sceneA?.cleanAllSpillsAndStandAll();
    refreshAll(false);
  },
  getBenchPhysicsSummary: () => sceneA?.getBenchPhysicsSummary() ?? { tippedCount: 0, puddleCount: 0, fireCount: 0 },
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
      refreshAll(false);
    },
    onResetAnatomyZoom: () => {
      sceneD?.resetAnatomyZoom();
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
    }
  },
  manifestActions: {
    getManifest: () => sceneA?.getAssetManager().getManifest() ?? [],
    getAssetStatus: (id) => sceneA?.getAssetManager().getStatus(id) ?? 'glb_checking',
    getSpawnedInstances: () => sceneA?.getSpawnedManifestInstances() ?? [],
    getSelectedManifestId: () => sceneA?.getSelectedManifestId() ?? null,
    onSpawnManifest: (assetId) => {
      void sceneA?.spawnManifestAsset(assetId);
    },
    onSelectManifest: (instanceId) => {
      sceneA?.selectManifestInstance(instanceId);
    },
    onDeleteManifest: (instanceId) => {
      sceneA?.deleteManifestInstance(instanceId);
    },
    onClearManifest: () => {
      sceneA?.clearAllManifestInstances();
    },
    onSetManifestLiquid: (fraction, colorHex) => {
      sceneA?.setSelectedManifestLiquid(fraction, colorHex);
    },
    onSetManifestTemp: (tempC) => {
      sceneA?.setSelectedManifestTemperature(tempC);
    },
    onSetManifestReaction: (mode, colorHex) => {
      sceneA?.setSelectedManifestReaction(mode, colorHex);
    },
    onTriggerManifestGlbAction: (actionId) => {
      const msg = sceneA?.triggerSelectedManifestGlbAction(actionId);
      if (msg) {
        engineA.recordExternalEvent({ code: 'GLB_ACTION', messageKo: msg, severity: 'info' });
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
        refreshAll(false);
      }
    }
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
    engineA.execute({ action: 'spill_container', source: 'physics', id });
    refreshAll();
  },
  onBenchPhysicsChanged: (_tipped, _puddles, alertKo) => {
    if (alertKo) {
      engineA.recordExternalEvent({
        code: 'BENCH_PHYSICS',
        messageKo: alertKo,
        severity: alertKo.includes('위험') ? 'blocked' : 'warning'
      });
    }
    refreshAll(false);
  },
  onFireHazard: (code, messageKo) => {
    engineA.recordExternalEvent({
      code,
      messageKo,
      severity: 'blocked',
      hazardCode: code
    });
    refreshAll();
  },
  onEngineThermalSync: (id, nextTempC, evaporated_g) => {
    engineA.applyLiveThermalDelta(id, nextTempC, evaporated_g);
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

// Default to High-Quality Studio Mode across all 4 labs!
sceneA.setGraphicsQuality('high');
sceneC.setGraphicsQuality('high');
sceneB.setGraphicsQuality('high');
sceneD.setGraphicsQuality('high');
hud.setAdventureSnapshot(sceneA.getAdventureSnapshot());

window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
  if (activeRoomTab === 'A' && sceneA.isExploreMode()) {
    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'e', ' '].includes(k)) {
      e.preventDefault();
      sceneA.setAdventureKey(k, true);
      return;
    }
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    if (activeRoomTab === 'C') engineC.undo();
    else if (activeRoomTab === 'B') engineB.undo();
    else if (activeRoomTab === 'D') engineD.undo();
    else engineA.undo();
    refreshAll();
  } else if (e.key === 'Delete' && activeRoomTab === 'A') {
    const selManifest = sceneA.getSelectedManifestId();
    if (selManifest) {
      e.preventDefault();
      sceneA.deleteManifestInstance(selManifest);
    } else if (selectedObjectId) {
      e.preventDefault();
      const targetId = selectedObjectId;
      selectedObjectId = null;
      hud.setSelectedId(null);
      sceneA.setSelectedObject(null);
      engineA.execute({ action: 'remove', source: 'keyboard', id: targetId });
      refreshAll();
    }
  } else if (e.key.toLowerCase() === 'r') {
    if (activeRoomTab === 'C') sceneC.resetCamera();
    else if (activeRoomTab === 'B') sceneB.resetCamera();
    else if (activeRoomTab === 'D') sceneD.resetCamera();
    else sceneA.resetCamera();
  }
});

window.addEventListener('keyup', (e) => {
  if (activeRoomTab === 'A') {
    sceneA.setAdventureKey(e.key.toLowerCase(), false);
  }
});

refreshAll(false);
