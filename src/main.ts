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
import type { ApparatusType, Command, LabMode, RoomId, RoomState } from './core/types.ts';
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
let armedTapTool: { type: ApparatusType; label?: string } | null = null;
let sculptSign: 1 | -1 = 1;
let sceneA!: LabSceneManager;
let sceneC!: AstronomySceneManager;
let sceneB!: EarthSceneManager;
let sceneD!: LifeSceneManager;
let portalModal!: ClassroomPortalModal;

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
  sceneA.syncState(stA);
  sceneC.syncState(stC);
  sceneB.syncState(stB);
  sceneD.syncState(stD);
  hud.render(stA, stC, stB, stD, engineA.canUndo(), engineC.canUndo(), engineB.canUndo(), engineD.canUndo());
  portalModal.setSession(activeSession);
  portalModal.render(hud.getPortalModalRoot());
};

const hud = new HudController(appRoot, {
  onCommand: (cmd: Command) => {
    engineA.execute(cmd);
    refreshAll();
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
  onToggleLowSpec: (enabled) => {
    sceneA.setLowSpec(enabled);
    sceneC.setLowSpec(enabled);
    sceneB.setLowSpec(enabled);
    sceneD.setLowSpec(enabled);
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
    engineA.execute({ action: 'transfer', source: 'drag', from: fromId, to: toId, amount: 20, unit: 'mL' });
    refreshAll();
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

sceneD = new LifeSceneManager(hud.getLifeCanvasHost());

window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    if (activeRoomTab === 'C') engineC.undo();
    else if (activeRoomTab === 'B') engineB.undo();
    else if (activeRoomTab === 'D') engineD.undo();
    else engineA.undo();
    refreshAll();
  } else if (e.key.toLowerCase() === 'r') {
    if (activeRoomTab === 'C') sceneC.resetCamera();
    else if (activeRoomTab === 'B') sceneB.resetCamera();
    else if (activeRoomTab === 'D') sceneD.resetCamera();
    else sceneA.resetCamera();
  }
});

refreshAll(false);
