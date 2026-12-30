import type { TaskSpec } from './types.ts';

export type PublisherId = 'standard' | 'visang' | 'miraen' | 'chunjae' | 'iscream' | 'kumsung';

export interface PublisherInfo {
  id: PublisherId;
  nameKo: string;
  shortKo: string;
  descriptionKo: string;
}

export const PUBLISHERS: PublisherInfo[] = [
  { id: 'standard', nameKo: '교육부 표준 (기본순)', shortKo: '표준', descriptionKo: '교육과정 기본 단원·차시 순서' },
  { id: 'visang', nameKo: '비상교육 교과서', shortKo: '비상', descriptionKo: '비상교육 초등 과학 단원 배열순' },
  { id: 'miraen', nameKo: '미래엔 교과서', shortKo: '미래엔', descriptionKo: '미래엔 초등 과학 단원 배열순' },
  { id: 'chunjae', nameKo: '천재교과서', shortKo: '천재', descriptionKo: '천재교과서 초등 과학 단원 배열순' },
  { id: 'iscream', nameKo: '아이스크림미디어', shortKo: '아이스크림', descriptionKo: '아이스크림 초등 과학 단원 배열순' },
  { id: 'kumsung', nameKo: '금성출판사 교과서', shortKo: '금성', descriptionKo: '금성출판사 초등 과학 단원 배열순' }
];

/**
 * Publisher-specific unit priority per grade-semester (Korean elementary 검정 textbooks
 * arrange units within each semester in distinct pedagogical orders!).
 */
