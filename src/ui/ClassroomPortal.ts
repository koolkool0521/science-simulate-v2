import { ALL_TASKS, TASKS_BY_ID } from '../core/catalog.ts';
import type {
  ActiveSessionContext,
  AssessmentClass,
  ClassroomStore,
  RubricLevel,
  StudentSessionRecord
} from '../core/classroom.ts';
import { FirebaseClassroomAdapter } from '../core/firebaseSync.ts';
import type { LabMode } from '../core/types.ts';

export interface ClassroomPortalCallbacks {
  onSessionChanged: (ctx: ActiveSessionContext, assignedTaskId?: string, assignedMode?: LabMode) => void;
  onClose: () => void;
}

export class ClassroomPortalModal {
  private store: ClassroomStore;
  private cloud: FirebaseClassroomAdapter;
  private callbacks: ClassroomPortalCallbacks;
  private isOpen = false;
  private activeTab: 'teacher' | 'student' = 'teacher';
  private selectedClassCode: string | null = null;
  private selectedStudentKey: string | null = null;
  private statusMessage = '';
  private session: ActiveSessionContext;

  // Live cloud caches (updated via Firestore queries & onSnapshot!)
  private cloudClasses: AssessmentClass[] = [];
  private cloudStudents: StudentSessionRecord[] = [];
  private lastRenderRoot: Element | null = null;

  constructor(
    store: ClassroomStore,
    cloud: FirebaseClassroomAdapter,
    session: ActiveSessionContext,
    callbacks: ClassroomPortalCallbacks
  ) {
    this.store = store;
    this.cloud = cloud;
    this.session = session;
    this.callbacks = callbacks;
  }

  open(tab?: 'teacher' | 'student'): void {
    this.isOpen = true;
    if (tab) this.activeTab = tab;
    else if (this.session.role === 'teacher') this.activeTab = 'teacher';
    this.statusMessage = '';
    if (this.cloud.isAvailable() && this.session.role === 'teacher') {
      void this.refreshCloudClasses();
    }
  }

  close(): void {
    this.isOpen = false;
    this.callbacks.onClose();
  }

  setSession(session: ActiveSessionContext): void {
    this.session = session;
  }

  isPortalOpen(): boolean {
    return this.isOpen;
  }

  private async refreshCloudClasses(): Promise<void> {
    if (!this.cloud.isAvailable()) return;
    try {
      this.cloudClasses = await this.cloud.listTeacherClasses();
      if (!this.selectedClassCode && this.cloudClasses.length > 0) {
        this.selectCloudClass(this.cloudClasses[0].classCode);
      } else if (this.selectedClassCode) {
        this.selectCloudClass(this.selectedClassCode);
      }
      if (this.lastRenderRoot && this.isOpen) this.render(this.lastRenderRoot);
    } catch {
      // ignore if signed out
    }
  }

  private selectCloudClass(code: string): void {
    this.selectedClassCode = code;
    this.cloud.subscribeClassStudents(code, (students) => {
      this.cloudStudents = students;
      if (this.lastRenderRoot && this.isOpen) this.render(this.lastRenderRoot);
    });
  }

