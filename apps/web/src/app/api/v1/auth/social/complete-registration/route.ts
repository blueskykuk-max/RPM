import { NextRequest } from 'next/server';
import { UserRole } from '@rpm/shared';
import { dbFindUserByPhone, dbUpsertUser, isCloudDbEnabled } from '@/lib/vercel-db';
import {
  createNewUserId,
  errorResponse,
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
    socialSignupToken?: string;
    phoneNumber?: string;
    verificationToken?: string;
    name?: string;
    roles?: UserRole[];
    consents?: {
      termsOfService?: boolean;
      privacyPolicy?: boolean;
      locationService?: boolean;
      marketing?: boolean;
    };
  } | null;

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

  const socialPayload = verifyPayload<{
    type: string;
    provider: string;
    socialId: string;
    name: string;
    email: string;
  }>(body?.socialSignupToken ?? '');

  if (!socialPayload || socialPayload.type !== 'social_signup') {
    return errorResponse(
      'INVALID_SOCIAL_SIGNUP_TOKEN',
      '소셜 가입 세션이 만료되었습니다. 소셜 로그인을 다시 시도해 주세요.',
      400,
    );
  }

  const phoneNumber = (body?.phoneNumber ?? '').replace(/[^0-9]/g, '');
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

  if (isCloudDbEnabled()) {
    const existingDb = await dbFindUserByPhone(phoneNumber);
    const roles =
      Array.isArray(body?.roles) && body.roles.length > 0 ? body.roles : [UserRole.WORKER];
    const uniqueRoles = Array.from(new Set(roles));
    const userToSave: StoredVercelUser = existingDb
      ? {
          ...existingDb,
          socialProvider: socialPayload.provider,
          socialId: socialPayload.socialId,
        }
      : {
          id: createNewUserId(),
          phoneNumber,
          name: (body?.name ?? socialPayload.name ?? '소셜회원').trim(),
          passwordHash: null,
          status: 'ACTIVE',
          activeRole: uniqueRoles[0] ?? UserRole.WORKER,
          roles: uniqueRoles,
          isVerified: true,
          socialProvider: socialPayload.provider,
          socialId: socialPayload.socialId,
          createdAt: new Date().toISOString(),
        };
    const saved = await dbUpsertUser(userToSave);
    const tokens = issueAuthTokens(saved);
    return okResponse(
      {
        linkedExistingAccount: Boolean(existingDb),
        user: sanitizeUser(saved),
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      },
      201,
    );
  }

  const users = readUsersFromRequest(req);
  const existingIdx = users.findIndex((u) => u.phoneNumber === phoneNumber);
  let targetUser: StoredVercelUser;
  let linkedExistingAccount = false;

  if (existingIdx >= 0) {
    linkedExistingAccount = true;
    targetUser = {
      ...users[existingIdx],
      socialProvider: socialPayload.provider,
      socialId: socialPayload.socialId,
    };
    users[existingIdx] = targetUser;
  } else {
    const roles =
      Array.isArray(body?.roles) && body.roles.length > 0 ? body.roles : [UserRole.WORKER];
    const uniqueRoles = Array.from(new Set(roles));
    targetUser = {
      id: createNewUserId(),
      phoneNumber,
      name: (body?.name ?? socialPayload.name ?? '소셜회원').trim(),
      passwordHash: null,
      status: 'ACTIVE',
      activeRole: uniqueRoles[0] ?? UserRole.WORKER,
      roles: uniqueRoles,
      isVerified: true,
      socialProvider: socialPayload.provider,
      socialId: socialPayload.socialId,
      createdAt: new Date().toISOString(),
    };
    users.push(targetUser);
  }

  const tokens = issueAuthTokens(targetUser);
  const res = okResponse(
    {
      linkedExistingAccount,
      user: sanitizeUser(targetUser),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    },
    201,
  );
  writeUsersToResponse(res, users, req);
  return res;
}
