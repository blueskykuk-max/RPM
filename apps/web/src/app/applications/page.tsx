'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ApplicationStatus, ContractStatus, WageType } from '@rpm/shared';
import { CalendarCheck2, ChevronRight, ClipboardList, FileCheck2, FileSignature } from 'lucide-react';
import { MobileShell } from '@/components/layout/MobileShell';
import { ApiError, apiRequest } from '@/lib/api-client';

interface MyApplicationItem {
  id: string;
  status: ApplicationStatus;
  displayStatus?: string;
  message: string | null;
  createdAt: string;
  contract?: {
    id: string;
    status: ContractStatus;
    contractNumber: string;
    currentVersion: number;
  } | null;
  jobPost: {
    id: string;
    employerId?: string;
    employerName?: string;
    title: string;
    workDate: string;
    startTime: string;
    endTime: string;
    wageType: WageType;
    wageAmount: number;
    category: { name: string };
    location?: { address: string } | null;
  };
}

const WAGE_LABELS: Record<WageType, string> = {
  HOURLY: '시급',
  DAILY: '일급',
  PER_TASK: '건별',
};

const FILTER_TABS = [
  { value: '', label: '전체' },
  { value: ApplicationStatus.APPLIED, label: '지원완료' },
  { value: ApplicationStatus.SELECTED, label: '선정됨' },
  { value: 'CONTRACT_REQUESTED', label: '계약요청' },
  { value: 'CONTRACT_SIGNED', label: '계약체결' },
  { value: ApplicationStatus.REJECTED, label: '미선정' },
  { value: ApplicationStatus.CANCELED, label: '취소' },
] as const;

function getUnifiedStatus(app: MyApplicationItem): {
  key: string;
  label: string;
  badgeClass: string;
} {
  const effective = app.displayStatus ?? (() => {
    if (app.status !== ApplicationStatus.CANCELED && app.status !== ApplicationStatus.REJECTED) {
      if (app.contract?.status === ContractStatus.SIGNED || app.status === ApplicationStatus.CONTRACTED) {
        return 'CONTRACT_SIGNED';
      }
      if (
        app.contract?.status === ContractStatus.SENT ||
        app.contract?.status === ContractStatus.DRAFT ||
        app.contract?.status === ContractStatus.AMENDED ||
        app.contract?.status === ContractStatus.REJECTED
      ) {
        return 'CONTRACT_REQUESTED';
      }
    }
    return app.status;
  })();

  switch (effective) {
    case 'CONTRACT_SIGNED':
    case ApplicationStatus.CONTRACTED:
      return {
        key: 'CONTRACT_SIGNED',
        label: '계약체결',
        badgeClass: 'bg-emerald-600 text-white border border-emerald-600',
      };
    case 'CONTRACT_REQUESTED':
      if (app.contract?.status === ContractStatus.REJECTED) {
        return {
          key: 'CONTRACT_REQUESTED',
          label: '계약요청(수정요청)',
          badgeClass: 'bg-amber-50 text-amber-700 border border-amber-200',
        };
      }
      return {
        key: 'CONTRACT_REQUESTED',
        label: '계약요청',
        badgeClass: 'bg-blue-50 text-blue-700 border border-blue-200',
      };
    case ApplicationStatus.SELECTED:
      return {
        key: ApplicationStatus.SELECTED,
        label: '선정됨',
        badgeClass: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
      };
    case ApplicationStatus.APPLIED:
      return {
        key: ApplicationStatus.APPLIED,
        label: '지원완료',
        badgeClass: 'bg-slate-100 text-slate-700 border border-slate-200',
      };
    case ApplicationStatus.REJECTED:
      return {
        key: ApplicationStatus.REJECTED,
        label: '미선정',
        badgeClass: 'bg-rose-50 text-rose-600 border border-rose-200',
      };
    case ApplicationStatus.CANCELED:
      return {
        key: ApplicationStatus.CANCELED,
        label: '취소',
        badgeClass: 'bg-slate-100 text-slate-400 border border-slate-200',
      };
    default:
      return {
        key: effective,
        label: '지원완료',
        badgeClass: 'bg-slate-100 text-slate-600 border border-slate-200',
      };
  }
}