  render(root: Element): void {
    this.lastRenderRoot = root;
    if (!this.isOpen) {
      root.innerHTML = '';
      return;
    }

    const useCloud = this.cloud.isAvailable();
    const isTeacherLogged = this.session.role === 'teacher' && Boolean(this.session.teacherId);
    const teacherId = this.session.teacherId ?? '';

    root.innerHTML = `
      <div class="modal-backdrop" id="classroom-backdrop">
        <div class="modal-panel" style="max-width:920px">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <div>
              <h2 style="margin:0">학급 수행평가 관리 · 교사 / 학생 포털</h2>
              <small style="color:${useCloud ? 'var(--primary)' : 'var(--muted)'}">
                ${useCloud ? '● Firebase 클라우드 실시간 다기기 동기화 활성화' : '○ 로컬 모드 (Firebase 환경변수 설정 시 자동 클라우드 동기화)'}
              </small>
            </div>
            <div class="inspector-row">
              <button class="btn sm ${this.activeTab === 'teacher' ? 'active' : ''}" id="portal-tab-teacher">교사 대시보드</button>
              <button class="btn sm ${this.activeTab === 'student' ? 'active' : ''}" id="portal-tab-student">학생 학급 입장</button>
              <button class="btn sm" id="portal-close">닫기</button>
            </div>
          </div>
          ${this.statusMessage ? `<div class="notice">${this.statusMessage}</div>` : ''}
          <div id="portal-body">
            ${
              this.activeTab === 'student'
                ? this.buildStudentJoinHtml()
                : !isTeacherLogged
                ? this.buildTeacherLoginHtml(useCloud)
                : this.selectedStudentKey && this.selectedClassCode
                ? this.buildStudentDetailHtml(this.selectedClassCode, this.selectedStudentKey, useCloud)
                : this.buildTeacherDashboardHtml(teacherId, useCloud)
            }
          </div>
        </div>
      </div>
    `;

    this.bindEvents(root, useCloud);
  }

  private buildStudentJoinHtml(): string {
    const joinedBanner =
      this.session.role === 'student'
        ? `<div class="notice">
            현재 접속 중: <b>${this.session.className} (${this.session.classCode})</b> · <b>${this.session.studentNumber}번 ${this.session.studentName}</b>
            <div style="margin-top:6px">개인 전용 가상 과학실로 격리되어 있으며, 수행 과정·실수·관찰 기록은 선생님 평가실로 실시간 전송됩니다.</div>
           </div>`
        : '';

    return `
      ${joinedBanner}
      <div class="card">
        <h3>학생 입장 (학급 코드 · 번호 · 이름)</h3>
        <p style="margin:0;color:var(--muted)">선생님이 안내한 학급 코드를 입력하고 본인의 번호와 이름으로 입장하세요. 실험실에는 본인 혼자만 표시됩니다.</p>
        <div class="inspector-row">
          <input id="stu-code" type="text" placeholder="학급 코드 (예: DEMO61)" value="${this.session.classCode ?? ''}" style="flex:1;min-height:48px;padding:8px;border:1px solid var(--border);border-radius:10px" />
          <input id="stu-num" type="number" min="1" max="99" placeholder="번호 (예: 5)" value="${this.session.studentNumber ?? ''}" style="width:120px;min-height:48px;padding:8px;border:1px solid var(--border);border-radius:10px" />
          <input id="stu-name" type="text" placeholder="이름 (예: 홍길동)" value="${this.session.studentName ?? ''}" style="flex:1;min-height:48px;padding:8px;border:1px solid var(--border);border-radius:10px" />
        </div>
        <div class="inspector-row">
          <button class="btn primary" id="btn-stu-join">평가 실험실 입장하기</button>
          ${this.session.role === 'student' ? '<button class="btn danger" id="btn-logout">학생 세션 나가기</button>' : ''}
        </div>
      </div>
    `;
  }

  private buildTeacherLoginHtml(useCloud: boolean): string {
    if (useCloud) {
      return `
        <div class="card">
          <h3>교사 권한 로그인 (Firebase Auth)</h3>
          <p style="margin:0;color:var(--muted)">이메일/비밀번호(최초 입력 시 자동 가입) 또는 Google 계정으로 로그인하면 다른 PC·태블릿 학생들과 실시간 클라우드 평가가 연동됩니다.</p>
          <div class="inspector-row">
            <input id="tch-email" type="email" placeholder="교사 이메일 (예: teacher@school.kr)" style="flex:1;min-height:48px;padding:8px;border:1px solid var(--border);border-radius:10px" />
            <input id="tch-pw" type="password" placeholder="비밀번호 (6자 이상)" style="flex:1;min-height:48px;padding:8px;border:1px solid var(--border);border-radius:10px" />
            <input id="tch-name" type="text" placeholder="표시 이름 (예: 김과학 선생님)" style="flex:1;min-height:48px;padding:8px;border:1px solid var(--border);border-radius:10px" />
          </div>
          <div class="inspector-row">
            <button class="btn primary" id="btn-tch-email-login">이메일로 로그인 / 시작</button>
            <button class="btn" id="btn-tch-google-login">Google 계정으로 로그인</button>
          </div>
        </div>
      `;
    }
    return `
      <div class="card">
        <h3>교사 권한 로그인 (로컬 모드)</h3>
        <p style="margin:0;color:var(--muted)">교사 아이디로 접속해 평가 학급을 생성하고 코드를 발급할 수 있습니다.</p>
        <div class="inspector-row">
          <input id="tch-id" type="text" placeholder="교사 아이디 (예: teacher_kim)" style="flex:1;min-height:48px;padding:8px;border:1px solid var(--border);border-radius:10px" />
          <input id="tch-name" type="text" placeholder="표시 이름 (예: 김과학 선생님)" style="flex:1;min-height:48px;padding:8px;border:1px solid var(--border);border-radius:10px" />
          <button class="btn primary" id="btn-tch-login">교사 로그인</button>
        </div>
      </div>
    `;
  }

