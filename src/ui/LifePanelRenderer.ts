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

export function renderLifeLeftPanel(
  container: Element,
  state: LifeState,
  onLifeCommand: (cmd: LifeCommand) => void,
  onResetLifeCam: () => void
): void {
  const views: Array<[LifeViewMode, string]> = [
    ['plant_growth', '식물 생장·기관'],
    ['eco_classify', '분류·먹이 그물'],
    ['cell_micro', '세포·미생물'],
    ['anatomy_health', '관절·폐·형광']
  ];

  let bodyHtml = '';
  if (state.viewMode === 'plant_growth') {
    bodyHtml = `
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
    bodyHtml = `
      <div class="card">
        <h3>팔 관절·근육 모형 (5-1-13 · 가동범위 0~135°)</h3>
        <label>팔 굽힘 각도: <b>${state.elbowAngle_deg}°</b>
          <input type="range" id="d-elbow" min="0" max="135" step="5" value="${state.elbowAngle_deg}" />
        </label>
      </div>
      <div class="card">
        <h3>호흡(폐) 모형 (5-1-14)</h3>
        <label>아래 고무막 당기기(내릴수록 용적 증가): <b>${state.diaphragmPull_pct}%</b>
          <input type="range" id="d-diaph" min="0" max="100" step="5" value="${state.diaphragmPull_pct}" />
        </label>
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
}

export function renderLifeRightPanel(
  container: Element,
  state: LifeState,
  onLifeCommand: (cmd: LifeCommand) => void,
  onImportWeatherFromB: () => void
): void {
  const plant = evaluatePlantGrowth(state.expWater, state.expLight, state.plantDayIdx);
  const fw = analyzeFoodWeb(state.foodWebLinks);
  const elbow = evaluateElbowAnatomy(state.elbowAngle_deg);
  const resp = evaluateRespiratoryModel(state.diaphragmPull_pct);
  const contact = evaluateContactTrace(state.contactSteps);
  const bf = BUTTERFLY_STAGES[state.butterflyStageIdx];
  const micro = MICRO_SPECIMENS.find((m) => m.id === state.activeMicroId) ?? MICRO_SPECIMENS[0];

  container.innerHTML = `
    <div class="card">
      <h3>생명과학 계측 및 고정 표본 자료</h3>
      <div class="notice ${plant.fairTestHold ? 'warning' : ''}">${plant.messageKo}</div>
      <div style="font-size:12px;line-height:1.55">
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
}
