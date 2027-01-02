import type { IndicatorColorResult, Phase, SpeciesEntry } from './types.ts';

/**
 * Teacher-side chemical equation registry (verbatim from Science_Labs_v2/chemistry.mjs).
 * Stoichiometry balance does NOT imply spontaneity, kinetics, or conversion!
 * Only C01 is promoted to an idealized open-system quantitative reaction model.
 * C02-C16 remain reference or equilibrium candidates — NO unverified auto-reactions allowed.
 */
export type EquationMode = 'open-demo' | 'reference' | 'equilibrium';

export interface ChemicalRule {
  id: string;
  mode: EquationMode;
  reactants: Record<string, number>;
  products: Record<string, number>;
  descriptionKo: string;
}

export const CHEMICAL_RULES: ChemicalRule[] = [
  { id: 'C01', mode: 'open-demo', reactants: { C2H4O2: 1, NaHCO3: 1 }, products: { C2H3O2Na: 1, H2O: 1, CO2: 1 }, descriptionKo: '아세트산과 탄산수소 나트륨, 기체 방출' },
  { id: 'C02', mode: 'reference', reactants: { C2H4O2: 2, CaCO3: 1 }, products: { CaC4H6O4: 1, H2O: 1, CO2: 1 }, descriptionKo: '아세트산과 탄산 칼슘' },
  { id: 'C03', mode: 'reference', reactants: { 'H3O^+': 1, 'OH^-': 1 }, products: { H2O: 2 }, descriptionKo: '중화의 알짜 이온식' },
  { id: 'C04', mode: 'equilibrium', reactants: { 'Ca^2+': 1, 'CO3^2-': 1 }, products: { CaCO3: 1 }, descriptionKo: '탄산 칼슘 침전, 이온 활동도곱과 용해도곱 비교 필요' },
  { id: 'C05', mode: 'equilibrium', reactants: { CO2: 1, H2O: 1 }, products: { H2CO3: 1 }, descriptionKo: '용존 이산화탄소 수화' },
  { id: 'C06', mode: 'equilibrium', reactants: { H2CO3: 1, H2O: 1 }, products: { 'H3O^+': 1, 'HCO3^-': 1 }, descriptionKo: '탄산의 첫 해리' },
  { id: 'C07', mode: 'equilibrium', reactants: { 'HCO3^-': 1, H2O: 1 }, products: { 'H3O^+': 1, 'CO3^2-': 1 }, descriptionKo: '탄산수소 이온 해리' },
  { id: 'C08', mode: 'equilibrium', reactants: { C2H4O2: 1, H2O: 1 }, products: { 'C2H3O2^-': 1, 'H3O^+': 1 }, descriptionKo: '아세트산 해리' },
  { id: 'C09', mode: 'equilibrium', reactants: { NaCl: 1 }, products: { 'Na^+': 1, 'Cl^-': 1 }, descriptionKo: '고체 염화 나트륨의 용해와 석출' },
  { id: 'C10', mode: 'equilibrium', reactants: { H2O: 2 }, products: { 'H3O^+': 1, 'OH^-': 1 }, descriptionKo: '물의 자동 이온화' },
  { id: 'C11', mode: 'reference', reactants: { CaCO3: 1, CO2: 1, H2O: 1 }, products: { 'Ca^2+': 1, 'HCO3^-': 2 }, descriptionKo: '탄산염 암석의 용해 모형' },
  { id: 'C12', mode: 'reference', reactants: { Fe: 4, O2: 3 }, products: { Fe2O3: 2 }, descriptionKo: '산화 철(III) 생성 단순식, 실제 녹의 조성은 다양함' },
  { id: 'C13', mode: 'reference', reactants: { CO2: 6, H2O: 6 }, products: { C6H12O6: 1, O2: 6 }, descriptionKo: '광합성 총괄 모형, 빛 필요' },
  { id: 'C14', mode: 'reference', reactants: { C6H12O6: 1, O2: 6 }, products: { CO2: 6, H2O: 6 }, descriptionKo: '산소 호흡 총괄 모형' },
  { id: 'C15', mode: 'reference', reactants: { C12H22O11: 1, H2O: 1 }, products: { C6H12O6: 2 }, descriptionKo: '자당 가수 분해, 같은 분자식의 포도당과 과당이 각각 하나' },
  { id: 'C16', mode: 'reference', reactants: { C25H52: 1, O2: 38 }, products: { CO2: 25, H2O: 26 }, descriptionKo: '양초 성분 중 한 알케인의 완전 연소 예시. 재생 전용' }
];

function formulaAtomChargeSignature(side: Record<string, number>): string {
  const sum: Record<string, number> = { charge: 0 };
  for (const [key, n] of Object.entries(side)) {
    const [formula, q] = key.split('^');
    if (q) {
      const sign = q.endsWith('-') ? -1 : 1;
      const mag = Number(q.slice(0, -1) || 1);
      sum.charge += n * sign * mag;
    }
    const tokens = [...formula.matchAll(/([A-Z][a-z]?)([0-9]*)/g)];
    if (tokens.map((t) => t[0]).join('') !== formula || !Number.isInteger(n) || n <= 0) {
      throw new Error(`Invalid formula or coefficient: ${key}`);
    }
    for (const [, atom, countStr] of tokens) {
      sum[atom] = (sum[atom] || 0) + n * Number(countStr || 1);
    }
  }
  return JSON.stringify(Object.entries(sum).sort(([a], [b]) => a.localeCompare(b)));
}

export function verifyAllEquationsBalanced(): number {
  for (const rule of CHEMICAL_RULES) {
    if (formulaAtomChargeSignature(rule.reactants) !== formulaAtomChargeSignature(rule.products)) {
      throw new Error(`Unbalanced equation: ${rule.id}`);
    }
  }
  return CHEMICAL_RULES.length;
}

/**
 * Verified species properties table.
 * Exact molar masses (g/mol) match Preview.html & IUPAC standard values:
 * - H2O: 18.01528 g/mol
 * - C2H4O2 (acetic acid): 60.052 g/mol  (0.060052 g/mmol)
 * - NaHCO3 (sodium bicarbonate): 84.007 g/mol (0.084007 g/mmol)
 * - C2H3O2Na (sodium acetate): 82.034 g/mol (0.082034 g/mmol)
 * - CO2: 44.01 g/mol (0.04401 g/mmol)
 *   Check exact mass balance for C01:
 *   60.052 + 84.007 = 144.059
 *   82.034 + 18.015 + 44.010 = 144.059 (EXACT!)
 * - NaCl: 58.44 g/mol
 * - C12H22O11 (sucrose): 342.30 g/mol
 * - SiO2 (sand): 60.08 g/mol (insoluble)
 * - CaCO3 (marble chip): 100.09 g/mol (insoluble)
 */
