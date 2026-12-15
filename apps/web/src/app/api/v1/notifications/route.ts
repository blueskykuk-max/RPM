import { NextRequest } from 'next/server';
import { errorResponse, getAuthenticatedUser, okResponse } from '@/lib/server-auth';
import { dbListNotifications, isCloudDbEnabled } from '@/lib/vercel-db';

export async function GET(req: NextRequest) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return errorResponse('UNAUTHORIZED', '로그인이 필요합니다.', 401);
  }
  if (isCloudDbEnabled()) {
    const res = await dbListNotifications(user.id);
    return okResponse(res);
  }
  return okResponse({ items: [], unreadCount: 0 });
}
