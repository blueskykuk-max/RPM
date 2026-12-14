import { createHmac, randomBytes, randomInt, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { UserRole } from '@rpm/shared';

const AUTH_SECRET =
  process.env.JWT_ACCESS_SECRET ||
  process.env.VERCEL_PROJECT_ID ||
  'rpm-vercel-serverless-auth-secret-2026';

export const OTP_COOKIE_NAME = 'rpm_otp_session';
export const USERS_COOKIE_NAME = 'rpm_users_registry';

export interface StoredVercelUser {
  id: string;
  phoneNumber: string;
  name: string;
  passwordHash: string | null;
  status: 'ACTIVE';
  activeRole: UserRole;
  roles: UserRole[];
  isVerified: boolean;
  socialProvider?: string | null;
  socialId?: string | null;
  createdAt: string;
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string | null): boolean {
  if (!stored) return false;
  if (stored.startsWith('plain:')) {
    return password === stored.slice(6);
  }
  const [salt, hashHex] = stored.split(':');
  if (!salt || !hashHex) return false;
  const derived = scryptSync(password, salt, 32);
  const expected = Buffer.from(hashHex, 'hex');
  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}

export function signPayload<T extends Record<string, unknown>>(
  payload: T,
  ttlSeconds: number,
): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const body = Buffer.from(JSON.stringify({ ...payload, exp })).toString('base64url');
  const sig = createHmac('sha256', AUTH_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyPayload<T extends Record<string, unknown>>(token: string): (T & { exp: number }) | null {
  if (!token || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const expectedSig = createHmac('sha256', AUTH_SECRET).update(body).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as T & {
      exp: number;
    };
    if (typeof parsed.exp !== 'number' || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

const DEMO_USERS: StoredVercelUser[] = [
  {
    id: 'demo-employer-001',
    phoneNumber: '01012345678',
    name: '김사장 (데모)',
    passwordHash: 'plain:Password123!',
    status: 'ACTIVE',
    activeRole: UserRole.EMPLOYER,
    roles: [UserRole.EMPLOYER, UserRole.WORKER],
    isVerified: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'demo-worker-001',
    phoneNumber: '01099998888',
    name: '이구직 (데모)',
    passwordHash: 'plain:Password123!',
    status: 'ACTIVE',
    activeRole: UserRole.WORKER,
    roles: [UserRole.WORKER],
    isVerified: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

export function readUsersFromRequest(req: NextRequest): StoredVercelUser[] {
  const cookieVal = req.cookies.get(USERS_COOKIE_NAME)?.value;
  let customUsers: StoredVercelUser[] = [];
  if (cookieVal) {
    const verified = verifyPayload<{ users: StoredVercelUser[] }>(cookieVal);
    if (verified && Array.isArray(verified.users)) {
      customUsers = verified.users;
    }
  }

  const byPhone = new Map<string, StoredVercelUser>();
  for (const demo of DEMO_USERS) {
    byPhone.set(demo.phoneNumber, demo);
  }
  for (const u of customUsers) {
    byPhone.set(u.phoneNumber, u);
  }
  return Array.from(byPhone.values());
}

export function isHttpsRequest(req?: NextRequest): boolean {
  if (!req) return process.env.VERCEL === '1';
  const proto = req.headers.get('x-forwarded-proto') || req.nextUrl.protocol;
  return proto.startsWith('https');
}

export function writeUsersToResponse(
  res: NextResponse,
  users: StoredVercelUser[],
  req?: NextRequest,
): void {
  const customOnly = users
    .filter((u) => !u.id.startsWith('demo-'))
    .slice(-10);
  const signed = signPayload({ users: customOnly }, 60 * 60 * 24 * 30);
  res.cookies.set(USERS_COOKIE_NAME, signed, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttpsRequest(req),
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });
}

export function sanitizeUser(user: StoredVercelUser) {
  return {
    id: user.id,
    phoneNumber: user.phoneNumber,
    name: user.name,
    status: user.status,
    activeRole: user.activeRole,
    roles: user.roles,
    isVerified: user.isVerified,
    createdAt: user.createdAt,
  };
}

export function issueAuthTokens(user: StoredVercelUser) {
  const accessToken = signPayload(
    {
      type: 'access',
      sub: user.id,
      phoneNumber: user.phoneNumber,
      name: user.name,
      roles: user.roles,
      activeRole: user.activeRole,
    },
    60 * 60 * 2, // 2h
  );
  const refreshToken = signPayload(
    {
      type: 'refresh',
      sub: user.id,
      phoneNumber: user.phoneNumber,
    },
    60 * 60 * 24 * 14, // 14d
  );
  return { accessToken, refreshToken };
}

export function getAuthenticatedUser(req: NextRequest): StoredVercelUser | null {
  const authHeader = req.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const payload = verifyPayload<{
    type: string;
    sub: string;
    phoneNumber: string;
    name?: string;
    roles?: UserRole[];
    activeRole?: UserRole;
  }>(token);
  if (!payload || payload.type !== 'access') return null;

  const users = readUsersFromRequest(req);
  const found = users.find((u) => u.id === payload.sub || u.phoneNumber === payload.phoneNumber);
  if (found) return found;

  return {
    id: payload.sub,
    phoneNumber: payload.phoneNumber,
    name: payload.name ?? 'RPM 회원',
    passwordHash: null,
    status: 'ACTIVE',
    activeRole: payload.activeRole ?? UserRole.WORKER,
    roles: payload.roles ?? [UserRole.WORKER],
    isVerified: true,
    createdAt: new Date().toISOString(),
  };
}

export function okResponse<T>(data: T, status = 200) {
  return NextResponse.json({ success: true, data, error: null }, { status });
}

export function errorResponse(code: string, message: string, status = 400) {
  return NextResponse.json({ success: false, data: null, error: { code, message } }, { status });
}

export function generateSixDigitOtp(): string {
  return String(randomInt(100000, 1000000));
}

export function createNewUserId(): string {
  return randomUUID();
}
