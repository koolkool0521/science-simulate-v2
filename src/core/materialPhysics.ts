/**
 * Unified Elementary Science Material Thermodynamics & Phase-Change Physics Catalog.
 * Assigns authentic physical properties (specific heat, thermal conductivity,
 * melting/softening point, boiling point, ignition point, mass) to EVERY bench asset.
 */

export type MaterialClassId =
  | 'borosilicate_glass'
  | 'metal_steel'
  | 'ceramic'
  | 'wood_plant'
  | 'paper_filter'
  | 'plastic_abs'
  | 'stone_mineral'
  | 'alcohol_fuel';

export interface MaterialThermalProfile {
  materialId: MaterialClassId;
  nameKo: string;
  specificHeat_J_gK: number; // c (J / g·K)
  thermalConductivity: number; // relative 0.1..1.0
  baseMass_g: number;
  meltingPoint_C: number | null; // softening/melting temperature
  boilingPoint_C: number | null; // liquid boiling point if applicable
  ignitionPoint_C: number | null; // auto-ignition temperature (발화점), null = non-flammable
  flashPoint_C: number | null; // open-flame flash point (인화점)
}

const MATERIAL_PROFILES: Record<MaterialClassId, MaterialThermalProfile> = {
  borosilicate_glass: {
    materialId: 'borosilicate_glass',
    nameKo: '내열 유리 (붕규산)',
    specificHeat_J_gK: 0.84,
    thermalConductivity: 0.55,
    baseMass_g: 110,
    meltingPoint_C: 820,
    boilingPoint_C: 100,
    ignitionPoint_C: null,
    flashPoint_C: null
  },
  metal_steel: {
    materialId: 'metal_steel',
    nameKo: '금속 (철·스테인리스)',
    specificHeat_J_gK: 0.45,
    thermalConductivity: 0.98,
    baseMass_g: 240,
    meltingPoint_C: 1450,
    boilingPoint_C: null,
    ignitionPoint_C: null,
    flashPoint_C: null
  },
  ceramic: {
    materialId: 'ceramic',
    nameKo: '세라믹 · 도자기',
    specificHeat_J_gK: 0.85,
    thermalConductivity: 0.62,
    baseMass_g: 150,
    meltingPoint_C: 1200,
    boilingPoint_C: 100,
    ignitionPoint_C: null,
    flashPoint_C: null
  },
  wood_plant: {
    materialId: 'wood_plant',
    nameKo: '나무 · 식물 섬유 (가연성)',
    specificHeat_J_gK: 1.7,
    thermalConductivity: 0.25,
    baseMass_g: 130,
    meltingPoint_C: null,
    boilingPoint_C: null,
    ignitionPoint_C: 250,
    flashPoint_C: 180
  },
  paper_filter: {
    materialId: 'paper_filter',
    nameKo: '거름종이 · 셀룰로스 (가연성)',
    specificHeat_J_gK: 1.34,
    thermalConductivity: 0.22,
    baseMass_g: 45,
    meltingPoint_C: null,
    boilingPoint_C: null,
    ignitionPoint_C: 233,
    flashPoint_C: 165
  },
  plastic_abs: {
    materialId: 'plastic_abs',
    nameKo: '플라스틱 · 합성수지 (열변형/가연성)',
    specificHeat_J_gK: 1.4,
    thermalConductivity: 0.28,
    baseMass_g: 95,
    meltingPoint_C: 155,
    boilingPoint_C: null,
    ignitionPoint_C: 340,
    flashPoint_C: 240
  },
  stone_mineral: {
    materialId: 'stone_mineral',
    nameKo: '암석 · 화석 광물',
    specificHeat_J_gK: 0.79,
    thermalConductivity: 0.65,
    baseMass_g: 320,
    meltingPoint_C: 1150,
    boilingPoint_C: null,
    ignitionPoint_C: null,
    flashPoint_C: null
  },
  alcohol_fuel: {
    materialId: 'alcohol_fuel',
    nameKo: '에탄올 연료 · 유리 (인화성)',
    specificHeat_J_gK: 2.44,
    thermalConductivity: 0.5,
    baseMass_g: 140,
    meltingPoint_C: null,
    boilingPoint_C: 78.4,
    ignitionPoint_C: 363,
    flashPoint_C: 13
  }
};

