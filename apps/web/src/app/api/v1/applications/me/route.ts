import { NextRequest } from 'next/server';
import { errorResponse, getAuthenticatedUser, okResponse, verifyPayload } from '@/lib/server-auth';
import { dbListApplicationsByWorker, isCloudDbEnabled } from '@/lib/vercel-db';
import {
  APPLICATIONS_COOKIE,
  StoredVercelApplication,
  VERCEL_SAMPLE_JOBS,
} from '@/lib/vercel-jobs-store';

export async function GET(req: NextRequest) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return errorResponse('UNAUTHORIZED', '로그인 후 내 구직 신청 내역을 확인할 수 있습니다.', 401);
  }

  const statusFilter = req.nextUrl.searchParams.get('status') || '';
  if (isCloudDbEnabled()) {
    const mine = await dbListApplicationsByWorker(user.id, statusFilter || undefined);
    return okResponse(mine);
  }
  let list: StoredVercelApplication[] = [];
  const rawCookie = req.cookies.get(APPLICATIONS_COOKIE)?.value;
  if (rawCookie) {
    const verified = verifyPayload<{ items: StoredVercelApplication[] }>(rawCookie);
    if (verified && Array.isArray(verified.items)) {
      list = verified.items;
    }
  }

  const mine = list
    .filter((a) => a.workerId === user.id && (!statusFilter || a.status === statusFilter))
    .map((a) => {
      const job = VERCEL_SAMPLE_JOBS.find((j) => j.id === a.jobPostId) ?? VERCEL_SAMPLE_JOBS[0];
      return {
        id: a.id,
        status: a.status,
        message: a.message,
        createdAt: a.createdAt,
        jobPost: {
          id: job.id,
          title: job.title,
          workDate: job.workDate,
          startTime: job.startTime,
          endTime: job.endTime,
          wageType: job.wageType,
          wageAmount: job.wageAmount,
          category: { name: job.category.name },
          location: { address: job.location.address },
        },
      };
    });

  return okResponse(mine);
}
