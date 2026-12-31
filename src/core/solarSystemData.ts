export type SolarBodyId =
  | 'sun'
  | 'mercury'
  | 'venus'
  | 'earth'
  | 'mars'
  | 'jupiter'
  | 'saturn'
  | 'uranus'
  | 'neptune';

export interface SolarBodyInfo {
  id: SolarBodyId;
  orderFromSun: number;
  nameKo: string;
  nameEn: string;
  categoryKo: string;
  relativeDiameterEarth: number;
  distanceAU: number;
  visualRadius: number;
  orbitRadius: number;
  orbitSpeed: number;
  axialTiltDeg: number;
  rotationSpeed: number;
  hasRing: boolean;
  ringInnerRatio?: number;
  ringOuterRatio?: number;
  ringColorHex?: number;
  accentHex: string;
  textureUrl: string;
  fallbackColorHex: number;
  curriculumGradeKo: string;
  rotationPeriodKo: string;
  revolutionPeriodKo: string;
  moonCountKo: string;
  summaryKo: string;
  keyFactsKo: string[];
  observePointKo: string;
}

export const SOLAR_SYSTEM_BODIES: SolarBodyInfo[] = [
  {
    id: 'sun',
    orderFromSun: 0,
    nameKo: '태양',
    nameEn: 'Sun',
    categoryKo: '항성 (스스로 빛과 열을 내는 별)',
    relativeDiameterEarth: 109,
    distanceAU: 0,
    visualRadius: 0.72,
    orbitRadius: 0,
    orbitSpeed: 0,
    axialTiltDeg: 7.25,
    rotationSpeed: 0.14,
    hasRing: false,
    accentHex: '#ff9800',
    textureUrl: '/textures/planets/sun.jpg',
    fallbackColorHex: 0xffb74d,
    curriculumGradeKo: '초등 5학년 1학기 · 태양계와 별',
    rotationPeriodKo: '약 25일 (적도 기준)',
    revolutionPeriodKo: '태양계의 중심',
    moonCountKo: '8개 행성이 공전',
    summaryKo: '태양계의 유일한 별(항성)로, 스스로 빛과 열을 내며 지구의 모든 생물이 살아가는 에너지를 공급해요.',
    keyFactsKo: [
      '지름이 지구의 약 109배로, 태양계 전체 질량의 99.8%를 차지합니다.',
      '표면 온도는 약 6,000℃에 달하며 이글거리는 기체(플라스마)로 이루어져 있어요.',
      '태양의 강력한 중력이 8개의 행성을 궤도에 붙잡아 공전하게 합니다.'
    ],
    observePointKo: '이글거리는 주황색 표면 무늬(쌀알 무늬)와 어두운 흑점을 확대해 관찰해 보세요!'
  },
  {
    id: 'mercury',
    orderFromSun: 1,
    nameKo: '수성',
    nameEn: 'Mercury',
    categoryKo: '암석형 행성 (태양과 가장 가까움)',
    relativeDiameterEarth: 0.38,
    distanceAU: 0.39,
    visualRadius: 0.12,
    orbitRadius: 1.38,
    orbitSpeed: 0.42,
    axialTiltDeg: 0.03,
    rotationSpeed: 0.18,
    hasRing: false,
    accentHex: '#94a3b8',
    textureUrl: '/textures/planets/mercury.jpg',
    fallbackColorHex: 0x9e9e9e,
    curriculumGradeKo: '초등 5학년 1학기 · 태양계와 별',
    rotationPeriodKo: '약 58.6일',
    revolutionPeriodKo: '약 88일',
    moonCountKo: '위성 없음 (0개)',
    summaryKo: '태양에서 가장 가깝고 태양계 8개 행성 중 크기가 가장 작은 암석 행성이에요.',
    keyFactsKo: [
      '대기가 거의 없어서 운석 구덩이(크레이터)가 달처럼 아주 많이 남아 있습니다.',
      '공기가 없어 낮에는 약 430℃까지 뜨겁고 밤에는 -180℃까지 내려가 일교차가 매우 커요.',
      '지름이 지구의 약 0.38배로, 8개 행성 가운데 가장 작습니다.'
    ],
    observePointKo: '회색 표면에 크고 작은 운석 구덩이(크레이터)가 가득한 모습을 찾아보세요!'
  },
  {
    id: 'venus',
    orderFromSun: 2,
    nameKo: '금성',
    nameEn: 'Venus',
    categoryKo: '암석형 행성 (가장 밝은 행성)',
    relativeDiameterEarth: 0.95,
    distanceAU: 0.72,
    visualRadius: 0.17,
    orbitRadius: 1.96,
    orbitSpeed: 0.32,
    axialTiltDeg: 177.4,
    rotationSpeed: -0.09,
    hasRing: false,
    accentHex: '#f59e0b',
    textureUrl: '/textures/planets/venus.jpg',
    fallbackColorHex: 0xe6c27a,
    curriculumGradeKo: '초등 5학년 1학기 · 태양계와 별',
    rotationPeriodKo: '약 243일 (동→서 역자전)',
    revolutionPeriodKo: '약 225일',
    moonCountKo: '위성 없음 (0개)',
    summaryKo: '지구와 크기가 가장 비슷하고, 새벽(샛별)과 저녁에 가장 밝게 빛나는 행성이에요.',
    keyFactsKo: [
      '두꺼운 이산화 탄소 대기가 열을 가두어(온실 효과) 표면 온도가 약 460℃로 가장 뜨거워요.',
      '태양빛을 잘 반사하는 노란 구름층 덕분에 밤하늘에서 달 다음으로 밝게 보입니다.',
      '다른 행성들과 반대 방향(동쪽→서쪽)으로 아주 천천히 자전합니다.'
    ],
    observePointKo: '소용돌이치는 짙은 황금빛 구름 띠가 행성 전체를 감싸고 있는 모습을 살펴보세요!'
  },
  {
    id: 'earth',
    orderFromSun: 3,
    nameKo: '지구',
    nameEn: 'Earth',
    categoryKo: '암석형 행성 (생명이 사는 푸른 행성)',
    relativeDiameterEarth: 1.0,
    distanceAU: 1.0,
    visualRadius: 0.19,
    orbitRadius: 2.62,
    orbitSpeed: 0.25,
    axialTiltDeg: 23.44,
    rotationSpeed: 0.65,
    hasRing: false,
    accentHex: '#38bdf8',
    textureUrl: '/textures/earth-albedo.jpg',
    fallbackColorHex: 0x2b82c9,
    curriculumGradeKo: '초등 5·6학년 · 지구와 달, 계절의 변화',
    rotationPeriodKo: '약 24시간 (1일)',
    revolutionPeriodKo: '약 365.25일 (1년)',
    moonCountKo: '위성 1개 (달)',
    summaryKo: '액체 상태의 물과 산소가 포함된 대기가 있어 다양한 생명체가 살아가는 우리 행성이에요.',
    keyFactsKo: [
      '표면의 약 70%가 푸른 바다로 덮여 있어 우주에서 보면 아름다운 푸른색으로 보입니다.',
      '자전축이 약 23.44° 기울어진 채 공전하기 때문에 봄·여름·가을·겨울 계절 변화가 생겨요.',
      '하루에 한 바퀴(서→동) 자전하여 낮과 밤이 생기고 태양과 별이 움직이는 것처럼 보입니다.'
    ],
    observePointKo: '푸른 바다, 초록 대륙, 하얀 극지방과 자전축이 23.4° 기울어진 모습을 확인해 보세요!'
  },
  {
    id: 'mars',
    orderFromSun: 4,
    nameKo: '화성',
    nameEn: 'Mars',
    categoryKo: '암석형 행성 (붉은 행성)',
    relativeDiameterEarth: 0.53,
    distanceAU: 1.52,
    visualRadius: 0.15,
    orbitRadius: 3.32,
    orbitSpeed: 0.19,
    axialTiltDeg: 25.19,
    rotationSpeed: 0.62,
    hasRing: false,
    accentHex: '#ef4444',
    textureUrl: '/textures/planets/mars.jpg',
    fallbackColorHex: 0xc85232,
    curriculumGradeKo: '초등 5학년 1학기 · 태양계와 별',
    rotationPeriodKo: '약 24시간 37분',
    revolutionPeriodKo: '약 687일',
    moonCountKo: '위성 2개 (포보스, 데이모스)',
    summaryKo: '표면에 산화 철(녹슨 철 성분)이 많아 붉은색을 띠며, 지구처럼 계절 변화가 있는 행성이에요.',
    keyFactsKo: [
      '지름이 지구의 약 절반(0.53배)이며, 양쪽 극지방에는 하얀 얼음과 드라이아이스(극관)가 있어요.',
      '태양계에서 가장 높은 화산(올림푸스산)과 거대한 협곡(마리네리스 협곡)이 있습니다.',
      '과거에 물이 흘렀던 흔적이 발견되어 인류가 탐사 로버를 보내 활발히 연구 중이에요.'
    ],
    observePointKo: '붉은 사막 한가운데 길게 뻗은 거대 협곡과 양극의 하얀 극관을 찾아보세요!'
  },
  {
    id: 'jupiter',
    orderFromSun: 5,
    nameKo: '목성',
    nameEn: 'Jupiter',
    categoryKo: '가스형 행성 (태양계에서 가장 큰 행성)',
    relativeDiameterEarth: 11.2,
    distanceAU: 5.2,
    visualRadius: 0.42,
    orbitRadius: 4.45,
    orbitSpeed: 0.12,
    axialTiltDeg: 3.13,
    rotationSpeed: 1.15,
    hasRing: false,
    accentHex: '#fb923c',
    textureUrl: '/textures/planets/jupiter.jpg',
    fallbackColorHex: 0xd9a066,
    curriculumGradeKo: '초등 5학년 1학기 · 태양계와 별',
    rotationPeriodKo: '약 9시간 55분 (가장 빠름)',
    revolutionPeriodKo: '약 11.9년',
    moonCountKo: '위성 90여 개 (갈릴레이 위성 등)',
    summaryKo: '태양계에서 크기가 가장 큰 거대한 가스 행성으로, 가로 줄무늬와 커다란 붉은 점(대적점)이 유명해요.',
    keyFactsKo: [
      '지름이 지구의 약 11배나 되어, 목성 안에 지구가 1,300개 이상 들어갈 수 있습니다.',
      '단단한 땅 대신 수소와 헬륨 기체로 이루어져 있고, 아주 빠르게 자전해 가로 줄무늬가 뚜렷해요.',
      '남쪽 줄무늬에 있는 거대한 소용돌이(대적점)는 지구보다 큰 초대형 태풍입니다.'
    ],
    observePointKo: '가로로 뻗은 갈색·크림색 줄무늬와 남쪽의 커다란 주황색 소용돌이(대적점)를 확대해 보세요!'
  },
  {
    id: 'saturn',
    orderFromSun: 6,
    nameKo: '토성',
    nameEn: 'Saturn',
    categoryKo: '가스형 행성 (아름다운 고리의 행성)',
    relativeDiameterEarth: 9.45,
    distanceAU: 9.54,
    visualRadius: 0.36,
    orbitRadius: 5.75,
    orbitSpeed: 0.088,
    axialTiltDeg: 26.73,
    rotationSpeed: 1.05,
    hasRing: true,
    ringInnerRatio: 1.32,
    ringOuterRatio: 2.38,
    ringColorHex: 0xe6d2a4,
    accentHex: '#eab308',
    textureUrl: '/textures/planets/saturn.jpg',
    fallbackColorHex: 0xe3c584,
    curriculumGradeKo: '초등 5학년 1학기 · 태양계와 별',
    rotationPeriodKo: '약 10시간 33분',
    revolutionPeriodKo: '약 29.5년',
    moonCountKo: '위성 140여 개 (타이탄 등)',
    summaryKo: '얼음과 암석 조각으로 이루어진 넓고 아름다운 고리를 가진 두 번째로 큰 가스 행성이에요.',
    keyFactsKo: [
      '지름이 지구의 약 9.5배이지만 밀도가 물보다 낮아, 거대한 바다에 띄우면 물에 뜰 만큼 가벼워요.',
      '수많은 얼음 알갱이와 암석 조각들이 토성 적도 둘레를 얇고 넓게 돌며 화려한 고리를 만듭니다.',
      '표면에는 연한 노란빛과 크림색의 부드러운 가로 줄무늬가 보입니다.'
    ],
    observePointKo: '토성 둘레를 감싸는 얇고 넓은 얼음 고리와 고리 사이의 틈(카시니 간극)을 살펴보세요!'
  },
  {
    id: 'uranus',
    orderFromSun: 7,
    nameKo: '천왕성',
    nameEn: 'Uranus',
    categoryKo: '얼음·가스형 행성 (누워서 도는 청록 행성)',
    relativeDiameterEarth: 4.01,
    distanceAU: 19.2,
    visualRadius: 0.25,
    orbitRadius: 6.95,
    orbitSpeed: 0.062,
    axialTiltDeg: 97.77,
    rotationSpeed: -0.78,
    hasRing: true,
    ringInnerRatio: 1.42,
    ringOuterRatio: 1.72,
    ringColorHex: 0x9ee8f5,
    accentHex: '#22d3ee',
    textureUrl: '/textures/planets/uranus.jpg',
    fallbackColorHex: 0x7de2ee,
    curriculumGradeKo: '초등 5학년 1학기 · 태양계와 별',
    rotationPeriodKo: '약 17시간 14분',
    revolutionPeriodKo: '약 84년',
    moonCountKo: '위성 28개',
    summaryKo: '자전축이 거의 옆으로 누운 채(약 98°) 태양 둘레를 굴러가듯 공전하는 청록색 행성이에요.',
    keyFactsKo: [
      '대기 속 메테인 기체가 붉은빛을 흡수하고 청록빛을 반사해 맑은 하늘색(청록색)으로 보입니다.',
      '자전축이 약 98°나 기울어져 있어 공이 옆으로 굴러가듯 자전하며, 세로 방향의 얇은 고리가 있어요.',
      '지름은 지구의 약 4배이며, 태양에서 매우 멀어 표면이 영하 200℃ 이하로 몹시 춥습니다.'
    ],
    observePointKo: '청록빛 구체가 옆으로 누워 있고 얇은 세로 고리가 둘러진 독특한 모습을 관찰해 보세요!'
  },
  {
    id: 'neptune',
    orderFromSun: 8,
    nameKo: '해왕성',
    nameEn: 'Neptune',
    categoryKo: '얼음·가스형 행성 (태양계 가장 바깥 행성)',
    relativeDiameterEarth: 3.88,
    distanceAU: 30.1,
    visualRadius: 0.24,
    orbitRadius: 8.05,
    orbitSpeed: 0.045,
    axialTiltDeg: 28.32,
    rotationSpeed: 0.82,
    hasRing: false,
    accentHex: '#3b82f6',
    textureUrl: '/textures/planets/neptune.jpg',
    fallbackColorHex: 0x2d62d9,
    curriculumGradeKo: '초등 5학년 1학기 · 태양계와 별',
    rotationPeriodKo: '약 16시간 6분',
    revolutionPeriodKo: '약 165년',
    moonCountKo: '위성 16개 (트리톤 등)',
    summaryKo: '태양에서 가장 멀리 떨어져 있는 짙은 파란색 행성으로, 태양계에서 가장 거센 바람이 불어요.',
    keyFactsKo: [
      '태양에서 지구 거리의 약 30배나 떨어져 있어 태양 둘레를 한 바퀴 도는 데 무려 165년이 걸립니다.',
      '천왕성보다 더 짙은 코발트블루 색을 띠며, 시속 2,000km가 넘는 초강력 폭풍과 흰 구름 줄무늬가 있어요.',
      '지름은 지구의 약 3.9배로, 천왕성과 크기가 매우 비슷합니다.'
    ],
    observePointKo: '짙은 코발트 파란색 대기 위의 어두운 폭풍 점(대흑점)과 하얀 구름 줄무늬를 찾아보세요!'
  }
];

