import { NextRequest, NextResponse } from 'next/server';
import { JobPostStatus, UserStatus } from '@rpm/shared';
import {
  errorResponse,
  isHttpsRequest,
  readUsersFromRequest,
  signPayload,
  verifyPayload,
} from './server-auth';

export const ADMIN_OVERRIDES_COOKIE = 'rpm_admin_overrides';

export interface ServerlessAdminProfile {
  id: string;
  email: string;
  name: string;
  role: 'SUPER_ADMIN';
}

export interface AdminLogItem {
  id: string;
  action: string;
  targetType: string;
  targetId: string | null;
  reason: string | null;
  createdAt: string;
  adminUser: { name: string; email: string };
}

export interface AdminOverridesState {
  userStatuses: Record<string, UserStatus>;
  jobStatuses: Record<string, JobPostStatus>;
  violationStatuses: Record<string, { status: string; adminDecision?: string }>;
  reviewHidden: Record<string, boolean>;
  settingValues: Record<string, { value: Record<string, unknown>; description?: string | null }>;
  logs: AdminLogItem[];
}

export function getSeedAdminCredentials() {
  return {
    id: 'admin-super-001',
    email: (process.env.SEED_ADMIN_EMAIL || 'admin@rpm.local').trim().toLowerCase(),
    password: process.env.SEED_ADMIN_PASSWORD || 'Admin1234!',
    name: '공수래 슈퍼관리자',
    role: 'SUPER_ADMIN' as const,
  };
}

export function issueAdminToken(admin: ServerlessAdminProfile): string {
  return signPayload(
    {
      type: 'admin_access',
      sub: admin.id,
      email: admin.email,
      name: admin.name,
      role: admin.role,
    },
    60 * 60 * 8, // 8h
  );
}

export function getAuthenticatedAdmin(req: NextRequest): ServerlessAdminProfile | null {
  const authHeader = req.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const payload = verifyPayload<{
    type: string;
    sub: string;
    email: string;
    name: string;
    role: 'SUPER_ADMIN';
  }>(token);
  if (!payload || payload.type !== 'admin_access') return null;

  return {
    id: payload.sub,
    email: payload.email,
    name: payload.name,
    role: payload.role,
  };
}

export function requireAdmin(req: NextRequest): ServerlessAdminProfile | NextResponse {
  const admin = getAuthenticatedAdmin(req);
  if (!admin) {
    return errorResponse('ADMIN_UNAUTHORIZED', '관리자 인증이 필요합니다.', 401);
  }
  return admin;
}

export function readAdminOverrides(req: NextRequest): AdminOverridesState {
  const empty: AdminOverridesState = {
    userStatuses: {},
    jobStatuses: {},
    violationStatuses: {},
    reviewHidden: {},
    settingValues: {},
    logs: [],
  };
  const raw = req.cookies.get(ADMIN_OVERRIDES_COOKIE)?.value;
  if (!raw) return empty;
  const verified = verifyPayload<Partial<AdminOverridesState>>(raw);
  if (!verified) return empty;
  return {
    userStatuses: verified.userStatuses ?? {},
    jobStatuses: verified.jobStatuses ?? {},
    violationStatuses: verified.violationStatuses ?? {},
    reviewHidden: verified.reviewHidden ?? {},
    settingValues: verified.settingValues ?? {},
    logs: Array.isArray(verified.logs) ? verified.logs : [],
  };
}

export function writeAdminOverrides(
  res: NextResponse,
  state: AdminOverridesState,
  req?: NextRequest,
): void {
  const compact: AdminOverridesState = {
    ...state,
    logs: state.logs.slice(0, 10),
  };
  const signed = signPayload(compact as unknown as Record<string, unknown>, 60 * 60 * 24 * 7);
  res.cookies.set(ADMIN_OVERRIDES_COOKIE, signed, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttpsRequest(req),
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });
}

export function appendAdminLog(
  state: AdminOverridesState,
  admin: ServerlessAdminProfile,
  entry: { action: string; targetType: string; targetId?: string | null; reason?: string | null },
): AdminOverridesState {
  const newLog: AdminLogItem = {
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    action: entry.action,
    targetType: entry.targetType,
    targetId: entry.targetId ?? null,
    reason: entry.reason ?? null,
    createdAt: new Date().toISOString(),
    adminUser: { name: admin.name, email: admin.email },
  };
  return {
    ...state,
    logs: [newLog, ...state.logs].slice(0, 10),
  };
}

