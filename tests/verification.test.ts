import assert from 'node:assert/strict';
import {
  generateAstronomyTeacherReview,
  generateEarthTeacherReview,
  generateLifeTeacherReview,
  generateTeacherRubricReview
} from '../src/core/assessment.ts';
import {
  AstronomyEngine,
  buildDailyObservationCurve,
  buildMonthlySolarTable,
  buildMoonDateDataset,
  computeAstronomyMetrics
} from '../src/core/astronomy.ts';
import { ALL_TASKS, toStudentTaskView } from '../src/core/catalog.ts';
import {
  describeDissolutionAndMixtureState,
  formatSpeciesAmountForStudent,
  isLiquidSpecies,
  lookupVerifiedSolutionDensity,
  verifyAllEquationsBalanced
} from '../src/core/chemistry.ts';
import { ClassroomStore } from '../src/core/classroom.ts';
import { DEFAULT_CIRCUIT_CONFIG, solveCircuitCorner } from '../src/core/circuitSim.ts';
import {
  createPresetCircuitBoard,
  solveCircuitGraph
} from '../src/core/circuitGraphSolver.ts';
import {
  generateDemoSketchStrokes,
  recognizeSketchToCircuit
} from '../src/core/sketchCircuitParser.ts';
import {
  ENTITY_PROPERTIES_REGISTRY,
  evaluateMagneticResponse,
  getEntityProperties
} from '../src/data/entityProperties.ts';
import {
  createDefaultMicroscopeState,
  evaluateMicroscopeOptics,
  MICROSCOPE_SPECIMENS
} from '../src/core/microscopeSim.ts';
import { computeWindCartAccel_m_s2, evaluateWindOnTarget } from '../src/core/windPhysics.ts';
import { DEFAULT_APP_SETTINGS, SettingsStore } from '../src/core/settingsStore.ts';
import {
  equatorialToKoreaAltAz,
  getVisibleKoreaConstellations,
  KOREA_CONSTELLATIONS,
  SOLAR_MOONS,
  SOLAR_SYSTEM_BODIES
} from '../src/core/solarSystemData.ts';
import { SoundManager } from '../src/core/soundManager.ts';
import { parseToolChat } from '../src/core/commandParser.ts';
import {
  ATMO_DROPLET_ZONES,
  computeClassroomMetrics,
  computeErosionMetrics,
  computeTideMetrics,
  EarthEngine,
  ROCK_SPECIMENS,
  WEATHER_MAP_DAYS
} from '../src/core/earth.ts';
import {
  analyzeFoodWeb,
  evaluateContactTrace,
  evaluateElbowAnatomy,
  evaluatePlantGrowth,
  evaluateRespiratoryModel,
  LifeEngine,
  MICRO_SPECIMENS
} from '../src/core/life.ts';
import { ScienceLabEngine } from '../src/core/engine.ts';
import {
  computeGasContainerState,
  computeOpticsAngles,
  computeStringFrequency_Hz,
  getContentsMass_g,
  getRecursiveTotalMass_g,
  getSystemContentsMass_g,
  kelvinToCelsius
} from '../src/core/physics.ts';

let passed = 0;
function test(name: string, fn: () => void): void {
  fn();
  passed += 1;
  console.log(`  [PASS] ${name}`);
}

console.log('=== Science Simulate v2 · Functional & Scientific Verification ===');

// 1. Catalog & Student/Teacher Security Boundary
test('86 tasks catalog integrity & student rubric isolation', () => {
  assert.equal(ALL_TASKS.length, 86);
  assert.equal(new Set(ALL_TASKS.map((t) => t.id)).size, 86);
  const studentView = toStudentTaskView('6-1-01') as unknown as Record<string, unknown>;
  assert.equal(studentView.h, undefined);
  assert.equal(studentView.m, undefined);
  assert.equal(studentView.low, undefined);
  assert.equal(studentView.p, undefined);
  assert.ok(typeof studentView.question === 'string' && studentView.question.length > 0);
});

// 2. Chemistry 16 equations balance check
test('16 chemical equations atom & charge balance (C01-C16)', () => {
  assert.equal(verifyAllEquationsBalanced(), 16);
});

// 3. 00_README.md Acceptance Test A1: C01 + CO2 volume + Mass conservation + Cart acceleration
test('A1: C01 reaction mass, 73.4 mL CO2 at 25°C 1atm, cart accel ~2.85 m/s², ID preservation', () => {
  const engine = new ScienceLabEngine();
  // Add 5 mmol C2H4O2, then 3 mmol NaHCO3 into beaker-1 (which has 150 g water, 50 g tare, mounted on cart-1 150 g tare)
  let r = engine.execute({
    action: 'set_param',
    id: 'beaker-1',
    param: 'set_solute_mmol',
    speciesId: 'C2H4O2',
    value: 5
  });
  assert.equal(r.ok, true);

  // Before adding base, check initial contents + would-be base mass
  const preAcidMass = getContentsMass_g(r.state.objects.find((o) => o.id === 'beaker-1')!);
  assert.ok(Math.abs(preAcidMass - (150 + 5 * 0.060052)) < 1e-6);

  r = engine.execute({
    action: 'set_param',
    id: 'beaker-1',
    param: 'set_solute_mmol',
    speciesId: 'NaHCO3',
    value: 3
  });
  assert.equal(r.ok, true);

  const beaker = r.state.objects.find((o) => o.id === 'beaker-1')!;
  const cart = r.state.objects.find((o) => o.id === 'cart-1')!;
  const collector = r.state.objects.find((o) => o.id === 'gas-1')!;

  // Exact initial contents mass was 150.552281 g; CO2 lost = 0.13203 g; remaining = 150.420251 g
  assert.ok(Math.abs(r.state.environment.escapedGas_g - 0.13203) < 1e-6);
  assert.ok(Math.abs(getContentsMass_g(beaker) - 150.420251) < 1e-6);
  // Gas volume at 25°C, 1 atm ≈ 73.4 mL
  assert.ok(Math.abs((collector.meta.collectedGasVolume_mL ?? 0) - 73.39598655) < 0.05);
  // Total cart+beaker+contents = 350.420251 g -> 1 N net force => accel ≈ 2.8537 m/s²
  assert.ok(Math.abs(getRecursiveTotalMass_g('cart-1', r.state.objects) - 350.420251) < 1e-5);
  assert.ok(Math.abs((cart.meta.accel_m_s2 ?? 0) - 2.853716) < 0.01);
  // Same IDs preserved
  assert.equal(beaker.containerId, 'cart-1');

  // Force/Motion check: double total mass => half acceleration
  const accel1 = cart.meta.accel_m_s2!;
  r = engine.execute({
    action: 'add_species',
    to: 'beaker-1',
    speciesId: 'H2O',
    amount: 350.420251,
    unit: 'g'
  });
  assert.equal(r.ok, true);
  const accel2 = r.state.objects.find((o) => o.id === 'cart-1')!.meta.accel_m_s2!;
  assert.ok(Math.abs(accel2 - accel1 / 2) < 1e-4);
});

// 4. 00_README.md Acceptance Test A2: Zero solute => 0 CO2, Gas Temp only changes volume, Spawn/Move idempotent
test('A2: Zero reactant -> 0 CO2; gasTemp changes volume only; spawn/move never re-runs reaction', () => {
  const engine = new ScienceLabEngine();
  let r = engine.execute({
    action: 'set_param',
    id: 'beaker-1',
    param: 'set_solute_mmol',
    speciesId: 'C2H4O2',
    value: 5
  });
  r = engine.execute({
    action: 'set_param',
    id: 'beaker-1',
    param: 'set_solute_mmol',
    speciesId: 'NaHCO3',
    value: 0
  });
  assert.equal(r.state.environment.escapedGas_g, 0);

  // Trigger 3 mmol reaction
  r = engine.execute({
    action: 'set_param',
    id: 'beaker-1',
    param: 'set_solute_mmol',
    speciesId: 'NaHCO3',
    value: 3
  });
  const co2After = r.state.environment.escapedGas_g;
  const volAt25 = r.state.objects.find((o) => o.id === 'gas-1')!.meta.collectedGasVolume_mL!;

  // Change ONLY gas collector temperature to 35°C -> volume increases, mass untouched
  r = engine.execute({ action: 'set_param', id: 'gas-1', param: 'gasTemp_C', value: 35 });
  const volAt35 = r.state.objects.find((o) => o.id === 'gas-1')!.meta.collectedGasVolume_mL!;
  assert.ok(volAt35 > volAt25);
  assert.equal(r.state.environment.escapedGas_g, co2After);

  // Spawn tool & move object -> reaction does NOT re-execute!
  r = engine.execute({ action: 'spawn', apparatusType: 'beaker', count: 1 });
  r = engine.execute({
    action: 'move',
    id: 'scale-1',
    pose: { position: { x: 0.1, y: 0.04, z: 0.2 }, rotation: { x: 0, y: 0, z: 0 } }
  });
  assert.equal(r.state.environment.escapedGas_g, co2After);
});

