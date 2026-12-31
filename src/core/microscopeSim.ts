export interface MicroscopeStructureCallout {
  nameKo: string;
  descKo: string;
  xPct: number; // 0..100 inside specimen image
  yPct: number; // 0..100 inside specimen image
}

export interface MicroscopeSpecimenDef {
  id: string;
  nameKo: string;
  categoryKo: '식물 표피·세포' | '동물 표피·세포' | '원생생물·조류' | '식물 생식';
  gradeTag: string;
  imageUrl: string;
  realSizeLabel: string;
  scaleBarUm: Record<40 | 100 | 400, number>;
  recommendedMag: 40 | 100 | 400;
  optimalCoarse: number; // 0..100
  optimalFine: number; // -10..10
  stainKo: string;
  summaryKo: string;
  structures: MicroscopeStructureCallout[];
}

export interface MicroscopeState {
  specimenId: string;
  magnification: 40 | 100 | 400;
  coarseKnob: number; // 0..100 (조동나사)
  fineKnob: number; // -10..10 (미동나사)
  stageX_pct: number; // -35..35
  stageY_pct: number; // -35..35
  brightness_pct: number; // 45..135
  showAnnotations: boolean;
}

export interface MicroscopeOpticsResult {
  specimen: MicroscopeSpecimenDef;
  effectiveFocusPos: number;
  targetFocusPos: number;
  focusError: number;
  depthOfField: number;
  blur_px: number;
  sharpness_pct: number;
  isInFocus: boolean;
  zoomScale: number;
  scaleBarLabel: string;
  stageLift_mm: number;
  guidanceKo: string;
}