export interface SpeciesCatalogEntry {
  id: string;
  studentNameKo: string;
  teacherFormula: string;
  molarMass_g_mol: number | null; // null for non-fixed real-world composite samples (vinegar_sim, soap_sim, oil)
  defaultPhase: Phase;
  density_g_mL: number | null; // null if not fixed or unverified
  solubleInWater: boolean;
  /** Solubility g per 100 g H2O at verified temperatures (°C -> g/100g water), null if unverified/insoluble */
  solubilityTable?: Array<[number, number]>;
  immiscibleLayer?: 'top' | 'bottom' | null;
  acidBaseClass?: 'acid' | 'base' | 'neutral' | 'indicator';
  realSampleCaveat?: string;
}

export const SPECIES_CATALOG: Record<string, SpeciesCatalogEntry> = {
  H2O: {
    id: 'H2O',
    studentNameKo: '물',
    teacherFormula: 'H₂O',
    molarMass_g_mol: 18.015,
    defaultPhase: 'liquid',
    density_g_mL: 1.0,
    solubleInWater: true,
    acidBaseClass: 'neutral'
  },
  C2H4O2: {
    id: 'C2H4O2',
    studentNameKo: '아세트산 용질(모형)',
    teacherFormula: 'CH₃COOH',
    molarMass_g_mol: 60.052,
    defaultPhase: 'aqueous',
    density_g_mL: 1.049,
    solubleInWater: true,
    acidBaseClass: 'acid'
  },
  NaHCO3: {
    id: 'NaHCO3',
    studentNameKo: '탄산수소 나트륨 용질(모형)',
    teacherFormula: 'NaHCO₃',
    molarMass_g_mol: 84.007,
    defaultPhase: 'aqueous',
    density_g_mL: null,
    solubleInWater: true,
    solubilityTable: [
      [0, 6.9],
      [20, 9.6],
      [40, 12.7],
      [60, 16.4]
    ],
    acidBaseClass: 'base'
  },
  C2H3O2Na: {
    id: 'C2H3O2Na',
    studentNameKo: '아세트산 나트륨(모형 생성물)',
    teacherFormula: 'CH₃COONa',
    molarMass_g_mol: 82.034,
    defaultPhase: 'aqueous',
    density_g_mL: null,
    solubleInWater: true,
    acidBaseClass: 'neutral'
  },
  CO2: {
    id: 'CO2',
    studentNameKo: '이산화 탄소',
    teacherFormula: 'CO₂',
    molarMass_g_mol: 44.01,
    defaultPhase: 'gas',
    density_g_mL: null,
    solubleInWater: false,
    acidBaseClass: 'neutral'
  },
  NaCl: {
    id: 'NaCl',
    studentNameKo: '소금',
    teacherFormula: 'NaCl',
    molarMass_g_mol: 58.44,
    defaultPhase: 'solid',
    density_g_mL: 2.16,
    solubleInWater: true,
    // Verified CRC/textbook solubility (g NaCl / 100 g H2O)
    solubilityTable: [
      [0, 35.7],
      [20, 35.9],
      [40, 36.4],
      [60, 37.1],
      [80, 38.0],
      [100, 39.2]
    ],
    acidBaseClass: 'neutral'
  },
  C12H22O11: {
    id: 'C12H22O11',
    studentNameKo: '설탕',
    teacherFormula: 'C₁₂H₂₂O₁₁',
    molarMass_g_mol: 342.3,
    defaultPhase: 'solid',
    density_g_mL: 1.59,
    solubleInWater: true,
    // Verified solubility (g sucrose / 100 g H2O)
    solubilityTable: [
      [0, 179.2],
      [20, 203.9],
      [40, 238.1],
      [60, 287.3],
      [80, 362.1]
    ],
    acidBaseClass: 'neutral'
  },
  SiO2: {
    id: 'SiO2',
    studentNameKo: '모래',
    teacherFormula: 'SiO₂ (혼합 모형)',
    molarMass_g_mol: 60.08,
    defaultPhase: 'solid',
    density_g_mL: 2.65,
    solubleInWater: false,
    acidBaseClass: 'neutral'
  },
  GRAVEL: {
    id: 'GRAVEL',
    studentNameKo: '자갈',
    teacherFormula: '혼합 암석 알갱이',
    molarMass_g_mol: null,
    defaultPhase: 'solid',
    density_g_mL: 2.6,
    solubleInWater: false,
    acidBaseClass: 'neutral'
  },
  OIL: {
    id: 'OIL',
    studentNameKo: '식용유(모형)',
    teacherFormula: '식물성 기름 혼합물',
    molarMass_g_mol: null,
    defaultPhase: 'immiscible',
    density_g_mL: 0.92,
    solubleInWater: false,
    immiscibleLayer: 'top',
    acidBaseClass: 'neutral'
  },
  // Real-world composite samples (00_README.md: do NOT lock vinegar or soap water to a single molecular formula!)
  VINEGAR_SIM: {
    id: 'VINEGAR_SIM',
    studentNameKo: '가상 식초(산성 시료)',
    teacherFormula: '복합 시료(단일 분자식 고정 금지)',
    molarMass_g_mol: null,
    defaultPhase: 'liquid',
    density_g_mL: 1.01,
    solubleInWater: true,
    acidBaseClass: 'acid',
    realSampleCaveat: '실제 식초는 물·유기산 등이 섞인 혼합물이며, 실제 지시약 색은 농도에 따라 달라질 수 있습니다.'
  },
  SOAP_SIM: {
    id: 'SOAP_SIM',
    studentNameKo: '가상 비눗물(염기성 시료)',
    teacherFormula: '복합 시료(단일 분자식 고정 금지)',
    molarMass_g_mol: null,
    defaultPhase: 'liquid',
    density_g_mL: 1.01,
    solubleInWater: true,
    acidBaseClass: 'base',
    realSampleCaveat: '실제 비눗물은 계면활성제와 물 등의 혼합물이며, 실제 지시약 색은 제품과 농도에 따라 다릅니다.'
  },
  RED_CABBAGE_IND: {
    id: 'RED_CABBAGE_IND',
    studentNameKo: '자주색 양배추 지시약',
    teacherFormula: '안토사이아닌 추출액(지시약)',
    molarMass_g_mol: null,
    defaultPhase: 'liquid',
    density_g_mL: 1.0,
    solubleInWater: true,
    acidBaseClass: 'indicator',
    realSampleCaveat: '자주색 양배추 지시약의 색은 시료의 성질과 농도에 따라 붉은 계열·보라색·청록/노란 계열로 변합니다.'
  },
  CaCO3: {
    id: 'CaCO3',
    studentNameKo: '대리석 조각',
    teacherFormula: 'CaCO₃ 주성분',
    molarMass_g_mol: 100.09,
    defaultPhase: 'solid',
    density_g_mL: 2.71,
    solubleInWater: false,
    acidBaseClass: 'neutral'
  },
  STARCH_SOL: {
    id: 'STARCH_SOL',
    studentNameKo: '녹말 용액',
    teacherFormula: '(C₆H₁₀O₅)ₙ 수용액',
    molarMass_g_mol: null,
    defaultPhase: 'liquid',
    density_g_mL: 1.01,
    solubleInWater: true,
    acidBaseClass: 'neutral'
  },
  IODINE_SOL: {
    id: 'IODINE_SOL',
    studentNameKo: '아이오딘-아이오딘화 칼륨 용액',
    teacherFormula: 'I₂ / KI 지시약',
    molarMass_g_mol: null,
    defaultPhase: 'liquid',
    density_g_mL: 1.02,
    solubleInWater: true,
    acidBaseClass: 'indicator'
  },
  LIMEWATER: {
    id: 'LIMEWATER',
    studentNameKo: '석회수 (맑은 용액)',
    teacherFormula: 'Ca(OH)₂ 묽은 수용액',
    molarMass_g_mol: null,
    defaultPhase: 'liquid',
    density_g_mL: 1.0,
    solubleInWater: true,
    acidBaseClass: 'base'
  },
  CUSO4_SOL: {
    id: 'CUSO4_SOL',
    studentNameKo: '황산 구리(II) 수용액',
    teacherFormula: 'CuSO₄(aq) 푸른 용액',
    molarMass_g_mol: 159.61,
    defaultPhase: 'aqueous',
    density_g_mL: 1.08,
    solubleInWater: true,
    acidBaseClass: 'neutral'
  },
  BLEACH_SIM: {
    id: 'BLEACH_SIM',
    studentNameKo: '염소계 표백제 (안전 교육 시료)',
    teacherFormula: '차아염소산 포함 시료 — 산 혼합 절대 금지',
    molarMass_g_mol: null,
    defaultPhase: 'liquid',
    density_g_mL: 1.05,
    solubleInWater: true,
    acidBaseClass: 'base',
    realSampleCaveat: '안전 교육용 가상 시료입니다. 산성 용액과 섞이면 유독가스가 발생하므로 절대 혼합하면 안 됩니다.'
  },
  LEMON_JUICE: {
    id: 'LEMON_JUICE',
    studentNameKo: '레몬즙',
    teacherFormula: '시트르산 포함 천연 복합 시료',
    molarMass_g_mol: null,
    defaultPhase: 'liquid',
    density_g_mL: 1.03,
    solubleInWater: true,
    acidBaseClass: 'acid'
  },
  SODA_WATER: {
    id: 'SODA_WATER',
    studentNameKo: '사이다 (탄산수)',
    teacherFormula: 'CO₂ 용존 약산성 음료',
    molarMass_g_mol: null,
    defaultPhase: 'liquid',
    density_g_mL: 1.01,
    solubleInWater: true,
    acidBaseClass: 'acid'
  },
  ORANGE_JUICE: {
    id: 'ORANGE_JUICE',
    studentNameKo: '오렌지 주스',
    teacherFormula: '유기산 포함 음료 시료',
    molarMass_g_mol: null,
    defaultPhase: 'liquid',
    density_g_mL: 1.04,
    solubleInWater: true,
    acidBaseClass: 'acid'
  },
  HCL_DIL: {
    id: 'HCL_DIL',
    studentNameKo: '묽은 염산',
    teacherFormula: 'HCl(aq) 묽은 용액',
    molarMass_g_mol: null,
    defaultPhase: 'liquid',
    density_g_mL: 1.02,
    solubleInWater: true,
    acidBaseClass: 'acid'
  },
  CITRIC_ACID: {
    id: 'CITRIC_ACID',
    studentNameKo: '시트르산 가루',
    teacherFormula: 'C₆H₈O₇',
    molarMass_g_mol: 192.12,
    defaultPhase: 'solid',
    density_g_mL: 1.66,
    solubleInWater: true,
    acidBaseClass: 'acid'
  },
  GLASS_CLEANER: {
    id: 'GLASS_CLEANER',
    studentNameKo: '유리 세정제',
    teacherFormula: '약염기성 세정액 복합 시료',
    molarMass_g_mol: null,
    defaultPhase: 'liquid',
    density_g_mL: 1.0,
    solubleInWater: true,
    acidBaseClass: 'base'
  },
  BAKING_SODA_SOL: {
    id: 'BAKING_SODA_SOL',
    studentNameKo: '베이킹소다 수용액',
    teacherFormula: 'NaHCO₃(aq) 복합 시료',
    molarMass_g_mol: null,
    defaultPhase: 'liquid',
    density_g_mL: 1.03,
    solubleInWater: true,
    acidBaseClass: 'base'
  },
  NAOH_DIL: {
    id: 'NAOH_DIL',
    studentNameKo: '묽은 수산화나트륨',
    teacherFormula: 'NaOH(aq) 묽은 용액',
    molarMass_g_mol: null,
    defaultPhase: 'liquid',
    density_g_mL: 1.04,
    solubleInWater: true,
    acidBaseClass: 'base'
  },
  PHENOLPHTHALEIN: {
    id: 'PHENOLPHTHALEIN',
    studentNameKo: '페놀프탈레인 용액',
    teacherFormula: 'C₂₀H₁₄O₄ 지시약',
    molarMass_g_mol: null,
    defaultPhase: 'liquid',
    density_g_mL: 0.95,
    solubleInWater: true,
    acidBaseClass: 'indicator'
  },
  BTB_IND: {
    id: 'BTB_IND',
    studentNameKo: 'BTB 용액',
    teacherFormula: 'Bromothymol Blue 지시약',
    molarMass_g_mol: null,
    defaultPhase: 'liquid',
    density_g_mL: 1.0,
    solubleInWater: true,
    acidBaseClass: 'indicator'
  },
  LITMUS_IND: {
    id: 'LITMUS_IND',
    studentNameKo: '리트머스 지시약',
    teacherFormula: 'Litmus 지시약 용액',
    molarMass_g_mol: null,
    defaultPhase: 'liquid',
    density_g_mL: 1.0,
    solubleInWater: true,
    acidBaseClass: 'indicator'
  },
  ETHANOL: {
    id: 'ETHANOL',
    studentNameKo: '에탄올 (알코올)',
    teacherFormula: 'C₂H₅OH',
    molarMass_g_mol: 46.07,
    defaultPhase: 'liquid',
    density_g_mL: 0.79,
    solubleInWater: true,
    acidBaseClass: 'neutral'
  },
  H2O2_DIL: {
    id: 'H2O2_DIL',
    studentNameKo: '묽은 과산화수소수',
    teacherFormula: 'H₂O₂(aq) 3% 용액',
    molarMass_g_mol: null,
    defaultPhase: 'liquid',
    density_g_mL: 1.01,
    solubleInWater: true,
    acidBaseClass: 'neutral'
  },
  MNO2: {
    id: 'MNO2',
    studentNameKo: '이산화 망간 가루',
    teacherFormula: 'MnO₂ 촉매',
    molarMass_g_mol: 86.94,
    defaultPhase: 'solid',
    density_g_mL: 5.03,
    solubleInWater: false,
    acidBaseClass: 'neutral'
  },
  FE_POWDER: {
    id: 'FE_POWDER',
    studentNameKo: '철가루',
    teacherFormula: 'Fe (자성 분말)',
    molarMass_g_mol: 55.85,
    defaultPhase: 'solid',
    density_g_mL: 7.87,
    solubleInWater: false,
    acidBaseClass: 'neutral'
  }
};

