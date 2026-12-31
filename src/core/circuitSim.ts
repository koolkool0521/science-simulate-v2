export type CircuitConnectionMode = 'series' | 'parallel';

export interface CircuitCornerConfig {
  batteryCount: 1 | 2 | 3 | 4;
  batteryConnection: CircuitConnectionMode;
  resistorOhm: 0 | 5 | 10 | 20 | 50;
  hasBulb: boolean;
  bulbCount: 1 | 2;
  bulbConnection: CircuitConnectionMode;
  hasMotor: boolean;
  switchClosed: boolean;
  polarityReversed: boolean;
}

export interface CircuitCornerMetrics {
  totalVoltage_V: number;
  totalResistance_Ohm: number;
  totalCurrent_A: number;
  bulbCurrent_A: number;
  bulbPower_W: number;
  bulbBrightness_pct: number; // 0..150
  motorRpm: number;
  flowDirection: 1 | -1;
  isCircuitClosed: boolean;
  isShortCircuit: boolean;
  isOverheated: boolean;
  statusKo: string;
  lessonKo: string;
}

export const DEFAULT_CIRCUIT_CONFIG: CircuitCornerConfig = {
  batteryCount: 2,
  batteryConnection: 'series',
  resistorOhm: 0,
  hasBulb: true,
  bulbCount: 1,
  bulbConnection: 'series',
  hasMotor: true,
  switchClosed: true,
  polarityReversed: false
};

const BULB_RESISTANCE_OHM = 10.0;
const MOTOR_RESISTANCE_OHM = 8.0;
const CELL_VOLTAGE_V = 1.5;
const CELL_INTERNAL_OHM = 0.3;

/**
 * Exact Ohm's Law & Series/Parallel elementary-to-middle-school electrical circuit solver.
 * - Series batteries: V_total = 1.5 * N (brighter bulb, faster motor!)
 * - Parallel batteries: V_total = 1.5 V (same brightness as 1 battery, longer battery life!)
 * - Resistors (5/10/20/50 Ohm): lower current -> dimmer bulb & slower motor!
 * - Series bulbs: dimmer each; Parallel bulbs: each gets full branch voltage -> brighter!
 */
