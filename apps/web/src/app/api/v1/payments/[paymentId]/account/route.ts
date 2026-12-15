import { NextRequest } from 'next/server';
import { errorResponse, getAuthenticatedUser, okResponse } from '@/lib/server-auth';
import { dbListPaymentsForUser, isCloudDbEnabled } from '@/lib/vercel-db';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ paymentId: string }> },
) {
  const user = getAuthenticatedUser(req);
  if (!user) return errorResponse('UNAUTHORIZED', '로그인이 필요합니다.', 401);
  const { paymentId } = await context.params;
  if (isCloudDbEnabled()) {
    const list = await dbListPaymentsForUser(user.id);
    const target = list.find((p) => p.id === paymentId);
    if (!target) return errorResponse('PAYMENT_NOT_FOUND', '정산 내역을 찾을 수 없습니다.', 404);
    return okResponse({
      payeeName: target.payee.name,
      payeePhone: target.payee.phoneNumber,
      payMethod: target.payMethod,
    });
  }
  return errorResponse('PAYMENT_NOT_FOUND', '정산 내역을 찾을 수 없습니다.', 404);
}