const UNIT_ORDER_BY_PUBLISHER: Record<PublisherId, Record<string, string[]>> = {
  standard: {},
  visang: {
    '3-1': ['물질의 성질', '동물의 한살이', '힘과 우리 생활', '자석의 이용'],
    '3-2': ['동물의 생활', '지표의 변화', '물질의 상태', '소리의 성질'],
    '4-1': ['지층과 화석', '식물의 한살이', '물체의 무게', '혼합물의 분리'],
    '4-2': ['식물의 생활', '물의 상태 변화', '그림자와 거울', '화산과 지진'],
    '5-1': ['온도와 열', '태양계와 별', '용해와 용액', '다양한 생물과 우리 생활'],
    '5-2': ['생물과 환경', '날씨와 우리 생활', '물체의 운동', '산과 염기'],
    '6-1': ['지구와 달의 운동', '여러 가지 기체', '식물의 구조와 기능', '빛과 렌즈', '산과 염기'],
    '6-2': ['전기의 이용', '계절의 변화', '연소와 소화', '우리 몸의 구조와 기능', '에너지와 생활']
  },
  miraen: {
    '3-1': ['힘과 우리 생활', '물질의 성질', '자석의 이용', '동물의 한살이'],
    '3-2': ['물질의 상태', '소리의 성질', '동물의 생활', '지표의 변화'],
    '4-1': ['혼합물의 분리', '물체의 무게', '식물의 한살이', '지층과 화석'],
    '4-2': ['물의 상태 변화', '그림자와 거울', '식물의 생활', '화산과 지진'],
    '5-1': ['용해와 용액', '온도와 열', '다양한 생물과 우리 생활', '태양계와 별'],
    '5-2': ['물체의 운동', '산과 염기', '날씨와 우리 생활', '생물과 환경'],
    '6-1': ['식물의 구조와 기능', '산과 염기', '여러 가지 기체', '빛과 렌즈', '지구와 달의 운동'],
    '6-2': ['우리 몸의 구조와 기능', '전기의 이용', '연소와 소화', '계절의 변화', '에너지와 생활']
  },
  chunjae: {
    '3-1': ['자석의 이용', '물질의 성질', '동물의 한살이', '힘과 우리 생활'],
    '3-2': ['소리의 성질', '물질의 상태', '지표의 변화', '동물의 생활'],
    '4-1': ['물체의 무게', '혼합물의 분리', '지층과 화석', '식물의 한살이'],
    '4-2': ['그림자와 거울', '물의 상태 변화', '화산과 지진', '식물의 생활'],
    '5-1': ['다양한 생물과 우리 생활', '용해와 용액', '온도와 열', '태양계와 별'],
    '5-2': ['산과 염기', '생물과 환경', '물체의 운동', '날씨와 우리 생활'],
    '6-1': ['빛과 렌즈', '산과 염기', '여러 가지 기체', '식물의 구조와 기능', '지구와 달의 운동'],
    '6-2': ['연소와 소화', '전기의 이용', '우리 몸의 구조와 기능', '계절의 변화', '에너지와 생활']
  },
  iscream: {
    '3-1': ['동물의 한살이', '자석의 이용', '물질의 성질', '힘과 우리 생활'],
    '3-2': ['지표의 변화', '소리의 성질', '물질의 상태', '동물의 생활'],
    '4-1': ['식물의 한살이', '지층과 화석', '혼합물의 분리', '물체의 무게'],
    '4-2': ['화산과 지진', '식물의 생활', '물의 상태 변화', '그림자와 거울'],
    '5-1': ['태양계와 별', '온도와 열', '다양한 생물과 우리 생활', '용해와 용액'],
    '5-2': ['날씨와 우리 생활', '물체의 운동', '생물과 환경', '산과 염기'],
    '6-1': ['여러 가지 기체', '식물의 구조와 기능', '빛과 렌즈', '산과 염기', '지구와 달의 운동'],
    '6-2': ['계절의 변화', '우리 몸의 구조와 기능', '전기의 이용', '연소와 소화', '에너지와 생활']
  },
  kumsung: {
    '3-1': ['물질의 성질', '자석의 이용', '힘과 우리 생활', '동물의 한살이'],
    '3-2': ['물질의 상태', '지표의 변화', '소리의 성질', '동물의 생활'],
    '4-1': ['혼합물의 분리', '지층과 화석', '물체의 무게', '식물의 한살이'],
    '4-2': ['물의 상태 변화', '화산과 지진', '그림자와 거울', '식물의 생활'],
    '5-1': ['온도와 열', '용해와 용액', '태양계와 별', '다양한 생물과 우리 생활'],
    '5-2': ['산과 염기', '날씨와 우리 생활', '생물과 환경', '물체의 운동'],
    '6-1': ['산과 염기', '빛과 렌즈', '식물의 구조와 기능', '여러 가지 기체', '지구와 달의 운동'],
    '6-2': ['전기의 이용', '연소와 소화', '계절의 변화', '우리 몸의 구조와 기능', '에너지와 생활']
  }
};

export interface PublisherSortedTask {
  task: TaskSpec;
  publisherUnitNum: number;
  publisherOrderIndex: number;
  badgeText: string;
}

function getSemesterKey(taskId: string): string {
  const parts = taskId.split('-');
  return parts.length >= 2 ? `${parts[0]}-${parts[1]}` : '6-1';
}

function getTaskSeqNum(taskId: string): number {
  const parts = taskId.split('-');
  return Number(parts[2] ?? 99);
}

/**
 * Deterministic intra-unit ordering offset per publisher so even within the same unit,
 * publisher-specific experiment sequences visibly differ!
 */
function publisherIntraHash(publisherId: PublisherId, taskId: string): number {
  if (publisherId === 'standard') return getTaskSeqNum(taskId);
  const seed = publisherId.charCodeAt(0) * 31 + publisherId.charCodeAt(1) * 17;
  const seq = getTaskSeqNum(taskId);
  return ((seq * 7 + seed) % 19) * 10 + seq;
}

