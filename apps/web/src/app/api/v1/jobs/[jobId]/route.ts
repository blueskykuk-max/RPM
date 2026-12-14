import { NextRequest } from 'next/server';
import { JobPostStatus, WageType } from '@rpm/shared';
import { errorResponse, getAuthenticatedUser, okResponse } from '@/lib/server-auth';
import {
  dbGetJobById,
  dbUpdateJob,
  isCloudDbEnabled,
} from '@/lib/vercel-db';
import {
  findVercelCategory,
  readCustomJobsFromRequest,
  VERCEL_SAMPLE_JOBS,
  writeCustomJobsToResponse,
} from '@/lib/vercel-jobs-store';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ jobId: string }> },
) {
  const { jobId } = await context.params;
  if (isCloudDbEnabled()) {
    const dbJob = await dbGetJobById(jobId);
    if (!dbJob) {
      return errorResponse('JOB_NOT_FOUND', '구인정보를 찾을 수 없습니다.', 404);
    }
    return okResponse({
      ...dbJob,
      employer: { id: dbJob.employerId, name: dbJob.employerName },
      requirements: [],
      _count: { applications: 0, selections: 0 },
    });
  }
  const custom = readCustomJobsFromRequest(req).find((j) => j.id === jobId);
  if (custom) {
    return okResponse({
      ...custom,
      employer: { id: custom.employerId, name: custom.employerName },
      requirements: [],
      _count: { applications: 0, selections: 0 },
    });
  }

  const found = VERCEL_SAMPLE_JOBS.find((j) => j.id === jobId);
  if (!found) {
    return errorResponse('JOB_NOT_FOUND', '구인정보를 찾을 수 없습니다.', 404);
  }
  return okResponse({
    ...found,
    employerId: 'demo-employer-001',
    categoryId: found.category.id,
    payDayRule: '당일 지급',
    payMethod: '계좌이체',
    employer: { id: 'demo-employer-001', name: '김사장 (데모)' },
    requirements: [],
    _count: { applications: 0, selections: 0 },
  });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ jobId: string }> },
) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return errorResponse('UNAUTHORIZED', '로그인이 필요합니다.', 401);
  }

  const { jobId } = await context.params;
  const jobs = isCloudDbEnabled() ? [] : readCustomJobsFromRequest(req);
  const current = isCloudDbEnabled()
    ? await dbGetJobById(jobId)
    : jobs.find((j) => j.id === jobId && j.employerId === user.id) ?? null;
  if (!current || current.employerId !== user.id) {
    return errorResponse('JOB_NOT_FOUND', '수정할 구인정보를 찾을 수 없습니다.', 404);
  }
  const idx = jobs.findIndex((j) => j.id === jobId);

  const body = (await req.json().catch(() => null)) as {
    title?: string;
    categoryId?: string;
    description?: string;
    workDate?: string;
    startTime?: string;
    endTime?: string;
    breakMinutes?: number;
    recruitCount?: number;
    wageType?: WageType;
    wageAmount?: number;
    payDayRule?: string;
    payMethod?: string;
    beginnerOk?: boolean;
    mealProvided?: boolean;
    status?: JobPostStatus;
    location?: { address?: string; detailAddress?: string; latitude?: number; longitude?: number };
  } | null;

  const nextCategory = body?.categoryId ? findVercelCategory(body.categoryId) : current.category;
  const updated = {
    ...current,
    title: body?.title ?? current.title,
    categoryId: nextCategory.id,
    category: nextCategory,
    description: body?.description ?? current.description,
    workDate: body?.workDate ? body.workDate.slice(0, 10) : current.workDate,
    startTime: body?.startTime ?? current.startTime,
    endTime: body?.endTime ?? current.endTime,
    breakMinutes: body?.breakMinutes ?? current.breakMinutes,
    recruitCount: body?.recruitCount ?? current.recruitCount,
    wageType: body?.wageType ?? current.wageType,
    wageAmount: body?.wageAmount ?? current.wageAmount,
    payDayRule: body?.payDayRule ?? current.payDayRule,
    payMethod: body?.payMethod ?? current.payMethod,
    beginnerOk: body?.beginnerOk ?? current.beginnerOk,
    mealProvided: body?.mealProvided ?? current.mealProvided,
    status: body?.status ?? current.status,
    location: body?.location
      ? {
          address: body.location.address ?? current.location.address,
          detailAddress: body.location.detailAddress ?? current.location.detailAddress,
          latitude: body.location.latitude ?? current.location.latitude,
          longitude: body.location.longitude ?? current.location.longitude,
        }
      : current.location,
  };

  if (isCloudDbEnabled()) {
    const saved = await dbUpdateJob(updated);
    return okResponse(saved);
  }

  jobs[idx] = updated;
  const res = okResponse(updated);
  writeCustomJobsToResponse(res, jobs, req);
  return res;
}