// 5. 00_README.md Acceptance Test A3: Sand + Saltwater -> Filter -> Split Filtrate -> Evaporate One Side
test('A3: Sand+saltwater filtration -> filtrate split -> evaporate dish-1 only & strict mass conservation', () => {
  const engine = new ScienceLabEngine();
  const sysBefore = getSystemContentsMass_g(engine.getState().objects, engine.getState().environment);

  // Filter beaker-mix (100g water + 10g NaCl + 12g SiO2) -> funnel-1 -> dish-1
  let r = engine.execute({ action: 'filter', id: 'funnel-1', from: 'beaker-mix', to: 'dish-1' });
  assert.equal(r.ok, true);

  const funnel = r.state.objects.find((o) => o.id === 'funnel-1')!;
  const dish1 = r.state.objects.find((o) => o.id === 'dish-1')!;
  assert.ok(Math.abs(getContentsMass_g(funnel) - 12) < 1e-6);
  assert.ok(funnel.contents.every((c) => c.speciesId === 'SiO2'));
  assert.ok(Math.abs(getContentsMass_g(dish1) - 110) < 1e-6);
  assert.ok(dish1.contents.every((c) => c.speciesId !== 'SiO2'));

  // Split filtrate equally: transfer 55 g from dish-1 to dish-2
  r = engine.execute({ action: 'transfer', from: 'dish-1', to: 'dish-2', amount: 55, unit: 'g' });
  assert.equal(r.ok, true);
  assert.ok(Math.abs(getContentsMass_g(r.state.objects.find((o) => o.id === 'dish-1')!) - 55) < 1e-6);
  assert.ok(Math.abs(getContentsMass_g(r.state.objects.find((o) => o.id === 'dish-2')!) - 55) < 1e-6);

  // Evaporate ONLY dish-1
  r = engine.execute({ action: 'evaporate', id: 'dish-1', value: 1.0 });
  assert.equal(r.ok, true);
  const d1After = r.state.objects.find((o) => o.id === 'dish-1')!;
  const d2After = r.state.objects.find((o) => o.id === 'dish-2')!;
  assert.ok(Math.abs(getContentsMass_g(d1After) - 5) < 1e-6);
  assert.equal(d1After.contents[0].speciesId, 'NaCl');
  assert.equal(d1After.contents[0].phase, 'solid'); // crystallized!
  assert.ok(Math.abs(getContentsMass_g(d2After) - 55) < 1e-6); // untouched!
  assert.ok(Math.abs(r.state.environment.evaporatedWater_g - 50) < 1e-6);

  // Global mass conservation check
  const sysAfter = getSystemContentsMass_g(r.state.objects, r.state.environment);
  assert.ok(Math.abs(sysAfter - sysBefore) < 1e-6);

  // Anti-hallucination: unverified density range returns null instead of fabricated value!
  const unverified = lookupVerifiedSolutionDensity([
    { speciesId: 'H2O', phase: 'liquid', mmol: 1000, mass_g: 18, originId: 't' },
    { speciesId: 'C12H22O11', phase: 'aqueous', mmol: 100, mass_g: 34.23, originId: 't' } // > 50 wt%
  ]);
  assert.equal(unverified.status, 'unverified_range');
  assert.equal(unverified.density_g_mL, null);
  assert.equal(unverified.refractiveIndex, null);
});

// 6. 00_README.md Acceptance Test A4: Circuit -> Verified Hotplate & Safety Guard
test('A4: Circuit blocks terminal-in-liquid & short circuit; powers verified hotplate -> heats water', () => {
  const engine = new ScienceLabEngine();
  let r = engine.execute({ action: 'spawn', apparatusType: 'battery', count: 1 });
  const batId = r.state.objects.at(-1)!.id;
  r = engine.execute({ action: 'spawn', apparatusType: 'switch', count: 1 });
  const swId = r.state.objects.at(-1)!.id;

  // Attempt to connect battery directly to beaker-1 -> MUST BE BLOCKED!
  const blockedLiq = engine.execute({ action: 'connect', from: batId, to: 'beaker-1' });
  assert.equal(blockedLiq.ok, false);
  assert.equal(blockedLiq.code, 'liquid_contact_blocked');

  // Attempt short circuit (battery <-> closed switch <-> battery with no load) -> MUST BE BLOCKED!
  engine.execute({ action: 'connect', from: batId, to: swId });
  // Connect second leg to create zero-load loop using a second battery
  r = engine.execute({ action: 'spawn', apparatusType: 'battery', count: 1 });
  const bat2Id = r.state.objects.at(-1)!.id;
  engine.execute({ action: 'connect', from: swId, to: bat2Id });
  engine.execute({ action: 'connect', from: bat2Id, to: batId });
  const blockedShort = engine.execute({ action: 'set_param', id: swId, param: 'switchClosed', value: true });
  assert.equal(blockedShort.ok, false);
  assert.equal(blockedShort.code, 'short_circuit_blocked');

  // Valid verified hotplate heating: put water in dish-1 (mounted on hotplate-1), power hotplate -> temp rises!
  const eng2 = new ScienceLabEngine();
  eng2.execute({ action: 'add_species', to: 'dish-1', speciesId: 'H2O', amount: 50, unit: 'g' });
  const tempBefore = kelvinToCelsius(eng2.getState().objects.find((o) => o.id === 'dish-1')!.temp_K);
  eng2.execute({ action: 'set_param', id: 'hotplate-1', param: 'power_W', value: 250 });
  eng2.execute({ action: 'step_physics', amount: 40 });
  const tempAfter = kelvinToCelsius(eng2.getState().objects.find((o) => o.id === 'dish-1')!.temp_K);
  assert.ok(tempAfter > tempBefore + 1.0);
});

// 7. 00_START.md & A_Lab.md 6-1-01: Acid/Base Indicator, Contamination Guard, Non-Symmetric Mix, Rubric
test('6-1-01: Indicator color families, contamination warning, replacement, non-equal-neutral, rubric stages', () => {
  const engine = new ScienceLabEngine();

  // Before indicator: cups have family === 'none'
  assert.equal(engine.getState().objects.find((o) => o.id === 'cup-A')!.meta.indicatorColor?.family, 'none');

  // Apply dedicated indicator dropper to cup-A (vinegar), cup-B (soap), cup-ctrl (water)
  let r = engine.execute({ action: 'apply_dropper', id: 'dropper-ind', to: 'cup-A', amount: 8 });
  assert.equal(r.ok, true);
  assert.equal(r.state.objects.find((o) => o.id === 'cup-A')!.meta.indicatorColor?.family, 'acid_red');

  r = engine.execute({ action: 'apply_dropper', id: 'dropper-ind', to: 'cup-B', amount: 8 });
  assert.equal(r.ok, true);
  assert.equal(r.state.objects.find((o) => o.id === 'cup-B')!.meta.indicatorColor?.family, 'base_teal');

  r = engine.execute({ action: 'apply_dropper', id: 'dropper-ind', to: 'cup-ctrl', amount: 8 });
  assert.equal(r.ok, true);
  assert.equal(r.state.objects.find((o) => o.id === 'cup-ctrl')!.meta.indicatorColor?.family, 'neutral_purple');

  // Contamination check: dip dropper-1 in cup-A, then reuse in cup-B -> warning!
  r = engine.execute({ action: 'dip_dropper', id: 'dropper-1', from: 'cup-A', amount: 2 });
  assert.equal(r.warnings?.length ?? 0, 0);
  r = engine.execute({ action: 'dip_dropper', id: 'dropper-1', from: 'cup-B', amount: 2 });
  assert.ok((r.warnings?.length ?? 0) > 0);
  assert.ok(Boolean(r.state.objects.find((o) => o.id === 'dropper-1')!.meta.contaminationWarning));

  // Replace dropper clears contamination
  r = engine.execute({ action: 'replace_dropper', id: 'dropper-1' });
  assert.equal(r.state.objects.find((o) => o.id === 'dropper-1')!.meta.contaminationWarning, null);

  // Equal volume vinegar (30g) + soap (30g) does NOT automatically equal neutral!
  r = engine.execute({ action: 'spawn', apparatusType: 'cup', count: 1 });
  const mixCup = r.state.objects.at(-1)!.id;
  engine.execute({ action: 'add_species', to: mixCup, speciesId: 'VINEGAR_SIM', amount: 30, unit: 'g' });
  engine.execute({ action: 'add_species', to: mixCup, speciesId: 'SOAP_SIM', amount: 30, unit: 'g' });
  r = engine.execute({ action: 'add_species', to: mixCup, speciesId: 'RED_CABBAGE_IND', amount: 2, unit: 'g' });
  assert.notEqual(r.state.objects.find((o) => o.id === mixCup)!.meta.indicatorColor?.family, 'neutral_purple');

  // Rubric distinguishes answer-only vs color-evidence explanation
  const pendingReview = generateTeacherRubricReview(engine.getState());
  assert.equal(pendingReview.recommendedLevel, '보류(미제출)');

  r = engine.execute({
    action: 'record_observation',
    note: '시료 A는 붉은 계열로 변해 산성이고, 시료 B는 청록 계열로 변해 염기성입니다.',
    classification: { '시료 A': '산성', '시료 B': '염기성' }
  });
  const stage3Review = generateTeacherRubricReview(r.state);
  assert.equal(stage3Review.recommendedLevel, '3단계');
});

