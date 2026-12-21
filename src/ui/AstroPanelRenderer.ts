import {
  type AstroCommand,
  type AstronomyState,
  buildDailyObservationCurve,
  buildMonthlySolarTable,
  buildMoonDateDataset,
  computeAstronomyMetrics
} from '../core/astronomy.ts';

export function renderAstroLeftPanel(
  container: Element,
  state: AstronomyState,
  onAstroCommand: (cmd: AstroCommand) => void,
  onFocusEarth: () => void,
  onResetAstroCam: () => void
): void {
  const m = computeAstronomyMetrics(state);
  const moonDays = buildMoonDateDataset();
  const curMoonDay = moonDays[state.moonDayIndex] ?? moonDays[0];

  container.innerHTML = `
    <div class="card">
      <h3>천체 직접 조작 (독립 저장)</h3>
      <div class="notice">
        3D 화면에서 <b>지구</b>를 끌면 자전, <b>청록 궤도 고리</b>를 끌면 공전, <b>달</b>을 끌면 달의 위치만 바뀝니다. (원궤도·평행광 학습 모형)
      </div>
      <label>위도 (관측자 핀): <b>${state.observerLat_deg.toFixed(1)}°</b>
        <input type="range" id="astro-lat" min="-85" max="85" step="1" value="${state.observerLat_deg}" />
      </label>
      <label>자전축 기울기 (공간 고정): <b>${state.axialTilt_deg.toFixed(2)}°</b>
        <input type="range" id="astro-tilt" min="0" max="45" step="0.01" value="${state.axialTilt_deg}" />
      </label>
      <label>공전각 (춘분 0° · 하지 90°): <b>${state.orbitAngle_deg.toFixed(1)}°</b>
        <input type="range" id="astro-orbit" min="0" max="360" step="1" value="${state.orbitAngle_deg}" />
      </label>
      <label>자전각 (0° 남중 · 서→동): <b>${state.spinAngle_deg.toFixed(1)}°</b> (${m.localSolarTime_hr.toFixed(1)}시)
        <input type="range" id="astro-spin" min="-180" max="180" step="5" value="${state.spinAngle_deg}" />
      </label>
      <label>달의 이각 (0° 삭 · 180° 보름): <b>${state.moonAngle_deg.toFixed(1)}°</b>
        <input type="range" id="astro-moon" min="0" max="360" step="1" value="${state.moonAngle_deg}" />
      </label>
      <div class="inspector-row">
        <button class="btn sm" id="astro-tilt-0">축 0° (세우기)</button>
        <button class="btn sm" id="astro-tilt-23">축 23.44°</button>
        <button class="btn sm" id="astro-north">북반구 35°</button>
        <button class="btn sm" id="astro-south">남반구 -35°</button>
      </div>
      <div class="inspector-row">
        <button class="btn sm primary" id="astro-step-hour">1시간 자전</button>
        <button class="btn sm" id="astro-focus-earth">지구 확대</button>
        <button class="btn sm" id="astro-cam-reset">우주 원위치</button>
      </div>
    </div>

    <div class="card">
      <h3>북쪽 하늘·날짜별 달 탐색</h3>
      <label>북쪽 별자리 시각 (4-2-02): <b>+${state.northSkyHourOffset.toFixed(0)}시간</b>
        <input type="range" id="astro-north-hr" min="0" max="24" step="1" value="${state.northSkyHourOffset}" />
      </label>
      <label>날짜별 달 기록 (4-2-01): <b>${curMoonDay.dateLabelKo}</b>
        <input type="range" id="astro-moon-day" min="0" max="${moonDays.length - 1}" step="1" value="${state.moonDayIndex}" />
      </label>
      <div class="notice ${curMoonDay.status === 'weather_unobservable' ? 'warning' : ''}">
        <b>${curMoonDay.dateLabelKo}</b> · ${curMoonDay.noteKo}
      </div>
    </div>
  `;

  const bindRange = (sel: string, cb: (v: number) => void) => {
    container.querySelector(sel)?.addEventListener('input', (e) => {
      cb(Number((e.target as HTMLInputElement).value));
    });
  };
  bindRange('#astro-lat', (v) => onAstroCommand({ action: 'set_lat', value: v }));
  bindRange('#astro-tilt', (v) => onAstroCommand({ action: 'set_tilt', value: v }));
  bindRange('#astro-orbit', (v) => onAstroCommand({ action: 'set_orbit', value: v }));
  bindRange('#astro-spin', (v) => onAstroCommand({ action: 'set_spin', value: v }));
  bindRange('#astro-moon', (v) => onAstroCommand({ action: 'set_moon', value: v }));
  bindRange('#astro-north-hr', (v) => onAstroCommand({ action: 'set_north_hour', value: v }));
  bindRange('#astro-moon-day', (v) => onAstroCommand({ action: 'set_moon_day', value: v }));

  container.querySelector('#astro-tilt-0')?.addEventListener('click', () => onAstroCommand({ action: 'set_tilt', value: 0 }));
  container.querySelector('#astro-tilt-23')?.addEventListener('click', () => onAstroCommand({ action: 'set_tilt', value: 23.44 }));
  container.querySelector('#astro-north')?.addEventListener('click', () => onAstroCommand({ action: 'set_lat', value: 35 }));
  container.querySelector('#astro-south')?.addEventListener('click', () => onAstroCommand({ action: 'set_lat', value: -35 }));
  container.querySelector('#astro-step-hour')?.addEventListener('click', () => onAstroCommand({ action: 'step_time', deltaSpin_deg: 15 }));
  container.querySelector('#astro-focus-earth')?.addEventListener('click', onFocusEarth);
  container.querySelector('#astro-cam-reset')?.addEventListener('click', onResetAstroCam);
}

