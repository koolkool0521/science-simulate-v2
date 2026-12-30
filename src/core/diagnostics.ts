import type { RoomId } from './types.ts';

export type MistakeSeverity = 'failure' | 'error' | 'caution';

export interface MistakeRecord {
  id: string;
  code: string;
  severity: MistakeSeverity;
  roomId: RoomId;
  taskId: string;
  tick: number;
  timestampIso: string;
  titleKo: string;
  whyFailedKo: string;
  scientificReasonKo: string;
  howToFixKo: string;
  visualEffect?: 'toxic_plume' | 'electric_spark' | 'thermal_burst' | 'spill' | 'none';
  targetObjectId?: string;
}

export interface DiagnosticCatalogItem {
  code: string;
  severity: MistakeSeverity;
  titleKo: string;
  whyFailedKo: string;
  scientificReasonKo: string;
  howToFixKo: string;
  visualEffect: NonNullable<MistakeRecord['visualEffect']>;
}

export const DIAGNOSTIC_CATALOG: Record<string, DiagnosticCatalogItem> = {
  HAZARD_TOXIC_GAS_CHLORINE: {
    code: 'HAZARD_TOXIC_GAS_CHLORINE',
    severity: 'failure',
    titleKo: '실험 실패 · 유독가스 발생 위험 (안전 규칙 위반)',
    whyFailedKo: '염소계 표백제(가상 안전 시료)와 산성 용액을 섞어 유독한 염소 계열 기체가 발생하는 위험 상황이 감지되었습니다.',
    scientificReasonKo: '차아염소산 성분이 포함된 염소계 표백제가 산성 용액과 만나면 호흡기에 치명적인 자극성 기체가 방출될 수 있습니다. 실제 과학실과 가정에서도 절대 섞으면 안 되는 대표적 금기 조합입니다.',
    howToFixKo: '즉시 "되돌리기"를 눌러 혼합 전으로 복구하고, 확인된 안전한 탐구 시료(가상 식초·비눗물·지시약 등)만 지정된 절차에 따라 사용하세요.',
    visualEffect: 'toxic_plume'
  },
  HAZARD_SEALED_OVERHEAT: {
    code: 'HAZARD_SEALED_OVERHEAT',
    severity: 'failure',
    titleKo: '실험 실패 · 밀폐 용기 과열 및 압력 파열 위험',
    whyFailedKo: '뚜껑이 닫힌 밀폐 용기를 높은 온도로 가열해 내부 압력이 위험 수준까지 올라갔습니다.',
    scientificReasonKo: '닫힌 용기를 가열하면 내부 공기와 수증기가 팽창해 압력이 급격히 높아져 유리 용기가 파열될 수 있습니다.',
    howToFixKo: '가열 실험 전에는 반드시 뚜껑이 열려 있는지 확인하거나, 열린 증발 접시·기체 포집 장치를 사용하세요.',
    visualEffect: 'thermal_burst'
  },
  HAZARD_DRY_BOIL_SHOCK: {
    code: 'HAZARD_DRY_BOIL_SHOCK',
    severity: 'failure',
    titleKo: '실험 실패 · 빈 유리 용기 과열 (열충격 파손 위험)',
    whyFailedKo: '액체가 전혀 들어 있지 않은 빈 유리 용기를 고출력 발열판으로 가열했습니다.',
    scientificReasonKo: '물이 없는 상태에서 유리만 급격히 가열되면 온도 차에 의한 열충격으로 용기가 깨질 수 있습니다.',
    howToFixKo: '발열판을 켜기 전에 용기 안에 물이나 시료가 충분히 들어 있는지 확인하세요.',
    visualEffect: 'thermal_burst'
  },
  HAZARD_SHORT_CIRCUIT: {
    code: 'HAZARD_SHORT_CIRCUIT',
    severity: 'failure',
    titleKo: '실험 실패 · 전기 회로 단락(합선) 발생',
    whyFailedKo: '전구 또는 검증된 발열판 같은 부하(저항) 없이 전지의 양극이 바로 연결되었습니다.',
    scientificReasonKo: '저항이 거의 없는 닫힌 회로에서는 매우 큰 전류가 한꺼번에 흘러 전지와 전선이 뜨거워지고 화재 위험이 생깁니다.',
    howToFixKo: '반드시 꼬마전구 또는 검증된 가상 발열판을 회로 안에 직렬로 연결한 뒤 스위치를 닫으세요.',
    visualEffect: 'electric_spark'
  },
  HAZARD_LIQUID_ELECTRIC: {
    code: 'HAZARD_LIQUID_ELECTRIC',
    severity: 'failure',
    titleKo: '실험 실패 · 용액에 전기 단자 직접 접촉 금지',
    whyFailedKo: '전원·회로 단자를 용액이 담긴 비커나 컵에 직접 연결하려 했습니다.',
    scientificReasonKo: '초등 과학실에서는 용액에 전선을 직접 담그면 예상치 못한 전기분해 기체나 감전·누전 사고가 날 수 있어 검증된 가상 발열판만 허용합니다.',
    howToFixKo: '전기를 열로 바꾸려면 반드시 "검증된 가상 발열판"에 연결하고, 그 위에 비커나 증발 접시를 올려 가열하세요.',
    visualEffect: 'electric_spark'
  },
  ERROR_CONTAMINATION: {
    code: 'ERROR_CONTAMINATION',
    severity: 'error',
    titleKo: '실험 오류 · 스포이트 교차 오염 발생',
    whyFailedKo: '이미 다른 시료에 사용했던 스포이트를 씻거나 교체하지 않고 새 시료에 담갔습니다.',
    scientificReasonKo: '스포이트에 남아 있던 이전 용액이 다른 시료와 섞이면 지시약 색 변화나 성질 판정 결과가 왜곡됩니다.',
    howToFixKo: '시료마다 전용 스포이트를 사용하거나, 오른쪽 패널의 "새 스포이트로 교체" 버튼을 눌러 깨끗한 도구로 다시 채취하세요.',
    visualEffect: 'none'
  },
  ERROR_UNZEROED_SCALE: {
    code: 'ERROR_UNZEROED_SCALE',
    severity: 'error',
    titleKo: '측정 오류 · 저울 영점 미조절 상태',
    whyFailedKo: '전자저울의 영점(Tare)을 맞추지 않고 측정값을 기록했습니다.',
    scientificReasonKo: '영점이 맞지 않은 저울 값은 용기 무게나 오차가 포함되어 물체의 실제 무게 비교가 부정확해집니다.',
    howToFixKo: '저울을 선택한 뒤 "영점 조절 (Tare)"을 눌러 0.00 g을 확인하고 다시 측정하세요.',
    visualEffect: 'none'
  },
  ERROR_OVERFLOW_SPILL: {
    code: 'ERROR_OVERFLOW_SPILL',
    severity: 'caution',
    titleKo: '조작 주의 · 용기 용량 초과로 용액 넘침',
    whyFailedKo: '받는 용기의 최대 용량보다 많은 양을 부어 실험대로 용액이 흘렀습니다.',
    scientificReasonKo: '넘친 용액은 질량 보존 기록에는 남지만, 용기 안 정량 비교가 어려워지고 안전사고 위험이 커집니다.',
    howToFixKo: '더 큰 비커를 사용하거나, 용량을 확인하며 조금씩 나누어 부으세요.',
    visualEffect: 'spill'
  },
  ERROR_DUAL_VARIABLE: {
    code: 'ERROR_DUAL_VARIABLE',
    severity: 'error',
    titleKo: '설계 오류 · 두 가지 변인을 동시에 변경함',
    whyFailedKo: '기준 조건과 비교할 때 두 개 이상의 조건(예: 물과 빛)을 한꺼번에 바꾸었습니다.',
    scientificReasonKo: '변인 통제가 되지 않으면 결과 변화가 어느 조건 때문에 일어났는지 과학적으로 결론 내릴 수 없습니다.',
    howToFixKo: '한 번에 한 가지 조건만 다르게 두고 나머지는 기준 조건과 똑같이 유지하세요.',
    visualEffect: 'none'
  },
  HAZARD_REAGENT_SPILL: {
    code: 'HAZARD_REAGENT_SPILL',
    severity: 'caution',
    titleKo: '안전 주의 · 시약병 넘어짐 및 용액 유출',
    whyFailedKo: '실험대 위의 시약병이나 용기가 다른 기구와 부딪혀 넘어지면서 자극성·위험 시약이 쏟아졌습니다.',
    scientificReasonKo: '산성·염기성·표백제 시약이 실험대에 쏟아지면 피부 자극이나 의도치 않은 혼합 반응이 일어날 수 있습니다.',
    howToFixKo: '기구 사이에 충분한 간격을 두고 천천히 옮기며, 쏟아진 즉시 "닦고 세우기" 버튼으로 안전하게 정리하세요.',
    visualEffect: 'spill'
  },
  HAZARD_ALCOHOL_FIRE: {
    code: 'HAZARD_ALCOHOL_FIRE',
    severity: 'failure',
    titleKo: '실험 실패 · 알코올램프 전도 화재 발생!',
    whyFailedKo: '불이 켜진 알코올램프가 다른 도구와 부딪혀 넘어지면서 알코올이 쏟아져 불이 붙었습니다.',
    scientificReasonKo: '액체 연료인 에탄올(알코올)은 휘발성과 인화성이 매우 높아 불이 붙은 채로 넘어지면 넓은 면적으로 순식간에 불길이 번집니다.',
    howToFixKo: '즉시 "🧯 소화 · 닦고 세우기" 버튼을 눌러 젖은 걸레로 덮어 불을 끄고, 알코올램프 주변에 불필요한 도구를 치운 뒤 다시 실험하세요.',
    visualEffect: 'thermal_burst'
  },
  HAZARD_FLAMMABLE_FIRE: {
    code: 'HAZARD_FLAMMABLE_FIRE',
    severity: 'failure',
    titleKo: '실험 실패 · 가연성 물체 발화 및 탄화!',
    whyFailedKo: '종이·나무·식물·플라스틱 등 불에 타기 쉬운 가연성 물체를 가열된 삼발이나 알코올램프 불꽃 가까이 두어 불이 붙었습니다.',
    scientificReasonKo: '가연성 물질이 발화점 이상의 열을 받으면 산소와 결합해 연소하며 연기와 함께 검게 탄화합니다. 가열 실험에는 내열 유리·도자기 기구만 올려야 합니다.',
    howToFixKo: '불을 끄고 가연성 물체를 치운 뒤, 삼발이 위에는 내열 비커·삼각플라스크·증발접시만 올려서 가열하세요.',
    visualEffect: 'thermal_burst'
  }
};

export function createMistakeRecord(
  code: keyof typeof DIAGNOSTIC_CATALOG,
  roomId: RoomId,
  taskId: string,
  tick: number,
  targetObjectId?: string,
  customWhy?: string
): MistakeRecord {
  const tpl = DIAGNOSTIC_CATALOG[code];
  return {
    id: `err-${tick}-${Math.random().toString(36).slice(2, 7)}`,
    code: tpl.code,
    severity: tpl.severity,
    roomId,
    taskId,
    tick,
    timestampIso: new Date().toISOString(),
    titleKo: tpl.titleKo,
    whyFailedKo: customWhy ?? tpl.whyFailedKo,
    scientificReasonKo: tpl.scientificReasonKo,
    howToFixKo: tpl.howToFixKo,
    visualEffect: tpl.visualEffect,
    targetObjectId
  };
}
