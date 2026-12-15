import { NextRequest } from 'next/server';
import { errorResponse, getAuthenticatedUser, okResponse } from '@/lib/server-auth';
import { dbGetContractById, isCloudDbEnabled } from '@/lib/vercel-db';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ contractId: string }> },
) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return errorResponse('UNAUTHORIZED', '로그인이 필요합니다.', 401);
  }
  const { contractId } = await context.params;
  if (isCloudDbEnabled()) {
    const contract = await dbGetContractById(contractId);
    if (!contract) {
      return errorResponse('CONTRACT_NOT_FOUND', '계약서를 찾을 수 없습니다.', 404);
    }
    return okResponse(contract);
  }
  return errorResponse('CONTRACT_NOT_FOUND', '계약서를 찾을 수 없습니다.', 404);
}