export const EXTRA_INQUIRY_CARDS = [
  {
    id: 'card-sparkling',
    title: '탄산수와 용존 기체',
    summary: '탄산수에는 압력 아래 녹아 있던 이산화 탄소가 들어 있으며, 뚜껑을 열거나 온도가 올라가면 기포로 빠져나옵니다. (정량 평형 자료 미연결: 설명 카드 제공)'
  },
  {
    id: 'card-limestone',
    title: '석회암과 물(C11)',
    summary: '이산화 탄소가 녹은 물이 석회암(탄산 칼슘)을 오랜 시간 천천히 녹이는 현상입니다. 반응 속도와 평형 상수가 필요해 자동 반응 대신 해설로 제공합니다.'
  },
  {
    id: 'card-rust',
    title: '금속의 산화(C12)',
    summary: '철이 물과 산소에 노출되어 녹이 스는 현상은 4Fe + 3O₂ → 2Fe₂O₃로 단순화해 쓰기도 하지만, 실제 녹은 수산화물 등이 섞인 다양한 조성입니다.'
  },
  {
    id: 'card-sugar-hydrolysis',
    title: '설탕의 용해와 가수 분해 차이(C15)',
    summary: '물에 설탕이 녹는 것은 물리적 용해(성질 유지)이며, 산이나 효소 조건에서 포도당과 과당으로 나뉘는 가수 분해와는 다른 현상입니다.'
  }
];

