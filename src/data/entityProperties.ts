/**
 * Internal Physical & Chemical Entity Property Registry (for simulation physics & future scripting).
 * NOTE: Intentionally internal engine data — NOT rendered directly as raw metadata in student UI.
 *
 * Encodes per-tool and per-substance physical truth:
 *  - material composition & state of matter (solid / liquid / gas / plasma_flame)
 *  - thermal & flame attributes (isFlameOrHeatSource, isFlammable, ignitionPoint_C)
 *  - magnetism (isMagnetic, isFerromagnetic, magneticStrength)
 *  - mass (g) & bounding size (m) -> determines whether magnets pull an object or whether it stays put from weight!
 *  - aerodynamics (windBlowThreshold_m_s, canContainLightObjects)
 *  - interactivity (requiresInteraction, interactionEffects)
 */

export type EntityMaterialKind =
  | 'glass'
  | 'ferromagnetic_metal'
  | 'nonmagnetic_metal'
  | 'plastic'
  | 'wood'
  | 'ceramic'
  | 'paper'
  | 'water_solution'
  | 'mineral'
  | 'organic'
  | 'composite';

export type MatterStateKind = 'solid' | 'liquid' | 'gas' | 'plasma_flame';

export type InteractionEffectKind =
  | 'pour_liquid'
  | 'contain_material'
  | 'heat_transfer'
  | 'ignite_flame'
  | 'magnetic_field'
  | 'magnetic_pull_target'
  | 'compass_deflect'
  | 'wind_generate'
  | 'wind_blow_target'
  | 'measure_mass'
  | 'measure_temp'
  | 'optical_zoom'
  | 'optical_refract'
  | 'circuit_power'
  | 'circuit_load'
  | 'circuit_switch'
  | 'filter_mixture'
  | 'evaporate_liquid'
  | 'mechanical_motion'
  | 'pneumatic_compress'
  | 'anatomy_inspect';

export interface EntityPhysicalProperties {
  id: string;
  material: EntityMaterialKind;
  stateOfMatter: MatterStateKind;
  isFlameOrHeatSource: boolean;
  isFlammable: boolean;
  ignitionPoint_C: number | null;
  isMagnetic: boolean;
  isFerromagnetic: boolean;
  magneticStrength: number; // 0 for non-magnets; 0.8..1.5 for magnets
  mass_g: number;
  size_m: { w: number; h: number; d: number };
  requiresInteraction: boolean;
  interactionEffects: InteractionEffectKind[];
  windBlowThreshold_m_s: number | null; // null = too heavy to blow away
  canContainLightObjects: boolean;
}

const DEFAULT_SOLID_PROP: EntityPhysicalProperties = {
  id: 'default',
  material: 'composite',
  stateOfMatter: 'solid',
  isFlameOrHeatSource: false,
  isFlammable: false,
  ignitionPoint_C: null,
  isMagnetic: false,
  isFerromagnetic: false,
  magneticStrength: 0,
  mass_g: 180,
  size_m: { w: 0.12, h: 0.14, d: 0.12 },
  requiresInteraction: false,
  interactionEffects: [],
  windBlowThreshold_m_s: null,
  canContainLightObjects: false
};

