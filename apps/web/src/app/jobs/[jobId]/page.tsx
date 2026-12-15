'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ApplicationStatus, ContractStatus, JobPostStatus, WageType } from '@rpm/shared';
import { Calendar, CalendarCheck2, CheckCircle2, Clock, FileCheck2, FileSignature, MapPin, MessageCircle, Users, XCircle } from 'lucide-react';
import { MobileShell } from '@/components/layout/MobileShell';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError, apiRequest } from '@/lib/api-client';

interface JobDetail {
  id: string;
  employerId: string;
  title: string;
  description: string;
  workDate: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  recruitCount: number;
  wageType: WageType;
  wageAmount: number;
  payDayRule: string;
  payMethod: string;
  beginnerOk: boolean;
  mealProvided: boolean;
  transportSupport: boolean;
  status: JobPostStatus;
  category: { name: string };
  location?: { address: string; detailAddress?: string | null } | null;
  employer: {
    id: string;
    name: string;
    employerProfile?: { businessName?: string | null; averageRating: number; paymentConfirmRate: number } | null;
  };
  _count: { applications: number; selections: number };
}

interface ApplicantItem {
  id: string;
  status: ApplicationStatus;
  message: string | null;
  createdAt: string;
  contract?: { id: string; status: ContractStatus } | null;
  worker: {
    id: string;
    name: string;
    phoneNumber: string;
    isVerified: boolean;
    workerProfile?: {
      bio?: string | null;
      careerSummary?: string | null;
      averageRating: number;
      completedCount: number;
    } | null;
  };
}

interface WorkerMyApp {
  id: string;
  status: ApplicationStatus;
  displayStatus?: string;
  contract?: {
    id: string;
    status: ContractStatus;
    contractNumber: string;
    currentVersion: number;
  } | null;
  jobPost: { id: string };
}

function getKoreanAppStatus(
  status: ApplicationStatus,
  contractStatus?: ContractStatus | null,
): { label: string; cls: string } {
  if (status !== ApplicationStatus.CANCELED && status !== ApplicationStatus.REJECTED) {
    if (contractStatus === ContractStatus.SIGNED || status === ApplicationStatus.CONTRACTED) {
      return { label: '계약체결', cls: 'bg-emerald-600 text-white' };
    }
    if (contractStatus === ContractStatus.REJECTED) {
      return { label: '계약요청(수정요청)', cls: 'bg-amber-50 text-amber-700 border border-amber-200' };
    }
    if (
      contractStatus === ContractStatus.SENT ||
      contractStatus === ContractStatus.DRAFT ||
      contractStatus === ContractStatus.AMENDED
    ) {
      return { label: '계약요청', cls: 'bg-blue-50 text-blue-700 border border-blue-200' };
    }
  }
  switch (status) {
    case ApplicationStatus.SELECTED:
      return { label: '선정됨', cls: 'bg-emerald-50 text-emerald-700 border border-emerald-200' };
    case ApplicationStatus.APPLIED:
      return { label: '지원완료', cls: 'bg-slate-100 text-slate-700' };
    case ApplicationStatus.REJECTED:
      return { label: '미선정', cls: 'bg-rose-50 text-rose-600' };
    case ApplicationStatus.CANCELED:
      return { label: '취소', cls: 'bg-slate-100 text-slate-400' };
    default:
      return { label: '지원완료', cls: 'bg-slate-100 text-slate-700' };
  }
}

const WAGE_LABELS: Record<WageType, string> = {
  HOURLY: '시급',
  DAILY: '일급',
  PER_TASK: '건별',
};