export const SOLAR_BODY_BY_ID: Record<SolarBodyId, SolarBodyInfo> = Object.fromEntries(
  SOLAR_SYSTEM_BODIES.map((b) => [b.id, b])
) as Record<SolarBodyId, SolarBodyInfo>;

// ==================== KOREA NIGHT SKY CONSTELLATION CATALOG (37.5°N SEOUL) ====================

export interface StarPoint {
  nameKo?: string;
  ra_hr: number; // Right Ascension 0..24h
  dec_deg: number; // Declination -90..+90°
  mag: number; // Visual magnitude (smaller = brighter)
}

export interface ConstellationDef {
  id: string;
  nameKo: string;
  seasonKo: '연중(북쪽)' | '봄' | '여름' | '가을' | '겨울';
  colorHex: string;
  descKo: string;
  stars: StarPoint[];
  edges: Array<[number, number]>;
}

export const KOREA_CONSTELLATIONS: ConstellationDef[] = [
  {
    id: 'ursa_minor',
    nameKo: '작은곰자리 (북극성)',
    seasonKo: '연중(북쪽)',
    colorHex: '#ffe066',
    descKo: '꼬리 끝의 북극성은 대한민국(북위 37.5°)에서 언제나 정북쪽 하늘 높이 37.5°에 고정되어 있어요.',
    stars: [
      { nameKo: '북극성', ra_hr: 2.53, dec_deg: 89.26, mag: 1.97 },
      { ra_hr: 17.54, dec_deg: 86.59, mag: 4.35 },
      { ra_hr: 16.77, dec_deg: 82.04, mag: 4.21 },
      { ra_hr: 15.73, dec_deg: 77.79, mag: 4.32 },
      { ra_hr: 14.85, dec_deg: 74.16, mag: 2.08 },
      { ra_hr: 15.35, dec_deg: 71.83, mag: 3.05 },
      { ra_hr: 16.29, dec_deg: 75.76, mag: 4.95 }
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 6],
      [6, 3]
    ]
  },
  {
    id: 'big_dipper',
    nameKo: '큰곰자리 (북두칠성)',
    seasonKo: '연중(북쪽)',
    colorHex: '#7dd3fc',
    descKo: '국자 모양의 7개 별! 국자 앞쪽 두 별 거리의 5배를 이으면 북극성을 찾을 수 있어요.',
    stars: [
      { nameKo: '두베', ra_hr: 11.06, dec_deg: 61.75, mag: 1.79 },
      { nameKo: '메라크', ra_hr: 11.03, dec_deg: 56.38, mag: 2.37 },
      { ra_hr: 11.9, dec_deg: 53.69, mag: 2.44 },
      { ra_hr: 12.26, dec_deg: 57.03, mag: 3.31 },
      { ra_hr: 12.9, dec_deg: 55.96, mag: 1.77 },
      { ra_hr: 13.4, dec_deg: 54.93, mag: 2.23 },
      { ra_hr: 13.79, dec_deg: 49.31, mag: 1.86 }
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0],
      [3, 4],
      [4, 5],
      [5, 6]
    ]
  },
  {
    id: 'cassiopeia',
    nameKo: '카시오페이아자리',
    seasonKo: '연중(북쪽)',
    colorHex: '#fda4af',
    descKo: '알파벳 W(또는 M) 모양! 북두칠성의 반대편에서 북극성을 중심으로 반시계 방향으로 돌아요.',
    stars: [
      { ra_hr: 0.15, dec_deg: 59.15, mag: 2.27 },
      { ra_hr: 0.67, dec_deg: 56.54, mag: 2.23 },
      { ra_hr: 0.95, dec_deg: 60.72, mag: 2.47 },
      { ra_hr: 1.43, dec_deg: 60.24, mag: 2.68 },
      { ra_hr: 1.91, dec_deg: 63.67, mag: 3.38 }
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4]
    ]
  },
  {
    id: 'leo',
    nameKo: '사자자리',
    seasonKo: '봄',
    colorHex: '#fcd34d',
    descKo: '봄철 남쪽 하늘의 대표 별자리! 낫(물음표 거꾸로) 모양의 머리와 밝은 별 레굴루스가 있어요.',
    stars: [
      { nameKo: '레굴루스', ra_hr: 10.14, dec_deg: 11.97, mag: 1.35 },
      { ra_hr: 10.12, dec_deg: 16.76, mag: 3.52 },
      { ra_hr: 10.33, dec_deg: 19.84, mag: 2.08 },
      { ra_hr: 10.28, dec_deg: 23.42, mag: 3.44 },
      { ra_hr: 9.88, dec_deg: 26.01, mag: 3.88 },
      { ra_hr: 9.76, dec_deg: 23.77, mag: 2.98 },
      { ra_hr: 11.24, dec_deg: 20.52, mag: 2.56 },
      { ra_hr: 11.24, dec_deg: 15.43, mag: 3.33 },
      { nameKo: '데네볼라', ra_hr: 11.82, dec_deg: 14.57, mag: 2.14 }
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [2, 6],
      [6, 8],
      [8, 7],
      [7, 0],
      [6, 7]
    ]
  },
  {
    id: 'bootes',
    nameKo: '목동자리',
    seasonKo: '봄',
    colorHex: '#fdba74',
    descKo: '봄철 밤하늘에서 가장 밝은 주황색 별 아크투루스(대각성)를 품은 연 모양 별자리예요.',
    stars: [
      { nameKo: '아크투루스', ra_hr: 14.26, dec_deg: 19.18, mag: -0.05 },
      { ra_hr: 14.75, dec_deg: 27.07, mag: 2.37 },
      { ra_hr: 15.03, dec_deg: 40.39, mag: 3.5 },
      { ra_hr: 14.53, dec_deg: 38.31, mag: 3.03 },
      { ra_hr: 14.51, dec_deg: 13.73, mag: 2.68 }
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0],
      [0, 4]
    ]
  },
  {
    id: 'cygnus',
    nameKo: '백조자리',
    seasonKo: '여름',
    colorHex: '#67e8f9',
    descKo: '은하수 위를 날아가는 커다란 십자가 모양! 꼬리별 데네브는 여름철 대삼각형의 한 꼭짓점이에요.',
    stars: [
      { nameKo: '데네브', ra_hr: 20.69, dec_deg: 45.28, mag: 1.25 },
      { ra_hr: 20.37, dec_deg: 40.26, mag: 2.2 },
      { ra_hr: 19.51, dec_deg: 27.96, mag: 3.08 },
      { ra_hr: 19.75, dec_deg: 45.13, mag: 2.87 },
      { ra_hr: 20.77, dec_deg: 33.97, mag: 2.46 }
    ],
    edges: [
      [0, 1],
      [1, 2],
      [3, 1],
      [1, 4]
    ]
  },
  {
    id: 'lyra',
    nameKo: '거문고자리 (직녀성)',
    seasonKo: '여름',
    colorHex: '#a5f3fc',
    descKo: '여름 밤하늘에서 푸르게 반짝이는 직녀성(베가)이 있는 별자리예요.',
    stars: [
      { nameKo: '직녀성(베가)', ra_hr: 18.62, dec_deg: 38.78, mag: 0.03 },
      { ra_hr: 18.74, dec_deg: 37.6, mag: 4.36 },
      { ra_hr: 18.83, dec_deg: 33.36, mag: 3.52 },
      { ra_hr: 18.98, dec_deg: 32.69, mag: 3.24 },
      { ra_hr: 18.91, dec_deg: 36.9, mag: 4.3 }
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 1]
    ]
  },
  {
    id: 'aquila',
    nameKo: '독수리자리 (견우성)',
    seasonKo: '여름',
    colorHex: '#93c5fd',
    descKo: '직녀성과 은하수를 사이에 두고 마주 보는 견우성(알타이르)이 빛나는 여름 별자리예요.',
    stars: [
      { nameKo: '견우성(알타이르)', ra_hr: 19.85, dec_deg: 8.87, mag: 0.77 },
      { ra_hr: 19.77, dec_deg: 10.61, mag: 2.72 },
      { ra_hr: 19.92, dec_deg: 6.41, mag: 3.71 },
      { ra_hr: 19.09, dec_deg: 13.86, mag: 2.99 },
      { ra_hr: 19.42, dec_deg: 3.11, mag: 3.36 }
    ],
    edges: [
      [1, 0],
      [0, 2],
      [3, 0],
      [0, 4]
    ]
  },
  {
    id: 'scorpius',
    nameKo: '전갈자리',
    seasonKo: '여름',
    colorHex: '#fb7185',
    descKo: '여름철 우리나라 남쪽 지평선 위로 S자 꼬리를 펼치며, 붉은 별 안타레스가 심장처럼 빛나요.',
    stars: [
      { ra_hr: 16.01, dec_deg: -19.8, mag: 2.62 },
      { ra_hr: 16.09, dec_deg: -22.62, mag: 2.32 },
      { nameKo: '안타레스', ra_hr: 16.49, dec_deg: -26.43, mag: 0.96 },
      { ra_hr: 16.84, dec_deg: -34.29, mag: 2.29 },
      { ra_hr: 17.2, dec_deg: -43.24, mag: 2.7 },
      { ra_hr: 17.62, dec_deg: -42.99, mag: 1.87 },
      { ra_hr: 17.56, dec_deg: -37.1, mag: 1.63 }
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 6]
    ]
  },
  {
    id: 'pegasus',
    nameKo: '페가수스자리',
    seasonKo: '가을',
    colorHex: '#c4b5fd',
    descKo: '가을철 남쪽 하늘 한가운데 커다란 사각형(가을철 사각형)을 이루는 대표 별자리예요.',
    stars: [
      { nameKo: '마르카브', ra_hr: 23.08, dec_deg: 15.21, mag: 2.49 },
      { ra_hr: 23.06, dec_deg: 28.08, mag: 2.42 },
      { ra_hr: 0.14, dec_deg: 29.09, mag: 2.06 },
      { ra_hr: 0.22, dec_deg: 15.18, mag: 2.83 },
      { ra_hr: 21.74, dec_deg: 9.88, mag: 2.39 }
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0],
      [0, 4]
    ]
  },
  {
    id: 'orion',
    nameKo: '오리온자리',
    seasonKo: '겨울',
    colorHex: '#60a5fa',
    descKo: '겨울철 남쪽 하늘의 주인공! 허리에 나란히 놓인 삼태성(세 별)과 붉은 베텔게우스·푸른 리겔이 돋보여요.',
    stars: [
      { nameKo: '베텔게우스', ra_hr: 5.92, dec_deg: 7.41, mag: 0.42 },
      { ra_hr: 5.42, dec_deg: 6.35, mag: 1.64 },
      { ra_hr: 5.53, dec_deg: -0.3, mag: 2.23 },
      { ra_hr: 5.6, dec_deg: -1.2, mag: 1.7 },
      { ra_hr: 5.68, dec_deg: -1.94, mag: 1.77 },
      { ra_hr: 5.8, dec_deg: -9.67, mag: 2.06 },
      { nameKo: '리겔', ra_hr: 5.24, dec_deg: -8.2, mag: 0.13 }
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 0],
      [2, 6],
      [4, 5],
      [6, 5]
    ]
  },
  {
    id: 'canis_major',
    nameKo: '큰개자리 (시리우스)',
    seasonKo: '겨울',
    colorHex: '#93c5fd',
    descKo: '오리온의 허리 세 별을 왼쪽 아래로 이으면 밤하늘에서 가장 밝은 별 시리우스를 만날 수 있어요.',
    stars: [
      { nameKo: '시리우스', ra_hr: 6.75, dec_deg: -16.72, mag: -1.46 },
      { ra_hr: 6.38, dec_deg: -17.96, mag: 1.98 },
      { ra_hr: 7.14, dec_deg: -26.39, mag: 1.84 },
      { ra_hr: 6.98, dec_deg: -28.97, mag: 1.5 },
      { ra_hr: 7.4, dec_deg: -29.3, mag: 2.45 }
    ],
    edges: [
      [1, 0],
      [0, 2],
      [2, 3],
      [2, 4]
    ]
  },
  {
    id: 'gemini',
    nameKo: '쌍둥이자리',
    seasonKo: '겨울',
    colorHex: '#fde68a',
    descKo: '오리온자리 위쪽에서 나란히 반짝이는 두 형제 별 카스토르와 폴룩스가 특징이에요.',
    stars: [
      { nameKo: '카스토르', ra_hr: 7.58, dec_deg: 31.89, mag: 1.58 },
      { nameKo: '폴룩스', ra_hr: 7.76, dec_deg: 28.03, mag: 1.14 },
      { ra_hr: 6.63, dec_deg: 16.4, mag: 1.93 },
      { ra_hr: 6.38, dec_deg: 22.51, mag: 2.88 }
    ],
    edges: [
      [0, 1],
      [0, 3],
      [1, 2],
      [3, 2]
    ]
  }
];

