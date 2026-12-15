export type StandardContractType =
  | 'CONSTRUCTION_DAILY'
  | 'FIXED_TERM'
  | 'PERMANENT'
  | 'PART_TIME';

export interface StandardContractMeta {
  type: StandardContractType;
  title: string;
  shortLabel: string;
  description: string;
}

export const STANDARD_CONTRACT_TYPES: StandardContractMeta[] = [
  {
    type: 'CONSTRUCTION_DAILY',
    title: '건설일용근로자 표준근로계약서',
    shortLabel: '건설일용',
    description: '건설·현장 일용직 (시간외·야간·휴일근로수당 명시)',
  },
  {
    type: 'FIXED_TERM',
    title: '표준근로계약서 (기간의 정함이 있는 경우)',
    shortLabel: '기간제·단기',
    description: '단기·일용·계약기간(시작일~종료일)이 정해진 일반 근로',
  },
  {
    type: 'PERMANENT',
    title: '표준근로계약서 (기간의 정함이 없는 경우)',
    shortLabel: '기간정함없음',
    description: '근로개시일만 기재하는 상시·정규 근로',
  },
  {
    type: 'PART_TIME',
    title: '단시간근로자 표준근로계약서',
    shortLabel: '단시간·알바',
    description: '요일별 근로시간·휴게시간 및 초과근로 가산임금률(50%↑) 명시',
  },
];

export interface StandardContractContent {
  contractType: StandardContractType;
  contractTitle: string;
  jobTitle: string;
  // 1. 근로계약기간
  startDate: string;
  endDate?: string;
  // 2. 근무장소
  workLocation: string;
  // 3. 업무의 내용(직종)
  jobDescription: string;
  // 4. 소정근로시간 및 휴게시간
  startTime: string;
  endTime: string;
  breakTimeText: string; // 예: "12:00 ~ 13:00 (60분)"
  // 5. 근무일 / 휴일 (단시간근로자는 요일별 근로시간 기재)
  workDaysText: string; // 예: "매일 단위 근무 (또는 주 5일)"
  weeklyHoliday: string; // 예: "해당자에 한함 (1주 소정근로일 개근 시 주 1일 유급)"
  partTimeSchedule?: string; // 단시간근로자 요일별 근로시간 요약
  // 6. 임금
  wageType: string; // DAILY | HOURLY | MONTHLY | PER_TASK
  wageAmount: number;
  bonusText: string; // 예: "없음" 또는 "있음 (100,000원)"
  allowancesText: string; // 기타 제수당 / 시간외·야간·휴일수당
  overtimeRatePercent?: number; // 단시간근로자 초과근로 가산임금률 (기본 50%)
  payDayRule: string;
  payMethod: string; // "근로자 명의 예금통장에 입금" | "근로자에게 직접 지급"
  // 7. 연차유급휴가
  annualLeaveClause: string;
  // 8. 사회보험 적용여부
  socialInsurance: {
    employment: boolean; // 고용보험
    industrialAccident: boolean; // 산재보험
    nationalPension: boolean; // 국민연금
    health: boolean; // 건강보험
  };
  // 당사자 정보
  employerCompanyName: string;
  employerAddress: string;
  employerName: string;
  employerPhone: string;
  workerAddress: string;
  workerName: string;
  workerPhone: string;
  contractDate: string;
  specialTerms?: string;
  // 법정 표준 조항 문구
  clauses: Array<{ title: string; body: string }>;
}

export function getContractMeta(type?: string): StandardContractMeta {
  return (
    STANDARD_CONTRACT_TYPES.find((c) => c.type === type) ?? STANDARD_CONTRACT_TYPES[1]
  );
}