export function interpolateSolubility_g_per_100g(speciesId: string, temp_C: number): number | null {
  const entry = SPECIES_CATALOG[speciesId];
  if (!entry?.solubilityTable || entry.solubilityTable.length === 0) return null;
  const table = entry.solubilityTable;
  if (temp_C < table[0][0] || temp_C > table[table.length - 1][0]) {
    // Out of verified range — clamp only within [0, 100] if strictly inside, else return null!
    return null;
  }
  for (let i = 0; i < table.length - 1; i++) {
    const [t0, s0] = table[i];
    const [t1, s1] = table[i + 1];
    if (temp_C >= t0 && temp_C <= t1) {
      const f = (temp_C - t0) / (t1 - t0);
      return s0 + f * (s1 - s0);
    }
  }
  return table[table.length - 1][1];
}

/**
 * Verified solution density lookup (g/mL) at ~20°C for sucrose or NaCl aqueous solutions.
 * Strict anti-hallucination rule (00_README.md):
 * "물성표 없는 농도에서는 굴절률이나 밀도를 지어내지 않는다."
 */
export function lookupVerifiedSolutionDensity(contents: SpeciesEntry[]): {
  status: 'verified' | 'unverified_range';
  density_g_mL: number | null;
  refractiveIndex: number | null;
  note: string;
} {
  const water = contents.filter((c) => c.speciesId === 'H2O' && c.phase === 'liquid').reduce((s, c) => s + c.mass_g, 0);
  if (water <= 0) {
    return { status: 'unverified_range', density_g_mL: null, refractiveIndex: null, note: '수용액이 아니므로 용액 물성표를 적용할 수 없습니다.' };
  }
  const dissolved = contents.filter((c) => c.phase === 'aqueous' && c.mass_g > 1e-9);
  if (dissolved.length === 0) {
    return { status: 'verified', density_g_mL: 0.9982, refractiveIndex: 1.333, note: '순수한 물(20 ℃ 기준 물성표)' };
  }
  const uniqueIds = [...new Set(dissolved.map((d) => d.speciesId))];
  if (uniqueIds.length > 1) {
    return {
      status: 'unverified_range',
      density_g_mL: null,
      refractiveIndex: null,
      note: '복합 용질 용액은 물성표가 없어 밀도·굴절률을 임의로 추정하지 않습니다.'
    };
  }
  const soluteId = uniqueIds[0];
  const soluteMass = dissolved.reduce((s, c) => s + c.mass_g, 0);
  const wtPct = (soluteMass / (water + soluteMass)) * 100;

  if (soluteId === 'C12H22O11') {
    // Verified CRC sucrose aqueous table (wt% -> [density g/mL, nD at 20°C]) up to 50 wt%
    const table: Array<[number, number, number]> = [
      [0, 0.9982, 1.333],
      [10, 1.0381, 1.3478],
      [20, 1.081, 1.3638],
      [30, 1.127, 1.3811],
      [40, 1.1764, 1.3999],
      [50, 1.2296, 1.42]
    ];
    if (wtPct > 50) {
      return { status: 'unverified_range', density_g_mL: null, refractiveIndex: null, note: '설탕 50 wt% 초과 구간은 물성표 범위 밖입니다.' };
    }
    for (let i = 0; i < table.length - 1; i++) {
      const [w0, d0, n0] = table[i];
      const [w1, d1, n1] = table[i + 1];
      if (wtPct >= w0 && wtPct <= w1) {
        const f = (wtPct - w0) / (w1 - w0);
        return {
          status: 'verified',
          density_g_mL: d0 + f * (d1 - d0),
          refractiveIndex: n0 + f * (n1 - n0),
          note: `설탕 수용액 ${wtPct.toFixed(1)} wt% (20 ℃ 표준 물성표)`
        };
      }
    }
  }

  if (soluteId === 'NaCl') {
    // Verified CRC NaCl aqueous table up to 26 wt% (saturation at 20°C ~26.4%)
    const table: Array<[number, number, number]> = [
      [0, 0.9982, 1.333],
      [5, 1.034, 1.3418],
      [10, 1.0707, 1.3505],
      [15, 1.1085, 1.3594],
      [20, 1.1478, 1.3684],
      [26, 1.1972, 1.3795]
    ];
    if (wtPct > 26) {
      return { status: 'unverified_range', density_g_mL: null, refractiveIndex: null, note: '소금 26 wt% 초과 구간은 물성표 범위 밖입니다.' };
    }
    for (let i = 0; i < table.length - 1; i++) {
      const [w0, d0, n0] = table[i];
      const [w1, d1, n1] = table[i + 1];
      if (wtPct >= w0 && wtPct <= w1) {
        const f = (wtPct - w0) / (w1 - w0);
        return {
          status: 'verified',
          density_g_mL: d0 + f * (d1 - d0),
          refractiveIndex: n0 + f * (n1 - n0),
          note: `소금 수용액 ${wtPct.toFixed(1)} wt% (20 ℃ 표준 물성표)`
        };
      }
    }
  }

  return {
    status: 'unverified_range',
    density_g_mL: null,
    refractiveIndex: null,
    note: `${SPECIES_CATALOG[soluteId]?.studentNameKo ?? soluteId} 수용액은 검증된 밀도·굴절률 표가 등록되지 않았습니다.`
  };
}

