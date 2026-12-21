import { lookupVerifiedSolutionDensity, pruneZeroSpecies } from './chemistry.ts';
import type { EnvironmentState, LabObject, RoomState } from './types.ts';

export const FIXED_DT_S = 0.05; // 20 Hz deterministic simulation step
export const R_L_ATM_MOL_K = 0.082057; // matches Preview.html: n(mmol) * 0.082057 * T(K) / P(atm) -> mL
export const WATER_CP_J_G_K = 4.184;
export const WATER_LATENT_FUSION_J_G = 334.0;
export const WATER_LATENT_VAPOR_J_G = 2260.0;

export function kelvinToCelsius(k: number): number {
  return k - 273.15;
}

export function celsiusToKelvin(c: number): number {
  return c + 273.15;
}

export function getContentsMass_g(obj: LabObject): number {
  return obj.contents.reduce((sum, s) => sum + s.mass_g, 0);
}

/**
 * Computes total mass of an object INCLUDING all objects mounted inside/on top of it (recursively).
 * Crucial for A_Lab.md Force/Motion: "수레에 올린 비커의 내용물까지 총질량에 합산한다."
 */
export function getRecursiveTotalMass_g(objId: string, allObjects: LabObject[], visited = new Set<string>()): number {
  if (visited.has(objId)) return 0;
  visited.add(objId);
  const obj = allObjects.find((o) => o.id === objId);
  if (!obj) return 0;
  let total = obj.tare_g + getContentsMass_g(obj) + (obj.meta.outerCondensation_g ?? 0);
  for (const child of allObjects) {
    if (child.containerId === objId) {
      total += getRecursiveTotalMass_g(child.id, allObjects, visited);
    }
  }
  return total;
}

/**
 * Total conserved mass of the entire room (all object contents + outer condensation + escaped gas + evaporated water + spilled mass - ambient condensation source).
 */
export function getSystemContentsMass_g(objects: LabObject[], env: EnvironmentState): number {
  const inObjects = objects.reduce(
    (sum, o) => sum + getContentsMass_g(o) + (o.meta.outerCondensation_g ?? 0),
    0
  );
  return (
    inObjects +
    env.escapedGas_g +
    env.evaporatedWater_g +
    env.spilledMass_g -
    env.condensationSource_g
  );
}

/**
 * Ideal gas volume in mL: V = n(mmol) * 0.082057 * T(K) / P(atm).
 * At n = 3 mmol, T = 298.15 K (25 °C), P = 1 atm -> 73.3959... mL (~73.4 mL).
 */
export function computeIdealGasVolume_mL(mmol: number, temp_K: number, pressure_atm = 1.0): number {
  if (mmol <= 0 || pressure_atm <= 0) return 0;
  return (mmol * R_L_ATM_MOL_K * temp_K) / pressure_atm;
}

/**
 * Boyle's Law & Charles's Law for piston syringe vs rigid container (A_Lab.md Gas/Pressure).
 * Rigid container NEVER changes volume when pressure changes!
 */
export function computeGasContainerState(
  initialV_mL: number,
  initialP_atm: number,
  initialT_K: number,
  targetP_atm: number,
  targetT_K: number,
  isRigid: boolean
): { volume_mL: number; pressure_atm: number } {
  if (isRigid) {
    const newP = initialP_atm * (targetT_K / Math.max(initialT_K, 1));
    return { volume_mL: initialV_mL, pressure_atm: newP };
  }
  const newV = (initialV_mL * initialP_atm * targetT_K) / (Math.max(targetP_atm, 0.05) * Math.max(initialT_K, 1));
  return { volume_mL: newV, pressure_atm: targetP_atm };
}

/**
 * String fundamental frequency (A_Lab.md Sound/Vibration): f = sqrt(T / mu) / (2 * L)
 */
export function computeStringFrequency_Hz(length_m: number, tension_N: number, linearDensity_kg_m: number): number {
  if (length_m <= 0 || tension_N <= 0 || linearDensity_kg_m <= 0) return 0;
  return Math.sqrt(tension_N / linearDensity_kg_m) / (2 * length_m);
}