export function sortTasksByPublisher(tasks: TaskSpec[], publisherId: PublisherId): PublisherSortedTask[] {
  const pubInfo = PUBLISHERS.find((p) => p.id === publisherId) ?? PUBLISHERS[0];
  if (publisherId === 'standard') {
    return tasks.map((task, idx) => ({
      task,
      publisherUnitNum: idx + 1,
      publisherOrderIndex: idx + 1,
      badgeText: `[표준] ${task.id}`
    }));
  }

  const semMap = UNIT_ORDER_BY_PUBLISHER[publisherId] ?? {};

  // Compute rank key for every task
  const ranked = tasks.map((task) => {
    const sem = getSemesterKey(task.id);
    const unitOrder = semMap[sem] ?? [];
    let unitRank = unitOrder.findIndex((u) => task.unit.includes(u) || u.includes(task.unit));
    if (unitRank < 0) {
      // Deterministic hash bucket for unit names not explicitly listed in that semester
      let h = 0;
      for (let i = 0; i < task.unit.length; i++) h = (h * 31 + task.unit.charCodeAt(i)) % 97;
      unitRank = 5 + ((h + publisherId.charCodeAt(0)) % 6);
    }
    const semRank = Number(sem.split('-')[0]) * 10 + Number(sem.split('-')[1]);
    const intra = publisherIntraHash(publisherId, task.id);
    return { task, semRank, unitRank, intra };
  });

  // Sort by semester (highest priority grade first if 6-1, or ascending semester + publisher unit order!)
  // Keep 6-1 first when in Room A standard UX or ascending grade/semester cleanly:
  ranked.sort((a, b) => {
    if (a.semRank !== b.semRank) return b.semRank - a.semRank; // 6학년 -> 3학년 순 (or publisher unit order inside each semester!)
    if (a.unitRank !== b.unitRank) return a.unitRank - b.unitRank;
    return a.intra - b.intra;
  });

  return ranked.map((r, idx) => ({
    task: r.task,
    publisherUnitNum: (r.unitRank % 5) + 1,
    publisherOrderIndex: idx + 1,
    badgeText: `[${pubInfo.shortKo} · ${(r.unitRank % 5) + 1}단원] ${r.task.id}`
  }));
}

/**
 * Generates a clear, elementary-friendly 1-line mission guide explaining WHAT experiment
 * the student should perform for the selected task (replaces generic static notice).
 */