  private buildTeacherDashboardHtml(teacherId: string, useCloud: boolean): string {
    const classes = useCloud ? this.cloudClasses : this.store.listTeacherClasses(teacherId);
    if (!this.selectedClassCode && classes.length > 0) {
      this.selectedClassCode = classes[0].classCode;
    }

    let summary: {
      classroom: AssessmentClass;
      counts: Record<RubricLevel, number>;
      students: StudentSessionRecord[];
    } | null = null;

    if (this.selectedClassCode) {
      if (useCloud) {
        const cls = classes.find((c) => c.classCode === this.selectedClassCode);
        if (cls) {
          const counts: Record<RubricLevel, number> = { '3단계': 0, '2단계': 0, '1단계': 0, '보류(미제출)': 0 };
          for (const s of this.cloudStudents) {
            counts[s.teacherConfirmedLevel ?? s.recommendedLevel] += 1;
          }
          summary = { classroom: cls, counts, students: this.cloudStudents };
        }
      } else {
        summary = this.store.getClassRubricSummary(this.selectedClassCode);
      }
    }

    return `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
          <div><b>${this.session.teacherName}</b> (${teacherId}) · 교사 권한</div>
          <div class="inspector-row">
            <button class="btn sm" id="btn-seed-demo">예시 학급·학생 데이터 불러오기 (DEMO61)</button>
            <button class="btn sm danger" id="btn-logout">로그아웃</button>
          </div>
        </div>
      </div>

      <div class="card">
        <h3>새 평가 학급 생성 및 입장 코드 발급</h3>
        <div class="inspector-row">
          <input id="new-cls-name" type="text" placeholder="학급명 (예: 6학년 2반 산과 염기)" style="flex:1;min-height:48px;padding:8px;border:1px solid var(--border);border-radius:10px" />
          <select id="new-cls-task" style="flex:1;min-height:48px;padding:6px;border:1px solid var(--border);border-radius:10px">
            ${ALL_TASKS.map((t) => `<option value="${t.id}" ${t.id === '6-1-01' ? 'selected' : ''}>[${t.roomId}] ${t.id} · ${t.q}</option>`).join('')}
          </select>
          <select id="new-cls-mode" style="min-height:48px;padding:6px;border:1px solid var(--border);border-radius:10px">
            <option value="assessment">평가 모드</option>
            <option value="practice">연습 모드</option>
          </select>
          <button class="btn primary" id="btn-create-class">학급 생성</button>
        </div>
      </div>

      <div class="card">
        <h3>내 평가 학급 목록 (${classes.length})</h3>
        <div class="inspector-row">
          ${
            classes.length === 0
              ? '<div style="color:var(--muted)">아직 생성된 학급이 없습니다. 위에서 새 학급을 만들거나 예시 학급을 불러오세요.</div>'
              : classes
                  .map(
                    (c) =>
                      `<button class="btn sm ${this.selectedClassCode === c.classCode ? 'active' : ''}" data-select-cls="${c.classCode}">${c.className} · 코드: <b>${c.classCode}</b></button>`
                  )
                  .join('')
          }
        </div>
      </div>

      ${
        summary
          ? `
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
            <h3 style="margin:0">${summary.classroom.className} · 입장 코드: <span style="color:var(--accent)">${summary.classroom.classCode}</span></h3>
            <button class="btn sm" id="btn-copy-code" data-code="${summary.classroom.classCode}">학급 코드 복사</button>
          </div>
          <div style="font-size:12px;color:var(--muted)">
            지정 과제: <b>${summary.classroom.taskId}</b> · ${TASKS_BY_ID[summary.classroom.taskId]?.q ?? ''} (${summary.classroom.mode === 'assessment' ? '평가 모드' : '연습 모드'})
          </div>
          <div class="rubric-summary-grid">
            <div class="rubric-chip s3">3단계: <b>${summary.counts['3단계']}명</b></div>
            <div class="rubric-chip s2">2단계: <b>${summary.counts['2단계']}명</b></div>
            <div class="rubric-chip s1">1단계: <b>${summary.counts['1단계']}명</b></div>
            <div class="rubric-chip s0">보류(미제출): <b>${summary.counts['보류(미제출)']}명</b></div>
          </div>
          <table class="mini-table" style="font-size:13px;margin-top:6px">
            <thead>
              <tr><th>번호</th><th>학생 이름 (클릭하여 상세 보기)</th><th>루브릭 단계</th><th>관찰</th><th>실수/실패</th><th>피드백 상태</th></tr>
            </thead>
            <tbody>
              ${
                summary.students.length === 0
                  ? '<tr><td colspan="6" style="padding:14px;color:var(--muted)">아직 입장한 학생이 없습니다. 학생에게 코드 <b>' +
                    summary.classroom.classCode +
                    '</b>를 안내해 주세요.</td></tr>'
                  : summary.students
                      .map((s) => {
                        const eff = s.teacherConfirmedLevel ?? s.recommendedLevel;
                        const failCnt = s.mistakes.filter((m) => m.severity === 'failure').length;
                        const errCnt = s.mistakes.length;
                        return `<tr>
                          <td>${s.studentNumber}번</td>
                          <td><button class="link-btn" data-open-stu="${s.studentKey}">${s.studentName}</button></td>
                          <td><b>${eff}</b>${s.teacherConfirmedLevel ? ' (확정)' : ' (추천)'}</td>
                          <td>${s.observations.length}건</td>
                          <td style="color:${failCnt > 0 ? 'var(--danger)' : 'inherit'}">${errCnt}건${failCnt > 0 ? ` (실패 ${failCnt})` : ''}</td>
                          <td>${s.teacherFeedbackKo ? '피드백 전송됨' : '미작성'}</td>
                        </tr>`;
                      })
                      .join('')
              }
            </tbody>
          </table>
        </div>
      `
          : ''
      }
    `;
  }

