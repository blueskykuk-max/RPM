'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ContractStatus } from '@rpm/shared';
import { FileCheck2, FileText } from 'lucide-react';
import { MobileShell } from '@/components/layout/MobileShell';
import { ApiError, apiRequest } from '@/lib/api-client';

interface ContractSummary {
  id: string;
  contractNumber: string;
  contractType: string;
  status: ContractStatus;
  currentVersion: number;
  signedAt: string | null;
  jobPost: { id: string; title: string; workDate: string; startTime: string; endTime: string };
  employer: { id: string; name: string };
  worker: { id: string; name: string };
}

export default function ContractsListPage() {
  const [contracts, setContracts] = useState<ContractSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<ContractSummary[]>('/contracts', { method: 'GET', auth: 'user' })
      .then(setContracts)
      .catch((err) => setError(err instanceof ApiError ? err.message : '계약서 목록을 불러오지 못했습니다.'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <MobileShell headerTitle="전자계약서">
      <div className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-lg font-bold text-slate-900">내 전자근로계약서</h1>
          <Link href="/mypage" className="text-xs text-slate-500 hover:underline">
            마이페이지
          </Link>
        </div>

        {error && (
          <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="py-12 text-center text-sm text-slate-400">불러오는 중...</div>
        ) : contracts.length === 0 ? (
          <div className="py-12 text-center border border-dashed border-slate-200 rounded-2xl space-y-2">
            <FileText className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-xs text-slate-500">아직 생성된 전자계약서가 없습니다.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {contracts.map((c) => (
              <Link
                key={c.id}
                href={`/contracts/${c.id}`}
                className="block p-4 rounded-xl border border-slate-200 hover:border-blue-400 transition-colors space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono text-slate-500">
                    {c.contractNumber} (v{c.currentVersion})
                  </span>
                  <span
                    className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                      c.status === ContractStatus.SIGNED
                        ? 'bg-emerald-600 text-white'
                        : c.status === ContractStatus.SENT
                          ? 'bg-blue-50 text-blue-700'
                          : c.status === ContractStatus.REJECTED
                            ? 'bg-amber-50 text-amber-700'
                            : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {c.status === ContractStatus.SIGNED
                      ? '계약체결'
                      : c.status === ContractStatus.SENT
                        ? '계약요청(서명대기)'
                        : c.status === ContractStatus.REJECTED
                          ? '수정요청(거절)'
                          : '작성중'}
                  </span>
                </div>
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <FileCheck2 className="w-4 h-4 text-blue-600 shrink-0" />
                  {c.jobPost.title}
                </h2>
                <p className="text-xs text-slate-500">
                  구인자: {c.employer.name} · 구직자: {c.worker.name}
                </p>
                <p className="text-xs text-slate-500">
                  근무일: {c.jobPost.workDate.slice(0, 10)} ({c.jobPost.startTime}~{c.jobPost.endTime})
                </p>
              </Link>
            ))}
          </div>
        )}
      </div>
    </MobileShell>
  );
}
