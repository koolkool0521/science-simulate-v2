import {
  ATMO_DROPLET_ZONES,
  CLIMATE_PERIOD_DATA,
  computeClassroomMetrics,
  computeErosionMetrics,
  computeTideMetrics,
  type EarthCommand,
  type EarthState,
  type EarthViewMode,
  ROCK_SPECIMENS,
  WEATHER_MAP_DAYS
} from '../core/earth.ts';

export function renderEarthLeftPanel(
  container: Element,
  state: EarthState,
  sculptSign: 1 | -1,
  onToggleSculptSign: (s: 1 | -1) => void,
  onEarthCommand: (cmd: EarthCommand) => void,
  onResetEarthCam: () => void
): void {
  const views: Array<[EarthViewMode, string]> = [
    ['terrain_strata', '지형·지층'],
    ['volcano', '화산 단면'],
    ['rock_lab', '암석 표본'],
    ['coast_atmo', '해안·대기'],
    ['climate_classroom', '기후·교실']
  ];

  let controlsHtml = '';
  if (state.viewMode === 'terrain_strata') {
    controlsHtml = `
      <div class="card">
        <h3>지형 조각·유수 침식 (4-1-08)</h3>
        <div class="inspector-row">
          <button class="btn sm ${sculptSign === 1 ? 'active' : ''}" id="sculpt-up">지표 올리기</button>
          <button class="btn sm ${sculptSign === -1 ? 'active' : ''}" id="sculpt-down">골짜기 파기</button>
        </div>
        <label>경사 단계: <b>${state.slopeStep}</b>
          <input type="range" id="b-slope" min="0" max="10" step="1" value="${state.slopeStep}" />
        </label>
        <label>유량 단계: <b>${state.flowStep}</b>
          <input type="range" id="b-flow" min="0" max="10" step="1" value="${state.flowStep}" />
        </label>
        <label>시간 단계: <b>${state.timeStep}</b>
          <input type="range" id="b-time" min="0" max="100" step="5" value="${state.timeStep}" />
        </label>
      </div>
      <div class="card">
        <h3>지층 단면·화석 모형 (5-1-01, 5-1-03)</h3>
        <label>지층 단면 회전(생성 순서 불변): <b>${state.strataRotation_deg.toFixed(0)}°</b>
          <input type="range" id="b-strata-rot" min="0" max="360" step="15" value="${state.strataRotation_deg}" />
        </label>
        <div class="inspector-row">
          <button class="btn sm" id="b-add-sand">모래층 쌓기</button>
          <button class="btn sm" id="b-add-mud">진흙층 쌓기</button>
        </div>
        <div class="inspector-row">
          <button class="btn sm ${state.fossilStep === 1 ? 'active' : ''}" id="b-fos-1">1.조개 누름</button>
          <button class="btn sm ${state.fossilStep === 2 ? 'active' : ''}" id="b-fos-2">2.빼기(흔적)</button>
          <button class="btn sm ${state.fossilStep === 3 ? 'active' : ''}" id="b-fos-3">3.덮고 열기</button>
        </div>
      </div>
    `;
  } else if (state.viewMode === 'volcano') {
    controlsHtml = `
      <div class="card">
        <h3>화산 분출 경로 분리 (4-1-09)</h3>
        <label>분출 진행: <b>${state.volcanoPhase}%</b>
          <input type="range" id="b-volc-phase" min="0" max="100" step="5" value="${state.volcanoPhase}" />
        </label>
        <div class="inspector-row">
          <button class="btn sm ${state.showLavaPath ? 'active' : ''}" id="b-lava">용암</button>
          <button class="btn sm ${state.showAshPath ? 'active' : ''}" id="b-ash">화산재</button>
          <button class="btn sm ${state.showGasPath ? 'active' : ''}" id="b-gas">화산 가스</button>
        </div>
      </div>
    `;
  } else if (state.viewMode === 'rock_lab') {
    controlsHtml = `
      <div class="card">
        <h3>동일 배율 암석 비교 (4-1-10, 5-1-02)</h3>
        <label>공통 확대 배율: <b>${state.rockMagnification}x</b>
          <input type="range" id="b-rock-mag" min="1" max="40" step="1" value="${state.rockMagnification}" />
        </label>
        <div class="notice">모든 표본에 같은 배율과 눈금자를 적용합니다. 색이나 기포 하나에만 의존하지 말고 알갱이 크기를 비교하세요.</div>
      </div>
    `;
  } else if (state.viewMode === 'coast_atmo') {
    const day = WEATHER_MAP_DAYS[state.weatherDayIndex] ?? WEATHER_MAP_DAYS[0];
    controlsHtml = `
      <div class="card">
        <h3>갯벌 조위 (3-2-04 · 가역 시간)</h3>
        <label>관측 시각: <b>${state.tideHour.toFixed(1)}시</b>
          <input type="range" id="b-tide" min="0" max="24" step="0.5" value="${state.tideHour}" />
        </label>
      </div>
      <div class="card">
        <h3>이슬·안개·구름 높이 (5-2-05)</h3>
        <div class="inspector-row">
          <button class="btn sm ${state.atmoAltitudeZone === 'leaf_0m' ? 'active' : ''}" data-atmo="leaf_0m">이슬(0m)</button>
          <button class="btn sm ${state.atmoAltitudeZone === 'ground_50m' ? 'active' : ''}" data-atmo="ground_50m">안개(50m)</button>
          <button class="btn sm ${state.atmoAltitudeZone === 'sky_2000m' ? 'active' : ''}" data-atmo="sky_2000m">구름(2km)</button>
        </div>
      </div>
      <div class="card">
        <h3>일기도·구름량 날짜 일치 (5-2-06)</h3>
        <select id="b-weather-day" style="min-height:48px">
          ${WEATHER_MAP_DAYS.map((d, i) => `<option value="${i}" ${i === state.weatherDayIndex ? 'selected' : ''}>${d.dateId} · ${d.labelKo}</option>`).join('')}
        </select>
        <div class="notice ${day.isExceptionCase ? 'warning' : ''}">${day.noteKo}</div>
      </div>
    `;
  } else {
    controlsHtml = `
      <div class="card">
        <h3>교실 에너지·단열 설계 (5-2-13, 6-2-10)</h3>
        <div class="inspector-row">
          <button class="btn sm ${state.lampType === 'led' ? 'active' : ''}" id="b-lamp-led">LED 조명</button>
          <button class="btn sm ${state.lampType === 'fluorescent' ? 'active' : ''}" id="b-lamp-fl">형광등</button>
        </div>
        <label>조명 전력: <b>${state.lampPower_W} W</b>
          <input type="range" id="b-lamp-w" min="60" max="480" step="20" value="${state.lampPower_W}" />
        </label>
        <label>사용 시간: <b>${state.lampHours_hr} 시간</b>
          <input type="range" id="b-lamp-h" min="1" max="12" step="0.5" value="${state.lampHours_hr}" />
        </label>
        <div class="inspector-row">
          <button class="btn sm ${state.hasAwningShade ? 'active' : ''}" id="b-shade">차양 ${state.hasAwningShade ? '설치' : '없음'}</button>
          <button class="btn sm ${state.insulationGrade === 'high' ? 'active' : ''}" id="b-insul">고단열 ${state.insulationGrade === 'high' ? 'ON' : 'OFF'}</button>
        </div>
      </div>
    `;
  }

  container.innerHTML = `
    <div class="card">
      <h3>지구환경실 관찰 영역</h3>
      <div class="inspector-row">
        ${views.map(([v, lbl]) => `<button class="btn sm ${state.viewMode === v ? 'active' : ''}" data-eview="${v}">${lbl}</button>`).join('')}
      </div>
      <button class="btn sm" id="b-cam-reset">카메라 원위치</button>
    </div>
    ${controlsHtml}
  `;

  container.querySelectorAll('[data-eview]').forEach((b) => {
    b.addEventListener('click', () =>
      onEarthCommand({ action: 'set_view', viewMode: b.getAttribute('data-eview') as EarthViewMode })
    );
  });
  container.querySelector('#b-cam-reset')?.addEventListener('click', onResetEarthCam);
  container.querySelector('#sculpt-up')?.addEventListener('click', () => onToggleSculptSign(1));
  container.querySelector('#sculpt-down')?.addEventListener('click', () => onToggleSculptSign(-1));

  const bindRange = (sel: string, cb: (v: number) => void) => {
    container.querySelector(sel)?.addEventListener('input', (e) => cb(Number((e.target as HTMLInputElement).value)));
  };
  bindRange('#b-slope', (v) => onEarthCommand({ action: 'set_erosion', slope: v }));
  bindRange('#b-flow', (v) => onEarthCommand({ action: 'set_erosion', flow: v }));
  bindRange('#b-time', (v) => onEarthCommand({ action: 'set_erosion', time: v }));
  bindRange('#b-strata-rot', (v) => onEarthCommand({ action: 'rotate_strata', deg: v }));
  bindRange('#b-volc-phase', (v) => onEarthCommand({ action: 'set_volcano', phase: v }));
  bindRange('#b-rock-mag', (v) => onEarthCommand({ action: 'set_rock_mag', magnification: v }));
  bindRange('#b-tide', (v) => onEarthCommand({ action: 'set_tide_hour', hour: v }));
  bindRange('#b-lamp-w', (v) => onEarthCommand({ action: 'set_classroom', lampPower_W: v }));
  bindRange('#b-lamp-h', (v) => onEarthCommand({ action: 'set_classroom', lampHours_hr: v }));

  container.querySelector('#b-add-sand')?.addEventListener('click', () =>
    onEarthCommand({ action: 'add_strata_layer', nameKo: '새 모래층', grainSize_mm: 0.7, colorHex: '#d8b47c' })
  );
  container.querySelector('#b-add-mud')?.addEventListener('click', () =>
    onEarthCommand({ action: 'add_strata_layer', nameKo: '새 진흙층', grainSize_mm: 0.04, colorHex: '#78848a' })
  );
  container.querySelector('#b-fos-1')?.addEventListener('click', () => onEarthCommand({ action: 'set_fossil_step', step: 1 }));
  container.querySelector('#b-fos-2')?.addEventListener('click', () => onEarthCommand({ action: 'set_fossil_step', step: 2 }));
  container.querySelector('#b-fos-3')?.addEventListener('click', () => onEarthCommand({ action: 'set_fossil_step', step: 3 }));

  container.querySelector('#b-lava')?.addEventListener('click', () => onEarthCommand({ action: 'set_volcano', showLava: !state.showLavaPath }));
  container.querySelector('#b-ash')?.addEventListener('click', () => onEarthCommand({ action: 'set_volcano', showAsh: !state.showAshPath }));
  container.querySelector('#b-gas')?.addEventListener('click', () => onEarthCommand({ action: 'set_volcano', showGas: !state.showGasPath }));

  container.querySelectorAll('[data-atmo]').forEach((b) => {
    b.addEventListener('click', () =>
      onEarthCommand({ action: 'set_atmo_zone', zone: b.getAttribute('data-atmo') as EarthState['atmoAltitudeZone'] })
    );
  });
  container.querySelector('#b-weather-day')?.addEventListener('change', (e) =>
    onEarthCommand({ action: 'set_weather_day', index: Number((e.target as HTMLSelectElement).value) })
  );

  container.querySelector('#b-lamp-led')?.addEventListener('click', () => onEarthCommand({ action: 'set_classroom', lampType: 'led' }));
  container.querySelector('#b-lamp-fl')?.addEventListener('click', () => onEarthCommand({ action: 'set_classroom', lampType: 'fluorescent' }));
  container.querySelector('#b-shade')?.addEventListener('click', () => onEarthCommand({ action: 'set_classroom', hasAwningShade: !state.hasAwningShade }));
  container.querySelector('#b-insul')?.addEventListener('click', () =>
    onEarthCommand({ action: 'set_classroom', insulationGrade: state.insulationGrade === 'high' ? 'basic' : 'high' })
  );
}