export const MICROSCOPE_SPECIMENS: MicroscopeSpecimenDef[] = [
  {
    id: 'onion_epidermis',
    nameKo: '양파 표피 세포 (식물 표피)',
    categoryKo: '식물 표피·세포',
    gradeTag: '초등 6-1 · 중1',
    imageUrl: '/textures/microscope/onion_epidermis.jpg',
    realSizeLabel: '약 150 µm (0.15 mm)',
    scaleBarUm: { 40: 250, 100: 100, 400: 25 },
    recommendedMag: 100,
    optimalCoarse: 52,
    optimalFine: 2,
    stainKo: '아세트산카민 / 요오드 염색',
    summaryKo: '벽돌처럼 규칙적인 사각형 세포벽이 뚜렷하고, 각 세포 안에 둥근 핵이 보입니다. (양파 비늘줄기는 빛을 받지 않아 엽록체가 없어요)',
    structures: [
      { nameKo: '세포벽', descKo: '식물 세포의 바깥을 단단하게 감싸 직사각형 모양을 유지해요.', xPct: 34, yPct: 38 },
      { nameKo: '핵', descKo: '보라색으로 진하게 염색된 둥근 알갱이로, 세포의 생명 활동을 조절해요.', xPct: 54, yPct: 48 },
      { nameKo: '세포질 · 액포', descKo: '세포 안을 채우는 반투명한 액체와 물주머니(액포)예요.', xPct: 68, yPct: 64 }
    ]
  },
  {
    id: 'leaf_stomata',
    nameKo: '잎 뒷면 표피 (기공 · 공변세포)',
    categoryKo: '식물 표피·세포',
    gradeTag: '초등 6-1 · 중2',
    imageUrl: '/textures/microscope/leaf_stomata.jpg',
    realSizeLabel: '기공 약 35 µm',
    scaleBarUm: { 40: 200, 100: 80, 400: 20 },
    recommendedMag: 400,
    optimalCoarse: 64,
    optimalFine: -3,
    stainKo: '무염색 생표본 관찰',
    summaryKo: '퍼즐 조각 모양의 잎 표피 세포 사이에 콩팥 모양 공변세포 2개가 마주 보며 기공(구멍)을 이룹니다. 증산 작용과 기체 교환이 일어나요.',
    structures: [
      { nameKo: '공변세포', descKo: '콩팥 모양 세포 2개가 기공을 열고 닫아요. 엽록체가 있어 초록색이에요!', xPct: 48, yPct: 46 },
      { nameKo: '기공', descKo: '수증기가 빠져나가고(증산 작용) 산소·이산화탄소가 드나드는 구멍이에요.', xPct: 52, yPct: 52 },
      { nameKo: '표피 세포', descKo: '잎 표면을 보호하는 투명한 퍼즐 모양 세포예요.', xPct: 28, yPct: 32 }
    ]
  },
  {
    id: 'elodea_chloroplast',
    nameKo: '검정말(물풀) 잎 세포 (엽록체)',
    categoryKo: '식물 표피·세포',
    gradeTag: '초등 6-1 · 중2',
    imageUrl: '/textures/microscope/elodea_chloroplast.jpg',
    realSizeLabel: '세포 약 80 µm · 엽록체 5 µm',
    scaleBarUm: { 40: 200, 100: 80, 400: 20 },
    recommendedMag: 400,
    optimalCoarse: 58,
    optimalFine: 4,
    stainKo: '생표본 (광합성 관찰)',
    summaryKo: '네모난 식물 세포벽 안쪽에 초록색 알갱이 모양의 엽록체가 가득 차 있어 광합성으로 양분을 만드는 모습을 확인할 수 있어요.',
    structures: [
      { nameKo: '엽록체', descKo: '빛 에너지를 받아 물과 이산화탄소로 양분(포도당·녹말)을 만들어요.', xPct: 46, yPct: 44 },
      { nameKo: '세포벽', descKo: '규칙적인 격자 모양으로 세포 모양을 지탱해요.', xPct: 30, yPct: 56 },
      { nameKo: '액포 (중앙)', descKo: '중앙의 큰 액포 때문에 엽록체가 벽 쪽으로 밀려 배열돼요.', xPct: 62, yPct: 52 }
    ]
  },
  {
    id: 'cheek_epithelium',
    nameKo: '입안 상피 세포 (동물 표피)',
    categoryKo: '동물 표피·세포',
    gradeTag: '초등 6-1 · 중1',
    imageUrl: '/textures/microscope/cheek_epithelium.jpg',
    realSizeLabel: '약 60 µm (0.06 mm)',
    scaleBarUm: { 40: 200, 100: 80, 400: 20 },
    recommendedMag: 400,
    optimalCoarse: 46,
    optimalFine: -2,
    stainKo: '메틸렌블루 용액 염색',
    summaryKo: '동물 세포는 단단한 세포벽이 없어 얇은 세포막으로 둘러싸인 둥글고 불규칙한 모양이에요. 가운데 파랗게 염색된 핵이 뚜렷합니다.',
    structures: [
      { nameKo: '세포막 (세포벽 없음)', descKo: '동물 세포는 세포벽이 없어 모양이 일정하지 않고 부드럽게 휘어져요.', xPct: 36, yPct: 42 },
      { nameKo: '핵 (메틸렌블루 염색)', descKo: '메틸렌블루로 푸르게 염색되어 잘 보이는 타원형 핵이에요.', xPct: 52, yPct: 50 },
      { nameKo: '세포질', descKo: '핵과 세포막 사이를 채우고 있는 투명한 부분이에요.', xPct: 64, yPct: 58 }
    ]
  },
  {
    id: 'human_blood',
    nameKo: '사람 혈액 도말 (적혈구 · 백혈구)',
    categoryKo: '동물 표피·세포',
    gradeTag: '초등 6-2 · 중2',
    imageUrl: '/textures/microscope/human_blood.jpg',
    realSizeLabel: '적혈구 약 7~8 µm',
    scaleBarUm: { 40: 150, 100: 60, 400: 15 },
    recommendedMag: 400,
    optimalCoarse: 71,
    optimalFine: 3,
    stainKo: '김자(Giemsa) 염색',
    summaryKo: '가운데가 오목한 붉은 원반 모양의 적혈구(산소 운반)가 가장 많고, 보라색 핵을 가진 큰 백혈구(면역 방어)가 드문드문 보입니다.',
    structures: [
      { nameKo: '적혈구', descKo: '핵이 없고 가운데가 오목한 원반 모양으로, 헤모글로빈이 산소를 운반해요.', xPct: 38, yPct: 46 },
      { nameKo: '백혈구', descKo: '적혈구보다 크고 보라색 핵이 뚜렷하며, 침입한 세균을 잡아먹어 몸을 지켜요.', xPct: 58, yPct: 42 },
      { nameKo: '혈장', descKo: '혈구들이 떠다니는 액체 성분으로 영양소와 노폐물을 운반해요.', xPct: 72, yPct: 66 }
    ]
  },
  {
    id: 'paramecium',
    nameKo: '짚신벌레 (단세포 원생생물)',
    categoryKo: '원생생물·조류',
    gradeTag: '초등 5-1 · 중1',
    imageUrl: '/textures/microscope/paramecium.jpg',
    realSizeLabel: '약 200 µm (0.2 mm)',
    scaleBarUm: { 40: 250, 100: 100, 400: 25 },
    recommendedMag: 100,
    optimalCoarse: 44,
    optimalFine: 1,
    stainKo: '생표본 (연못물 관찰)',
    summaryKo: '연못이나 논물에 사는 짚신 모양 단세포 생물이에요. 몸 둘레의 섬모를 움직여 헤엄치고, 별 모양 수축포로 물의 양을 조절합니다.',
    structures: [
      { nameKo: '섬모', descKo: '몸 표면에 난 미세한 털로 노를 젓듯 빠르게 움직여 이동해요.', xPct: 32, yPct: 42 },
      { nameKo: '대핵 · 식포', descKo: '생명 활동을 조절하는 핵과 먹이를 소화하는 주머니예요.', xPct: 52, yPct: 50 },
      { nameKo: '수축포', descKo: '별 모양으로 수축하며 세포 안의 여분의 물을 밖으로 내보내요.', xPct: 66, yPct: 42 }
    ]
  },
  {
    id: 'spirogyra',
    nameKo: '해캄 (나선형 엽록체 녹조류)',
    categoryKo: '원생생물·조류',
    gradeTag: '초등 5-1 · 중1',
    imageUrl: '/textures/microscope/spirogyra.jpg',
    realSizeLabel: '폭 약 40 µm (실 모양)',
    scaleBarUm: { 40: 250, 100: 100, 400: 25 },
    recommendedMag: 100,
    optimalCoarse: 56,
    optimalFine: -1,
    stainKo: '생표본 (민물 관찰)',
    summaryKo: '맑은 시냇물에 사는 초록색 실 모양 생물로, 원통형 세포 속에 용수철처럼 꼬인 나선형 리본 엽록체가 선명하게 보입니다.',
    structures: [
      { nameKo: '나선형 엽록체', descKo: '리본처럼 나선으로 감긴 초록색 엽록체에서 광합성을 해요.', xPct: 48, yPct: 48 },
      { nameKo: '세포벽 격막', descKo: '원통형 세포들이 일렬로 길게 이어져 실처럼 보여요.', xPct: 34, yPct: 58 }
    ]
  },
  {
    id: 'pollen_grains',
    nameKo: '백합 꽃가루 (화분립)',
    categoryKo: '식물 생식',
    gradeTag: '초등 6-1 · 중1',
    imageUrl: '/textures/microscope/pollen_grains.jpg',
    realSizeLabel: '약 80 µm (0.08 mm)',
    scaleBarUm: { 40: 200, 100: 80, 400: 20 },
    recommendedMag: 400,
    optimalCoarse: 61,
    optimalFine: 2,
    stainKo: '무염색 건표본',
    summaryKo: '수술의 꽃밥에서 만들어진 황금빛 꽃가루예요. 표면에 미세한 돌기와 무늬가 있어 곤충의 몸이나 암술머리에 잘 달라붙습니다.',
    structures: [
      { nameKo: '화분 외벽 돌기', descKo: '울퉁불퉁한 표면 덕분에 벌·나비 몸과 암술머리에 잘 붙어요.', xPct: 46, yPct: 46 },
      { nameKo: '발아구 (홈)', descKo: '암술머리에 붙으면 이곳으로 꽃가루관이 자라 씨방으로 내려가요.', xPct: 58, yPct: 56 }
    ]
  }
];

