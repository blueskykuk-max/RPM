'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { WorkRecordStatus } from '@rpm/shared';
import { AlertTriangle, Calendar, CheckCircle2, Clock } from 'lucide-react';
import { MobileShell } from '@/components/layout/MobileShell';
import { ApiError, apiRequest } from '@/lib/api-client';

interface WorkRecordItem {
  id: string;
  contractId: string;
  workDate: string;
  scheduledStart: string;
  scheduledEnd: string;
  actualMinutes: number | null;
  status: WorkRecordStatus;
  contract: {
    id: string;
    contractNumber: string;
    jobPost: { id: string; title: string; wageAmount: number };
  };
  employer: { id: string; name: string };
  worker: { id: string; name: string };
  confirmations: Array<{
    id: string;
    confirmerRole: string;
    isCompleted: boolean;
    actualMinutes: number | null;
    extraMinutes: number;
  }>;
}

export default function WorkDashboardPage() {
  const [records, setRecords] = useState<WorkRecordItem[]>([]);
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [selectedWork, setSelectedWork] = useState<WorkRecordItem | null>(null);
  const [isCompleted, setIsCompleted] = useState(true);
  const [actualMinutes, setActualMinutes] = useState(480);
  const [extraMinutes, setExtraMinutes] = useState(0);
  const [memo, setMemo] = useState('');

  const loadRecords = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = filter ? `?status=${filter}` : '';
      const data = await apiRequest<WorkRecordItem[]>(`/work-records/me${qs}`, {
        method: 'GET',
        auth: 'user',
      });
      setRecords(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '근무 일정을 불러오지 못했습니다.');
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    loadRecords();
  }, [loadRecords]);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWork) return;
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ workRecord: WorkRecordItem; disputeCase: { id: string } | null }>(
        `/work-records/${selectedWork.id}/confirm`,
        {
          method: 'POST',
          auth: 'user',
          body: JSON.stringify({
            isCompleted,
            actualMinutes: Number(actualMinutes),
            extraMinutes: Number(extraMinutes),
            memo: memo || undefined,
          }),
        },
      );
      setSelectedWork(null);
      setMemo('');
      if (res.disputeCase) {
        setNotice('양측 근무 확인 결과가 일치하지 않아 분쟁 검토(DISPUTE_REVIEW) 상태로 전환되었습니다.');
      } else if (res.workRecord.status === WorkRecordStatus.COMPLETED) {
        setNotice('양측 근무 완료 확인이 일치하여 근무가 최종 완료(COMPLETED)되었습니다.');
      } else {
        setNotice('근무 완료 확인이 제출되었습니다. 상대방 확인을 기다립니다.');
      }
      await loadRecords();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '근무 확인 제출에 실패했습니다.');
    }
  };

  return (
    <MobileShell headerTitle="근무 일정 및 완료 확인">
      <div className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-lg font-bold text-slate-900">근무 일정 대시보드</h1>
          <Link href="/payments" className="text-xs font-semibold text-blue-600 hover:underline">
            급여 확인 →
          </Link>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {[
            { value: '', label: '전체' },
            { value: WorkRecordStatus.SCHEDULED, label: '근무예정' },
            { value: WorkRecordStatus.CONFIRM_PENDING, label: '확인대기' },
            { value: WorkRecordStatus.COMPLETED, label: '근무완료' },
            { value: WorkRecordStatus.DISPUTE_REVIEW, label: '분쟁검토' },
          ].map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setFilter(tab.value)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border shrink-0 ${
                filter === tab.value
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-200 text-slate-600'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {error && (
          <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}
        {notice && (
          <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-700">
            {notice}
          </div>
        )}

        {loading ? (
          <div className="py-12 text-center text-sm text-slate-400">불러오는 중...</div>
        ) : records.length === 0 ? (
          <div className="py-12 text-center border border-dashed border-slate-200 rounded-2xl text-xs text-slate-500">
            등록된 근무 일정이 없습니다. 전자근로계약서 체결 시 자동으로 생성됩니다.
          </div>
        ) : (
          <div className="space-y-3">
            {records.map((rec) => (
              <article key={rec.id} className="p-4 rounded-xl border border-slate-200 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-mono text-slate-500">
                      {rec.contract?.contractNumber ?? ''}
                    </span>
                    <h2 className="text-sm font-bold text-slate-900 mt-0.5">
                      {rec.contract?.jobPost?.title ?? '현장 근무'}
                    </h2>
                  </div>
                  <span
                    className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full shrink-0 ${
                      rec.status === WorkRecordStatus.COMPLETED
                        ? 'bg-emerald-50 text-emerald-700'
                        : rec.status === WorkRecordStatus.DISPUTE_REVIEW
                          ? 'bg-red-50 text-red-700'
                          : rec.status === WorkRecordStatus.CONFIRM_PENDING
                            ? 'bg-amber-50 text-amber-700'
                            : 'bg-blue-50 text-blue-700'
                    }`}
                  >
                    {rec.status === WorkRecordStatus.COMPLETED
                      ? '근무완료'
                      : rec.status === WorkRecordStatus.DISPUTE_REVIEW
                        ? '분쟁검토'
                        : rec.status === WorkRecordStatus.CONFIRM_PENDING
                          ? '확인대기'
                          : '근무예정'}
                  </span>
                </div>

                <div className="text-xs text-slate-600 space-y-1">
                  <p className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" /> {(rec.workDate ?? '').slice(0, 10)}
                    <Clock className="w-3.5 h-3.5 ml-2" /> {rec.scheduledStart ?? ''} ~ {rec.scheduledEnd ?? ''}
                  </p>
                  <p>
                    구인자: {rec.employer?.name ?? '-'} · 구직자: {rec.worker?.name ?? '-'}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    확인 현황: {(rec.confirmations ?? []).map((c) => `${c.confirmerRole}(${c.actualMinutes ?? 0}분)`).join(', ') || '미확인'}
                  </p>
                </div>

                {rec.status === WorkRecordStatus.DISPUTE_REVIEW && (
                  <div className="p-2.5 rounded-lg bg-red-50 text-red-700 text-[11px] flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    양측 근무 확인 불일치로 분쟁 검토가 진행 중입니다.
                  </div>
                )}

                {rec.status !== WorkRecordStatus.COMPLETED && rec.status !== WorkRecordStatus.DISPUTE_REVIEW && (
                  <button
                    type="button"
                    onClick={() => setSelectedWork(rec)}
                    className="w-full h-9 rounded-lg bg-blue-600 text-white text-xs font-semibold flex items-center justify-center gap-1"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> 근무 완료 확인 제출
                  </button>
                )}
              </article>
            ))}
          </div>
        )}

        {/* 근무 완료 확인 체크리스트 모달 */}
        {selectedWork && (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
            <form onSubmit={handleConfirm} className="w-full max-w-sm bg-white rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">근무 완료 확인 체크리스트</h3>
              <p className="text-xs text-slate-500">{selectedWork.contract?.jobPost?.title ?? '현장 근무'}</p>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={isCompleted}
                  onChange={(e) => setIsCompleted(e.target.checked)}
                />
                약정된 근무를 정상 완료했습니다.
              </label>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">실근무시간(분)</label>
                  <input
                    type="number"
                    min={0}
                    value={actualMinutes}
                    onChange={(e) => setActualMinutes(Number(e.target.value))}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">추가근무(분)</label>
                  <input
                    type="number"
                    min={0}
                    value={extraMinutes}
                    onChange={(e) => setExtraMinutes(Number(e.target.value))}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
              </div>

              <textarea
                rows={2}
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                placeholder="특이사항 메모 (선택)"
                className="w-full p-2.5 rounded-lg border border-slate-300 text-xs"
              />

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSelectedWork(null)}
                  className="h-10 rounded-xl border border-slate-300 text-xs font-semibold"
                >
                  취소
                </button>
                <button type="submit" className="h-10 rounded-xl bg-blue-600 text-white text-xs font-semibold">
                  확인 제출
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </MobileShell>
  );
}