export function renderAstroRightPanel(
  container: Element,
  state: AstronomyState,
  onAstroCommand: (cmd: AstroCommand) => void,
  onCopySunlightToB: () => void
): void {
  const m = computeAstronomyMetrics(state);
  const daily = buildDailyObservationCurve(state.observerLat_deg, state.axialTilt_deg, state.orbitAngle_deg);
  const monthly = buildMonthlySolarTable(state.observerLat_deg, state.axialTilt_deg);

  container.innerHTML = `
    <div class="card">
      <h3>실시간 천체 측정값</h3>
      <div style="font-size:12px;line-height:1.55">
        <div>낮 길이: <b>${m.dayLength_hr.toFixed(2)} 시간</b> (남중 고도 <b>${m.meridianAltitude_deg.toFixed(1)}°</b>)</div>
        <div>현재 태양 고도: <b>${m.solarAltitude_deg.toFixed(2)}°</b> (${m.isDaytime ? '낮' : '밤'})</div>
        <div>1 m 수직 막대 그림자: <b>${m.shadowLength_m === null ? '없음 (밤)' : `${m.shadowLength_m.toFixed(2)} m`}</b></div>
        <div>달의 위상: <b>${m.moonPhaseNameKo}</b> (밝은 면 ${(m.moonLitFraction * 100).toFixed(1)}%)</div>
        <div>계절(북/남반구): <b>${m.seasonNorthKo}</b> / ${m.seasonSouthKo}</div>
        <div>한밤중 남쪽 별자리(6-1-13): <b>${m.midnightConstellationsKo}</b></div>
      </div>
      <button class="btn sm" id="btn-handoff-sunlight">일조 시간(${m.dayLength_hr.toFixed(2)}h)을 B실로 복사 저장</button>
    </div>

    <details class="card" ${state.activeTaskId === '6-2-01' ? 'open' : ''}>
      <summary style="cursor:pointer;font-weight:700;color:var(--primary-dark)">하루 고도·그림자·기온 표 (6-2-01 예시)</summary>
      <table class="mini-table">
        <thead><tr><th>시각</th><th>고도(°)</th><th>그림자(m)</th><th>예시 기온(℃)</th></tr></thead>
        <tbody>
          ${daily
            .filter((_, i) => i % 2 === 0)
            .map(
              (r) =>
                `<tr><td>${r.hour}시</td><td>${r.solarAltitude_deg}</td><td>${r.shadowLength_m ?? '없음'}</td><td>${r.exampleTemp_C}</td></tr>`
            )
            .join('')}
        </tbody>
      </table>
      <small style="color:var(--muted)">※ 그림자는 남중(12시)에 가장 짧고, 예시 기온은 약 14시경 가장 높습니다.</small>
    </details>

    <details class="card" ${state.activeTaskId === '6-2-02' ? 'open' : ''}>
      <summary style="cursor:pointer;font-weight:700;color:var(--primary-dark)">월별 남중 고도·낮 길이 표 (6-2-02)</summary>
      <table class="mini-table">
        <thead><tr><th>월</th><th>남중(°)</th><th>일출/일몰</th><th>낮(h)</th></tr></thead>
        <tbody>
          ${monthly
            .filter((r) => [3, 6, 9, 12].includes(r.month))
            .map(
              (r) =>
                `<tr><td>${r.labelKo}</td><td>${r.meridianAltitude_deg}</td><td>${r.sunrise_hr ?? '-'} / ${r.sunset_hr ?? '-'}</td><td>${r.dayLength_hr}</td></tr>`
            )
            .join('')}
        </tbody>
      </table>
    </details>

    <div class="card">
      <h3>천체 관찰 노트 (${state.observations.length})</h3>
      <textarea id="astro-obs-note" rows="3" placeholder="자전축 기울기, 공전 위치, 낮 길이, 그림자, 달 위상 변화 근거를 기록하세요." style="width:100%;border:1px solid var(--border);border-radius:10px;padding:8px"></textarea>
      <button class="btn primary" id="btn-save-astro-obs">천체 관찰 스냅샷 저장</button>
      <div style="display:flex;flex-direction:column;gap:6px;max-height:180px;overflow-y:auto">
        ${state.observations
          .slice(0, 5)
          .map(
            (o) => `<div class="obs-item">
              <b>[${o.taskId} · tick ${o.tick}]</b> 낮 ${o.metrics.dayLength_hr.toFixed(2)}h · 고도 ${o.metrics.solarAltitude_deg.toFixed(1)}° · 달 ${Math.round(o.metrics.moonLitFraction * 100)}%
              <div>${o.studentNote}</div>
            </div>`
          )
          .join('')}
      </div>
    </div>
  `;

  container.querySelector('#btn-save-astro-obs')?.addEventListener('click', () => {
    const note = (container.querySelector('#astro-obs-note') as HTMLTextAreaElement).value;
    onAstroCommand({ action: 'record_observation', note });
  });
  container.querySelector('#btn-handoff-sunlight')?.addEventListener('click', onCopySunlightToB);
}
