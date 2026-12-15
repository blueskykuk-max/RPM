'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ApplicationStatus,
  ContractStatus,
  JobPostStatus,
  PaymentStatus,
  UserRole,
  WageType,
  WorkRecordStatus,
} from '@rpm/shared';
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  FileSignature,
  MapPin,
  ShieldCheck,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { MobileShell } from '@/components/layout/MobileShell';
import { useAuth } from '@/contexts/AuthContext';
import { apiRequest } from '@/lib/api-client';

interface PreviewJob {
  id: string;
  title: string;
  workDate: string;
  startTime: string;
  endTime: string;
  wageType: WageType;
  wageAmount: number;
  category: { name: string };
  location: { address: string };
  distanceKm: number;
  mealProvided: boolean;
}

interface EmployerJobSummary {
  id: string;
  title: string;
  status: JobPostStatus;
  recruitCount: number;
  _count: { applications: number; selections: number };
}

interface WorkerAppSummary {
  id: string;
  status: ApplicationStatus;
  contract?: { id: string; status: ContractStatus } | null;
  jobPost: { id: string; title: string; workDate: string };
}

interface ContractSummary {
  id: string;
  status: ContractStatus;
  employer: { id: string; name: string };
  worker: { id: string; name: string };
  jobPost: { id: string; title: string };
}

interface WorkRecordSummary {
  id: string;
  status: WorkRecordStatus;
  employerConfirmed?: boolean;
  workerConfirmed?: boolean;
  workDate: string;
  contract?: { jobPost?: { title?: string } };
  jobPost?: { title?: string };
}

interface PaymentSummary {
  id: string;
  payerId: string;
  payeeId: string;
  amount: number;
  status: PaymentStatus;
  contract?: { jobPost?: { title?: string } };
}

interface TodoItem {
  id: string;
  badge: string;
  title: string;
  subtitle: string;
  href: string;
  tone: 'blue' | 'emerald' | 'amber' | 'rose';
}

const WAGE_LABELS: Record<WageType, string> = {
  HOURLY: '시급',
  DAILY: '일급',
  PER_TASK: '건별',
};

const TONE_BADGE_CLASS: Record<TodoItem['tone'], string> = {
  blue: 'bg-blue-500/20 text-blue-200 border-blue-400/30',
  emerald: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/30',
  amber: 'bg-amber-500/20 text-amber-200 border-amber-400/30',
  rose: 'bg-rose-500/20 text-rose-200 border-rose-400/30',
};

