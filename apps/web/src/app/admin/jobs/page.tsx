'use client';

import { useCallback, useEffect, useState } from 'react';
import { JobPostStatus } from '@rpm/shared';
import { apiRequest } from '@/lib/api-client';

interface AdminJobRow {
  id: string;
  title: string;
  status: JobPostStatus;
  wageAmount: number;
  workDate: string;
  employer: { name: string; phoneNumber: string };
  category: { name: string };
}

export default function AdminJobsPage() {
  const [jobs, setJobs] = useState<AdminJobRow[]>([]);

  const load = useCallback(async () => {
    const data = await apiRequest<AdminJobRow[]>('/admin/jobs', { method: 'GET', auth: 'admin' });
    setJobs(data);
  }, []);

  useEffect(() => {
    load().catch(() => undefined);
  }, [load]);

  const setStatus = async (jobId: string, status: JobPostStatus) => {
    await apiRequest(`/admin/jobs/${jobId}/status`, {
      method: 'PATCH',
      auth: 'admin',
      body: JSON.stringify({ status, reason: `관리자 ${status} 처리` }),
    });
    await load();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-slate-900">구인정보 관리</h2>
        <span className="text-[11px] text-slate-400 md:hidden">← 좌우 스크롤 →</span>
      </div>
      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-xs text-left whitespace-nowrap">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="p-3">제목</th>
              <th className="p-3">카테고리</th>
              <th className="p-3">구인자</th>
              <th className="p-3">급여</th>
              <th className="p-3">상태</th>
              <th className="p-3">조치</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {jobs.map((j) => (
              <tr key={j.id}>
                <td className="p-3 font-semibold text-slate-900">{j.title}</td>
                <td className="p-3 text-slate-600">{j.category.name}</td>
                <td className="p-3 text-slate-600">{j.employer.name}</td>
                <td className="p-3">{j.wageAmount.toLocaleString()}원</td>
                <td className="p-3 font-semibold">{j.status}</td>
                <td className="p-3 flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setStatus(j.id, JobPostStatus.BLOCKED)}
                    className="px-2 py-1 rounded border border-red-200 text-red-600 font-semibold"
                  >
                    차단
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatus(j.id, JobPostStatus.CLOSED)}
                    className="px-2 py-1 rounded border border-slate-300 text-slate-700 font-semibold"
                  >
                    강제종료
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