export default function JobDetailPage() {
  const params = useParams<{ jobId: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const jobId = params.jobId;

  const [job, setJob] = useState<JobDetail | null>(null);
  const [applicants, setApplicants] = useState<ApplicantItem[]>([]);
  const [myApplication, setMyApplication] = useState<WorkerMyApp | null>(null);
  const [message, setMessage] = useState('');
  const [confirmSelectApp, setConfirmSelectApp] = useState<ApplicantItem | null>(null);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const isOwner = Boolean(user && job && user.id === job.employerId);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const detail = await apiRequest<JobDetail>(`/jobs/${jobId}`, { method: 'GET', auth: 'none' });
      setJob(detail);

      if (user && user.id === detail.employerId) {
        const list = await apiRequest<ApplicantItem[]>(`/jobs/${jobId}/applications`, {
          method: 'GET',
          auth: 'user',
        });
        setApplicants(list);
        setMyApplication(null);
      } else if (user) {
        try {
          const myApps = await apiRequest<WorkerMyApp[]>('/applications/me', {
            method: 'GET',
            auth: 'user',
          });
          const activeApp =
            myApps.find((a) => a.jobPost.id === jobId && a.status !== ApplicationStatus.CANCELED) ??
            null;
          setMyApplication(activeApp);
        } catch {
          setMyApplication(null);
        }
      } else {
        setMyApplication(null);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '공고 정보를 불러오지 못했습니다.');
    } finally {
      setLoading(false);
    }
  }, [jobId, user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      router.push('/auth/login');
      return;
    }
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      await apiRequest(`/jobs/${jobId}/applications`, {
        method: 'POST',
        auth: 'user',
        body: JSON.stringify({ message: message || undefined }),
      });
      setNotice('구직 신청이 완료되었습니다! 구직내역 탭에서 진행 상태를 확인하세요.');
      setMessage('');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '구직 신청에 실패했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSelect = async (applicationId: string) => {
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ jobAutoClosed: boolean }>(
        `/applications/${applicationId}/select`,
        { method: 'POST', auth: 'user' },
      );
      setConfirmSelectApp(null);
      setNotice(
        res.jobAutoClosed
          ? '작업자 선정이 완료되었으며 모집 인원이 충족되어 공고가 자동 마감되었습니다.'
          : '작업자 선정이 완료되었습니다.',
      );
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '작업자 선정에 실패했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReject = async (applicationId: string) => {
    setError(null);
    try {
      await apiRequest(`/applications/${applicationId}/reject`, {
        method: 'POST',
        auth: 'user',
      });
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '미선정 처리에 실패했습니다.');
    }
  };

  const handleStartChat = async (targetUserId: string, targetUserName?: string) => {
    if (!user) {
      router.push('/auth/login');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const room = await apiRequest<{ id: string }>('/chats', {
        method: 'POST',
        auth: 'user',
        body: JSON.stringify({
          targetUserId,
          targetUserName,
          jobPostId: job?.id,
        }),
      });
      router.push(`/chat?roomId=${encodeURIComponent(room.id)}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '채팅방 연결에 실패했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateContract = (app: ApplicantItem) => {
    if (!job) return;
    const qs = new URLSearchParams({
      jobPostId: job.id,
      workerId: app.worker.id,
      workerName: app.worker.name,
      workerPhone: app.worker.phoneNumber,
    });
    router.push(`/contracts/new?${qs.toString()}`);
  };

  return (
    <MobileShell headerTitle="구인 상세">
      <div className="p-5 space-y-5">
        {loading ? (
          <div className="py-16 text-center text-sm text-slate-400">불러오는 중...</div>
        ) : !job ? (
          <div className="py-16 text-center text-sm text-slate-500">공고를 찾을 수 없습니다.</div>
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

            {/* 공고 헤더 */}
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-blue-600">{job.category.name}</span>
                <span
                  className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                    job.status === JobPostStatus.OPEN
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {job.status === JobPostStatus.OPEN ? '모집중' : '모집마감'}
                </span>
              </div>
              <h1 className="text-lg font-bold text-slate-900">{job.title}</h1>
              <p className="text-xl font-extrabold text-blue-600">
                {WAGE_LABELS[job.wageType]} {job.wageAmount.toLocaleString()}원
              </p>
            </section>

            {/* 핵심 조건 */}
            <section className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs text-slate-700">
              <p className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-slate-500" />
                작업일: <strong>{job.workDate.slice(0, 10)}</strong>
              </p>
              <p className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-slate-500" />
                근무시간: <strong>{job.startTime} ~ {job.endTime}</strong> (휴게 {job.breakMinutes}분)
              </p>
              <p className="flex items-center gap-2">
                <Users className="w-4 h-4 text-slate-500" />
                모집 인원: <strong>{job.recruitCount}명</strong> (지원 {job._count.applications}명 / 선정{' '}
                {job._count.selections}명)
              </p>
              {job.location && (
                <p className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-slate-500" />
                  장소: {job.location.address} {job.location.detailAddress ?? ''}
                </p>
              )}
              <p className="pt-1 border-t border-slate-200 text-slate-600">
                지급 조건: {job.payDayRule} ({job.payMethod})
              </p>
            </section>

            {/* 상세 내용 */}
            <section className="space-y-2">
              <h2 className="text-sm font-bold text-slate-900">상세 업무내용</h2>
              <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">{job.description}</p>
            </section>

            {/* 구인자 뷰: 지원자 목록 및 선정 */}
            {isOwner ? (
              <section className="space-y-3 pt-2 border-t border-slate-200">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900">지원자 관리 ({applicants.length}명)</h2>
                  <Link href="/jobs/manage" className="text-xs text-blue-600 hover:underline">
                    목록으로
                  </Link>
                </div>

                {applicants.length === 0 ? (
                  <p className="text-xs text-slate-500 py-6 text-center border border-dashed border-slate-200 rounded-xl">
                    아직 지원자가 없습니다.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {applicants.map((app) => (
                      <div key={app.id} className="p-4 rounded-xl border border-slate-200 space-y-2">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-sm font-bold text-slate-900">{app.worker.name}</p>
                            <p className="text-[11px] text-slate-500">{app.worker.phoneNumber}</p>
                          </div>
                          {(() => {
                            const badge = getKoreanAppStatus(app.status, app.contract?.status);
                            return (
                              <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${badge.cls}`}>
                                {badge.label}
                              </span>
                            );
                          })()}
                        </div>
                        {app.message && (
                          <p className="text-xs text-slate-700 bg-slate-50 p-2.5 rounded-lg">{app.message}</p>
                        )}
                        {app.status === ApplicationStatus.APPLIED && (
                          <div className="flex gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setConfirmSelectApp(app)}
                              className="flex-1 h-9 rounded-lg bg-blue-600 text-white text-xs font-semibold flex items-center justify-center gap-1"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> 작업자 선정
                            </button>
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => handleStartChat(app.worker.id, app.worker.name)}
                              className="px-3 h-9 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 text-xs font-semibold flex items-center gap-1"
                            >
                              <MessageCircle className="w-3.5 h-3.5" /> 채팅
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReject(app.id)}
                              className="px-3 h-9 rounded-lg border border-slate-300 text-slate-600 text-xs font-semibold flex items-center gap-1"
                            >
                              <XCircle className="w-3.5 h-3.5" /> 미선정
                            </button>
                          </div>
                        )}
                        {(app.status === ApplicationStatus.SELECTED ||
                          app.status === ApplicationStatus.CONTRACTED) && (
                          <div className="grid grid-cols-2 gap-2 pt-1.5">
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => handleStartChat(app.worker.id, app.worker.name)}
                              className="h-10 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                            >
                              <MessageCircle className="w-3.5 h-3.5" /> 1:1 채팅하기
                            </button>
                            {app.contract ? (
                              <Link
                                href={`/contracts/${app.contract.id}`}
                                className="h-10 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                              >
                                <FileCheck2 className="w-3.5 h-3.5" /> 전자계약서 보기
                              </Link>
                            ) : (
                              <button
                                type="button"
                                disabled={submitting}
                                onClick={() => handleCreateContract(app)}
                                className="h-10 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                              >
                                <FileSignature className="w-3.5 h-3.5" /> 전자근로계약서
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            ) : (
              /* 구직자 뷰: 구인자 채팅 문의 + 지원 폼 */
              <div className="space-y-4 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleStartChat(job.employerId, job.employer?.name)}
                  className="w-full h-11 rounded-xl border border-indigo-200 bg-indigo-50/80 hover:bg-indigo-100 text-indigo-700 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <MessageCircle className="w-4 h-4" /> 구인자에게 채팅으로 문의하기
                </button>

                {myApplication ? (
                  <section className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-bold text-slate-900">내 구직 진행 상태</h2>
                      {(() => {
                        const badge = getKoreanAppStatus(
                          myApplication.status,
                          myApplication.contract?.status,
                        );
                        return (
                          <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${badge.cls}`}>
                            {badge.label}
                          </span>
                        );
                      })()}
                    </div>

                    {myApplication.contract?.status === ContractStatus.SENT ? (
                      <div className="space-y-2.5">
                        <p className="text-xs text-blue-700 leading-relaxed">
                          구인자가 서명한 전자근로계약서가 도착했습니다. 계약 조건을 검토하고 전자서명을 진행해 주세요.
                        </p>
                        <Link
                          href={`/contracts/${myApplication.contract.id}`}
                          className="w-full h-11 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <FileSignature className="w-4 h-4" /> 전자계약서 검토 및 서명하기
                        </Link>
                      </div>
                    ) : myApplication.contract?.status === ContractStatus.SIGNED ? (
                      <div className="space-y-2.5">
                        <p className="text-xs text-emerald-700 leading-relaxed">
                          양측 전자서명이 완료되어 근로계약이 체결되었습니다.
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                          <Link
                            href={`/contracts/${myApplication.contract.id}`}
                            className="h-10 rounded-xl border border-emerald-200 bg-white text-emerald-700 text-xs font-bold flex items-center justify-center gap-1"
                          >
                            <FileCheck2 className="w-3.5 h-3.5" /> 체결 계약서 보기
                          </Link>
                          <Link
                            href="/work"
                            className="h-10 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center justify-center gap-1"
                          >
                            <CalendarCheck2 className="w-3.5 h-3.5" /> 근무 일정 확인
                          </Link>
                        </div>
                      </div>
                    ) : myApplication.contract?.status === ContractStatus.REJECTED ? (
                      <div className="space-y-2">
                        <p className="text-xs text-amber-700 leading-relaxed">
                          전자계약서에 대한 수정 요청(거절)이 전달되었습니다. 구인자의 재발송을 기다려 주세요.
                        </p>
                        <Link
                          href={`/contracts/${myApplication.contract.id}`}
                          className="w-full h-10 rounded-xl border border-amber-200 bg-white text-amber-700 text-xs font-bold flex items-center justify-center gap-1"
                        >
                          계약서 상세 확인
                        </Link>
                      </div>
                    ) : myApplication.status === ApplicationStatus.SELECTED ? (
                      <p className="text-xs text-emerald-700 leading-relaxed">
                        축하합니다! 작업자로 선정되었습니다. 구인자가 전자근로계약서를 발송하면 여기와 구직내역에서 바로 검토·서명할 수 있습니다.
                      </p>
                    ) : myApplication.status === ApplicationStatus.REJECTED ? (
                      <p className="text-xs text-slate-600 leading-relaxed">
                        아쉽게도 이번 공고에는 선정되지 않았습니다.
                      </p>
                    ) : (
                      <p className="text-xs text-slate-600 leading-relaxed">
                        이미 지원이 완료된 일자리입니다. 구인자의 선정 결과를 기다려 주세요.
                      </p>
                    )}

                    <div className="pt-1 text-right">
                      <Link href="/applications" className="text-xs font-semibold text-blue-600 hover:underline">
                        내 구직 신청 내역으로 이동 →
                      </Link>
                    </div>
                  </section>
                ) : (
                  <form onSubmit={handleApply} className="space-y-3">
                    <h2 className="text-sm font-bold text-slate-900">구직 신청하기</h2>
                    <textarea
                      rows={3}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="구인자에게 전달할 한마디(경력, 가능 사항 등)를 입력해 주세요."
                      disabled={job.status !== JobPostStatus.OPEN}
                      className="w-full p-3 rounded-xl border border-slate-300 text-xs disabled:bg-slate-100"
                    />
                    <button
                      type="submit"
                      disabled={submitting || job.status !== JobPostStatus.OPEN}
                      className="w-full h-12 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:bg-slate-300"
                    >
                      {job.status !== JobPostStatus.OPEN
                        ? '모집이 마감된 일자리입니다'
                        : submitting
                          ? '지원 처리 중...'
                          : '이 일자리에 지원하기'}
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* 최종 선정 확인 모달 */}
            {confirmSelectApp && (
              <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
                <div className="w-full max-w-sm bg-white rounded-2xl p-5 space-y-4 shadow-xl">
                  <h3 className="text-base font-bold text-slate-900">작업자 최종 선정 확인</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    <strong>{confirmSelectApp.worker.name}</strong>님을 작업자로 선정하시겠습니까? 선정 시
                    연락처가 공개되며 모집 인원이 충족되면 공고가 자동 마감됩니다.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmSelectApp(null)}
                      className="h-10 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700"
                    >
                      취소
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleSelect(confirmSelectApp.id)}
                      className="h-10 rounded-xl bg-blue-600 text-white text-xs font-semibold"
                    >
                      {submitting ? '처리 중...' : '최종 선정'}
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
