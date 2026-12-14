import { NextRequest } from 'next/server';
import { UserRole } from '@rpm/shared';
import { dbFindUserByPhone, dbUpsertUser, isCloudDbEnabled } from '@/lib/vercel-db';
import {
  createNewUserId,
  errorResponse,
  hashPassword,
  issueAuthTokens,
  okResponse,
  readUsersFromRequest,
  sanitizeUser,
  StoredVercelUser,
  verifyPayload,
  writeUsersToResponse,
} from '@/lib/server-auth';

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as {
    phoneNumber?: string;
    password?: string;
    name?: string;
    roles?: UserRole[];
    verificationToken?: string;
    consents?: {
      termsOfService?: boolean;
      privacyPolicy?: boolean;
      locationService?: boolean;
      marketing?: boolean;
    };
  } | null;

  const phoneNumber = (body?.phoneNumber ?? '').replace(/[^0-9]/g, '');
  const password = body?.password ?? '';
  const name = (body?.name ?? '').trim();
  const roles = Array.isArray(body?.roles) && body.roles.length > 0 ? body.roles : [UserRole.WORKER];

  if (
    !body?.consents?.termsOfService ||
    !body?.consents?.privacyPolicy ||
    !body?.consents?.locationService
  ) {
    return errorResponse(
      'CONSENT_REQUIRED',
      '필수 약관(이용약관, 개인정보 처리방침, 위치정보 이용)에 모두 동의해야 합니다.',
      400,
    );
  }

  const verPayload = verifyPayload<{ type: string; phoneNumber: string }>(
    body?.verificationToken ?? '',
  );
  if (!verPayload || verPayload.type !== 'phone_verified' || verPayload.phoneNumber !== phoneNumber) {
    return errorResponse(
      'INVALID_VERIFICATION_TOKEN',
      '휴대폰 본인인증이 완료되지 않았거나 인증 토큰이 만료되었습니다.',
      400,
    );
  }

  if (password.length < 8) {
    return errorResponse('INVALID_PASSWORD', '비밀번호는 8자 이상이어야 합니다.', 400);
  }
  if (name.length < 2) {
    return errorResponse('INVALID_NAME', '이름은 2자 이상이어야 합니다.', 400);
  }

  if (isCloudDbEnabled()) {
    const existing = await dbFindUserByPhone(phoneNumber);
    if (existing) {
      return errorResponse('PHONE_ALREADY_EXISTS', '이미 가입된 휴대폰 번호입니다.', 409);
    }
    const uniqueRoles = Array.from(new Set(roles));
    const newUser: StoredVercelUser = {
      id: createNewUserId(),
      phoneNumber,
      name,
      passwordHash: hashPassword(password),
      status: 'ACTIVE',
      activeRole: uniqueRoles[0] ?? UserRole.WORKER,
      roles: uniqueRoles,
      isVerified: true,
      createdAt: new Date().toISOString(),
    };
    const saved = await dbUpsertUser(newUser);
    const tokens = issueAuthTokens(saved);
    return okResponse(
      {
        user: sanitizeUser(saved),
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      },
      201,
    );
  }

  const users = readUsersFromRequest(req);
  if (users.some((u) => u.phoneNumber === phoneNumber)) {
    return errorResponse('PHONE_ALREADY_EXISTS', '이미 가입된 휴대폰 번호입니다.', 409);
  }

  const uniqueRoles = Array.from(new Set(roles));
  const newUser: StoredVercelUser = {
    id: createNewUserId(),
    phoneNumber,
    name,
    passwordHash: hashPassword(password),
    status: 'ACTIVE',
    activeRole: uniqueRoles[0] ?? UserRole.WORKER,
    roles: uniqueRoles,
    isVerified: true,
    createdAt: new Date().toISOString(),
  };

  users.push(newUser);
  const tokens = issueAuthTokens(newUser);
  const res = okResponse(
    {
      user: sanitizeUser(newUser),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    },
    201,
  );
  writeUsersToResponse(res, users, req);
  return res;
}
