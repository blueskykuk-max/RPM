'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ApplicationStatus, WageType } from '@rpm/shared';
import { ClipboardList } from 'lucide-react';
import { MobileShell } from '@/components/layout/MobileShell';
import { ApiError, apiRequest } from '@/lib/api-client';

interface MyApplicationItem {
  id: string;
  status: ApplicationStatus;
  message: string | null;
  createdAt: string;
  jobPost: {
    id: string;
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
          <p className="text-[11px] text-slate-500">지원 현황, 작업자 선정 및 계약 진행 상태</p>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {[
            { value: '', label: '전체' },
            { value: ApplicationStatus.APPLIED, label: '지원완료' },
            { value: ApplicationStatus.SELECTED, label: '선정됨' },
            { value: ApplicationStatus.REJECTED, label: '미선정' },
            { value: ApplicationStatus.CANCELED, label: '취소' },
          ].map((tab) => (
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
            <p className="text-sm font-bold text-slate-900">구직 신청 내역이 없습니다</p>
            <Link
              href="/map"
              className="rpm-btn-primary inline-flex items-center justify-center px-5 h-10 rounded-xl text-xs font-bold"
            >
              주변 일자리 지도에서 찾기
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((app) => (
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
                    className={`text-[10px] font-bold px-2.5 py-1 rounded-full shrink-0 ${
                      app.status === ApplicationStatus.SELECTED || app.status === ApplicationStatus.CONTRACTED
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {app.status}
                  </span>
                </div>

                <p className="text-xs text-slate-600 tabular-nums">
                  {app.jobPost.workDate.slice(0, 10)} · {app.jobPost.startTime}~{app.jobPost.endTime} ·{' '}
                  <strong className="text-slate-900">
                    {WAGE_LABELS[app.jobPost.wageType]} {app.jobPost.wageAmount.toLocaleString()}원
                  </strong>
                </p>

                {(app.status === ApplicationStatus.APPLIED ||
                  app.status === ApplicationStatus.SELECTED) && (
                  <div className="pt-2.5 border-t border-slate-100 flex justify-end">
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
            ))}
          </div>
        )}
      </div>
    </MobileShell>
  );
}