/**
 * C01 Open-System Ideal Quantitative Model (00_README.md & chemistry.mjs):
 * CH3COOH(aq) + NaHCO3(aq) -> CH3COONa(aq) + H2O(l) + CO2(g)↑
 * Validated range: 0 <= a, b <= 10 mmol in aqueous medium.
 */
export interface C01ReactionOutcome {
  reacted_mmol: number;
  co2Released_mmol: number;
  co2Released_g: number;
  status: 'reacted' | 'no_reaction' | 'out_of_range';
  message: string;
}

export function applyC01IfPresent(contents: SpeciesEntry[], originId: string): C01ReactionOutcome {
  const hasWater = contents.some((c) => c.speciesId === 'H2O' && c.mass_g > 0);
  const acidEntries = contents.filter((c) => c.speciesId === 'C2H4O2' && c.mmol > 1e-12);
  const baseEntries = contents.filter((c) => c.speciesId === 'NaHCO3' && c.mmol > 1e-12);

  const totalAcid = acidEntries.reduce((s, c) => s + c.mmol, 0);
  const totalBase = baseEntries.reduce((s, c) => s + c.mmol, 0);

  if (!hasWater || totalAcid <= 1e-12 || totalBase <= 1e-12) {
    return {
      reacted_mmol: 0,
      co2Released_mmol: 0,
      co2Released_g: 0,
      status: 'no_reaction',
      message: 'C01 반응 조건(수용액 내 두 용질 공존)이 충족되지 않아 변화가 없습니다.'
    };
  }

  if (totalAcid > 10 + 1e-9 || totalBase > 10 + 1e-9) {
    return {
      reacted_mmol: 0,
      co2Released_mmol: 0,
      co2Released_g: 0,
      status: 'out_of_range',
      message: 'C01 정량 모형 검증 구간(각 0~10 mmol)을 초과하여 자동 반응을 보류합니다.'
    };
  }

  const n = Math.min(totalAcid, totalBase);
  const acidUsed_g = n * 0.060052;
  const baseUsed_g = n * 0.084007;
  const acetate_g = n * 0.082034;
  const waterProd_g = n * 0.018015;
  const co2_g = n * 0.04401;

  // Deduct reactants proportionally
  deductSpecies(contents, 'C2H4O2', n, acidUsed_g);
  deductSpecies(contents, 'NaHCO3', n, baseUsed_g);

  // Add aqueous & liquid products (CO2 escapes to open collector/environment!)
  addOrMergeSpecies(contents, {
    speciesId: 'C2H3O2Na',
    phase: 'aqueous',
    mmol: n,
    mass_g: acetate_g,
    originId
  });
  addOrMergeSpecies(contents, {
    speciesId: 'H2O',
    phase: 'liquid',
    mmol: n,
    mass_g: waterProd_g,
    originId
  });

  // Clean near-zero entries
  pruneZeroSpecies(contents);

  return {
    reacted_mmol: n,
    co2Released_mmol: n,
    co2Released_g: co2_g,
    status: 'reacted',
    message: `C01 이상화 열린 계 모형: ${n.toFixed(2)} mmol 반응, CO₂ ${co2_g.toFixed(5)} g 방출`
  };
}

/**
 * Resolve dissolution equilibrium for NaCl and sucrose (C12H22O11) at container temperature.
 * Solid dissolves up to solubility limit; excess stays solid at bottom; adding water re-dissolves!
 */
export function resolveDissolutionEquilibrium(contents: SpeciesEntry[], temp_K: number): void {
  const temp_C = temp_K - 273.15;
  const waterMass_g = contents
    .filter((c) => c.speciesId === 'H2O' && c.phase === 'liquid')
    .reduce((s, c) => s + c.mass_g, 0);

  for (const soluteId of ['NaCl', 'C12H22O11'] as const) {
    const solLimitPer100 = interpolateSolubility_g_per_100g(soluteId, Math.max(0, Math.min(80, temp_C)));
    if (solLimitPer100 === null) continue;
    const molarMass = SPECIES_CATALOG[soluteId].molarMass_g_mol!;

    const solidMass = contents
      .filter((c) => c.speciesId === soluteId && c.phase === 'solid')
      .reduce((s, c) => s + c.mass_g, 0);
    const aqMass = contents
      .filter((c) => c.speciesId === soluteId && c.phase === 'aqueous')
      .reduce((s, c) => s + c.mass_g, 0);
    const totalMass = solidMass + aqMass;
    if (totalMass <= 1e-12) continue;

    const maxDissolved_g = waterMass_g > 1e-12 ? (waterMass_g / 100) * solLimitPer100 : 0;
    const targetAq_g = Math.min(totalMass, maxDissolved_g);
    const targetSolid_g = Math.max(0, totalMass - targetAq_g);

    // Preserve originId of first entry
    const firstOrigin =
      contents.find((c) => c.speciesId === soluteId)?.originId ?? 'dissolution';

    // Remove existing entries for this solute
    for (let i = contents.length - 1; i >= 0; i--) {
      if (contents[i].speciesId === soluteId) contents.splice(i, 1);
    }

    if (targetAq_g > 1e-12) {
      contents.push({
        speciesId: soluteId,
        phase: 'aqueous',
        mmol: (targetAq_g / molarMass) * 1000,
        mass_g: targetAq_g,
        originId: firstOrigin
      });
    }
    if (targetSolid_g > 1e-12) {
      contents.push({
        speciesId: soluteId,
        phase: 'solid',
        mmol: (targetSolid_g / molarMass) * 1000,
        mass_g: targetSolid_g,
        originId: firstOrigin
      });
    }
  }
}

export interface DissolutionMixtureSummary {
  kind:
    | 'empty'
    | 'pure_liquid'
    | 'solution_dissolved'
    | 'solution_saturated'
    | 'heterogeneous_mixture'
    | 'solid_only';
  badgeKo: string;
  detailKo: string;
  dissolvedSolute_g: number;
  undissolvedSoluble_g: number;
  insolubleSolid_g: number;
}

/**
 * Classifies real elementary dissolution & mixture state inside any lab vessel:
 * - Salt (NaCl) / Sugar (C12H22O11) in water -> homogeneous clear solution (up to temperature-dependent solubility!)
 * - Above saturation -> saturated solution with visible undissolved crystals at bottom
 * - Sand (SiO2) / Marble (CaCO3) / Oil in water -> heterogeneous mixture (separable by filtration or decanting!)
 */
