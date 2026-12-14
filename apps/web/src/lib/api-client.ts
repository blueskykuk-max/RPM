import type { ApiResponse, UserRole } from '@rpm/shared';

export function getApiBaseUrl(): string {
  if (typeof window !== 'undefined' && window.location) {
    const host = window.location.hostname;
    const isPrivateLan =
      /^192\.168\.\d{1,3}\.\d{1,3}$/.test(host) ||
      /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(host);
    if (isPrivateLan) {
      return `http://${host}:4000/api/v1`;
    }
    if (host !== 'localhost' && host !== '127.0.0.1') {
      return process.env.NEXT_PUBLIC_API_URL || '/api/v1';
    }
  }
  return process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';
}

export const API_BASE_URL = getApiBaseUrl();

const ACCESS_TOKEN_KEY = 'rpm_access_token';
const REFRESH_TOKEN_KEY = 'rpm_refresh_token';
const ADMIN_TOKEN_KEY = 'rpm_admin_token';

export interface AuthUser {
  id: string;
  phoneNumber: string;
  name: string;
  status: string;
  activeRole: UserRole;
  roles: UserRole[];
  isVerified: boolean;
  createdAt: string;
}

export interface AdminProfile {
  id: string;
  email: string;
  name: string;
  role: string;
}

export class ApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export const tokenStorage = {
  getAccessToken: (): string | null =>
    typeof window !== 'undefined' ? window.localStorage.getItem(ACCESS_TOKEN_KEY) : null,
  getRefreshToken: (): string | null =>
    typeof window !== 'undefined' ? window.localStorage.getItem(REFRESH_TOKEN_KEY) : null,
  setTokens: (accessToken: string, refreshToken: string) => {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
    window.localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  },
  clearTokens: () => {
    if (typeof window === 'undefined') return;
    window.localStorage.removeItem(ACCESS_TOKEN_KEY);
    window.localStorage.removeItem(REFRESH_TOKEN_KEY);
  },
  getAdminToken: (): string | null =>
    typeof window !== 'undefined' ? window.localStorage.getItem(ADMIN_TOKEN_KEY) : null,
  setAdminToken: (token: string) => {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(ADMIN_TOKEN_KEY, token);
  },
  clearAdminToken: () => {
    if (typeof window === 'undefined') return;
    window.localStorage.removeItem(ADMIN_TOKEN_KEY);
  },
};

let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = tokenStorage.getRefreshToken();
  if (!refreshToken) return null;

  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch(`${getApiBaseUrl()}/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
        });
        const json = (await res.json()) as ApiResponse<{
          accessToken: string;
          refreshToken: string;
        }>;
        if (!res.ok || !json.success || !json.data) {
          tokenStorage.clearTokens();
          return null;
        }
        tokenStorage.setTokens(json.data.accessToken, json.data.refreshToken);
        return json.data.accessToken;
      } catch {
        tokenStorage.clearTokens();
        return null;
      } finally {
        refreshPromise = null;
      }
    })();
  }

  return refreshPromise;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { auth?: 'user' | 'admin' | 'none' } = {},
): Promise<T> {
  const { auth = 'user', headers, ...rest } = options;

  const buildHeaders = (token: string | null): Record<string, string> => ({
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(headers as Record<string, string> | undefined),
  });

  const initialToken =
    auth === 'admin'
      ? tokenStorage.getAdminToken()
      : auth === 'user'
        ? tokenStorage.getAccessToken()
        : null;

  let res: Response;
  try {
    res = await fetch(`${getApiBaseUrl()}${path}`, {
      ...rest,
      credentials: 'include',
      headers: buildHeaders(initialToken),
    });
  } catch {
    throw new ApiError(
      'API_UNREACHABLE',
      `API 서버(${getApiBaseUrl()})에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.`,
      0,
    );
  }

  if (res.status === 401 && auth === 'user' && tokenStorage.getRefreshToken()) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      res = await fetch(`${getApiBaseUrl()}${path}`, {
        ...rest,
        credentials: 'include',
        headers: buildHeaders(newToken),
      });
    }
  }

  const json = (await res.json().catch(() => null)) as ApiResponse<T> | null;
  if (!res.ok || !json?.success) {
    throw new ApiError(
      json?.error?.code ?? 'REQUEST_FAILED',
      json?.error?.message ?? '요청 처리 중 오류가 발생했습니다.',
      res.status,
    );
  }

  return json.data as T;
}