export default function ApplicationsPage() {
  const [items, setItems] = useState<MyApplicationItem[]>([]);
  const [filter, setFilter] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadApps = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = filter ? `?status=${filter}` : '';
      const data = await apiRequest<MyApplicationItem[]>(`/applications/me${qs}`, {
        method: 'GET',
        auth: 'user',
      });
      setItems(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '구직 내역을 불러오지 못했습니다.');
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    loadApps();
  }, [loadApps]);

  const handleCancel = async (applicationId: string) => {
    setError(null);
    try {
      await apiRequest(`/applications/${applicationId}/cancel`, {
        method: 'POST',
        auth: 'user',
      });
      await loadApps();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '지원 취소에 실패했습니다.');
    }
  };

  return (
    <MobileShell headerTitle="구직내역">
      <div className="p-5 space-y-4">
        <div>
          <h1 className="text-lg font-extrabold text-slate-900 tracking-tight">내 구직 신청 내역</h1>
          <p className="text-[11px] text-slate-500">지원 현황, 작업자 선정 및 전자계약 진행 상태</p>
        </div>

        {/* 전자계약서 · 근무/정산 바로가기 */}
        <section className="grid grid-cols-2 gap-3">
          <Link
            href="/contracts"
            className="rpm-card p-4 flex items-center justify-between hover:border-indigo-300 transition-all group"
          >
            <div className="space-y-0.5">
              <p className="text-[13px] font-bold text-slate-900">전자계약서</p>
              <p className="text-[11px] text-slate-500">서명 및 PDF 확인</p>
            </div>
            <div className="w-8 h-8 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center group-hover:translate-x-0.5 transition-transform">
              <ChevronRight className="w-4 h-4" />
            </div>
          </Link>

          <Link
            href="/work"
            className="rpm-card p-4 flex items-center justify-between hover:border-slate-300 transition-all group"
          >
            <div className="space-y-0.5">
              <p className="text-[13px] font-bold text-slate-900">근무 · 정산</p>
              <p className="text-[11px] text-slate-500">완료 및 급여 확인</p>
            </div>
            <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center group-hover:translate-x-0.5 transition-transform">
              <ChevronRight className="w-4 h-4" />
            </div>
          </Link>
        </section>

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setFilter(tab.value)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all shrink-0 ${
                filter === tab.value
                  ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {error && (
          <div role="alert" className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="py-12 text-center text-sm text-slate-400">불러오는 중...</div>
        ) : items.length === 0 ? (
          <div className="rpm-card py-12 px-6 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-500 flex items-center justify-center mx-auto">
              <ClipboardList className="w-6 h-6" />
            </div>
            <p className="text-sm font-bold text-slate-900">해당 상태의 구직 신청 내역이 없습니다</p>
            <Link
              href="/map"
              className="rpm-btn-primary inline-flex items-center justify-center px-5 h-10 rounded-xl text-xs font-bold"
            >
              주변 일자리 지도에서 찾기
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((app) => {
              const statusInfo = getUnifiedStatus(app);
              const canReviewSign =
                Boolean(app.contract) && app.contract?.status === ContractStatus.SENT;
              const isSigned =
                Boolean(app.contract) && app.contract?.status === ContractStatus.SIGNED;
              const isContractRejected =
                Boolean(app.contract) && app.contract?.status === ContractStatus.REJECTED;
              const canCancel =
                statusInfo.key === ApplicationStatus.APPLIED ||
                statusInfo.key === ApplicationStatus.SELECTED;

              return (
                <article key={app.id} className="rpm-card p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                        {app.jobPost.category.name}
                      </span>
                      <Link
                        href={`/jobs/${app.jobPost.id}`}
                        className="block text-[15px] font-extrabold text-slate-900 hover:text-indigo-700 mt-1"
                      >
                        {app.jobPost.title}
                      </Link>
                    </div>
                    <span
                      className={`text-[10px] font-bold px-2.5 py-1 rounded-full shrink-0 ${statusInfo.badgeClass}`}
                    >
                      {statusInfo.label}
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 tabular-nums">
                    {app.jobPost.workDate.slice(0, 10)} · {app.jobPost.startTime}~{app.jobPost.endTime} ·{' '}
                    <strong className="text-slate-900">
                      {WAGE_LABELS[app.jobPost.wageType]} {app.jobPost.wageAmount.toLocaleString()}원
                    </strong>
                  </p>

                  {canReviewSign && app.contract && (
                    <div className="pt-2.5 border-t border-slate-100 space-y-2">
                      <p className="text-[11px] text-blue-700 bg-blue-50/70 px-3 py-2 rounded-xl border border-blue-100 font-medium">
                        구인자가 전자근로계약서를 발송했습니다. 내용을 검토하고 전자서명을 완료해 주세요.
                      </p>
                      <Link
                        href={`/contracts/${app.contract.id}`}
                        className="w-full h-10 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <FileSignature className="w-4 h-4" /> 전자계약서 검토 및 서명하기
                      </Link>
                    </div>
                  )}

                  {isSigned && app.contract && (
                    <div className="pt-2.5 border-t border-slate-100 grid grid-cols-2 gap-2">
                      <Link
                        href={`/contracts/${app.contract.id}`}
                        className="h-9 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 text-xs font-bold flex items-center justify-center gap-1 hover:bg-emerald-100"
                      >
                        <FileCheck2 className="w-3.5 h-3.5" /> 체결 계약서 보기
                      </Link>
                      <Link
                        href="/work"
                        className="h-9 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center justify-center gap-1 hover:bg-slate-800"
                      >
                        <CalendarCheck2 className="w-3.5 h-3.5" /> 근무 일정 확인
                      </Link>
                    </div>
                  )}

                  {isContractRejected && app.contract && (
                    <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-amber-700 font-medium">
                        수정 요청 전달됨 · 구인자 재발송 대기
                      </span>
                      <Link
                        href={`/contracts/${app.contract.id}`}
                        className="px-3 py-1.5 rounded-xl border border-amber-200 bg-amber-50 text-amber-700 text-xs font-bold"
                      >
                        계약서 확인
                      </Link>
                    </div>
                  )}

                  {canCancel && (
                    <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                      {statusInfo.key === ApplicationStatus.SELECTED ? (
                        <span className="text-[11px] text-emerald-700 font-semibold">
                          작업자 선정 완료 · 계약서 발송 대기
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400">구인자 검토 중</span>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCancel(app.id)}
                        className="px-3.5 py-1.5 rounded-xl border border-rose-200 bg-rose-50/50 text-xs font-bold text-rose-600 hover:bg-rose-50"
                      >
                        지원 취소
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </MobileShell>
  );
}