export function describeDissolutionAndMixtureState(
  contents: SpeciesEntry[],
  temp_K: number
): DissolutionMixtureSummary {
  if (contents.length === 0) {
    return {
      kind: 'empty',
      badgeKo: '비어 있음',
      detailKo: '물과 소금·설탕·모래를 넣어 용해와 혼합물 분리를 실험해 보세요.',
      dissolvedSolute_g: 0,
      undissolvedSoluble_g: 0,
      insolubleSolid_g: 0
    };
  }
  const water_g = contents
    .filter((c) => c.speciesId === 'H2O' && c.phase === 'liquid')
    .reduce((s, c) => s + c.mass_g, 0);
  const dissolvedSolute_g = contents
    .filter((c) => (c.speciesId === 'NaCl' || c.speciesId === 'C12H22O11') && c.phase === 'aqueous')
    .reduce((s, c) => s + c.mass_g, 0);
  const undissolvedSoluble_g = contents
    .filter((c) => (c.speciesId === 'NaCl' || c.speciesId === 'C12H22O11') && c.phase === 'solid')
    .reduce((s, c) => s + c.mass_g, 0);
  const insolubleSolid_g = contents
    .filter((c) => (c.speciesId === 'SiO2' || c.speciesId === 'CaCO3' || c.speciesId === 'MNO2') && c.phase === 'solid')
    .reduce((s, c) => s + c.mass_g, 0);
  const oil_g = contents
    .filter((c) => c.speciesId === 'OIL')
    .reduce((s, c) => s + c.mass_g, 0);

  const hasSalt = contents.some((c) => c.speciesId === 'NaCl' && c.mass_g > 0.01);
  const hasSugar = contents.some((c) => c.speciesId === 'C12H22O11' && c.mass_g > 0.01);
  const soluteName = hasSalt && hasSugar ? '소금·설탕' : hasSalt ? '소금' : hasSugar ? '설탕' : '용질';
  const temp_C = Math.round(temp_K - 273.15);

  if (water_g <= 0.1 && (undissolvedSoluble_g > 0.05 || insolubleSolid_g > 0.05)) {
    return {
      kind: 'solid_only',
      badgeKo: hasSalt ? '🧂 소금 결정(고체)' : '🪨 고체 가루',
      detailKo: '물이 없어 고체 상태로 남아 있습니다. 물을 부으면 소금·설탕은 용해되고 모래는 녹지 않습니다.',
      dissolvedSolute_g,
      undissolvedSoluble_g,
      insolubleSolid_g
    };
  }

  if (insolubleSolid_g > 0.05 || oil_g > 0.05) {
    const isSaltSand = dissolvedSolute_g > 0.05 && insolubleSolid_g > 0.05;
    return {
      kind: 'heterogeneous_mixture',
      badgeKo: isSaltSand
        ? '🧪 소금물 + 모래 혼합물 (거름 분리 가능)'
        : oil_g > 0.05
        ? '🌻 물 + 식용유 층 분리 혼합물'
        : '🏖️ 불균일 혼합물 (모래 가라앉음)',
      detailKo: isSaltSand
        ? `소금(${dissolvedSolute_g.toFixed(1)}g)은 물에 녹아 용액이 되었고, 모래(${insolubleSolid_g.toFixed(1)}g)는 녹지 않아 거름 깔때기로 모래만 걸러낼 수 있어요!`
        : oil_g > 0.05
        ? '식용유는 물과 섞이지 않고 밀도가 작아 위층에 뜹니다.'
        : `모래(${insolubleSolid_g.toFixed(1)}g)는 물에 녹지 않고 바닥에 가라앉아 혼합물이 됩니다. 거름종이로 분리할 수 있어요.`,
      dissolvedSolute_g,
      undissolvedSoluble_g,
      insolubleSolid_g
    };
  }

  if (undissolvedSoluble_g > 0.05 && dissolvedSolute_g > 0.05) {
    return {
      kind: 'solution_saturated',
      badgeKo: `⚠️ 포화 ${soluteName}물 (남은 결정 ${undissolvedSoluble_g.toFixed(1)}g)`,
      detailKo: `${temp_C}℃ 물 ${water_g.toFixed(0)}mL에 ${soluteName} ${dissolvedSolute_g.toFixed(1)}g이 최대로 녹고, 나머지 ${undissolvedSoluble_g.toFixed(1)}g은 바닥에 가라앉았습니다. 물을 더 붓거나 가열해 보세요!`,
      dissolvedSolute_g,
      undissolvedSoluble_g,
      insolubleSolid_g
    };
  }

  if (dissolvedSolute_g > 0.05) {
    return {
      kind: 'solution_dissolved',
      badgeKo: `✨ 투명한 ${soluteName}물 (용해 완료 · ${dissolvedSolute_g.toFixed(1)}g 녹음)`,
      detailKo: `${soluteName}이 물에 골고루 퍼져 투명한 용액이 되었습니다! 질량은 보존되며 거름종이를 그대로 통과하고, 증발 접시로 물을 증발시키면 다시 결정이 남아요.`,
      dissolvedSolute_g,
      undissolvedSoluble_g,
      insolubleSolid_g
    };
  }

  return {
    kind: 'pure_liquid',
    badgeKo: '💧 액체 시료',
    detailKo: '소금·설탕을 넣으면 물에 용해되고, 모래를 넣으면 녹지 않아 혼합물이 됩니다.',
    dissolvedSolute_g: 0,
    undissolvedSoluble_g: 0,
    insolubleSolid_g: 0
  };
}

/**
 * Evaluate Purple Cabbage Indicator color (6-1-01 & 6-1-03).
 * Strict rule (A_Lab.md):
 * - If no indicator is present -> color unchanged ('none')
 * - Never assume equal volume of acid + base equals neutral!
 * - Real sample caveat included ("실제 색은 농도에 따라 다름").
 */
