import { NextRequest } from 'next/server';
import { ApplicationStatus } from '@rpm/shared';
import {
  createNewUserId,
  errorResponse,
  getAuthenticatedUser,
  isHttpsRequest,
  okResponse,
  signPayload,
  verifyPayload,
} from '@/lib/server-auth';
import {
  dbCreateApplication,
  dbGetJobById,
  dbListApplicationsByJob,
  isCloudDbEnabled,
} from '@/lib/vercel-db';
import {
  APPLICATIONS_COOKIE,
  getAllVercelJobs,
  StoredVercelApplication,
} from '@/lib/vercel-jobs-store';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ jobId: string }> },
) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return errorResponse('UNAUTHORIZED', '로그인이 필요합니다.', 401);
  }
  const { jobId } = await context.params;
  if (isCloudDbEnabled()) {
    const applicants = await dbListApplicationsByJob(jobId);
    return okResponse(applicants);
  }
  let list: StoredVercelApplication[] = [];
  const rawCookie = req.cookies.get(APPLICATIONS_COOKIE)?.value;
  if (rawCookie) {
    const verified = verifyPayload<{ items: StoredVercelApplication[] }>(rawCookie);
    if (verified && Array.isArray(verified.items)) {
      list = verified.items;
    }
  }

  const applicants = list
    .filter((a) => a.jobPostId === jobId)
    .map((a) => ({
      id: a.id,
      status: a.status,
      message: a.message,
      createdAt: a.createdAt,
      worker: {
        id: a.workerId,
        name: user.name,
        phoneNumber: user.phoneNumber,
        isVerified: true,
        workerProfile: null,
      },
    }));

  return okResponse(applicants);
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ jobId: string }> },
) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return errorResponse('UNAUTHORIZED', '로그인 후 구직 신청이 가능합니다.', 401);
  }

  const { jobId } = await context.params;
  const body = (await req.json().catch(() => null)) as { message?: string } | null;

  if (isCloudDbEnabled()) {
    const dbJob = await dbGetJobById(jobId);
    if (!dbJob) {
      return errorResponse('JOB_NOT_FOUND', '구인정보를 찾을 수 없습니다.', 404);
    }
    const created = await dbCreateApplication({
      id: createNewUserId(),
      jobPostId: jobId,
      workerId: user.id,
      workerName: user.name,
      workerPhone: user.phoneNumber,
      message: body?.message ?? null,
    });
    if (!created) {
      return errorResponse('ALREADY_APPLIED', '이미 지원한 구인 공고입니다.', 409);
    }
    return okResponse(created, 201);
  }

  const job = getAllVercelJobs(req).find((j) => j.id === jobId);
  if (!job) {
    return errorResponse('JOB_NOT_FOUND', '구인정보를 찾을 수 없습니다.', 404);
  }

  let list: StoredVercelApplication[] = [];
  const rawCookie = req.cookies.get(APPLICATIONS_COOKIE)?.value;
  if (rawCookie) {
    const verified = verifyPayload<{ items: StoredVercelApplication[] }>(rawCookie);
    if (verified && Array.isArray(verified.items)) {
      list = verified.items;
    }
  }

  const already = list.find(
    (a) =>
      a.workerId === user.id &&
      a.jobPostId === jobId &&
      a.status !== ApplicationStatus.CANCELED,
  );
  if (already) {
    return errorResponse('ALREADY_APPLIED', '이미 지원한 구인 공고입니다.', 409);
  }

  const created: StoredVercelApplication = {
    id: createNewUserId(),
    workerId: user.id,
    jobPostId: jobId,
    status: ApplicationStatus.APPLIED,
    message: body?.message ?? null,
    createdAt: new Date().toISOString(),
  };

  list.unshift(created);
  const res = okResponse(created, 201);
  res.cookies.set(
    APPLICATIONS_COOKIE,
    signPayload({ items: list.slice(0, 20) }, 60 * 60 * 24 * 30),
    {
      httpOnly: true,
      sameSite: 'lax',
      secure: isHttpsRequest(req),
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
    },
  );
  return res;
}