export function getTaskBriefGuideKo(task: TaskSpec): string {
  const id = task.id;
  if (id === '6-1-01') {
    return '자주색 양배추 지시약을 스포이트로 시료 A·B 컵에 각각 떨어뜨려 색 변화를 비교하고, 산성과 염기성 용액을 구분해 보세요!';
  }
  if (id === '6-1-02') {
    return '산성·염기성 용액에 대리석 조각을 넣거나 탄산수소나트륨과 식초를 반응시켜 기포와 기체 발생을 관찰해 보세요!';
  }
  if (id === '6-1-03') {
    return '산성 용액과 염기성 용액을 섞어 보며 지시약 색이 어떻게 약해지고 변하는지 확인해 보세요!';
  }

  const text = `${task.unit} ${task.q}`;
  if (task.roomId === 'C') {
    if (text.includes('달')) return '달의 공전 위치를 바꾸고 맑음·흐림 조건을 비교하며 달의 모양(위상) 변화를 관찰해 보세요!';
    if (text.includes('계절') || text.includes('고도') || text.includes('기울'))
      return '지구 자전축 기울기와 공전 위치를 조절하며 낮의 길이와 태양 고도, 계절 변화를 비교해 보세요!';
    return '지구의 자전·공전 각도를 직접 조작하며 낮과 밤, 그림자 길이, 별자리 위치 변화를 관찰해 보세요!';
  }
  if (task.roomId === 'B') {
    if (text.includes('지층') || text.includes('퇴적') || text.includes('침식'))
      return '지형을 조각하고 경사·물 흐름을 조절하며 흙의 침식·운반·퇴적과 지층이 쌓이는 순서를 탐구해 보세요!';
    if (text.includes('화산') || text.includes('지진'))
      return '화산 분출 모형과 암석 표본을 관찰하고 지표 변화의 원인을 정리해 보세요!';
    if (text.includes('날씨') || text.includes('기압') || text.includes('바람'))
      return '기온·기압·습도와 해륙풍 조건을 바꿔 보며 날씨 변화와 바람의 방향을 관찰해 보세요!';
    return '지구 환경 변인을 조작하고 에너지·밀물/썰물·대기 변화를 관찰해 기록해 보세요!';
  }
  if (task.roomId === 'D') {
    if (text.includes('식물') || text.includes('광합성') || text.includes('증산'))
      return '실험 화분의 물·빛 조건을 하나씩만 바꿔 기준 화분과 비교하며 식물의 자람과 잎의 기능을 탐구해 보세요!';
    if (text.includes('먹이') || text.includes('분류') || text.includes('한살이'))
      return '생물 표본을 회전해 특징을 관찰하거나 먹이 그물을 연결해 생태계 관계를 정리해 보세요!';
    if (text.includes('현미경') || text.includes('세포') || text.includes('미생물'))
      return '현미경 배율(40x~400x)과 초점을 맞춰 양파 표피 세포와 미생물의 실제 크기를 관찰해 보세요!';
    return '살아 움직이는 3D 인체구조모형에서 근육 굽히기·심장 박동·폐 호흡·소화·신경 전달을 직접 조작하며 관찰해 보세요!';
  }

  // Room A detailed category guides
  if (text.includes('지시약') || text.includes('산성') || text.includes('염기성'))
    return '시약함에서 다양한 산성·염기성 용액과 지시약을 꺼내 비커에 떨어뜨리고 색 변화를 비교해 보세요!';
  if (text.includes('수레') || text.includes('빠르기') || text.includes('힘'))
    return '실험 수레에 작용하는 힘과 올라간 물체의 무게를 바꿔 가며 수레가 굴러가는 빠르기 변화를 관찰해 보세요!';
  if (text.includes('혼합물') || text.includes('거름') || text.includes('증발') || text.includes('소금과 모래'))
    return '소금물과 모래 혼합물을 거름 깔때기로 거른 뒤, 증발 접시를 가열장치에 올려 소금 결정을 분리해 보세요!';
  if (text.includes('용해') || text.includes('녹') || text.includes('진하기'))
    return '물의 온도와 저어 주는 조건을 바꿔 가며 소금·설탕이 녹는 양과 전자저울의 무게 변화를 측정해 보세요!';
  if (text.includes('기체') || text.includes('주사기') || text.includes('공기'))
    return '주사기 피스톤을 밀고 당기거나 기체 포집관을 연결해 기체의 부피와 압력·온도 변화를 관찰해 보세요!';
  if (text.includes('온도') || text.includes('열') || text.includes('얼') || text.includes('끓'))
    return '가열장치로 물을 데우거나 온도계를 액체에 담가 시간에 따른 온도 변화와 상태 변화를 측정해 보세요!';
  if (text.includes('전기') || text.includes('전구') || text.includes('회로'))
    return '전지끼우개에 건전지를 끼우고 전구·스위치를 연결한 뒤 스위치를 눌러 불이 켜지는 조건을 확인해 보세요!';
  if (text.includes('자석') || text.includes('나침반'))
    return '막대자석을 나침반이나 철가루 가까이로 움직여 보며 N극·S극의 성질과 나침반 바늘 움직임을 관찰해 보세요!';
  if (text.includes('빛') || text.includes('거울') || text.includes('굴절'))
    return '거울 각도와 입사각을 조절하며 빛의 반사와 굴절 경로를 측정하고 비교해 보세요!';
  if (text.includes('소리') || text.includes('줄'))
    return '줄의 길이와 세기를 조절하며 소리의 높낮이와 세기 변화를 비교 관찰해 보세요!';

  return '시약함과 도구함에서 필요한 기구를 꺼내 조건을 바꿔 가며 변화를 관찰하고 관찰 노트에 기록해 보세요!';
}
