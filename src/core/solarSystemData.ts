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

// ==================== FAMOUS SOLAR SYSTEM MOONS CATALOG (9 ICONIC MOONS) ====================

export type SolarMoonId =
  | 'moon'
  | 'phobos'
  | 'io'
  | 'europa'
  | 'ganymede'
  | 'callisto'
  | 'titan'
  | 'enceladus'
  | 'triton';

export interface SolarMoonInfo {
  id: SolarMoonId;
  parentId: SolarBodyId;
  parentNameKo: string;
  nameKo: string;
  nameEn: string;
  categoryKo: string;
  relativeDiameterEarth: number;
  orbitPeriodDays: number;
  orbitPeriodKo: string;
  visualRadius: number;
  orbitRadius: number;
  orbitSpeed: number; // rad/s at 1x speed (negative = retrograde!)
  orbitInclinationDeg: number;
  accentHex: string;
  textureUrl: string;
  fallbackColorHex: number;
  curriculumGradeKo: string;
  summaryKo: string;
  keyFactsKo: string[];
  observePointKo: string;
}

export const SOLAR_MOONS: SolarMoonInfo[] = [
  {
    id: 'moon',
    parentId: 'earth',
    parentNameKo: '지구',
    nameKo: '달',
    nameEn: 'Moon',
    categoryKo: '지구의 유일한 자연 위성',
    relativeDiameterEarth: 0.27,
    orbitPeriodDays: 27.3,
    orbitPeriodKo: '약 27.3일 (모양 주기 약 29.5일)',
    visualRadius: 0.056,
    orbitRadius: 0.44,
    orbitSpeed: 1.05,
    orbitInclinationDeg: 5.1,
    accentHex: '#e2e8f0',
    textureUrl: '/textures/moon-surface.jpg',
    fallbackColorHex: 0xcbd5e1,
    curriculumGradeKo: '초등 4·6학년 · 지구와 달의 운동',
    summaryKo: '지구 둘레를 돌며 스스로 빛을 내지 않고 태양빛을 반사해 초승달·보름달 등 여러 모양으로 보이는 위성이에요.',
    keyFactsKo: [
      '지름은 지구의 약 1/4(0.27배)이며, 물과 공기가 없어 수많은 운석 구덩이(크레이터)가 그대로 남아 있어요.',
      '지구 주위를 서쪽에서 동쪽으로 공전하며, 밀물과 썰물(조석 현상)을 일으킵니다.',
      '인류가 직접 발을 디딘(아폴로 계획) 유일한 우주 천체입니다.'
    ],
    observePointKo: '밝은 고지대와 어두운 현무암 지대(달의 바다), 크고 작은 운석 구덩이를 가까이 살펴보세요!'
  },
  {
    id: 'phobos',
    parentId: 'mars',
    parentNameKo: '화성',
    nameKo: '포보스',
    nameEn: 'Phobos',
    categoryKo: '화성의 안쪽 위성 (초고속 공전)',
    relativeDiameterEarth: 0.002,
    orbitPeriodDays: 0.32,
    orbitPeriodKo: '약 7시간 39분 (하루에 3번 공전)',
    visualRadius: 0.044,
    orbitRadius: 0.36,
    orbitSpeed: 2.15,
    orbitInclinationDeg: 1.1,
    accentHex: '#a8a29e',
    textureUrl: '/textures/planets/moons/phobos.jpg',
    fallbackColorHex: 0x78716c,
    curriculumGradeKo: '초등 5학년 심화 · 화성의 위성',
    summaryKo: '화성 아주 가까이에서 화성이 자전하는 것보다 더 빠르게 도는 작고 울퉁불퉁한 암석 위성이에요.',
    keyFactsKo: [
      '화성의 자전보다 빠르게 공전하기 때문에 화성 하늘에서는 서쪽에서 떠서 동쪽으로 지는 신기한 현상이 나타나요.',
      '표면에 지름 약 9km나 되는 거대한 스티크니 운석 구덩이와 나란한 홈 줄무늬가 있습니다.',
      '크기가 작아(지름 약 22km) 중력이 약해서 완벽한 공 모양이 되지 못했어요.'
    ],
    observePointKo: '어두운 회갈색 표면 위의 거대한 운석 구덩이와 길게 파인 홈 자국을 찾아보세요!'
  },
  {
    id: 'io',
    parentId: 'jupiter',
    parentNameKo: '목성',
    nameKo: '이오',
    nameEn: 'Io',
    categoryKo: '목성 갈릴레이 위성 · 화산의 세계',
    relativeDiameterEarth: 0.29,
    orbitPeriodDays: 1.77,
    orbitPeriodKo: '약 1.8일',
    visualRadius: 0.064,
    orbitRadius: 0.66,
    orbitSpeed: 1.75,
    orbitInclinationDeg: 0.5,
    accentHex: '#facc15',
    textureUrl: '/textures/planets/moons/io.jpg',
    fallbackColorHex: 0xfacc15,
    curriculumGradeKo: '초등 5학년 심화 · 목성의 갈릴레이 위성',
    summaryKo: '태양계에서 화산 활동이 가장 활발해 노란 유황과 붉은 용암이 끊임없이 뿜어져 나오는 위성이에요.',
    keyFactsKo: [
      '갈릴레이가 1610년 망원경으로 처음 발견한 목성의 4대 위성 중 가장 안쪽에 있어요.',
      '거대한 목성의 강한 중력에 끌리고 눌리면서 내부가 뜨거워져 400개 이상의 활화산이 활동합니다.',
      '유황 성분 때문에 노란색·주황색·흰색이 섞인 피자 같은 알록달록한 표면이 특징이에요.'
    ],
    observePointKo: '노란 유황 평원 곳곳에 점처럼 찍힌 어두운 화산 분화구와 주황빛 화산재를 살펴보세요!'
  },
  {
    id: 'europa',
    parentId: 'jupiter',
    parentNameKo: '목성',
    nameKo: '유로파',
    nameEn: 'Europa',
    categoryKo: '목성 갈릴레이 위성 · 얼음 바다 세계',
    relativeDiameterEarth: 0.25,
    orbitPeriodDays: 3.55,
    orbitPeriodKo: '약 3.6일',
    visualRadius: 0.060,
    orbitRadius: 0.84,
    orbitSpeed: 1.32,
    orbitInclinationDeg: 0.8,
    accentHex: '#e0f2fe',
    textureUrl: '/textures/planets/moons/europa.jpg',
    fallbackColorHex: 0xe2e8f0,
    curriculumGradeKo: '초등 5학년 심화 · 목성의 갈릴레이 위성',
    summaryKo: '두꺼운 얼음 껍질 아래에 지구보다 많은 액체 바다가 숨어 있을 것으로 기대되는 매끈한 얼음 위성이에요.',
    keyFactsKo: [
      '운석 구덩이가 거의 없고, 대신 붉은빛 갈색의 길고 가는 얼음 균열 무늬가 온 표면을 감싸고 있어요.',
      '두꺼운 얼음 아래에 액체 상태의 소금물 바다가 존재할 가능성이 커서 생명체 탐사 1순위 천체로 꼽힙니다.',
      '크기는 지구의 달보다 약간 작지만(약 0.9배) 얼음 표면이 빛을 잘 반사해 매우 밝아요.'
    ],
    observePointKo: '하얀 얼음 표면 위로 거미줄처럼 길게 교차하는 적갈색 균열 선을 확대해 보세요!'
  },
  {
    id: 'ganymede',
    parentId: 'jupiter',
    parentNameKo: '목성',
    nameKo: '가니메데',
    nameEn: 'Ganymede',
    categoryKo: '목성 갈릴레이 위성 · 태양계 최대 위성',
    relativeDiameterEarth: 0.41,
    orbitPeriodDays: 7.15,
    orbitPeriodKo: '약 7.2일',
    visualRadius: 0.082,
    orbitRadius: 1.05,
    orbitSpeed: 0.95,
    orbitInclinationDeg: 0.6,
    accentHex: '#cbd5e1',
    textureUrl: '/textures/planets/moons/ganymede.jpg',
    fallbackColorHex: 0x94a3b8,
    curriculumGradeKo: '초등 5학년 심화 · 태양계에서 가장 큰 위성',
    summaryKo: '태양계의 모든 위성 가운데 가장 크며, 심지어 행성인 수성보다도 지름이 더 큰 초대형 위성이에요.',
    keyFactsKo: [
      '지름이 약 5,268km로 수성(4,879km)보다 크고, 지구의 달보다 1.5배 이상 큽니다.',
      '태양계 위성 중 유일하게 스스로 자기장을 만들어 내며, 어두운 고대 지형과 밝은 홈 지형이 어우러져 있어요.',
      '갈릴레이 4대 위성 중 세 번째로 목성 주위를 공전합니다.'
    ],
    observePointKo: '어두운 갈회색 고대 평원과 밝은 회백색 줄무늬 지형이 뚜렷하게 대비되는 모습을 관찰해 보세요!'
  },
  {
    id: 'callisto',
    parentId: 'jupiter',
    parentNameKo: '목성',
    nameKo: '칼리스토',
    nameEn: 'Callisto',
    categoryKo: '목성 갈릴레이 위성 · 고대 크레이터 세계',
    relativeDiameterEarth: 0.38,
    orbitPeriodDays: 16.69,
    orbitPeriodKo: '약 16.7일',
    visualRadius: 0.074,
    orbitRadius: 1.28,
    orbitSpeed: 0.66,
    orbitInclinationDeg: 0.9,
    accentHex: '#94a3b8',
    textureUrl: '/textures/planets/moons/callisto.jpg',
    fallbackColorHex: 0x64748b,
    curriculumGradeKo: '초등 5학년 심화 · 목성의 갈릴레이 위성',
    summaryKo: '태양계에서 가장 오래되고 운석 구덩이가 빽빽하게 남아 있는 어두운 얼음·암석 위성이에요.',
    keyFactsKo: [
      '갈릴레이 4대 위성 중 목성에서 가장 멀리 떨어져 공전하며, 크기는 수성과 거의 같습니다.',
      '약 40억 년 동안 지질 변화가 거의 없어 운석 충돌 때 파인 밝은 얼음 구덩이들이 별처럼 반짝여요.',
      '목성의 방사선이 약한 곳에 있어 미래 우주 기지 후보지로도 연구되고 있습니다.'
    ],
    observePointKo: '어두운 밤하늘에 별을 뿌린 듯 하얗게 반짝이는 수많은 운석 구덩이를 찾아보세요!'
  },
  {
    id: 'enceladus',
    parentId: 'saturn',
    parentNameKo: '토성',
    nameKo: '엔셀라두스',
    nameEn: 'Enceladus',
    categoryKo: '토성의 얼음 위성 · 물기둥 간헐천',
    relativeDiameterEarth: 0.04,
    orbitPeriodDays: 1.37,
    orbitPeriodKo: '약 1.4일',
    visualRadius: 0.052,
    orbitRadius: 1.02,
    orbitSpeed: 1.52,
    orbitInclinationDeg: 1.5,
    accentHex: '#7dd3fc',
    textureUrl: '/textures/planets/moons/enceladus.jpg',
    fallbackColorHex: 0xf1f5f9,
    curriculumGradeKo: '초등 5학년 심화 · 토성의 위성',
    summaryKo: '눈처럼 하얀 얼음 표면에서 우주로 거대한 물기둥을 뿜어내 토성의 바깥 고리를 만드는 위성이에요.',
    keyFactsKo: [
      '표면이 깨끗한 얼음으로 덮여 있어 태양빛을 거의 100% 가까이 반사하는 태양계에서 가장 눈부신 위성이에요.',
      '남극의 푸른 줄무늬(호랑이 줄무늬) 틈에서 지하 바다의 물과 얼음 알갱이가 우주 공간으로 분출됩니다.',
      '이 얼음 알갱이들이 토성 주위에 퍼져 토성의 E 고리를 만들어 내요.'
    ],
    observePointKo: '눈부신 하얀 얼음 구체 표면의 푸른빛 균열 줄무늬를 확대해 관찰해 보세요!'
  },
  {
    id: 'titan',
    parentId: 'saturn',
    parentNameKo: '토성',
    nameKo: '타이탄',
    nameEn: 'Titan',
    categoryKo: '토성 최대 위성 · 두꺼운 대기층',
    relativeDiameterEarth: 0.40,
    orbitPeriodDays: 15.95,
    orbitPeriodKo: '약 16일',
    visualRadius: 0.084,
    orbitRadius: 1.34,
    orbitSpeed: 0.72,
    orbitInclinationDeg: 1.2,
    accentHex: '#f59e0b',
    textureUrl: '/textures/planets/moons/titan.jpg',
    fallbackColorHex: 0xd99b38,
    curriculumGradeKo: '초등 5학년 심화 · 대기를 가진 위성',
    summaryKo: '태양계 위성 중 유일하게 짙은 주황색 대기층과 구름, 액체 메테인 호수가 존재하는 신비로운 위성이에요.',
    keyFactsKo: [
      '가니메데 다음으로 태양계에서 두 번째로 큰 위성이며, 행성인 수성보다도 큽니다.',
      '지구처럼 질소가 주성분인 두꺼운 대기를 가지고 있어 주황빛 안개가 표면을 감싸고 있어요.',
      '너무 추워(-180℃) 물 대신 액체 메테인이 비로 내리고 강과 호수를 이룹니다.'
    ],
    observePointKo: '황금빛·주황빛의 매끄럽고 두꺼운 안개 대기가 위성 전체를 감싸는 모습을 살펴보세요!'
  },
  {
    id: 'triton',
    parentId: 'neptune',
    parentNameKo: '해왕성',
    nameKo: '트리톤',
    nameEn: 'Triton',
    categoryKo: '해왕성 최대 위성 · 거꾸로 도는 역행 위성',
    relativeDiameterEarth: 0.21,
    orbitPeriodDays: -5.88,
    orbitPeriodKo: '약 5.9일 (역방향 공전!)',
    visualRadius: 0.064,
    orbitRadius: 0.62,
    orbitSpeed: -1.18, // Negative = retrograde revolution!
    orbitInclinationDeg: 18,
    accentHex: '#f9a8d4',
    textureUrl: '/textures/planets/moons/triton.jpg',
    fallbackColorHex: 0xe7c6d4,
    curriculumGradeKo: '초등 5학년 심화 · 해왕성의 역행 위성',
    summaryKo: '해왕성의 자전 방향과 반대로 거꾸로 공전하며, 질소 얼음 화산이 뿜어져 나오는 차가운 분홍빛 위성이에요.',
    keyFactsKo: [
      '큰 위성 중 유일하게 행성의 자전과 반대 방향(역행)으로 돌아, 원래 바깥 우주에서 붙잡힌 천체로 추정돼요.',
      '표면 온도가 약 -235℃로 매우 낮아 질소와 메테인이 하얀 분홍빛 얼음으로 얼어붙어 있습니다.',
      '멜론 껍질처럼 울퉁불퉁한 지형(캔털루프 지형)과 검은 질소 얼음 분출 흔적이 특징이에요.'
    ],
    observePointKo: '공전 시뮬레이션을 켜고 트리톤이 다른 위성들과 반대 방향으로 도는 모습을 확인해 보세요!'
  }
];

