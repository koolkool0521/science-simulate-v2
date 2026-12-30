export type ReagentShelfCategory = 'acid' | 'base' | 'neutral' | 'indicator' | 'solid';

export interface ReagentCabinetItem {
  speciesId: string;
  nameKo: string;
  category: ReagentShelfCategory;
  colorHex: string;
  defaultAmount: number;
  unit: 'mL' | 'g';
  safety: 'safe' | 'caution' | 'danger';
  safetyLabelKo: string;
  hintKo: string;
}

export const REAGENT_SHELVES: Array<{ id: ReagentShelfCategory; titleKo: string; icon: string; color: string }> = [
  { id: 'acid', titleKo: '산성 용액', icon: '🍋', color: '#e03131' },
  { id: 'base', titleKo: '염기성 용액', icon: '🫧', color: '#0ca678' },
  { id: 'indicator', titleKo: '지시약 (색 변화)', icon: '🟣', color: '#7950f2' },
  { id: 'neutral', titleKo: '중성 · 생활 액체', icon: '💧', color: '#1c7ed6' },
  { id: 'solid', titleKo: '고체 · 가루 시료', icon: '🧂', color: '#e8590c' }
];

export const REAGENT_CABINET_ITEMS: ReagentCabinetItem[] = [
  // 1. 산성 용액
  {
    speciesId: 'VINEGAR_SIM',
    nameKo: '식초',
    category: 'acid',
    colorHex: '#f2e2b6',
    defaultAmount: 30,
    unit: 'mL',
    safety: 'safe',
    safetyLabelKo: '안전',
    hintKo: '대표적인 산성 용액! 양배추 지시약을 붉은색으로 바꿔요.'
  },
  {
    speciesId: 'LEMON_JUICE',
    nameKo: '레몬즙',
    category: 'acid',
    colorHex: '#fff3a1',
    defaultAmount: 30,
    unit: 'mL',
    safety: 'safe',
    safetyLabelKo: '안전',
    hintKo: '신맛이 나는 천연 산성 용액이에요.'
  },
  {
    speciesId: 'SODA_WATER',
    nameKo: '사이다 (탄산수)',
    category: 'acid',
    colorHex: '#e6f7ff',
    defaultAmount: 30,
    unit: 'mL',
    safety: 'safe',
    safetyLabelKo: '안전',
    hintKo: '이산화 탄소가 녹아 약한 산성을 띠는 용액이에요.'
  },
  {
    speciesId: 'ORANGE_JUICE',
    nameKo: '오렌지 주스',
    category: 'acid',
    colorHex: '#ffb84d',
    defaultAmount: 30,
    unit: 'mL',
    safety: 'safe',
    safetyLabelKo: '안전',
    hintKo: '생활 속 산성 음료 시료예요.'
  },
  {
    speciesId: 'HCL_DIL',
    nameKo: '묽은 염산',
    category: 'acid',
    colorHex: '#eef8fc',
    defaultAmount: 20,
    unit: 'mL',
    safety: 'caution',
    safetyLabelKo: '주의 (보안경)',
    hintKo: '강한 산성 시약! 대리석과 만나면 거품이 활발히 나요.'
  },

  // 2. 염기성 용액
  {
    speciesId: 'SOAP_SIM',
    nameKo: '비눗물',
    category: 'base',
    colorHex: '#dff2f6',
    defaultAmount: 30,
    unit: 'mL',
    safety: 'safe',
    safetyLabelKo: '안전',
    hintKo: '미끈미끈한 염기성 용액! 양배추 지시약을 청록색으로 바꿔요.'
  },
  {
    speciesId: 'GLASS_CLEANER',
    nameKo: '유리 세정제',
    category: 'base',
    colorHex: '#a5d8ff',
    defaultAmount: 30,
    unit: 'mL',
    safety: 'caution',
    safetyLabelKo: '주의',
    hintKo: '초등 6-1 교과서 대표 염기성 용액! 페놀프탈레인을 붉게 바꿔요.'
  },
  {
    speciesId: 'BAKING_SODA_SOL',
    nameKo: '베이킹소다 용액',
    category: 'base',
    colorHex: '#edf6f9',
    defaultAmount: 30,
    unit: 'mL',
    safety: 'safe',
    safetyLabelKo: '안전',
    hintKo: '약한 염기성 용액! 식초와 섞으면 이산화 탄소 거품이 나요.'
  },
  {
    speciesId: 'LIMEWATER',
    nameKo: '석회수',
    category: 'base',
    colorHex: '#f1f8fa',
    defaultAmount: 30,
    unit: 'mL',
    safety: 'caution',
    safetyLabelKo: '주의',
    hintKo: '염기성 용액이며, 이산화 탄소와 만나면 뿌옇게 흐려져요!'
  },
  {
    speciesId: 'NAOH_DIL',
    nameKo: '묽은 수산화나트륨',
    category: 'base',
    colorHex: '#eaf4f8',
    defaultAmount: 20,
    unit: 'mL',
    safety: 'caution',
    safetyLabelKo: '주의 (보안경)',
    hintKo: '강한 염기성 시약! 피부에 닿지 않게 주의해요.'
  },
  {
    speciesId: 'BLEACH_SIM',
    nameKo: '락스 (염소계 표백제)',
    category: 'base',
    colorHex: '#e8f5c8',
    defaultAmount: 20,
    unit: 'mL',
    safety: 'danger',
    safetyLabelKo: '위험 (산 혼합금지)',
    hintKo: '산성 용액(식초·염산 등)과 섞이면 유독가스가 발생해요!'
  },

  // 3. 지시약
  {
    speciesId: 'RED_CABBAGE_IND',
    nameKo: '자주색 양배추 지시약',
    category: 'indicator',
    colorHex: '#7b4ba6',
    defaultAmount: 25,
    unit: 'mL',
    safety: 'safe',
    safetyLabelKo: '안전',
    hintKo: '산성=붉은색 · 중성=보라색 · 염기성=청록/노란색!'
  },
  {
    speciesId: 'PHENOLPHTHALEIN',
    nameKo: '페놀프탈레인 용액',
    category: 'indicator',
    colorHex: '#f4f7fa',
    defaultAmount: 15,
    unit: 'mL',
    safety: 'caution',
    safetyLabelKo: '주의',
    hintKo: '산성·중성=무색 / 염기성에서만 진한 붉은색으로 변해요!'
  },
  {
    speciesId: 'BTB_IND',
    nameKo: 'BTB 용액',
    category: 'indicator',
    colorHex: '#2f9e44',
    defaultAmount: 15,
    unit: 'mL',
    safety: 'caution',
    safetyLabelKo: '주의',
    hintKo: '산성=노란색 · 중성=초록색 · 염기성=파란색!'
  },
  {
    speciesId: 'LITMUS_IND',
    nameKo: '리트머스 지시약',
    category: 'indicator',
    colorHex: '#6c5ce7',
    defaultAmount: 15,
    unit: 'mL',
    safety: 'safe',
    safetyLabelKo: '안전',
    hintKo: '산성=붉은색 · 염기성=푸른색으로 변해요!'
  },
  {
    speciesId: 'IODINE_SOL',
    nameKo: '아이오딘-아이오딘화칼륨',
    category: 'indicator',
    colorHex: '#b86f28',
    defaultAmount: 15,
    unit: 'mL',
    safety: 'caution',
    safetyLabelKo: '주의',
    hintKo: '녹말 용액과 만나면 진한 청남색으로 변해요!'
  },

  // 4. 중성 · 생활 액체
  {
    speciesId: 'H2O',
    nameKo: '물 (증류수)',
    category: 'neutral',
    colorHex: '#7ccce5',
    defaultAmount: 50,
    unit: 'mL',
    safety: 'safe',
    safetyLabelKo: '안전',
    hintKo: '중성 기준 용액! 용해·끓이기·밀도 비교의 기본이 돼요.'
  },
  {
    speciesId: 'OIL',
    nameKo: '식용유',
    category: 'neutral',
    colorHex: '#f4c842',
    defaultAmount: 30,
    unit: 'mL',
    safety: 'safe',
    safetyLabelKo: '안전',
    hintKo: '물과 섞이지 않고 물 위에 층을 이루며 떠요.'
  },
  {
    speciesId: 'ETHANOL',
    nameKo: '에탄올 (알코올)',
    category: 'neutral',
    colorHex: '#e3f4fc',
    defaultAmount: 25,
    unit: 'mL',
    safety: 'caution',
    safetyLabelKo: '화기 주의',
    hintKo: '물보다 빠르게 증발하는 투명한 액체예요.'
  },
  {
    speciesId: 'H2O2_DIL',
    nameKo: '묽은 과산화수소수',
    category: 'neutral',
    colorHex: '#e7f5ff',
    defaultAmount: 30,
    unit: 'mL',
    safety: 'caution',
    safetyLabelKo: '주의',
    hintKo: '이산화 망간과 만나면 산소 기체 거품이 활발히 발생해요!'
  },
  {
    speciesId: 'STARCH_SOL',
    nameKo: '녹말 용액',
    category: 'neutral',
    colorHex: '#f8f9fa',
    defaultAmount: 30,
    unit: 'mL',
    safety: 'safe',
    safetyLabelKo: '안전',
    hintKo: '아이오딘 용액을 떨어뜨리면 청남색으로 변해요!'
  },
  {
    speciesId: 'CUSO4_SOL',
    nameKo: '황산 구리(II) 수용액',
    category: 'neutral',
    colorHex: '#1e88e5',
    defaultAmount: 30,
    unit: 'mL',
    safety: 'caution',
    safetyLabelKo: '주의',
    hintKo: '맑고 푸른 결정 용액! 증발시키면 푸른 결정을 관찰해요.'
  },

  // 5. 고체 · 가루 시료
  {
    speciesId: 'NaCl',
    nameKo: '소금',
    category: 'solid',
    colorHex: '#ffffff',
    defaultAmount: 10,
    unit: 'g',
    safety: 'safe',
    safetyLabelKo: '안전',
    hintKo: '물에 잘 녹고, 증발시키면 하얀 소금 결정이 남아요.'
  },
  {
    speciesId: 'C12H22O11',
    nameKo: '설탕',
    category: 'solid',
    colorHex: '#fff9e6',
    defaultAmount: 10,
    unit: 'g',
    safety: 'safe',
    safetyLabelKo: '안전',
    hintKo: '따뜻한 물일수록 훨씬 더 많이 녹아요.'
  },
  {
    speciesId: 'NaHCO3',
    nameKo: '탄산수소나트륨 (베이킹소다)',
    category: 'solid',
    colorHex: '#f8f9fa',
    defaultAmount: 5,
    unit: 'g',
    safety: 'safe',
    safetyLabelKo: '안전',
    hintKo: '식초/아세트산과 반응해 이산화 탄소 기체를 만들어요.'
  },
  {
    speciesId: 'CITRIC_ACID',
    nameKo: '시트르산 가루',
    category: 'solid',
    colorHex: '#fffbe6',
    defaultAmount: 5,
    unit: 'g',
    safety: 'safe',
    safetyLabelKo: '안전',
    hintKo: '물에 녹으면 강한 산성 용액이 되는 하얀 결정 가루예요.'
  },
  {
    speciesId: 'SiO2',
    nameKo: '모래',
    category: 'solid',
    colorHex: '#d2a86e',
    defaultAmount: 10,
    unit: 'g',
    safety: 'safe',
    safetyLabelKo: '안전',
    hintKo: '물에 녹지 않아 거름종이로 걸러 분리할 수 있어요.'
  },
  {
    speciesId: 'CaCO3',
    nameKo: '대리석 조각',
    category: 'solid',
    colorHex: '#e9e6df',
    defaultAmount: 5,
    unit: 'g',
    safety: 'safe',
    safetyLabelKo: '안전',
    hintKo: '산성 용액에 넣으면 표면에 기포가 보글보글 올라와요.'
  },
  {
    speciesId: 'MNO2',
    nameKo: '이산화 망간 가루',
    category: 'solid',
    colorHex: '#2b2d42',
    defaultAmount: 3,
    unit: 'g',
    safety: 'caution',
    safetyLabelKo: '주의',
    hintKo: '과산화수소수에 넣으면 산소 기체 발생을 빠르게 도와줘요!'
  },
  {
    speciesId: 'FE_POWDER',
    nameKo: '철가루',
    category: 'solid',
    colorHex: '#495057',
    defaultAmount: 5,
    unit: 'g',
    safety: 'safe',
    safetyLabelKo: '안전',
    hintKo: '자석을 가까이 가져가면 철가루가 자석에 끌려와요!'
  }
];