  private buildStudentDetailHtml(classCode: string, studentKey: string, useCloud: boolean): string {
    const stu = useCloud
      ? this.cloudStudents.find((s) => s.studentKey === studentKey) ?? null
      : this.store.getStudentDetail(classCode, studentKey);
    const cls = useCloud
      ? this.cloudClasses.find((c) => c.classCode === classCode) ?? null
      : this.store.getClass(classCode);
    if (!stu || !cls) {
      return '<div class="notice warning">학생 기록을 찾을 수 없습니다.</div>';
    }
    const task = TASKS_BY_ID[cls.taskId];
    const effective = stu.teacherConfirmedLevel ?? stu.recommendedLevel;
    const levels: RubricLevel[] = ['3단계', '2단계', '1단계', '보류(미제출)'];

    return `
      <div class="inspector-row" style="justify-content:space-between">
        <button class="btn sm" id="btn-back-roster">← 학급 루브릭 목록으로</button>
        <div><b>${cls.className} (${cls.classCode})</b> · <b>${stu.studentNumber}번 ${stu.studentName}</b> 상세 평가</div>
      </div>

      <div class="card">
        <h3>루브릭 판정 및 과제 기준 (${cls.taskId} · ${task?.q ?? ''})</h3>
        <div>자동 추천 단계: <b>${stu.recommendedLevel}</b> · 현재 최종 단계: <b style="color:var(--primary)">${effective}</b></div>
        ${
          task
            ? `<div style="font-size:12px;color:var(--muted)">
                <div>③ 3단계: ${task.h}</div>
                <div>② 2단계: ${task.m}</div>
                <div>① 1단계 예: ${task.low}</div>
               </div>`
            : ''
        }
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        <div class="card">
          <h3>잘하고 있는 점 (자동 진단)</h3>
          ${
            stu.strengthsKo.length === 0
              ? '<div style="color:var(--muted)">아직 충분한 수행 활동이 기록되지 않았습니다.</div>'
              : stu.strengthsKo.map((t) => `<div class="notice">✓ ${t}</div>`).join('')
          }
        </div>
        <div class="card">
          <h3>보완이 필요한 점 (자동 진단)</h3>
          ${
            stu.improvementsKo.length === 0
              ? '<div class="notice">특별한 보완 항목이 감지되지 않았습니다.</div>'
              : stu.improvementsKo.map((t) => `<div class="notice warning">! ${t}</div>`).join('')
          }
        </div>
      </div>

      <div class="card">
        <h3>실험 실수 및 안전 실패 기록 (${stu.mistakes.length}건)</h3>
        ${
          stu.mistakes.length === 0
            ? '<div style="color:var(--muted)">기록된 실험 오류나 안전 실패가 없습니다.</div>'
            : stu.mistakes
                .map(
                  (m) => `<div class="notice ${m.severity === 'failure' ? 'blocked' : 'warning'}">
                    <div><b>[tick ${m.tick}] ${m.titleKo}</b></div>
                    <div>원인: ${m.whyFailedKo}</div>
                    <div>지도 포인트: ${m.howToFixKo}</div>
                  </div>`
                )
                .join('')
        }
      </div>

      <div class="card">
        <h3>학생 관찰 스냅샷 및 설명 (${stu.observations.length}건)</h3>
        ${
          stu.observations.length === 0
            ? '<div style="color:var(--muted)">제출된 관찰 기록 없음</div>'
            : stu.observations
                .map(
                  (o) => `<div class="obs-item">
                    <b>[${o.taskId} · tick ${o.tick}]</b> ${o.summary}
                    <div style="margin-top:4px">${o.note}</div>
                    ${o.classification ? `<small>분류: ${Object.entries(o.classification).map(([k, v]) => `${k}=${v}`).join(', ')}</small>` : ''}
                  </div>`
                )
                .join('')
        }
      </div>

      <div class="card">
        <h3>교사 최종 단계 확정 및 학생 맞춤 피드백 전송</h3>
        <div class="inspector-row">
          <label>확정 단계:
            <select id="fb-level" style="min-height:48px;padding:6px;border:1px solid var(--border);border-radius:10px">
              ${levels.map((lv) => `<option value="${lv}" ${effective === lv ? 'selected' : ''}>${lv}</option>`).join('')}
            </select>
          </label>
        </div>
        <textarea id="fb-text" rows="3" placeholder="학생에게 보여줄 칭찬과 보완 피드백을 적어 주세요." style="width:100%;border:1px solid var(--border);border-radius:10px;padding:8px">${stu.teacherFeedbackKo}</textarea>
        <div class="inspector-row">
          <button class="btn primary" id="btn-save-fb">최종 단계 확정 및 학생에게 피드백 전송</button>
        </div>
      </div>
    `;
  }