// 8. Layered Transfer, Physics Equations, Topic Persistence, Undo Branching, Chat Parser
test('Core invariants: oil/water layer order, Boyle/Sound/Optics laws, topic persistence, undo branch, chat parser', () => {
  const engine = new ScienceLabEngine();

  // Immiscible oil + water pouring transfers oil (top layer) FIRST!
  let r = engine.execute({ action: 'spawn', apparatusType: 'beaker', count: 2 });
  const [srcId, dstId] = r.state.objects.slice(-2).map((o) => o.id);
  engine.execute({ action: 'add_species', to: srcId, speciesId: 'H2O', amount: 30, unit: 'g' });
  engine.execute({ action: 'add_species', to: srcId, speciesId: 'OIL', amount: 20, unit: 'g' });
  r = engine.execute({ action: 'transfer', from: srcId, to: dstId, amount: 15, unit: 'g' });
  const dst = r.state.objects.find((o) => o.id === dstId)!;
  assert.equal(dst.contents.length, 1);
  assert.equal(dst.contents[0].speciesId, 'OIL');

  // Boyle's law (piston vs rigid)
  const piston = computeGasContainerState(40, 1, 298.15, 2, 298.15, false);
  assert.ok(Math.abs(piston.volume_mL - 20) < 1e-6);
  const rigid = computeGasContainerState(40, 1, 298.15, 2, 298.15, true);
  assert.equal(rigid.volume_mL, 40);

  // Sound: half length => double frequency
  const f1 = computeStringFrequency_Hz(0.6, 20, 0.001);
  const f2 = computeStringFrequency_Hz(0.3, 20, 0.001);
  assert.ok(Math.abs(f2 - f1 * 2) < 1e-9);

  // Optics: normal incidence keeps 0°, oblique refracts by Snell's law
  assert.equal(computeOpticsAngles(0, 1.0, 1.333).refracted_deg, 0);
  const oblique = computeOpticsAngles(30, 1.0, 1.333);
  assert.equal(oblique.reflected_deg, 30);
  assert.ok(Math.abs((oblique.refracted_deg ?? 0) - 22.0298) < 0.05);

  // Topic switch NEVER resets existing lab objects!
  const countBefore = engine.getState().objects.length;
  r = engine.execute({ action: 'switch_task', taskId: '5-2-03' });
  assert.equal(r.state.activeTaskId, '5-2-03');
  assert.equal(r.state.objects.length, countBefore);

  // Undo creates a new branch ID
  const branchBefore = engine.getState().branchId;
  const u = engine.undo();
  assert.equal(u.ok, true);
  assert.notEqual(u.state.branchId, branchBefore);

  // Chat parser: unambiguous command vs ambiguous disambiguation
  const c1 = parseToolChat('비커 두 개 줘');
  assert.equal(c1.status, 'command');
  assert.equal(c1.command?.apparatusType, 'beaker');
  assert.equal(c1.command?.count, 2);

  const c2 = parseToolChat('컵 하나 가져와');
  assert.equal(c2.status, 'ambiguous');
  assert.ok((c2.candidates?.length ?? 0) >= 2);
});

// 9. Stage 2 (Room C): Axial tilt 0° = 12h year-round, Opposite hemispheres, Night shadow = null
test('C1: Axial tilt 0° => 12h day year-round; opposite hemispheres opposite seasons; night shadow === null', () => {
  for (const orbit of [0, 90, 180, 270]) {
    const s = computeAstronomyMetrics({
      observerLat_deg: 35,
      axialTilt_deg: 0,
      orbitAngle_deg: orbit,
      spinAngle_deg: 180,
      moonAngle_deg: 180
    });
    assert.ok(Math.abs(s.dayLength_hr - 12) < 1e-9);
    assert.equal(s.shadowLength_m, null); // night has NO shadow!
    assert.equal(s.moonLitFraction, 1); // opposite sun = Full Moon (NOT Earth shadow!)
  }

  const northSummer = computeAstronomyMetrics({
    observerLat_deg: 35,
    axialTilt_deg: 23.44,
    orbitAngle_deg: 90,
    spinAngle_deg: 0,
    moonAngle_deg: 90
  });
  const southWinter = computeAstronomyMetrics({
    observerLat_deg: -35,
    axialTilt_deg: 23.44,
    orbitAngle_deg: 90,
    spinAngle_deg: 0,
    moonAngle_deg: 90
  });
  assert.ok(northSummer.dayLength_hr > southWinter.dayLength_hr);
  assert.ok(Math.abs(northSummer.dayLength_hr - 14.36) < 0.05);
  assert.ok(Math.abs(northSummer.solarAltitude_deg - 78.44) < 0.05);
});

// 10. Stage 2 (Room C): Independent controls, camera invariance, daily thermal lag, cloudy vs new moon, handoff & rubric
test('C2: Independent orbit/spin/moon/camera, 6-2-01 thermal lag, 4-2-01 cloudy vs new moon, handoff & rubric', () => {
  const astro = new AstronomyEngine();
  astro.execute({ action: 'set_moon', value: 180 });
  const beforeMetrics = astro.getMetrics();
  assert.equal(beforeMetrics.moonLitFraction, 1);

  // Rotating 3D observation camera NEVER alters moon phase, altitude, or day length!
  astro.execute({ action: 'set_camera', yaw_deg: 155, pitch_deg: -18 });
  const afterCam = astro.getMetrics();
  assert.equal(afterCam.moonLitFraction, beforeMetrics.moonLitFraction);
  assert.equal(afterCam.solarAltitude_deg, beforeMetrics.solarAltitude_deg);
  assert.equal(afterCam.dayLength_hr, beforeMetrics.dayLength_hr);

  // Switching tasks preserves astronomy state
  astro.execute({ action: 'set_orbit', value: 270 });
  astro.execute({ action: 'switch_task', taskId: '6-1-13' });
  assert.equal(astro.getState().orbitAngle_deg, 270);
  assert.equal(astro.getState().activeTaskId, '6-1-13');

  // 6-2-01 daily thermal lag: shortest shadow at 12:00, max example temp after noon (~14:00)
  const daily = buildDailyObservationCurve(35, 23.44, 90);
  const noon = daily.find((d) => d.hour === 12)!;
  const twoPm = daily.find((d) => d.hour === 14)!;
  assert.ok(noon.shadowLength_m! < twoPm.shadowLength_m!);
  assert.ok(twoPm.exampleTemp_C > noon.exampleTemp_C);

  // 6-2-02 monthly table has 12 months
  const monthly = buildMonthlySolarTable(35, 23.44);
  assert.equal(monthly.length, 12);
  assert.ok(monthly[5].meridianAltitude_deg > monthly[11].meridianAltitude_deg); // June > Dec in North

  // 4-2-01 moon dataset distinguishes cloudy unobservable vs invisible new moon
  const moonDs = buildMoonDateDataset();
  assert.ok(moonDs.some((d) => d.status === 'weather_unobservable'));
  assert.ok(moonDs.some((d) => d.status === 'new_moon_invisible'));

  // Cross-room sunlight handoff to Room B includes timestamp & unit
  const handoff = astro.exportSunlightToRoomB();
  assert.equal(handoff.sourceRoom, 'C');
  assert.equal(handoff.unit, 'hours');
  assert.ok(handoff.capturedAtIso.length > 10);

  // Teacher rubric review for 6-2-03
  astro.execute({ action: 'switch_task', taskId: '6-2-03' });
  assert.equal(generateAstronomyTeacherReview(astro.getState()).recommendedLevel, '보류(미제출)');
  astro.execute({ action: 'set_tilt', value: 0 });
  astro.execute({ action: 'record_observation', note: '자전축 기울기 0도에서는 공전해도 낮 길이가 12시간으로 같습니다.' });
  astro.execute({ action: 'set_tilt', value: 23.44 });
  astro.execute({ action: 'record_observation', note: '자전축이 23.44도 기울어진 채 공전하면 계절별 낮 길이가 달라집니다.' });
  assert.equal(generateAstronomyTeacherReview(astro.getState()).recommendedLevel, '3단계');
});

// 11. Stage 3 (Room B): Sediment conservation & Strata formation order invariant under rotation
test('B1: Sediment conservation (remain+deposit+out === 100) & strata formation order invariant under rotation', () => {
  for (let s = 0; s <= 10; s += 2) {
    for (let f = 0; f <= 10; f++) {
      const z = computeErosionMetrics(s, f, 60);
      assert.ok(Math.abs(z.remain + z.deposit + z.out - 100) < 1e-8);
    }
  }
  const earth = new EarthEngine();
  earth.execute({ action: 'add_strata_layer', nameKo: '상부 모래층', grainSize_mm: 0.7, colorHex: '#d8b47c' });
  const orderBefore = earth.getState().strataLayers.map((l) => l.formationOrder);
  earth.execute({ action: 'rotate_strata', deg: 180 });
  const orderAfter = earth.getState().strataLayers.map((l) => l.formationOrder);
  assert.deepEqual(orderBefore, [1, 2, 3, 4]);
  assert.deepEqual(orderAfter, orderBefore);
  // Rock specimens include non-vesicular basalt (cannot rely on vesicles alone!)
  assert.ok(ROCK_SPECIMENS.some((r) => r.id === 'rock-basalt-2' && !r.hasVesicles));
});