/**
 * Optical reflection & refraction (A_Lab.md Optics).
 * Normal incidence (0°) keeps direction; oblique air (n=1.0) -> water (n=1.333) follows Snell's law.
 */
export function computeOpticsAngles(
  incident_deg: number,
  n1 = 1.0,
  n2 = 1.333
): { reflected_deg: number; refracted_deg: number | null } {
  const clamped = Math.max(-89, Math.min(89, incident_deg));
  const rad = (clamped * Math.PI) / 180;
  const sinT2 = (n1 / n2) * Math.sin(rad);
  if (Math.abs(sinT2) > 1) {
    return { reflected_deg: clamped, refracted_deg: null }; // total internal reflection
  }
  const refracted_deg = (Math.asin(sinT2) * 180) / Math.PI;
  return { reflected_deg: clamped, refracted_deg };
}

/**
 * Circuit graph evaluation (A_Lab.md Electricity & 00_README.md safety).
 * - Open circuit -> off (0 W)
 * - Direct battery-to-battery or zero-resistance loop -> short circuit rejected!
 * - Direct terminal-to-liquid connection -> rejected (safety guard)!
 * - Verified hotplate in closed circuit -> delivers electrical power P = V^2 / R to thermal module!
 */
export interface CircuitEvaluation {
  ok: boolean;
  code: 'closed' | 'open' | 'short_circuit_blocked' | 'liquid_contact_blocked';
  message: string;
  current_A: number;
  power_W: number;
  activeLoads: string[];
  polarity: 1 | -1;
}

export function evaluateCircuit(objects: LabObject[]): CircuitEvaluation {
  const batteries = objects.filter((o) => o.type === 'battery');
  if (batteries.length === 0) {
    return { ok: true, code: 'open', message: '전원이 연결되지 않음', current_A: 0, power_W: 0, activeLoads: [], polarity: 1 };
  }

  // Check forbidden connection to liquid containers
  for (const obj of objects) {
    if (obj.type === 'battery' || obj.type === 'switch' || obj.type === 'bulb') {
      for (const targetId of obj.connections) {
        const target = objects.find((t) => t.id === targetId);
        if (target && (target.type === 'beaker' || target.type === 'cup' || target.type === 'evaporating_dish')) {
          return {
            ok: false,
            code: 'liquid_contact_blocked',
            message: '안전 제한: 전기 단자를 용액이나 비커에 직접 접촉시키는 동작은 지원하지 않습니다. 검증된 가상 발열판만 연결하세요.',
            current_A: 0,
            power_W: 0,
            activeLoads: [],
            polarity: 1
          };
        }
      }
    }
  }

  // Check if any battery has a closed path through connected devices
  const activeBatteries = batteries.filter((b) => b.connections.length > 0);
  if (activeBatteries.length === 0) {
    return { ok: true, code: 'open', message: '열린 회로입니다.', current_A: 0, power_W: 0, activeLoads: [], polarity: 1 };
  }

  // Gather connected component starting from first connected battery
  const start = activeBatteries[0];
  const visited = new Set<string>();
  const queue = [start.id];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (visited.has(cur)) continue;
    visited.add(cur);
    const node = objects.find((o) => o.id === cur);
    if (!node) continue;
    for (const next of node.connections) {
      if (!visited.has(next)) queue.push(next);
    }
  }

  const component = objects.filter((o) => visited.has(o.id));
  const switches = component.filter((o) => o.type === 'switch');
  const openSwitch = switches.find((s) => !s.meta.switchClosed);
  if (openSwitch) {
    return { ok: true, code: 'open', message: '스위치가 열려 전류가 흐르지 않습니다.', current_A: 0, power_W: 0, activeLoads: [], polarity: start.meta.polarity ?? 1 };
  }

  // Must have a closed loop (every node in circuit has degree >= 2, OR battery connects to switch/load returning to battery)
  const loads = component.filter((o) => o.type === 'bulb' || (o.type === 'hotplate' && o.meta.isVerifiedHeater));
  const compBatteries = component.filter((o) => o.type === 'battery');

  // Short circuit detection: battery connected directly to itself or through closed switch with ZERO load resistance!
  const hasLoop = component.length >= 2 && component.every((n) => n.connections.length >= 2);
  if (hasLoop && loads.length === 0) {
    return {
      ok: false,
      code: 'short_circuit_blocked',
      message: '안전 차단: 부하(전구 또는 검증된 발열판) 없이 전지가 단락되었습니다. 실행 전 차단합니다.',
      current_A: 0,
      power_W: 0,
      activeLoads: [],
      polarity: start.meta.polarity ?? 1
    };
  }

  if (!hasLoop || loads.length === 0) {
    return { ok: true, code: 'open', message: '닫힌 회로가 완성되지 않았습니다.', current_A: 0, power_W: 0, activeLoads: [], polarity: start.meta.polarity ?? 1 };
  }

  const totalV = compBatteries.reduce((s, b) => s + (b.meta.voltage_V ?? 1.5) * (b.meta.polarity ?? 1), 0);
  const totalR = loads.reduce((s, l) => s + (l.meta.resistance_ohm ?? 6), 0);
  if (totalR <= 0.01) {
    return {
      ok: false,
      code: 'short_circuit_blocked',
      message: '안전 차단: 회로 저항이 너무 작아 단락 위험이 있습니다.',
      current_A: 0,
      power_W: 0,
      activeLoads: [],
      polarity: 1
    };
  }

  const current_A = Math.abs(totalV) / totalR;
  const power_W = current_A * current_A * totalR;

  return {
    ok: true,
    code: 'closed',
    message: `닫힌 회로 작동 중 (${Math.abs(totalV).toFixed(1)} V, ${current_A.toFixed(2)} A, ${power_W.toFixed(1)} W)`,
    current_A,
    power_W,
    activeLoads: loads.map((l) => l.id),
    polarity: totalV >= 0 ? 1 : -1
  };
}

