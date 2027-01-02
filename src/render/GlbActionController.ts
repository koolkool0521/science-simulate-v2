import * as THREE from 'three';
import { LabParticleSystem } from './LabParticleSystem.ts';

export interface GlbActionDef {
  id: string;
  labelKo: string;
  icon: string;
  toggle?: boolean;
}

const GLB_ACTIONS_BY_ASSET: Record<string, GlbActionDef[]> = {
  alcohol_lamp: [
    { id: 'ignite', labelKo: '불 켜기 / 끄기', icon: '🔥', toggle: true },
    { id: 'cap_cover', labelKo: '뚜껑 덮어 끄기', icon: '🧯' }
  ],
  tripod_gauze: [{ id: 'check_heat', labelKo: '가열 방법 안내 (아래 알코올램프 필요)', icon: 'ℹ️' }],
  gas_lighter: [{ id: 'spark', labelKo: '불꽃 점화하기', icon: '⚡' }],
  safety_goggles: [{ id: 'demo_wear', labelKo: '착용 자세 시연', icon: '🥽', toggle: true }],
  electronic_scale: [{ id: 'weigh', labelKo: '영점 · 무게 측정', icon: '⚖️' }],
  microscope: [
    { id: 'rotate_lens', labelKo: '배율 변경 (40×→400×)', icon: '🔬' },
    { id: 'focus', labelKo: '초점 나사 조절', icon: '🎯', toggle: true }
  ],
  human_torso: [
    { id: 'heartbeat', labelKo: '심장 박동 · 폐 호흡', icon: '💓', toggle: true },
    { id: 'digest', labelKo: '위·장 소화 운동', icon: '🍽️', toggle: true }
  ],
  human_skeleton: [{ id: 'wave', labelKo: '관절 움직임 시연', icon: '🦴', toggle: true }],
  flower_anatomy: [{ id: 'pollinate', labelKo: '꽃가루받이 시연', icon: '🌼', toggle: true }],
  plant_cell: [{ id: 'photosynthesis', labelKo: '광합성 · 산소 방출', icon: '🌿', toggle: true }],
  magnifying_glass: [{ id: 'inspect', labelKo: '확대 관찰 스캔', icon: '🔍', toggle: true }],
  battery_holder: [{ id: 'toggle_power', labelKo: '전지 전원 연결', icon: '🔋', toggle: true }],
  bulb_socket: [{ id: 'light_on', labelKo: '꼬마전구 켜기', icon: '💡', toggle: true }],
  circuit_switch: [{ id: 'toggle_switch', labelKo: '스위치 닫기 / 열기', icon: '🔘', toggle: true }],
  electric_motor: [{ id: 'spin', labelKo: '전동기 회전 ON/OFF', icon: '⚙️', toggle: true }],
  flashlight: [{ id: 'beam', labelKo: '손전등 빛 비추기', icon: '🔦', toggle: true }],
  lab_cart: [{ id: 'roll', labelKo: '수레 굴리기 시연', icon: '🚗', toggle: true }],
  balance_scale: [
    { id: 'tilt_left', labelKo: '왼쪽 무겁게', icon: '⬅️' },
    { id: 'balance', labelKo: '수평 맞추기', icon: '⚖️' },
    { id: 'tilt_right', labelKo: '오른쪽 무겁게', icon: '➡️' }
  ],
  globe: [{ id: 'spin', labelKo: '지구 자전 ON/OFF', icon: '🌍', toggle: true }],
  volcano_model: [{ id: 'erupt', labelKo: '화산 분출 시연!', icon: '🌋', toggle: true }],
  rock_specimens: [{ id: 'inspect_rocks', labelKo: '암석 표본 확대 회전', icon: '🪨', toggle: true }],
  fossil_sample: [{ id: 'brush', labelKo: '화석 발굴 먼지 털기', icon: '🖌️' }],
  telescope: [{ id: 'aim_sky', labelKo: '천체 추적 조준', icon: '🔭', toggle: true }],
  compass: [{ id: 'align_north', labelKo: '자석 흔들림 · 자북 정렬', icon: '🧭' }],
  weather_vane: [{ id: 'wind_gust', labelKo: '바람 불어오기', icon: '💨', toggle: true }]
};