// 12. Stage 3 (Room B): Reversible tide, atmosphere zones, weather map date sync, classroom energy 2P*(t/2)=P*t, C->B lock, B->D handoff
test('B2: Reversible tide, atmo altitudes, energy 2P*(t/2)===P*t, C->B assessment lock, B->D handoff & rubric', () => {
  // Tide reversibility
  const t3a = computeTideMetrics(3.5);
  const t9 = computeTideMetrics(9.5);
  const t3b = computeTideMetrics(3.5);
  assert.equal(t3a.waterLevel_m, t3b.waterLevel_m);
  assert.notEqual(t3a.waterLevel_m, t9.waterLevel_m);

  // Dew/fog/cloud altitudes distinct
  assert.equal(ATMO_DROPLET_ZONES.leaf_0m.altitude_m, 0);
  assert.equal(ATMO_DROPLET_ZONES.ground_50m.altitude_m, 50);
  assert.equal(ATMO_DROPLET_ZONES.sky_2000m.altitude_m, 2000);
  assert.ok(WEATHER_MAP_DAYS.some((d) => d.isExceptionCase));

  // Classroom energy law: 2P * (t/2) === P * t
  const earth = new EarthEngine();
  earth.execute({ action: 'set_classroom', lampType: 'led', lampPower_W: 200, lampHours_hr: 6 });
  const e1 = computeClassroomMetrics(earth.getState()).energy_Wh;
  earth.execute({ action: 'set_classroom', lampType: 'led', lampPower_W: 400, lampHours_hr: 3 });
  const e2 = computeClassroomMetrics(earth.getState()).energy_Wh;
  assert.equal(e1, 1200);
  assert.equal(e2, e1);

  // C -> B sunlight import & lock in assessment mode
  const astro = new AstronomyEngine();
  const payload1 = astro.exportSunlightToRoomB();
  earth.execute({ action: 'import_sunlight_from_c', payload: payload1 });
  assert.equal(earth.getState().sunlightFromC?.dayLength_hr, payload1.dayLength_hr);

  earth.execute({ action: 'set_mode', mode: 'assessment' });
  astro.execute({ action: 'set_orbit', value: 270 });
  const payload2 = astro.exportSunlightToRoomB();
  earth.execute({ action: 'import_sunlight_from_c', payload: payload2 });
  // Still locked to payload1 during assessment!
  assert.equal(earth.getState().sunlightFromC?.dayLength_hr, payload1.dayLength_hr);

  // B -> D weather handoff carries timestamp & units
  const wHandoff = earth.exportWeatherToRoomD();
  assert.equal(wHandoff.sourceRoom, 'B');
  assert.equal(wHandoff.unitTemp, 'C');
  assert.equal(wHandoff.unitWind, 'm/s');

  // Task switch preserves state & teacher rubric review works
  earth.execute({ action: 'switch_task', taskId: '4-1-08' });
  assert.equal(generateEarthTeacherReview(earth.getState()).recommendedLevel, '보류(미제출)');
  earth.execute({ action: 'record_observation', note: '유량이 작을 때 깎인 양과 쌓인 양을 먼저 기록했습니다.' });
  earth.execute({ action: 'record_observation', note: '유량을 키우니 상류가 더 많이 깎이고 하류에 퇴적과 유출이 늘었습니다.' });
  assert.equal(generateEarthTeacherReview(earth.getState()).recommendedLevel, '3단계');
});

// 13. Stage 4 (Room D): Plant growth fair-test guard & Food web unique organism counting
test('D1: Plant growth matches verify.cjs, dual-change suspends single-cause, food web never double-counts', () => {
  // Exact match to verify.cjs: plant(1,1,2) -> [9, 9]
  const same = evaluatePlantGrowth(1, 1, 2);
  assert.deepEqual(
    same.pots.map((p) => p.height_cm),
    [9, 9]
  );
  assert.equal(same.fairTestHold, false);

  // Dark-grown etiolation: height grows (8 cm) but leaf turns pale -> height alone !== health
  const dark = evaluatePlantGrowth(1, 0, 2);
  assert.equal(dark.pots[0].height_cm, 8);
  assert.equal(dark.pots[0].leafStateKo, '잎이 옅어짐');

  // Changing BOTH water & light suspends single-cause judgment
  const bothChanged = evaluatePlantGrowth(0, 0, 2);
  assert.equal(bothChanged.fairTestHold, true);

  // Food web: connecting grasshopper to a second chain NEVER double-counts grasshopper!
  const life = new LifeEngine();
  life.execute({ action: 'add_food_link', preyId: 'grasshopper', predatorId: 'sparrow' });
  const fw = analyzeFoodWeb(life.getState().foodWebLinks);
  assert.equal(fw.linkCount, 4);
  assert.equal(fw.uniqueOrganismCount, 5); // rice, grasshopper, frog, snake, sparrow
  assert.ok(fw.sharedHubIds.includes('grasshopper'));
});

// 14. Stage 4 (Room D): Joint ROM [0,135], Diaphragm volume physics, Non-probability contact trace, B->D assessment lock & rubric
test('D2: Joint ROM clamp, diaphragm volume/inhale, fluorescent contact non-probability, scale bars, B->D lock & rubric', () => {
  const life = new LifeEngine();
  // Elbow ROM strictly clamped [0, 135]
  life.execute({ action: 'set_elbow', angle_deg: -45 });
  assert.equal(life.getState().elbowAngle_deg, 0);
  life.execute({ action: 'set_elbow', angle_deg: 210 });
  assert.equal(life.getState().elbowAngle_deg, 135);
  const flexed = evaluateElbowAnatomy(135);
  const extended = evaluateElbowAnatomy(0);
  assert.ok(flexed.bicepsLength_pct < extended.bicepsLength_pct);
  assert.ok(flexed.tricepsLength_pct > extended.tricepsLength_pct);

  // Diaphragm pull down increases internal volume & balloon expansion
  const exhale = evaluateRespiratoryModel(15);
  const inhale = evaluateRespiratoryModel(90);
  assert.ok(inhale.chamberVolume_mL > exhale.chamberVolume_mL);
  assert.ok(inhale.balloonRadiusScale > exhale.balloonRadiusScale);

  // Fluorescent contact trace never outputs infection probability percentage
  life.execute({ action: 'add_contact_step', targetNameKo: '문손잡이' });
  life.execute({ action: 'add_contact_step', targetNameKo: '연필' });
  const trace = evaluateContactTrace(life.getState().contactSteps);
  assert.equal(trace.stepCount, 3);
  assert.ok(trace.safetyNoteKo.includes('환산하지 않습니다'));

  // True physical sizes preserved across microorganisms
  const para = MICRO_SPECIMENS.find((m) => m.id === 'micro-paramecium')!;
  const bact = MICRO_SPECIMENS.find((m) => m.id === 'micro-bacteria')!;
  assert.ok(para.realSize_um > bact.realSize_um * 50);

  // B -> D weather import & assessment mode lock
  const earth = new EarthEngine();
  const w1 = earth.exportWeatherToRoomD();
  life.execute({ action: 'import_weather_from_b', payload: w1 });
  assert.equal(life.getState().weatherFromB?.temp_C, w1.temp_C);

  life.execute({ action: 'set_mode', mode: 'assessment' });
  earth.execute({ action: 'set_weather_day', index: 1 });
  const w2 = earth.exportWeatherToRoomD();
  life.execute({ action: 'import_weather_from_b', payload: w2 });
  assert.equal(life.getState().weatherFromB?.temp_C, w1.temp_C); // locked during assessment!

  // Teacher rubric review
  life.execute({ action: 'switch_task', taskId: '3-1-09' });
  assert.equal(generateLifeTeacherReview(life.getState()).recommendedLevel, '보류(미제출)');
  life.execute({ action: 'record_observation', note: '빛이 없는 화분은 잎 색이 옅어졌습니다.' });
  life.execute({ action: 'record_observation', note: '기준 화분과 비교해 빛이 잎의 초록색 유지에 필요함을 확인했습니다.' });
  assert.equal(generateLifeTeacherReview(life.getState()).recommendedLevel, '3단계');
});

// 15. Extended Chemistry Reactions & Immediate Safety Failure Diagnostics (Why It Failed)
test('E1: Iodine-starch, limewater-CO2, toxic gas hazard failure, dry-boil shock & sealed overheat failure', () => {
  const engine = new ScienceLabEngine();
  // Iodine + Starch -> blue-black
  let r = engine.execute({ action: 'spawn', apparatusType: 'cup', count: 1 });
  const cStarch = r.state.objects.at(-1)!.id;
  engine.execute({ action: 'add_species', to: cStarch, speciesId: 'STARCH_SOL', amount: 15, unit: 'g' });
  r = engine.execute({ action: 'add_species', to: cStarch, speciesId: 'IODINE_SOL', amount: 3, unit: 'g' });
  assert.equal(r.state.objects.find((o) => o.id === cStarch)!.meta.chemicalVisual, 'iodine_blue_black');

  // Bleach safety sim + Acid -> IMMEDIATE toxic gas hazard experiment failure with WHY explanation!
  r = engine.execute({ action: 'add_species', to: 'cup-A', speciesId: 'BLEACH_SIM', amount: 10, unit: 'g' });
  assert.equal(r.state.activeFailure?.code, 'HAZARD_TOXIC_GAS_CHLORINE');
  assert.ok(r.state.activeFailure!.whyFailedKo.includes('유독'));
  assert.ok(r.state.mistakes.some((m) => m.code === 'HAZARD_TOXIC_GAS_CHLORINE'));

  // Dry-boil empty dish on hotplate at >= 200 W -> IMMEDIATE failure!
  const eng2 = new ScienceLabEngine();
  r = eng2.execute({ action: 'set_param', id: 'hotplate-1', param: 'power_W', value: 250 });
  assert.equal(r.state.activeFailure?.code, 'HAZARD_DRY_BOIL_SHOCK');

  // Sealed water dish heated over 85 °C -> IMMEDIATE sealed overheat failure!
  const eng3 = new ScienceLabEngine();
  eng3.execute({ action: 'add_species', to: 'dish-1', speciesId: 'H2O', amount: 25, unit: 'g' });
  eng3.execute({ action: 'set_param', id: 'dish-1', param: 'isSealed', value: true });
  eng3.execute({ action: 'set_param', id: 'dish-1', param: 'temp_C', value: 82 });
  eng3.execute({ action: 'set_param', id: 'hotplate-1', param: 'power_W', value: 450 });
  r = eng3.execute({ action: 'step_physics', amount: 40 });
  assert.equal(r.state.activeFailure?.code, 'HAZARD_SEALED_OVERHEAT');
});

