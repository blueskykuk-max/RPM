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
  const job = getAllVercelJobs(req).find((j) => j.id === jobId);
  if (!job) {
    return errorResponse('JOB_NOT_FOUND', '구인정보를 찾을 수 없습니다.', 404);
  }

  const body = (await req.json().catch(() => null)) as { message?: string } | null;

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
