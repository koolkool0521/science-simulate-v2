import {
  type AstroCommand,
  type AstronomyState,
  buildDailyObservationCurve,
  buildMonthlySolarTable,
  buildMoonDateDataset,
  computeAstronomyMetrics
} from '../core/astronomy.ts';
import {
  getVisibleKoreaConstellations,
  SOLAR_BODY_BY_ID,
  SOLAR_MOON_BY_ID,
  SOLAR_MOONS,
  SOLAR_SYSTEM_BODIES,
  type SolarBodyId,
  type SolarMoonId
} from '../core/solarSystemData.ts';

export function renderAstroLeftPanel(
  container: Element,
  state: AstronomyState,
  onAstroCommand: (cmd: AstroCommand) => void,
  onFocusEarth: () => void,
  onResetAstroCam: () => void,
  onCloseDrawer?: () => void
): void {
  const m = computeAstronomyMetrics(state);
  const moonDays = buildMoonDateDataset();
  const curMoonDay = moonDays[state.moonDayIndex] ?? moonDays[0];

  container.innerHTML = `
    <div class="astro-drawer-head">
      <span>🔭 천체 상세 조작판</span>
      ${onCloseDrawer ? '<button class="btn sm" id="btn-close-astro-left" style="min-height:38px;padding:4px 12px">✕ 닫기</button>' : ''}
    </div>

    <div class="card astro-pro-card">
      <h3>🪐 태양계 행성 바로 확대</h3>
      <div class="inspector-row">
        ${SOLAR_SYSTEM_BODIES.map(
          (b) =>
            `<button class="btn sm ${state.selectedPlanetId === b.id ? 'active' : ''}" data-astro-planet="${b.id}" style="min-height:42px;font-size:15px">${b.nameKo}</button>`
        ).join('')}
        <button class="btn sm primary" id="astro-planet-all" style="min-height:42px;font-size:15px">🌌 전체 보기</button>
      </div>
    </div>

    <div class="card astro-pro-card">
      <h3>🛰️ 유명 위성 9종 바로 확대</h3>
      <div class="inspector-row">
        ${SOLAR_MOONS.map(
          (mn) =>
            `<button class="btn sm ${state.selectedMoonId === mn.id ? 'active' : ''}" data-astro-moon="${mn.id}" style="min-height:40px;font-size:14px">${mn.parentNameKo} · ${mn.nameKo}</button>`
        ).join('')}
      </div>
    </div>

    <div class="card astro-pro-card">
      <h3>🇰🇷 대한민국 밤하늘 별자리 설정</h3>
      <label class="astro-bold-label">관측 월 (계절): <b>${state.koreaMonth}월</b>
        <input type="range" id="astro-korea-month" min="1" max="12" step="1" value="${state.koreaMonth}" style="width:100%" />
      </label>
      <label class="astro-bold-label">대한민국 시각 (KST): <b>${Math.floor(state.koreaHour_kst)}시 ${Math.round((state.koreaHour_kst % 1) * 60)}분</b>
        <input type="range" id="astro-korea-hour" min="18" max="30" step="0.5" value="${state.koreaHour_kst < 12 ? state.koreaHour_kst + 24 : state.koreaHour_kst}" style="width:100%" />
      </label>
      <div class="inspector-row">
        <button class="btn sm" data-kdir="180">☀️ 남쪽 하늘</button>
        <button class="btn sm" data-kdir="0">🧭 북쪽(북극성)</button>
        <button class="btn sm" data-kdir="90">🌅 동쪽 하늘</button>
        <button class="btn sm" data-kdir="270">🌇 서쪽 하늘</button>
      </div>
    </div>

    <div class="card astro-pro-card">
      <h3>🌍 지구·달·계절 정밀 조작</h3>
      <label class="astro-bold-label">위도 (관측자 핀): <b>${state.observerLat_deg.toFixed(1)}°</b>
        <input type="range" id="astro-lat" min="-85" max="85" step="1" value="${state.observerLat_deg}" style="width:100%" />
      </label>
      <label class="astro-bold-label">자전축 기울기: <b>${state.axialTilt_deg.toFixed(2)}°</b>
        <input type="range" id="astro-tilt" min="0" max="45" step="0.01" value="${state.axialTilt_deg}" style="width:100%" />
      </label>
      <label class="astro-bold-label">공전각 (춘분 0° · 하지 90°): <b>${state.orbitAngle_deg.toFixed(1)}°</b>
        <input type="range" id="astro-orbit" min="0" max="360" step="1" value="${state.orbitAngle_deg}" style="width:100%" />
      </label>
      <label class="astro-bold-label">자전각 (0° 남중): <b>${state.spinAngle_deg.toFixed(1)}°</b> (${m.localSolarTime_hr.toFixed(1)}시)
        <input type="range" id="astro-spin" min="-180" max="180" step="5" value="${state.spinAngle_deg}" style="width:100%" />
      </label>
      <label class="astro-bold-label">달의 이각 (0° 삭 · 180° 보름): <b>${state.moonAngle_deg.toFixed(1)}°</b>
        <input type="range" id="astro-moon" min="0" max="360" step="1" value="${state.moonAngle_deg}" style="width:100%" />
      </label>
      <div class="inspector-row">
        <button class="btn sm" id="astro-tilt-0">축 0°</button>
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

    <div class="card astro-pro-card">
      <h3>🌙 날짜별 달 관측 (4-2-01)</h3>
      <label class="astro-bold-label">관측 날짜: <b>${curMoonDay.dateLabelKo}</b>
        <input type="range" id="astro-moon-day" min="0" max="${moonDays.length - 1}" step="1" value="${state.moonDayIndex}" style="width:100%" />
      </label>
      <div class="notice ${curMoonDay.status === 'weather_unobservable' ? 'warning' : ''}" style="font-size:15px">
        <b>${curMoonDay.dateLabelKo}</b> · ${curMoonDay.noteKo}
      </div>
    </div>
  `;

  container.querySelector('#btn-close-astro-left')?.addEventListener('click', () => onCloseDrawer?.());

  container.querySelectorAll('[data-astro-planet]').forEach((b) => {
    b.addEventListener('click', () => {
      const pid = b.getAttribute('data-astro-planet') as SolarBodyId;
      onAstroCommand({ action: 'set_astro_view', viewMode: 'solar_system' });
      onAstroCommand({ action: 'select_planet', planetId: pid });
    });
  });
  container.querySelector('#astro-planet-all')?.addEventListener('click', () => {
    onAstroCommand({ action: 'set_astro_view', viewMode: 'solar_system' });
    onAstroCommand({ action: 'select_planet', planetId: null });
  });

  container.querySelectorAll('[data-astro-moon]').forEach((b) => {
    b.addEventListener('click', () => {
      const mid = b.getAttribute('data-astro-moon') as SolarMoonId;
      const mInfo = SOLAR_MOON_BY_ID[mid];
      onAstroCommand({ action: 'set_astro_view', viewMode: 'solar_system' });
      if (mInfo) onAstroCommand({ action: 'select_planet', planetId: mInfo.parentId });
      onAstroCommand({ action: 'select_moon', moonId: mid });
    });
  });

  const bindRange = (sel: string, cb: (v: number) => void) => {
    container.querySelector(sel)?.addEventListener('input', (e) => {
      cb(Number((e.target as HTMLInputElement).value));
    });
  };
  bindRange('#astro-korea-month', (v) => {
    onAstroCommand({ action: 'set_astro_view', viewMode: 'korea_sky' });
    onAstroCommand({ action: 'set_korea_sky', month: v });
  });
  bindRange('#astro-korea-hour', (v) => {
    onAstroCommand({ action: 'set_astro_view', viewMode: 'korea_sky' });
    onAstroCommand({ action: 'set_korea_sky', hour_kst: v % 24 });
  });
  container.querySelectorAll('[data-kdir]').forEach((b) => {
    b.addEventListener('click', () => {
      onAstroCommand({ action: 'set_astro_view', viewMode: 'korea_sky' });
      onAstroCommand({ action: 'set_korea_sky', azimuth_deg: Number(b.getAttribute('data-kdir')) });
    });
  });

  bindRange('#astro-lat', (v) => onAstroCommand({ action: 'set_lat', value: v }));
  bindRange('#astro-tilt', (v) => onAstroCommand({ action: 'set_tilt', value: v }));
  bindRange('#astro-orbit', (v) => onAstroCommand({ action: 'set_orbit', value: v }));
  bindRange('#astro-spin', (v) => onAstroCommand({ action: 'set_spin', value: v }));
  bindRange('#astro-moon', (v) => onAstroCommand({ action: 'set_moon', value: v }));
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
  onCopySunlightToB: () => void,
  onCloseDrawer?: () => void
): void {
  const m = computeAstronomyMetrics(state);
  const daily = buildDailyObservationCurve(state.observerLat_deg, state.axialTilt_deg, state.orbitAngle_deg);
  const monthly = buildMonthlySolarTable(state.observerLat_deg, state.axialTilt_deg);
  const selMoon = state.selectedMoonId ? SOLAR_MOON_BY_ID[state.selectedMoonId] : null;
  const selPlanet = state.selectedPlanetId ? SOLAR_BODY_BY_ID[state.selectedPlanetId] : null;
  const visibleKorea = getVisibleKoreaConstellations(state.koreaMonth, state.koreaHour_kst, 37.5);

  const planetGuideHtml = selMoon
    ? `
      <div class="card astro-pro-card" style="border-color:${selMoon.accentHex};background:#0e1e38">
        <h3 style="color:${selMoon.accentHex}">🛰️ ${selMoon.parentNameKo}의 위성 · ${selMoon.nameKo} 핵심 정리</h3>
        <div class="astro-fact-summary">${selMoon.summaryKo}</div>
        <ul class="astro-fact-list">
          ${selMoon.keyFactsKo.map((f) => `<li>${f}</li>`).join('')}
        </ul>
        <div class="notice" style="background:rgba(56,189,248,0.16);border-color:#38bdf8;color:#e0f2fe;font-size:14px">
          🔎 ${selMoon.observePointKo}
        </div>
      </div>
    `
    : selPlanet
    ? `
      <div class="card astro-pro-card" style="border-color:${selPlanet.accentHex};background:#0e1e38">
        <h3 style="color:${selPlanet.accentHex}">🪐 ${selPlanet.nameKo} 초등 교과 핵심 정리</h3>
        <div class="astro-fact-summary">${selPlanet.summaryKo}</div>
        <ul class="astro-fact-list">
          ${selPlanet.keyFactsKo.map((f) => `<li>${f}</li>`).join('')}
        </ul>
        <div class="notice" style="background:rgba(56,189,248,0.16);border-color:#38bdf8;color:#e0f2fe;font-size:14px">
          🔎 ${selPlanet.observePointKo}
        </div>
      </div>
    `
    : '';

  const koreaSkyGuideHtml =
    state.astroViewMode === 'korea_sky'
      ? `
      <div class="card astro-pro-card">
        <h3>🇰🇷 지금 대한민국 하늘 별자리 (${state.koreaMonth}월 ${Math.floor(state.koreaHour_kst)}시)</h3>
        <div style="display:flex;flex-direction:column;gap:6px">
          ${visibleKorea
            .slice(0, 5)
            .map(
              (v) => `<div class="astro-const-item">
                <b style="color:${v.def.colorHex}">★ ${v.def.nameKo}</b> (${v.directionKo} · 고도 ${v.centerAlt_deg.toFixed(0)}°)
                <div style="font-size:13px;color:#cbd5e1;margin-top:2px">${v.def.descKo}</div>
              </div>`
            )
            .join('')}
        </div>
      </div>
    `
      : '';

  container.innerHTML = `
    <div class="astro-drawer-head">
      <span>📝 천체 해설 · 관찰 노트</span>
      ${onCloseDrawer ? '<button class="btn sm" id="btn-close-astro-right" style="min-height:38px;padding:4px 12px">✕ 닫기</button>' : ''}
    </div>

    ${planetGuideHtml}
    ${koreaSkyGuideHtml}

    <div class="card astro-pro-card">
      <h3>📊 실시간 천체 계측값</h3>
      <div class="astro-metrics-list">
        <div>☀️ 낮 길이: <b>${m.dayLength_hr.toFixed(2)}시간</b> (남중 고도 <b>${m.meridianAltitude_deg.toFixed(1)}°</b>)</div>
        <div>📐 현재 태양 고도: <b>${m.solarAltitude_deg.toFixed(1)}°</b> (${m.isDaytime ? '낮' : '밤'})</div>
        <div>📏 1m 막대 그림자: <b>${m.shadowLength_m === null ? '없음 (밤)' : `${m.shadowLength_m.toFixed(2)} m`}</b></div>
        <div>🌙 달의 위상: <b>${m.moonPhaseNameKo}</b> (${Math.round(m.moonLitFraction * 100)}%)</div>
        <div>🌿 북반구 계절: <b>${m.seasonNorthKo}</b></div>
      </div>
      <button class="btn sm primary" id="btn-handoff-sunlight">일조 시간(${m.dayLength_hr.toFixed(2)}h) B실로 전달</button>
    </div>

    <details class="card astro-pro-card" ${state.activeTaskId === '6-2-01' ? 'open' : ''}>
      <summary style="cursor:pointer;font-family:var(--font-display);font-size:16px;color:#7dd3fc">하루 고도·그림자·기온 표 (6-2-01)</summary>
      <table class="mini-table astro-dark-table">
        <thead><tr><th>시각</th><th>고도(°)</th><th>그림자(m)</th><th>기온(℃)</th></tr></thead>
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
    </details>

    <details class="card astro-pro-card" ${state.activeTaskId === '6-2-02' ? 'open' : ''}>
      <summary style="cursor:pointer;font-family:var(--font-display);font-size:16px;color:#7dd3fc">월별 남중 고도·낮 길이 표 (6-2-02)</summary>
      <table class="mini-table astro-dark-table">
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

    <div class="card astro-pro-card">
      <h3>📝 천체 관찰 노트 (${state.observations.length})</h3>
      <textarea id="astro-obs-note" rows="3" placeholder="행성의 특징이나 대한민국 시간별 별자리 움직임을 적어 보세요!" style="width:100%;border:2px solid #335c85;border-radius:14px;padding:10px;background:#091529;color:#ffffff;font-size:15px;font-weight:700"></textarea>
      <button class="btn primary" id="btn-save-astro-obs">💾 천체 관찰 기록 저장</button>
      <div style="display:flex;flex-direction:column;gap:8px;max-height:180px;overflow-y:auto">
        ${state.observations
          .slice(0, 5)
          .map(
            (o) => `<div class="astro-const-item">
              <b style="color:#7dd3fc">[${o.taskId} · tick ${o.tick}]</b> 낮 ${o.metrics.dayLength_hr.toFixed(1)}h · 달 ${Math.round(o.metrics.moonLitFraction * 100)}%
              <div style="margin-top:3px;color:#f1f5f9">${o.studentNote}</div>
            </div>`
          )
          .join('')}
      </div>
    </div>
  `;

  container.querySelector('#btn-close-astro-right')?.addEventListener('click', () => onCloseDrawer?.());
  container.querySelector('#btn-save-astro-obs')?.addEventListener('click', () => {
    const note = (container.querySelector('#astro-obs-note') as HTMLTextAreaElement).value;
    onAstroCommand({ action: 'record_observation', note });
  });
  container.querySelector('#btn-handoff-sunlight')?.addEventListener('click', onCopySunlightToB);
}
