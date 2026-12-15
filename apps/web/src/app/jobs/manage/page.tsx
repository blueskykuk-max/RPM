'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { JobPostStatus, WageType } from '@rpm/shared';
import { Briefcase, Pencil, PlusCircle, Users, XCircle } from 'lucide-react';
import { MobileShell } from '@/components/layout/MobileShell';
import { ApiError, apiRequest } from '@/lib/api-client';

interface ManagedJob {
  id: string;
  title: string;
  status: JobPostStatus;
  workDate: string;
  startTime: string;
  endTime: string;
  recruitCount: number;
  wageType: WageType;
  wageAmount: number;
  category: { name: string };
  location?: { address: string } | null;
  _count: { applications: number; selections: number };
}

const WAGE_LABELS: Record<WageType, string> = {
  HOURLY: '시급',
  DAILY: '일급',
  PER_TASK: '건별',
};

export default function ManageJobsPage() {
  const [jobs, setJobs] = useState<ManagedJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadJobs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ items: ManagedJob[] }>('/jobs/mine', {
        method: 'GET',
        auth: 'user',
      });
      setJobs(res.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '구인 목록을 불러오지 못했습니다.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  const handleCloseJob = async (jobId: string) => {
    try {
      await apiRequest(`/jobs/${jobId}/close`, { method: 'POST', auth: 'user' });
      await loadJobs();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '마감 처리에 실패했습니다.');
    }
  };

  return (
    <MobileShell headerTitle="구인관리">
      <div className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-extrabold text-slate-900 tracking-tight">내 구인정보 관리</h1>
            <p className="text-[11px] text-slate-500">지원자 검토, 작업자 선정 및 마감 관리</p>
          </div>
          <Link
            href="/jobs/new"
            className="rpm-btn-primary inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl text-xs font-bold"
          >
            <PlusCircle className="w-3.5 h-3.5" /> 새 구인
          </Link>
        </div>

        {error && (
          <div role="alert" className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="py-12 text-center text-sm text-slate-400">불러오는 중...</div>
        ) : jobs.length === 0 ? (
          <div className="rpm-card py-12 px-6 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
              <Briefcase className="w-6 h-6" />
            </div>
            <p className="text-sm font-bold text-slate-900">등록된 구인정보가 없습니다</p>
            <Link
              href="/jobs/new"
              className="rpm-btn-primary inline-flex items-center justify-center px-5 h-10 rounded-xl text-xs font-bold"
            >
              첫 구인정보 등록하기
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {jobs.map((job) => (
              <article key={job.id} className="rpm-card p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                      {job.category.name}
                    </span>
                    <h2 className="text-[15px] font-extrabold text-slate-900 mt-1.5 leading-snug">
                      {job.title}
                    </h2>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2.5 py-1 rounded-full shrink-0 ${
                      job.status === JobPostStatus.OPEN
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {job.status === JobPostStatus.OPEN
                      ? '모집중'
                      : job.status === JobPostStatus.CLOSED
                        ? '모집마감'
                        : '취소됨'}
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-slate-50/90 text-xs text-slate-600 space-y-1 tabular-nums">
                  <p className="font-extrabold text-slate-900 text-sm">
                    {WAGE_LABELS[job.wageType]} {job.wageAmount.toLocaleString()}원
                  </p>
                  <p>
                    {job.workDate.slice(0, 10)} · {job.startTime}~{job.endTime} · 모집 {job.recruitCount}명
                    (선정 {job._count.selections} / 지원 {job._count.applications})
                  </p>
                  {job.location && <p className="text-[11px] text-slate-500">{job.location.address}</p>}
                </div>

                <div className="flex gap-2">
                  <Link
                    href={`/jobs/${job.id}`}
                    className="flex-1 h-10 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-slate-800 transition-colors"
                  >
                    <Users className="w-3.5 h-3.5" /> 상세 / 지원자 ({job._count.applications})
                  </Link>
                  {job.status !== JobPostStatus.CANCELED && (
                    <Link
                      href={`/jobs/new?edit=${job.id}`}
                      className="px-3.5 h-10 rounded-xl border border-indigo-200 bg-indigo-50/70 text-xs font-bold text-indigo-700 flex items-center gap-1 hover:bg-indigo-100/70 transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" /> 수정
                    </Link>
                  )}
                  {job.status === JobPostStatus.OPEN && (
                    <button
                      type="button"
                      onClick={() => handleCloseJob(job.id)}
                      className="px-3.5 h-10 rounded-xl border border-rose-200 bg-rose-50/50 text-xs font-bold text-rose-600 flex items-center gap-1 hover:bg-rose-50"
                    >
                      <XCircle className="w-3.5 h-3.5" /> 마감
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </MobileShell>
  );
}
