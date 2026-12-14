import { NextRequest } from 'next/server';
import { ApplicationStatus } from '@rpm/shared';
import { errorResponse, getAuthenticatedUser, okResponse, verifyPayload } from '@/lib/server-auth';
import { dbListJobsByEmployer, isCloudDbEnabled } from '@/lib/vercel-db';
import {
  APPLICATIONS_COOKIE,
  readCustomJobsFromRequest,
  StoredVercelApplication,
} from '@/lib/vercel-jobs-store';

export async function GET(req: NextRequest) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return errorResponse('UNAUTHORIZED', '로그인이 필요합니다.', 401);
  }

  if (isCloudDbEnabled()) {
    const mine = await dbListJobsByEmployer(user.id);
    return okResponse({ items: mine, total: mine.length, page: 1, size: 20 });
  }

  let apps: StoredVercelApplication[] = [];
  const rawApps = req.cookies.get(APPLICATIONS_COOKIE)?.value;
  if (rawApps) {
    const verified = verifyPayload<{ items: StoredVercelApplication[] }>(rawApps);
    if (verified && Array.isArray(verified.items)) {
      apps = verified.items;
    }
  }

  const mine = readCustomJobsFromRequest(req)
    .filter((j) => j.employerId === user.id)
    .map((j) => {
      const jobApps = apps.filter(
        (a) => a.jobPostId === j.id && a.status !== ApplicationStatus.CANCELED,
      );
      const selected = jobApps.filter((a) => a.status === ApplicationStatus.SELECTED);
      return {
        ...j,
        _count: {
          applications: jobApps.length,
          selections: selected.length,
        },
      };
    });

  return okResponse({ items: mine, total: mine.length, page: 1, size: 20 });
}
