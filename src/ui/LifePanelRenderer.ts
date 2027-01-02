import {
  analyzeFoodWeb,
  BUTTERFLY_STAGES,
  evaluateContactTrace,
  evaluateElbowAnatomy,
  evaluatePlantGrowth,
  evaluateRespiratoryModel,
  FOOD_WEB_NODES,
  type LifeCommand,
  type LifeState,
  type LifeViewMode,
  MICRO_SPECIMENS,
  ORGANISM_SPECIMENS
} from '../core/life.ts';
import type { BotanySpeciesId, BotanyUiInfo } from '../render/LifeSceneManager.ts';
import {
  type AnatomyLayerKey,
  type AnatomyTelemetry,
  type MuscleCommand,
  ORGAN_CURRICULUM_CARDS
} from '../render/LivingHumanAnatomy.ts';

export interface LivingAnatomyUiActions {
  getTelemetry: () => AnatomyTelemetry | null;
  getLayers: () => Record<AnatomyLayerKey, boolean>;
  onToggleLayer: (layer: AnatomyLayerKey, visible: boolean) => void;
  onMuscleCommand: (cmd: MuscleCommand) => void;
  onActivityMode: (mode: 'rest' | 'exercise') => void;
  onDigestiveTrace: () => void;
  onNerveReflex: () => void;
  onSelectOrgan: (organId: string) => void;
  onResetAnatomyZoom?: () => void;
  isOrganZoomed?: () => boolean;
  getBotanyInfo?: () => BotanyUiInfo | null;
  onSetBotanySpecies?: (species: BotanySpeciesId) => void;
  onWaterBotany?: () => void;
  onToggleBotanyPhoto?: () => void;
  onOpenOpticalMicroscope?: (specimenId?: string) => void;
}

