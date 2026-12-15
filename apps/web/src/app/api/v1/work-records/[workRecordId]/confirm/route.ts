import { NextRequest } from 'next/server';
import { errorResponse, getAuthenticatedUser, okResponse } from '@/lib/server-auth';
import { dbConfirmWorkRecord, isCloudDbEnabled } from '@/lib/vercel-db';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ workRecordId: string }> },
) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return errorResponse('UNAUTHORIZED', '로그인이 필요합니다.', 401);
  }
  const { workRecordId } = await context.params;
  const body = (await req.json().catch(() => null)) as {
    completed?: boolean;
    isCompleted?: boolean;
  } | null;
  const isCompleted = body?.isCompleted ?? body?.completed ?? true;
  if (isCloudDbEnabled()) {
    const updated = await dbConfirmWorkRecord(workRecordId, user.id, isCompleted !== false);
    if (!updated) {
      return errorResponse('WORK_RECORD_NOT_FOUND', '근무 일정을 찾을 수 없습니다.', 404);
    }
    return okResponse({
      workRecord: updated,
      disputeCase: updated.status === 'DISPUTE_REVIEW' ? { id: workRecordId } : null,
    });
  }
  return errorResponse('WORK_RECORD_NOT_FOUND', '근무 일정을 찾을 수 없습니다.', 404);
}
