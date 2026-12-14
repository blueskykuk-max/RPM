import { NextRequest } from 'next/server';
import { errorResponse, okResponse } from '@/lib/server-auth';
import { getSeedAdminCredentials, issueAdminToken } from '@/lib/server-admin';

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as {
    email?: string;
    password?: string;
  } | null;

  const email = (body?.email ?? '').trim().toLowerCase();
  const password = body?.password ?? '';

  if (!email || !password) {
    return errorResponse(
      'ADMIN_INVALID_CREDENTIALS',
      '관리자 이메일과 비밀번호를 입력해 주세요.',
      400,
    );
  }

  const seedAdmin = getSeedAdminCredentials();
  if (email !== seedAdmin.email || password !== seedAdmin.password) {
    return errorResponse(
      'ADMIN_INVALID_CREDENTIALS',
      '관리자 이메일 또는 비밀번호가 올바르지 않습니다.',
      401,
    );
  }

  const admin = {
    id: seedAdmin.id,
    email: seedAdmin.email,
    name: seedAdmin.name,
    role: seedAdmin.role,
  };
  const accessToken = issueAdminToken(admin);

  return okResponse({ admin, accessToken });
}