const DEMO_JOBS = [
  {
    id: 'demo-job-001',
    title: '강남역 브런치 카페 주말 홀서빙',
    status: JobPostStatus.OPEN,
    wageAmount: 130000,
    workDate: '2026-12-20T00:00:00.000Z',
    employer: { name: '김사장 (데모)', phoneNumber: '01012345678' },
    category: { name: '식당/카페' },
  },
  {
    id: 'demo-job-002',
    title: '서초동 오피스 빌딩 오후 정리/청소',
    status: JobPostStatus.OPEN,
    wageAmount: 15000,
    workDate: '2026-12-20T00:00:00.000Z',
    employer: { name: '김사장 (데모)', phoneNumber: '01012345678' },
    category: { name: '청소/정리' },
  },
  {
    id: 'demo-job-003',
    title: '역삼역 물류센터 단기 분류·포장',
    status: JobPostStatus.OPEN,
    wageAmount: 150000,
    workDate: '2026-12-21T00:00:00.000Z',
    employer: { name: '김사장 (데모)', phoneNumber: '01012345678' },
    category: { name: '물류/운반' },
  },
  {
    id: 'demo-job-004',
    title: '잠실 복합몰 팝업스토어 행사 진행',
    status: JobPostStatus.OPEN,
    wageAmount: 140000,
    workDate: '2026-12-22T00:00:00.000Z',
    employer: { name: '김사장 (데모)', phoneNumber: '01012345678' },
    category: { name: '행사/진행' },
  },
];

const DEMO_CONTRACTS = [
  {
    id: 'demo-contract-001',
    contractNumber: 'RPM-2026-0001',
    status: 'SIGNED',
    currentVersion: 1,
    jobPost: { title: '강남역 브런치 카페 주말 홀서빙' },
    employer: { name: '김사장 (데모)' },
    worker: { name: '이구직 (데모)' },
    workDate: '2026-12-20',
    wageAmount: 130000,
    clauses: [
      '1. 근로장소: 서울특별시 강남구 테헤란로 152',
      '2. 근로시간: 09:00 ~ 18:00 (휴게 60분)',
      '3. 임금: 일급 130,000원 (당일 계좌이체)',
    ],
  },
];

const DEMO_VIOLATIONS = [
  {
    id: 'demo-violation-001',
    violationType: 'NO_SHOW',
    description: '사전 연락 없이 근무 시작 시간 미출근 신고 접수',
    status: 'OPEN',
    explanation: null as string | null,
    reporter: { name: '김사장 (데모)' },
    target: { id: 'demo-worker-001', name: '이구직 (데모)', status: UserStatus.ACTIVE },
  },
];

const DEMO_DISPUTES = [
  {
    id: 'demo-dispute-001',
    category: 'WAGE_SETTLEMENT',
    status: 'OPEN',
    summary: '야간 연장 수당 정산 금액 확인 요청',
    createdAt: '2026-12-13T09:30:00.000Z',
  },
];

const DEMO_REVIEWS = [
  {
    id: 'demo-review-001',
    rating: 5,
    comment: '시간 약속을 잘 지키고 성실하게 근무해 주셨습니다.',
    isHidden: false,
    author: { name: '김사장 (데모)' },
    target: { name: '이구직 (데모)' },
  },
  {
    id: 'demo-review-002',
    rating: 5,
    comment: '현장 안내가 친절하고 정산이 정확했습니다.',
    isHidden: false,
    author: { name: '이구직 (데모)' },
    target: { name: '김사장 (데모)' },
  },
];