// 16. Classroom Assessment Platform: Teacher Auth, Class Code, Student Join, Rubric Matrix, Detail & Feedback
test('E2: Teacher auth, class creation + code, isolated student join, rubric matrix, detail & feedback sync', () => {
  const store = new ClassroomStore(false);
  const teacher = store.loginTeacher('teacher_kim', '김과학 선생님');
  assert.equal(teacher.teacherId, 'teacher_kim');

  const cls = store.createClass(teacher.teacherId, '6학년 3반 과학 평가', '6-1-01', 'assessment');
  assert.ok(cls.classCode.startsWith('SC-'));

  const joined = store.joinClassAsStudent(cls.classCode, 7, '정민서');
  assert.equal(joined.student.studentNumber, 7);
  assert.equal(joined.student.studentName, '정민서');

  // Sync student progress including a mistake & observation
  const eng = new ScienceLabEngine();
  const failRes = eng.execute({ action: 'add_species', to: 'cup-A', speciesId: 'BLEACH_SIM', amount: 10, unit: 'g' });
  store.syncStudentProgress(cls.classCode, joined.student.studentKey, {
    activeTaskId: '6-1-01',
    recommendedLevel: '1단계',
    observations: [
      { id: 'o1', tick: 2, taskId: '6-1-01', timestampIso: new Date().toISOString(), note: '시료 혼합 중 실패', summary: '위험 감지' }
    ],
    mistakes: failRes.state.mistakes,
    actionLog: [{ seq: 1, tick: 1, action: 'add_species', detail: '표백제+산성 혼합', timestampIso: new Date().toISOString() }]
  });

  // Check teacher detail view & feedback save
  const detailBefore = store.getStudentDetail(cls.classCode, joined.student.studentKey)!;
  assert.equal(detailBefore.mistakes.length, 1);
  assert.ok(detailBefore.improvementsKo.some((t) => t.includes('안전 규칙 위반')));

  store.saveTeacherFeedback(cls.classCode, joined.student.studentKey, '2단계', '안전 규칙을 확인한 뒤 다시 실험을 잘 마쳤어요!');
  const detailAfter = store.getStudentDetail(cls.classCode, joined.student.studentKey)!;
  assert.equal(detailAfter.teacherConfirmedLevel, '2단계');
  assert.ok(detailAfter.teacherFeedbackKo.includes('다시 실험을 잘 마쳤어요'));

  // Demo class seed spans all 4 rubric levels
  const demo = store.seedDemoClass(teacher.teacherId);
  const summary = store.getClassRubricSummary(demo.classCode)!;
  assert.equal(summary.counts['3단계'], 1);
  assert.equal(summary.counts['2단계'], 1);
  assert.equal(summary.counts['1단계'], 1);
  assert.equal(summary.counts['보류(미제출)'], 1);
});

// 17. Kid-Friendly UX: Tool removal + mass conservation + undo, liquid mL units, and '실험 수레' rename
test('E3: Tool remove unmounts children & conserves mass + undo, liquids show mL & solids g, cart renamed to 실험 수레', () => {
  const engine = new ScienceLabEngine();

  // Cart renamed to kid-friendly '실험 수레 1' and chat parser accepts '실험 수레'
  const cart = engine.getState().objects.find((o) => o.id === 'cart-1')!;
  assert.equal(cart.label, '실험 수레 1');
  const parsedCart = parseToolChat('실험 수레 하나 줘');
  assert.equal(parsedCart.status, 'command');
  assert.equal(parsedCart.command?.action, 'spawn');
  assert.equal(parsedCart.command?.apparatusType, 'cart');
  assert.equal(parsedCart.command?.label, '실험 수레');

  // Liquid units are displayed in mL; solid units remain in g
  assert.equal(isLiquidSpecies('H2O'), true);
  assert.equal(isLiquidSpecies('RED_CABBAGE_IND'), true);
  assert.equal(isLiquidSpecies('NaCl'), false);
  assert.equal(formatSpeciesAmountForStudent('H2O', 20), '물 20.0 mL');
  assert.equal(formatSpeciesAmountForStudent('NaCl', 5), '소금 5.0 g');

  // Mount cup-A onto scale-1, then remove scale-1:
  // cup-A must be unmounted cleanly, global mass conserved, and Undo restores scale-1!
  engine.execute({ action: 'mount', id: 'cup-A', containerId: 'scale-1' });
  assert.equal(engine.getState().objects.find((o) => o.id === 'cup-A')!.containerId, 'scale-1');

  const initialSystemMass = getSystemContentsMass_g(engine.getState().objects, engine.getState().environment);
  const rmScale = engine.execute({ action: 'remove', id: 'scale-1' });
  assert.equal(rmScale.ok, true);
  assert.equal(rmScale.state.objects.some((o) => o.id === 'scale-1'), false);
  assert.equal(rmScale.state.objects.find((o) => o.id === 'cup-A')!.containerId, null);
  assert.ok(Math.abs(getSystemContentsMass_g(rmScale.state.objects, rmScale.state.environment) - initialSystemMass) < 1e-6);

  // Removing a filled cup records discarded contents in spilledMass_g to maintain strict mass conservation
  const rmCup = engine.execute({ action: 'remove', id: 'cup-A' });
  assert.equal(rmCup.ok, true);
  assert.equal(rmCup.state.objects.some((o) => o.id === 'cup-A'), false);
  assert.ok(Math.abs(getSystemContentsMass_g(rmCup.state.objects, rmCup.state.environment) - initialSystemMass) < 1e-6);

  // Undo restores cup-A and then scale-1
  const undoCup = engine.undo();
  assert.equal(undoCup.ok, true);
  assert.equal(undoCup.state.objects.some((o) => o.id === 'cup-A'), true);
  const undoScale = engine.undo();
  assert.equal(undoScale.ok, true);
  assert.equal(undoScale.state.objects.some((o) => o.id === 'scale-1'), true);
});

test('E4: Container tipping spill empties contents, conserves total mass, and logs hazardous reagent spill', () => {
  const engine = new ScienceLabEngine();
  const spawnRes = engine.execute({
    action: 'spawn',
    source: 'ui',
    apparatusType: 'reagent_bottle',
    label: '묽은 염산 시약병',
    speciesId: 'HCL_DIL',
    amount: 80,
    value: '#e3f2fd'
  });
  assert.equal(spawnRes.ok, true);
  const bottle = spawnRes.state.objects[spawnRes.state.objects.length - 1];
  const massBefore = getSystemContentsMass_g(spawnRes.state.objects, spawnRes.state.environment);

  const spillRes = engine.execute({ action: 'spill_container', source: 'physics', id: bottle.id });
  assert.equal(spillRes.ok, true);
  assert.equal(spillRes.code, 'CONTAINER_SPILLED');
  const bottleAfter = spillRes.state.objects.find((o) => o.id === bottle.id)!;
  assert.equal(bottleAfter.contents.length, 0);
  const massAfter = getSystemContentsMass_g(spillRes.state.objects, spillRes.state.environment);
  assert.ok(Math.abs(massAfter - massBefore) < 1e-6, 'Total mass must remain strictly conserved after spill');
  assert.ok(spillRes.state.environment.spilledMass_g >= 79.9);
  assert.ok(spillRes.state.mistakes.some((m) => m.code === 'HAZARD_REAGENT_SPILL'));
});

import fs from 'node:fs';
import {
  evaluateGlassThermalShock,
  getMaterialProfileForAsset,
  GLASS_DRY_WARN_C,
  GLASS_SHATTER_DRY_C,
  stepMaterialThermodynamics
} from '../src/core/materialPhysics.ts';
import { getGlbActionsForAsset } from '../src/render/GlbActionController.ts';

test('E5: All 25 external GLB models + external rigged character GLB exist on disk and expose interactive 3D actions', () => {
  assert.equal(fs.existsSync('public/models/kid_scientist.glb'), true, 'Missing external rigged character GLB');
  const manifest = JSON.parse(fs.readFileSync('src/data/assetsManifest.json', 'utf8'));
  const glbs = manifest.assets.filter((a: { type: string }) => a.type === 'glb');
  assert.equal(glbs.length, 25);
  for (const g of glbs) {
    assert.equal(fs.existsSync(`public${g.filePath}`), true, `Missing GLB file: public${g.filePath}`);
    const acts = getGlbActionsForAsset(g.id);
    assert.ok(acts.length > 0, `Missing interactive 3D action for GLB: ${g.id}`);
  }
});

