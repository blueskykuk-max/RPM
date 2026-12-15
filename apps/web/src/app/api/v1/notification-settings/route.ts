import { NextRequest } from 'next/server';
import { errorResponse, getAuthenticatedUser, okResponse } from '@/lib/server-auth';
import {
  dbGetNotificationSettings,
  dbUpsertNotificationSettings,
  isCloudDbEnabled,
} from '@/lib/vercel-db';

const DEFAULT_SETTINGS = {
  jobMatchEnabled: true,
  chatEnabled: true,
  contractEnabled: true,
  marketingEnabled: false,
  hasSaved: false,
};

export async function GET(req: NextRequest) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return errorResponse('UNAUTHORIZED', '로그인이 필요합니다.', 401);
  }
  if (isCloudDbEnabled()) {
    const settings = await dbGetNotificationSettings(user.id);
    return okResponse(settings);
  }
  return okResponse(DEFAULT_SETTINGS);
}

export async function PATCH(req: NextRequest) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return errorResponse('UNAUTHORIZED', '로그인이 필요합니다.', 401);
  }
  const body = (await req.json().catch(() => ({}))) as {
    jobMatchEnabled?: boolean;
    chatEnabled?: boolean;
    contractEnabled?: boolean;
    marketingEnabled?: boolean;
  };
  if (isCloudDbEnabled()) {
    const saved = await dbUpsertNotificationSettings(user.id, body);
    return okResponse(saved);
  }
  return okResponse({ ...DEFAULT_SETTINGS, ...body, hasSaved: true });
}
