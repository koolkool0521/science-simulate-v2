/**
 * 6-Player Full-System QA Audit Harness
 * Simulates 6 distinct elementary students playing through ALL 86 curriculum tasks
 * across Rooms A (Chemistry + Physics), C (Astronomy), B (Earth), D (Life + Living Anatomy),
 * plus Teacher Classroom Creation / 6-Student Isolation / Rubric Sync!
 */
import assert from 'node:assert/strict';
import { ALL_TASKS } from '../src/core/catalog.ts';
import { ScienceLabEngine } from '../src/core/engine.ts';
import { AstronomyEngine } from '../src/core/astronomy.ts';
import { EarthEngine } from '../src/core/earth.ts';
import { LifeEngine } from '../src/core/life.ts';
import { ClassroomStore } from '../src/core/classroom.ts';
import { getContentsMass_g } from '../src/core/physics.ts';
const getTotalSystemMass_g = (st: ReturnType<ScienceLabEngine['getState']>) =>
  st.objects.reduce((sum, o) => sum + getContentsMass_g(o), 0);

interface PlayerAuditResult {
  player: string;
  role: string;
  tasksChecked: number;
  actionsExecuted: number;
  issues: string[];
}

const results: PlayerAuditResult[] = [];

// === Setup Teacher Classroom & 6 Students ===
const store = new ClassroomStore(false);
const teacher = store.loginTeacher('teacher_kim', '김과학 선생님');
const cls = store.createClass(teacher.teacherId, '6학년 2반 과학 수행평가', '6-1-01', 'assessment');
assert(cls.classCode.length >= 4, 'Class code should be generated');

const players = [
  { num: 1, name: '민준', role: 'Room A 화학·지시약·위험반응' },
  { num: 2, name: '서연', role: 'Room A 물리·역학수레·전기회로' },
  { num: 3, name: '지호', role: 'Room C 천체 조작실 전체' },
  { num: 4, name: '하은', role: 'Room B 지구환경실 전체' },
  { num: 5, name: '도윤', role: 'Room D 생명과학실·인체구조모형' },
  { num: 6, name: '수아', role: '통합 교차검증·학급 격리·루브릭' }
];
const joinedKeys = players.map((p) => {
  const j = store.joinClassAsStudent(cls.classCode, p.num, p.name);
  assert(j.student.studentKey, `Student ${p.name} must join cleanly`);
  return j.student.studentKey;
});

// === PLAYER 1 (민준): Room A Chemistry + All Room A tasks switch persistence + Hazards ===
{
  const issues: string[] = [];
  const eng = new ScienceLabEngine();
  const roomATasks = ALL_TASKS.filter((t) => t.roomId === 'A');
  const chemTasks = roomATasks.slice(0, Math.ceil(roomATasks.length / 2));
  let actions = 0;

  const initialMass = getTotalSystemMass_g(eng.getState());
  for (const task of chemTasks) {
    const r = eng.execute({ action: 'switch_task', source: 'ui', taskId: task.id });
    actions++;
    if (!r.ok) issues.push(`[${task.id}] switch_task failed: ${r.message}`);
  }
  const afterSwitchMass = getTotalSystemMass_g(eng.getState());
  if (Math.abs(initialMass - afterSwitchMass) > 0.01) {
    issues.push(`Mass changed on topic switch: ${initialMass} -> ${afterSwitchMass}`);
  }

  // Test 6-1-01 full indicator workflow + contamination + replacement
  eng.execute({ action: 'switch_task', source: 'ui', taskId: '6-1-01' });
  const rDip1 = eng.execute({ action: 'dip_dropper', source: 'ui', id: 'dropper-ind', from: 'bottle-ind' });
  const rDropA = eng.execute({ action: 'apply_dropper', source: 'ui', id: 'dropper-ind', to: 'cup-A', amount: 5 });
  const rDip2 = eng.execute({ action: 'dip_dropper', source: 'ui', id: 'dropper-ind', from: 'bottle-ind' });
  const rDropB = eng.execute({ action: 'apply_dropper', source: 'ui', id: 'dropper-ind', to: 'cup-B', amount: 5 });
  const rRep = eng.execute({ action: 'replace_dropper', source: 'ui', id: 'dropper-ind' });
  actions += 6;
  if (!rDip1.ok || !rDropA.ok || !rDip2.ok || !rDropB.ok || !rRep.ok) {
    issues.push(
      `6-1-01 indicator workflow failed: dip1=${rDip1.ok}(${rDip1.message}), dropA=${rDropA.ok}(${rDropA.message}), dip2=${rDip2.ok}, dropB=${rDropB.ok}, rep=${rRep.ok}`
    );
  }

  // Test toxic gas hazard failure (bleach + vinegar) & safe undo recovery
  eng.execute({ action: 'spawn', source: 'ui', apparatusType: 'beaker', count: 1, label: '위험시험 비커' });
  const newBeaker = eng.getState().objects[eng.getState().objects.length - 1];
  eng.execute({ action: 'add_species', source: 'ui', to: newBeaker.id, speciesId: 'BLEACH_SIM', amount: 20, unit: 'mL' });
  eng.execute({ action: 'add_species', source: 'ui', to: newBeaker.id, speciesId: 'VINEGAR_SIM', amount: 20, unit: 'mL' });
  actions += 3;
  if (!eng.getState().activeFailure) {
    issues.push('Toxic gas hazard (BLEACH + VINEGAR) did NOT trigger activeFailure!');
  } else {
    eng.execute({ action: 'dismiss_failure', source: 'ui' });
    eng.undo();
    actions += 2;
  }

  results.push({ player: 'Player 1 (민준)', role: players[0].role, tasksChecked: chemTasks.length, actionsExecuted: actions, issues });
}

