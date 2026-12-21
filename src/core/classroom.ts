import { TASKS_BY_ID } from './catalog.ts';
import { createMistakeRecord, type MistakeRecord } from './diagnostics.ts';
import type { LabMode, RoomId } from './types.ts';

export type RubricLevel = '3단계' | '2단계' | '1단계' | '보류(미제출)';

export interface TeacherAccount {
  teacherId: string;
  displayName: string;
  createdAtIso: string;
}

export interface AssessmentClass {
  classCode: string;
  className: string;
  teacherId: string;
  taskId: string;
  roomId: RoomId;
  mode: LabMode;
  createdAtIso: string;
}

export interface StudentObservationBrief {
  id: string;
  tick: number;
  taskId: string;
  timestampIso: string;
  note: string;
  classification?: Record<string, string>;
  summary: string;
}

export interface StudentActionBrief {
  seq: number;
  tick: number;
  action: string;
  detail: string;
  timestampIso: string;
}

export interface StudentSessionRecord {
  studentKey: string;
  classCode: string;
  studentNumber: number;
  studentName: string;
  joinedAtIso: string;
  lastActiveIso: string;
  activeTaskId: string;
  recommendedLevel: RubricLevel;
  teacherConfirmedLevel: RubricLevel | null;
  strengthsKo: string[];
  improvementsKo: string[];
  teacherFeedbackKo: string;
  teacherFeedbackAtIso: string | null;
  observations: StudentObservationBrief[];
  mistakes: MistakeRecord[];
  actionLog: StudentActionBrief[];
}

export interface ClassroomDb {
  teachers: Record<string, TeacherAccount>;
  classes: Record<string, AssessmentClass>;
  studentsByClass: Record<string, Record<string, StudentSessionRecord>>;
}

export interface ActiveSessionContext {
  role: 'guest' | 'teacher' | 'student';
  teacherId?: string;
  teacherName?: string;
  classCode?: string;
  className?: string;
  studentKey?: string;
  studentNumber?: number;
  studentName?: string;
}

const DB_STORAGE_KEY = 'science-simulate-v2-classroom-db';
const SESSION_STORAGE_KEY = 'science-simulate-v2-active-session';

function createEmptyDb(): ClassroomDb {
  return { teachers: {}, classes: {}, studentsByClass: {} };
}