const ASSET_TO_MATERIAL: Record<string, MaterialClassId> = {
  // Borosilicate glassware
  beaker: 'borosilicate_glass',
  beaker_50: 'borosilicate_glass',
  beaker_100: 'borosilicate_glass',
  beaker_250: 'borosilicate_glass',
  beaker_500: 'borosilicate_glass',
  erlenmeyer_flask: 'borosilicate_glass',
  test_tube: 'borosilicate_glass',
  graduated_cylinder: 'borosilicate_glass',
  gas_collector: 'borosilicate_glass',
  glass_rod: 'borosilicate_glass',
  dropper: 'borosilicate_glass',
  petri_dish: 'borosilicate_glass',
  glass_slide: 'borosilicate_glass',
  thermometer: 'borosilicate_glass',
  prism: 'borosilicate_glass',
  convex_lens: 'borosilicate_glass',
  mirror: 'borosilicate_glass',
  reagent_bottle: 'borosilicate_glass',
  // Alcohol
  alcohol_lamp: 'alcohol_fuel',
  // Paper / Filter
  funnel_filter: 'paper_filter',
  funnel: 'paper_filter',
  color_chart: 'paper_filter',
  // Wood / Plant
  plant_pot_soil: 'wood_plant',
  flower_anatomy: 'wood_plant',
  test_tube_rack: 'wood_plant',
  magnifying_glass: 'wood_plant',
  rock_specimens: 'wood_plant',
  // Plastic / Polymer
  cup: 'plastic_abs',
  syringe: 'plastic_abs',
  safety_goggles: 'plastic_abs',
  human_torso: 'plastic_abs',
  human_skeleton: 'plastic_abs',
  plant_cell: 'plastic_abs',
  gas_lighter: 'plastic_abs',
  flashlight: 'plastic_abs',
  globe: 'plastic_abs',
  sun_altitude_dome: 'plastic_abs',
  wind_arrow_system: 'plastic_abs',
  solar_earth_moon: 'plastic_abs',
  lab_cart: 'plastic_abs',
  cart: 'plastic_abs',
  battery_holder: 'plastic_abs',
  battery: 'plastic_abs',
  bulb_socket: 'plastic_abs',
  bulb: 'plastic_abs',
  circuit_switch: 'plastic_abs',
  switch: 'plastic_abs',
  wire_connector: 'plastic_abs',
  electric_motor: 'plastic_abs',
  // Ceramic / Lab instruments
  evaporating_dish: 'ceramic',
  electronic_scale: 'ceramic',
  scale: 'ceramic',
  hotplate: 'ceramic',
  microscope: 'metal_steel',
  telescope: 'metal_steel',
  // Metal
  tripod_gauze: 'metal_steel',
  spoon_spatula: 'metal_steel',
  bar_magnet: 'metal_steel',
  magnet: 'metal_steel',
  horseshoe_magnet: 'metal_steel',
  spring_scale: 'metal_steel',
  stand_weights: 'metal_steel',
  pulley_lever: 'metal_steel',
  balance_scale: 'metal_steel',
  compass: 'metal_steel',
  weather_vane: 'metal_steel',
  // Stone / Geology
  volcano_model: 'stone_mineral',
  fossil_sample: 'stone_mineral',
  strata_block: 'stone_mineral'
};

export function getMaterialProfileForAsset(assetIdOrType: string): MaterialThermalProfile {
  const matId = ASSET_TO_MATERIAL[assetIdOrType] ?? 'plastic_abs';
  return MATERIAL_PROFILES[matId];
}

export interface ThermalStepInput {
  tempC: number;
  ambientC?: number;
  heatPower_W: number; // Net external heating power delivered to this object (0..650W)
  directFlameContact: boolean;
  profile: MaterialThermalProfile;
  liquidMass_g: number; // Current liquid mass inside vessel (0 if empty or solid)
  liquidIsAlcohol?: boolean;
  dt_s: number;
}

export interface ThermalStepOutput {
  nextTempC: number;
  evaporated_g: number;
  isBoiling: boolean;
  isEvaporating: boolean;
  isMelting: boolean;
  shouldIgnite: boolean;
}

/**
 * Integrates gradual physical temperature change, Newton cooling, evaporative latent cooling,
 * liquid boiling/evaporation, plastic melting/softening, and ignition-point combustion!
 */
export function stepMaterialThermodynamics(input: ThermalStepInput): ThermalStepOutput {
  const ambientC = input.ambientC ?? 25;
  const dt = Math.min(0.1, Math.max(0.001, input.dt_s));
  const { profile, liquidMass_g } = input;

  const liquidSpecificHeat = input.liquidIsAlcohol ? 2.44 : 4.184;
  const boilingPt = input.liquidIsAlcohol ? 78.4 : profile.boilingPoint_C ?? 100;

  // Effective thermal capacity (time-compressed 12x for engaging classroom observation while preserving true relative inertia!)
  const realHeatCap_J_K = profile.baseMass_g * profile.specificHeat_J_gK + Math.max(0, liquidMass_g) * liquidSpecificHeat;
  const effectiveCap = Math.max(18, realHeatCap_J_K / 14);

  // Newton's Law of Cooling back toward ambient 25°C
  const coolingCoeff = 0.55 + profile.thermalConductivity * 0.45;
  const coolingLoss_W = coolingCoeff * (input.tempC - ambientC);

  let netPower_W = input.heatPower_W * (0.55 + profile.thermalConductivity * 0.45) - coolingLoss_W;

  // Latent heat clamping & gradual evaporation when vessel holds liquid!
  let evaporated_g = 0;
  let isEvaporating = false;
  let isBoiling = false;

  if (liquidMass_g > 0.05) {
    if (input.tempC >= 58) {
      isEvaporating = true;
      const fracToBoil = Math.max(0, Math.min(1, (input.tempC - 58) / Math.max(10, boilingPt - 58)));
      // Gradual evaporation below boiling, rapid vigorous boil-off at boiling point!
      const baseRate_g_s = 0.35 + fracToBoil * fracToBoil * 4.8 + (input.tempC >= boilingPt - 1.5 ? Math.max(0, input.heatPower_W * 0.018) : 0);
      evaporated_g = Math.min(liquidMass_g, baseRate_g_s * dt);
    }
    if (input.tempC >= boilingPt - 1.5 && input.heatPower_W > 15) {
      isBoiling = true;
      // While liquid remains, phase-change latent heat caps temperature near boiling point!
      netPower_W = Math.min(netPower_W, 0);
    }
  }

  let nextTempC = input.tempC + (netPower_W / effectiveCap) * dt;
  if (liquidMass_g > 0.2 && nextTempC > boilingPt) {
    nextTempC = boilingPt;
  }
  nextTempC = Math.max(ambientC - 5, Math.min(520, nextTempC));

  const isMelting = profile.meltingPoint_C !== null && nextTempC >= profile.meltingPoint_C;
  const ignitionThresh =
    input.directFlameContact && profile.flashPoint_C !== null
      ? profile.flashPoint_C
      : profile.ignitionPoint_C;
  const shouldIgnite = ignitionThresh !== null && nextTempC >= ignitionThresh;

  return {
    nextTempC,
    evaporated_g,
    isBoiling,
    isEvaporating,
    isMelting,
    shouldIgnite
  };
}

