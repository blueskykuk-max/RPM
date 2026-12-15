import { NextRequest } from 'next/server';
import { errorResponse, getAuthenticatedUser, okResponse } from '@/lib/server-auth';

const DEFAULT_SETTINGS = {
  applicationAlert: true,
  selectionAlert: true,
  contractAlert: true,
  chatAlert: true,
  paymentAlert: true,
  marketingAlert: false,
};

export async function GET(req: NextRequest) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return errorResponse('UNAUTHORIZED', '로그인이 필요합니다.', 401);
  }
  return okResponse(DEFAULT_SETTINGS);
}

export async function PATCH(req: NextRequest) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return errorResponse('UNAUTHORIZED', '로그인이 필요합니다.', 401);
  }
  const body = (await req.json().catch(() => ({}))) as Record<string, boolean>;
  return okResponse({ ...DEFAULT_SETTINGS, ...body });
}