  private bindEvents(root: Element, useCloud: boolean): void {
    root.querySelector('#portal-tab-teacher')?.addEventListener('click', () => {
      this.activeTab = 'teacher';
      this.render(root);
    });
    root.querySelector('#portal-tab-student')?.addEventListener('click', () => {
      this.activeTab = 'student';
      this.render(root);
    });
    root.querySelector('#portal-close')?.addEventListener('click', () => this.close());

    // Local teacher login
    root.querySelector('#btn-tch-login')?.addEventListener('click', () => {
      const id = (root.querySelector('#tch-id') as HTMLInputElement).value;
      const name = (root.querySelector('#tch-name') as HTMLInputElement).value;
      try {
        const acc = this.store.loginTeacher(id, name);
        this.session = { role: 'teacher', teacherId: acc.teacherId, teacherName: acc.displayName };
        this.store.saveActiveSession(this.session);
        this.statusMessage = `${acc.displayName}으로 교사 권한 로그인되었습니다.`;
        this.callbacks.onSessionChanged(this.session);
        this.render(root);
      } catch (err) {
        this.statusMessage = err instanceof Error ? err.message : String(err);
        this.render(root);
      }
    });

    // Firebase Cloud Email teacher login
    root.querySelector('#btn-tch-email-login')?.addEventListener('click', async () => {
      const email = (root.querySelector('#tch-email') as HTMLInputElement).value;
      const pw = (root.querySelector('#tch-pw') as HTMLInputElement).value;
      const name = (root.querySelector('#tch-name') as HTMLInputElement).value;
      try {
        const u = await this.cloud.signInTeacherEmail(email, pw, name);
        this.session = { role: 'teacher', teacherId: u.email, teacherName: u.displayName };
        this.store.saveActiveSession(this.session);
        this.statusMessage = `${u.displayName}으로 Firebase 클라우드 교사 로그인되었습니다.`;
        this.callbacks.onSessionChanged(this.session);
        await this.refreshCloudClasses();
        this.render(root);
      } catch (err) {
        this.statusMessage = err instanceof Error ? err.message : String(err);
        this.render(root);
      }
    });

    // Firebase Cloud Google teacher login
    root.querySelector('#btn-tch-google-login')?.addEventListener('click', async () => {
      try {
        const u = await this.cloud.signInTeacherGoogle();
        this.session = { role: 'teacher', teacherId: u.email, teacherName: u.displayName };
        this.store.saveActiveSession(this.session);
        this.statusMessage = `${u.displayName}으로 Google 교사 로그인되었습니다.`;
        this.callbacks.onSessionChanged(this.session);
        await this.refreshCloudClasses();
        this.render(root);
      } catch (err) {
        this.statusMessage = err instanceof Error ? err.message : String(err);
        this.render(root);
      }
    });

    root.querySelector('#btn-logout')?.addEventListener('click', async () => {
      if (useCloud) await this.cloud.signOutUser();
      this.session = { role: 'guest' };
      this.selectedClassCode = null;
      this.selectedStudentKey = null;
      this.cloudClasses = [];
      this.cloudStudents = [];
      this.store.saveActiveSession(this.session);
      this.statusMessage = '로그아웃되었습니다.';
      this.callbacks.onSessionChanged(this.session);
      this.render(root);
    });

    root.querySelector('#btn-create-class')?.addEventListener('click', async () => {
      if (!this.session.teacherId) return;
      const name = (root.querySelector('#new-cls-name') as HTMLInputElement).value;
      const taskId = (root.querySelector('#new-cls-task') as HTMLSelectElement).value;
      const mode = (root.querySelector('#new-cls-mode') as HTMLSelectElement).value as LabMode;
      try {
        if (useCloud) {
          const cls = await this.cloud.createClass(name, taskId, mode);
          this.statusMessage = `클라우드 학급 '${cls.className}' 생성 완료! 학생 코드: ${cls.classCode}`;
          await this.refreshCloudClasses();
          this.selectCloudClass(cls.classCode);
        } else {
          const cls = this.store.createClass(this.session.teacherId, name, taskId, mode);
          this.selectedClassCode = cls.classCode;
          this.statusMessage = `학급 '${cls.className}' 생성 완료! 학생 코드: ${cls.classCode}`;
        }
        this.selectedStudentKey = null;
        this.render(root);
      } catch (err) {
        this.statusMessage = err instanceof Error ? err.message : String(err);
        this.render(root);
      }
    });

    root.querySelector('#btn-seed-demo')?.addEventListener('click', async () => {
      if (!this.session.teacherId) return;
      try {
        if (useCloud) {
          const cls = await this.cloud.seedDemoClassCloud();
          this.statusMessage = `클라우드 예시 학급(${cls.classCode})과 학생 데이터를 생성했습니다.`;
          await this.refreshCloudClasses();
          this.selectCloudClass(cls.classCode);
        } else {
          const cls = this.store.seedDemoClass(this.session.teacherId);
          this.selectedClassCode = cls.classCode;
          this.statusMessage = `예시 학급(${cls.classCode})과 4명의 학생 평가 데이터를 불러왔습니다.`;
        }
        this.selectedStudentKey = null;
        this.render(root);
      } catch (err) {
        this.statusMessage = err instanceof Error ? err.message : String(err);
        this.render(root);
      }
    });

    root.querySelectorAll('[data-select-cls]').forEach((b) => {
      b.addEventListener('click', () => {
        const code = b.getAttribute('data-select-cls')!;
        this.selectedStudentKey = null;
        if (useCloud) this.selectCloudClass(code);
        else this.selectedClassCode = code;
        this.render(root);
      });
    });

    root.querySelector('#btn-copy-code')?.addEventListener('click', (e) => {
      const code = (e.currentTarget as HTMLElement).getAttribute('data-code') ?? '';
      navigator.clipboard?.writeText(code).catch(() => {});
      this.statusMessage = `학급 코드 ${code}가 복사되었습니다.`;
      this.render(root);
    });

    root.querySelectorAll('[data-open-stu]').forEach((b) => {
      b.addEventListener('click', () => {
        this.selectedStudentKey = b.getAttribute('data-open-stu');
        this.render(root);
      });
    });

    root.querySelector('#btn-back-roster')?.addEventListener('click', () => {
      this.selectedStudentKey = null;
      this.render(root);
    });

    root.querySelector('#btn-save-fb')?.addEventListener('click', async () => {
      if (!this.selectedClassCode || !this.selectedStudentKey) return;
      const level = (root.querySelector('#fb-level') as HTMLSelectElement).value as RubricLevel;
      const text = (root.querySelector('#fb-text') as HTMLTextAreaElement).value;
      try {
        if (useCloud) {
          await this.cloud.saveTeacherFeedback(this.selectedClassCode, this.selectedStudentKey, level, text);
        } else {
          this.store.saveTeacherFeedback(this.selectedClassCode, this.selectedStudentKey, level, text);
        }
        this.statusMessage = `최종 단계(${level}) 및 맞춤 피드백을 저장해 학생 화면으로 전송했습니다.`;
        this.render(root);
      } catch (err) {
        this.statusMessage = err instanceof Error ? err.message : String(err);
        this.render(root);
      }
    });

    root.querySelector('#btn-stu-join')?.addEventListener('click', async () => {
      const code = (root.querySelector('#stu-code') as HTMLInputElement).value;
      const num = Number((root.querySelector('#stu-num') as HTMLInputElement).value);
      const name = (root.querySelector('#stu-name') as HTMLInputElement).value;
      try {
        if (useCloud) {
          const { classroom, student } = await this.cloud.joinClassAsStudent(code, num, name);
          this.session = {
            role: 'student',
            classCode: classroom.classCode,
            className: classroom.className,
            studentKey: student.studentKey,
            studentNumber: student.studentNumber,
            studentName: student.studentName
          };
          this.store.saveActiveSession(this.session);
          this.isOpen = false;
          this.callbacks.onSessionChanged(this.session, classroom.taskId, classroom.mode);
        } else {
          const { classroom, student } = this.store.joinClassAsStudent(code, num, name);
          this.session = {
            role: 'student',
            classCode: classroom.classCode,
            className: classroom.className,
            studentKey: student.studentKey,
            studentNumber: student.studentNumber,
            studentName: student.studentName
          };
          this.store.saveActiveSession(this.session);
          this.isOpen = false;
          this.callbacks.onSessionChanged(this.session, classroom.taskId, classroom.mode);
        }
      } catch (err) {
        this.statusMessage = err instanceof Error ? err.message : String(err);
        this.render(root);
      }
    });
  }
}