test('E6: Material thermodynamics (gradual heating, evaporation, melting, ignition) & 11 CC0 cartoon plant GLBs', () => {
  // 1. Gradual water heating & boiling evaporation
  const glassProf = getMaterialProfileForAsset('beaker_250');
  assert.equal(glassProf.ignitionPoint_C, null);
  let tC = 25;
  let water_g = 80;
  let totalEvap = 0;
  let sawBoilingClamp = false;
  for (let i = 0; i < 400; i++) {
    const out = stepMaterialThermodynamics({
      tempC: tC,
      heatPower_W: 400,
      directFlameContact: true,
      profile: glassProf,
      liquidMass_g: water_g,
      dt_s: 0.05
    });
    tC = out.nextTempC;
    water_g = Math.max(0, water_g - out.evaporated_g);
    totalEvap += out.evaporated_g;
    if (water_g > 10 && out.isBoiling) {
      assert.ok(tC <= 100.5, `Boiling water must stay clamped near 100C while liquid remains, got ${tC}`);
      sawBoilingClamp = true;
    }
  }
  assert.equal(sawBoilingClamp, true, 'Water must reach 100C boiling plateau');
  assert.ok(totalEvap >= 79.5, 'Continuous heating must eventually evaporate water dry');
  assert.ok(tC > 105, 'Empty dry glass beaker must overheat past 100C once water fully evaporates');

  // 2. Cooling back toward ambient 25C
  const cooled = stepMaterialThermodynamics({
    tempC: 90,
    heatPower_W: 0,
    directFlameContact: false,
    profile: glassProf,
    liquidMass_g: 50,
    dt_s: 0.1
  });
  assert.ok(cooled.nextTempC < 90, 'Object without heat source must cool down');

  // 3. Plastic softening (155C) & flammable paper ignition (233C)
  const plasticProf = getMaterialProfileForAsset('safety_goggles');
  const meltStep = stepMaterialThermodynamics({
    tempC: 160,
    heatPower_W: 300,
    directFlameContact: false,
    profile: plasticProf,
    liquidMass_g: 0,
    dt_s: 0.05
  });
  assert.equal(meltStep.isMelting, true);

  const paperProf = getMaterialProfileForAsset('funnel_filter');
  const ignStep = stepMaterialThermodynamics({
    tempC: 235,
    heatPower_W: 300,
    directFlameContact: false,
    profile: paperProf,
    liquidMass_g: 0,
    dt_s: 0.05
  });
  assert.equal(ignStep.shouldIgnite, true);

  // 4. All 11 CC0 cartoon plant GLBs exist
  const plantFiles = [
    'flower_stage1.glb',
    'flower_stage2.glb',
    'flower_stage3.glb',
    'flower_stage4.glb',
    'tomato_stage1.glb',
    'tomato_stage2.glb',
    'tomato_stage3.glb',
    'tomato_stage4.glb',
    'carrot_root.glb',
    'corn_stalk.glb',
    'potted_plant.glb'
  ];
  for (const pf of plantFiles) {
    assert.equal(fs.existsSync(`public/models/plants/${pf}`), true, `Missing cartoon plant GLB: ${pf}`);
  }
});

// 21. Settings Store (Lighting/Shadows/Particles/Audio/Input) & Headless-Safe SoundManager
test('E7: SettingsStore clamping/subscription/reset & SoundManager headless-safe SFX/BGM controls', () => {
  const store = new SettingsStore();
  assert.deepEqual(store.get(), DEFAULT_APP_SETTINGS);

  let notified = 0;
  const unsub = store.subscribe(() => {
    notified += 1;
  });

  const updated = store.update({
    lightingPreset: 'evening',
    shadowsEnabled: false,
    particlesEnabled: false,
    sfxVolume: 1.5, // clamps to 1
    bgmVolume: -0.2, // clamps to 0
    cameraSensitivity: 5.0, // clamps to 2.0
    moveSpeed: 0.1 // clamps to 0.6
  });
  assert.equal(updated.lightingPreset, 'evening');
  assert.equal(updated.shadowsEnabled, false);
  assert.equal(updated.particlesEnabled, false);
  assert.equal(updated.sfxVolume, 1);
  assert.equal(updated.bgmVolume, 0);
  assert.equal(updated.cameraSensitivity, 2.0);
  assert.equal(updated.moveSpeed, 0.6);
  assert.equal(notified, 1);

  const reset = store.reset();
  assert.deepEqual(reset, DEFAULT_APP_SETTINGS);
  unsub();

  // Headless-safe Web Audio SoundManager never throws in Node
  const sfx = new SoundManager();
  sfx.configure({ sfxEnabled: true, sfxVolume: 0.8, bgmEnabled: true, bgmVolume: 0.3 });
  sfx.setRoom('D');
  sfx.setPaused(true);
  sfx.setPaused(false);
  sfx.play('click');
  sfx.play('pour');
  sfx.play('success');
  sfx.dispose();
});

// 22. Solar System 8 Planets + Sun Nano Banana Textures & Korea Night Sky (37.5°N) Spherical Astronomy
test('E8: Solar System 8 planets + textures + curriculum cards & Korea 37.5N time-varying constellations', () => {
  assert.equal(SOLAR_SYSTEM_BODIES.length, 9);
  for (const body of SOLAR_SYSTEM_BODIES) {
    assert.ok(body.keyFactsKo.length >= 3, `${body.id} must have >=3 elementary facts`);
    const diskPath = `public${body.textureUrl}`;
    assert.equal(fs.existsSync(diskPath), true, `Missing Nano Banana planet texture: ${diskPath}`);
  }

  // Famous 9 solar system moons + textures + retrograde Triton + orbital simulation commands
  assert.equal(SOLAR_MOONS.length, 9);
  for (const moon of SOLAR_MOONS) {
    assert.ok(moon.keyFactsKo.length >= 3, `${moon.id} must have >=3 elementary facts`);
    const diskPath = `public${moon.textureUrl}`;
    assert.equal(fs.existsSync(diskPath), true, `Missing moon texture: ${diskPath}`);
  }
  const triton = SOLAR_MOONS.find((m) => m.id === 'triton')!;
  assert.ok(triton.orbitSpeed < 0, 'Triton must revolve retrograde (negative angular speed)');

  const astroSim = new AstronomyEngine();
  astroSim.execute({ action: 'set_orbit_sim', playing: true, speed: 3 });
  assert.equal(astroSim.getState().orbitSimPlaying, true);
  assert.equal(astroSim.getState().orbitSimSpeed, 3);
  astroSim.execute({ action: 'select_planet', planetId: 'jupiter' });
  astroSim.execute({ action: 'select_moon', moonId: 'io' });
  assert.equal(astroSim.getState().selectedMoonId, 'io');

  // 26 K-12 constellations (Elementary + Middle + High School Earth Science zodiac/galaxies/clusters)
  assert.ok(KOREA_CONSTELLATIONS.length >= 26, `Expected >=26 K-12 constellations, got ${KOREA_CONSTELLATIONS.length}`);
  for (const reqId of ['andromeda', 'sagittarius', 'taurus', 'auriga', 'virgo', 'cepheus', 'draco', 'canis_minor']) {
    assert.ok(KOREA_CONSTELLATIONS.some((c) => c.id === reqId), `Missing K-12 constellation: ${reqId}`);
  }

  // Polaris must stay fixed near Seoul latitude (37.5°N) at any month & hour!
  for (const [m, h] of [
    [1, 21],
    [4, 23],
    [7, 2],
    [10, 20]
  ]) {
    const pol = equatorialToKoreaAltAz(2.53, 89.26, m, h, 37.5);
    assert.ok(Math.abs(pol.alt_deg - 37.5) < 1.2, `Polaris alt at ${m}월 ${h}시 should be ~37.5°, got ${pol.alt_deg}`);
  }

  // Jan 21:00 KST -> Orion must be visible high in Korea's night sky
  const janVis = getVisibleKoreaConstellations(1, 21, 37.5);
  const orionJan = janVis.find((v) => v.def.id === 'orion');
  assert.ok(orionJan && orionJan.centerAlt_deg > 35, 'Orion must be high in Korea Jan 21:00 sky');

  // Jul 21:00 KST -> Scorpius must be visible in Korea's southern sky
  const julVis = getVisibleKoreaConstellations(7, 21, 37.5);
  const scorpJul = julVis.find((v) => v.def.id === 'scorpius');
  assert.ok(scorpJul && scorpJul.centerAlt_deg > 10, 'Scorpius must be visible in Korea Jul 21:00 sky');

  // Advancing Korea KST hour from 21:00 to 23:00 moves Orion westward (azimuth increases past 180°)
  const orion21 = equatorialToKoreaAltAz(5.6, -1.2, 1, 21, 37.5);
  const orion23 = equatorialToKoreaAltAz(5.6, -1.2, 1, 23, 37.5);
  assert.ok(orion23.az_deg > orion21.az_deg + 20, 'Constellations must move East -> South -> West with time');
});

