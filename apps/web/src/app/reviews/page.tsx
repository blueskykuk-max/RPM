'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, Star } from 'lucide-react';
import { MobileShell } from '@/components/layout/MobileShell';
import { ApiError, apiRequest } from '@/lib/api-client';

interface ViolationItem {
  id: string;
  violationType: string;
  description: string;
  status: string;
  explanation: string | null;
  appealContent: string | null;
  reporter: { id: string; name: string };
  target: { id: string; name: string };
  createdAt: string;
}

const REVIEW_ITEMS = [
  { code: 'PUNCTUALITY', label: '시간 준수' },
  { code: 'ATTITUDE', label: '근무 태도 / 친절도' },
  { code: 'COMMUNICATION', label: '소통 원활성' },
  { code: 'QUALITY', label: '업무 완성도 / 조건 준수' },
  { code: 'SAFETY', label: '안전 수칙 준수' },
  { code: 'REHIRE', label: '재거래 의향' },
];

export default function ReviewsAndViolationsPage() {
  const [tab, setTab] = useState<'review' | 'violation'>('review');
  const [contractId, setContractId] = useState('');
  const [scores, setScores] = useState<Record<string, number>>({
    PUNCTUALITY: 5,
    ATTITUDE: 5,
    COMMUNICATION: 5,
    QUALITY: 5,
    SAFETY: 5,
    REHIRE: 5,
  });
  const [comment, setComment] = useState('');

  const [violations, setViolations] = useState<ViolationItem[]>([]);
  const [targetId, setTargetId] = useState('');
  const [violationType, setViolationType] = useState('NO_SHOW');
  const [description, setDescription] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadViolations = () => {
    apiRequest<ViolationItem[]>('/violations/me', { method: 'GET', auth: 'user' })
      .then(setViolations)
      .catch(() => undefined);
  };

  useEffect(() => {
    loadViolations();
  }, []);

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiRequest('/reviews', {
        method: 'POST',
        auth: 'user',
        body: JSON.stringify({
          contractId,
          items: REVIEW_ITEMS.map((it) => ({ itemCode: it.code, score: scores[it.code] })),
          comment: comment || undefined,
        }),
      });
      setNotice('상호 평가가 등록되었습니다. 상대방의 평균 평점에 즉시 반영됩니다.');
      setContractId('');
      setComment('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '평가 등록에 실패했습니다.');
    }
  };

  const handleSubmitViolation = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiRequest('/violations', {
        method: 'POST',
        auth: 'user',
        body: JSON.stringify({
          contractId: contractId || undefined,
          targetId,
          violationType,
          description,
        }),
      });
      setNotice('계약불이행 신고가 접수되었습니다. 관리자 사실관계 검토 후 처리됩니다.');
      setDescription('');
      loadViolations();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '신고 접수에 실패했습니다.');
    }
  };

  return (
    <MobileShell headerTitle="평가 및 신고">
      <div className="p-5 space-y-4">
        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100">
          <button
            type="button"
            onClick={() => setTab('review')}
            className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1 ${
              tab === 'review' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600'
            }`}
          >
            <Star className="w-3.5 h-3.5" /> 6개 항목 상호 평가
          </button>
          <button
            type="button"
            onClick={() => setTab('violation')}
            className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1 ${
              tab === 'violation' ? 'bg-white text-red-600 shadow-sm' : 'text-slate-600'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" /> 계약불이행 신고
          </button>
        </div>

        {error && (
          <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}
        {notice && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700">
            {notice}
          </div>
        )}

        {tab === 'review' ? (
          <form onSubmit={handleSubmitReview} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">계약 ID *</label>
              <input
                type="text"
                required
                value={contractId}
                onChange={(e) => setContractId(e.target.value)}
                placeholder="체결된 계약 ID 입력"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs"
              />
            </div>

            <div className="space-y-2.5 p-4 rounded-xl border border-slate-200">
              {REVIEW_ITEMS.map((item) => (
                <div key={item.code} className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700">{item.label}</span>
                  <div className="flex gap-1">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setScores((prev) => ({ ...prev, [item.code]: s }))}
                        className={`w-7 h-7 rounded-md text-xs font-bold ${
                          scores[item.code] >= s
                            ? 'bg-amber-400 text-white'
                            : 'bg-slate-100 text-slate-400'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <textarea
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="상세한 후기를 남겨 주세요 (선택)"
              className="w-full p-3 rounded-lg border border-slate-300 text-xs"
            />

            <button
              type="submit"
              className="w-full h-11 rounded-xl bg-blue-600 text-white text-xs font-semibold"
            >
              상호 평가 등록
            </button>
          </form>
        ) : (
          <div className="space-y-5">
            <form onSubmit={handleSubmitViolation} className="space-y-3 p-4 rounded-xl border border-slate-200">
              <p className="text-[11px] text-slate-500">
                신고만으로 자동 제재되지 않으며 관리자 검토 및 상대방 소명 절차를 거쳐 처리됩니다.
              </p>
              <input
                type="text"
                required
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
                placeholder="신고 대상자 ID"
                className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs"
              />
              <select
                value={violationType}
                onChange={(e) => setViolationType(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs"
              >
                <option value="NO_SHOW">무단 결근 (노쇼)</option>
                <option value="EARLY_LEAVE">무단 이탈 / 조퇴</option>
                <option value="UNPAID_WAGE">급여 미지급</option>
                <option value="CONDITION_BREACH">계약 조건 위반</option>
                <option value="ABUSE">욕설 / 폭언 / 부적절 행위</option>
              </select>
              <textarea
                rows={3}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="위반 사실 및 경위를 구체적으로 입력해 주세요."
                className="w-full p-2.5 rounded-lg border border-slate-300 text-xs"
              />
              <button
                type="submit"
                className="w-full h-10 rounded-xl bg-red-600 text-white text-xs font-semibold"
              >
                계약불이행 신고 접수
              </button>
            </form>

            <section className="space-y-2">
              <h2 className="text-xs font-bold text-slate-800">내 신고 / 피신고 내역 ({violations.length})</h2>
              {violations.map((v) => (
                <div key={v.id} className="p-3 rounded-xl border border-slate-200 text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="font-bold text-slate-900">{v.violationType}</span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-semibold">
                      {v.status}
                    </span>
                  </div>
                  <p className="text-slate-600">{v.description}</p>
                  <p className="text-[11px] text-slate-400">
                    신고자: {v.reporter.name} → 대상자: {v.target.name}
                  </p>
                </div>
              ))}
            </section>
          </div>
        )}
      </div>
    </MobileShell>
  );
}