const DEG = Math.PI / 180;

/**
 * Computes Local Sidereal Time (hours, 0..24) in South Korea (37.5°N, 127°E KST)
 * for a given calendar month (1..12) and KST clock hour (0..24).
 * Example: Jan 21:00 -> LST 5.0h (Orion at South); Jul 21:00 -> LST 17.0h (Scorpius at South).
 */
export function computeKoreaLstHours(month: number, kstHour: number): number {
  const raw = 12 + (month - 3) * 2 + (kstHour - 24);
  return ((raw % 24) + 24) % 24;
}

/**
 * Exact spherical astronomy conversion from Equatorial (RA, Dec) to Horizon (Altitude, Azimuth)
 * for an observer in South Korea (default Seoul lat = 37.5°N).
 * Azimuth convention: 0° = North, 90° = East, 180° = South, 270° = West.
 */
export function equatorialToKoreaAltAz(
  ra_hr: number,
  dec_deg: number,
  month: number,
  kstHour: number,
  lat_deg = 37.5
): { alt_deg: number; az_deg: number } {
  const lst_hr = computeKoreaLstHours(month, kstHour);
  const ha_deg = (lst_hr - ra_hr) * 15;
  const ha = ha_deg * DEG;
  const dec = dec_deg * DEG;
  const lat = lat_deg * DEG;

  const sinAlt = Math.sin(dec) * Math.sin(lat) + Math.cos(dec) * Math.cos(lat) * Math.cos(ha);
  const alt = Math.asin(Math.max(-1, Math.min(1, sinAlt)));

  const y = -Math.cos(dec) * Math.sin(ha);
  const x = Math.sin(dec) * Math.cos(lat) - Math.cos(dec) * Math.sin(lat) * Math.cos(ha);
  const az_deg = ((Math.atan2(y, x) / DEG) % 360 + 360) % 360;

  return { alt_deg: alt / DEG, az_deg };
}