export function evaluateIndicatorColor(contents: SpeciesEntry[]): IndicatorColorResult {
  const cabbageMass = contents.filter((c) => c.speciesId === 'RED_CABBAGE_IND').reduce((s, c) => s + c.mass_g, 0);
  const phenMass = contents.filter((c) => c.speciesId === 'PHENOLPHTHALEIN').reduce((s, c) => s + c.mass_g, 0);
  const btbMass = contents.filter((c) => c.speciesId === 'BTB_IND').reduce((s, c) => s + c.mass_g, 0);
  const litmusMass = contents.filter((c) => c.speciesId === 'LITMUS_IND').reduce((s, c) => s + c.mass_g, 0);

  if (cabbageMass <= 1e-9 && phenMass <= 1e-9 && btbMass <= 1e-9 && litmusMass <= 1e-9) {
    return {
      family: 'none',
      labelKo: '지시약 미투입(변화 없음)',
      pattern: 'none',
      hex: '#d8eef5',
      caveat: '지시약을 넣지 않은 컵은 색이 변하지 않습니다.'
    };
  }

  // Compute acid & base contributions (preserving unequal acid/base strengths: 1.0 vs 0.65 per g!)
  const sumMass = (id: string) => contents.filter((c) => c.speciesId === id).reduce((s, c) => s + c.mass_g, 0);
  const vinegar_g = sumMass('VINEGAR_SIM');
  const soap_g = sumMass('SOAP_SIM');
  const acetic_mmol = contents.filter((c) => c.speciesId === 'C2H4O2').reduce((s, c) => s + c.mmol, 0);
  const bicarb_mmol = contents.filter((c) => c.speciesId === 'NaHCO3').reduce((s, c) => s + c.mmol, 0);

  const acidStrength =
    vinegar_g * 1.0 +
    sumMass('LEMON_JUICE') * 1.1 +
    sumMass('SODA_WATER') * 0.55 +
    sumMass('ORANGE_JUICE') * 0.7 +
    sumMass('HCL_DIL') * 1.6 +
    sumMass('CITRIC_ACID') * 1.8 +
    acetic_mmol * 4.0;
  const baseStrength =
    soap_g * 0.65 +
    sumMass('GLASS_CLEANER') * 0.95 +
    sumMass('BAKING_SODA_SOL') * 0.75 +
    sumMass('LIMEWATER') * 1.05 +
    sumMass('NAOH_DIL') * 1.6 +
    sumMass('BLEACH_SIM') * 1.1 +
    bicarb_mmol * 3.0;

  const net = acidStrength - baseStrength;
  const total = acidStrength + baseStrength;
  const ratio = total <= 1e-6 ? 0 : net / total;

  // Phenolphthalein only (magenta in base, colorless in acid/neutral)
  if (cabbageMass <= 1e-9 && phenMass > 1e-9) {
    if (ratio < -0.18) {
      return {
        family: 'base_teal',
        labelKo: '진한 붉은색 (페놀프탈레인 · 염기성)',
        pattern: 'crosshatch',
        hex: '#e6197b',
        caveat: '페놀프탈레인 용액은 염기성 용액에서만 진한 붉은색(자홍색)으로 변합니다.'
      };
    }
    return {
      family: ratio > 0.18 ? 'acid_red' : 'neutral_purple',
      labelKo: '무색 투명 (페놀프탈레인 · 산성 또는 중성)',
      pattern: 'none',
      hex: '#e6f4f8',
      caveat: '페놀프탈레인 용액은 산성과 중성 용액에서는 색이 변하지 않고 무색입니다.'
    };
  }

  // BTB indicator (yellow in acid, green in neutral, blue in base)
  if (cabbageMass <= 1e-9 && btbMass > 1e-9) {
    if (ratio > 0.18) {
      return {
        family: 'acid_red',
        labelKo: '노란색 (BTB · 산성)',
        pattern: 'diagonal-stripe',
        hex: '#f5c400',
        caveat: 'BTB 용액은 산성 용액에서 노란색으로 변합니다.'
      };
    }
    if (ratio < -0.18) {
      return {
        family: 'base_teal',
        labelKo: '파란색 (BTB · 염기성)',
        pattern: 'crosshatch',
        hex: '#1c7ed6',
        caveat: 'BTB 용액은 염기성 용액에서 파란색으로 변합니다.'
      };
    }
    return {
      family: 'neutral_purple',
      labelKo: '초록색 (BTB · 중성)',
      pattern: 'dots',
      hex: '#2f9e44',
      caveat: 'BTB 용액은 중성 용액에서 초록색을 띱니다.'
    };
  }

  // Litmus indicator (red in acid, blue in base, violet in neutral)
  if (cabbageMass <= 1e-9 && litmusMass > 1e-9) {
    if (ratio > 0.18) {
      return {
        family: 'acid_red',
        labelKo: '붉은색 (리트머스 · 산성)',
        pattern: 'diagonal-stripe',
        hex: '#e03131',
        caveat: '리트머스 지시약은 산성 용액에서 붉은색으로 변합니다.'
      };
    }
    if (ratio < -0.18) {
      return {
        family: 'base_teal',
        labelKo: '푸른색 (리트머스 · 염기성)',
        pattern: 'crosshatch',
        hex: '#228be6',
        caveat: '리트머스 지시약은 염기성 용액에서 푸른색으로 변합니다.'
      };
    }
    return {
      family: 'neutral_purple',
      labelKo: '보라색 (리트머스 · 중성)',
      pattern: 'dots',
      hex: '#7048e8',
      caveat: '리트머스 지시약은 중성 용액에서 보라색을 유지합니다.'
    };
  }

  if (acidStrength <= 1e-6 && baseStrength <= 1e-6) {
    return {
      family: 'neutral_purple',
      labelKo: '보라색 (기준·중성 계열)',
      pattern: 'dots',
      hex: '#7b4ba6',
      caveat: '자주색 양배추 지시약의 기본 보라색입니다. 실제 색은 농도에 따라 다릅니다.'
    };
  }

  if (ratio > 0.18) {
    return {
      family: 'acid_red',
      labelKo: '붉은 계열 (산성 예시색)',
      pattern: 'diagonal-stripe',
      hex: '#d94862',
      caveat: '산성 시료에서 관찰되는 붉은 계열 예시색입니다. 실제 색은 농도에 따라 다릅니다.'
    };
  }

  if (ratio < -0.18) {
    return {
      family: 'base_teal',
      labelKo: '청록 계열 (염기성 예시색)',
      pattern: 'crosshatch',
      hex: '#1c9a8e',
      caveat: '염기성 시료에서 관찰되는 청록 계열 예시색입니다. 실제 색은 농도에 따라 다릅니다.'
    };
  }

  return {
    family: 'mixed_transition',
    labelKo: '자주·보라 중간 계열 (성질이 약해짐)',
    pattern: 'dots',
    hex: '#84599c',
    caveat: '산성·염기성 시료가 섞여 처음 성질이 약해진 구간입니다. 같은 부피라고 항상 중성은 아닙니다.'
  };
}

/**
 * Evaluate marble (CaCO3) qualitative bubbling in 6-1-02.
 * Distinguishes acid sample from water/base control without generalizing to all materials.
 */
export function evaluateMarbleBubbling(contents: SpeciesEntry[], hasMarbleChip: boolean): number {
  if (!hasMarbleChip) return 0;
  const vinegar_g = contents.filter((c) => c.speciesId === 'VINEGAR_SIM').reduce((s, c) => s + c.mass_g, 0);
  const acetic_mmol = contents.filter((c) => c.speciesId === 'C2H4O2').reduce((s, c) => s + c.mmol, 0);
  const soap_g = contents.filter((c) => c.speciesId === 'SOAP_SIM').reduce((s, c) => s + c.mass_g, 0);

  if (vinegar_g > 0.5 || acetic_mmol > 0.2) {
    const netAcid = vinegar_g * 1.0 + acetic_mmol * 4.0 - soap_g * 0.65;
    return netAcid > 0.5 ? Math.min(1, 0.35 + netAcid * 0.03) : 0;
  }
  return 0;
}

export interface ExtendedReactionAssessment {
  hazardCode: 'HAZARD_TOXIC_GAS_CHLORINE' | null;
  chemicalVisual: 'none' | 'iodine_blue_black' | 'limewater_milky' | 'copper_blue' | 'toxic_gas_hazard';
  reactionNoteKo: string | null;
  neutralizationDeltaK: number;
}

