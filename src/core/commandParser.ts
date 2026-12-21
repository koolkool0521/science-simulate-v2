import type { ApparatusType, Command } from './types.ts';

/**
 * Deterministic Korean tool-request chat parser (00_README.md & 00_START.md).
 * - Identifies ONLY apparatus type and quantity (never invents reactions or scores!).
 * - Produces the EXACT same Command schema as drag, tap-place, and keyboard controls.
 * - Ambiguous terms (e.g., "컵", "그릇", "용액") return visual disambiguation candidates
 *   and DO NOT spawn before the student explicitly confirms!
 * - Raw chat input is NEVER persisted.
 */
export interface DisambiguationOption {
  label: string;
  description: string;
  command: Command;
}

export interface ChatParseResult {
  status: 'command' | 'ambiguous' | 'unrecognized';
  command?: Command;
  candidates?: DisambiguationOption[];
  message: string;
}

const KOREAN_NUMBERS: Record<string, number> = {
  한: 1,
  하나: 1,
  일: 1,
  두: 2,
  둘: 2,
  이: 2,
  세: 3,
  셋: 3,
  삼: 3,
  네: 4,
  넷: 4,
  사: 4,
  다섯: 5,
  오: 5
};

const SYNONYMS: Array<{ patterns: string[]; type: ApparatusType; label: string }> = [
  { patterns: ['비커', 'beaker'], type: 'beaker', label: '비커' },
  { patterns: ['관찰 컵', '관찰컵', '투명 컵', '투명컵'], type: 'cup', label: '관찰 컵' },
  { patterns: ['스포이트', '점적기', '피펫', 'dropper'], type: 'dropper', label: '스포이트' },
  { patterns: ['실험 수레', '실험수레', '수레', '역학 수레', '카트', 'cart'], type: 'cart', label: '실험 수레' },
  { patterns: ['저울', '전자저울', '전자 저울', 'scale'], type: 'scale', label: '전자저울' },
  { patterns: ['온도계', 'thermometer'], type: 'thermometer', label: '온도계' },
  { patterns: ['깔때기', '거름장치', '거름 장치', '여과', 'funnel'], type: 'funnel', label: '거름 깔때기' },
  { patterns: ['증발 접시', '증발접시', '접시'], type: 'evaporating_dish', label: '증발 접시' },
  { patterns: ['발열판', '가열기', '핫플레이트', '가열 장치'], type: 'hotplate', label: '가상 발열판' },
  { patterns: ['기체 포집기', '기체포집기', '포집기', '눈금 실린더'], type: 'gas_collector', label: '기체 포집기' },
  { patterns: ['주사기', '피스톤', 'syringe'], type: 'syringe', label: '가상 주사기' },
  { patterns: ['기준 색표', '색표', '지시약 표'], type: 'color_chart', label: '지시약 기준 색표' },
  { patterns: ['전지', '건전지', '배터리'], type: 'battery', label: '전지' },
  { patterns: ['전구', '꼬마전구', '꼬마 전구'], type: 'bulb', label: '꼬마전구' },
  { patterns: ['스위치', 'switch'], type: 'switch', label: '스위치' },
  { patterns: ['자석', '막대자석', '막대 자석'], type: 'magnet', label: '막대자석' },
  { patterns: ['나침반', 'compass'], type: 'compass', label: '나침반' },
  { patterns: ['광학대', '거울', '빛 상자'], type: 'optical_bench', label: '빛·거울 장치' },
  { patterns: ['고무줄', '줄 진동', '소리판'], type: 'string_board', label: '줄 진동판' },
  { patterns: ['뜨개', '비중계', 'floater'], type: 'floater', label: '진하기 뜨개' },
  { patterns: ['대리석', '대리석 조각'], type: 'marble_dish', label: '대리석 조각 접시' }
];

const AMBIGUOUS_TERMS: Array<{
  pattern: RegExp;
  message: string;
  options: Array<{ label: string; description: string; type: ApparatusType }>;
}> = [
  {
    pattern: /(^|\s)(컵|그릇|용기)(\s|$|을|를|이|가|과|와|도|만|\d|한|두|세|네)/,
    message: '어떤 용기를 꺼낼까요? 아래 후보에서 선택해 주세요.',
    options: [
      { label: '비커 (250 mL)', description: '눈금이 있는 실험용 비커', type: 'beaker' },
      { label: '관찰 컵 (100 mL)', description: '지시약 색 변화 관찰용 투명 컵', type: 'cup' },
      { label: '증발 접시 (100 mL)', description: '용액을 증발시켜 잔류물을 확인하는 접시', type: 'evaporating_dish' }
    ]
  },
  {
    pattern: /(^|\s)(시약|용액|액체)(\s|$|을|를|이|가|과|와|줘|가져)/,
    message: '어떤 가상 시약을 꺼낼까요? (허용된 시료 목록에서 선택하세요)',
    options: [
      { label: '가상 식초(산성 시료)', description: '산·염기 탐구용 산성 시료 병', type: 'reagent_bottle' },
      { label: '가상 비눗물(염기성 시료)', description: '산·염기 탐구용 염기성 시료 병', type: 'reagent_bottle' },
      { label: '자주색 양배추 지시약', description: '산성·염기성 색 변화 지시약 병', type: 'reagent_bottle' }
    ]
  }
];

function extractQuantity(text: string): number {
  const digitMatch = text.match(/(\d+)\s*(개|대|병|장|통|컵)?/);
  if (digitMatch) {
    const n = Number(digitMatch[1]);
    return Math.max(1, Math.min(5, n));
  }
  for (const [word, num] of Object.entries(KOREAN_NUMBERS)) {
    const re = new RegExp(`(^|\\s)${word}(\\s*(개|대|병|장|통|컵)|\\s|$)`);
    if (re.test(text)) return num;
  }
  return 1;
}

export function parseToolChat(rawInput: string): ChatParseResult {
  const text = rawInput.trim();
  if (!text) {
    return { status: 'unrecognized', message: '필요한 실험 도구 이름과 개수를 입력해 보세요. 예: "비커 두 개", "스포이트 가져와"' };
  }

  const count = extractQuantity(text);

  // 1. Check specific unambiguous tool synonyms FIRST (so "관찰 컵" matches before bare "컵")
  for (const entry of SYNONYMS) {
    if (entry.patterns.some((p) => text.toLowerCase().includes(p.toLowerCase()))) {
      return {
        status: 'command',
        command: {
          action: 'spawn',
          source: 'chat',
          apparatusType: entry.type,
          count,
          label: entry.label
        },
        message: `${entry.label} ${count}개를 실험대에 놓습니다.`
      };
    }
  }

  // 2. Check ambiguous terms (return candidates WITHOUT spawning!)
  for (const amb of AMBIGUOUS_TERMS) {
    if (amb.pattern.test(text)) {
      const sampleRoles: Array<'vinegar_sim' | 'soap_sim' | 'indicator_cabbage'> = [
        'vinegar_sim',
        'soap_sim',
        'indicator_cabbage'
      ];
      return {
        status: 'ambiguous',
        message: amb.message,
        candidates: amb.options.map((opt, idx) => ({
          label: opt.label,
          description: opt.description,
          command: {
            action: 'spawn',
            source: 'chat',
            apparatusType: opt.type,
            count,
            label: opt.label,
            sampleRole: opt.type === 'reagent_bottle' ? sampleRoles[idx] : undefined
          }
        }))
      };
    }
  }

  return {
    status: 'unrecognized',
    message: '채팅은 실험 도구 호출만 지원합니다. 예: "비커 두 개", "스포이트", "전자저울", "온도계", "거름 깔때기"'
  };
}
