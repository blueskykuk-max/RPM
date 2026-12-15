import { NextRequest } from 'next/server';
import { errorResponse, getAuthenticatedUser, okResponse } from '@/lib/server-auth';
import { dbMarkNotificationsRead, isCloudDbEnabled } from '@/lib/vercel-db';

export async function POST(req: NextRequest) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return errorResponse('UNAUTHORIZED', '로그인이 필요합니다.', 401);
  }
  const body = (await req.json().catch(() => null)) as { notificationId?: string } | null;
  if (isCloudDbEnabled()) {
    await dbMarkNotificationsRead(user.id, body?.notificationId);
  }
  return okResponse({ ok: true });
}