export function buildStandardClauses(content: StandardContractContent): Array<{ title: string; body: string }> {
  const wageLabel =
    content.wageType === 'HOURLY'
      ? '시간급'
      : content.wageType === 'MONTHLY'
        ? '월급'
        : content.wageType === 'PER_TASK'
          ? '건별'
          : '일급';

  const periodLine =
    content.contractType === 'PERMANENT'
      ? `${content.startDate}부터 (기간의 정함이 없음)`
      : content.endDate && content.endDate !== content.startDate
        ? `${content.startDate}부터 ${content.endDate}까지`
        : `${content.startDate} (1일 단위 근로)`;

  const insuranceList = [
    content.socialInsurance.employment ? '☑ 고용보험' : '☐ 고용보험',
    content.socialInsurance.industrialAccident ? '☑ 산재보험' : '☐ 산재보험',
    content.socialInsurance.nationalPension ? '☑ 국민연금' : '☐ 국민연금',
    content.socialInsurance.health ? '☑ 건강보험' : '☐ 건강보험',
  ].join('  ');

  const baseClauses: Array<{ title: string; body: string }> = [
    {
      title: content.contractType === 'PERMANENT' ? '제1조 (근로개시일)' : '제1조 (근로계약기간)',
      body: periodLine,
    },
    {
      title: '제2조 (근무장소)',
      body: content.workLocation || '사업주 지정 현장',
    },
    {
      title: content.contractType === 'CONSTRUCTION_DAILY' ? '제3조 (업무의 내용 · 직종)' : '제3조 (업무의 내용)',
      body: content.jobDescription || content.jobTitle,
    },
    {
      title:
        content.contractType === 'PART_TIME'
          ? '제4조 (근로일 및 근로일별 근로시간)'
          : '제4조 (소정근로시간 및 휴게시간)',
      body:
        content.contractType === 'PART_TIME' && content.partTimeSchedule
          ? `${content.partTimeSchedule}\n시업 ${content.startTime} ~ 종업 ${content.endTime} (휴게시간: ${content.breakTimeText})\n주휴일: ${content.weeklyHoliday}`
          : `${content.startTime} ~ ${content.endTime} (휴게시간: ${content.breakTimeText})`,
    },
  ];

  if (content.contractType !== 'PART_TIME') {
    baseClauses.push({
      title: '제5조 (근무일 / 휴일)',
      body: `${content.workDaysText} / 주휴일: ${content.weeklyHoliday}`,
    });
  }

  const wageBodyLines = [
    `• ${wageLabel}: ${Number(content.wageAmount || 0).toLocaleString()}원`,
    `• 상여금: ${content.bonusText || '없음'}`,
    `• 기타 제수당: ${content.allowancesText || '없음'}`,
  ];
  if (content.contractType === 'PART_TIME') {
    wageBodyLines.push(
      `• 초과근로 가산임금률: 통상임금의 ${content.overtimeRatePercent ?? 50}% 이상 (근로기준법 기준)`,
    );
  }
  wageBodyLines.push(`• 임금지급일: ${content.payDayRule} (휴일의 경우 전일 지급)`);
  wageBodyLines.push(`• 지급방법: ${content.payMethod}`);

  const nextIdx = baseClauses.length + 1;
  baseClauses.push(
    {
      title: `제${nextIdx}조 (임금)`,
      body: wageBodyLines.join('\n'),
    },
    {
      title: `제${nextIdx + 1}조 (연차유급휴가)`,
      body:
        content.annualLeaveClause ||
        (content.contractType === 'PART_TIME'
          ? '통상근로자의 근로시간에 비례하여 근로기준법에서 정하는 바에 따라 연차유급휴가를 부여함.'
          : '연차유급휴가는 근로기준법에서 정하는 바에 따라 부여함.'),
    },
    {
      title: `제${nextIdx + 2}조 (사회보험 적용여부)`,
      body: insuranceList,
    },
    {
      title: `제${nextIdx + 3}조 (근로계약서 교부)`,
      body: '사업주는 근로계약을 체결함과 동시에 본 계약서를 사본(전자문서 포함)하여 근로자의 교부 요구와 관계없이 근로자에게 교부함(근로기준법 제17조 이행).',
    },
    {
      title: `제${nextIdx + 4}조 (근로계약 등의 성실한 이행의무)`,
      body: '사업주와 근로자는 각자가 근로계약, 취업규칙, 단체협약을 지키고 성실하게 이행하여야 함.',
    },
    {
      title: `제${nextIdx + 5}조 (기타)`,
      body: content.specialTerms?.trim()
        ? `이 계약에 정함이 없는 사항은 근로기준법령에 의함.\n[특약사항] ${content.specialTerms.trim()}`
        : '이 계약에 정함이 없는 사항은 근로기준법령에 의함.',
    },
  );

  return baseClauses;
}