const DEFAULT_SETTINGS = [
  {
    id: 'setting-minimum-wage-2026',
    key: 'minimum_wage_2026',
    value: {
      year: 2026,
      hourlyWageKrw: 10320,
      effectiveFrom: '2026-01-01',
      enforcementMode: 'BLOCK',
    } as Record<string, unknown>,
    description: '2026년 대한민국 법정 최저임금 기준 (관리자 연도별 관리)',
  },
  {
    id: 'setting-contract-daily-labor',
    key: 'contract_template_daily_labor',
    value: {
      templateCode: 'DAILY_LABOR_V1',
      title: '표준 일용근로계약서',
      version: '1.0',
      clauses: [
        '1. 근로장소 및 업무내용: 계약서 명시 내용에 따름',
        '2. 근로일 및 근로시간(휴게시간 포함): 계약서 명시 내용에 따름',
        '3. 임금 및 지급방법: 법정 최저임금 이상을 약정 지급일에 직접 지급',
        '4. 안전보건 및 산재예방: 구인자는 작업장 안전수칙을 안내하고 근로자는 이를 준수',
        '5. 계약 변경 및 해지: 체결 후 조건 변경은 양측 합의 및 변경계약으로 처리',
      ],
    } as Record<string, unknown>,
    description: '표준 일용근로계약서 기본 템플릿',
  },
  {
    id: 'setting-contract-service-outsourcing',
    key: 'contract_template_service_outsourcing',
    value: {
      templateCode: 'SERVICE_OUTSOURCING_V1',
      title: '표준 단기 업무위탁계약서',
      version: '1.0',
      clauses: [
        '1. 위탁 업무 범위 및 수행 장소: 계약서 명시 내용에 따름',
        '2. 수행 기간 및 완료 기준: 약정 일시 내 업무 완료 확인 기준',
        '3. 보수 및 정산 방식: 건별 또는 일별 약정 금액을 완료 확인 후 지급',
        '4. 비밀유지 및 손해배상: 업무상 알게 된 정보 보호 및 고의·중과실 책임',
        '5. 분쟁 해결: 상호 협의를 우선하며 미해결 시 플랫폼 분쟁조정 절차 활용',
      ],
    } as Record<string, unknown>,
    description: '표준 단기 업무위탁계약서 기본 템플릿',
  },
];

export function getAdminUsers(req: NextRequest, overrides: AdminOverridesState, query?: string) {
  const users = readUsersFromRequest(req).map((u) => ({
    id: u.id,
    name: u.name,
    phoneNumber: u.phoneNumber,
    status: overrides.userStatuses[u.id] ?? (u.status as UserStatus),
    isVerified: u.isVerified,
    roles: u.roles.map((r) => ({ role: r })),
    createdAt: u.createdAt,
  }));

  if (!query) return users;
  const q = query.trim().toLowerCase();
  return users.filter(
    (u) => u.name.toLowerCase().includes(q) || u.phoneNumber.toLowerCase().includes(q),
  );
}

export function getAdminJobs(overrides: AdminOverridesState) {
  return DEMO_JOBS.map((j) => ({
    ...j,
    status: overrides.jobStatuses[j.id] ?? j.status,
  }));
}

export function getAdminContracts() {
  return DEMO_CONTRACTS;
}

export function getAdminViolations(overrides: AdminOverridesState) {
  const violations = DEMO_VIOLATIONS.map((v) => {
    const ov = overrides.violationStatuses[v.id];
    const targetStatus = overrides.userStatuses[v.target.id] ?? v.target.status;
    return {
      ...v,
      status: ov?.status ?? v.status,
      target: { name: v.target.name, status: targetStatus },
    };
  });
  return { violations, disputes: DEMO_DISPUTES };
}

export function getAdminReviews(overrides: AdminOverridesState) {
  return DEMO_REVIEWS.map((r) => ({
    ...r,
    isHidden: overrides.reviewHidden[r.id] ?? r.isHidden,
  }));
}

export function getAdminSettings(overrides: AdminOverridesState) {
  return DEFAULT_SETTINGS.map((s) => {
    const ov = overrides.settingValues[s.key];
    return ov
      ? { ...s, value: ov.value, description: ov.description ?? s.description }
      : s;
  });
}

export function getAdminDashboard(req: NextRequest, overrides: AdminOverridesState) {
  const users = getAdminUsers(req, overrides);
  const jobs = getAdminJobs(overrides);
  const { violations, disputes } = getAdminViolations(overrides);

  return {
    totalUsers: users.length,
    workerCount: users.filter((u) => u.roles.some((r) => r.role === 'WORKER')).length,
    employerCount: users.filter((u) => u.roles.some((r) => r.role === 'EMPLOYER')).length,
    openJobs: jobs.filter((j) => j.status === JobPostStatus.OPEN).length,
    signedContracts: DEMO_CONTRACTS.length,
    completedWorks: 1,
    openViolations: violations.filter((v) => v.status !== 'RESOLVED').length,
    openDisputes: disputes.filter((d) => d.status !== 'RESOLVED').length,
    recentLogs: overrides.logs,
  };
}
