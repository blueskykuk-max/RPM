'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Check, FileSignature, Send, ShieldCheck } from 'lucide-react';
import { MobileShell } from '@/components/layout/MobileShell';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError, apiRequest } from '@/lib/api-client';
import {
  buildStandardClauses,
  getContractMeta,
  STANDARD_CONTRACT_TYPES,
  StandardContractContent,
  StandardContractType,
} from '@/lib/standard-contracts';

interface JobInfo {
  id: string;
  title: string;
  description: string;
  workDate: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  wageType: string;
  wageAmount: number;
  payDayRule: string;
  payMethod: string;
  category?: { name: string; code?: string };
  location?: { address: string; detailAddress?: string | null } | null;
}

function NewContractContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();

  const jobPostId = searchParams.get('jobPostId') ?? '';
  const workerId = searchParams.get('workerId') ?? '';
  const workerNameParam = searchParams.get('workerName') ?? '근로자';
  const workerPhoneParam = searchParams.get('workerPhone') ?? '';

  const [contractType, setContractType] = useState<StandardContractType>('FIXED_TERM');
  const [jobTitle, setJobTitle] = useState('');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [workLocation, setWorkLocation] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('18:00');
  const [breakTimeText, setBreakTimeText] = useState('12:00 ~ 13:00 (60분)');
  const [workDaysText, setWorkDaysText] = useState('매일 단위 근무 (또는 당일 1일 근무)');
  const [weeklyHoliday, setWeeklyHoliday] = useState('해당자에 한함 (1주 소정근로일 개근 시 주 1일 유급)');
  const [partTimeSchedule, setPartTimeSchedule] = useState('협의된 근로일 기준 (예: 주 3일 / 1일 6시간)');

  const [wageType, setWageType] = useState('DAILY');
  const [wageAmount, setWageAmount] = useState(150000);
  const [bonusText, setBonusText] = useState('없음');
  const [allowancesText, setAllowancesText] = useState('근로기준법에 따른 시간외·야간·휴일수당 별도 지급');
  const [overtimeRatePercent, setOvertimeRatePercent] = useState(50);
  const [payDayRule, setPayDayRule] = useState('당일 지급');
  const [payMethod, setPayMethod] = useState('근로자 명의 예금통장에 입금');

  const [socialInsurance, setSocialInsurance] = useState({
    employment: true,
    industrialAccident: true,
    nationalPension: false,
    health: false,
  });

  const [employerCompanyName, setEmployerCompanyName] = useState('');
  const [employerAddress, setEmployerAddress] = useState('');
  const [workerAddress, setWorkerAddress] = useState('');
  const [specialTerms, setSpecialTerms] = useState('');
  const [employerSignNow, setEmployerSignNow] = useState(true);

  const [loading, setLoading] = useState(Boolean(jobPostId));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!jobPostId) return;
    setLoading(true);
    apiRequest<JobInfo>(`/jobs/${jobPostId}`, { method: 'GET', auth: 'none' })
      .then((job) => {
        setJobTitle(job.title);
        setJobDescription(job.description || job.title);
        const wd = job.workDate.slice(0, 10);
        setStartDate(wd);
        setEndDate(wd);
        setStartTime(job.startTime);
        setEndTime(job.endTime);
        setBreakTimeText(`${job.breakMinutes}분 (근무 중 협의 휴게)`);
        setWageType(job.wageType);
        setWageAmount(job.wageAmount);
        setPayDayRule(job.payDayRule || '당일 지급');
        setPayMethod(
          job.payMethod?.includes('현금') ? '근로자에게 직접 지급' : '근로자 명의 예금통장에 입금',
        );
        const fullAddr = [job.location?.address, job.location?.detailAddress]
          .filter(Boolean)
          .join(' ');
        setWorkLocation(fullAddr);
        setEmployerAddress(fullAddr);

        // 건설/현장 업종이면 자동으로 건설일용근로자 표준근로계약서 기본 선택
        if (job.category?.code?.startsWith('CONST') || job.category?.name?.includes('건설')) {
          setContractType('CONSTRUCTION_DAILY');
        } else if (job.wageType === 'HOURLY') {
          setContractType('PART_TIME');
        }
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, [jobPostId]);

  const meta = getContractMeta(contractType);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!jobPostId || !workerId) {
      setError('공고 또는 구직자 정보가 누락되었습니다. 구인 상세에서 다시 진입해 주세요.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const baseContent: StandardContractContent = {
        contractType,
        contractTitle: meta.title,
        jobTitle: jobTitle.trim() || '일용직 근로계약',
        startDate,
        endDate: contractType === 'PERMANENT' ? undefined : endDate,
        workLocation: workLocation.trim(),
        jobDescription: jobDescription.trim(),
        startTime,
        endTime,
        breakTimeText,
        workDaysText,
        weeklyHoliday,
        partTimeSchedule: contractType === 'PART_TIME' ? partTimeSchedule : undefined,
        wageType,
        wageAmount: Number(wageAmount),
        bonusText,
        allowancesText,
        overtimeRatePercent: contractType === 'PART_TIME' ? Number(overtimeRatePercent) : undefined,
        payDayRule,
        payMethod,
        annualLeaveClause:
          contractType === 'PART_TIME'
            ? '통상근로자의 근로시간에 비례하여 근로기준법에서 정하는 바에 따라 연차유급휴가를 부여함.'
            : '연차유급휴가는 근로기준법에서 정하는 바에 따라 부여함.',
        socialInsurance,
        employerCompanyName: employerCompanyName.trim() || `${user?.name ?? '사업주'} 사업장`,
        employerAddress: employerAddress.trim() || workLocation.trim(),
        employerName: user?.name ?? '사업주',
        employerPhone: user?.phoneNumber ?? '',
        workerAddress: workerAddress.trim() || '근로자 기재 예정',
        workerName: workerNameParam,
        workerPhone: workerPhoneParam,
        contractDate: new Date().toISOString().slice(0, 10),
        specialTerms: specialTerms.trim() || undefined,
        clauses: [],
      };
      baseContent.clauses = buildStandardClauses(baseContent);

      const created = await apiRequest<{ id: string }>('/contracts', {
        method: 'POST',
        auth: 'user',
        body: JSON.stringify({
          jobPostId,
          workerId,
          workerName: workerNameParam,
          workerPhone: workerPhoneParam,
          contractType,
          contentJson: baseContent,
          employerSigned: employerSignNow,
        }),
      });

      router.push(`/contracts/${created.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '전자근로계약서 전송에 실패했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <MobileShell headerTitle="표준 전자근로계약서 작성">
      <form onSubmit={handleSubmit} className="p-5 space-y-5">
        <div className="space-y-1">
          <h1 className="text-lg font-extrabold text-slate-900 tracking-tight flex items-center gap-1.5">
            <FileSignature className="w-5 h-5 text-indigo-600" /> 표준 전자근로계약서 작성
          </h1>
          <p className="text-xs text-slate-500">
            고용노동부 표준근로계약서 4종 중 유형을 선택해 작성 후{' '}
            <strong className="text-slate-800">{workerNameParam}</strong>님에게 전송합니다.
          </p>
        </div>

        {loading && (
          <div className="p-3 rounded-xl bg-indigo-50 text-xs font-semibold text-indigo-700">
            공고 정보를 계약서에 자동으로 불러오는 중...
          </div>
        )}
        {error && (
          <div role="alert" className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}

        {/* 1. 계약 유형 선택 (4종 표준근로계약서) */}
        <section className="rpm-card p-4 space-y-3">
          <h2 className="text-xs font-extrabold text-slate-900">1. 표준근로계약서 유형 선택 *</h2>
          <div className="grid grid-cols-2 gap-2">
            {STANDARD_CONTRACT_TYPES.map((item) => {
              const selected = item.type === contractType;
              return (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => setContractType(item.type)}
                  className={`p-3 rounded-xl border text-left transition-all space-y-1 ${
                    selected
                      ? 'border-indigo-600 bg-indigo-50/90 shadow-xs'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className={`text-xs font-extrabold ${selected ? 'text-indigo-800' : 'text-slate-800'}`}>
                      {item.shortLabel}
                    </span>
                    {selected && <Check className="w-3.5 h-3.5 text-indigo-600" />}
                  </div>
                  <p className="text-[10px] text-slate-500 leading-snug">{item.description}</p>
                </button>
              );
            })}
          </div>
          <p className="text-[11px] font-bold text-indigo-700 bg-indigo-50/60 px-3 py-1.5 rounded-lg">
            선택 서식: {meta.title}
          </p>
        </section>

        {/* 2. 근로계약기간 · 근무장소 · 업무내용 */}
        <section className="rpm-card p-4 space-y-3">
          <h2 className="text-xs font-extrabold text-slate-900">2. 근로기간 · 장소 · 업무 내용</h2>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                {contractType === 'PERMANENT' ? '근로개시일' : '계약 시작일'}
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
                className="rpm-input h-10 px-3 text-xs"
              />
            </div>
            {contractType !== 'PERMANENT' && (
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">계약 종료일</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  required
                  className="rpm-input h-10 px-3 text-xs"
                />
              </div>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">근무 장소 *</label>
            <input
              type="text"
              value={workLocation}
              onChange={(e) => setWorkLocation(e.target.value)}
              required
              placeholder="예: 서울 강서구 가양역 인근 현장"
              className="rpm-input h-10 px-3 text-xs"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">업무의 내용 (직종) *</label>
            <textarea
              rows={2}
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              required
              className="rpm-input p-3 text-xs"
            />
          </div>
        </section>

        {/* 3. 소정근로시간 · 휴게시간 · 근무일 */}
        <section className="rpm-card p-4 space-y-3">
          <h2 className="text-xs font-extrabold text-slate-900">3. 소정근로시간 · 휴게시간 · 휴일</h2>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">시업 시각</label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="rpm-input h-10 px-3 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">종업 시각</label>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="rpm-input h-10 px-3 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">휴게시간</label>
            <input
              type="text"
              value={breakTimeText}
              onChange={(e) => setBreakTimeText(e.target.value)}
              className="rpm-input h-10 px-3 text-xs"
            />
          </div>

          {contractType === 'PART_TIME' ? (
            <div>
              <label className="block text-[11px] font-bold text-indigo-700 mb-1">
                근로일 및 요일별 근로시간 (단시간근로자 필수)
              </label>
              <input
                type="text"
                value={partTimeSchedule}
                onChange={(e) => setPartTimeSchedule(e.target.value)}
                placeholder="예: 매주 월·수·금 1일 6시간 (09:00~16:00)"
                className="rpm-input h-10 px-3 text-xs"
              />
            </div>
          ) : (
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">근무일</label>
              <input
                type="text"
                value={workDaysText}
                onChange={(e) => setWorkDaysText(e.target.value)}
                className="rpm-input h-10 px-3 text-xs"
              />
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">주휴일</label>
            <input
              type="text"
              value={weeklyHoliday}
              onChange={(e) => setWeeklyHoliday(e.target.value)}
              className="rpm-input h-10 px-3 text-xs"
            />
          </div>
        </section>

        {/* 4. 임금 및 수당 */}
        <section className="rpm-card p-4 space-y-3">
          <h2 className="text-xs font-extrabold text-slate-900">4. 임금 · 수당 · 지급방법</h2>
          <div className="grid grid-cols-3 gap-2">
            <select
              value={wageType}
              onChange={(e) => setWageType(e.target.value)}
              className="rpm-input h-10 px-2.5 text-xs font-bold"
            >
              <option value="DAILY">일급</option>
              <option value="HOURLY">시간급</option>
              <option value="MONTHLY">월급</option>
              <option value="PER_TASK">건별</option>
            </select>
            <input
              type="number"
              min={1}
              value={wageAmount}
              onChange={(e) => setWageAmount(Number(e.target.value))}
              className="rpm-input col-span-2 h-10 px-3 text-xs font-bold tabular-nums"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">상여금</label>
              <input
                type="text"
                value={bonusText}
                onChange={(e) => setBonusText(e.target.value)}
                className="rpm-input h-10 px-3 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">임금지급일</label>
              <input
                type="text"
                value={payDayRule}
                onChange={(e) => setPayDayRule(e.target.value)}
                className="rpm-input h-10 px-3 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              기타 제수당 (시간외·야간·휴일근로수당 등)
            </label>
            <input
              type="text"
              value={allowancesText}
              onChange={(e) => setAllowancesText(e.target.value)}
              className="rpm-input h-10 px-3 text-xs"
            />
          </div>

          {contractType === 'PART_TIME' && (
            <div>
              <label className="block text-[11px] font-bold text-indigo-700 mb-1">
                초과근로 가산임금률 (%) — 법정 50% 이상
              </label>
              <input
                type="number"
                min={50}
                value={overtimeRatePercent}
                onChange={(e) => setOvertimeRatePercent(Number(e.target.value))}
                className="rpm-input h-10 px-3 text-xs font-bold tabular-nums"
              />
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">지급방법</label>
            <select
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value)}
              className="rpm-input h-10 px-3 text-xs"
            >
              <option value="근로자 명의 예금통장에 입금">근로자 명의 예금통장에 입금</option>
              <option value="근로자에게 직접 지급">근로자에게 직접 지급</option>
            </select>
          </div>
        </section>

        {/* 5. 사회보험 적용여부 & 사업주 정보 & 특약 */}
        <section className="rpm-card p-4 space-y-3">
          <h2 className="text-xs font-extrabold text-slate-900">5. 사회보험 적용여부 · 사업주 정보</h2>
          <div className="grid grid-cols-2 gap-2 text-xs text-slate-700">
            {(
              [
                ['employment', '고용보험'],
                ['industrialAccident', '산재보험'],
                ['nationalPension', '국민연금'],
                ['health', '건강보험'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center gap-2 cursor-pointer p-2 rounded-lg bg-slate-50">
                <input
                  type="checkbox"
                  checked={socialInsurance[key]}
                  onChange={(e) =>
                    setSocialInsurance((prev) => ({ ...prev, [key]: e.target.checked }))
                  }
                  className="w-4 h-4 accent-indigo-600"
                />
                <span className="font-semibold">{label}</span>
              </label>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={employerCompanyName}
              onChange={(e) => setEmployerCompanyName(e.target.value)}
              placeholder="사업체명 (예: 가양 식당)"
              className="rpm-input h-10 px-3 text-xs"
            />
            <input
              type="text"
              value={employerAddress}
              onChange={(e) => setEmployerAddress(e.target.value)}
              placeholder="사업장 주소"
              className="rpm-input h-10 px-3 text-xs"
            />
          </div>

          <input
            type="text"
            value={workerAddress}
            onChange={(e) => setWorkerAddress(e.target.value)}
            placeholder="근로자 주소 (선택)"
            className="rpm-input h-10 px-3 text-xs"
          />

          <textarea
            rows={2}
            value={specialTerms}
            onChange={(e) => setSpecialTerms(e.target.value)}
            placeholder="특약사항 (선택: 안전장비 착용, 복장 안내 등)"
            className="rpm-input p-3 text-xs"
          />

          <label className="flex items-start gap-2 p-3 rounded-xl bg-indigo-50/70 border border-indigo-200/70 cursor-pointer">
            <input
              type="checkbox"
              checked={employerSignNow}
              onChange={(e) => setEmployerSignNow(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-indigo-600"
            />
            <span className="text-[11px] text-indigo-900 leading-relaxed">
              <strong className="flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" /> 사업주 전자서명 포함하여 구직자에게 전송
              </strong>
              구직자가 내용을 확인하고 수용(서명)하면 즉시 계약이 최종 체결됩니다.
            </span>
          </label>
        </section>

        <button
          type="submit"
          disabled={submitting}
          className="rpm-btn-primary w-full h-12 rounded-xl text-sm font-bold flex items-center justify-center gap-1.5"
        >
          <Send className="w-4 h-4" />{' '}
          {submitting ? '계약서 전송 중...' : `${workerNameParam}님에게 전자근로계약서 전송`}
        </button>
      </form>
    </MobileShell>
  );
}

export default function NewContractPage() {
  return (
    <Suspense
      fallback={
        <MobileShell headerTitle="표준 전자근로계약서 작성">
          <div className="p-6 text-center text-xs text-slate-400">계약서 서식을 불러오는 중...</div>
        </MobileShell>
      }
    >
      <NewContractContent />
    </Suspense>
  );
}
