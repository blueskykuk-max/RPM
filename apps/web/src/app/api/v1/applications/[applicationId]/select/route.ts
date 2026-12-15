import { NextRequest } from 'next/server';
import { ApplicationStatus } from '@rpm/shared';
import { errorResponse, getAuthenticatedUser, okResponse } from '@/lib/server-auth';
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
    const updated = await dbUpdateApplicationStatus(applicationId, ApplicationStatus.SELECTED);
    if (!updated) {
      return errorResponse('APPLICATION_NOT_FOUND', '지원 내역을 찾을 수 없습니다.', 404);
    }
    return okResponse({ application: updated, jobAutoClosed: Boolean(updated.jobAutoClosed) });
  }
  return okResponse({ id: applicationId, status: ApplicationStatus.SELECTED, jobAutoClosed: false });
}