/**
 * Real Borosilicate Laboratory Glass Thermal Shock Constants & Evaluator:
 * - Standard Pyrex / Borosilicate 3.3 lab glass survives normal boiling (100°C) with water safely.
 * - Dry empty glass warning begins at >= 160°C.
 * - Thermal shock shattering occurs when:
 *     (a) Dry empty glass is heated directly by an open flame past >= 260°C (steep uneven bottom-to-rim gradient), OR
 *     (b) Cold liquid is poured into a hot glass vessel (>= 185°C) with sudden temperature drop ΔT >= 150°C!
 */
export const GLASS_DRY_WARN_C = 160;
export const GLASS_SHATTER_DRY_C = 260;
export const GLASS_THERMAL_SHOCK_MIN_C = 185;
export const GLASS_THERMAL_SHOCK_DELTA_C = 150;

export interface GlassThermalShockResult {
  status: 'safe' | 'overheat_warning' | 'shattered';
  reasonKo: string | null;
  deltaT_C: number;
}

export function evaluateGlassThermalShock(params: {
  materialId: MaterialClassId;
  glassTempC: number;
  isEmptyGlass: boolean;
  directFlameContact: boolean;
  incomingLiquidTempC?: number | null;
}): GlassThermalShockResult {
  if (params.materialId !== 'borosilicate_glass') {
    return { status: 'safe', reasonKo: null, deltaT_C: 0 };
  }

  // Case A: Cold liquid poured into hot glass vessel (ΔT >= 150°C at glass >= 185°C)
  if (params.incomingLiquidTempC !== undefined && params.incomingLiquidTempC !== null) {
    const deltaT = params.glassTempC - params.incomingLiquidTempC;
    if (params.glassTempC >= GLASS_THERMAL_SHOCK_MIN_C && deltaT >= GLASS_THERMAL_SHOCK_DELTA_C) {
      return {
        status: 'shattered',
        deltaT_C: Number(deltaT.toFixed(1)),
        reasonKo: `💥 유리 비커 열충격 파손! ${params.glassTempC.toFixed(0)}℃로 달궈진 유리에 ${params.incomingLiquidTempC.toFixed(0)}℃ 차가운 용액을 부어 급격한 온도 차(ΔT ${deltaT.toFixed(0)}℃ ≥ 150℃)로 유리가 깨졌습니다!`
      };
    }
  }

  // Case B: Empty dry glass vessel continuously heated directly on flame/hotplate >= 260°C
  if (params.isEmptyGlass && params.glassTempC >= GLASS_SHATTER_DRY_C && params.directFlameContact) {
    return {
      status: 'shattered',
      deltaT_C: Number((params.glassTempC - 25).toFixed(1)),
      reasonKo: `💥 유리 비커 열충격 파손! 물이 없는 빈 비커가 불꽃 위에서 ${params.glassTempC.toFixed(0)}℃(260℃ 이상)까지 과열되면서 유리 안팎의 급격한 팽창 차이로 깨졌습니다!`
    };
  }

  // Case C: Empty dry glass overheat caution >= 160°C
  if (params.isEmptyGlass && params.glassTempC >= GLASS_DRY_WARN_C) {
    return {
      status: 'overheat_warning',
      deltaT_C: Number((params.glassTempC - 25).toFixed(1)),
      reasonKo: `⚠️ 빈 비커 과열 주의 (${params.glassTempC.toFixed(0)}℃)! 260℃ 이상 계속 가열하거나 찬물을 부으면 열충격으로 유리가 깨집니다!`
    };
  }

  return { status: 'safe', reasonKo: null, deltaT_C: 0 };
}