function generateClassCode(existing: Record<string, AssessmentClass>): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 40; attempt++) {
    let suffix = '';
    for (let i = 0; i < 4; i++) {
      suffix += chars[Math.floor(Math.random() * chars.length)];
    }
    const code = `SC-${suffix}`;
    if (!existing[code]) return code;
  }
  return `SC-${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

export function buildAutoCoaching(
  level: RubricLevel,
  observations: StudentObservationBrief[],
  mistakes: MistakeRecord[],
  actionCount: number
): { strengthsKo: string[]; improvementsKo: string[] } {
  const strengths: string[] = [];
  const improvements: string[] = [];

  if (actionCount >= 3) {
    strengths.push(`실험 도구를 능동적으로 조작하며 탐구를 수행했습니다 (총 ${actionCount}회 조작).`);
  }
  if (observations.length >= 2) {
    strengths.push(`복수의 실험 조건과 변화를 관찰 스냅샷(${observations.length}건)으로 체계적으로 남겼습니다.`);
  } else if (observations.length === 1) {
    strengths.push('관찰 결과를 스냅샷으로 기록했습니다.');
    improvements.push('비교 대조군 또는 조건 변화 전후를 2건 이상 기록하면 근거가 더 탄탄해집니다.');
  } else {
    improvements.push('아직 관찰 기록이 제출되지 않았습니다. 실험 후 관찰 노트를 작성해 저장하세요.');
  }

  const failures = mistakes.filter((m) => m.severity === 'failure');
  const errors = mistakes.filter((m) => m.severity === 'error');
  if (mistakes.length === 0 && actionCount > 0) {
    strengths.push('안전 수칙과 기구 사용 절차를 오류 없이 정확하게 지켰습니다.');
  }
  if (failures.length > 0) {
    improvements.push(
      `안전 규칙 위반(${failures.map((f) => f.titleKo).slice(0, 2).join(', ')})이 ${failures.length}회 기록되었습니다. 위험 원인을 다시 확인하고 안전 절차를 지켜 주세요.`
    );
  }
  if (errors.length > 0) {
    improvements.push(
      `실험 조작 오류(${errors.map((e) => e.titleKo).slice(0, 2).join(', ')})가 ${errors.length}회 있었습니다. 변인 통제와 도구 오염 방지에 유의하세요.`
    );
  }
  if (level === '3단계') {
    strengths.push('관찰 근거를 바탕으로 과학적 결론을 논리적으로 설명하여 루브릭 3단계 기준을 충족했습니다.');
  } else if (level === '1단계') {
    improvements.push('관찰한 색·수치 근거를 구체적으로 서술하고 대조군과 비교해 보세요.');
  }

  return { strengthsKo: strengths, improvementsKo: improvements };
}

export class ClassroomStore {
  private db: ClassroomDb;
  private useLocalStorage: boolean;
  private channel: BroadcastChannel | null = null;
  private listeners = new Set<() => void>();

  constructor(useLocalStorage = typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    this.useLocalStorage = useLocalStorage;
    this.db = this.loadDb();

    if (typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel('science-simulate-v2-classroom-sync');
      this.channel.onmessage = () => {
        this.db = this.loadDb();
        this.emitChange();
      };
    }
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emitChange(): void {
    this.listeners.forEach((fn) => fn());
  }

  private loadDb(): ClassroomDb {
    if (!this.useLocalStorage) return this.db ?? createEmptyDb();
    try {
      const raw = localStorage.getItem(DB_STORAGE_KEY);
      if (!raw) return createEmptyDb();
      const parsed = JSON.parse(raw) as ClassroomDb;
      if (parsed && parsed.teachers && parsed.classes && parsed.studentsByClass) return parsed;
    } catch {
      // ignore storage errors
    }
    return createEmptyDb();
  }

  private persist(): void {
    if (this.useLocalStorage) {
      try {
        localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(this.db));
      } catch {
        // ignore quota errors
      }
      this.channel?.postMessage({ type: 'sync', ts: Date.now() });
    }
    this.emitChange();
  }

  loadActiveSession(): ActiveSessionContext {
    if (!this.useLocalStorage) return { role: 'guest' };
    try {
      const raw = localStorage.getItem(SESSION_STORAGE_KEY);
      if (raw) return JSON.parse(raw) as ActiveSessionContext;
    } catch {
      // ignore
    }
    return { role: 'guest' };
  }

  saveActiveSession(ctx: ActiveSessionContext): void {
    if (!this.useLocalStorage) return;
    try {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(ctx));
    } catch {
      // ignore
    }
  }

  loginTeacher(teacherId: string, displayName?: string): TeacherAccount {
    const cleanId = teacherId.trim();
    if (!cleanId) throw new Error('교사 아이디를 입력해 주세요.');
    const existing = this.db.teachers[cleanId];
    if (existing) {
      if (displayName && displayName.trim()) {
        existing.displayName = displayName.trim();
        this.persist();
      }
      return structuredClone(existing);
    }
    const account: TeacherAccount = {
      teacherId: cleanId,
      displayName: displayName?.trim() || `${cleanId} 선생님`,
      createdAtIso: new Date().toISOString()
    };
    this.db.teachers[cleanId] = account;
    this.persist();
    return structuredClone(account);
  }

  createClass(
    teacherId: string,
    className: string,
    taskId: string,
    mode: LabMode = 'assessment',
    customCode?: string
  ): AssessmentClass {
    const cleanTeacher = teacherId.trim();
    if (!this.db.teachers[cleanTeacher]) {
      this.loginTeacher(cleanTeacher);
    }
    const task = TASKS_BY_ID[taskId];
    const roomId: RoomId = task?.roomId ?? 'A';
    const classCode = customCode ? customCode.trim().toUpperCase() : generateClassCode(this.db.classes);
    const cls: AssessmentClass = {
      classCode,
      className: className.trim() || '과학 수행평가 학급',
      teacherId: cleanTeacher,
      taskId: task?.id ?? '6-1-01',
      roomId,
      mode,
      createdAtIso: new Date().toISOString()
    };
    this.db.classes[classCode] = cls;
    if (!this.db.studentsByClass[classCode]) {
      this.db.studentsByClass[classCode] = {};
    }
    this.persist();
    return structuredClone(cls);
  }

  listTeacherClasses(teacherId: string): AssessmentClass[] {
    return Object.values(this.db.classes)
      .filter((c) => c.teacherId === teacherId.trim())
      .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
  }

  getClass(classCode: string): AssessmentClass | null {
    const code = classCode.trim().toUpperCase();
    return this.db.classes[code] ? structuredClone(this.db.classes[code]) : null;
  }

  joinClassAsStudent(
    classCode: string,
    studentNumber: number,
    studentName: string
  ): { classroom: AssessmentClass; student: StudentSessionRecord } {
    const code = classCode.trim().toUpperCase();
    const classroom = this.db.classes[code];
    if (!classroom) {
      throw new Error(`학급 코드(${code})를 찾을 수 없습니다. 선생님이 안내한 코드를 다시 확인하세요.`);
    }
    const num = Math.floor(studentNumber);
    const name = studentName.trim();
    if (!Number.isFinite(num) || num < 1 || num > 99) {
      throw new Error('학생 번호는 1~99 사이 숫자로 입력해 주세요.');
    }
    if (!name) {
      throw new Error('학생 이름을 입력해 주세요.');
    }

    const studentKey = `${code}::${num}::${name}`;
    if (!this.db.studentsByClass[code]) this.db.studentsByClass[code] = {};
    let rec = this.db.studentsByClass[code][studentKey];
    const now = new Date().toISOString();
    if (!rec) {
      rec = {
        studentKey,
        classCode: code,
        studentNumber: num,
        studentName: name,
        joinedAtIso: now,
        lastActiveIso: now,
        activeTaskId: classroom.taskId,
        recommendedLevel: '보류(미제출)',
        teacherConfirmedLevel: null,
        strengthsKo: [],
        improvementsKo: ['아직 관찰 기록이 제출되지 않았습니다. 실험을 수행하고 관찰 노트를 저장하세요.'],
        teacherFeedbackKo: '',
        teacherFeedbackAtIso: null,
        observations: [],
        mistakes: [],
        actionLog: []
      };
      this.db.studentsByClass[code][studentKey] = rec;
    } else {
      rec.lastActiveIso = now;
    }
    this.persist();
    return { classroom: structuredClone(classroom), student: structuredClone(rec) };
  }

  syncStudentProgress(
    classCode: string,
    studentKey: string,
    update: {
      activeTaskId: string;
      recommendedLevel: RubricLevel;
      observations: StudentObservationBrief[];
      mistakes: MistakeRecord[];
      actionLog: StudentActionBrief[];
    }
  ): StudentSessionRecord | null {
    const code = classCode.trim().toUpperCase();
    const rec = this.db.studentsByClass[code]?.[studentKey];
    if (!rec) return null;

    rec.lastActiveIso = new Date().toISOString();
    rec.activeTaskId = update.activeTaskId;
    rec.recommendedLevel = update.recommendedLevel;
    rec.observations = structuredClone(update.observations);
    rec.mistakes = structuredClone(update.mistakes);
    rec.actionLog = structuredClone(update.actionLog.slice(-60));
    const coaching = buildAutoCoaching(rec.recommendedLevel, rec.observations, rec.mistakes, rec.actionLog.length);
    rec.strengthsKo = coaching.strengthsKo;
    rec.improvementsKo = coaching.improvementsKo;
    this.persist();
    return structuredClone(rec);
  }

  saveTeacherFeedback(
    classCode: string,
    studentKey: string,
    confirmedLevel: RubricLevel | null,
    feedbackKo: string
  ): StudentSessionRecord | null {
    const code = classCode.trim().toUpperCase();
    const rec = this.db.studentsByClass[code]?.[studentKey];
    if (!rec) return null;
    rec.teacherConfirmedLevel = confirmedLevel;
    rec.teacherFeedbackKo = feedbackKo.trim();
    rec.teacherFeedbackAtIso = new Date().toISOString();
    this.persist();
    return structuredClone(rec);
  }

  getStudentDetail(classCode: string, studentKey: string): StudentSessionRecord | null {
    const code = classCode.trim().toUpperCase();
    const rec = this.db.studentsByClass[code]?.[studentKey];
    return rec ? structuredClone(rec) : null;
  }

  getClassRubricSummary(classCode: string): {
    classroom: AssessmentClass;
    counts: Record<RubricLevel, number>;
    students: StudentSessionRecord[];
  } | null {
    const code = classCode.trim().toUpperCase();
    const classroom = this.db.classes[code];
    if (!classroom) return null;
    const students = Object.values(this.db.studentsByClass[code] ?? {}).sort(
      (a, b) => a.studentNumber - b.studentNumber
    );
    const counts: Record<RubricLevel, number> = {
      '3단계': 0,
      '2단계': 0,
      '1단계': 0,
      '보류(미제출)': 0
    };
    for (const s of students) {
      const effective = s.teacherConfirmedLevel ?? s.recommendedLevel;
      counts[effective] += 1;
    }
    return { classroom: structuredClone(classroom), counts, students: structuredClone(students) };
  }

  /**
   * Seeds a realistic demo class ("6학년 1반 과학 수행평가", code DEMO61) with 4 sample students
   * spanning 3단계, 2단계, 1단계, and 보류(미제출) + real logged mistakes for immediate teacher review!
   */
  seedDemoClass(teacherId: string): AssessmentClass {
    const cls = this.createClass(teacherId, '6학년 1반 산·염기 수행평가 (예시)', '6-1-01', 'assessment', 'DEMO61');
    const code = cls.classCode;

    const s1 = this.joinClassAsStudent(code, 1, '김하늘').student;
    this.syncStudentProgress(code, s1.studentKey, {
      activeTaskId: '6-1-01',
      recommendedLevel: '3단계',
      observations: [
        {
          id: 'demo-obs-1',
          tick: 6,
          taskId: '6-1-01',
          timestampIso: new Date().toISOString(),
          note: '시료 A는 자주색 양배추 지시약을 넣었을 때 붉은 계열로 변해 산성이고, 시료 B는 청록 계열로 변해 염기성입니다. 물 대조군은 보라색을 유지했습니다.',
          classification: { '시료 A': '산성', '시료 B': '염기성' },
          summary: '시료 A(붉은 계열), 시료 B(청록 계열), 물(보라색)'
        },
        {
          id: 'demo-obs-2',
          tick: 3,
          taskId: '6-1-01',
          timestampIso: new Date().toISOString(),
          note: '지시약 투입 전에는 두 시료 모두 투명/연한 색으로 변화가 없음을 먼저 확인했습니다.',
          summary: '지시약 미투입 상태 확인'
        }
      ],
      mistakes: [],
      actionLog: [
        { seq: 1, tick: 1, action: 'apply_dropper', detail: '지시약 스포이트 → 관찰 컵 A (5방울)', timestampIso: new Date().toISOString() },
        { seq: 2, tick: 2, action: 'apply_dropper', detail: '지시약 스포이트 → 관찰 컵 B (5방울)', timestampIso: new Date().toISOString() },
        { seq: 3, tick: 3, action: 'apply_dropper', detail: '지시약 스포이트 → 물 대조군 (5방울)', timestampIso: new Date().toISOString() }
      ]
    });

    const s2 = this.joinClassAsStudent(code, 2, '박지민').student;
    this.syncStudentProgress(code, s2.studentKey, {
      activeTaskId: '6-1-01',
      recommendedLevel: '2단계',
      observations: [
        {
          id: 'demo-obs-3',
          tick: 5,
          taskId: '6-1-01',
          timestampIso: new Date().toISOString(),
          note: '색이 변하는 것을 보고 산성과 염기성으로 분류했습니다.',
          classification: { '시료 A': '산성', '시료 B': '염기성' },
          summary: '시료 A(붉은 계열), 시료 B(청록 계열)'
        }
      ],
      mistakes: [createMistakeRecord('ERROR_CONTAMINATION', 'A', '6-1-01', 3, 'dropper-1')],
      actionLog: [
        { seq: 1, tick: 2, action: 'dip_dropper', detail: '시료용 스포이트 1을 컵 A와 컵 B에 연속 사용 (오염 경고 발생)', timestampIso: new Date().toISOString() },
        { seq: 2, tick: 4, action: 'replace_dropper', detail: '새 스포이트로 교체 후 재실험', timestampIso: new Date().toISOString() }
      ]
    });

    const s3 = this.joinClassAsStudent(code, 3, '이서준').student;
    this.syncStudentProgress(code, s3.studentKey, {
      activeTaskId: '6-1-01',
      recommendedLevel: '1단계',
      observations: [
        {
          id: 'demo-obs-4',
          tick: 4,
          taskId: '6-1-01',
          timestampIso: new Date().toISOString(),
          note: 'A는 산성인 것 같습니다.',
          classification: { '시료 A': '산성', '시료 B': '미선택' },
          summary: '단일 시료만 기록'
        }
      ],
      mistakes: [createMistakeRecord('HAZARD_TOXIC_GAS_CHLORINE', 'A', '6-1-01', 2, 'cup-A')],
      actionLog: [
        { seq: 1, tick: 2, action: 'add_species', detail: '가상 염소계 표백제 + 산성 시료 혼합 → 유독가스 위험으로 즉시 실험 실패', timestampIso: new Date().toISOString() }
      ]
    });

    this.joinClassAsStudent(code, 4, '최유나');
    return cls;
  }
}
