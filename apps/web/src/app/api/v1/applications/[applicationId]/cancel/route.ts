import { NextRequest } from 'next/server';
import { ApplicationStatus } from '@rpm/shared';
import {
  errorResponse,
  getAuthenticatedUser,
  isHttpsRequest,
  okResponse,
  signPayload,
  verifyPayload,
} from '@/lib/server-auth';
import { APPLICATIONS_COOKIE, StoredVercelApplication } from '@/lib/vercel-jobs-store';
import { dbUpdateApplicationStatus, isCloudDbEnabled } from '@/lib/vercel-db';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ applicationId: string }> },
) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return errorResponse('UNAUTHORIZED', '로그인이 필요합니다.', 401);
  }

  const { applicationId } = await context.params;

  if (isCloudDbEnabled()) {
    const updated = await dbUpdateApplicationStatus(applicationId, ApplicationStatus.CANCELED);
    if (!updated) {
      return errorResponse('APPLICATION_NOT_FOUND', '지원 내역을 찾을 수 없습니다.', 404);
    }
    return okResponse(updated);
  }

  let list: StoredVercelApplication[] = [];
  const rawCookie = req.cookies.get(APPLICATIONS_COOKIE)?.value;
  if (rawCookie) {
    const verified = verifyPayload<{ items: StoredVercelApplication[] }>(rawCookie);
    if (verified && Array.isArray(verified.items)) {
      list = verified.items;
    }
  }

  const idx = list.findIndex((a) => a.id === applicationId && a.workerId === user.id);
  if (idx < 0) {
    return errorResponse('APPLICATION_NOT_FOUND', '지원 내역을 찾을 수 없습니다.', 404);
  }

  list[idx] = { ...list[idx], status: ApplicationStatus.CANCELED };
  const res = okResponse(list[idx]);
  res.cookies.set(APPLICATIONS_COOKIE, signPayload({ items: list }, 60 * 60 * 24 * 30), {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttpsRequest(req),
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}
