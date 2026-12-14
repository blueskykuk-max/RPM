import { NextRequest } from 'next/server';
import { JobPostStatus } from '@rpm/shared';
import { errorResponse, getAuthenticatedUser, okResponse } from '@/lib/server-auth';
import { readCustomJobsFromRequest, writeCustomJobsToResponse } from '@/lib/vercel-jobs-store';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ jobId: string }> },
) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return errorResponse('UNAUTHORIZED', '로그인이 필요합니다.', 401);
  }
  const { jobId } = await context.params;
  const jobs = readCustomJobsFromRequest(req);
  const idx = jobs.findIndex((j) => j.id === jobId && j.employerId === user.id);
  if (idx < 0) {
    return errorResponse('JOB_NOT_FOUND', '공고를 찾을 수 없습니다.', 404);
  }
  jobs[idx] = { ...jobs[idx], status: JobPostStatus.CLOSED };
  const res = okResponse(jobs[idx]);
  writeCustomJobsToResponse(res, jobs, req);
  return res;
}