export function renderEarthRightPanel(
  container: Element,
  state: EarthState,
  onEarthCommand: (cmd: EarthCommand) => void,
  onImportFromC: () => void,
  onExportWeatherToD: () => void
): void {
  const er = computeErosionMetrics(state.slopeStep, state.flowStep, state.timeStep);
  const td = computeTideMetrics(state.tideHour);
  const cl = computeClassroomMetrics(state);
  const day = WEATHER_MAP_DAYS[state.weatherDayIndex] ?? WEATHER_MAP_DAYS[0];
  const atmo = ATMO_DROPLET_ZONES[state.atmoAltitudeZone];

  container.innerHTML = `
    <div class="card">
      <h3>실시간 지구환경 계측 (보존·연계)</h3>
      <div style="font-size:12px;line-height:1.55">
        <div>흙 보존: 남음 <b>${er.remain.toFixed(1)}</b> + 퇴적 <b>${er.deposit.toFixed(1)}</b> + 유출 <b>${er.out.toFixed(1)}</b> = <b>${er.totalCheck.toFixed(1)}</b></div>
        <div>지층 수: <b>${state.strataLayers.length}층</b> (1층이 가장 오래됨 · 회전 불변)</div>
        <div>해안 조위(${td.hour}시): <b>${td.waterLevel_m} m</b> · ${td.directionKo}</div>
        <div>날씨(${day.dateId}): <b>${day.temp_C}℃</b>, ${day.windDirKo} ${day.windSpeed_m_s}m/s, 구름 ${day.cloudCover_pct}% (${day.pressure_hPa} hPa)</div>
        <div>대기 물방울: <b>${atmo.titleKo}</b> (${atmo.altitude_m} m)</div>
        <div>교실 에너지: <b>${cl.energy_Wh.toFixed(0)} Wh</b> · 밝기 <b>${cl.illuminance_lux} lux</b> (${cl.meetsMinBrightness ? '기준 충족' : '기준 미달!'}) · 실내 예시 <b>${cl.indoorTemp_C}℃</b></div>
      </div>
      <div class="inspector-row">
        <button class="btn sm" id="b-import-c">C실 일조 시간 가져오기</button>
        <button class="btn sm" id="b-export-d">현재 날씨를 D실로 복사</button>
      </div>
      ${
        state.sunlightFromC
          ? `<small style="color:var(--primary)">C실 일조 연계: ${state.sunlightFromC.dayLength_hr} ${state.sunlightFromC.unit} (시각 ${state.sunlightFromC.capturedAtIso.slice(11, 19)})</small>`
          : ''
      }
    </div>

    <details class="card" ${state.viewMode === 'rock_lab' ? 'open' : ''}>
      <summary style="cursor:pointer;font-weight:700;color:var(--primary-dark)">암석 표본 입도·특징 비교표 (${state.rockMagnification}x)</summary>
      <table class="mini-table">
        <thead><tr><th>표본</th><th>알갱이(mm)</th><th>기포</th></tr></thead>
        <tbody>
          ${ROCK_SPECIMENS.map(
            (r) => `<tr><td>${r.nameKo}</td><td>${r.grainSize_mm}</td><td>${r.hasVesicles ? '있음' : '없음'}</td></tr>`
          ).join('')}
        </tbody>
      </table>
    </details>

    <details class="card" ${state.viewMode === 'climate_classroom' ? 'open' : ''}>
      <summary style="cursor:pointer;font-weight:700;color:var(--primary-dark)">장기 기후 변화 vs 하루 기온 (4-2-08)</summary>
      <table class="mini-table">
        <thead><tr><th>기간(예시)</th><th>여름 평균(℃)</th><th>폭염일/년</th><th>특정 1일(℃)</th></tr></thead>
        <tbody>
          ${CLIMATE_PERIOD_DATA.map(
            (c) => `<tr><td>${c.periodLabel.slice(0, 9)}</td><td>${c.avgSummerTemp_C}</td><td>${c.heatwaveDaysPerYear}일</td><td>${c.singleDaySample_C}</td></tr>`
          ).join('')}
        </tbody>
      </table>
      <small style="color:var(--muted)">※ 하루 기온이 아니라 장기 기간의 폭염 일수와 평균 경향으로 비교합니다.</small>
    </details>

    <div class="card">
      <h3>지구환경 관찰 노트 (${state.observations.length})</h3>
      <textarea id="b-obs-note" rows="3" placeholder="깎인 곳과 쌓인 곳, 지층 순서, 암석 알갱이 크기, 조위·날씨·에너지 비교 근거를 기록하세요." style="width:100%;border:1px solid var(--border);border-radius:10px;padding:8px"></textarea>
      <button class="btn primary" id="b-save-obs">관찰 스냅샷 저장</button>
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

  container.querySelector('#b-save-obs')?.addEventListener('click', () => {
    const note = (container.querySelector('#b-obs-note') as HTMLTextAreaElement).value;
    onEarthCommand({ action: 'record_observation', note });
  });
  container.querySelector('#b-import-c')?.addEventListener('click', onImportFromC);
  container.querySelector('#b-export-d')?.addEventListener('click', onExportWeatherToD);
}