export function renderLifeLeftPanel(
  container: Element,
  state: LifeState,
  onLifeCommand: (cmd: LifeCommand) => void,
  onResetLifeCam: () => void,
  anatomy?: LivingAnatomyUiActions
): void {
  const views: Array<[LifeViewMode, string]> = [
    ['plant_growth', '🌱 식물 생장'],
    ['eco_classify', '🦋 분류·먹이'],
    ['cell_micro', '🔬 세포·현미경'],
    ['anatomy_health', '🫀 인체구조모형']
  ];

  let bodyHtml = '';
  if (state.viewMode === 'plant_growth') {
    const bInfo = anatomy?.getBotanyInfo?.();
    const curSp = bInfo?.species ?? 'flower';
    bodyHtml = `
      <div class="card" style="background:linear-gradient(135deg,#f0fdf4,#ecfeff);border-color:#86efac">
        <h3>🪴 3D 식물 종 선택 & 상호작용</h3>
        <div class="inspector-row" style="flex-wrap:wrap">
          <button class="btn sm ${curSp === 'flower' ? 'active' : ''}" data-botany-sp="flower">🌸 꽃 식물</button>
          <button class="btn sm ${curSp === 'tomato' ? 'active' : ''}" data-botany-sp="tomato">🍅 방울토마토</button>
          <button class="btn sm ${curSp === 'carrot' ? 'active' : ''}" data-botany-sp="carrot">🥕 당근(뿌리)</button>
          <button class="btn sm ${curSp === 'corn' ? 'active' : ''}" data-botany-sp="corn">🌽 옥수수(줄기)</button>
        </div>
        <div class="inspector-row" style="flex-wrap:wrap;margin-top:6px">
          <button class="btn sm primary" id="btn-botany-water">💧 실험 화분 물주기</button>
          <button class="btn sm ${bInfo?.photosynthesisActive ? 'mint' : ''}" id="btn-botany-photo">☀️ 광합성·산소 시연 ${bInfo?.photosynthesisActive ? '(ON)' : '(OFF)'}</button>
        </div>
        ${
          bInfo
            ? `<div style="margin-top:6px;padding:9px 11px;border-radius:10px;background:#ffffff;border:1.5px solid #bbf7d0;font-size:14.5px">
                <b style="color:#166534">${bInfo.selectedPartKo}</b>
                <div style="color:#334155;margin-top:3px;line-height:1.5">${bInfo.selectedPartDescKo}</div>
              </div>`
            : ''
        }
      </div>
      <div class="card">
        <h3>화분 대조 실험 (3-1-09 · 기준 화분: 물·빛 있음)</h3>
        <div class="inspector-row">
          <button class="btn sm ${state.expWater === 1 ? 'active' : ''}" id="d-water">실험 물: ${state.expWater ? '있음' : '없음'}</button>
          <button class="btn sm ${state.expLight === 1 ? 'active' : ''}" id="d-light">실험 빛: ${state.expLight ? '있음' : '없음'}</button>
        </div>
        <label>관찰 시점: <b>${state.plantDayIdx * 3}일차</b>
          <input type="range" id="d-day" min="0" max="2" step="1" value="${state.plantDayIdx}" />
        </label>
      </div>
      <div class="card">
        <h3>뿌리·줄기·잎 기능 (6-1-07~10)</h3>
        <div class="inspector-row">
          <button class="btn sm ${state.stemCutHeight_cm === 2 ? 'active' : ''}" data-cut="2">줄기 하단 2cm</button>
          <button class="btn sm ${state.stemCutHeight_cm === 6 ? 'active' : ''}" data-cut="6">중단 6cm</button>
          <button class="btn sm ${state.stemCutHeight_cm === 10 ? 'active' : ''}" data-cut="10">상단 10cm</button>
        </div>
        <label>잎 증산 경과 시간 (6-1-09): <b>${state.transpirationHour}시간</b>
          <input type="range" id="d-transp" min="0" max="12" step="2" value="${state.transpirationHour}" />
        </label>
        <button class="btn sm ${state.leafStarchRevealed ? 'active' : ''}" id="d-starch">
          6-1-10 녹말 검출 결과 ${state.leafStarchRevealed ? '표시 중' : '겹쳐 보기'}
        </button>
      </div>
    `;
  } else if (state.viewMode === 'eco_classify') {
    bodyHtml = `
      <div class="card">
        <h3>표본 회전·한살이 (3-1-06~08)</h3>
        <label>표본 회전: <b>${state.specimenRotation_deg.toFixed(0)}°</b>
          <input type="range" id="d-rot" min="0" max="360" step="15" value="${state.specimenRotation_deg}" />
        </label>
        <div class="inspector-row">
          ${BUTTERFLY_STAGES.map(
            (s) =>
              `<button class="btn sm ${state.butterflyStageIdx === s.stage ? 'active' : ''}" data-bf="${s.stage}">${s.nameKo}</button>`
          ).join('')}
        </div>
      </div>
      <div class="card">
        <h3>먹이 그물 연결 (4-2-03 · 먹이 → 먹는 생물)</h3>
        <div class="inspector-row">
          <select id="fw-prey" style="flex:1">
            ${FOOD_WEB_NODES.map((n) => `<option value="${n.id}">${n.nameKo}</option>`).join('')}
          </select>
          <span>→</span>
          <select id="fw-pred" style="flex:1">
            ${FOOD_WEB_NODES.map((n, i) => `<option value="${n.id}" ${i === 1 ? 'selected' : ''}>${n.nameKo}</option>`).join('')}
          </select>
        </div>
        <div class="inspector-row">
          <button class="btn sm primary" id="fw-add">관계 연결</button>
          <button class="btn sm" id="fw-clear">초기화</button>
        </div>
      </div>
    `;
  } else if (state.viewMode === 'cell_micro') {
    bodyHtml = `
      <div class="card" style="background:linear-gradient(135deg,#ecfeff,#eff6ff);border-color:#38bdf8">
        <h3>🔬 실제 광학 현미경 접안렌즈 관찰</h3>
        <div style="font-size:14.5px;color:#334155;line-height:1.5;margin-bottom:6px">
          조동나사·미동나사로 직접 초점을 맞추고 40×·100×·400× 배율로 식물·동물 표피 세포 8종을 관찰해 보세요!
        </div>
        <button class="btn lg primary" id="btn-d-open-real-microscope" style="width:100%">
          🔬 실제 현미경 접안렌즈 열기 (조동·미동나사)
        </button>
      </div>
      <div class="card">
        <h3>현미경 고정 표본 (6-1-06, 4-1-11)</h3>
        <select id="d-micro-sel" style="min-height:48px">
          ${MICRO_SPECIMENS.map((m) => `<option value="${m.id}" ${m.id === state.activeMicroId ? 'selected' : ''}>${m.nameKo}</option>`).join('')}
        </select>
        <div class="inspector-row">
          <button class="btn sm ${state.microMagnification === 40 ? 'active' : ''}" data-mag="40">40x 저배율</button>
          <button class="btn sm ${state.microMagnification === 100 ? 'active' : ''}" data-mag="100">100x 중배율</button>
          <button class="btn sm ${state.microMagnification === 400 ? 'active' : ''}" data-mag="400">400x 고배율</button>
        </div>
        <label>초점 조절 (85% 이상 선명): <b>${state.microFocus_pct}%</b>
          <input type="range" id="d-focus" min="0" max="100" step="5" value="${state.microFocus_pct}" />
        </label>
      </div>
    `;
  } else {
    const tele = anatomy?.getTelemetry();
    const layers = anatomy?.getLayers() ?? {
      skin: true,
      skeleton: true,
      muscles: true,
      circulatory: true,
      respiratory: true,
      digestive: true,
      excretory: true,
      nervous: true
    };
    const layerLabels: Array<[AnatomyLayerKey, string]> = [
      ['skin', '반투명 피부'],
      ['skeleton', '🦴 뼈·관절'],
      ['muscles', '💪 근육'],
      ['circulatory', '❤️ 순환(혈액)'],
      ['respiratory', '🫁 호흡(폐)'],
      ['digestive', '🍽️ 소화(위·장)'],
      ['excretory', '💧 배설(콩팥)'],
      ['nervous', '⚡ 신경(뇌)']
    ];
    const muscleBtns: Array<[MuscleCommand, string]> = [
      ['flex_arm', '💪 팔 굽히기'],
      ['extend_arm', '🤚 팔 펴기'],
      ['flex_knee', '🦵 무릎 굽히기'],
      ['walk_cycle', '🚶 제자리 걷기'],
      ['relax', '🧘 휴식 자세']
    ];

    bodyHtml = `
      <div class="card">
        <h3>💪 근육 움직임 지시 (초등 6-2)</h3>
        <div class="inspector-row">
          ${muscleBtns
            .map(
              ([cmd, lbl]) =>
                `<button class="btn sm ${tele?.muscleCommand === cmd ? 'active' : ''}" data-muscle-cmd="${cmd}">${lbl}</button>`
            )
            .join('')}
        </div>
        <label>팔꿈치 직접 굽힘 각도 (0~135°): <b>${state.elbowAngle_deg}°</b>
          <input type="range" id="d-elbow" min="0" max="135" step="5" value="${state.elbowAngle_deg}" />
        </label>
      </div>

      <div class="card">
        <h3>❤️ 살아있는 장기 · 생리 활동 제어</h3>
        <div class="inspector-row">
          <button class="btn sm ${(!tele || tele.heartRate_bpm < 100) ? 'active' : ''}" id="anat-rest">😌 휴식 (72 BPM)</button>
          <button class="btn sm ${tele && tele.heartRate_bpm >= 100 ? 'active' : ''}" id="anat-ex">🏃 운동 후 (130 BPM)</button>
        </div>
        <div class="inspector-row">
          <button class="btn sm primary" id="anat-digest">🍎 음식물 소화 추적</button>
          <button class="btn sm grape" id="anat-nerve">⚡ 자극→반응 신경 실험</button>
        </div>
        <label>가로막(횡격막) 당기기 (5-1-14): <b>${state.diaphragmPull_pct}%</b>
          <input type="range" id="d-diaph" min="0" max="100" step="5" value="${state.diaphragmPull_pct}" />
        </label>
      </div>

      <div class="card">
        <h3>🔬 인체 투시 레이어 켜기/끄기</h3>
        <div class="inspector-row">
          ${layerLabels
            .map(
              ([lk, lbl]) =>
                `<button class="btn sm ${layers[lk] ? 'active' : ''}" data-anat-layer="${lk}">${lbl}</button>`
            )
            .join('')}
        </div>
      </div>

      <div class="card">
        <h3>형광 접촉 경로 추적 (3-2-08)</h3>
        <div class="inspector-row">
          <button class="btn sm" data-touch="문손잡이">+ 문손잡이</button>
          <button class="btn sm" data-touch="연필">+ 연필</button>
          <button class="btn sm" data-touch="책상">+ 책상</button>
          <button class="btn sm" id="d-touch-reset">초기화</button>
        </div>
      </div>
    `;
  }

  container.innerHTML = `
    <div class="card">
      <h3>생명과학실 관찰 영역</h3>
      <div class="inspector-row">
        ${views.map(([v, lbl]) => `<button class="btn sm ${state.viewMode === v ? 'active' : ''}" data-lview="${v}">${lbl}</button>`).join('')}
      </div>
      <button class="btn sm" id="d-cam-reset">카메라 원위치</button>
    </div>
    ${bodyHtml}
  `;

  container.querySelectorAll('[data-lview]').forEach((b) => {
    b.addEventListener('click', () =>
      onLifeCommand({ action: 'set_view', viewMode: b.getAttribute('data-lview') as LifeViewMode })
    );
  });
  container.querySelector('#d-cam-reset')?.addEventListener('click', onResetLifeCam);

  container.querySelector('#d-water')?.addEventListener('click', () =>
    onLifeCommand({ action: 'set_plant', water: state.expWater === 1 ? 0 : 1 })
  );
  container.querySelector('#d-light')?.addEventListener('click', () =>
    onLifeCommand({ action: 'set_plant', light: state.expLight === 1 ? 0 : 1 })
  );
  container.querySelector('#d-day')?.addEventListener('input', (e) =>
    onLifeCommand({ action: 'set_plant', dayIdx: Number((e.target as HTMLInputElement).value) as 0 | 1 | 2 })
  );
  container.querySelectorAll('[data-cut]').forEach((b) => {
    b.addEventListener('click', () =>
      onLifeCommand({ action: 'set_plant_organs', stemCutHeight_cm: Number(b.getAttribute('data-cut')) as 2 | 6 | 10 })
    );
  });
  container.querySelector('#d-transp')?.addEventListener('input', (e) =>
    onLifeCommand({ action: 'set_plant_organs', transpirationHour: Number((e.target as HTMLInputElement).value) })
  );
  container.querySelector('#d-starch')?.addEventListener('click', () =>
    onLifeCommand({ action: 'set_plant_organs', leafStarchRevealed: !state.leafStarchRevealed })
  );

  // Cartoon 3D Botany interactive bindings
  container.querySelectorAll('[data-botany-sp]').forEach((b) => {
    b.addEventListener('click', () => {
      const sp = b.getAttribute('data-botany-sp') as BotanySpeciesId;
      if (sp) anatomy?.onSetBotanySpecies?.(sp);
    });
  });
  container.querySelector('#btn-botany-water')?.addEventListener('click', () => {
    anatomy?.onWaterBotany?.();
    if (state.expWater === 0) onLifeCommand({ action: 'set_plant', water: 1 });
  });
  container.querySelector('#btn-botany-photo')?.addEventListener('click', () => {
    anatomy?.onToggleBotanyPhoto?.();
  });

  container.querySelector('#d-rot')?.addEventListener('input', (e) =>
    onLifeCommand({ action: 'rotate_specimen', deg: Number((e.target as HTMLInputElement).value) })
  );
  container.querySelectorAll('[data-bf]').forEach((b) => {
    b.addEventListener('click', () =>
      onLifeCommand({ action: 'set_butterfly_stage', stage: Number(b.getAttribute('data-bf')) as 0 | 1 | 2 | 3 })
    );
  });
  container.querySelector('#fw-add')?.addEventListener('click', () => {
    const preyId = (container.querySelector('#fw-prey') as HTMLSelectElement).value;
    const predatorId = (container.querySelector('#fw-pred') as HTMLSelectElement).value;
    onLifeCommand({ action: 'add_food_link', preyId, predatorId });
  });
  container.querySelector('#fw-clear')?.addEventListener('click', () => onLifeCommand({ action: 'clear_food_web' }));

  container.querySelector('#btn-d-open-real-microscope')?.addEventListener('click', () => {
    const mapSpec: Record<string, string> = {
      'micro-onion': 'onion_epidermis',
      'micro-paramecium': 'paramecium',
      'micro-bacteria': 'cheek_epithelium',
      'micro-mushroom': 'leaf_stomata'
    };
    anatomy?.onOpenOpticalMicroscope?.(mapSpec[state.activeMicroId] ?? 'onion_epidermis');
  });
  container.querySelector('#d-micro-sel')?.addEventListener('change', (e) =>
    onLifeCommand({ action: 'set_micro', specimenId: (e.target as HTMLSelectElement).value })
  );
  container.querySelectorAll('[data-mag]').forEach((b) => {
    b.addEventListener('click', () =>
      onLifeCommand({ action: 'set_micro', mag: Number(b.getAttribute('data-mag')) as 40 | 100 | 400 })
    );
  });
  container.querySelector('#d-focus')?.addEventListener('input', (e) =>
    onLifeCommand({ action: 'set_micro', focus_pct: Number((e.target as HTMLInputElement).value) })
  );

  container.querySelector('#d-elbow')?.addEventListener('input', (e) =>
    onLifeCommand({ action: 'set_elbow', angle_deg: Number((e.target as HTMLInputElement).value) })
  );
  container.querySelector('#d-diaph')?.addEventListener('input', (e) =>
    onLifeCommand({ action: 'set_diaphragm', pull_pct: Number((e.target as HTMLInputElement).value) })
  );
  container.querySelectorAll('[data-touch]').forEach((b) => {
    b.addEventListener('click', () =>
      onLifeCommand({ action: 'add_contact_step', targetNameKo: b.getAttribute('data-touch')! })
    );
  });
  container.querySelector('#d-touch-reset')?.addEventListener('click', () =>
    onLifeCommand({ action: 'reset_contact_trace' })
  );

  // Living 3D Human Anatomy interactive control bindings
  container.querySelectorAll('[data-muscle-cmd]').forEach((b) => {
    b.addEventListener('click', () => {
      const cmd = b.getAttribute('data-muscle-cmd') as MuscleCommand;
      anatomy?.onMuscleCommand(cmd);
    });
  });
  container.querySelector('#anat-rest')?.addEventListener('click', () => anatomy?.onActivityMode('rest'));
  container.querySelector('#anat-ex')?.addEventListener('click', () => anatomy?.onActivityMode('exercise'));
  container.querySelector('#anat-digest')?.addEventListener('click', () => anatomy?.onDigestiveTrace());
  container.querySelector('#anat-nerve')?.addEventListener('click', () => anatomy?.onNerveReflex());
  container.querySelectorAll('[data-anat-layer]').forEach((b) => {
    b.addEventListener('click', () => {
      const lk = b.getAttribute('data-anat-layer') as AnatomyLayerKey;
      const cur = anatomy?.getLayers()[lk] ?? true;
      anatomy?.onToggleLayer(lk, !cur);
    });
  });
}

