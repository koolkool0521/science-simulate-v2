import type { AstronomyState } from './astronomy.ts';
import { TASKS_BY_ID } from './catalog.ts';
import type { EarthState } from './earth.ts';
import type { LifeState } from './life.ts';
import type { RoomState } from './types.ts';

/**
 * Assessment & Teacher Rubric Module (00_README.md & 00_START.md).
 * - Never penalizes typing speed, typos, or hint usage.
 * - Separates student-only submission view from teacher-only rubric recommendation.
 * - Missing submission or incomplete evidence is marked 'pending' (보류), never auto-failed.
 * - Final judgment always belongs to the teacher (manual override + memo).
 */
export interface TeacherRubricReview {
  taskId: string;
  taskCode: string;
  question: string;
  criteriaHigh: string;
  criteriaMid: string;
  criteriaLow: string;
  recommendedLevel: '3단계' | '2단계' | '1단계' | '보류(미제출)';
  recommendationReason: string;
  observationCount: number;
  actionCount: number;
  evidenceSummary: string[];
  teacherOverride?: string;
  teacherMemo?: string;
}

export function generateTeacherRubricReview(state: RoomState): TeacherRubricReview {
  const task = TASKS_BY_ID[state.activeTaskId];
  const obs = state.observations.filter((o) => o.taskId === state.activeTaskId);
  const actions = state.history.filter((h) => h.ok);

  if (!task) {
    return {
      taskId: state.activeTaskId,
      taskCode: '-',
      question: '-',
      criteriaHigh: '-',
      criteriaMid: '-',
      criteriaLow: '-',
      recommendedLevel: '보류(미제출)',
      recommendationReason: '등록된 과제 정보를 찾을 수 없습니다.',
      observationCount: obs.length,
      actionCount: actions.length,
      evidenceSummary: []
    };
  }

  if (obs.length === 0) {
    return {
      taskId: task.id,
      taskCode: task.code,
      question: task.q,
      criteriaHigh: task.h,
      criteriaMid: task.m,
      criteriaLow: task.low,
      recommendedLevel: '보류(미제출)',
      recommendationReason: '아직 이 과제에 대한 관찰 기록이 제출되지 않았습니다. (미제출은 보류 처리)',
      observationCount: 0,
      actionCount: actions.length,
      evidenceSummary: []
    };
  }

  const evidenceSummary = obs.map(
    (o) => `[${o.branchId} · tick ${o.tick}] ${o.studentNote}${o.classification ? ` | 분류: ${JSON.stringify(o.classification)}` : ''}`
  );

  // Special structured check for 6-1-01 (distinguish answer-only vs color evidence for two samples!)
  if (task.id === '6-1-01') {
    const hasTwoColorsObserved = obs.some((o) => {
      const colored = o.snapshot.objectSummaries.filter(
        (s) => s.indicatorColor && (s.indicatorColor.family === 'acid_red' || s.indicatorColor.family === 'base_teal')
      );
      const families = new Set(colored.map((c) => c.indicatorColor!.family));
      return families.has('acid_red') && families.has('base_teal');
    });
    const hasWrittenReasoning = obs.some(
      (o) => o.studentNote.length >= 12 && (o.studentNote.includes('붉') || o.studentNote.includes('청록') || o.studentNote.includes('색'))
    );
    const hasClassification = obs.some((o) => o.classification && Object.keys(o.classification).length >= 2);

    if (hasTwoColorsObserved && hasClassification && hasWrittenReasoning) {
      return {
        taskId: task.id,
        taskCode: task.code,
        question: task.q,
        criteriaHigh: task.h,
        criteriaMid: task.m,
        criteriaLow: task.low,
        recommendedLevel: '3단계',
        recommendationReason: '두 시료의 지시약 색 변화(붉은 계열·청록 계열) 스냅샷, 분류 선택, 색 근거 설명이 모두 확인되었습니다. (최종 판정은 교사가 확인)',
        observationCount: obs.length,
        actionCount: actions.length,
        evidenceSummary
      };
    }
    if (hasTwoColorsObserved && hasClassification) {
      return {
        taskId: task.id,
        taskCode: task.code,
        question: task.q,
        criteriaHigh: task.h,
        criteriaMid: task.m,
        criteriaLow: task.low,
        recommendedLevel: '2단계',
        recommendationReason: '두 시료의 색 변화 관찰과 분류는 완료했으나, 관찰색 근거 서술을 교사가 추가 확인할 필요가 있습니다.',
        observationCount: obs.length,
        actionCount: actions.length,
        evidenceSummary
      };
    }
    return {
      taskId: task.id,
      taskCode: task.code,
      question: task.q,
      criteriaHigh: task.h,
      criteriaMid: task.m,
      criteriaLow: task.low,
      recommendedLevel: '1단계',
      recommendationReason: '두 시료 모두의 색 변화 관찰 근거가 충분히 기록되지 않았습니다. (수정 기회 제공 권장)',
      observationCount: obs.length,
      actionCount: actions.length,
      evidenceSummary
    };
  }

  // General evidence heuristic for all 86 tasks (always advisory for teacher final judgment)
  const hasMultipleSnapshots = obs.length >= 2;
  const hasDetailedNote = obs.some((o) => o.studentNote.length >= 15);
  const level = hasMultipleSnapshots && hasDetailedNote ? '3단계' : hasMultipleSnapshots || hasDetailedNote ? '2단계' : '1단계';

  return {
    taskId: task.id,
    taskCode: task.code,
    question: task.q,
    criteriaHigh: task.h,
    criteriaMid: task.m,
    criteriaLow: task.low,
    recommendedLevel: level,
    recommendationReason: `관찰 스냅샷 ${obs.length}건, 수행 조작 ${actions.length}건이 수집되었습니다. 서술 내용과 실제 기구 조작은 교사가 최종 판정합니다.`,
    observationCount: obs.length,
    actionCount: actions.length,
    evidenceSummary
  };
}

