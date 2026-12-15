import { NextRequest } from 'next/server';
import { errorResponse, getAuthenticatedUser, okResponse } from '@/lib/server-auth';
import { dbUpdatePaymentStatus, isCloudDbEnabled } from '@/lib/vercel-db';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ paymentId: string }> },
) {
  const user = getAuthenticatedUser(req);
  if (!user) return errorResponse('UNAUTHORIZED', '로그인이 필요합니다.', 401);
  const { paymentId } = await context.params;
  const body = (await req.json().catch(() => null)) as {
    amount?: number;
    payMethod?: string;
    memo?: string;
  } | null;
  if (isCloudDbEnabled()) {
    const updated = await dbUpdatePaymentStatus(paymentId, 'PAID_PENDING_CONFIRM', {
      amount: body?.amount,
      payMethod: body?.payMethod,
      memo: body?.memo,
    });
    if (!updated) return errorResponse('PAYMENT_NOT_FOUND', '정산 내역을 찾을 수 없습니다.', 404);
    return okResponse(updated);
  }
  return errorResponse('PAYMENT_NOT_FOUND', '정산 내역을 찾을 수 없습니다.', 404);
}