/**
 * Evaluates diverse educational qualitative chemical reactions & safety hazard interceptions:
 * 1) SAFETY INTERCEPT: Chlorine bleach sim + Acid -> immediate HAZARD_TOXIC_GAS_CHLORINE failure!
 * 2) Starch + Iodine -> deep blue-black complex (iodine_blue_black)
 * 3) Limewater + CO2 (from C01 or marble+acid) -> milky CaCO3 precipitate (limewater_milky)
 * 4) Copper(II) sulfate solution -> vivid azure blue (copper_blue)
 * 5) Acid + Base neutralization -> gentle temperature rise (+1.2 K model)
 */
export function evaluateExtendedReactionsAndHazards(
  contents: SpeciesEntry[],
  ambientCO2Exposed: boolean
): ExtendedReactionAssessment {
  const hasBleach = contents.some((c) => c.speciesId === 'BLEACH_SIM' && c.mass_g > 0.1);
  const hasAcid = contents.some(
    (c) =>
      (['VINEGAR_SIM', 'LEMON_JUICE', 'HCL_DIL', 'CITRIC_ACID', 'SODA_WATER', 'ORANGE_JUICE'].includes(c.speciesId) &&
        c.mass_g > 0.1) ||
      (c.speciesId === 'C2H4O2' && c.mmol > 0.05)
  );
  if (hasBleach && hasAcid) {
    return {
      hazardCode: 'HAZARD_TOXIC_GAS_CHLORINE',
      chemicalVisual: 'toxic_gas_hazard',
      reactionNoteKo: '위험 차단: 염소계 표백제와 산성 용액 혼합으로 유독가스 발생 위험이 감지되었습니다!',
      neutralizationDeltaK: 0
    };
  }

  const hasH2O2 = contents.some((c) => c.speciesId === 'H2O2_DIL' && c.mass_g > 0.1);
  const hasMnO2 = contents.some((c) => c.speciesId === 'MNO2' && c.mass_g > 0.05);
  if (hasH2O2 && hasMnO2) {
    return {
      hazardCode: null,
      chemicalVisual: 'none',
      reactionNoteKo: '산소 발생 반응: 묽은 과산화수소수가 이산화 망간과 만나 산소 기체(O₂) 거품이 활발히 발생합니다!',
      neutralizationDeltaK: 0.6
    };
  }

  const hasStarch = contents.some((c) => c.speciesId === 'STARCH_SOL' && c.mass_g > 0.1);
  const hasIodine = contents.some((c) => c.speciesId === 'IODINE_SOL' && c.mass_g > 0.05);
  if (hasStarch && hasIodine) {
    return {
      hazardCode: null,
      chemicalVisual: 'iodine_blue_black',
      reactionNoteKo: '아이오딘-녹말 반응: 용액이 진한 청남색으로 변했습니다! (녹말 검출 확인)',
      neutralizationDeltaK: 0
    };
  }

  const hasLimewater = contents.some((c) => c.speciesId === 'LIMEWATER' && c.mass_g > 0.1);
  const hasCO2Source =
    ambientCO2Exposed ||
    contents.some((c) => c.speciesId === 'CO2' && c.mass_g > 0.001) ||
    (hasAcid && contents.some((c) => c.speciesId === 'NaHCO3' && c.mmol > 0.05));
  if (hasLimewater && hasCO2Source) {
    return {
      hazardCode: null,
      chemicalVisual: 'limewater_milky',
      reactionNoteKo: '석회수 반응: 이산화 탄소와 만나 석회수가 뿌옇게 흐려졌습니다!',
      neutralizationDeltaK: 0
    };
  }

  const hasCuSO4 = contents.some((c) => c.speciesId === 'CUSO4_SOL' && c.mass_g > 0.1);
  if (hasCuSO4) {
    return {
      hazardCode: null,
      chemicalVisual: 'copper_blue',
      reactionNoteKo: '황산 구리(II) 수용액: 맑은 푸른색을 띱니다. 증발시키면 푸른 결정을 관찰할 수 있습니다.',
      neutralizationDeltaK: 0
    };
  }

  const hasSoap = contents.some((c) => c.speciesId === 'SOAP_SIM' && c.mass_g > 0.1);
  if (hasAcid && hasSoap) {
    return {
      hazardCode: null,
      chemicalVisual: 'none',
      reactionNoteKo: '산성·염기성 시료 혼합: 성질이 약해지며 약간의 중화열이 발생합니다.',
      neutralizationDeltaK: 0.4
    };
  }

  return { hazardCode: null, chemicalVisual: 'none', reactionNoteKo: null, neutralizationDeltaK: 0 };
}

export function formatSpeciesAmountForStudent(speciesId: string, mass_g: number): string {
  const spec = SPECIES_CATALOG[speciesId];
  const name = spec?.studentNameKo ?? speciesId;
  if (!spec) return `${name} ${mass_g.toFixed(1)} g`;
  // Liquids & aqueous solutions shown in mL for elementary students; solids shown in g!
  if (spec.defaultPhase === 'liquid' || spec.defaultPhase === 'immiscible' || speciesId === 'CUSO4_SOL') {
    const density = spec.density_g_mL ?? 1.0;
    const vol_mL = mass_g / density;
    return `${name} ${vol_mL.toFixed(1)} mL`;
  }
  return `${name} ${mass_g.toFixed(1)} g`;
}

export function isLiquidSpecies(speciesId: string): boolean {
  const spec = SPECIES_CATALOG[speciesId];
  if (!spec) return false;
  return spec.defaultPhase === 'liquid' || spec.defaultPhase === 'immiscible' || speciesId === 'CUSO4_SOL';
}

export function deductSpecies(contents: SpeciesEntry[], speciesId: string, targetMmol: number, targetMass_g: number): void {
  let remMmol = targetMmol;
  let remMass = targetMass_g;
  for (const entry of contents) {
    if (entry.speciesId !== speciesId || remMass <= 1e-12) continue;
    const takeMass = Math.min(entry.mass_g, remMass);
    const takeMmol = Math.min(entry.mmol, remMmol);
    entry.mass_g -= takeMass;
    entry.mmol -= takeMmol;
    remMass -= takeMass;
    remMmol -= takeMmol;
  }
}

export function addOrMergeSpecies(contents: SpeciesEntry[], incoming: SpeciesEntry): void {
  if (incoming.mass_g <= 1e-12 && incoming.mmol <= 1e-12) return;
  const existing = contents.find(
    (c) => c.speciesId === incoming.speciesId && c.phase === incoming.phase
  );
  if (existing) {
    existing.mass_g += incoming.mass_g;
    existing.mmol += incoming.mmol;
  } else {
    contents.push({ ...incoming });
  }
}

export function pruneZeroSpecies(contents: SpeciesEntry[]): void {
  for (let i = contents.length - 1; i >= 0; i--) {
    if (contents[i].mass_g <= 1e-12 && contents[i].mmol <= 1e-12) {
      contents.splice(i, 1);
    }
  }
}
