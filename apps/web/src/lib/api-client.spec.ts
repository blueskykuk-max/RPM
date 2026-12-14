import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { ApiError, apiRequest, tokenStorage } from './api-client';

const originalFetch = globalThis.fetch;

function mockWindowStorage() {
  const store = new Map<string, string>();
  (globalThis as unknown as { window: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    },
  };
  return store;
}

describe('@rpm/web api-client', () => {
  afterEach(() => {
    globalThis.fetch = originalFetch;
    delete (globalThis as unknown as { window?: unknown }).window;
  });

  it('automatically refreshes access token on 401 and retries original request', async () => {
    mockWindowStorage();
    tokenStorage.setTokens('expired-access', 'valid-refresh');

    let calls = 0;
    globalThis.fetch = (async (url: string | URL) => {
      calls++;
      const urlStr = String(url);
      if (urlStr.endsWith('/users/me') && calls === 1) {
        return new Response(
          JSON.stringify({ success: false, data: null, error: { code: 'INVALID_ACCESS_TOKEN', message: 'expired' } }),
          { status: 401 },
        );
      }
      if (urlStr.endsWith('/auth/refresh')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: { accessToken: 'new-access', refreshToken: 'new-refresh' },
            error: null,
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({ success: true, data: { id: 'u1', name: '홍길동' }, error: null }),
        { status: 200 },
      );
    }) as typeof fetch;

    const me = await apiRequest<{ id: string; name: string }>('/users/me', { method: 'GET' });
    assert.equal(me.name, '홍길동');
    assert.equal(tokenStorage.getAccessToken(), 'new-access');
    assert.equal(tokenStorage.getRefreshToken(), 'new-refresh');
    assert.equal(calls, 3);
  });

  it('throws ApiError with server code and message on failure', async () => {
    mockWindowStorage();
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          success: false,
          data: null,
          error: { code: 'INVALID_CREDENTIALS', message: '비밀번호가 올바르지 않습니다.' },
        }),
        { status: 401 },
      )) as typeof fetch;

    await assert.rejects(
      () => apiRequest('/auth/login', { method: 'POST', auth: 'none', body: '{}' }),
      (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.code, 'INVALID_CREDENTIALS');
        assert.equal(err.status, 401);
        return true;
      },
    );
  });
});