export function generateAstronomyTeacherReview(state: AstronomyState): TeacherRubricReview {
  const task = TASKS_BY_ID[state.activeTaskId];
  const obs = state.observations.filter((o) => o.taskId === state.activeTaskId);
  if (!task) {
    return {
      taskId: state.activeTaskId,
      taskCode: '-',
      question: '-',
      criteriaHigh: '-',
      criteriaMid: '-',
      criteriaLow: '-',
      recommendedLevel: '보류(미제출)',
      recommendationReason: '과제 정보를 찾을 수 없습니다.',
      observationCount: 0,
      actionCount: state.history.length,
      evidenceSummary: []
    };
  }
  if (obs.length === 0) {
    return {
      taskId: task.id,
      taskCode: task.code,
      question: task.q,
      criteriaHigh: task.h,
      criteriaMid: task.m,
      criteriaLow: task.low,
      recommendedLevel: '보류(미제출)',
      recommendationReason: '아직 이 천체 과제에 대한 관찰 기록이 제출되지 않았습니다. (미제출은 보류 처리)',
      observationCount: 0,
      actionCount: state.history.length,
      evidenceSummary: []
    };
  }
  const evidenceSummary = obs.map(
    (o) =>
      `[${o.branchId} · tick ${o.tick}] 위도 ${o.params.observerLat_deg}° / 축 ${o.params.axialTilt_deg}° / 공전 ${o.params.orbitAngle_deg}° / 낮 ${o.metrics.dayLength_hr.toFixed(2)}h / 달 ${Math.round(o.metrics.moonLitFraction * 100)}% — ${o.studentNote}`
  );
  const distinctTilts = new Set(obs.map((o) => Math.round(o.params.axialTilt_deg))).size;
  const distinctOrbits = new Set(obs.map((o) => Math.round(o.params.orbitAngle_deg / 30))).size;
  const hasDetailedNote = obs.some((o) => o.studentNote.length >= 14);

  let recommendedLevel: TeacherRubricReview['recommendedLevel'] = '1단계';
  let recommendationReason = '단일 조건만 기록되었습니다. 두 가지 이상의 조건 비교 기록을 권장합니다.';

  if (task.id === '6-2-03' && distinctTilts >= 2 && hasDetailedNote) {
    recommendedLevel = '3단계';
    recommendationReason = '자전축 기울기 유무(2개 이상)를 비교 기록하고 계절·낮 길이 변화 근거를 작성했습니다.';
  } else if (obs.length >= 2 && (distinctOrbits >= 2 || distinctTilts >= 2) && hasDetailedNote) {
    recommendedLevel = '3단계';
    recommendationReason = `복수 시점·조건(${obs.length}건)의 천체 관찰 기록과 설명 근거가 수집되었습니다.`;
  } else if (obs.length >= 2 || hasDetailedNote) {
    recommendedLevel = '2단계';
    recommendationReason = '관찰 기록은 제출되었으나 비교 조건 또는 근거 서술을 교사가 확인해야 합니다.';
  }

  return {
    taskId: task.id,
    taskCode: task.code,
    question: task.q,
    criteriaHigh: task.h,
    criteriaMid: task.m,
    criteriaLow: task.low,
    recommendedLevel,
    recommendationReason,
    observationCount: obs.length,
    actionCount: state.history.length,
    evidenceSummary
  };
}

