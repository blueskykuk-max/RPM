import { NextRequest } from 'next/server';
import { errorResponse, getAuthenticatedUser, okResponse } from '@/lib/server-auth';
import { dbListPaymentsForUser, isCloudDbEnabled } from '@/lib/vercel-db';

export async function GET(req: NextRequest) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return errorResponse('UNAUTHORIZED', '로그인 후 급여 정산 내역을 확인할 수 있습니다.', 401);
  }
  if (isCloudDbEnabled()) {
    const items = await dbListPaymentsForUser(user.id);
    return okResponse(items);
  }
  return okResponse([]);
}
