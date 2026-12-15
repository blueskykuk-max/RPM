'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ContractStatus } from '@rpm/shared';
import { Download, Edit3, FileCheck, FileText, PenTool, RotateCcw, Send, XCircle } from 'lucide-react';
import { MobileShell } from '@/components/layout/MobileShell';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError, apiRequest, getApiBaseUrl, tokenStorage } from '@/lib/api-client';
import {
  buildStandardClauses,
  getContractMeta,
  type StandardContractContent,
  type StandardContractType,
} from '@/lib/standard-contracts';

interface ContractDetail {
  id: string;
  jobPostId?: string;
  contractNumber: string;
  contractType: string;
  status: ContractStatus;
  currentVersion: number;
  signedAt: string | null;
  employerId: string;
  workerId: string;
  employer: { id: string; name: string; phoneNumber: string };
  worker: { id: string; name: string; phoneNumber: string };
  versions: Array<{
    id: string;
    version: number;
    contentJson: Record<string, unknown>;
    contentHash: string;
    amendReason?: string | null;
    createdAt: string;
  }>;
  signatures: Array<{
    id: string;
    version: number;
    signerRole: string;
    contentHash: string;
    signedAt: string;
  }>;
  documents: Array<{ id: string; version: number; fileHash: string; createdAt: string }>;
}

