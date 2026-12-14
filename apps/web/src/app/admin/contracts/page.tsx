'use client';

import { useEffect, useState } from 'react';
import { ApiError, apiRequest } from '@/lib/api-client';

interface AdminContractRow {
  id: string;
  contractNumber: string;
  status: string;
  currentVersion: number;
  jobPost: { title: string };
  employer: { name: string };
  worker: { name: string };
}

export default function AdminContractsPage() {
  const [contracts, setContracts] = useState<AdminContractRow[]>([]);
  const [inspected, setInspected] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<AdminContractRow[]>('/admin/contracts', { method: 'GET', auth: 'admin' })
      .then(setContracts)
      .catch(() => undefined);
  }, []);

  const handleInspect = async (contractId: string) => {
    setError(null);
    const reason = window.prompt('계약서 열람 사유를 입력해 주세요 (감사 로그에 필수 기록됩니다):');
    if (!reason) return;
    try {
      const detail = await apiRequest<Record<string, unknown>>(
        `/admin/contracts/${contractId}?reason=${encodeURIComponent(reason)}`,
        { method: 'GET', auth: 'admin' },
      );
      setInspected(detail);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '열람에 실패했습니다.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold text-slate-900">계약 관리</h2>
          <p className="text-xs text-slate-500 mt-1">
            계약서 상세 열람 시 열람 사유 입력 및 관리자 감사 로그(admin_logs) 기록이 필수입니다.
          </p>
        </div>
        <span className="text-[11px] text-slate-400 md:hidden shrink-0 mt-1">← 좌우 스크롤 →</span>
      </div>

      {error && <div className="p-3 rounded-lg bg-red-50 text-red-700 text-xs">{error}</div>}

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-xs text-left whitespace-nowrap">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="p-3">계약번호</th>
              <th className="p-3">공고명</th>
              <th className="p-3">구인자 / 구직자</th>
              <th className="p-3">상태</th>
              <th className="p-3">감사 열람</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {contracts.map((c) => (
              <tr key={c.id}>
                <td className="p-3 font-mono">{c.contractNumber} (v{c.currentVersion})</td>
                <td className="p-3 font-semibold">{c.jobPost.title}</td>
                <td className="p-3">{c.employer.name} / {c.worker.name}</td>
                <td className="p-3 font-semibold">{c.status}</td>
                <td className="p-3">
                  <button
                    type="button"
                    onClick={() => handleInspect(c.id)}
                    className="px-2.5 py-1 rounded bg-slate-900 text-white font-semibold"
                  >
                    사유 입력 후 열람
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {inspected && (
        <section className="bg-white rounded-xl border border-blue-200 p-4 space-y-2">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-bold text-slate-900">열람된 계약 상세 (감사 로그 기록 완료)</h3>
            <button type="button" onClick={() => setInspected(null)} className="text-xs text-slate-500">
              닫기
            </button>
          </div>
          <pre className="text-[11px] bg-slate-50 p-3 rounded-lg overflow-x-auto max-h-80">
            {JSON.stringify(inspected, null, 2)}
          </pre>
        </section>
      )}
    </div>
  );
}