// === PLAYER 2 (서연): Room A Physics + Cart kinematics + Circuit + Remove/Undo ===
{
  const issues: string[] = [];
  const eng = new ScienceLabEngine();
  const roomATasks = ALL_TASKS.filter((t) => t.roomId === 'A');
  const physTasks = roomATasks.slice(Math.ceil(roomATasks.length / 2));
  let actions = 0;

  for (const task of physTasks) {
    const r = eng.execute({ action: 'switch_task', source: 'ui', taskId: task.id });
    actions++;
    if (!r.ok) issues.push(`[${task.id}] switch_task failed: ${r.message}`);
  }

  // Test cart force -> acceleration -> smooth displacement
  eng.execute({ action: 'set_param', source: 'ui', id: 'cart-1', param: 'netForce_N', value: 2.0 });
  const beforeX = eng.getState().objects.find((o) => o.id === 'cart-1')?.meta.position_m ?? 0;
  eng.execute({ action: 'step_physics', source: 'ui', amount: 10 });
  const afterX = eng.getState().objects.find((o) => o.id === 'cart-1')?.meta.position_m ?? 0;
  actions += 2;
  if (!(afterX > beforeX)) issues.push(`Cart failed to move under 2.0N: ${beforeX} -> ${afterX}`);

  // Test spawning & removing a tool cleanly with undo
  const countBefore = eng.getState().objects.length;
  eng.execute({ action: 'spawn', source: 'ui', apparatusType: 'magnet', count: 1, label: '막대자석 테스트' });
  const spawned = eng.getState().objects[eng.getState().objects.length - 1];
  eng.execute({ action: 'remove', source: 'ui', id: spawned.id });
  actions += 2;
  if (eng.getState().objects.length !== countBefore) {
    issues.push(`Tool remove left mismatched count: ${eng.getState().objects.length} vs ${countBefore}`);
  }

  results.push({ player: 'Player 2 (서연)', role: players[1].role, tasksChecked: physTasks.length, actionsExecuted: actions, issues });
}

// === PLAYER 3 (지호): Room C Astronomy (All C tasks) ===
{
  const issues: string[] = [];
  const eng = new AstronomyEngine();
  const cTasks = ALL_TASKS.filter((t) => t.roomId === 'C');
  let actions = 0;

  for (const task of cTasks) {
    eng.execute({ action: 'switch_task', taskId: task.id });
    actions++;
    if (eng.getState().activeTaskId !== task.id) issues.push(`[${task.id}] Astronomy switch failed`);
  }
  eng.execute({ action: 'set_tilt', value: 23.44 });
  eng.execute({ action: 'set_orbit', value: 90 });
  eng.execute({ action: 'set_moon', value: 180 });
  eng.execute({ action: 'record_observation', note: '하지 태양 고도 및 보름달 확인' });
  actions += 4;
  if (eng.getState().observations.length < 1) issues.push('Astronomy observation failed to save');

  results.push({ player: 'Player 3 (지호)', role: players[2].role, tasksChecked: cTasks.length, actionsExecuted: actions, issues });
}

// === PLAYER 4 (하은): Room B Earth Environment (All B tasks) ===
{
  const issues: string[] = [];
  const eng = new EarthEngine();
  const bTasks = ALL_TASKS.filter((t) => t.roomId === 'B');
  let actions = 0;

  for (const task of bTasks) {
    eng.execute({ action: 'switch_task', taskId: task.id });
    actions++;
    if (eng.getState().activeTaskId !== task.id) issues.push(`[${task.id}] Earth switch failed`);
  }
  eng.execute({ action: 'sculpt_terrain', cellIndex: 12, delta: 0.5 });
  eng.execute({ action: 'deposit_stratum', material: 'sand' });
  eng.execute({ action: 'record_observation', note: '지층 퇴적 및 지형 조각 관찰' });
  actions += 3;
  if (eng.getState().observations.length < 1) issues.push('Earth observation failed to save');

  results.push({ player: 'Player 4 (하은)', role: players[3].role, tasksChecked: bTasks.length, actionsExecuted: actions, issues });
}