export function getGlbActionsForAsset(assetId: string): GlbActionDef[] {
  return GLB_ACTIONS_BY_ASSET[assetId] ?? [];
}

interface RestPose {
  pos: THREE.Vector3;
  rot: THREE.Euler;
  scale: THREE.Vector3;
}

/**
 * Interactive 3D Action, Light & Particle Controller for ALL 25 External .glb Models.
 */
export class GlbActionController {
  readonly assetId: string;
  private modelRoot: THREE.Object3D;
  private wrapper: THREE.Group;
  private activeToggles = new Set<string>();
  private restPoses = new Map<THREE.Object3D, RestPose>();
  private particles: LabParticleSystem | null = null;
  private pointLight: THREE.PointLight | null = null;
  private beamCone: THREE.Mesh | null = null;

  // Per-asset animation state variables
  private impulseTimer = 0;
  private currentImpulseId: string | null = null;
  private magnificationStep = 0;
  private balanceTarget = 0; // -1 left, 0 balanced, +1 right
  private balanceCurrent = 0;
  private compassAngle = 0;
  private compassVel = 0;
  private windAngle = 0;
  private lampCapProgress = 0; // 0 = parked beside lamp (open), 1 = seated snugly over wick (snuffed!)
  private snuffSmokeTimer = 0;

  constructor(assetId: string, wrapper: THREE.Group, modelRoot: THREE.Object3D) {
    this.assetId = assetId;
    this.wrapper = wrapper;
    this.modelRoot = modelRoot;

    // Cache resting transforms for every named node in the GLB
    this.modelRoot.traverse((ch) => {
      if (ch.name) {
        this.restPoses.set(ch, {
          pos: ch.position.clone(),
          rot: ch.rotation.clone(),
          scale: ch.scale.clone()
        });
      }
    });

    // Enable natural idle living state for select educational showcase models
    // NOTE: alcohol_lamp starts UNLIT (realistic classroom safety: must ignite explicitly or with gas lighter!)
    if (assetId === 'human_torso') {
      this.activeToggles.add('heartbeat');
    } else if (assetId === 'globe') {
      this.activeToggles.add('spin');
    }
  }

  getActions(): GlbActionDef[] {
    return getGlbActionsForAsset(this.assetId);
  }

  isActionActive(actionId: string): boolean {
    return this.activeToggles.has(actionId);
  }