export default function ContractDetailPage() {
  const params = useParams<{ contractId: string }>();
  const { user } = useAuth();
  const contractId = params.contractId;

  const [contract, setContract] = useState<ContractDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Canvas 전자서명 패드
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasSignature, setHasSignature] = useState(false);

  // 거절 / 변경계약 모달 상태
  const [rejectReason, setRejectReason] = useState('');
  const [showReject, setShowReject] = useState(false);
  const [showAmend, setShowAmend] = useState(false);
  const [amendReason, setAmendReason] = useState('');
  const [amendWage, setAmendWage] = useState('');

  const loadContract = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<ContractDetail>(`/contracts/${contractId}`, {
        method: 'GET',
        auth: 'user',
      });
      setContract(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '계약서를 불러오지 못했습니다.');
    } finally {
      setLoading(false);
    }
  }, [contractId]);

  useEffect(() => {
    loadContract();
  }, [loadContract]);

  const getPos = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    if ('touches' in e) {
      return {
        x: e.touches[0].clientX - rect.left,
        y: e.touches[0].clientY - rect.top,
      };
    }
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const startDraw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPos(e);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    setIsDrawing(true);
    setHasSignature(true);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const endDraw = () => setIsDrawing(false);

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    setHasSignature(false);
  };

  const getSignatureBase64 = (): string => {
    if (!canvasRef.current || !hasSignature) return '';
    return canvasRef.current.toDataURL('image/png');
  };

  const handleEmployerSend = async () => {
    const sig = getSignatureBase64();
    if (!sig) {
      setError('먼저 아래 서명 패드에 자필 서명을 입력해 주세요.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await apiRequest(`/contracts/${contractId}/send`, {
        method: 'POST',
        auth: 'user',
        body: JSON.stringify({ signatureData: sig, deviceInfo: navigator.userAgent }),
      });
      setNotice('구인자 서명 및 계약서 발송이 완료되었습니다.');
      clearCanvas();
      await loadContract();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '발송에 실패했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleWorkerSign = async () => {
    const sig = getSignatureBase64();
    if (!sig) {
      setError('먼저 아래 서명 패드에 자필 서명을 입력해 주세요.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await apiRequest(`/contracts/${contractId}/sign`, {
        method: 'POST',
        auth: 'user',
        body: JSON.stringify({ signatureData: sig, deviceInfo: navigator.userAgent }),
      });
      setNotice('전자서명이 완료되어 계약이 체결되고 불변 PDF가 생성되었습니다.');
      clearCanvas();
      await loadContract();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '서명에 실패했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReject = async () => {
    if (!rejectReason.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      await apiRequest(`/contracts/${contractId}/reject`, {
        method: 'POST',
        auth: 'user',
        body: JSON.stringify({ reason: rejectReason }),
      });
      setShowReject(false);
      setRejectReason('');
      setNotice('수정 요청(거절)이 구인자에게 전달되었습니다.');
      await loadContract();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '거절 처리에 실패했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAmend = async () => {
    if (!amendReason.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      await apiRequest(`/contracts/${contractId}/amend`, {
        method: 'POST',
        auth: 'user',
        body: JSON.stringify({
          amendReason,
          ...(amendWage ? { wageAmount: Number(amendWage) } : {}),
        }),
      });
      setShowAmend(false);
      setAmendReason('');
      setAmendWage('');
      setNotice('변경계약 신규 버전이 생성되었습니다. 재서명 및 발송을 진행해 주세요.');
      await loadContract();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '변경계약 생성에 실패했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadPdf = async () => {
    const token = tokenStorage.getAccessToken();
    const res = await fetch(`${getApiBaseUrl()}/contracts/${contractId}/document`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      setError('PDF 다운로드에 실패했습니다.');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${contract?.contractNumber ?? 'contract'}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const isEmployer = Boolean(user && contract && user.id === contract.employerId);
  const isWorker = Boolean(user && contract && user.id === contract.workerId);
  const latestVersion = contract?.versions[0];
  const content = (latestVersion?.contentJson ?? {}) as Record<string, unknown>;
  const workLocation = String(content.workLocation ?? content.workAddress ?? '');
  const resolvedContractType = (
    (content.contractType as StandardContractType | undefined) ??
    (contract?.contractType as StandardContractType | undefined) ??
    'FIXED_TERM'
  );
  const contractMeta = getContractMeta(resolvedContractType);
  const rejectReasonText = String(content.rejectReason ?? '');
  const employerSigned = Boolean(contract?.signatures.some((s) => s.signerRole === 'EMPLOYER'));
  const workerSigned = Boolean(contract?.signatures.some((s) => s.signerRole === 'WORKER'));

  const resolvedClauses: Array<{ title: string; body: string }> = (() => {
    const raw = content.clauses;
    if (Array.isArray(raw) && raw.length > 0) {
      return raw.map((item, idx) => {
        if (item && typeof item === 'object' && 'title' in item && 'body' in item) {
          const obj = item as { title: unknown; body: unknown };
          return { title: String(obj.title ?? `제${idx + 1}조`), body: String(obj.body ?? '') };
        }
        return { title: `제${idx + 1}조`, body: String(item ?? '') };
      });
    }
    if (!contract) return [];
    const fallbackContent: StandardContractContent = {
      contractType: resolvedContractType,
      contractTitle: contractMeta.title,
      jobTitle: String(content.jobTitle ?? ''),
      startDate: String(content.startDate ?? content.workDate ?? ''),
      endDate: String(content.endDate ?? content.workDate ?? ''),
      workLocation,
      jobDescription: String(content.jobDescription ?? content.jobTitle ?? ''),
      startTime: String(content.startTime ?? '09:00'),
      endTime: String(content.endTime ?? '18:00'),
      breakTimeText: String(content.breakTimeText ?? `휴게 ${String(content.breakMinutes ?? 60)}분`),
      workDaysText: String(content.workDaysText ?? '지정 작업일 근무'),
      weeklyHoliday: String(content.weeklyHoliday ?? '해당자에 한함 (1주 소정근로일 개근 시 주 1일 유급)'),
      wageType: String(content.wageType ?? 'DAILY'),
      wageAmount: Number(content.wageAmount ?? 0),
      bonusText: String(content.bonusText ?? '없음'),
      allowancesText: String(content.allowancesText ?? '해당 시 법정 가산수당 지급'),
      payDayRule: String(content.payDayRule ?? '당일 지급'),
      payMethod: String(content.payMethod ?? '근로자 명의 예금통장에 입금'),
      annualLeaveClause: String(content.annualLeaveClause ?? '근로기준법에서 정하는 바에 따라 부여함'),
      socialInsurance: (content.socialInsurance as StandardContractContent['socialInsurance']) ?? {
        employment: true,
        industrialAccident: true,
        nationalPension: false,
        health: false,
      },
      employerCompanyName: String(content.employerCompanyName ?? contract.employer.name),
      employerAddress: String(content.employerAddress ?? workLocation),
      employerName: String(content.employerName ?? contract.employer.name),
      employerPhone: String(content.employerPhone ?? contract.employer.phoneNumber),
      workerAddress: String(content.workerAddress ?? ''),
      workerName: String(content.workerName ?? contract.worker.name),
      workerPhone: String(content.workerPhone ?? contract.worker.phoneNumber),
      contractDate: String(content.contractDate ?? content.startDate ?? content.workDate ?? ''),
      specialTerms: String(content.specialTerms ?? ''),
      clauses: [],
    };
    return buildStandardClauses(fallbackContent);
  })();

  const statusLabel: Record<string, { label: string; cls: string }> = {
    DRAFT: { label: '작성중', cls: 'bg-slate-100 text-slate-700' },
    SENT: { label: '구직자 검토 대기', cls: 'bg-blue-50 text-blue-700' },
    SIGNED: { label: '계약 체결 완료', cls: 'bg-emerald-50 text-emerald-700' },
    REJECTED: { label: '수정 요청(거절)', cls: 'bg-red-50 text-red-700' },
    AMENDED: { label: '변경계약', cls: 'bg-amber-50 text-amber-700' },
  };
  const currentStatusBadge = statusLabel[contract?.status ?? ''] ?? {
    label: contract?.status ?? '',
    cls: 'bg-blue-50 text-blue-700',
  };

  const canEmployerSend =
    isEmployer &&
    contract &&
    (contract.status === ContractStatus.DRAFT ||
      contract.status === ContractStatus.REJECTED ||
      contract.status === ContractStatus.AMENDED ||
      (contract.status === ContractStatus.SENT && !employerSigned));
  const canWorkerSign = isWorker && contract?.status === ContractStatus.SENT;

  return (
    <MobileShell headerTitle="전자계약서 상세">
      <div className="p-5 space-y-5">
        {loading ? (
          <div className="py-12 text-center text-sm text-slate-400">불러오는 중...</div>
        ) : !contract ? (
          <div className="py-12 text-center text-sm text-slate-500">계약서를 찾을 수 없습니다.</div>
        ) : (
          <>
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

            {/* 거절 / 수정 요청 알림 배너 */}
            {contract.status === ContractStatus.REJECTED && (
              <div className="p-4 rounded-2xl bg-red-50 border border-red-200 space-y-2.5">
                <p className="text-xs font-bold text-red-800">구직자가 계약서를 거절(수정 요청)했습니다.</p>
                {rejectReasonText && (
                  <p className="text-xs text-red-700 bg-white/80 rounded-xl p-2.5 border border-red-100">
                    사유: {rejectReasonText}
                  </p>
                )}
                {isEmployer && contract.jobPostId && (
                  <Link
                    href={`/contracts/new?jobPostId=${contract.jobPostId}&workerId=${contract.workerId}&workerName=${encodeURIComponent(contract.worker.name)}&workerPhone=${encodeURIComponent(contract.worker.phoneNumber)}`}
                    className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> 계약서 수정 후 재발송
                  </Link>
                )}
              </div>
            )}

            {/* 표준근로계약서 헤더 & 기본 요약 */}
            <section className="p-4 rounded-2xl border border-slate-200 bg-white space-y-3 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono text-slate-500">
                  {contract.contractNumber} · v{contract.currentVersion}
                </span>
                <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${currentStatusBadge.cls}`}>
                  {currentStatusBadge.label}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-900 text-white space-y-1">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold text-blue-300">
                  <FileText className="w-3.5 h-3.5" />
                  고용노동부 표준근로계약서 서식
                </div>
                <h1 className="text-sm font-extrabold">{String(content.contractTitle ?? contractMeta.title)}</h1>
                <p className="text-[11px] text-slate-300">{String(content.jobTitle ?? '')}</p>
              </div>

              <p className="text-[11px] leading-relaxed text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100">
                <span className="font-bold text-slate-900">
                  {String(content.employerCompanyName ?? contract.employer.name)}
                </span>
                (이하 &ldquo;사업주&rdquo;라 함)과(와){' '}
                <span className="font-bold text-slate-900">{contract.worker.name}</span>
                (이하 &ldquo;근로자&rdquo;라 함)은 다음과 같이 근로계약을 체결한다.
              </p>

              <div className="text-xs text-slate-700 space-y-1.5 pt-2 border-t border-slate-100">
                <p>
                  <span className="text-slate-400">사업주(구인자):</span>{' '}
                  <span className="font-semibold">{contract.employer.name}</span> ({contract.employer.phoneNumber})
                </p>
                <p>
                  <span className="text-slate-400">근로자(구직자):</span>{' '}
                  <span className="font-semibold">{contract.worker.name}</span> ({contract.worker.phoneNumber})
                </p>
                <p>
                  <span className="text-slate-400">근무일시:</span>{' '}
                  {String(content.startDate ?? content.workDate ?? '')}
                  {content.endDate && String(content.endDate) !== String(content.startDate ?? content.workDate ?? '')
                    ? ` ~ ${String(content.endDate)}`
                    : ''}{' '}
                  {String(content.startTime ?? '')}~{String(content.endTime ?? '')} (
                  {String(content.breakTimeText ?? `휴게 ${String(content.breakMinutes ?? 0)}분`)})
                </p>
                <p className="font-bold text-slate-900">
                  급여: {String(content.wageType ?? 'DAILY') === 'HOURLY' ? '시급' : '일급'}{' '}
                  {Number(content.wageAmount ?? 0).toLocaleString()}원 ({String(content.payDayRule ?? '당일 지급')} /{' '}
                  {String(content.payMethod ?? '계좌이체')})
                </p>
                <p>
                  <span className="text-slate-400">근무장소:</span> {workLocation || '현장 주소 미기재'}
                </p>
              </div>
            </section>

            {/* 고용노동부 표준근로계약서 전체 조항 */}
            <section className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-extrabold text-slate-900">
                  표준근로계약서 조항 ({resolvedClauses.length}개 항목)
                </h2>
                <span className="text-[10px] font-semibold text-slate-500">{contractMeta.shortLabel}</span>
              </div>
              <div className="space-y-2.5">
                {resolvedClauses.map((clause, i) => (
                  <div key={i} className="p-3 rounded-xl bg-white border border-slate-200/80 space-y-1">
                    <h3 className="text-xs font-bold text-slate-900">{clause.title}</h3>
                    <p className="text-[11px] leading-relaxed text-slate-600 whitespace-pre-line">{clause.body}</p>
                  </div>
                ))}
              </div>

              {/* 당사자 서명 현황 요약 */}
              <div className="grid grid-cols-2 gap-2 pt-2">
                <div className="p-2.5 rounded-xl bg-white border border-slate-200 text-[11px]">
                  <p className="text-slate-400 font-semibold">사업주(구인자)</p>
                  <p className="font-bold text-slate-900 mt-0.5">{contract.employer.name}</p>
                  <p className={`mt-1 font-semibold ${employerSigned ? 'text-emerald-600' : 'text-amber-600'}`}>
                    {employerSigned ? '✓ 전자서명 완료' : '서명 대기'}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-white border border-slate-200 text-[11px]">
                  <p className="text-slate-400 font-semibold">근로자(구직자)</p>
                  <p className="font-bold text-slate-900 mt-0.5">{contract.worker.name}</p>
                  <p className={`mt-1 font-semibold ${workerSigned ? 'text-emerald-600' : 'text-blue-600'}`}>
                    {workerSigned ? '✓ 전자서명 완료' : contract.status === ContractStatus.REJECTED ? '✕ 거절됨' : '검토 · 서명 대기'}
                  </p>
                </div>
              </div>

              {latestVersion && (
                <p className="pt-2 border-t border-slate-200 text-[10px] font-mono text-slate-500 break-all">
                  SHA-256 무결성 해시: {latestVersion.contentHash}
                </p>
              )}
            </section>

            {/* 자필 전자서명 패드 */}
            {(canEmployerSend || canWorkerSign) && (
              <section className="space-y-2.5 p-4 rounded-2xl border border-blue-200 bg-blue-50/30">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-bold text-slate-900 flex items-center gap-1">
                    <PenTool className="w-3.5 h-3.5 text-blue-600" /> 자필 전자서명 패드
                  </h2>
                  <button
                    type="button"
                    onClick={clearCanvas}
                    className="text-[11px] text-slate-500 flex items-center gap-1 hover:text-slate-800"
                  >
                    <RotateCcw className="w-3 h-3" /> 지우기
                  </button>
                </div>
                <canvas
                  ref={canvasRef}
                  width={380}
                  height={140}
                  onMouseDown={startDraw}
                  onMouseMove={draw}
                  onMouseUp={endDraw}
                  onMouseLeave={endDraw}
                  onTouchStart={startDraw}
                  onTouchMove={draw}
                  onTouchEnd={endDraw}
                  className="w-full h-36 bg-white rounded-xl border border-slate-300 touch-none cursor-crosshair"
                />
                {canEmployerSend && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleEmployerSend}
                    className="w-full h-11 rounded-xl bg-blue-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Send className="w-4 h-4" /> 구인자 서명 및 계약서 발송
                  </button>
                )}
                {canWorkerSign && (
                  <div className="space-y-2">
                    <p className="text-[11px] text-slate-600">
                      위 표준근로계약서 내용을 확인하셨다면 자필 서명 후 <strong>계약 수용 및 체결</strong>을,
                      수정이 필요하면 <strong>계약 거절</strong>을 선택해 주세요.
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => setShowReject(true)}
                        className="h-11 rounded-xl border border-red-200 bg-white text-red-600 text-xs font-semibold flex items-center justify-center gap-1 hover:bg-red-50"
                      >
                        <XCircle className="w-3.5 h-3.5" /> 계약 거절
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={handleWorkerSign}
                        className="col-span-2 h-11 rounded-xl bg-emerald-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-emerald-700 disabled:opacity-60"
                      >
                        <FileCheck className="w-4 h-4" /> 계약 수용 및 서명 체결
                      </button>
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* 체결 완료 시 PDF 다운로드 및 변경계약 */}
            {contract.documents.length > 0 && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  className="h-11 rounded-xl bg-slate-900 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Download className="w-4 h-4" /> 불변 PDF 다운로드
                </button>
                <button
                  type="button"
                  onClick={() => setShowAmend(true)}
                  className="h-11 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Edit3 className="w-4 h-4" /> 변경계약 생성
                </button>
              </div>
            )}

            {/* 서명 및 버전 이력 */}
            <section className="space-y-2 pt-2 border-t border-slate-200 text-xs">
              <h2 className="font-bold text-slate-800">서명 및 버전 이력</h2>
              {contract.signatures.map((s) => (
                <div key={s.id} className="p-2.5 rounded-lg bg-slate-50 flex justify-between">
                  <span>
                    v{s.version} · {s.signerRole} 서명 완료
                  </span>
                  <span className="text-slate-500">{new Date(s.signedAt).toLocaleString('ko-KR')}</span>
                </div>
              ))}
              <div className="flex gap-2 pt-2">
                <Link href="/work" className="text-blue-600 font-semibold hover:underline">
                  근무 일정 확인 →
                </Link>
                <Link href="/payments" className="text-emerald-600 font-semibold hover:underline">
                  급여 지급 확인 →
                </Link>
              </div>
            </section>

            {/* 거절 모달 */}
            {showReject && (
              <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
                <div className="w-full max-w-sm bg-white rounded-2xl p-5 space-y-3">
                  <h3 className="text-sm font-bold text-slate-900">계약서 수정 요청 / 거절</h3>
                  <textarea
                    rows={3}
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="수정 요청 또는 거절 사유를 입력해 주세요."
                    className="w-full p-3 rounded-xl border border-slate-300 text-xs"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setShowReject(false)}
                      className="h-10 rounded-xl border border-slate-300 text-xs font-semibold"
                    >
                      취소
                    </button>
                    <button
                      type="button"
                      onClick={handleReject}
                      className="h-10 rounded-xl bg-red-600 text-white text-xs font-semibold"
                    >
                      거절 제출
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* 변경계약 모달 */}
            {showAmend && (
              <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
                <div className="w-full max-w-sm bg-white rounded-2xl p-5 space-y-3">
                  <h3 className="text-sm font-bold text-slate-900">변경계약 신규 버전 생성</h3>
                  <p className="text-[11px] text-slate-500">
                    기존 체결본(v{contract.currentVersion})은 불변 보존되며 신규 버전이 생성됩니다.
                  </p>
                  <input
                    type="text"
                    value={amendReason}
                    onChange={(e) => setAmendReason(e.target.value)}
                    placeholder="변경 사유 (필수)"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs"
                  />
                  <input
                    type="number"
                    value={amendWage}
                    onChange={(e) => setAmendWage(e.target.value)}
                    placeholder="조정 급여 금액 (선택)"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAmend(false)}
                      className="h-10 rounded-xl border border-slate-300 text-xs font-semibold"
                    >
                      취소
                    </button>
                    <button
                      type="button"
                      onClick={handleAmend}
                      className="h-10 rounded-xl bg-blue-600 text-white text-xs font-semibold"
                    >
                      신규 버전 생성
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </MobileShell>
  );
}
