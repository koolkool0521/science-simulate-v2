import { type FirebaseApp, getApps, initializeApp } from 'firebase/app';
import {
  type Auth,
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  signInAnonymously,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile
} from 'firebase/auth';
import {
  collection,
  doc,
  type Firestore,
  getDoc,
  getDocs,
  getFirestore,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where
} from 'firebase/firestore';
import { TASKS_BY_ID } from './catalog.ts';
import {
  type AssessmentClass,
  buildAutoCoaching,
  type RubricLevel,
  type StudentActionBrief,
  type StudentObservationBrief,
  type StudentSessionRecord
} from './classroom.ts';
import { createMistakeRecord, type MistakeRecord } from './diagnostics.ts';
import type { LabMode, RoomId } from './types.ts';

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

function readEnvConfig(): FirebaseWebConfig | null {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  if (!env) return null;
  const apiKey = env.VITE_FIREBASE_API_KEY?.trim();
  const projectId = env.VITE_FIREBASE_PROJECT_ID?.trim();
  if (!apiKey || !projectId) return null;
  return {
    apiKey,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || `${projectId}.firebaseapp.com`,
    projectId,
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || `${projectId}.firebasestorage.app`,
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || '',
    appId: env.VITE_FIREBASE_APP_ID?.trim() || ''
  };
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;

export function isFirebaseConfigured(): boolean {
  return readEnvConfig() !== null;
}

export function getFirebaseServices(): { app: FirebaseApp; auth: Auth; db: Firestore } | null {
  const cfg = readEnvConfig();
  if (!cfg) return null;
  if (!cachedApp) {
    cachedApp = getApps().length > 0 ? getApps()[0] : initializeApp(cfg);
    cachedAuth = getAuth(cachedApp);
    cachedDb = getFirestore(cachedApp);
  }
  return { app: cachedApp, auth: cachedAuth!, db: cachedDb! };
}

function makeCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 4; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return `SC-${out}`;
}

export interface CloudTeacherUser {
  uid: string;
  email: string;
  displayName: string;
}

export class FirebaseClassroomAdapter {
  private unsubClassStudents: (() => void) | null = null;
  private unsubMyStudent: (() => void) | null = null;

  isAvailable(): boolean {
    return isFirebaseConfigured();
  }

  async signInTeacherGoogle(): Promise<CloudTeacherUser> {
    const svc = getFirebaseServices();
    if (!svc) throw new Error('Firebase 환경 변수가 설정되지 않았습니다.');
    const provider = new GoogleAuthProvider();
    const res = await signInWithPopup(svc.auth, provider);
    return {
      uid: res.user.uid,
      email: res.user.email ?? res.user.uid,
      displayName: res.user.displayName ?? res.user.email ?? '교사'
    };
  }

