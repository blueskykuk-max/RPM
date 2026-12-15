import { NextRequest } from 'next/server';
import { EmployerType } from '@rpm/shared';
import { errorResponse, getAuthenticatedUser, okResponse } from '@/lib/server-auth';
import {
  dbGetEmployerProfile,
  dbUpsertEmployerProfile,
  isCloudDbEnabled,
} from '@/lib/vercel-db';

export async function GET(req: NextRequest) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return errorResponse('UNAUTHORIZED', '로그인이 필요합니다.', 401);
  }
  if (isCloudDbEnabled()) {
    const profile = await dbGetEmployerProfile(user.id);
    return okResponse(profile);
  }
  return okResponse({
    id: user.id,
    employerType: EmployerType.INDIVIDUAL,
    businessName: null,
    businessNumber: null,
    businessAddress: null,
    businessPhone: null,
    isBusinessVerified: false,
    averageRating: 5.0,
    postedCount: 0,
    contractedCount: 0,
    completedCount: 0,
    paymentConfirmRate: 100,
  });
}

export async function PATCH(req: NextRequest) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return errorResponse('UNAUTHORIZED', '로그인이 필요합니다.', 401);
  }
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (isCloudDbEnabled()) {
    const updated = await dbUpsertEmployerProfile(user.id, body);
    return okResponse(updated);
  }
  return okResponse({ id: user.id, ...body });
}