// 23. Magnetism Materials Manifest + Thumbnails & Electrical Circuit Corner Ohm's Law Solver
test('E9: Magnetism materials (steel pins/iron filings/clips/resistor) & Circuit Corner Ohm Law brightness/RPM', () => {
  const manifestRaw = JSON.parse(fs.readFileSync('src/data/assetsManifest.json', 'utf8')) as {
    assets: Array<{ id: string }>;
  };
  for (const id of ['steel_pins', 'iron_filings', 'steel_clips', 'resistor_kit']) {
    assert.ok(manifestRaw.assets.some((item) => item.id === id), `Missing manifest asset: ${id}`);
  }
  for (const thumb of ['steel_pins.jpg', 'iron_filings.jpg', 'steel_clips.jpg', 'resistor.jpg']) {
    assert.equal(fs.existsSync(`public/textures/tools/${thumb}`), true, `Missing studio thumbnail: ${thumb}`);
  }

  // Switch OFF -> zero current, zero brightness, zero RPM
  const offM = solveCircuitCorner({ ...DEFAULT_CIRCUIT_CONFIG, switchClosed: false });
  assert.equal(offM.totalCurrent_A, 0);
  assert.equal(offM.bulbBrightness_pct, 0);
  assert.equal(offM.motorRpm, 0);

  // Series batteries: 3 cells (4.5V) > 2 cells (3.0V) > 1 cell (1.5V) in both brightness & motor RPM!
  const s1 = solveCircuitCorner({ ...DEFAULT_CIRCUIT_CONFIG, batteryCount: 1, batteryConnection: 'series' });
  const s2 = solveCircuitCorner({ ...DEFAULT_CIRCUIT_CONFIG, batteryCount: 2, batteryConnection: 'series' });
  const s3 = solveCircuitCorner({ ...DEFAULT_CIRCUIT_CONFIG, batteryCount: 3, batteryConnection: 'series' });
  assert.equal(s1.totalVoltage_V, 1.5);
  assert.equal(s2.totalVoltage_V, 3.0);
  assert.equal(s3.totalVoltage_V, 4.5);
  assert.ok(s3.bulbBrightness_pct > s2.bulbBrightness_pct && s2.bulbBrightness_pct > s1.bulbBrightness_pct);
  assert.ok(s3.motorRpm > s2.motorRpm && s2.motorRpm > s1.motorRpm);

  // Parallel batteries: 2 parallel stays at 1.5V (same voltage & near-identical brightness to 1 cell)
  const p2 = solveCircuitCorner({ ...DEFAULT_CIRCUIT_CONFIG, batteryCount: 2, batteryConnection: 'parallel' });
  assert.equal(p2.totalVoltage_V, 1.5);
  assert.ok(Math.abs(p2.bulbBrightness_pct - s1.bulbBrightness_pct) <= 3);

  // Adding a 20 Ohm resistor strictly lowers current, brightness & motor RPM
  const withR = solveCircuitCorner({ ...DEFAULT_CIRCUIT_CONFIG, batteryCount: 2, resistorOhm: 20 });
  assert.ok(withR.totalCurrent_A < s2.totalCurrent_A);
  assert.ok(withR.bulbBrightness_pct < s2.bulbBrightness_pct);
  assert.ok(withR.motorRpm < s2.motorRpm);

  // Polarity reversal flips flow direction
  const rev = solveCircuitCorner({ ...DEFAULT_CIRCUIT_CONFIG, polarityReversed: true });
  assert.equal(rev.flowDirection, -1);

  // Short circuit protection when no load & 0 Ohm resistor
  const shortM = solveCircuitCorner({
    ...DEFAULT_CIRCUIT_CONFIG,
    hasBulb: false,
    hasMotor: false,
    resistorOhm: 0,
    switchClosed: true
  });
  assert.equal(shortM.isShortCircuit, true);
  assert.equal(shortM.isOverheated, true);
});

// 24. Optical Microscope Focus/Magnification Optics, 8 Textbook Specimens, Organ Network Images & Wind Shielding Physics
test('E10: Optical Microscope coarse/fine focus + 8 specimen textures + Wind cart/light-object shielding physics', () => {
  // 1. All 8 microscopy specimens + 3 organ connection network diagrams + 3 wind tool thumbnails exist on disk
  assert.equal(MICROSCOPE_SPECIMENS.length, 8);
  for (const sp of MICROSCOPE_SPECIMENS) {
    assert.equal(fs.existsSync(`public${sp.imageUrl}`), true, `Missing microscopy image: public${sp.imageUrl}`);
    assert.ok(sp.structures.length >= 2, `Specimen ${sp.id} must have >=2 labeled structures`);
  }
  for (const img of [
    'public/textures/anatomy/organ_circulatory_network.jpg',
    'public/textures/anatomy/organ_digestive_excretory_network.jpg',
    'public/textures/anatomy/organ_nervous_muscular_network.jpg',
    'public/textures/tools/wind_blower.jpg',
    'public/textures/tools/paper_pieces.jpg',
    'public/textures/tools/powder_pile.jpg'
  ]) {
    assert.equal(fs.existsSync(img), true, `Missing generated scientific texture: ${img}`);
  }

  // 2. Optical microscope: out-of-focus -> coarse focus -> fine focus -> razor sharp; 400x has narrower DoF than 40x!
  const defState = createDefaultMicroscopeState('onion_epidermis');
  const blurry = evaluateMicroscopeOptics(defState);
  assert.ok(blurry.blur_px > 2, 'Initial microscope view should start slightly out-of-focus');
  assert.equal(blurry.isInFocus, false);

  const focused400 = evaluateMicroscopeOptics({
    ...defState,
    magnification: 400,
    coarseKnob: blurry.specimen.optimalCoarse,
    fineKnob: blurry.specimen.optimalFine
  });
  assert.equal(focused400.isInFocus, true);
  assert.equal(focused400.blur_px, 0);
  assert.equal(focused400.sharpness_pct, 100);
  assert.ok(focused400.depthOfField < blurry.depthOfField, '400x must have thinner depth of field than 40x');
  assert.ok(focused400.zoomScale > blurry.zoomScale);

  // 3. Wind aerodynamics: heavier cart accelerates slower under same wind speed
  const aLight = computeWindCartAccel_m_s2(10, 150);
  const aHeavy = computeWindCartAccel_m_s2(10, 450);
  assert.ok(aLight > aHeavy && aHeavy > 0);

  // 4. Wind shielding physics: exposed paper blows away; inside beaker stays safe; shielded behind heavy scale stays safe!
  const blower = {
    id: 'blower-1',
    x: -1.0,
    z: 0,
    dirX: 1,
    dirZ: 0,
    speed_m_s: 10,
    coneHalfAngleRad: 0.45,
    maxRange_m: 1.5
  };
  const exposedPaper = { id: 'paper-1', labelKo: '색종이', x: -0.3, z: 0.02, isContained: false };
  const evBlown = evaluateWindOnTarget(blower, exposedPaper, []);
  assert.equal(evBlown.status, 'blown');
  assert.ok(evBlown.pushSpeed_m_s > 0.2);

  const evContained = evaluateWindOnTarget(blower, { ...exposedPaper, isContained: true }, []);
  assert.equal(evContained.status, 'contained_safe');

  const heavyScale = { id: 'scale-1', labelKo: '전자저울', x: -0.65, z: 0.01, radius_m: 0.12, isHeavy: true };
  const evShielded = evaluateWindOnTarget(blower, exposedPaper, [heavyScale]);
  assert.equal(evShielded.status, 'shielded_safe');
  assert.equal(evShielded.shieldedByLabelKo, '전자저울');
});

// 25. Real MNA Circuit Graph Solver (Separated +/- Terminals, Misconception Checks) & Hand-Drawn Sketch-to-Circuit
test('E11: MNA drag-wire circuit solver (+/- separation, series>parallel, opposing cancel, short) & sketch-to-circuit', () => {
  // 1. 2 Series batteries > 1 battery > 2 parallel batteries matches 1 battery brightness!
  const b1 = createPresetCircuitBoard('basic_series');
  const b2s = createPresetCircuitBoard('two_batteries_series');
  const b2p = createPresetCircuitBoard('two_batteries_parallel');
  const s1 = solveCircuitGraph(b1);
  const s2s = solveCircuitGraph(b2s);
  const s2p = solveCircuitGraph(b2p);

  assert.equal(s1.hasLitBulb, true);
  assert.equal(s2s.hasLitBulb, true);
  assert.equal(s2p.hasLitBulb, true);
  assert.ok(s2s.maxBulbBrightness_pct > s1.maxBulbBrightness_pct, '2 series cells must shine brighter than 1 cell');
  assert.ok(s2s.maxMotorRpm > s1.maxMotorRpm, '2 series cells must spin motor faster than 1 cell');

  // 2. Single-terminal battery misconception detection!
  const singleTerm = solveCircuitGraph({
    components: [
      { id: 'b1', type: 'battery', labelKo: '전지', x: 0.3, y: 0.7, rotationDeg: 0 },
      { id: 'l1', type: 'bulb', labelKo: '전구', x: 0.7, y: 0.3, rotationDeg: 0 }
    ],
    wires: [{ id: 'w1', fromCompId: 'b1', fromTerm: 'pos', toCompId: 'l1', toTerm: 'pos', colorHex: '#ef4444' }]
  });
  assert.equal(singleTerm.hasLitBulb, false);
  assert.ok(singleTerm.misconceptionKo && singleTerm.misconceptionKo.includes('한쪽 극만'));

  // 3. Direct short circuit (+ wired straight to -) triggers short-circuit safety warning!
  const directShort = solveCircuitGraph({
    components: [{ id: 'b1', type: 'battery', labelKo: '전지', x: 0.5, y: 0.5, rotationDeg: 0 }],
    wires: [{ id: 'w1', fromCompId: 'b1', fromTerm: 'pos', toCompId: 'b1', toTerm: 'neg', colorHex: '#ef4444' }]
  });
  assert.equal(directShort.isShortCircuit, true);

  // 4. Opposing batteries (+ connected to + in series) cancel voltage to 0V and warn misconception!
  const opposing = solveCircuitGraph({
    components: [
      { id: 'b1', type: 'battery', labelKo: '전지1', x: 0.25, y: 0.7, rotationDeg: 0 },
      { id: 'b2', type: 'battery', labelKo: '전지2', x: 0.55, y: 0.7, rotationDeg: 180 },
      { id: 'l1', type: 'bulb', labelKo: '전구', x: 0.5, y: 0.3, rotationDeg: 0 }
    ],
    wires: [
      { id: 'w1', fromCompId: 'b1', fromTerm: 'pos', toCompId: 'b2', toTerm: 'pos', colorHex: '#ef4444' },
      { id: 'w2', fromCompId: 'b2', fromTerm: 'neg', toCompId: 'l1', toTerm: 'pos', colorHex: '#38bdf8' },
      { id: 'w3', fromCompId: 'l1', fromTerm: 'neg', toCompId: 'b1', toTerm: 'neg', colorHex: '#1e293b' }
    ]
  });
  assert.equal(opposing.hasLitBulb, false);
  assert.ok(opposing.misconceptionKo && opposing.misconceptionKo.includes('상쇄'));

  // 5. Hand-drawn Sketch-to-Circuit recognizes parallel-bar Battery + Circle Bulb + Zigzag Resistor + Wires into a working lit circuit!
  const resStrokes = generateDemoSketchStrokes('resistor_loop');
  const rec = recognizeSketchToCircuit(resStrokes);
  assert.equal(rec.recognizedCounts.battery, 1);
  assert.equal(rec.recognizedCounts.bulb, 1);
  assert.equal(rec.recognizedCounts.resistor, 1);
  assert.ok(rec.wireCount >= 3);
  const solvedSketch = solveCircuitGraph(rec.board);
  assert.equal(solvedSketch.hasLitBulb, true, 'Hand-drawn resistor loop sketch must solve into a working lit bulb!');
  assert.equal(solvedSketch.isShortCircuit, false);
});