  triggerAction(actionId: string): string {
    const def = this.getActions().find((a) => a.id === actionId);
    if (!def) return '';

    if (def.toggle) {
      if (this.activeToggles.has(actionId)) {
        this.activeToggles.delete(actionId);
        this.onToggleOff(actionId);
        return `${def.icon} ${def.labelKo} OFF`;
      } else {
        this.activeToggles.add(actionId);
        this.onToggleOn(actionId);
        return `${def.icon} ${def.labelKo} ON`;
      }
    }

    // One-shot / stateful actions
    this.currentImpulseId = actionId;
    this.impulseTimer = 1.6;

    if (this.assetId === 'tripod_gauze' && actionId === 'check_heat') {
      return '⚠️ 삼발이 자체에서는 불이 나오지 않아요! 아래에 알코올램프를 놓고 불을 켜면 쇠그물이 달궈져 위 용기를 가열합니다.';
    }
    if (this.assetId === 'alcohol_lamp' && actionId === 'cap_cover') {
      this.activeToggles.delete('ignite');
      this.onToggleOff('ignite');
      this.ensureParticles('smoke', 0xe2e8f0, new THREE.Vector3(0, 0.14, 0));
      this.particles?.setActive(true);
      this.snuffSmokeTimer = 1.4;
      return '🧯 뚜껑을 덮어 알코올램프 불을 안전하게 껐습니다! (하얀 연기 발생)';
    }
    if (this.assetId === 'gas_lighter' && actionId === 'spark') {
      this.ensurePointLight(0xffa94d, 2.2, 0.7, new THREE.Vector3(0, 0.19, 0));
      this.ensureParticles('bubbles', 0xffcc33, new THREE.Vector3(0, 0.18, 0));
      this.particles?.setActive(true);
      return '⚡ 가스 점화기에서 점화 불꽃이 튀었습니다!';
    }
    if (this.assetId === 'microscope' && actionId === 'rotate_lens') {
      this.magnificationStep = (this.magnificationStep + 1) % 3;
      const labels = ['40× (저배율)', '100× (중배율)', '400× (고배율)'];
      return `🔬 대물렌즈를 ${labels[this.magnificationStep]}로 회전했습니다.`;
    }
    if (this.assetId === 'balance_scale') {
      if (actionId === 'tilt_left') this.balanceTarget = -1;
      else if (actionId === 'tilt_right') this.balanceTarget = 1;
      else this.balanceTarget = 0;
      return `⚖️ 윗접시저울: ${def.labelKo}`;
    }
    if (this.assetId === 'compass' && actionId === 'align_north') {
      this.compassAngle = (Math.random() > 0.5 ? 1 : -1) * (1.2 + Math.random() * 0.8);
      this.compassVel = 0;
      return '🧭 나침반 바늘이 진동한 뒤 자북(N)을 향해 정렬됩니다.';
    }
    if (this.assetId === 'fossil_sample' && actionId === 'brush') {
      this.ensureParticles('smoke', 0xdccbb0, new THREE.Vector3(0, 0.07, 0));
      this.particles?.setActive(true);
      return '🖌️ 붓으로 모래 먼지를 털어 암모나이트 화석 무늬를 드러냈습니다!';
    }
    if (this.assetId === 'electronic_scale' && actionId === 'weigh') {
      return '⚖️ 전자저울 영점을 맞추고 정밀 측정을 수행했습니다.';
    }

    return `${def.icon} ${def.labelKo} 실행!`;
  }

  private onToggleOn(actionId: string): void {
    if (this.assetId === 'alcohol_lamp' && actionId === 'ignite') {
      this.ensureLampEffects();
      if (this.pointLight) this.pointLight.visible = true;
      this.particles?.setActive(true);
    } else if (this.assetId === 'tripod_gauze' && actionId === 'heat_on') {
      this.ensurePointLight(0xff6b2b, 1.4, 0.7, new THREE.Vector3(0, 0.14, 0));
      this.ensureParticles('steam', 0xfff3e0, new THREE.Vector3(0, 0.19, 0));
      this.particles?.setActive(true);
    } else if (this.assetId === 'volcano_model' && actionId === 'erupt') {
      this.ensurePointLight(0xff4d00, 3.2, 1.4, new THREE.Vector3(0, 0.30, 0));
      this.ensureParticles('smoke', 0xff5a1f, new THREE.Vector3(0, 0.27, 0));
      this.particles?.setActive(true);
    } else if (this.assetId === 'flashlight' && actionId === 'beam') {
      this.ensurePointLight(0xfff9db, 2.8, 1.8, new THREE.Vector3(0, 0.12, 0.18));
      this.ensureFlashlightCone();
      if (this.beamCone) this.beamCone.visible = true;
    } else if (this.assetId === 'bulb_socket' && actionId === 'light_on') {
      this.ensurePointLight(0xffe066, 2.5, 1.1, new THREE.Vector3(0, 0.10, 0));
    } else if (this.assetId === 'flower_anatomy' && actionId === 'pollinate') {
      this.ensureParticles('bubbles', 0xffd43b, new THREE.Vector3(0, 0.20, 0));
      this.particles?.setActive(true);
    } else if (this.assetId === 'plant_cell' && actionId === 'photosynthesis') {
      this.ensureParticles('bubbles', 0x69db7c, new THREE.Vector3(0, 0.16, 0));
      this.particles?.setActive(true);
    } else if (this.assetId === 'weather_vane' && actionId === 'wind_gust') {
      this.ensureParticles('wind', 0x38bdf8, new THREE.Vector3(-0.08, 0.24, 0));
      this.particles?.setActive(true);
    }
  }