export function generateEarthTeacherReview(state: EarthState): TeacherRubricReview {
  const task = TASKS_BY_ID[state.activeTaskId];
  const obs = state.observations.filter((o) => o.taskId === state.activeTaskId);
  if (!task) {
    return {
      taskId: state.activeTaskId,
      taskCode: '-',
      question: '-',
      criteriaHigh: '-',
      criteriaMid: '-',
      criteriaLow: '-',
      recommendedLevel: '보류(미제출)',
      recommendationReason: '과제 정보를 찾을 수 없습니다.',
      observationCount: 0,
      actionCount: state.history.length,
      evidenceSummary: []
    };
  }
  if (obs.length === 0) {
    return {
      taskId: task.id,
      taskCode: task.code,
      question: task.q,
      criteriaHigh: task.h,
      criteriaMid: task.m,
      criteriaLow: task.low,
      recommendedLevel: '보류(미제출)',
      recommendationReason: '아직 이 지구환경 과제에 대한 관찰 기록이 제출되지 않았습니다. (미제출은 보류 처리)',
      observationCount: 0,
      actionCount: state.history.length,
      evidenceSummary: []
    };
  }
  const evidenceSummary = obs.map((o) => `[${o.branchId} · tick ${o.tick}] ${o.metricsSummary} — ${o.studentNote}`);
  const hasDetailedNote = obs.some((o) => o.studentNote.length >= 14);
  const recommendedLevel: TeacherRubricReview['recommendedLevel'] =
    obs.length >= 2 && hasDetailedNote ? '3단계' : obs.length >= 2 || hasDetailedNote ? '2단계' : '1단계';
  return {
    taskId: task.id,
    taskCode: task.code,
    question: task.q,
    criteriaHigh: task.h,
    criteriaMid: task.m,
    criteriaLow: task.low,
    recommendedLevel,
    recommendationReason: `지구환경 관찰 스냅샷 ${obs.length}건, 수행 조작 ${state.history.length}건이 수집되었습니다. 최종 판정은 교사가 확인합니다.`,
    observationCount: obs.length,
    actionCount: state.history.length,
    evidenceSummary
  };
}

export function generateLifeTeacherReview(state: LifeState): TeacherRubricReview {
  const task = TASKS_BY_ID[state.activeTaskId];
  const obs = state.observations.filter((o) => o.taskId === state.activeTaskId);
  if (!task) {
    return {
      taskId: state.activeTaskId,
      taskCode: '-',
      question: '-',
      criteriaHigh: '-',
      criteriaMid: '-',
      criteriaLow: '-',
      recommendedLevel: '보류(미제출)',
      recommendationReason: '과제 정보를 찾을 수 없습니다.',
      observationCount: 0,
      actionCount: state.history.length,
      evidenceSummary: []
    };
  }
  if (obs.length === 0) {
    return {
      taskId: task.id,
      taskCode: task.code,
      question: task.q,
      criteriaHigh: task.h,
      criteriaMid: task.m,
      criteriaLow: task.low,
      recommendedLevel: '보류(미제출)',
      recommendationReason: '아직 이 생명과학 과제에 대한 관찰 기록이 제출되지 않았습니다. (미제출은 보류 처리)',
      observationCount: 0,
      actionCount: state.history.length,
      evidenceSummary: []
    };
  }
  const evidenceSummary = obs.map((o) => `[${o.branchId} · tick ${o.tick}] ${o.metricsSummary} — ${o.studentNote}`);
  const hasDetailedNote = obs.some((o) => o.studentNote.length >= 14);
  const recommendedLevel: TeacherRubricReview['recommendedLevel'] =
    obs.length >= 2 && hasDetailedNote ? '3단계' : obs.length >= 2 || hasDetailedNote ? '2단계' : '1단계';
  return {
    taskId: task.id,
    taskCode: task.code,
    question: task.q,
    criteriaHigh: task.h,
    criteriaMid: task.m,
    criteriaLow: task.low,
    recommendedLevel,
    recommendationReason: `생명과학 관찰 스냅샷 ${obs.length}건, 수행 조작 ${state.history.length}건 수집. 실제 생물·장기 관찰은 교사가 별도 확인합니다.`,
    observationCount: obs.length,
    actionCount: state.history.length,
    evidenceSummary
  };
}

export function exportProcessLogJson(state: RoomState, anonymousSessionId: string): string {
  return JSON.stringify(
    {
      schemaVersion: 'science-simulate-v2.0',
      anonymousSessionId,
      exportedAt: new Date().toISOString(),
      roomId: state.roomId,
      activeTaskId: state.activeTaskId,
      branchId: state.branchId,
      observations: state.observations,
      history: state.history
    },
    null,
    2
  );
}