// 26. Textbook Circuit Legend Recognition (Rect Wire Loop + ⊗ Bulb + Horizontal/Vertical Battery) & Entity Physical Properties
test('E12: Textbook circuit legend recognition (rect loop, ⊗ bulb, = battery, M motor) & internal entity physical properties', () => {
  // 1. Series demo draws textbook ∥ battery + ⊗ bulb + ONE continuous rectangular wire loop -> must recognize BOTH battery & bulb + 2 wires & light bulb!
  const seriesRec = recognizeSketchToCircuit(generateDemoSketchStrokes('series'));
  assert.equal(seriesRec.recognizedCounts.battery, 1, 'Must recognize battery ∥');
  assert.equal(seriesRec.recognizedCounts.bulb, 1, 'Must recognize bulb ⊗');
  assert.ok(seriesRec.wireCount >= 2, `Expected >=2 wires from continuous rectangle loop, got ${seriesRec.wireCount}`);
  const seriesSol = solveCircuitGraph(seriesRec.board);
  assert.equal(seriesSol.hasLitBulb, true, 'Recognized textbook ∥ + ⊗ + rectangular loop must light the bulb!');

  // 2. Horizontal battery (=) on vertical branch + circle with 'M' inside -> Battery + Motor!
  const horizBatMotor = recognizeSketchToCircuit([
    { hint: 'auto', points: [{ x: 0.2, y: 0.45 }, { x: 0.3, y: 0.45 }] },
    { hint: 'auto', points: [{ x: 0.22, y: 0.50 }, { x: 0.28, y: 0.50 }] },
    {
      hint: 'auto',
      points: Array.from({ length: 25 }, (_, i) => ({
        x: 0.72 + Math.cos((i / 24) * Math.PI * 2) * 0.055,
        y: 0.50 + Math.sin((i / 24) * Math.PI * 2) * 0.055
      }))
    },
    // 'M' stroke inside motor circle
    {
      hint: 'auto',
      points: [
        { x: 0.69, y: 0.53 },
        { x: 0.69, y: 0.47 },
        { x: 0.72, y: 0.51 },
        { x: 0.75, y: 0.47 },
        { x: 0.75, y: 0.53 }
      ]
    }
  ]);
  assert.equal(horizBatMotor.recognizedCounts.battery, 1, 'Must recognize horizontal = battery');
  assert.equal(horizBatMotor.recognizedCounts.motor, 1, 'Must recognize Ⓜ motor inside circle');

  // 3. Internal physical property registry: ferromagnetic light vs heavy vs non-magnetic glass!
  assert.ok(Object.keys(ENTITY_PROPERTIES_REGISTRY).length >= 30);
  const pinsMag = evaluateMagneticResponse('steel_pins', 1.0, 0.2);
  const spoonMag = evaluateMagneticResponse('spoon_spatula', 1.0, 0.2);
  const tripodMag = evaluateMagneticResponse('tripod_gauze', 1.0, 0.2);
  const glassMag = evaluateMagneticResponse('beaker_250', 1.0, 0.2);

  assert.equal(pinsMag.outcome, 'pulled');
  assert.equal(spoonMag.outcome, 'pulled');
  assert.ok(pinsMag.pullSpeed_m_s > spoonMag.pullSpeed_m_s, 'Lighter pins (3.5g) must accelerate faster than heavier spatula (22g)');
  assert.equal(tripodMag.outcome, 'too_heavy_stationary', 'Heavy iron tripod (480g) must stay put due to weight');
  assert.equal(glassMag.outcome, 'immune', 'Glass beaker must not be pulled by magnet');

  assert.equal(getEntityProperties('H2O').stateOfMatter, 'liquid');
  assert.equal(getEntityProperties('CO2').stateOfMatter, 'gas');
  assert.equal(getEntityProperties('ALCOHOL_FLAME').isFlameOrHeatSource, true);
});

// 27. Real Tripod Heating Guard, Borosilicate Glass Thermal-Shock Shatter (260°C / ΔT>=150°C) & Salt/Sugar/Sand Dissolution & Mixture
test('E13: Tripod no self-heat, Glass thermal shock shatter thresholds & Salt/Sugar/Sand dissolution + filtration', () => {
  // 1. Tripod must NOT expose a self-heating 'heat_on' flame toggle (requires lit alcohol lamp underneath!)
  const tripodActs = getGlbActionsForAsset('tripod_gauze');
  assert.equal(tripodActs.some((a) => a.id === 'heat_on'), false, 'Tripod must NEVER self-ignite without an alcohol lamp!');

  // 2. Real Borosilicate Glass Thermal Shock Physics
  assert.equal(GLASS_DRY_WARN_C, 160);
  assert.equal(GLASS_SHATTER_DRY_C, 260);
  const boilSafe = evaluateGlassThermalShock({
    materialId: 'borosilicate_glass',
    glassTempC: 100,
    isEmptyGlass: false,
    directFlameContact: true
  });
  assert.equal(boilSafe.status, 'safe');

  const dryWarn = evaluateGlassThermalShock({
    materialId: 'borosilicate_glass',
    glassTempC: 175,
    isEmptyGlass: true,
    directFlameContact: true
  });
  assert.equal(dryWarn.status, 'overheat_warning');

  const dryShatter = evaluateGlassThermalShock({
    materialId: 'borosilicate_glass',
    glassTempC: 265,
    isEmptyGlass: true,
    directFlameContact: true
  });
  assert.equal(dryShatter.status, 'shattered');

  const coldShock = evaluateGlassThermalShock({
    materialId: 'borosilicate_glass',
    glassTempC: 195,
    isEmptyGlass: true,
    directFlameContact: false,
    incomingLiquidTempC: 25
  });
  assert.equal(coldShock.status, 'shattered');
  assert.ok(coldShock.deltaT_C >= 150);

  // 3. Real Salt / Sugar Dissolution vs Saturation vs Sand Heterogeneous Mixture!
  const eng = new ScienceLabEngine();
  eng.execute({ action: 'spawn', apparatusType: 'beaker', count: 1, label: '용해 비커' });
  const bId = eng.getState().objects.find((o) => o.label === '용해 비커')!.id;
  eng.execute({ action: 'add_species', id: bId, speciesId: 'H2O', amount: 100, unit: 'mL' });
  eng.execute({ action: 'add_species', id: bId, speciesId: 'NaCl', amount: 10, unit: 'g' });
  const objDissolved = eng.getState().objects.find((o) => o.id === bId)!;
  const d1 = describeDissolutionAndMixtureState(objDissolved.contents, objDissolved.temp_K);
  assert.equal(d1.kind, 'solution_dissolved');
  assert.ok(d1.dissolvedSolute_g >= 9.9 && d1.undissolvedSoluble_g <= 0.01);

  eng.execute({ action: 'add_species', id: bId, speciesId: 'NaCl', amount: 50, unit: 'g' });
  const objSat = eng.getState().objects.find((o) => o.id === bId)!;
  const d2 = describeDissolutionAndMixtureState(objSat.contents, objSat.temp_K);
  assert.equal(d2.kind, 'solution_saturated');
  assert.ok(d2.undissolvedSoluble_g > 15, 'Excess salt above solubility limit must settle as solid');

  eng.execute({ action: 'add_species', id: bId, speciesId: 'SiO2', amount: 8, unit: 'g' });
  const objMix = eng.getState().objects.find((o) => o.id === bId)!;
  const d3 = describeDissolutionAndMixtureState(objMix.contents, objMix.temp_K);
  assert.equal(d3.kind, 'heterogeneous_mixture');
  assert.ok(d3.insolubleSolid_g >= 7.9);
});

console.log(`\nALL ${passed} TEST SUITES PASSED ✓`);
