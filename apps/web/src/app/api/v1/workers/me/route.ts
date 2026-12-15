import { NextRequest } from 'next/server';
import { WageType, WorkerStatus } from '@rpm/shared';
import { errorResponse, getAuthenticatedUser, okResponse } from '@/lib/server-auth';
import { dbGetWorkerProfile, dbUpsertWorkerProfile, isCloudDbEnabled } from '@/lib/vercel-db';

export async function GET(req: NextRequest) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return errorResponse('UNAUTHORIZED', '로그인이 필요합니다.', 401);
  }
  if (isCloudDbEnabled()) {
    const profile = await dbGetWorkerProfile(user.id);
    return okResponse(profile);
  }
  return okResponse({
    id: user.id,
    bio: null,
    regionName: '서울특별시 강남구 역삼동',
    desiredWageType: WageType.DAILY,
    desiredWage: 120000,
    radiusKm: 5,
    beginnerOk: true,
    careerSummary: null,
    skills: null,
    status: WorkerStatus.ACTIVE,
    categories: [],
    availabilities: [1, 2, 3, 4, 5].map((dayOfWeek) => ({
      dayOfWeek,
      startTime: '09:00',
      endTime: '18:00',
    })),
    locations: [],
  });
}

export async function PATCH(req: NextRequest) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return errorResponse('UNAUTHORIZED', '로그인이 필요합니다.', 401);
  }
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (isCloudDbEnabled()) {
    const updated = await dbUpsertWorkerProfile(user.id, body);
    return okResponse(updated);
  }
  return okResponse({ id: user.id, ...body });
}