  async signInTeacherEmail(email: string, password: string, displayName?: string): Promise<CloudTeacherUser> {
    const svc = getFirebaseServices();
    if (!svc) throw new Error('Firebase 환경 변수가 설정되지 않았습니다.');
    const cleanEmail = email.trim();
    if (!cleanEmail || password.length < 6) {
      throw new Error('이메일과 6자 이상의 비밀번호를 입력해 주세요.');
    }
    try {
      const res = await signInWithEmailAndPassword(svc.auth, cleanEmail, password);
      return {
        uid: res.user.uid,
        email: res.user.email ?? cleanEmail,
        displayName: res.user.displayName ?? displayName?.trim() ?? cleanEmail.split('@')[0]
      };
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/user-not-found' || code === 'auth/invalid-credential') {
        const created = await createUserWithEmailAndPassword(svc.auth, cleanEmail, password);
        const name = displayName?.trim() || `${cleanEmail.split('@')[0]} 선생님`;
        await updateProfile(created.user, { displayName: name });
        return { uid: created.user.uid, email: cleanEmail, displayName: name };
      }
      throw err;
    }
  }

  async signOutUser(): Promise<void> {
    this.stopSubscriptions();
    const svc = getFirebaseServices();
    if (svc) await signOut(svc.auth);
  }

  stopSubscriptions(): void {
    this.unsubClassStudents?.();
    this.unsubClassStudents = null;
    this.unsubMyStudent?.();
    this.unsubMyStudent = null;
  }

  async createClass(
    className: string,
    taskId: string,
    mode: LabMode,
    customCode?: string
  ): Promise<AssessmentClass> {
    const svc = getFirebaseServices();
    if (!svc || !svc.auth.currentUser || svc.auth.currentUser.isAnonymous) {
      throw new Error('교사 계정으로 먼저 로그인해 주세요.');
    }
    const user = svc.auth.currentUser;
    const task = TASKS_BY_ID[taskId];
    const roomId: RoomId = task?.roomId ?? 'A';
    const classCode = (customCode ? customCode.trim() : makeCode()).toUpperCase();
    const now = new Date().toISOString();

    const docData = {
      classCode,
      className: className.trim() || '과학 수행평가 학급',
      teacherUid: user.uid,
      teacherId: user.email ?? user.uid,
      teacherName: user.displayName ?? user.email ?? '선생님',
      taskId: task?.id ?? '6-1-01',
      roomId,
      mode,
      createdAtIso: now
    };
    await setDoc(doc(svc.db, 'classes', classCode), docData);
    return {
      classCode,
      className: docData.className,
      teacherId: docData.teacherId,
      taskId: docData.taskId,
      roomId: docData.roomId,
      mode: docData.mode,
      createdAtIso: now
    };
  }

  async listTeacherClasses(): Promise<AssessmentClass[]> {
    const svc = getFirebaseServices();
    if (!svc || !svc.auth.currentUser || svc.auth.currentUser.isAnonymous) return [];
    const q = query(collection(svc.db, 'classes'), where('teacherUid', '==', svc.auth.currentUser.uid));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const x = d.data();
        return {
          classCode: String(x.classCode),
          className: String(x.className),
          teacherId: String(x.teacherId),
          taskId: String(x.taskId),
          roomId: x.roomId as RoomId,
          mode: x.mode as LabMode,
          createdAtIso: String(x.createdAtIso)
        };
      })
      .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
  }

  subscribeClassStudents(classCode: string, onUpdate: (students: StudentSessionRecord[]) => void): void {
    this.unsubClassStudents?.();
    const svc = getFirebaseServices();
    if (!svc) return;
    const code = classCode.trim().toUpperCase();
    this.unsubClassStudents = onSnapshot(collection(svc.db, 'classes', code, 'students'), (snap) => {
      const list = snap.docs
        .map((d) => d.data() as StudentSessionRecord)
        .sort((a, b) => a.studentNumber - b.studentNumber);
      onUpdate(list);
    });
  }

  async joinClassAsStudent(
    classCode: string,
    studentNumber: number,
    studentName: string
  ): Promise<{ classroom: AssessmentClass; student: StudentSessionRecord; uid: string }> {
    const svc = getFirebaseServices();
    if (!svc) throw new Error('Firebase 환경 변수가 설정되지 않았습니다.');
    const code = classCode.trim().toUpperCase();
    const num = Math.floor(studentNumber);
    const name = studentName.trim();
    if (!Number.isFinite(num) || num < 1 || num > 99) throw new Error('번호는 1~99 사이 숫자여야 합니다.');
    if (!name) throw new Error('이름을 입력해 주세요.');

    // Sign in student silently via Anonymous Auth so Firestore rules isolate their document by request.auth.uid!
    if (!svc.auth.currentUser) {
      await signInAnonymously(svc.auth);
    }
    const uid = svc.auth.currentUser!.uid;

    const clsSnap = await getDoc(doc(svc.db, 'classes', code));
    if (!clsSnap.exists()) {
      throw new Error(`학급 코드(${code})를 찾을 수 없습니다.`);
    }
    const clsData = clsSnap.data();
    const classroom: AssessmentClass = {
      classCode: String(clsData.classCode),
      className: String(clsData.className),
      teacherId: String(clsData.teacherId),
      taskId: String(clsData.taskId),
      roomId: clsData.roomId as RoomId,
      mode: clsData.mode as LabMode,
      createdAtIso: String(clsData.createdAtIso)
    };

    const stuRef = doc(svc.db, 'classes', code, 'students', uid);
    const existing = await getDoc(stuRef);
    const now = new Date().toISOString();
    if (existing.exists()) {
      const stu = existing.data() as StudentSessionRecord;
      return { classroom, student: stu, uid };
    }

    const newRecord: StudentSessionRecord & { studentUid: string } = {
      studentUid: uid,
      studentKey: uid,
      classCode: code,
      studentNumber: num,
      studentName: name,
      joinedAtIso: now,
      lastActiveIso: now,
      activeTaskId: classroom.taskId,
      recommendedLevel: '보류(미제출)',
      teacherConfirmedLevel: null,
      strengthsKo: [],
      improvementsKo: ['아직 관찰 기록이 제출되지 않았습니다. 실험 후 관찰 노트를 저장하세요.'],
      teacherFeedbackKo: '',
      teacherFeedbackAtIso: null,
      observations: [],
      mistakes: [],
      actionLog: []
    };
    await setDoc(stuRef, newRecord);
    return { classroom, student: newRecord, uid };
  }

  subscribeMyStudentRecord(
    classCode: string,
    studentUid: string,
    onUpdate: (student: StudentSessionRecord | null) => void
  ): void {
    this.unsubMyStudent?.();
    const svc = getFirebaseServices();
    if (!svc) return;
    const code = classCode.trim().toUpperCase();
    this.unsubMyStudent = onSnapshot(doc(svc.db, 'classes', code, 'students', studentUid), (snap) => {
      onUpdate(snap.exists() ? (snap.data() as StudentSessionRecord) : null);
    });
  }

  async syncStudentProgress(
    classCode: string,
    studentUid: string,
    update: {
      activeTaskId: string;
      recommendedLevel: RubricLevel;
      observations: StudentObservationBrief[];
      mistakes: MistakeRecord[];
      actionLog: StudentActionBrief[];
    }
  ): Promise<void> {
    const svc = getFirebaseServices();
    if (!svc || !svc.auth.currentUser) return;
    const code = classCode.trim().toUpperCase();
    const coaching = buildAutoCoaching(
      update.recommendedLevel,
      update.observations,
      update.mistakes,
      update.actionLog.length
    );
    await updateDoc(doc(svc.db, 'classes', code, 'students', studentUid), {
      lastActiveIso: new Date().toISOString(),
      activeTaskId: update.activeTaskId,
      recommendedLevel: update.recommendedLevel,
      strengthsKo: coaching.strengthsKo.slice(0, 20),
      improvementsKo: coaching.improvementsKo.slice(0, 20),
      observations: update.observations.slice(0, 50),
      mistakes: update.mistakes.slice(0, 50),
      actionLog: update.actionLog.slice(-60)
    });
  }

  async saveTeacherFeedback(
    classCode: string,
    studentUid: string,
    confirmedLevel: RubricLevel | null,
    feedbackKo: string
  ): Promise<void> {
    const svc = getFirebaseServices();
    if (!svc || !svc.auth.currentUser || svc.auth.currentUser.isAnonymous) return;
    const code = classCode.trim().toUpperCase();
    await updateDoc(doc(svc.db, 'classes', code, 'students', studentUid), {
      teacherConfirmedLevel: confirmedLevel,
      teacherFeedbackKo: feedbackKo.trim().slice(0, 2000),
      teacherFeedbackAtIso: new Date().toISOString()
    });
  }

  async seedDemoClassCloud(): Promise<AssessmentClass> {
    const svc = getFirebaseServices();
    if (!svc || !svc.auth.currentUser || svc.auth.currentUser.isAnonymous) {
      throw new Error('교사 계정으로 로그인한 뒤 예시 학급을 생성할 수 있습니다.');
    }
    const cls = await this.createClass('6학년 1반 산·염기 수행평가 (클라우드 예시)', '6-1-01', 'assessment', 'DEMO61');
    const now = new Date().toISOString();
    const demos: Array<StudentSessionRecord & { studentUid: string }> = [
      {
        studentUid: 'demo_01',
        studentKey: 'demo_01',
        classCode: cls.classCode,
        studentNumber: 1,
        studentName: '김하늘',
        joinedAtIso: now,
        lastActiveIso: now,
        activeTaskId: '6-1-01',
        recommendedLevel: '3단계',
        teacherConfirmedLevel: null,
        strengthsKo: ['두 시료의 색 변화와 물 대조군을 모두 관찰해 논리적으로 판정했습니다.'],
        improvementsKo: [],
        teacherFeedbackKo: '',
        teacherFeedbackAtIso: null,
        observations: [
          {
            id: 'd-obs-1',
            tick: 5,
            taskId: '6-1-01',
            timestampIso: now,
            note: '시료 A는 붉은 계열(산성), 시료 B는 청록 계열(염기성), 물은 보라색이었습니다.',
            classification: { '시료 A': '산성', '시료 B': '염기성' },
            summary: '시료 A(붉은 계열), 시료 B(청록 계열)'
          }
        ],
        mistakes: [],
        actionLog: [{ seq: 1, tick: 2, action: 'apply_dropper', detail: '전용 스포이트로 지시약 적용', timestampIso: now }]
      },
      {
        studentUid: 'demo_02',
        studentKey: 'demo_02',
        classCode: cls.classCode,
        studentNumber: 2,
        studentName: '박지민',
        joinedAtIso: now,
        lastActiveIso: now,
        activeTaskId: '6-1-01',
        recommendedLevel: '2단계',
        teacherConfirmedLevel: null,
        strengthsKo: ['두 시료의 색 변화를 기록하고 분류를 마쳤습니다.'],
        improvementsKo: ['스포이트 교차 오염 오류가 1회 있었습니다.'],
        teacherFeedbackKo: '',
        teacherFeedbackAtIso: null,
        observations: [
          { id: 'd-obs-2', tick: 4, taskId: '6-1-01', timestampIso: now, note: '색 변화를 보고 분류했습니다.', summary: '두 시료 분류 완료' }
        ],
        mistakes: [createMistakeRecord('ERROR_CONTAMINATION', 'A', '6-1-01', 2, 'dropper-1')],
        actionLog: []
      },
      {
        studentUid: 'demo_03',
        studentKey: 'demo_03',
        classCode: cls.classCode,
        studentNumber: 3,
        studentName: '이서준',
        joinedAtIso: now,
        lastActiveIso: now,
        activeTaskId: '6-1-01',
        recommendedLevel: '1단계',
        teacherConfirmedLevel: null,
        strengthsKo: [],
        improvementsKo: ['유독가스 안전 실패가 1회 기록되었습니다. 안전 수칙 지도가 필요합니다.'],
        teacherFeedbackKo: '',
        teacherFeedbackAtIso: null,
        observations: [
          { id: 'd-obs-3', tick: 3, taskId: '6-1-01', timestampIso: now, note: 'A만 확인했습니다.', summary: '단일 시료' }
        ],
        mistakes: [createMistakeRecord('HAZARD_TOXIC_GAS_CHLORINE', 'A', '6-1-01', 2, 'cup-A')],
        actionLog: []
      }
    ];
    for (const d of demos) {
      await setDoc(doc(svc.db, 'classes', cls.classCode, 'students', d.studentUid), d);
    }
    return cls;
  }
}