/**
 * Step all continuous physics & sensors for one fixed timestep (dt_s).
 */
export function stepPhysicsAndSensors(state: RoomState, dt_s = FIXED_DT_S): void {
  const { objects, environment } = state;

  // 1. Evaluate electrical circuit & update bulbs / verified hotplates
  const circuit = evaluateCircuit(objects);
  for (const obj of objects) {
    if (obj.type === 'bulb') {
      const on = circuit.ok && circuit.code === 'closed' && circuit.activeLoads.includes(obj.id);
      obj.meta.circuitClosed = on;
      obj.meta.brightness = on ? Math.min(1, circuit.power_W / 3.0) : 0;
    }
    if (obj.type === 'hotplate') {
      // Hotplate can be powered either by verified closed circuit OR by its own lab bench power toggle
      if (circuit.ok && circuit.code === 'closed' && circuit.activeLoads.includes(obj.id)) {
        obj.meta.circuitClosed = true;
        obj.meta.power_W = Math.max(obj.meta.power_W ?? 0, circuit.power_W * 25); // scaled lab heater output
      }
      // Transfer heat to any container resting ON the hotplate
      const power = obj.meta.power_W ?? 0;
      if (power > 0 && obj.meta.isVerifiedHeater) {
        const mounted = objects.filter((child) => child.containerId === obj.id);
        for (const vessel of mounted) {
          applyThermalEnergy(vessel, power * dt_s, environment);
        }
      }
    }
  }

  // 2. Cold-surface condensation from ambient air (A_Lab.md 4-1-06)
  for (const obj of objects) {
    if ((obj.type === 'beaker' || obj.type === 'cup') && obj.temp_K < environment.ambientTemp_K - 10) {
      const deltaT = environment.ambientTemp_K - obj.temp_K;
      const condRate_g_s = 0.002 * (environment.humidity_pct / 50) * (deltaT / 10);
      const addCond = condRate_g_s * dt_s;
      obj.meta.outerCondensation_g = (obj.meta.outerCondensation_g ?? 0) + addCond;
      environment.condensationSource_g += addCond;
    }
  }

  // 3. Cart dynamics: a = F_net / m_total (with mounted container & contents mass!)
  for (const obj of objects) {
    if (obj.type === 'cart') {
      const totalMass_g = getRecursiveTotalMass_g(obj.id, objects);
      const totalMass_kg = Math.max(totalMass_g / 1000, 1e-6);
      const netForce = obj.meta.netForce_N ?? 0;
      const accel = netForce / totalMass_kg;
      obj.meta.accel_m_s2 = accel;
      if (netForce !== 0 || Math.abs(obj.meta.velocity_m_s ?? 0) > 1e-4) {
        // Realistic light rolling resistance + elastic spring bumper bounce at track ends
        const prevV = obj.meta.velocity_m_s ?? 0;
        const v = (prevV + accel * dt_s) * (netForce === 0 ? 0.96 : 1.0);
        const trackLen = obj.meta.trackLength_m ?? 2.0;
        let pos = (obj.meta.position_m ?? 0) + v * dt_s;
        if (pos > trackLen) {
          pos = trackLen;
          obj.meta.velocity_m_s = -Math.abs(v) * 0.55; // spring bumper bounce!
        } else if (pos < 0) {
          pos = 0;
          obj.meta.velocity_m_s = Math.abs(v) * 0.55;
        } else {
          obj.meta.velocity_m_s = v;
        }
        obj.meta.position_m = pos;
      }
    }
  }

  // 4. Refresh Gas Collectors (live V = nRT/P using collector gas temperature!)
  for (const obj of objects) {
    if (obj.type === 'gas_collector') {
      const gasMmol = obj.meta.collectedGas_mmol ?? 0;
      const gasT_K = obj.meta.gasTemp_K ?? obj.temp_K;
      obj.meta.collectedGasVolume_mL = computeIdealGasVolume_mL(gasMmol, gasT_K, environment.pressure_atm);
    }
  }

  // 5. Refresh Scales (reads recursive mass of mounted objects minus tare offset)
  for (const obj of objects) {
    if (obj.type === 'scale') {
      const mounted = objects.filter((child) => child.containerId === obj.id);
      const load_g = mounted.reduce((s, child) => s + getRecursiveTotalMass_g(child.id, objects), 0);
      const offset = obj.meta.tareOffset_g ?? 0;
      obj.meta.lastReading_g = load_g - offset;
    }
  }

  // 6. Refresh Thermometers (reads exact temp of probed object or ambient)
  for (const obj of objects) {
    if (obj.type === 'thermometer') {
      const target = obj.meta.probeTargetId ? objects.find((o) => o.id === obj.meta.probeTargetId) : null;
      const readK = target ? target.temp_K : environment.ambientTemp_K;
      obj.temp_K = readK;
      obj.meta.reading_C = kelvinToCelsius(readK);
      obj.meta.stabilized = true;
    }
  }

  // 7. Refresh Floaters / Hydrometers (strictly verified density table only!)
  for (const obj of objects) {
    if (obj.type === 'floater') {
      const vessel = obj.containerId ? objects.find((o) => o.id === obj.containerId) : null;
      if (vessel) {
        const res = lookupVerifiedSolutionDensity(vessel.contents);
        obj.meta.densityStatus = res.status;
        if (res.status === 'verified' && res.density_g_mL !== null) {
          // Higher density -> floats higher (calibrated 4.0 cm at water 1.00 g/mL, +15 cm per +1.0 g/mL)
          obj.meta.floatHeight_cm = Number((4.0 + (res.density_g_mL - 0.9982) * 15.0).toFixed(2));
        } else {
          obj.meta.floatHeight_cm = null;
        }
      } else {
        obj.meta.floatHeight_cm = null;
      }
    }
  }

  // 8. Refresh String Boards & Optical Benches
  for (const obj of objects) {
    if (obj.type === 'string_board') {
      obj.meta.fundamentalFreq_Hz = computeStringFrequency_Hz(
        obj.meta.stringLength_m ?? 0.6,
        obj.meta.stringTension_N ?? 20,
        obj.meta.stringLinearDensity_kg_m ?? 0.001
      );
    }
    if (obj.type === 'optical_bench') {
      const ang = computeOpticsAngles(obj.meta.incidentAngle_deg ?? 30, 1.0, 1.333);
      obj.meta.refractedAngle_deg = ang.refracted_deg;
    }
  }
}