  private onToggleOff(actionId: string): void {
    if (this.pointLight) this.pointLight.visible = false;
    if (this.beamCone) this.beamCone.visible = false;
    this.particles?.setActive(false);

    // Smoothly reset emissives/positions when turned off
    if (actionId === 'heat_on') this.setPartEmissive('ceramic', 0x000000, 0);
    if (actionId === 'light_on') this.setPartEmissive('bulb', 0x000000, 0);
    if (actionId === 'photosynthesis') this.setPartEmissive('chloro', 0x000000, 0);
    if (actionId === 'spin' && this.assetId === 'electric_motor') this.setPartEmissive('coil', 0x000000, 0);
  }

  private ensureLampEffects(): void {
    this.ensurePointLight(0xff922b, 1.8, 0.85, new THREE.Vector3(0, 0.16, 0));
    this.ensureParticles('steam', 0xffe8cc, new THREE.Vector3(0, 0.16, 0));
    this.particles?.setActive(true);
  }

  private ensurePointLight(color: number, intensity: number, dist: number, pos: THREE.Vector3): void {
    if (!this.pointLight) {
      this.pointLight = new THREE.PointLight(color, intensity, dist, 1.6);
      this.wrapper.add(this.pointLight);
    }
    this.pointLight.color.setHex(color);
    this.pointLight.intensity = intensity;
    this.pointLight.distance = dist;
    this.pointLight.position.copy(pos);
    this.pointLight.visible = true;
  }

  private ensureParticles(mode: 'bubbles' | 'steam' | 'smoke' | 'wind', colorHex: number, pos: THREE.Vector3): void {
    if (this.particles) {
      this.wrapper.remove(this.particles.points);
      this.particles.dispose();
    }
    this.particles = new LabParticleSystem({ mode, colorHex, count: 38 });
    this.particles.points.position.copy(pos);
    this.wrapper.add(this.particles.points);
  }

  private ensureFlashlightCone(): void {
    if (this.beamCone) return;
    const coneGeo = new THREE.ConeGeometry(0.16, 0.55, 24, 1, true);
    coneGeo.translate(0, -0.275, 0);
    coneGeo.rotateX(Math.PI / 2);
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xfff3bf,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    this.beamCone = new THREE.Mesh(coneGeo, coneMat);
    this.beamCone.position.set(0, 0.09, 0.12);
    this.beamCone.raycast = () => {};
    this.wrapper.add(this.beamCone);
  }

  private findParts(keyword: string): THREE.Object3D[] {
    const kw = keyword.toLowerCase();
    const out: THREE.Object3D[] = [];
    this.modelRoot.traverse((ch) => {
      if (ch.name && ch.name.toLowerCase().includes(kw)) out.push(ch);
    });
    return out;
  }

  private setPartEmissive(keyword: string, hex: number, intensity: number): void {
    for (const obj of this.findParts(keyword)) {
      obj.traverse((ch) => {
        const m = ch as THREE.Mesh;
        if (m.isMesh) {
          const mat = m.material as THREE.MeshStandardMaterial;
          if (mat && mat.emissive) {
            mat.emissive.setHex(hex);
            mat.emissiveIntensity = intensity;
          }
        }
      });
    }
  }