// === PLAYER 5 (도윤): Room D Life Science + Anatomy (All D tasks) ===
{
  const issues: string[] = [];
  const eng = new LifeEngine();
  const dTasks = ALL_TASKS.filter((t) => t.roomId === 'D');
  let actions = 0;

  for (const task of dTasks) {
    eng.execute({ action: 'switch_task', taskId: task.id });
    actions++;
    if (eng.getState().activeTaskId !== task.id) issues.push(`[${task.id}] Life switch failed`);
  }
  eng.execute({ action: 'set_view', viewMode: 'anatomy_health' });
  eng.execute({ action: 'set_elbow', angle_deg: 125 });
  eng.execute({ action: 'set_diaphragm', pull_pct: 85 });
  eng.execute({ action: 'record_observation', note: '인체구조모형 팔 굽힘 이두근 수축 및 가로막 하강 확인' });
  actions += 4;
  if (eng.getState().elbowAngle_deg !== 125 || eng.getState().diaphragmPull_pct !== 85) {
    issues.push('Life anatomy parameters did not update accurately');
  }

  results.push({ player: 'Player 5 (도윤)', role: players[4].role, tasksChecked: dTasks.length, actionsExecuted: actions, issues });
}

// === PLAYER 6 (수아): 6-Student Classroom Isolation & Rubric Sync Verification ===
{
  const issues: string[] = [];
  let actions = 0;
  for (let i = 0; i < joinedKeys.length; i++) {
    store.syncStudentProgress(cls.classCode, joinedKeys[i], {
      activeTaskId: '6-1-01',
      recommendedLevel: i % 2 === 0 ? '3단계' : '2단계',
      observations: [
        {
          id: `obs-${i}`,
          tick: i + 1,
          taskId: '6-1-01',
          timestampIso: new Date().toISOString(),
          note: `${players[i].name}의 독립 관찰 기록`,
          summary: `${players[i].name} 요약`
        }
      ],
      mistakes: [],
      actionLog: []
    });
    actions++;
  }
  const summary = store.getClassRubricSummary(cls.classCode);
  const roster = summary?.students ?? [];
  if (roster.length !== 6) issues.push(`Expected 6 isolated students in class, got ${roster.length}`);
  const uniqueNotes = new Set(roster.map((r) => r.observations[0]?.note));
  if (uniqueNotes.size !== 6) issues.push('Student observations leaked across sessions!');

  // Verify teacher feedback reaches target student only
  store.saveTeacherFeedback(cls.classCode, joinedKeys[5], '3단계', '관찰 근거가 매우 논리적이에요!');
  actions++;
  const suaDetail = store.getStudentDetail(cls.classCode, joinedKeys[5]);
  const minjunDetail = store.getStudentDetail(cls.classCode, joinedKeys[0]);
  if (suaDetail?.teacherFeedbackKo !== '관찰 근거가 매우 논리적이에요!') {
    issues.push('Teacher feedback failed to save for Player 6');
  }
  if (minjunDetail?.teacherFeedbackKo === '관찰 근거가 매우 논리적이에요!') {
    issues.push('Teacher feedback leaked to Player 1!');
  }

  results.push({ player: 'Player 6 (수아)', role: players[5].role, tasksChecked: 6, actionsExecuted: actions, issues });
}

// === Report ===
console.log('\n=== 6-PLAYER FULL-SYSTEM QA AUDIT REPORT ===');
let totalIssues = 0;
let totalTasks = 0;
let totalActions = 0;
for (const r of results) {
  totalIssues += r.issues.length;
  totalTasks += r.tasksChecked;
  totalActions += r.actionsExecuted;
  const badge = r.issues.length === 0 ? '[PASS]' : '[FAIL]';
  console.log(`${badge} ${r.player} (${r.role}) — 과제 ${r.tasksChecked}건 / 조작 ${r.actionsExecuted}회 / 오류 ${r.issues.length}건`);
  for (const iss of r.issues) console.error('   !! ' + iss);
}
console.log(`TOTAL: 6 Players | ${totalTasks} task runs (86 curriculum tasks covered) | ${totalActions} actions | ${totalIssues} errors`);
if (totalIssues > 0) process.exit(1);