/**
 * Apply thermal energy (Joules) to a vessel:
 * - Latent heat plateau at 0 °C (273.15 K) when solid ice is melting
 * - Sensible heating of water/contents using Cp
 * - Boiling/evaporation at 100 °C (373.15 K) records vaporized water in environment.evaporatedWater_g!
 */
export function applyThermalEnergy(vessel: LabObject, energy_J: number, env: EnvironmentState): void {
  if (energy_J <= 0) return;
  let remaining_J = energy_J;

  // Phase 1: Melt solid H2O (ice) at 273.15 K (constant temperature plateau!)
  const ice = vessel.contents.find((c) => c.speciesId === 'H2O' && c.phase === 'solid' && c.mass_g > 1e-9);
  if (ice && vessel.temp_K >= 273.15 - 1e-3) {
    vessel.temp_K = 273.15;
    const needed_J = ice.mass_g * WATER_LATENT_FUSION_J_G;
    if (remaining_J < needed_J) {
      const melted_g = remaining_J / WATER_LATENT_FUSION_J_G;
      const melted_mmol = (melted_g / 18.015) * 1000;
      ice.mass_g -= melted_g;
      ice.mmol -= melted_mmol;
      const liq = vessel.contents.find((c) => c.speciesId === 'H2O' && c.phase === 'liquid');
      if (liq) {
        liq.mass_g += melted_g;
        liq.mmol += melted_mmol;
      } else {
        vessel.contents.push({ speciesId: 'H2O', phase: 'liquid', mass_g: melted_g, mmol: melted_mmol, originId: ice.originId });
      }
      pruneZeroSpecies(vessel.contents);
      return;
    } else {
      remaining_J -= needed_J;
      const liq = vessel.contents.find((c) => c.speciesId === 'H2O' && c.phase === 'liquid');
      if (liq) {
        liq.mass_g += ice.mass_g;
        liq.mmol += ice.mmol;
      } else {
        vessel.contents.push({ speciesId: 'H2O', phase: 'liquid', mass_g: ice.mass_g, mmol: ice.mmol, originId: ice.originId });
      }
      ice.mass_g = 0;
      ice.mmol = 0;
      pruneZeroSpecies(vessel.contents);
    }
  }

  // Phase 2: Sensible heating up to 373.15 K (100 °C)
  const waterLiq = vessel.contents.find((c) => c.speciesId === 'H2O' && c.phase === 'liquid' && c.mass_g > 1e-9);
  const heatCapacity_J_K = Math.max(
    (waterLiq?.mass_g ?? 0) * WATER_CP_J_G_K + Math.max(vessel.tare_g * 0.84, 15),
    10
  );

  if (vessel.temp_K < 373.15) {
    const energyToBoil = (373.15 - vessel.temp_K) * heatCapacity_J_K;
    if (remaining_J < energyToBoil) {
      vessel.temp_K += remaining_J / heatCapacity_J_K;
      return;
    }
    remaining_J -= energyToBoil;
    vessel.temp_K = 373.15;
  }

  // Phase 3: Vaporize liquid water at 100 °C (if open vessel -> environment.evaporatedWater_g!)
  if (waterLiq && !vessel.meta.isSealed && remaining_J > 0) {
    const evap_g = Math.min(waterLiq.mass_g, remaining_J / WATER_LATENT_VAPOR_J_G);
    const evap_mmol = (evap_g / 18.015) * 1000;
    waterLiq.mass_g -= evap_g;
    waterLiq.mmol -= evap_mmol;
    env.evaporatedWater_g += evap_g;
    pruneZeroSpecies(vessel.contents);
  }
}
