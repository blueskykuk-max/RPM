import { NextRequest } from 'next/server';
import { errorResponse, okResponse, verifyPayload } from '@/lib/server-auth';

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { exchangeCode?: string } | null;
  const payload = verifyPayload<{ type: string; data: Record<string, unknown> }>(
    body?.exchangeCode ?? '',
  );

  if (!payload || payload.type !== 'oauth_exchange' || !payload.data) {
    return errorResponse(
      'INVALID_OAUTH_EXCHANGE_CODE',
      'OAuth 인증 코드가 만료되었거나 유효하지 않습니다. 다시 로그인해 주세요.',
      400,
    );
  }

  return okResponse(payload.data);
}
