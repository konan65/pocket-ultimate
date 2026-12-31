import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  base32Decode,
  base32Encode,
  buildOtpAuthUri,
  generateTotpCode,
  verifyTotpCode,
} from '../../worker/src/totp';
import { TEAMS } from '../teams';
import {
  commitProxyAdminChanges,
  completeAdmin2FASetup,
  fetchAuthStatus,
  loginAdminPassword,
} from './authApi';

function mockJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('TOTP RFC 6238 helper', () => {
  it('round-trips Base32 encoding and decoding cleanly', () => {
    const raw = new TextEncoder().encode('12345678901234567890');
    const encoded = base32Encode(raw);
    expect(encoded).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
    expect(new TextDecoder().decode(base32Decode(encoded))).toBe('12345678901234567890');
  });

  it('matches official RFC 6238 SHA-1 test vectors', async () => {
    const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
    // T = 59s -> RFC 6238 8-digit 94287082, 6-digit suffix 287082
    expect(await generateTotpCode(secret, 59_000, 30, 8)).toBe('94287082');
    expect(await generateTotpCode(secret, 59_000, 30, 6)).toBe('287082');
    // T = 1111111109s -> 07081804 -> 081804
    expect(await generateTotpCode(secret, 1_111_111_109_000, 30, 8)).toBe('07081804');
    expect(await generateTotpCode(secret, 1_111_111_109_000, 30, 6)).toBe('081804');
  });

  it('verifies current and ±1 window codes and rejects invalid codes', async () => {
    const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
    const t = 1_700_000_000_000;
    const current = await generateTotpCode(secret, t);
    const prev = await generateTotpCode(secret, t - 30_000);
    const tooOld = await generateTotpCode(secret, t - 120_000);

    expect(await verifyTotpCode(secret, current, t)).toBe(true);
    expect(await verifyTotpCode(secret, ` ${prev.slice(0, 3)} ${prev.slice(3)} `, t)).toBe(true);
    expect(await verifyTotpCode(secret, tooOld, t)).toBe(false);
    expect(await verifyTotpCode(secret, 'abcdef', t)).toBe(false);
  });

  it('builds a valid otpauth URI for Authenticator apps', () => {
    const uri = buildOtpAuthUri('JBSWY3DPEHPK3PXP', 'Admin', 'Pocket Ultimate');
    expect(uri.startsWith('otpauth://totp/Pocket%20Ultimate:Admin?')).toBe(true);
    expect(uri).toContain('secret=JBSWY3DPEHPK3PXP');
    expect(uri).toContain('digits=6');
    expect(uri).toContain('period=30');
  });
});

describe('authApi client', () => {
  it('fetches auth status and handles login/setup/commit proxy calls', async () => {
    const calls: Array<{ url: string; method: string; auth?: string }> = [];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? 'GET';
        const auth = (init?.headers as Record<string, string> | undefined)?.Authorization;
        calls.push({ url, method, auth });

        if (url.endsWith('/auth/status')) {
          return mockJsonResponse({ passwordAuthConfigured: true, totpEnabled: true });
        }
        if (url.endsWith('/auth/login')) {
          return mockJsonResponse({
            status: 'ok',
            sessionToken: 'sess.sig',
            expiresAt: '2027-01-30T12:00:00.000Z',
          });
        }
        if (url.endsWith('/auth/setup-2fa')) {
          return mockJsonResponse({
            status: 'ok',
            sessionToken: 'sess2.sig',
            expiresAt: '2027-01-30T12:00:00.000Z',
          });
        }
        if (url.endsWith('/admin/github/commit')) {
          return mockJsonResponse({
            commitSha: 'deadbeef',
            commitUrl: 'https://github.com/konan65/pocket-ultimate/commit/deadbeef',
          });
        }
        throw new Error(`Unexpected call: ${method} ${url}`);
      }),
    );

    const status = await fetchAuthStatus('https://w.example');
    expect(status).toEqual({ passwordAuthConfigured: true, totpEnabled: true });

    const login = await loginAdminPassword(
      { password: 'pw', totpCode: '123456' },
      'https://w.example',
    );
    expect(login.status).toBe('ok');

    const setup = await completeAdmin2FASetup(
      { setupToken: 'tmp.sig', totpCode: '654321' },
      'https://w.example',
    );
    expect(setup.sessionToken).toBe('sess2.sig');

    const commit = await commitProxyAdminChanges({
      sessionToken: 'sess.sig',
      branch: 'main',
      message: 'test',
      teams: TEAMS,
      uploads: [],
      deleteRepoPaths: [],
      baseUrl: 'https://w.example',
    });
    expect(commit.commitSha).toBe('deadbeef');
    expect(calls.find((c) => c.url.endsWith('/admin/github/commit'))?.auth).toBe(
      'Bearer sess.sig',
    );
  });
});
