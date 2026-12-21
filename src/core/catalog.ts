import rawCatalog from './catalogData.json';
import type { ApparatusType, RoomId, StudentTaskView, TaskSpec } from './types.ts';

interface RawTask {
  id: string;
  unit: string;
  t: string;
  q: string;
  code: string;
  p: string;
  m: string;
  h: string;
  low: string;
}

const ROOM_ORDER_IN_JSON: RoomId[] = ['A', 'B', 'C', 'D'];

function inferRecommendedTools(task: RawTask, roomId: RoomId): ApparatusType[] {
  if (roomId !== 'A') {
    return ['beaker', 'thermometer'];
  }
  const text = `${task.unit} ${task.q} ${task.p}`;
  if (text.includes('지시약') || text.includes('산과 염기')) {
    return ['cup', 'reagent_bottle', 'dropper', 'color_chart', 'marble_dish'];
  }
  if (text.includes('수레') || text.includes('빠르기') || text.includes('힘과 우리 생활')) {
    return ['cart', 'beaker', 'scale'];
  }
  if (text.includes('혼합물') || text.includes('소금과 모래') || text.includes('바닷물') || text.includes('기름')) {
    return ['beaker', 'funnel', 'evaporating_dish', 'hotplate', 'scale'];
  }
  if (text.includes('용해') || text.includes('뜨개') || text.includes('진할까')) {
    return ['beaker', 'scale', 'thermometer', 'floater'];
  }
  if (text.includes('기체') || text.includes('공기') || text.includes('주사기')) {
    return ['syringe', 'gas_collector', 'scale', 'thermometer', 'cart'];
  }
  if (text.includes('온도') || text.includes('열') || text.includes('얼고') || text.includes('증발') || text.includes('수증기')) {
    return ['beaker', 'thermometer', 'hotplate', 'scale', 'evaporating_dish'];
  }
  if (text.includes('전기') || text.includes('전구') || text.includes('전자석') || text.includes('자석')) {
    return ['battery', 'switch', 'bulb', 'hotplate', 'magnet', 'compass'];
  }
  if (text.includes('빛') || text.includes('거울') || text.includes('굴절')) {
    return ['optical_bench', 'beaker'];
  }
  if (text.includes('소리') || text.includes('고무줄') || text.includes('줄')) {
    return ['string_board'];
  }
  return ['beaker', 'scale', 'thermometer', 'gas_collector', 'cart'];
}

export const ALL_TASKS: TaskSpec[] = (rawCatalog as RawTask[][]).flatMap((roomTasks, idx) => {
  const roomId = ROOM_ORDER_IN_JSON[idx];
  return roomTasks.map((t) => ({
    ...t,
    roomId,
    recommendedTools: inferRecommendedTools(t, roomId)
  }));
});

export const TASKS_BY_ID: Record<string, TaskSpec> = Object.fromEntries(
  ALL_TASKS.map((t) => [t.id, t])
);

export function getTasksForRoom(roomId: RoomId): TaskSpec[] {
  return ALL_TASKS.filter((t) => t.roomId === roomId);
}

/**
 * Security boundary (00_README.md & 00_START.md):
 * Student view NEVER receives teacher rubric criteria (h, m, low, p) or answers!
 */
export function toStudentTaskView(taskId: string): StudentTaskView {
  const t = TASKS_BY_ID[taskId] ?? ALL_TASKS[0];
  return {
    id: t.id,
    roomId: t.roomId,
    unit: t.unit,
    type: t.t,
    question: t.q,
    recommendedTools: [...t.recommendedTools],
    submissionGuide: '실험 조건을 바꾸고 관찰 기록을 남긴 뒤, 관찰한 근거를 바탕으로 설명을 작성해 제출하세요.'
  };
}

export const ROOM_META: Record<
  RoomId,
  { name: string; subtitle: string; count: number; status: 'implemented' | 'planned' }
> = {
  A: {
    name: '물리·화학 통합실',
    subtitle: '힘·운동 · 분리 · 용해 · 산·염기 · 기체 · 열 · 전기·자기 · 빛 · 소리',
    count: getTasksForRoom('A').length,
    status: 'implemented'
  },
  C: {
    name: '천체 조작실',
    subtitle: '자전·공전·계절 · 달의 위상 · 북쪽 별자리',
    count: getTasksForRoom('C').length,
    status: 'implemented'
  },
  B: {
    name: '지구환경실',
    subtitle: '침식·퇴적·지층 · 해양·대기 · 기후·에너지',
    count: getTasksForRoom('B').length,
    status: 'implemented'
  },
  D: {
    name: '생명과학실',
    subtitle: '생물 분류·먹이 그물 · 식물·세포 · 인체·건강',
    count: getTasksForRoom('D').length,
    status: 'implemented'
  }
};
