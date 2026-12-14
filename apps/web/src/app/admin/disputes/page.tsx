'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '@/lib/api-client';

interface ViolationsPayload {
  violations: Array<{
    id: string;
    violationType: string;
    description: string;
    status: string;
    explanation: string | null;
    reporter: { name: string };
    target: { name: string; status: string };
  }>;
  disputes: Array<{
    id: string;
    category: string;
    status: string;
    summary: string;
    createdAt: string;
  }>;
}

export default function AdminDisputesPage() {
  const [data, setData] = useState<ViolationsPayload>({ violations: [], disputes: [] });

  const load = useCallback(async () => {
    const res = await apiRequest<ViolationsPayload>('/admin/violations', {
      method: 'GET',
      auth: 'admin',
    });
    setData(res);
  }, []);

  useEffect(() => {
    load().catch(() => undefined);
  }, [load]);

  const resolve = async (id: string, status: string, suspendTarget = false) => {
    const adminDecision = window.prompt('처리 사유/결정 내용을 입력하세요.', '사실관계 확인 완료') ?? '처리 완료';
    await apiRequest(`/admin/violations/${id}/resolve`, {
      method: 'PATCH',
      auth: 'admin',
      body: JSON.stringify({ status, adminDecision, suspendTarget }),
    });
    await load();
  };

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-slate-900">신고 및 분쟁 관리</h2>

      <section className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
        <h3 className="text-sm font-bold text-slate-800">계약불이행 신고 ({data.violations.length})</h3>
        <div className="space-y-2 text-xs">
          {data.violations.map((v) => (
            <div key={v.id} className="p-3 rounded-lg border border-slate-200 flex items-center justify-between gap-4">
              <div>
                <p className="font-bold text-slate-900">
                  [{v.violationType}] {v.reporter.name} → {v.target.name} ({v.status})
                </p>
                <p className="text-slate-600 mt-0.5">{v.description}</p>
                {v.explanation && <p className="text-blue-600 mt-0.5">소명: {v.explanation}</p>}
              </div>
              <div className="flex gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => resolve(v.id, 'EXPLANATION_REQUESTED')}
                  className="px-2.5 py-1 rounded border border-slate-300 font-semibold"
                >
                  소명요청
                </button>
                <button
                  type="button"
                  onClick={() => resolve(v.id, 'RESOLVED', false)}
                  className="px-2.5 py-1 rounded bg-blue-600 text-white font-semibold"
                >
                  종결
                </button>
                <button
                  type="button"
                  onClick={() => resolve(v.id, 'RESOLVED', true)}
                  className="px-2.5 py-1 rounded bg-red-600 text-white font-semibold"
                >
                  정지제재
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
        <h3 className="text-sm font-bold text-slate-800">자동/접수 분쟁 케이스 ({data.disputes.length})</h3>
        <div className="space-y-2 text-xs">
          {data.disputes.map((d) => (
            <div key={d.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <p className="font-bold text-slate-900">[{d.category}] ({d.status})</p>
              <p className="text-slate-600 mt-0.5">{d.summary}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
