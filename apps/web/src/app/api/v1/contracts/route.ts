import { NextRequest } from 'next/server';
import { errorResponse, getAuthenticatedUser, okResponse } from '@/lib/server-auth';
import {
  dbCreateOrGetContract,
  dbFindUserById,
  dbListContractsForUser,
  isCloudDbEnabled,
} from '@/lib/vercel-db';

export async function GET(req: NextRequest) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return errorResponse('UNAUTHORIZED', '로그인이 필요합니다.', 401);
  }
  if (isCloudDbEnabled()) {
    const list = await dbListContractsForUser(user.id);
    return okResponse(list);
  }
  return okResponse([]);
}

export async function POST(req: NextRequest) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return errorResponse('UNAUTHORIZED', '로그인이 필요합니다.', 401);
  }
  const body = (await req.json().catch(() => null)) as {
    jobPostId?: string;
    workerId?: string;
    workerName?: string;
    workerPhone?: string;
  } | null;

  if (!body?.jobPostId || !body?.workerId) {
    return errorResponse('INVALID_CONTRACT_REQUEST', '공고 ID와 작업자 ID가 필요합니다.', 400);
  }

  if (isCloudDbEnabled()) {
    const worker = await dbFindUserById(body.workerId);
    const created = await dbCreateOrGetContract({
      jobPostId: body.jobPostId,
      employerId: user.id,
      employerName: user.name,
      employerPhone: user.phoneNumber,
      workerId: body.workerId,
      workerName: worker?.name ?? body.workerName ?? '작업자',
      workerPhone: worker?.phoneNumber ?? body.workerPhone ?? '010-0000-0000',
    });
    return okResponse(created, 201);
  }

  return errorResponse('DB_NOT_CONFIGURED', '클라우드 DB가 연결되어 있지 않습니다.', 503);
}