export function solveCircuitCorner(cfg: CircuitCornerConfig): CircuitCornerMetrics {
  const totalVoltage_V =
    cfg.batteryConnection === 'series' ? CELL_VOLTAGE_V * cfg.batteryCount : CELL_VOLTAGE_V;
  const rInternal =
    cfg.batteryConnection === 'series'
      ? CELL_INTERNAL_OHM * cfg.batteryCount
      : CELL_INTERNAL_OHM / cfg.batteryCount;

  const flowDirection: 1 | -1 = cfg.polarityReversed ? -1 : 1;

  if (!cfg.switchClosed) {
    return {
      totalVoltage_V,
      totalResistance_Ohm: Infinity,
      totalCurrent_A: 0,
      bulbCurrent_A: 0,
      bulbPower_W: 0,
      bulbBrightness_pct: 0,
      motorRpm: 0,
      flowDirection,
      isCircuitClosed: false,
      isShortCircuit: false,
      isOverheated: false,
      statusKo: '스위치가 열려(OFF) 회로가 끊어져 전류가 흐르지 않습니다.',
      lessonKo: '스위치를 닫아(ON) 건전지·전선·전구가 하나의 닫힌 회로로 연결되어야 불이 켜집니다.'
    };
  }

  const hasLoad = cfg.hasBulb || cfg.hasMotor || cfg.resistorOhm > 0;
  if (!hasLoad) {
    const shortI = totalVoltage_V / rInternal;
    return {
      totalVoltage_V,
      totalResistance_Ohm: Number(rInternal.toFixed(2)),
      totalCurrent_A: Number(shortI.toFixed(2)),
      bulbCurrent_A: 0,
      bulbPower_W: 0,
      bulbBrightness_pct: 0,
      motorRpm: 0,
      flowDirection,
      isCircuitClosed: true,
      isShortCircuit: true,
      isOverheated: true,
      statusKo: '⚠️ 합선(단락) 경고! 전구나 저항 없이 전선만 연결되어 과전류가 흐릅니다!',
      lessonKo: '전구·모터·저항 중 하나 이상을 연결해야 안전하게 전류가 흐릅니다.'
    };
  }

  let rBulbGroup = 0;
  if (cfg.hasBulb) {
    if (cfg.bulbCount === 1) {
      rBulbGroup = BULB_RESISTANCE_OHM;
    } else if (cfg.bulbConnection === 'series') {
      rBulbGroup = BULB_RESISTANCE_OHM * 2;
    } else {
      rBulbGroup = BULB_RESISTANCE_OHM / 2;
    }
  }

  const rMotor = cfg.hasMotor ? MOTOR_RESISTANCE_OHM : 0;
  const totalResistance_Ohm = rInternal + cfg.resistorOhm + rBulbGroup + rMotor;
  const totalCurrent_A = totalVoltage_V / totalResistance_Ohm;

  // Individual bulb current
  const bulbCurrent_A = !cfg.hasBulb
    ? 0
    : cfg.bulbCount === 2 && cfg.bulbConnection === 'parallel'
    ? totalCurrent_A / 2
    : totalCurrent_A;

  const bulbPower_W = bulbCurrent_A * bulbCurrent_A * BULB_RESISTANCE_OHM;

  // Calibrated brightness: 1.5V + 1 bulb (I ~ 0.145A, P ~ 0.21W) => ~42%;
  // 3.0V + 1 bulb (I ~ 0.28A, P ~ 0.80W) => ~98%; 4.5V => ~135% dazzling!
  const bulbBrightness_pct = cfg.hasBulb ? Math.min(150, Math.round(Math.pow(bulbPower_W / 0.82, 0.55) * 100)) : 0;
  const isOverheated = bulbCurrent_A > 0.50 || (cfg.batteryCount === 4 && cfg.batteryConnection === 'series' && cfg.resistorOhm === 0 && !cfg.hasMotor && cfg.bulbCount === 1);

  const motorRpm = cfg.hasMotor ? Math.round(Math.min(1800, totalCurrent_A * 2200)) : 0;

  let statusKo = `⚡ 전압 ${totalVoltage_V.toFixed(1)}V · 전류 ${totalCurrent_A.toFixed(2)}A`;
  if (isOverheated) {
    statusKo = '🔥 과전류 주의! 건전지 4개 직렬 전압이 매우 높아 저항을 추가하면 안전해요!';
  } else if (cfg.hasBulb && cfg.hasMotor) {
    statusKo = `💡 전구 밝기 ${bulbBrightness_pct}% · 🌀 모터 ${motorRpm} RPM (${cfg.polarityReversed ? '역회전' : '정회전'})`;
  } else if (cfg.hasBulb) {
    statusKo = `💡 꼬마전구 점등 중 · 밝기 ${bulbBrightness_pct}% (${totalVoltage_V.toFixed(1)}V)`;
  } else if (cfg.hasMotor) {
    statusKo = `🌀 전동기 회전 중 · ${motorRpm} RPM (${cfg.polarityReversed ? '반시계' : '시계'} 방향)`;
  }

  let lessonKo = '전류를 크게 하면 전구가 더 밝아지고 모터가 더 빠르게 돌아요.';
  if (cfg.batteryConnection === 'series' && cfg.batteryCount >= 2) {
    lessonKo = `건전지 ${cfg.batteryCount}개 직렬 연결(${totalVoltage_V.toFixed(1)}V): 전압이 커져 전구가 훨씬 밝아지고 모터도 빨라집니다!`;
  } else if (cfg.batteryConnection === 'parallel' && cfg.batteryCount >= 2) {
    lessonKo = `건전지 ${cfg.batteryCount}개 병렬 연결(1.5V): 밝기는 1개와 같지만 전지를 훨씬 오래 쓸 수 있어요!`;
  }
  if (cfg.resistorOhm > 0) {
    lessonKo = `저항기(${cfg.resistorOhm}Ω)가 전류의 흐름을 방해해 전류가 줄어들고, 전구 밝기와 모터 속도가 낮아집니다.`;
  }

  return {
    totalVoltage_V: Number(totalVoltage_V.toFixed(2)),
    totalResistance_Ohm: Number(totalResistance_Ohm.toFixed(2)),
    totalCurrent_A: Number(totalCurrent_A.toFixed(3)),
    bulbCurrent_A: Number(bulbCurrent_A.toFixed(3)),
    bulbPower_W: Number(bulbPower_W.toFixed(3)),
    bulbBrightness_pct,
    motorRpm,
    flowDirection,
    isCircuitClosed: true,
    isShortCircuit: false,
    isOverheated,
    statusKo,
    lessonKo
  };
}
