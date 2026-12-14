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
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-slate-900">신고 및 분쟁 관리</h2>
        <span className="text-[11px] text-slate-400 md:hidden">← 좌우 스크롤 →</span>
      </div>

      <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-100">
          <h3 className="text-sm font-bold text-slate-800">계약불이행 신고 ({data.violations.length})</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left whitespace-nowrap">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="p-3">유형</th>
                <th className="p-3">신고자 → 대상자</th>
                <th className="p-3">상태</th>
                <th className="p-3">신고 내용</th>
                <th className="p-3">소명</th>
                <th className="p-3">조치</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.violations.map((v) => (
                <tr key={v.id}>
                  <td className="p-3 font-mono font-bold text-slate-800">{v.violationType}</td>
                  <td className="p-3 font-semibold text-slate-900">
                    {v.reporter.name} → {v.target.name}
                  </td>
                  <td className="p-3">
                    <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 font-semibold">
                      {v.status}
                    </span>
                  </td>
                  <td className="p-3 text-slate-600">{v.description}</td>
                  <td className="p-3 text-blue-600">{v.explanation ?? '-'}</td>
                  <td className="p-3 flex gap-1.5">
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
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-100">
          <h3 className="text-sm font-bold text-slate-800">자동/접수 분쟁 케이스 ({data.disputes.length})</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left whitespace-nowrap">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="p-3">카테고리</th>
                <th className="p-3">상태</th>
                <th className="p-3">요약</th>
                <th className="p-3">접수일시</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.disputes.map((d) => (
                <tr key={d.id}>
                  <td className="p-3 font-mono font-bold text-slate-900">{d.category}</td>
                  <td className="p-3 font-semibold text-rose-600">{d.status}</td>
                  <td className="p-3 text-slate-600">{d.summary}</td>
                  <td className="p-3 text-slate-400 tabular-nums">
                    {new Date(d.createdAt).toLocaleString('ko-KR')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
