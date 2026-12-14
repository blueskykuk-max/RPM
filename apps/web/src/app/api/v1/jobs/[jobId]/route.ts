import { NextRequest } from 'next/server';
import { errorResponse, okResponse } from '@/lib/server-auth';
import { VERCEL_SAMPLE_JOBS } from '@/lib/vercel-jobs-store';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ jobId: string }> },
) {
  const { jobId } = await context.params;
  const found = VERCEL_SAMPLE_JOBS.find((j) => j.id === jobId);
  if (!found) {
    return errorResponse('JOB_NOT_FOUND', '구인정보를 찾을 수 없습니다.', 404);
  }
  return okResponse({
    ...found,
    payDayRule: '당일 지급',
    payMethod: '계좌이체',
    employer: { id: 'demo-employer-001', name: '김사장 (데모)' },
    requirements: [],
    _count: { applications: 0, selections: 0 },
  });
}