export default function HomePage() {
  const { user, activeRole } = useAuth();
  const [nearbyJobs, setNearbyJobs] = useState<PreviewJob[]>([]);
  const [todos, setTodos] = useState<TodoItem[]>([]);
  const [loadingTodos, setLoadingTodos] = useState(false);

  useEffect(() => {
    apiRequest<{ items: PreviewJob[] }>(
      '/jobs/nearby?latitude=37.4979&longitude=127.0276&radius=15&size=4',
      { method: 'GET', auth: 'none' },
    )
      .then((res) => setNearbyJobs(res.items))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!user) {
      setTodos([]);
      setLoadingTodos(false);
      return;
    }

    let cancelled = false;
    setLoadingTodos(true);

    const isEmployer = activeRole === UserRole.EMPLOYER;

    Promise.all([
      apiRequest<ContractSummary[]>('/contracts', { method: 'GET', auth: 'user' }).catch(() => []),
      apiRequest<WorkRecordSummary[]>('/work-records/me', { method: 'GET', auth: 'user' }).catch(() => []),
      apiRequest<PaymentSummary[]>('/payments/me', { method: 'GET', auth: 'user' }).catch(() => []),
      isEmployer
        ? apiRequest<EmployerJobSummary[]>('/jobs/mine', { method: 'GET', auth: 'user' }).catch(() => [])
        : Promise.resolve<EmployerJobSummary[]>([]),
      !isEmployer
        ? apiRequest<WorkerAppSummary[]>('/applications/me', { method: 'GET', auth: 'user' }).catch(() => [])
        : Promise.resolve<WorkerAppSummary[]>([]),
    ])
      .then(([contracts, workRecords, payments, myJobs, myApps]) => {
        if (cancelled) return;
        const next: TodoItem[] = [];

        if (isEmployer) {
          // 1. 지원자 선정이 필요한 모집중 공고
          for (const job of myJobs) {
            if (
              job.status === JobPostStatus.OPEN &&
              job._count.applications > 0 &&
              job._count.selections < job.recruitCount
            ) {
              next.push({
                id: `emp-select-${job.id}`,
                badge: '지원자 선정',
                title: job.title,
                subtitle: `지원자 ${job._count.applications}명 확인 · 선정 ${job._count.selections}/${job.recruitCount}명`,
                href: `/jobs/${job.id}`,
                tone: 'blue',
              });
            }
          }

          // 2. 수정 요청(거절)된 전자계약서 재발송 필요
          for (const c of contracts) {
            if (c.employer.id === user.id && c.status === ContractStatus.REJECTED) {
              next.push({
                id: `emp-contract-rej-${c.id}`,
                badge: '계약 수정요청',
                title: c.jobPost.title,
                subtitle: `${c.worker.name}님이 수정 요청 · 계약서 확인 및 재발송`,
                href: `/contracts/${c.id}`,
                tone: 'rose',
              });
            } else if (c.employer.id === user.id && c.status === ContractStatus.DRAFT) {
              next.push({
                id: `emp-contract-draft-${c.id}`,
                badge: '계약 발송대기',
                title: c.jobPost.title,
                subtitle: `${c.worker.name}님에게 전자계약서 서명 및 발송`,
                href: `/contracts/${c.id}`,
                tone: 'amber',
              });
            }
          }

          // 3. 근무 완료 확인 필요
          for (const w of workRecords) {
            if (w.status !== WorkRecordStatus.COMPLETED && !w.employerConfirmed) {
              next.push({
                id: `emp-work-${w.id}`,
                badge: '근무 확인',
                title: w.contract?.jobPost?.title ?? w.jobPost?.title ?? '현장 근무',
                subtitle: `${(w.workDate ?? '').slice(0, 10)} · 근무 완료 확인을 제출해 주세요`,
                href: '/work',
                tone: 'emerald',
              });
            }
          }

          // 4. 급여 지급 등록 필요
          for (const p of payments) {
            if (p.payerId === user.id && p.status === PaymentStatus.PENDING) {
              next.push({
                id: `emp-pay-${p.id}`,
                badge: '급여 지급',
                title: p.contract?.jobPost?.title ?? '급여 정산',
                subtitle: `${Number(p.amount ?? 0).toLocaleString()}원 지급 등록 대기`,
                href: '/payments',
                tone: 'amber',
              });
            }
          }
        } else {
          // 구직자 모드
          // 1. 전자계약서 검토 및 서명 대기 (최우선)
          for (const c of contracts) {
            if (c.worker.id === user.id && c.status === ContractStatus.SENT) {
              next.push({
                id: `wrk-contract-sign-${c.id}`,
                badge: '계약 서명요청',
                title: c.jobPost.title,
                subtitle: `${c.employer.name}님이 발송한 표준근로계약서 검토 및 서명`,
                href: `/contracts/${c.id}`,
                tone: 'blue',
              });
            }
          }

          // 2. 작업자 선정 완료 (계약 대기)
          for (const app of myApps) {
            if (app.status === ApplicationStatus.SELECTED && !app.contract) {
              next.push({
                id: `wrk-selected-${app.id}`,
                badge: '선정 완료',
                title: app.jobPost.title,
                subtitle: '작업자로 선정됨 · 구인자 채팅 및 진행 상태 확인',
                href: `/jobs/${app.jobPost.id}`,
                tone: 'emerald',
              });
            }
          }

          // 3. 근무 완료 확인 필요
          for (const w of workRecords) {
            if (w.status !== WorkRecordStatus.COMPLETED && !w.workerConfirmed) {
              next.push({
                id: `wrk-work-${w.id}`,
                badge: '근무 확인',
                title: w.contract?.jobPost?.title ?? w.jobPost?.title ?? '현장 근무',
                subtitle: `${(w.workDate ?? '').slice(0, 10)} · 근무 완료 확인을 제출해 주세요`,
                href: '/work',
                tone: 'emerald',
              });
            }
          }

          // 4. 급여 수령 확인 필요
          for (const p of payments) {
            if (p.payeeId === user.id && p.status === PaymentStatus.CONFIRM_PENDING) {
              next.push({
                id: `wrk-pay-${p.id}`,
                badge: '급여 수령확인',
                title: p.contract?.jobPost?.title ?? '급여 정산',
                subtitle: `${Number(p.amount ?? 0).toLocaleString()}원 입금 확인해 주세요`,
                href: '/payments',
                tone: 'amber',
              });
            }
          }

          // 5. 지원 완료 (결과 대기중)
          const pendingApps = myApps.filter((a) => a.status === ApplicationStatus.APPLIED);
          if (pendingApps.length > 0) {
            next.push({
              id: 'wrk-applied-summary',
              badge: '지원 결과대기',
              title:
                pendingApps.length === 1
                  ? pendingApps[0].jobPost.title
                  : `${pendingApps[0].jobPost.title} 외 ${pendingApps.length - 1}건`,
              subtitle: `지원 완료 ${pendingApps.length}건 · 내 구직 신청 내역 확인`,
              href: '/applications',
              tone: 'blue',
            });
          }
        }

        setTodos(next.slice(0, 4));
      })
      .finally(() => {
        if (!cancelled) setLoadingTodos(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user, activeRole]);

  return (
    <MobileShell headerTitle="공수래">
      <div className="p-5 space-y-6">
        {/* Flagship Dark Obsidian Hero Card with Live Actionable To-Do List */}
        <section className="rpm-hero-dark rounded-[26px] p-5 text-white relative overflow-hidden">
          <div className="absolute -right-10 -top-10 w-44 h-44 rounded-full bg-indigo-500/20 blur-2xl pointer-events-none" />
          <div className="absolute -left-8 -bottom-12 w-36 h-36 rounded-full bg-blue-500/15 blur-2xl pointer-events-none" />

          <div className="relative space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 backdrop-blur-md text-[11px] font-semibold text-indigo-100">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                중개수수료 0% · 전국 실시간 직거래
              </div>
              {user && (
                <span className="text-[11px] font-bold text-indigo-200">
                  해야 할 일 {todos.length}건
                </span>
              )}
            </div>

            {/* 구인/구직 해야 할 일 대시보드 (기존 배너 이미지 대체) */}
            <div className="rounded-2xl bg-white/[0.08] border border-white/15 backdrop-blur-md p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-extrabold text-white flex items-center gap-1.5">
                  <ClipboardCheck className="w-4 h-4 text-amber-300" />
                  {user
                    ? activeRole === UserRole.EMPLOYER
                      ? '지금 해야 할 구인 업무'
                      : '지금 해야 할 구직 업무'
                    : '공수래 시작하기'}
                </p>
                {user && (
                  <Link
                    href={activeRole === UserRole.EMPLOYER ? '/jobs/manage' : '/applications'}
                    className="text-[11px] font-semibold text-indigo-200 hover:text-white flex items-center gap-0.5"
                  >
                    전체보기 <ChevronRight className="w-3 h-3" />
                  </Link>
                )}
              </div>

              {!user ? (
                <div className="space-y-2">
                  <Link
                    href="/auth/login"
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white">휴대폰 1분 로그인 · 회원가입</p>
                      <p className="text-[11px] text-slate-300 truncate">
                        구직 지원, 전자계약서 서명, 급여 정산을 바로 이용하세요
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-indigo-200 shrink-0" />
                  </Link>
                  <Link
                    href="/map"
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white">내 주변 실시간 일자리 지도 보기</p>
                      <p className="text-[11px] text-slate-300 truncate">
                        가까운 일자리를 지도에서 확인하고 바로 지원하세요
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-indigo-200 shrink-0" />
                  </Link>
                </div>
              ) : loadingTodos ? (
                <p className="py-4 text-center text-xs text-slate-300">진행 중인 업무를 확인하는 중...</p>
              ) : todos.length === 0 ? (
                <div className="py-3 px-2 flex items-center gap-2.5 text-slate-200">
                  <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white">현재 대기 중인 업무가 없습니다</p>
                    <p className="text-[11px] text-slate-300">
                      {activeRole === UserRole.EMPLOYER
                        ? '새 구인정보를 등록해 필요한 일손을 빠르게 찾아보세요.'
                        : '주변 일자리 지도에서 원하는 일자리에 바로 지원해 보세요.'}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  {todos.map((item) => (
                    <Link
                      key={item.id}
                      href={item.href}
                      className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 transition-colors"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${TONE_BADGE_CLASS[item.tone]}`}
                          >
                            {item.badge}
                          </span>
                          <p className="text-xs font-bold text-white truncate">{item.title}</p>
                        </div>
                        <p className="text-[11px] text-slate-300 truncate">{item.subtitle}</p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-indigo-200 shrink-0" />
                    </Link>
                  ))}
                </div>
              )}
            </div>

            <div className="flex gap-2.5 pt-0.5">
              {activeRole === UserRole.EMPLOYER ? (
                <Link
                  href="/jobs/new"
                  className="flex-1 h-11 rounded-xl bg-white text-slate-900 font-bold text-xs flex items-center justify-center gap-1.5 shadow-lg hover:bg-slate-100 transition-colors"
                >
                  구인정보 등록하기 <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              ) : (
                <Link
                  href="/map"
                  className="flex-1 h-11 rounded-xl bg-white text-slate-900 font-bold text-xs flex items-center justify-center gap-1.5 shadow-lg hover:bg-slate-100 transition-colors"
                >
                  <MapPin className="w-4 h-4 text-indigo-600" /> 내 주변 일자리 지도
                </Link>
              )}
              {!user && (
                <Link
                  href="/auth/login"
                  className="px-4 h-11 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-semibold text-xs flex items-center justify-center transition-colors"
                >
                  로그인
                </Link>
              )}
            </div>
          </div>
        </section>

        {/* Core Trust Pillars */}
        <section className="grid grid-cols-3 gap-2.5">
          {[
            { icon: ShieldCheck, label: '본인인증', sub: '100% 실명 거래', color: 'text-indigo-600 bg-indigo-50' },
            { icon: FileSignature, label: '전자계약', sub: 'SHA-256 PDF', color: 'text-emerald-600 bg-emerald-50' },
            { icon: Wallet, label: '최저임금', sub: '2026 기준 준수', color: 'text-amber-600 bg-amber-50' },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.label} className="rpm-card p-3.5 text-center space-y-1.5">
                <div className={`w-9 h-9 rounded-xl mx-auto flex items-center justify-center ${item.color}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <p className="text-xs font-bold text-slate-900">{item.label}</p>
                <p className="text-[10px] text-slate-500">{item.sub}</p>
              </div>
            );
          })}
        </section>

        {/* Quick Actions */}
        <section className="grid grid-cols-2 gap-3">
          <Link
            href={user ? '/contracts' : '/auth/register'}
            className="rpm-card p-4 flex items-center justify-between hover:border-indigo-300 transition-all group"
          >
            <div className="space-y-0.5">
              <p className="text-[13px] font-bold text-slate-900">
                {user ? '전자계약서' : '빠른 회원가입'}
              </p>
              <p className="text-[11px] text-slate-500">
                {user ? '서명 및 PDF 확인' : '휴대폰 1분 인증'}
              </p>
            </div>
            <div className="w-8 h-8 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center group-hover:translate-x-0.5 transition-transform">
              <ChevronRight className="w-4 h-4" />
            </div>
          </Link>

          <Link
            href={user ? '/work' : '/admin'}
            className="rpm-card p-4 flex items-center justify-between hover:border-slate-300 transition-all group"
          >
            <div className="space-y-0.5">
              <p className="text-[13px] font-bold text-slate-900">
                {user ? '근무 · 정산' : '관리자 콘솔'}
              </p>
              <p className="text-[11px] text-slate-500">
                {user ? '완료 및 급여 확인' : '운영 관제 웹'}
              </p>
            </div>
            <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center group-hover:translate-x-0.5 transition-transform">
              <ChevronRight className="w-4 h-4" />
            </div>
          </Link>
        </section>

        {/* Live Nearby Jobs Showcase */}
        <section className="space-y-3">
          <div className="flex items-center justify-between px-0.5">
            <div>
              <h2 className="text-[15px] font-extrabold text-slate-900 tracking-tight">
                지금 모집 중인 주변 일자리
              </h2>
              <p className="text-[11px] text-slate-500">실시간 위치 기반 추천</p>
            </div>
            <Link
              href="/map"
              className="text-xs font-bold text-indigo-600 flex items-center gap-0.5 hover:underline"
            >
              전체보기 <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {nearbyJobs.length === 0 ? (
            <div className="rpm-card p-6 text-center space-y-2">
              <Briefcase className="w-7 h-7 text-slate-300 mx-auto" />
              <p className="text-xs text-slate-500">지도에서 원하는 지역의 일자리를 검색해 보세요.</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {nearbyJobs.map((job) => (
                <Link
                  key={job.id}
                  href={`/jobs/${job.id}`}
                  className="rpm-card block p-4 hover:border-indigo-300 transition-all space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                        {job.category.name}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                        {job.distanceKm}km
                      </span>
                      {job.mealProvided && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[10px] font-semibold">
                          식사제공
                        </span>
                      )}
                    </div>
                    <span className="text-[13px] font-extrabold text-slate-900 tabular-nums">
                      {WAGE_LABELS[job.wageType]} {job.wageAmount.toLocaleString()}원
                    </span>
                  </div>
                  <h3 className="text-[14px] font-bold text-slate-900 leading-snug">{job.title}</h3>
                  <p className="text-[11px] text-slate-500 truncate">
                    {job.workDate} · {job.startTime}~{job.endTime} · {job.location.address}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </MobileShell>
  );
}