  update(dt: number, elapsed: number): void {
    this.particles?.update(dt, elapsed);

    if (this.impulseTimer > 0) {
      this.impulseTimer = Math.max(0, this.impulseTimer - dt);
      if (this.impulseTimer === 0) {
        if (this.currentImpulseId === 'spark' || this.currentImpulseId === 'brush') {
          if (this.pointLight) this.pointLight.visible = false;
          this.particles?.setActive(false);
        }
        this.currentImpulseId = null;
      }
    }

    switch (this.assetId) {
      case 'alcohol_lamp': {
        const lit = this.activeToggles.has('ignite');
        const targetCap = lit ? 0 : 1;
        this.lampCapProgress = THREE.MathUtils.lerp(this.lampCapProgress, targetCap, Math.min(1, dt * 6.5));

        if (this.snuffSmokeTimer > 0) {
          this.snuffSmokeTimer = Math.max(0, this.snuffSmokeTimer - dt);
          if (this.snuffSmokeTimer === 0 && !lit) {
            this.particles?.setActive(false);
          }
        }

        // Flame stays visible until cap descends almost onto wick!
        const showFlame = lit && this.lampCapProgress < 0.42;
        for (const fl of this.findParts('flame')) {
          fl.visible = showFlame;
          if (showFlame) {
            const base = this.restPoses.get(fl);
            if (base) {
              const flick = 0.88 + Math.sin(elapsed * 22) * 0.14 + Math.cos(elapsed * 37) * 0.08;
              fl.scale.set(
                base.scale.x * (0.94 + Math.sin(elapsed * 19) * 0.08),
                base.scale.y * flick,
                base.scale.z * (0.94 + Math.cos(elapsed * 21) * 0.08)
              );
            }
          }
        }
        if (this.pointLight) {
          this.pointLight.visible = showFlame;
          if (showFlame) {
            this.pointLight.intensity = 1.65 + Math.sin(elapsed * 24) * 0.35;
          }
        }
        // Smooth parabolic lift-and-cover arc for the brass cap!
        for (const cap of this.findParts('cap')) {
          const base = this.restPoses.get(cap);
          if (!base) continue;
          const u = this.lampCapProgress;
          const arcLift = Math.sin(u * Math.PI) * 0.125;
          cap.position.x = THREE.MathUtils.lerp(base.pos.x, 0, u);
          cap.position.y = THREE.MathUtils.lerp(base.pos.y, base.pos.y + 0.098, u) + arcLift;
          cap.position.z = THREE.MathUtils.lerp(base.pos.z, 0, u);
        }
        break;
      }

      case 'tripod_gauze': {
        const hot = this.activeToggles.has('heat_on');
        if (hot) {
          const pulse = 0.65 + Math.sin(elapsed * 6) * 0.25;
          this.setPartEmissive('ceramic', 0xff4500, pulse);
        }
        break;
      }

      case 'gas_lighter': {
        for (const tr of this.findParts('trigger')) {
          const base = this.restPoses.get(tr);
          if (!base) continue;
          const pressed = this.currentImpulseId === 'spark' && this.impulseTimer > 1.0;
          tr.position.x = THREE.MathUtils.lerp(tr.position.x, base.pos.x + (pressed ? -0.008 : 0), Math.min(1, dt * 16));
        }
        if (this.pointLight && this.currentImpulseId === 'spark') {
          this.pointLight.intensity = Math.max(0, (this.impulseTimer / 1.6) * 3.5 * (0.5 + Math.random() * 0.5));
        }
        break;
      }

      case 'safety_goggles': {
        const active = this.activeToggles.has('demo_wear');
        const targetY = active ? 0.12 + Math.sin(elapsed * 3) * 0.015 : 0;
        this.modelRoot.position.y = THREE.MathUtils.lerp(this.modelRoot.position.y, targetY, Math.min(1, dt * 5));
        if (active) this.modelRoot.rotation.y += dt * 0.9;
        break;
      }

      case 'human_torso': {
        if (this.activeToggles.has('heartbeat')) {
          // Realistic 72 BPM double lub-dub heartbeat!
          const phase = (elapsed * 1.2) % 1;
          const beat =
            phase < 0.12 ? Math.sin((phase / 0.12) * Math.PI) * 0.16 :
            phase >= 0.18 && phase < 0.28 ? Math.sin(((phase - 0.18) / 0.1) * Math.PI) * 0.1 : 0;
          for (const h of this.findParts('heart')) {
            const base = this.restPoses.get(h);
            if (base) h.scale.setScalar(1 + beat).multiply(base.scale);
          }
          // Smooth breathing lung cycle
          const breath = Math.sin(elapsed * 1.6) * 0.075;
          for (const l of this.findParts('lung')) {
            const base = this.restPoses.get(l);
            if (base) l.scale.set(base.scale.x * (1 + breath), base.scale.y * (1 + breath * 0.5), base.scale.z * (1 + breath * 1.2));
          }
        }
        if (this.activeToggles.has('digest')) {
          const wave = Math.sin(elapsed * 3.4) * 0.08;
          for (const st of this.findParts('stomach')) {
            const base = this.restPoses.get(st);
            if (base) st.scale.set(base.scale.x * (1 + wave), base.scale.y * (1 - wave * 0.6), base.scale.z * (1 + wave * 0.5));
          }
          for (const int of this.findParts('intestine')) {
            const base = this.restPoses.get(int);
            if (base) int.scale.set(base.scale.x * (1 - wave * 0.5), base.scale.y * (1 + wave * 0.6), base.scale.z);
          }
        }
        break;
      }

      case 'human_skeleton': {
        if (this.activeToggles.has('wave')) {
          for (const arm of this.findParts('arm_right')) {
            const base = this.restPoses.get(arm);
            if (base) arm.rotation.z = base.rot.z + 0.55 + Math.sin(elapsed * 5.2) * 0.35;
          }
          for (const arm of this.findParts('arm_left')) {
            const base = this.restPoses.get(arm);
            if (base) arm.rotation.z = base.rot.z - 0.15 - Math.sin(elapsed * 2.6) * 0.12;
          }
          for (const sk of this.findParts('skull')) {
            const base = this.restPoses.get(sk);
            if (base) sk.rotation.y = base.rot.y + Math.sin(elapsed * 2.4) * 0.25;
          }
        }
        break;
      }

      case 'flower_anatomy': {
        if (this.activeToggles.has('pollinate')) {
          const bloom = Math.sin(elapsed * 2.8) * 0.06;
          for (const p of this.findParts('petal')) {
            const base = this.restPoses.get(p);
            if (base) p.scale.set(base.scale.x * (1 + bloom), base.scale.y, base.scale.z * (1 + bloom));
          }
          this.setPartEmissive('anther', 0xffb300, 0.45 + Math.sin(elapsed * 5) * 0.25);
        }
        break;
      }

      case 'plant_cell': {
        if (this.activeToggles.has('photosynthesis')) {
          const glow = 0.4 + Math.sin(elapsed * 4.5) * 0.28;
          this.setPartEmissive('chloro', 0x22c55e, glow);
          for (const v of this.findParts('vacuole')) {
            const base = this.restPoses.get(v);
            if (base) v.scale.setScalar(1 + Math.sin(elapsed * 2.2) * 0.05).multiply(base.scale);
          }
        }
        break;
      }

      case 'magnifying_glass': {
        const active = this.activeToggles.has('inspect');
        const targetY = active ? 0.09 + Math.sin(elapsed * 2.5) * 0.02 : 0;
        const targetRotZ = active ? Math.sin(elapsed * 2.1) * 0.32 : 0;
        const targetRotX = active ? -0.45 : 0;
        this.modelRoot.position.y = THREE.MathUtils.lerp(this.modelRoot.position.y, targetY, Math.min(1, dt * 6));
        this.modelRoot.rotation.z = THREE.MathUtils.lerp(this.modelRoot.rotation.z, targetRotZ, Math.min(1, dt * 6));
        this.modelRoot.rotation.x = THREE.MathUtils.lerp(this.modelRoot.rotation.x, targetRotX, Math.min(1, dt * 6));
        break;
      }

      case 'microscope': {
        const targetNoseRot = this.magnificationStep * ((Math.PI * 2) / 3);
        for (const np of this.findParts('nosepiece')) {
          np.rotation.y = THREE.MathUtils.lerp(np.rotation.y, targetNoseRot, Math.min(1, dt * 8));
        }
        if (this.activeToggles.has('focus')) {
          for (const st of this.findParts('stage')) {
            const base = this.restPoses.get(st);
            if (base) st.position.y = base.pos.y + Math.sin(elapsed * 3.2) * 0.015;
          }
          for (const kn of this.findParts('knob')) {
            kn.rotation.x += dt * 4.5;
          }
        }
        break;
      }

      case 'electric_motor': {
        if (this.activeToggles.has('spin')) {
          for (const part of [...this.findParts('blade'), ...this.findParts('shaft'), ...this.findParts('coil')]) {
            part.rotation.z += dt * 16;
          }
          this.setPartEmissive('coil', 0x3b82f6, 0.3 + Math.sin(elapsed * 12) * 0.15);
        }
        break;
      }

      case 'flashlight': {
        const on = this.activeToggles.has('beam');
        this.setPartEmissive('lens', on ? 0xfff3bf : 0x000000, on ? 1.8 : 0);
        break;
      }

      case 'bulb_socket': {
        const on = this.activeToggles.has('light_on');
        if (on) {
          this.setPartEmissive('bulb', 0xffd43b, 1.5 + Math.sin(elapsed * 8) * 0.12);
        }
        break;
      }

      case 'circuit_switch': {
        const closed = this.activeToggles.has('toggle_switch');
        for (const sw of [...this.findParts('blade'), ...this.findParts('lever'), ...this.findParts('arm')]) {
          const base = this.restPoses.get(sw);
          if (base) {
            sw.rotation.z = THREE.MathUtils.lerp(sw.rotation.z, base.rot.z + (closed ? 0 : 0.45), Math.min(1, dt * 10));
          }
        }
        break;
      }

      case 'battery_holder': {
        const on = this.activeToggles.has('toggle_power');
        this.setPartEmissive('battery', on ? 0x22c55e : 0x000000, on ? 0.35 : 0);
        break;
      }

      case 'lab_cart': {
        if (this.activeToggles.has('roll')) {
          this.modelRoot.position.x = Math.sin(elapsed * 2.2) * 0.14;
        } else {
          this.modelRoot.position.x = THREE.MathUtils.lerp(this.modelRoot.position.x, 0, Math.min(1, dt * 6));
        }
        break;
      }

      case 'balance_scale': {
        this.balanceCurrent = THREE.MathUtils.lerp(this.balanceCurrent, this.balanceTarget, Math.min(1, dt * 5));
        for (const bm of this.findParts('beam')) {
          const base = this.restPoses.get(bm);
          if (base) bm.rotation.z = base.rot.z - this.balanceCurrent * 0.16;
        }
        for (const pl of this.findParts('pan_left')) {
          const base = this.restPoses.get(pl);
          if (base) pl.position.y = base.pos.y + this.balanceCurrent * 0.018;
        }
        for (const pr of this.findParts('pan_right')) {
          const base = this.restPoses.get(pr);
          if (base) pr.position.y = base.pos.y - this.balanceCurrent * 0.018;
        }
        break;
      }

      case 'globe': {
        if (this.activeToggles.has('spin')) {
          for (const part of [...this.findParts('ocean'), ...this.findParts('continent')]) {
            part.rotation.y += dt * 0.75;
          }
        }
        break;
      }

      case 'volcano_model': {
        if (this.activeToggles.has('erupt')) {
          const pulse = 1.4 + Math.sin(elapsed * 14) * 0.55;
          this.setPartEmissive('lava', 0xff3b00, pulse);
          if (this.pointLight) this.pointLight.intensity = 2.6 + Math.sin(elapsed * 18) * 1.1;
          // Subtle volcanic tremor!
          this.modelRoot.position.x = Math.sin(elapsed * 42) * 0.0028;
          this.modelRoot.position.z = Math.cos(elapsed * 37) * 0.0028;
        } else {
          this.modelRoot.position.x = 0;
          this.modelRoot.position.z = 0;
        }
        break;
      }

      case 'rock_specimens': {
        const active = this.activeToggles.has('inspect_rocks');
        const rocks = this.findParts('rock_');
        rocks.forEach((r, idx) => {
          const base = this.restPoses.get(r);
          if (!base) return;
          if (active) {
            r.position.y = base.pos.y + 0.025 + Math.sin(elapsed * 3 + idx * 1.1) * 0.012;
            r.rotation.y += dt * 1.3;
          } else {
            r.position.y = THREE.MathUtils.lerp(r.position.y, base.pos.y, Math.min(1, dt * 6));
          }
        });
        break;
      }

      case 'telescope': {
        const active = this.activeToggles.has('aim_sky');
        for (const p of [...this.findParts('main_tube'), ...this.findParts('dew_shield'), ...this.findParts('objective'), ...this.findParts('eyepiece')]) {
          const base = this.restPoses.get(p);
          if (!base) continue;
          const targetRotX = active ? base.rot.x - 0.16 + Math.sin(elapsed * 1.3) * 0.08 : base.rot.x;
          p.rotation.x = THREE.MathUtils.lerp(p.rotation.x, targetRotX, Math.min(1, dt * 4));
        }
        if (active) {
          this.modelRoot.rotation.y = Math.sin(elapsed * 0.85) * 0.45;
        }
        break;
      }

      case 'compass': {
        // Damped harmonic spring back to Magnetic North (0 rad)
        const k = 28;
        const damping = 3.2;
        this.compassVel += (-k * this.compassAngle - damping * this.compassVel) * dt;
        this.compassAngle += this.compassVel * dt;
        for (const n of [...this.findParts('needle'), ...this.findParts('pointer')]) {
          n.rotation.y = this.compassAngle;
        }
        if (this.findParts('needle').length === 0 && Math.abs(this.compassAngle) > 0.002) {
          this.modelRoot.rotation.y = this.compassAngle * 0.35;
        }
        break;
      }

      case 'weather_vane': {
        const gust = this.activeToggles.has('wind_gust');
        if (gust) {
          this.windAngle += dt * (2.2 + Math.sin(elapsed * 2.5) * 1.4);
          for (const v of [...this.findParts('vane'), ...this.findParts('arrow'), ...this.findParts('tail')]) {
            v.rotation.y = Math.sin(this.windAngle) * 0.85;
          }
        }
        break;
      }

      case 'electronic_scale': {
        if (this.currentImpulseId === 'weigh') {
          const dip = Math.sin((this.impulseTimer / 1.6) * Math.PI) * 0.008;
          this.modelRoot.scale.y = 1 - dip * 2.5;
        } else {
          this.modelRoot.scale.y = THREE.MathUtils.lerp(this.modelRoot.scale.y, 1, Math.min(1, dt * 10));
        }
        break;
      }
    }
  }

  dispose(): void {
    this.particles?.dispose();
    if (this.pointLight) {
      this.wrapper.remove(this.pointLight);
      this.pointLight = null;
    }
    if (this.beamCone) {
      this.wrapper.remove(this.beamCone);
      this.beamCone.geometry.dispose();
      (this.beamCone.material as THREE.Material).dispose();
      this.beamCone = null;
    }
  }
}