export function renderLifeRightPanel(
  container: Element,
  state: LifeState,
  onLifeCommand: (cmd: LifeCommand) => void,
  onImportWeatherFromB: () => void,
  anatomy?: LivingAnatomyUiActions
): void {
  const plant = evaluatePlantGrowth(state.expWater, state.expLight, state.plantDayIdx);
  const fw = analyzeFoodWeb(state.foodWebLinks);
  const elbow = evaluateElbowAnatomy(state.elbowAngle_deg);
  const resp = evaluateRespiratoryModel(state.diaphragmPull_pct);
  const contact = evaluateContactTrace(state.contactSteps);
  const bf = BUTTERFLY_STAGES[state.butterflyStageIdx];
  const micro = MICRO_SPECIMENS.find((m) => m.id === state.activeMicroId) ?? MICRO_SPECIMENS[0];
  const tele = anatomy?.getTelemetry();
  const organCard =
    ORGAN_CURRICULUM_CARDS[tele?.selectedOrganId ?? 'heart'] ?? ORGAN_CURRICULUM_CARDS.heart;

  const anatomyCardHtml =
    state.viewMode === 'anatomy_health'
      ? `
      <div class="card" style="border-color:#f06595;background:#fff5f7">
        <h3>🫀 살아있는 인체구조모형 실시간 계측</h3>
        <div style="font-size:15.5px;line-height:1.65">
          <div>❤️ 심장 박동: <b>${tele?.heartRate_bpm ?? 72} 회/분</b> · 동맥(적)/정맥(청) 순환 중</div>
          <div>🫁 호흡: <b>${tele?.respRate_bpm ?? 16} 회/분</b> · ${tele?.breathPhaseKo ?? '규칙적 들숨/날숨'}</div>
          <div>💪 위팔 이두근: <b>${tele?.bicepsStateKo ?? '이완'}</b> / 삼두근: <b>${tele?.tricepsStateKo ?? '이완'}</b></div>
          <div>🍎 소화 상태: <b>${tele?.digestiveStageKo ?? '연동운동 중'}</b></div>
          <div>⚡ 신경 전달: <b>${tele?.nerveStageKo ?? '대기 중'}</b></div>
        </div>
        <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:8px">
          ${Object.values(ORGAN_CURRICULUM_CARDS)
            .map(
              (c) =>
                `<button class="btn sm ${organCard.id === c.id ? 'active' : ''}" data-organ-pick="${c.id}" style="min-height:38px;font-size:14.5px">🔍 ${c.shortNameKo}</button>`
            )
            .join('')}
        </div>
        ${
          anatomy?.isOrganZoomed?.()
            ? `<button class="btn sm primary" id="btn-anat-zoom-out" style="width:100%;margin-top:6px;font-size:15px">🔙 전체 인체 보기로 돌아가기</button>`
            : '<small style="display:block;margin-top:6px;color:#b71c1c;font-weight:700;font-size:14px">👆 3D 장기나 위 기관 버튼을 클릭하면 해당 장기로 자동 확대됩니다!</small>'
        }
        <div class="notice" style="margin-top:8px;background:#ffffff;font-size:15.5px;line-height:1.55">
          <b style="font-size:17px">${organCard.nameKo}</b> <small style="font-size:13.5px">(${organCard.gradeTag} · ${organCard.systemKo})</small>
          <div style="margin-top:5px">${organCard.summaryKo}</div>
          <div style="margin-top:5px;color:#c92a2a;font-weight:700;font-size:14.5px">▶ ${organCard.liveActionKo}</div>
          <div style="margin-top:8px;padding:8px 10px;border-radius:10px;background:#fff1f2;border:1.5px solid #fda4af;font-size:14.5px;font-weight:700;color:#9f1239;line-height:1.5">
            🔗 기관 연결 경로: ${organCard.connectionFlowKo}
          </div>
          <img src="${organCard.networkImageUrl}" alt="${organCard.nameKo} 기관 연결 구조" style="width:100%;border-radius:12px;margin-top:8px;border:2px solid #fda4af;box-shadow:0 4px 12px rgba(0,0,0,0.12)" />
        </div>
        <details>
          <summary style="cursor:pointer;font-weight:700;color:#b71c1c;font-size:15px">📖 초등 과학교과서 인체 구조도 확대 보기</summary>
          <img src="/textures/human-anatomy-chart.jpg" alt="초등 과학 인체 구조도" style="width:100%;border-radius:12px;margin-top:6px;border:2px solid #ffc9c9" />
        </details>
      </div>
      `
      : '';

  container.innerHTML = `
    ${anatomyCardHtml}
    <div class="card">
      <h3>생명과학 계측 및 고정 표본 자료</h3>
      <div class="notice ${plant.fairTestHold ? 'warning' : ''}" style="font-size:14.5px">${plant.messageKo}</div>
      <div style="font-size:14.5px;line-height:1.6">
        <div>실험 화분: <b>${plant.pots[0].height_cm} cm</b> (${plant.pots[0].leafStateKo}) / 기준 화분: <b>${plant.pots[1].height_cm} cm</b> (${plant.pots[1].leafStateKo})</div>
        <div>먹이 그물: 연결 <b>${fw.linkCount}개</b> · 고유 개체 수 <b>${fw.uniqueOrganismCount}종</b> (중복 집계 방지)</div>
        <div>배추흰나비: <b>${bf.dayLabel} · ${bf.nameKo}</b> (${bf.noteKo})</div>
        <div>현미경(${state.microMagnification}x): ${micro.nameKo} · 실제 크기 <b>${micro.realSizeLabel}</b></div>
        <div>팔 관절(${elbow.clampedAngle_deg}°): 앞근육 ${elbow.bicepsLength_pct}% / 뒤근육 ${elbow.tricepsLength_pct}%</div>
        <div>폐 모형: 내부 용적 <b>${resp.chamberVolume_mL} mL</b> · <b>${resp.airflowKo}</b></div>
        <div>형광 경로(${contact.stepCount}단계): ${contact.trailTextKo}</div>
      </div>
      <small style="color:var(--muted)">${contact.safetyNoteKo}</small>
      <button class="btn sm" id="d-import-b">B실 날씨 조건 복사해 오기</button>
      ${
        state.weatherFromB
          ? `<small style="color:var(--primary)">B실 날씨 연계: ${state.weatherFromB.temp_C}℃ (${state.weatherFromB.skyState === 'sunny' ? '맑음' : '흐림'}), 시각 ${state.weatherFromB.capturedAtIso.slice(11, 19)}</small>`
          : ''
      }
    </div>

    <details class="card" ${state.viewMode === 'eco_classify' ? 'open' : ''}>
      <summary style="cursor:pointer;font-weight:700;color:var(--primary-dark)">동물·잎 분류 기준표 (3-1-06, 3-1-07)</summary>
      <table class="mini-table">
        <thead><tr><th>표본</th><th>관찰 특징</th></tr></thead>
        <tbody>
          ${ORGANISM_SPECIMENS.map((o) => `<tr><td>${o.nameKo}</td><td>${o.featureNoteKo}</td></tr>`).join('')}
        </tbody>
      </table>
    </details>

    <div class="card">
      <h3>생명과학 관찰 노트 (${state.observations.length})</h3>
      <textarea id="d-obs-note" rows="3" placeholder="잎 색과 키 변화, 먹이 사슬 공유 생물, 세포 경계, 근육 길이 또는 막 방향과 공기 흐름을 근거로 적어 주세요." style="width:100%;border:1px solid var(--border);border-radius:10px;padding:8px"></textarea>
      <button class="btn primary" id="d-save-obs">관찰 스냅샷 저장</button>
      <div style="display:flex;flex-direction:column;gap:6px;max-height:170px;overflow-y:auto">
        ${state.observations
          .slice(0, 5)
          .map(
            (o) => `<div class="obs-item">
              <b>[${o.taskId} · tick ${o.tick}]</b> ${o.metricsSummary}
              <div>${o.studentNote}</div>
            </div>`
          )
          .join('')}
      </div>
    </div>
  `;

  container.querySelector('#d-save-obs')?.addEventListener('click', () => {
    const note = (container.querySelector('#d-obs-note') as HTMLTextAreaElement).value;
    onLifeCommand({ action: 'record_observation', note });
  });
  container.querySelector('#d-import-b')?.addEventListener('click', onImportWeatherFromB);
  container.querySelectorAll('[data-organ-pick]').forEach((b) => {
    b.addEventListener('click', () => {
      const oid = b.getAttribute('data-organ-pick');
      if (oid) anatomy?.onSelectOrgan(oid);
    });
  });
  container.querySelector('#btn-anat-zoom-out')?.addEventListener('click', () => {
    anatomy?.onResetAnatomyZoom?.();
  });
}
