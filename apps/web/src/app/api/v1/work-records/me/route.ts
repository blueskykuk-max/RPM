import { NextRequest } from 'next/server';
import { errorResponse, getAuthenticatedUser, okResponse } from '@/lib/server-auth';
import { dbListWorkRecordsForUser, isCloudDbEnabled } from '@/lib/vercel-db';

export async function GET(req: NextRequest) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return errorResponse('UNAUTHORIZED', '로그인 후 근무 일정을 확인할 수 있습니다.', 401);
  }
  const status = req.nextUrl.searchParams.get('status') || undefined;
  if (isCloudDbEnabled()) {
    const items = await dbListWorkRecordsForUser(user.id, status);
    return okResponse(items);
  }
  return okResponse([]);
}