export const ENTITY_PROPERTIES_REGISTRY: Record<string, EntityPhysicalProperties> = {
  // === 1. Glassware & Vessels (물질 영역 용기) ===
  beaker: {
    id: 'beaker',
    material: 'glass',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: false,
    isFerromagnetic: false,
    magneticStrength: 0,
    mass_g: 115,
    size_m: { w: 0.085, h: 0.11, d: 0.085 },
    requiresInteraction: true,
    interactionEffects: ['contain_material', 'pour_liquid', 'heat_transfer'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: true
  },
  beaker_50: {
    id: 'beaker_50',
    material: 'glass',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: false,
    isFerromagnetic: false,
    magneticStrength: 0,
    mass_g: 42,
    size_m: { w: 0.048, h: 0.068, d: 0.048 },
    requiresInteraction: true,
    interactionEffects: ['contain_material', 'pour_liquid', 'heat_transfer'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: true
  },
  beaker_100: {
    id: 'beaker_100',
    material: 'glass',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: false,
    isFerromagnetic: false,
    magneticStrength: 0,
    mass_g: 68,
    size_m: { w: 0.06, h: 0.088, d: 0.06 },
    requiresInteraction: true,
    interactionEffects: ['contain_material', 'pour_liquid', 'heat_transfer'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: true
  },
  beaker_250: {
    id: 'beaker_250',
    material: 'glass',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: false,
    isFerromagnetic: false,
    magneticStrength: 0,
    mass_g: 115,
    size_m: { w: 0.082, h: 0.115, d: 0.082 },
    requiresInteraction: true,
    interactionEffects: ['contain_material', 'pour_liquid', 'heat_transfer'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: true
  },
  beaker_500: {
    id: 'beaker_500',
    material: 'glass',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: false,
    isFerromagnetic: false,
    magneticStrength: 0,
    mass_g: 185,
    size_m: { w: 0.102, h: 0.145, d: 0.102 },
    requiresInteraction: true,
    interactionEffects: ['contain_material', 'pour_liquid', 'heat_transfer'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: true
  },
  cup: {
    id: 'cup',
    material: 'glass',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: false,
    isFerromagnetic: false,
    magneticStrength: 0,
    mass_g: 65,
    size_m: { w: 0.068, h: 0.085, d: 0.068 },
    requiresInteraction: true,
    interactionEffects: ['contain_material', 'pour_liquid'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: true
  },
  erlenmeyer_flask: {
    id: 'erlenmeyer_flask',
    material: 'glass',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: false,
    isFerromagnetic: false,
    magneticStrength: 0,
    mass_g: 130,
    size_m: { w: 0.095, h: 0.15, d: 0.095 },
    requiresInteraction: true,
    interactionEffects: ['contain_material', 'pour_liquid', 'heat_transfer'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: true
  },
  test_tube: {
    id: 'test_tube',
    material: 'glass',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: false,
    isFerromagnetic: false,
    magneticStrength: 0,
    mass_g: 24,
    size_m: { w: 0.024, h: 0.16, d: 0.024 },
    requiresInteraction: true,
    interactionEffects: ['contain_material', 'heat_transfer'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: true
  },
  evaporating_dish: {
    id: 'evaporating_dish',
    material: 'ceramic',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: false,
    isFerromagnetic: false,
    magneticStrength: 0,
    mass_g: 82,
    size_m: { w: 0.105, h: 0.042, d: 0.105 },
    requiresInteraction: true,
    interactionEffects: ['contain_material', 'evaporate_liquid', 'heat_transfer'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: true
  },
  petri_dish: {
    id: 'petri_dish',
    material: 'glass',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: false,
    isFerromagnetic: false,
    magneticStrength: 0,
    mass_g: 46,
    size_m: { w: 0.095, h: 0.025, d: 0.095 },
    requiresInteraction: true,
    interactionEffects: ['contain_material'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: true
  },
  reagent_bottle: {
    id: 'reagent_bottle',
    material: 'glass',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: false,
    isFerromagnetic: false,
    magneticStrength: 0,
    mass_g: 210,
    size_m: { w: 0.072, h: 0.18, d: 0.072 },
    requiresInteraction: true,
    interactionEffects: ['contain_material', 'pour_liquid'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: false
  },
  funnel: {
    id: 'funnel',
    material: 'glass',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: false,
    isFerromagnetic: false,
    magneticStrength: 0,
    mass_g: 95,
    size_m: { w: 0.12, h: 0.24, d: 0.12 },
    requiresInteraction: true,
    interactionEffects: ['filter_mixture'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: false
  },
  funnel_filter: {
    id: 'funnel_filter',
    material: 'composite',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: true,
    ignitionPoint_C: 233,
    isMagnetic: false,
    isFerromagnetic: true, // Ring stand has steel rod, but very heavy -> stays put!
    magneticStrength: 0,
    mass_g: 540,
    size_m: { w: 0.16, h: 0.28, d: 0.14 },
    requiresInteraction: true,
    interactionEffects: ['filter_mixture'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: false
  },

  // === 2. Magnets & Ferromagnetic / Non-Magnetic Metals ===
  magnet: {
    id: 'magnet',
    material: 'ferromagnetic_metal',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: true,
    isFerromagnetic: true,
    magneticStrength: 1.0,
    mass_g: 95,
    size_m: { w: 0.14, h: 0.025, d: 0.032 },
    requiresInteraction: true,
    interactionEffects: ['magnetic_field'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: false
  },
  bar_magnet: {
    id: 'bar_magnet',
    material: 'ferromagnetic_metal',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: true,
    isFerromagnetic: true,
    magneticStrength: 1.05,
    mass_g: 98,
    size_m: { w: 0.14, h: 0.025, d: 0.032 },
    requiresInteraction: true,
    interactionEffects: ['magnetic_field'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: false
  },
  horseshoe_magnet: {
    id: 'horseshoe_magnet',
    material: 'ferromagnetic_metal',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: true,
    isFerromagnetic: true,
    magneticStrength: 1.3,
    mass_g: 135,
    size_m: { w: 0.095, h: 0.026, d: 0.11 },
    requiresInteraction: true,
    interactionEffects: ['magnetic_field'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: false
  },
  steel_pins: {
    id: 'steel_pins',
    material: 'ferromagnetic_metal',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: false,
    isFerromagnetic: true,
    magneticStrength: 0,
    mass_g: 3.5, // Very light steel -> zips quickly to magnet!
    size_m: { w: 0.09, h: 0.015, d: 0.07 },
    requiresInteraction: false,
    interactionEffects: ['magnetic_pull_target'],
    windBlowThreshold_m_s: 11.5,
    canContainLightObjects: false
  },
  steel_clips: {
    id: 'steel_clips',
    material: 'ferromagnetic_metal',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: false,
    isFerromagnetic: true,
    magneticStrength: 0,
    mass_g: 8.5, // Light ferromagnetic clips & nails -> pulled cleanly to magnet!
    size_m: { w: 0.11, h: 0.014, d: 0.08 },
    requiresInteraction: false,
    interactionEffects: ['magnetic_pull_target'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: false
  },
  iron_filings: {
    id: 'iron_filings',
    material: 'ferromagnetic_metal',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: false,
    isFerromagnetic: true,
    magneticStrength: 0,
    mass_g: 42, // Inside sealed acrylic field tray -> aligns visually without sliding tray away
    size_m: { w: 0.24, h: 0.016, d: 0.18 },
    requiresInteraction: false,
    interactionEffects: ['magnetic_pull_target'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: false
  },
  spoon_spatula: {
    id: 'spoon_spatula',
    material: 'ferromagnetic_metal',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: false,
    isFerromagnetic: true,
    magneticStrength: 0,
    mass_g: 22, // Stainless-ferritic lab spoon -> pulled noticeably slower than light pins!
    size_m: { w: 0.16, h: 0.025, d: 0.025 },
    requiresInteraction: true,
    interactionEffects: ['magnetic_pull_target'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: false
  },
  tripod_gauze: {
    id: 'tripod_gauze',
    material: 'ferromagnetic_metal',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: false,
    isFerromagnetic: true,
    magneticStrength: 0,
    mass_g: 480, // Iron tripod: ferromagnetic BUT TOO HEAVY to be dragged by a small classroom magnet!
    size_m: { w: 0.16, h: 0.18, d: 0.16 },
    requiresInteraction: true,
    interactionEffects: ['heat_transfer'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: false
  },
  stand_weights: {
    id: 'stand_weights',
    material: 'ferromagnetic_metal',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: false,
    isFerromagnetic: true,
    magneticStrength: 0,
    mass_g: 680, // Heavy iron stand & weights -> stays stationary due to high mass!
    size_m: { w: 0.18, h: 0.34, d: 0.15 },
    requiresInteraction: true,
    interactionEffects: ['measure_mass'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: false
  },
  compass: {
    id: 'compass',
    material: 'composite',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: true,
    isFerromagnetic: false,
    magneticStrength: 0.05,
    mass_g: 32,
    size_m: { w: 0.068, h: 0.025, d: 0.068 },
    requiresInteraction: false,
    interactionEffects: ['compass_deflect'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: false
  },

  // === 3. Heat & Flame Sources ===
  hotplate: {
    id: 'hotplate',
    material: 'nonmagnetic_metal',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: true,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: false,
    isFerromagnetic: false,
    magneticStrength: 0,
    mass_g: 960,
    size_m: { w: 0.22, h: 0.09, d: 0.22 },
    requiresInteraction: true,
    interactionEffects: ['heat_transfer'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: false
  },
  alcohol_lamp: {
    id: 'alcohol_lamp',
    material: 'glass',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: true,
    isFlammable: true,
    ignitionPoint_C: 363,
    isMagnetic: false,
    isFerromagnetic: false,
    magneticStrength: 0,
    mass_g: 165,
    size_m: { w: 0.09, h: 0.15, d: 0.09 },
    requiresInteraction: true,
    interactionEffects: ['ignite_flame', 'heat_transfer'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: false
  },
  gas_lighter: {
    id: 'gas_lighter',
    material: 'plastic',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: true,
    isFlammable: true,
    ignitionPoint_C: 320,
    isMagnetic: false,
    isFerromagnetic: false,
    magneticStrength: 0,
    mass_g: 48,
    size_m: { w: 0.04, h: 0.18, d: 0.04 },
    requiresInteraction: true,
    interactionEffects: ['ignite_flame'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: false
  },

  // === 4. Wind, Pneumatics & Light Blowable Materials ===
  wind_blower: {
    id: 'wind_blower',
    material: 'plastic',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: false,
    isFerromagnetic: false,
    magneticStrength: 0,
    mass_g: 520,
    size_m: { w: 0.16, h: 0.22, d: 0.15 },
    requiresInteraction: true,
    interactionEffects: ['wind_generate'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: false
  },
  syringe: {
    id: 'syringe',
    material: 'plastic',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: true,
    ignitionPoint_C: 350,
    isMagnetic: false,
    isFerromagnetic: false,
    magneticStrength: 0,
    mass_g: 18,
    size_m: { w: 0.16, h: 0.045, d: 0.045 },
    requiresInteraction: true,
    interactionEffects: ['pneumatic_compress', 'wind_generate'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: false
  },
  paper_pieces: {
    id: 'paper_pieces',
    material: 'paper',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: true,
    ignitionPoint_C: 233,
    isMagnetic: false,
    isFerromagnetic: false,
    magneticStrength: 0,
    mass_g: 0.8, // Ultra-light paper -> easily blows away unless contained or shielded!
    size_m: { w: 0.12, h: 0.008, d: 0.09 },
    requiresInteraction: false,
    interactionEffects: ['wind_blow_target'],
    windBlowThreshold_m_s: 1.2,
    canContainLightObjects: false
  },
  powder_pile: {
    id: 'powder_pile',
    material: 'mineral',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: false,
    isFerromagnetic: false,
    magneticStrength: 0,
    mass_g: 4.0, // Loose powder mound -> blows & scatters if exposed to wind!
    size_m: { w: 0.11, h: 0.03, d: 0.11 },
    requiresInteraction: false,
    interactionEffects: ['wind_blow_target'],
    windBlowThreshold_m_s: 1.6,
    canContainLightObjects: false
  },

  // === 5. Mechanical, Measurement, Electrical & Optical Instruments ===
  cart: {
    id: 'cart',
    material: 'plastic',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: false,
    isFerromagnetic: false,
    magneticStrength: 0,
    mass_g: 150,
    size_m: { w: 0.24, h: 0.09, d: 0.14 },
    requiresInteraction: true,
    interactionEffects: ['mechanical_motion', 'wind_blow_target'],
    windBlowThreshold_m_s: 2.0,
    canContainLightObjects: false
  },
  scale: {
    id: 'scale',
    material: 'composite',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: false,
    isFerromagnetic: false,
    magneticStrength: 0,
    mass_g: 850,
    size_m: { w: 0.21, h: 0.07, d: 0.21 },
    requiresInteraction: true,
    interactionEffects: ['measure_mass'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: false
  },
  electronic_scale: {
    id: 'electronic_scale',
    material: 'composite',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: false,
    isFerromagnetic: false,
    magneticStrength: 0,
    mass_g: 920,
    size_m: { w: 0.20, h: 0.12, d: 0.20 },
    requiresInteraction: true,
    interactionEffects: ['measure_mass'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: false
  },
  thermometer: {
    id: 'thermometer',
    material: 'glass',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: false,
    isFerromagnetic: false,
    magneticStrength: 0,
    mass_g: 25,
    size_m: { w: 0.025, h: 0.24, d: 0.025 },
    requiresInteraction: true,
    interactionEffects: ['measure_temp'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: false
  },
  dropper: {
    id: 'dropper',
    material: 'glass',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: false,
    isFerromagnetic: false,
    magneticStrength: 0,
    mass_g: 12,
    size_m: { w: 0.025, h: 0.17, d: 0.025 },
    requiresInteraction: true,
    interactionEffects: ['pour_liquid'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: false
  },
  microscope: {
    id: 'microscope',
    material: 'nonmagnetic_metal',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: false,
    isFerromagnetic: false,
    magneticStrength: 0,
    mass_g: 1850,
    size_m: { w: 0.18, h: 0.35, d: 0.22 },
    requiresInteraction: true,
    interactionEffects: ['optical_zoom'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: false
  },
  prism: {
    id: 'prism',
    material: 'glass',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: false,
    isFerromagnetic: false,
    magneticStrength: 0,
    mass_g: 140,
    size_m: { w: 0.08, h: 0.075, d: 0.08 },
    requiresInteraction: true,
    interactionEffects: ['optical_refract'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: false
  },
  battery: {
    id: 'battery',
    material: 'composite',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: false,
    isFerromagnetic: true, // Steel AA casing, medium mass
    magneticStrength: 0,
    mass_g: 68,
    size_m: { w: 0.11, h: 0.045, d: 0.05 },
    requiresInteraction: true,
    interactionEffects: ['circuit_power'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: false
  },
  bulb: {
    id: 'bulb',
    material: 'glass',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: false,
    isFerromagnetic: false,
    magneticStrength: 0,
    mass_g: 32,
    size_m: { w: 0.08, h: 0.09, d: 0.08 },
    requiresInteraction: true,
    interactionEffects: ['circuit_load'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: false
  },
  switch: {
    id: 'switch',
    material: 'composite',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: false,
    isFerromagnetic: false,
    magneticStrength: 0,
    mass_g: 45,
    size_m: { w: 0.11, h: 0.05, d: 0.06 },
    requiresInteraction: true,
    interactionEffects: ['circuit_switch'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: false
  },
  resistor_kit: {
    id: 'resistor_kit',
    material: 'ceramic',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: false,
    isFerromagnetic: false,
    magneticStrength: 0,
    mass_g: 36,
    size_m: { w: 0.11, h: 0.045, d: 0.056 },
    requiresInteraction: true,
    interactionEffects: ['circuit_load'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: false
  },
  plant_cell: {
    id: 'plant_cell',
    material: 'plastic',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: false,
    isFerromagnetic: false,
    magneticStrength: 0,
    mass_g: 260,
    size_m: { w: 0.2, h: 0.22, d: 0.2 },
    requiresInteraction: true,
    interactionEffects: ['anatomy_inspect'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: false
  },
  flower_anatomy: {
    id: 'flower_anatomy',
    material: 'plastic',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: false,
    isFerromagnetic: false,
    magneticStrength: 0,
    mass_g: 210,
    size_m: { w: 0.18, h: 0.25, d: 0.18 },
    requiresInteraction: true,
    interactionEffects: ['anatomy_inspect'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: false
  },

  // === 6. Core Chemical Substances (고체 · 액체 · 기체 · 불꽃) ===
  H2O: {
    id: 'H2O',
    material: 'water_solution',
    stateOfMatter: 'liquid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: false,
    isFerromagnetic: false,
    magneticStrength: 0,
    mass_g: 100,
    size_m: { w: 0.05, h: 0.05, d: 0.05 },
    requiresInteraction: false,
    interactionEffects: ['pour_liquid', 'evaporate_liquid'],
    windBlowThreshold_m_s: null,
    canContainLightObjects: false
  },
  CO2: {
    id: 'CO2',
    material: 'composite',
    stateOfMatter: 'gas',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: false,
    isFerromagnetic: false,
    magneticStrength: 0,
    mass_g: 0.2,
    size_m: { w: 0.05, h: 0.05, d: 0.05 },
    requiresInteraction: false,
    interactionEffects: [],
    windBlowThreshold_m_s: 0.5,
    canContainLightObjects: false
  },
  NaCl: {
    id: 'NaCl',
    material: 'mineral',
    stateOfMatter: 'solid',
    isFlameOrHeatSource: false,
    isFlammable: false,
    ignitionPoint_C: null,
    isMagnetic: false,
    isFerromagnetic: false,
    magneticStrength: 0,
    mass_g: 5,
    size_m: { w: 0.03, h: 0.015, d: 0.03 },
    requiresInteraction: false,
    interactionEffects: ['wind_blow_target'],
    windBlowThreshold_m_s: 2.2,
    canContainLightObjects: false
  },
  ALCOHOL_FLAME: {
    id: 'ALCOHOL_FLAME',
    material: 'composite',
    stateOfMatter: 'plasma_flame',
    isFlameOrHeatSource: true,
    isFlammable: true,
    ignitionPoint_C: 363,
    isMagnetic: false,
    isFerromagnetic: false,
    magneticStrength: 0,
    mass_g: 0,
    size_m: { w: 0.03, h: 0.08, d: 0.03 },
    requiresInteraction: false,
    interactionEffects: ['heat_transfer', 'ignite_flame'],
    windBlowThreshold_m_s: 6.5,
    canContainLightObjects: false
  }
};

/**
 * Looks up physical & chemical properties for any engine apparatus, manifest tool, or substance ID.
 * Falls back cleanly using domain heuristics so every item in the lab always has physically honest traits.
 */
export function getEntityProperties(id: string): EntityPhysicalProperties {
  if (ENTITY_PROPERTIES_REGISTRY[id]) {
    return ENTITY_PROPERTIES_REGISTRY[id];
  }
  const lower = id.toLowerCase();
  if (lower.includes('magnet')) {
    return { ...ENTITY_PROPERTIES_REGISTRY.bar_magnet, id };
  }
  if (lower.includes('beaker') || lower.includes('flask') || lower.includes('cylinder')) {
    return { ...ENTITY_PROPERTIES_REGISTRY.beaker_250, id };
  }
  if (lower.includes('pin') || lower.includes('clip') || lower.includes('nail') || lower.includes('iron')) {
    return { ...ENTITY_PROPERTIES_REGISTRY.steel_clips, id };
  }
  if (lower.includes('paper') || lower.includes('filter')) {
    return { ...ENTITY_PROPERTIES_REGISTRY.paper_pieces, id };
  }
  if (lower.includes('scale') || lower.includes('balance')) {
    return { ...ENTITY_PROPERTIES_REGISTRY.electronic_scale, id };
  }
  return { ...DEFAULT_SOLID_PROP, id };
}

/**
 * Evaluates whether a classroom magnet can physically pull an object across the bench
 * based on its ferromagnetic property AND its real mass (g)!
 * - Non-ferromagnetic => 'immune'
 * - Ferromagnetic & light (mass_g <= 120g) => 'pulled' (faster acceleration for lighter items!)
 * - Ferromagnetic & heavy (mass_g > 120g) => 'too_heavy_stationary'
 */
export function evaluateMagneticResponse(
  targetId: string,
  magnetStrength = 1.0,
  dist_m = 0.2
): {
  outcome: 'immune' | 'pulled' | 'too_heavy_stationary';
  pullSpeed_m_s: number;
  mass_g: number;
} {
  const props = getEntityProperties(targetId);
  if (!props.isFerromagnetic || props.isMagnetic) {
    return { outcome: 'immune', pullSpeed_m_s: 0, mass_g: props.mass_g };
  }
  if (props.mass_g > 120) {
    return { outcome: 'too_heavy_stationary', pullSpeed_m_s: 0, mass_g: props.mass_g };
  }
  // Inverse-square magnetic force divided by mass inertia (lighter pins zip faster than heavier spatula!)
  const massFactor = Math.max(0.22, Math.min(2.4, 18 / Math.max(2.5, props.mass_g)));
  const pullSpeed_m_s = Math.min(1.15, ((0.036 * magnetStrength) / (dist_m * dist_m + 0.02)) * massFactor);
  return { outcome: 'pulled', pullSpeed_m_s, mass_g: props.mass_g };
}