export function createDefaultMicroscopeState(specimenId = 'onion_epidermis'): MicroscopeState {
  // Start intentionally slightly out-of-focus so the student actively uses coarse & fine knobs!
  return {
    specimenId,
    magnification: 40,
    coarseKnob: 34,
    fineKnob: 0,
    stageX_pct: 0,
    stageY_pct: 0,
    brightness_pct: 100,
    showAnnotations: true
  };
}

export function getMicroscopeSpecimen(id: string): MicroscopeSpecimenDef {
  return MICROSCOPE_SPECIMENS.find((s) => s.id === id) ?? MICROSCOPE_SPECIMENS[0];
}

/**
 * Optical compound microscope physics solver:
 * - Coarse knob (조동나사, 0..100) shifts the stage in large steps (1.0 unit/step)
 * - Fine knob (미동나사, -10..+10) shifts the stage in delicate 0.25-unit increments
 * - Higher magnification (400x) has a much narrower depth of field than 40x,
 *   teaching students why coarse focus is used at low power and fine focus is essential at high power!
 */
export function evaluateMicroscopeOptics(state: MicroscopeState): MicroscopeOpticsResult {
  const specimen = getMicroscopeSpecimen(state.specimenId);
  const effectiveFocusPos = state.coarseKnob + state.fineKnob * 0.25;
  const targetFocusPos = specimen.optimalCoarse + specimen.optimalFine * 0.25;
  const focusError = Math.abs(effectiveFocusPos - targetFocusPos);

  const depthOfField = state.magnification === 40 ? 9.0 : state.magnification === 100 ? 4.5 : 1.8;
  const normalizedErr = focusError / depthOfField;

  // Smooth optical Gaussian defocus (0px when error <= 0.35 * DoF)
  const blur_px = normalizedErr <= 0.32 ? 0 : Math.min(16, (normalizedErr - 0.32) * 3.8);
  const sharpness_pct = Math.max(0, Math.min(100, Math.round(100 * Math.exp(-0.42 * normalizedErr * normalizedErr))));
  const isInFocus = sharpness_pct >= 88;

  const zoomScale = state.magnification === 40 ? 1.0 : state.magnification === 100 ? 1.65 : 2.9;
  const scaleUm = specimen.scaleBarUm[state.magnification];
  const scaleBarLabel = scaleUm >= 1000 ? `${(scaleUm / 1000).toFixed(1)} mm` : `${scaleUm} µm`;
  const stageLift_mm = Number((state.coarseKnob * 0.14 + state.fineKnob * 0.035).toFixed(2));

  let guidanceKo: string;
  if (isInFocus) {
    guidanceKo = `✨ 초점이 선명하게 맞았습니다! (${state.magnification}× 배율 · 축척 ${scaleBarLabel})`;
  } else if (focusError > 6.5) {
    const dir = effectiveFocusPos < targetFocusPos ? '오른쪽(올리기)' : '왼쪽(내리기)';
    guidanceKo = `🔧 먼저 [조동나사]를 ${dir} 방향으로 크게 돌려 상의 윤곽을 찾으세요!`;
  } else {
    const dir = effectiveFocusPos < targetFocusPos ? '+(오른쪽)' : '−(왼쪽)';
    guidanceKo = `🎯 거의 맞았어요! 이제 [미동나사]를 ${dir} 쪽으로 천천히 돌려 선명하게 맞추세요.`;
  }

  return {
    specimen,
    effectiveFocusPos,
    targetFocusPos,
    focusError,
    depthOfField,
    blur_px,
    sharpness_pct,
    isInFocus,
    zoomScale,
    scaleBarLabel,
    stageLift_mm,
    guidanceKo
  };
}
