import { NextRequest } from 'next/server';
import { errorResponse, getAuthenticatedUser, okResponse } from '@/lib/server-auth';
import { dbRejectContract, isCloudDbEnabled } from '@/lib/vercel-db';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ contractId: string }> },
) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return errorResponse('UNAUTHORIZED', '로그인이 필요합니다.', 401);
  }
  const { contractId } = await context.params;
  const body = (await req.json().catch(() => null)) as { reason?: string } | null;
  const reason = (body?.reason ?? '').trim() || '계약 조건 수정 요청';

  if (isCloudDbEnabled()) {
    const updated = await dbRejectContract(contractId, user.id, reason);
    if (!updated) {
      return errorResponse('CONTRACT_NOT_FOUND', '계약서를 찾을 수 없습니다.', 404);
    }
    return okResponse(updated);
  }
  return errorResponse('CONTRACT_NOT_FOUND', '계약서를 찾을 수 없습니다.', 404);
}