export const SOLAR_MOON_BY_ID: Record<SolarMoonId, SolarMoonInfo> = Object.fromEntries(
  SOLAR_MOONS.map((m) => [m.id, m])
) as Record<SolarMoonId, SolarMoonInfo>;

export function getMoonsForPlanet(planetId: SolarBodyId): SolarMoonInfo[] {
  return SOLAR_MOONS.filter((m) => m.parentId === planetId);
}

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
  },
  // === 중·고등 과학과 교육과정 확장 별자리 (황도 12궁 · 북쪽 주극성 · 겨울/봄/여름/가을 핵심 별자리) ===
  {
    id: 'cepheus',
    nameKo: '세페우스자리',
    seasonKo: '연중(북쪽)',
    colorHex: '#a5b4fc',
    descKo: '오각형 집 모양의 북쪽 주극성! 카시오페이아 옆에서 북극성을 중심으로 연중 회전해요. (고등 지구과학: 세페이드 변광성 δ Cep)',
    stars: [
      { nameKo: '알데라민', ra_hr: 21.31, dec_deg: 62.58, mag: 2.45 },
      { ra_hr: 21.48, dec_deg: 70.56, mag: 3.23 },
      { ra_hr: 23.66, dec_deg: 77.63, mag: 3.21 },
      { nameKo: '델타 세페이', ra_hr: 22.49, dec_deg: 58.42, mag: 4.07 },
      { ra_hr: 22.18, dec_deg: 58.2, mag: 3.35 }
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 0],
      [1, 4]
    ]
  },
  {
    id: 'draco',
    nameKo: '용자리',
    seasonKo: '연중(북쪽)',
    colorHex: '#86efac',
    descKo: '작은곰자리와 큰곰자리 사이를 길게 감싸며 도는 북쪽 하늘의 용! 별 투반은 고대 이집트 시대의 북극성이었어요.',
    stars: [
      { nameKo: '엘타닌', ra_hr: 17.94, dec_deg: 51.49, mag: 2.24 },
      { ra_hr: 17.51, dec_deg: 52.3, mag: 2.79 },
      { ra_hr: 17.89, dec_deg: 56.87, mag: 3.75 },
      { ra_hr: 17.15, dec_deg: 65.71, mag: 3.17 },
      { ra_hr: 16.4, dec_deg: 61.51, mag: 2.73 },
      { nameKo: '투반', ra_hr: 14.07, dec_deg: 64.38, mag: 3.67 },
      { ra_hr: 11.52, dec_deg: 69.33, mag: 3.85 }
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 0],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 6]
    ]
  },
  {
    id: 'virgo',
    nameKo: '처녀자리 (스피카)',
    seasonKo: '봄',
    colorHex: '#bae6fd',
    descKo: '황도 12궁 중 하나! 청백색 1등성 스피카는 사자자리 데네볼라·목동자리 아크투루스와 봄철 대삼각형을 이뤄요.',
    stars: [
      { nameKo: '스피카', ra_hr: 13.42, dec_deg: -11.16, mag: 0.97 },
      { ra_hr: 12.69, dec_deg: -1.45, mag: 2.74 },
      { ra_hr: 13.04, dec_deg: 10.96, mag: 2.83 },
      { ra_hr: 12.93, dec_deg: 3.4, mag: 3.38 },
      { ra_hr: 13.58, dec_deg: -0.6, mag: 3.38 },
      { ra_hr: 14.27, dec_deg: -10.27, mag: 4.08 }
    ],
    edges: [
      [0, 1],
      [1, 3],
      [3, 2],
      [3, 4],
      [4, 0],
      [0, 5]
    ]
  },
  {
    id: 'corona_borealis',
    nameKo: '북쪽왕관자리',
    seasonKo: '봄',
    colorHex: '#fde047',
    descKo: '목동자리 옆에서 반원 모양 보석 왕관처럼 빛나는 우아한 봄철 별자리예요.',
    stars: [
      { ra_hr: 15.46, dec_deg: 29.1, mag: 3.68 },
      { nameKo: '알페카', ra_hr: 15.58, dec_deg: 26.71, mag: 2.22 },
      { ra_hr: 15.71, dec_deg: 26.3, mag: 3.84 },
      { ra_hr: 15.83, dec_deg: 26.07, mag: 4.59 },
      { ra_hr: 15.96, dec_deg: 26.88, mag: 4.14 }
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4]
    ]
  },
  {
    id: 'libra',
    nameKo: '천칭자리',
    seasonKo: '봄',
    colorHex: '#a7f3d0',
    descKo: '처녀자리와 전갈자리 사이의 황도 12궁 별자리로, 옛날 추분점이 위치했던 저울 모양 별자리예요.',
    stars: [
      { nameKo: '주벤에샤말리', ra_hr: 15.28, dec_deg: -9.38, mag: 2.61 },
      { nameKo: '주벤엘게누비', ra_hr: 14.85, dec_deg: -16.04, mag: 2.75 },
      { ra_hr: 15.07, dec_deg: -25.28, mag: 3.29 },
      { ra_hr: 15.59, dec_deg: -14.79, mag: 3.91 }
    ],
    edges: [
      [0, 1],
      [1, 2],
      [0, 3],
      [3, 2]
    ]
  },
  {
    id: 'sagittarius',
    nameKo: '궁수자리 (은하수 중심)',
    seasonKo: '여름',
    colorHex: '#f472b6',
    descKo: '황도 12궁 별자리이자 우리 은하 중심 방향! 주전자(남두육성) 모양 위로 가장 진한 은하수가 솟아올라요.',
    stars: [
      { nameKo: '카우스 아우스트랄리스', ra_hr: 18.4, dec_deg: -34.38, mag: 1.85 },
      { ra_hr: 18.35, dec_deg: -29.83, mag: 2.7 },
      { ra_hr: 18.47, dec_deg: -25.42, mag: 2.81 },
      { nameKo: '눈키', ra_hr: 18.92, dec_deg: -26.3, mag: 2.05 },
      { ra_hr: 19.04, dec_deg: -29.88, mag: 2.6 },
      { ra_hr: 18.76, dec_deg: -26.99, mag: 3.17 }
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 5],
      [5, 3],
      [3, 4],
      [4, 0],
      [1, 5]
    ]
  },
  {
    id: 'andromeda',
    nameKo: '안드로메다자리 (M31 은하)',
    seasonKo: '가을',
    colorHex: '#e879f9',
    descKo: '페가수스 사각형에서 뻗어 나간 가을 별자리! 중·고등 지구과학의 대표 외부 은하인 안드로메다 은하(M31)가 있어요.',
    stars: [
      { nameKo: '알페라츠', ra_hr: 0.14, dec_deg: 29.09, mag: 2.06 },
      { ra_hr: 0.66, dec_deg: 30.86, mag: 3.27 },
      { nameKo: '미라크', ra_hr: 1.16, dec_deg: 35.62, mag: 2.07 },
      { nameKo: '알마크', ra_hr: 2.06, dec_deg: 42.33, mag: 2.1 },
      { nameKo: 'M31 은하 방향', ra_hr: 0.71, dec_deg: 41.27, mag: 3.44 }
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [2, 4]
    ]
  },
  {
    id: 'aquarius',
    nameKo: '물병자리',
    seasonKo: '가을',
    colorHex: '#67e8f9',
    descKo: '가을철 남쪽 하늘을 흐르는 황도 12궁 별자리로, 물병에서 물이 쏟아지는 Y자(물항아리) 모양이 특징이에요.',
    stars: [
      { nameKo: '사달멜리크', ra_hr: 22.1, dec_deg: -0.32, mag: 2.95 },
      { nameKo: '사달수드', ra_hr: 21.53, dec_deg: -5.57, mag: 2.9 },
      { ra_hr: 22.36, dec_deg: -1.39, mag: 3.84 },
      { ra_hr: 22.48, dec_deg: -0.02, mag: 3.65 },
      { ra_hr: 22.91, dec_deg: -15.82, mag: 3.27 }
    ],
    edges: [
      [1, 0],
      [0, 2],
      [2, 3],
      [2, 4]
    ]
  },
  {
    id: 'pisces',
    nameKo: '물고기자리 (춘분점)',
    seasonKo: '가을',
    colorHex: '#93c5fd',
    descKo: '현재 태양의 춘분점(적경 0h)이 위치한 황도 12궁 별자리! 페가수스 사각형 아래에 V자 끈으로 이어진 두 물고기 모양이에요.',
    stars: [
      { nameKo: '알레샤', ra_hr: 2.03, dec_deg: 2.76, mag: 3.82 },
      { ra_hr: 1.52, dec_deg: 15.35, mag: 3.62 },
      { ra_hr: 0.82, dec_deg: 7.58, mag: 4.27 },
      { ra_hr: 23.66, dec_deg: 5.63, mag: 4.13 },
      { ra_hr: 23.29, dec_deg: 3.28, mag: 3.7 }
    ],
    edges: [
      [1, 0],
      [0, 2],
      [2, 3],
      [3, 4]
    ]
  },
  {
    id: 'aries',
    nameKo: '양자리',
    seasonKo: '가을',
    colorHex: '#fed7aa',
    descKo: '황도 12궁의 첫 번째 별자리로, 하말·셰라탄·메사르팀 세 별이 완만한 곡선을 그려요.',
    stars: [
      { nameKo: '하말', ra_hr: 2.12, dec_deg: 23.46, mag: 2.01 },
      { nameKo: '셰라탄', ra_hr: 1.91, dec_deg: 20.81, mag: 2.64 },
      { ra_hr: 1.89, dec_deg: 19.29, mag: 3.88 },
      { ra_hr: 2.83, dec_deg: 27.26, mag: 3.63 }
    ],
    edges: [
      [2, 1],
      [1, 0],
      [0, 3]
    ]
  },
  {
    id: 'taurus',
    nameKo: '황소자리 (플레이아데스)',
    seasonKo: '겨울',
    colorHex: '#fca5a5',
    descKo: '황도 12궁 별자리! 붉은 거성 알데바란이 속한 V자 히아데스 성단과 좀생이별(플레이아데스 산개성단 M45)이 유명해요.',
    stars: [
      { nameKo: '알데바란', ra_hr: 4.6, dec_deg: 16.51, mag: 0.87 },
      { ra_hr: 4.48, dec_deg: 19.18, mag: 3.53 },
      { ra_hr: 4.33, dec_deg: 15.63, mag: 3.65 },
      { nameKo: '엘나스', ra_hr: 5.44, dec_deg: 28.61, mag: 1.65 },
      { ra_hr: 5.63, dec_deg: 21.14, mag: 2.97 },
      { nameKo: '플레이아데스(M45)', ra_hr: 3.79, dec_deg: 24.11, mag: 1.6 }
    ],
    edges: [
      [3, 1],
      [1, 2],
      [2, 0],
      [0, 4],
      [2, 5]
    ]
  },
  {
    id: 'canis_minor',
    nameKo: '작은개자리 (프로키온)',
    seasonKo: '겨울',
    colorHex: '#fef08a',
    descKo: '1등성 프로키온은 오리온자리 베텔게우스, 큰개자리 시리우스와 함께 겨울철 대삼각형을 이루어요!',
    stars: [
      { nameKo: '프로키온', ra_hr: 7.66, dec_deg: 5.22, mag: 0.34 },
      { nameKo: '고메이사', ra_hr: 7.45, dec_deg: 8.29, mag: 2.89 }
    ],
    edges: [[0, 1]]
  },
  {
    id: 'auriga',
    nameKo: '마차부자리 (카펠라)',
    seasonKo: '겨울',
    colorHex: '#fde68a',
    descKo: '겨울철 천정 부근에 빛나는 5각형 별자리! 태양과 같은 분광형(G형)의 밝은 노란 별 카펠라가 겨울철 대육각형을 완성해요.',
    stars: [
      { nameKo: '카펠라', ra_hr: 5.28, dec_deg: 46.0, mag: 0.08 },
      { nameKo: '멘칼리난', ra_hr: 5.99, dec_deg: 44.95, mag: 1.9 },
      { ra_hr: 5.99, dec_deg: 37.21, mag: 2.62 },
      { ra_hr: 5.44, dec_deg: 28.61, mag: 1.65 },
      { ra_hr: 4.95, dec_deg: 33.17, mag: 2.69 }
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 0]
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
