'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { PaymentStatus } from '@rpm/shared';
import { AlertCircle, CheckCircle2, CreditCard, ShieldCheck } from 'lucide-react';
import { MobileShell } from '@/components/layout/MobileShell';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError, apiRequest } from '@/lib/api-client';

interface PaymentItem {
  id: string;
  contractId: string;
  payerId: string;
  payeeId: string;
  amount: number;
  payMethod: string;
  paidAt: string | null;
  status: PaymentStatus;
  memo: string | null;
  contract: {
    id: string;
    contractNumber: string;
    jobPost: { id: string; title: string; workDate: string };
  };
  payer: { id: string; name: string };
  payee: { id: string; name: string };
}

export default function PaymentsPage() {
  const { user } = useAuth();
  const [payments, setPayments] = useState<PaymentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [registerTarget, setRegisterTarget] = useState<PaymentItem | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [payMethod, setPayMethod] = useState('계좌이체');
  const [payMemo, setPayMemo] = useState('');

  const [disputeTarget, setDisputeTarget] = useState<PaymentItem | null>(null);
  const [disputeReason, setDisputeReason] = useState('');
  const [evidenceUrl, setEvidenceUrl] = useState('');

  const loadPayments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<PaymentItem[]>('/payments/me', { method: 'GET', auth: 'user' });
      setPayments(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '급여 내역을 불러오지 못했습니다.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  const handleViewAccount = async (paymentId: string) => {
    setError(null);
    try {
      const info = await apiRequest<{ payeeName: string; payeePhone: string; payMethod: string }>(
        `/payments/${paymentId}/account`,
        { method: 'GET', auth: 'user' },
      );
      setNotice(
        `[정산 정보 열람 완료 (감사 로그 기록됨)] 수령인: ${info.payeeName} (${info.payeePhone}) / 방식: ${info.payMethod}`,
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '정산 정보 열람에 실패했습니다.');
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!registerTarget) return;
    setError(null);
    try {
      await apiRequest(`/payments/${registerTarget.id}/register`, {
        method: 'POST',
        auth: 'user',
        body: JSON.stringify({ amount: Number(payAmount), payMethod, memo: payMemo || undefined }),
      });
      setRegisterTarget(null);
      setPayMemo('');
      setNotice('급여 지급 등록이 완료되었습니다. 구직자의 수령 확인을 기다립니다.');
      await loadPayments();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '급여 지급 등록에 실패했습니다.');
    }
  };

  const handleConfirm = async (paymentId: string) => {
    setError(null);
    try {
      await apiRequest(`/payments/${paymentId}/confirm`, {
        method: 'POST',
        auth: 'user',
        body: JSON.stringify({ isReceived: true, memo: '수령 확인 완료' }),
      });
      setNotice('급여 수령 확인이 완료되었습니다.');
      await loadPayments();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '수령 확인에 실패했습니다.');
    }
  };

  const handleDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disputeTarget || !disputeReason.trim()) return;
    setError(null);
    try {
      await apiRequest(`/payments/${disputeTarget.id}/dispute`, {
        method: 'POST',
        auth: 'user',
        body: JSON.stringify({
          reason: disputeReason,
          evidenceUrl: evidenceUrl || undefined,
        }),
      });
      setDisputeTarget(null);
      setDisputeReason('');
      setEvidenceUrl('');
      setNotice('미지급 이의제기가 접수되었습니다. 관리자 검토가 진행됩니다.');
      await loadPayments();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '이의제기 접수에 실패했습니다.');
    }
  };

  return (
    <MobileShell headerTitle="급여 지급 및 수령 확인">
      <div className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-lg font-bold text-slate-900">직접 급여 정산 관리</h1>
          <Link href="/work" className="text-xs font-semibold text-blue-600 hover:underline">
            근무 일정 →
          </Link>
        </div>

        <p className="text-xs text-slate-500">
          초기 버전은 구인자·구직자 간 직접 지급 방식이며, 정산 정보 열람 시 감사 이력이 기록됩니다.
        </p>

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
        ) : payments.length === 0 ? (
          <div className="py-12 text-center border border-dashed border-slate-200 rounded-2xl text-xs text-slate-500">
            급여 정산 내역이 없습니다.
          </div>
        ) : (
          <div className="space-y-3">
            {payments.map((p) => {
              const isPayer = user?.id === p.payerId;
              const isPayee = user?.id === p.payeeId;
              return (
                <article key={p.id} className="p-4 rounded-xl border border-slate-200 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-mono text-slate-500">
                        {p.contract?.contractNumber ?? ''}
                      </span>
                      <h2 className="text-sm font-bold text-slate-900 mt-0.5">
                        {p.contract?.jobPost?.title ?? '현장 근무 급여'}
                      </h2>
                    </div>
                    <span
                      className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full shrink-0 ${
                        p.status === PaymentStatus.CONFIRMED
                          ? 'bg-emerald-50 text-emerald-700'
                          : p.status === PaymentStatus.DISPUTED
                            ? 'bg-red-50 text-red-700'
                            : p.status === PaymentStatus.CONFIRM_PENDING
                              ? 'bg-blue-50 text-blue-700'
                              : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {p.status === PaymentStatus.CONFIRMED
                        ? '수령완료'
                        : p.status === PaymentStatus.DISPUTED
                          ? '이의제기'
                          : p.status === PaymentStatus.CONFIRM_PENDING
                            ? '수령확인대기'
                            : '지급대기'}
                    </span>
                  </div>

                  <div className="text-xs text-slate-600 space-y-0.5">
                    <p className="text-base font-extrabold text-slate-900">
                      {Number(p.amount ?? 0).toLocaleString()}원{' '}
                      <span className="text-xs font-normal">({p.payMethod ?? '계좌이체'})</span>
                    </p>
                    <p>
                      지급인(구인자): {p.payer?.name ?? '-'} · 수령인(구직자): {p.payee?.name ?? '-'}
                    </p>
                    {p.memo && <p className="text-slate-500">메모: {p.memo}</p>}
                  </div>

                  <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                    {isPayer && p.status !== PaymentStatus.CONFIRMED && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleViewAccount(p.id)}
                          className="px-3 h-9 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 flex items-center gap-1"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" /> 정산정보 열람
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRegisterTarget(p);
                            setPayAmount(p.amount);
                            setPayMethod(p.payMethod);
                          }}
                          className="flex-1 h-9 rounded-lg bg-blue-600 text-white text-xs font-semibold flex items-center justify-center gap-1"
                        >
                          <CreditCard className="w-3.5 h-3.5" /> 급여 지급 등록
                        </button>
                      </>
                    )}

                    {isPayee && p.status === PaymentStatus.CONFIRM_PENDING && (
                      <button
                        type="button"
                        onClick={() => handleConfirm(p.id)}
                        className="flex-1 h-9 rounded-lg bg-emerald-600 text-white text-xs font-semibold flex items-center justify-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> 급여 수령 확인
                      </button>
                    )}

                    {isPayee && p.status !== PaymentStatus.CONFIRMED && p.status !== PaymentStatus.DISPUTED && (
                      <button
                        type="button"
                        onClick={() => setDisputeTarget(p)}
                        className="px-3 h-9 rounded-lg border border-red-200 text-red-600 text-xs font-semibold flex items-center gap-1"
                      >
                        <AlertCircle className="w-3.5 h-3.5" /> 미지급 이의제기
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* 급여 지급 등록 모달 */}
        {registerTarget && (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
            <form onSubmit={handleRegister} className="w-full max-w-sm bg-white rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">직접 급여 지급 등록</h3>
              <input
                type="number"
                value={payAmount}
                onChange={(e) => setPayAmount(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs"
                required
              />
              <input
                type="text"
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value)}
                placeholder="지급 방식 (예: 계좌이체, 현금)"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs"
                required
              />
              <textarea
                rows={2}
                value={payMemo}
                onChange={(e) => setPayMemo(e.target.value)}
                placeholder="이체 메모 (선택)"
                className="w-full p-2.5 rounded-lg border border-slate-300 text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setRegisterTarget(null)}
                  className="h-10 rounded-xl border border-slate-300 text-xs font-semibold"
                >
                  취소
                </button>
                <button type="submit" className="h-10 rounded-xl bg-blue-600 text-white text-xs font-semibold">
                  지급 등록
                </button>
              </div>
            </form>
          </div>
        )}

        {/* 미지급 이의제기 모달 */}
        {disputeTarget && (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
            <form onSubmit={handleDispute} className="w-full max-w-sm bg-white rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">급여 미지급 이의제기 접수</h3>
              <textarea
                rows={3}
                value={disputeReason}
                onChange={(e) => setDisputeReason(e.target.value)}
                placeholder="미지급 사유 및 상세 내용을 입력해 주세요."
                className="w-full p-2.5 rounded-lg border border-slate-300 text-xs"
                required
              />
              <input
                type="url"
                value={evidenceUrl}
                onChange={(e) => setEvidenceUrl(e.target.value)}
                placeholder="증빙 자료 URL (선택)"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDisputeTarget(null)}
                  className="h-10 rounded-xl border border-slate-300 text-xs font-semibold"
                >
                  취소
                </button>
                <button type="submit" className="h-10 rounded-xl bg-red-600 text-white text-xs font-semibold">
                  이의제기 접수
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </MobileShell>
  );
}