export function getVisibleKoreaConstellations(
  month: number,
  kstHour: number,
  lat_deg = 37.5
): Array<{ def: ConstellationDef; centerAlt_deg: number; centerAz_deg: number; directionKo: string }> {
  const out: Array<{ def: ConstellationDef; centerAlt_deg: number; centerAz_deg: number; directionKo: string }> = [];
  for (const def of KOREA_CONSTELLATIONS) {
    let sumAlt = 0;
    let sumSinAz = 0;
    let sumCosAz = 0;
    for (const s of def.stars) {
      const { alt_deg, az_deg } = equatorialToKoreaAltAz(s.ra_hr, s.dec_deg, month, kstHour, lat_deg);
      sumAlt += alt_deg;
      sumSinAz += Math.sin(az_deg * DEG);
      sumCosAz += Math.cos(az_deg * DEG);
    }
    const avgAlt = sumAlt / def.stars.length;
    const avgAz = ((Math.atan2(sumSinAz, sumCosAz) / DEG) % 360 + 360) % 360;
    if (avgAlt > 6) {
      const dir =
        avgAz >= 337.5 || avgAz < 22.5
          ? '북쪽'
          : avgAz < 67.5
          ? '북동쪽'
          : avgAz < 112.5
          ? '동쪽'
          : avgAz < 157.5
          ? '남동쪽'
          : avgAz < 202.5
          ? '남쪽'
          : avgAz < 247.5
          ? '남서쪽'
          : avgAz < 292.5
          ? '서쪽'
          : '북서쪽';
      out.push({ def, centerAlt_deg: avgAlt, centerAz_deg: avgAz, directionKo: dir });
    }
  }
  return out.sort((a, b) => b.centerAlt_deg - a.centerAlt_deg);
}
