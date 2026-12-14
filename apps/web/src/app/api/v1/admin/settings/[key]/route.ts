import { NextRequest, NextResponse } from 'next/server';
import { errorResponse, okResponse } from '@/lib/server-auth';
import {
  appendAdminLog,
  readAdminOverrides,
  requireAdmin,
  writeAdminOverrides,
} from '@/lib/server-admin';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ key: string }> },
) {
  const admin = requireAdmin(req);
  if (admin instanceof NextResponse) return admin;

  const { key } = await context.params;
  const body = (await req.json().catch(() => null)) as {
    value?: Record<string, unknown>;
    description?: string;
  } | null;

  if (!body?.value || typeof body.value !== 'object') {
    return errorResponse('INVALID_VALUE', '유효한 JSON 설정 값을 입력해 주세요.', 400);
  }

  let overrides = readAdminOverrides(req);
  overrides = {
    ...overrides,
    settingValues: {
      ...overrides.settingValues,
      [key]: { value: body.value, description: body.description },
    },
  };
  overrides = appendAdminLog(overrides, admin, {
    action: 'SETTING_UPDATE',
    targetType: 'SystemSetting',
    targetId: key,
    reason: `운영 정책 수정: ${key}`,
  });

  const res = okResponse({ key, value: body.value });
  writeAdminOverrides(res, overrides, req);
  return res;
}
