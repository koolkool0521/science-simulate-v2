/**
 * Aerodynamic Wind Blower & Syringe Air-Blast Physics Engine.
 * - Computes aerodynamic drag force F = 0.5 * rho * Cd * A * v^2 on lab carts
 * - Evaluates whether light bench objects (paper pieces, loose powder) blow away,
 *   stay safely protected inside a vessel (beaker/dish), or are shielded in the wind shadow
 *   behind a heavier obstacle!
 */

export interface WindSource {
  id: string;
  x: number;
  z: number;
  dirX: number; // unit vector X
  dirZ: number; // unit vector Z
  speed_m_s: number; // 0..14 m/s
  coneHalfAngleRad: number;
  maxRange_m: number;
}

export interface WindBlocker {
  id: string;
  labelKo: string;
  x: number;
  z: number;
  radius_m: number;
  isHeavy: boolean;
}

export interface WindLightTarget {
  id: string;
  labelKo: string;
  x: number;
  z: number;
  isContained: boolean; // inside beaker / cup / evaporating dish -> protected!
}

export interface WindTargetEval {
  inCone: boolean;
  effectiveSpeed_m_s: number;
  status: 'out_of_range' | 'contained_safe' | 'shielded_safe' | 'blown';
  shieldedByLabelKo?: string;
  pushDirX: number;
  pushDirZ: number;
  pushSpeed_m_s: number;
}

/**
 * Computes cart acceleration (m/s^2) produced by wind hitting a lab cart sail/body.
 * Heavier cart => strictly lower acceleration under the same wind speed!
 */
export function computeWindCartAccel_m_s2(
  windSpeed_m_s: number,
  cartTotalMass_g: number,
  sailArea_m2 = 0.048
): number {
  if (windSpeed_m_s <= 0.1 || cartTotalMass_g <= 0) return 0;
  const rho = 1.225; // air density kg/m^3 at 20°C
  const cd = 1.22; // flat cart sail drag coefficient
  const force_N = 0.5 * rho * cd * sailArea_m2 * windSpeed_m_s * windSpeed_m_s;
  const mass_kg = cartTotalMass_g / 1000;
  // Rolling friction threshold (~0.025 N) so very gentle breeze doesn't creep unrealistically
  const netForce = Math.max(0, force_N - 0.025);
  return netForce / mass_kg;
}

/**
 * Evaluates a wind jet against a lightweight object (paper, powder pile, filter paper).
 * Checks:
 * 1) Inside wind cone & range
 * 2) Protected inside a vessel (beaker / dish / cup) -> contained_safe
 * 3) Blocked by a heavy obstacle positioned directly upwind along the wind ray -> shielded_safe
 * 4) Otherwise -> blown along the wind vector with distance-attenuated velocity!
 */
export function evaluateWindOnTarget(
  source: WindSource,
  target: WindLightTarget,
  blockers: WindBlocker[]
): WindTargetEval {
  if (source.speed_m_s <= 0.5) {
    return { inCone: false, effectiveSpeed_m_s: 0, status: 'out_of_range', pushDirX: 0, pushDirZ: 0, pushSpeed_m_s: 0 };
  }

  const vx = target.x - source.x;
  const vz = target.z - source.z;
  const dist = Math.hypot(vx, vz);
  if (dist < 0.04 || dist > source.maxRange_m) {
    return { inCone: false, effectiveSpeed_m_s: 0, status: 'out_of_range', pushDirX: 0, pushDirZ: 0, pushSpeed_m_s: 0 };
  }

  const nx = vx / dist;
  const nz = vz / dist;
  const dot = nx * source.dirX + nz * source.dirZ;
  const cosCone = Math.cos(source.coneHalfAngleRad);
  if (dot < cosCone) {
    return { inCone: false, effectiveSpeed_m_s: 0, status: 'out_of_range', pushDirX: 0, pushDirZ: 0, pushSpeed_m_s: 0 };
  }

  // Distance & off-axis attenuation
  const radialFactor = Math.max(0.25, 1 - dist / (source.maxRange_m * 1.15));
  const angleFactor = Math.max(0.35, (dot - cosCone) / Math.max(0.001, 1 - cosCone));
  const effectiveSpeed_m_s = source.speed_m_s * radialFactor * (0.45 + 0.55 * angleFactor);

  if (effectiveSpeed_m_s < 1.2) {
    return { inCone: true, effectiveSpeed_m_s, status: 'out_of_range', pushDirX: nx, pushDirZ: nz, pushSpeed_m_s: 0 };
  }

  if (target.isContained) {
    return {
      inCone: true,
      effectiveSpeed_m_s,
      status: 'contained_safe',
      pushDirX: nx,
      pushDirZ: nz,
      pushSpeed_m_s: 0
    };
  }

  // Wind-shadow ray-circle intersection check against heavy blockers situated between source and target!
  for (const b of blockers) {
    if (!b.isHeavy || b.id === source.id || b.id === target.id) continue;
    const bx = b.x - source.x;
    const bz = b.z - source.z;
    const proj = bx * nx + bz * nz;
    if (proj <= 0.03 || proj >= dist - 0.02) continue; // must lie strictly BETWEEN blower and target
    const perpDist = Math.abs(bx * nz - bz * nx);
    // Slight wind-shadow widening behind heavier objects (+0.03m wake margin)
    if (perpDist <= b.radius_m + 0.03) {
      return {
        inCone: true,
        effectiveSpeed_m_s: effectiveSpeed_m_s * 0.15,
        status: 'shielded_safe',
        shieldedByLabelKo: b.labelKo,
        pushDirX: nx,
        pushDirZ: nz,
        pushSpeed_m_s: 0
      };
    }
  }

  return {
    inCone: true,
    effectiveSpeed_m_s,
    status: 'blown',
    pushDirX: nx,
    pushDirZ: nz,
    pushSpeed_m_s: Math.min(2.2, effectiveSpeed_m_s * 0.14)
  };
}
