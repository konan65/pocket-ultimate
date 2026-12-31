import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  normalizeAdminEmail,
  resetGoogleJwksCacheForTests,
  verifyGoogleIdToken,
} from '../../worker/src/googleAuth';
import {
  base32Decode,
  base32Encode,
  buildOtpAuthUri,
  generateTotpCode,
  verifyTotpCode,
} from '../../worker/src/totp';
import { TEAMS } from '../teams';
import {
  addAllowedAdminEmail,
  commitProxyAdminChanges,
  completeAdmin2FASetup,
  fetchAllowedAdminEmails,
  fetchAuthStatus,
  loginAdminGoogle,
  loginAdminPassword,
  removeAllowedAdminEmail,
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
          return mockJsonResponse({
            passwordAuthConfigured: true,
            totpEnabled: true,
            googleAuthConfigured: true,
            googleClientId: '12345.apps.googleusercontent.com',
          });
        }
        if (url.endsWith('/auth/google')) {
          return mockJsonResponse({
            status: 'ok',
            sessionToken: 'gsess.sig',
            expiresAt: '2027-01-30T12:00:00.000Z',
            email: 'admin@lsdf.it',
            name: 'Admin LSDF',
          });
        }
        if (url.includes('/admin/allowed-emails')) {
          if (method === 'GET') {
            return mockJsonResponse({
              emails: ['admin@lsdf.it'],
              googleAuthConfigured: true,
            });
          }
          if (method === 'POST') {
            return mockJsonResponse({
              emails: ['admin@lsdf.it', 'coach@lsdf.it'],
            });
          }
          if (method === 'DELETE') {
            return mockJsonResponse({
              emails: ['admin@lsdf.it'],
            });
          }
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
    expect(status).toEqual({
      passwordAuthConfigured: true,
      totpEnabled: true,
      googleAuthConfigured: true,
      googleClientId: '12345.apps.googleusercontent.com',
    });

    const gLogin = await loginAdminGoogle('hdr.pay.sig', 'https://w.example');
    expect(gLogin.email).toBe('admin@lsdf.it');
    expect(gLogin.sessionToken).toBe('gsess.sig');

    const listed = await fetchAllowedAdminEmails('gsess.sig', 'https://w.example');
    expect(listed.emails).toEqual(['admin@lsdf.it']);
    expect(listed.googleAuthConfigured).toBe(true);

    const added = await addAllowedAdminEmail('gsess.sig', 'COACH@LSDF.IT', 'https://w.example');
    expect(added.emails).toEqual(['admin@lsdf.it', 'coach@lsdf.it']);

    const removed = await removeAllowedAdminEmail(
      'gsess.sig',
      'coach@lsdf.it',
      'https://w.example',
    );
    expect(removed.emails).toEqual(['admin@lsdf.it']);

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
    expect(calls.find((c) => c.url.endsWith('/admin/allowed-emails') && c.method === 'GET')?.auth).toBe(
      'Bearer gsess.sig',
    );
  });
});

function toBase64Url(input: Uint8Array | string): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function generateRsaTestKey(kid: string): Promise<{
  privateKey: CryptoKey;
  publicJwk: JsonWebKey & { kid: string; alg: string; use: string };
}> {
  const pair = await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify'],
  );
  const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
  return {
    privateKey: pair.privateKey,
    publicJwk: { ...jwk, kid, alg: 'RS256', use: 'sig' },
  };
}

async function signJwt(
  header: Record<string, unknown>,
  payload: Record<string, unknown>,
  privateKey: CryptoKey,
): Promise<string> {
  const encodedHeader = toBase64Url(JSON.stringify(header));
  const encodedPayload = toBase64Url(JSON.stringify(payload));
  const data = new TextEncoder().encode(`${encodedHeader}.${encodedPayload}`);
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', privateKey, data);
  return `${encodedHeader}.${encodedPayload}.${toBase64Url(new Uint8Array(signature))}`;
}

describe('Google ID Token verification (worker/src/googleAuth.ts)', () => {
  const CLIENT_ID = '123456-test.apps.googleusercontent.com';
  const NOW_MS = 1_750_000_000_000;
  const NOW_SEC = Math.floor(NOW_MS / 1000);

  afterEach(() => {
    resetGoogleJwksCacheForTests();
  });

  it('normalizes and validates admin emails', () => {
    expect(normalizeAdminEmail('  Mario.Rossi@Gmail.com ')).toBe('mario.rossi@gmail.com');
    expect(normalizeAdminEmail('not-an-email')).toBeNull();
    expect(normalizeAdminEmail('')).toBeNull();
    expect(normalizeAdminEmail(null)).toBeNull();
  });

  it('verifies valid RS256 Google ID Token and rejects invalid claims or signature', async () => {
    const key1 = await generateRsaTestKey('test-kid-1');
    const mockFetch = vi.fn(async () =>
      new Response(JSON.stringify({ keys: [key1.publicJwk] }), {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=3600',
        },
      }),
    );

    const validToken = await signJwt(
      { alg: 'RS256', kid: 'test-kid-1', typ: 'JWT' },
      {
        iss: 'https://accounts.google.com',
        aud: CLIENT_ID,
        exp: NOW_SEC + 3600,
        email: '  Fanto@LSDF.it ',
        email_verified: true,
        name: 'Fanto',
        picture: 'https://example.com/p.jpg',
      },
      key1.privateKey,
    );

    const verified = await verifyGoogleIdToken(validToken, CLIENT_ID, {
      fetchImpl: mockFetch,
      nowMs: NOW_MS,
    });
    expect(verified).toEqual({
      email: 'fanto@lsdf.it',
      name: 'Fanto',
      picture: 'https://example.com/p.jpg',
    });

    // Wrong audience
    const wrongAud = await signJwt(
      { alg: 'RS256', kid: 'test-kid-1' },
      {
        iss: 'https://accounts.google.com',
        aud: 'other-client.apps.googleusercontent.com',
        exp: NOW_SEC + 3600,
        email: 'fanto@lsdf.it',
        email_verified: true,
      },
      key1.privateKey,
    );
    await expect(
      verifyGoogleIdToken(wrongAud, CLIENT_ID, { fetchImpl: mockFetch, nowMs: NOW_MS }),
    ).rejects.toThrow(/audience/i);

    // Expired token
    const expired = await signJwt(
      { alg: 'RS256', kid: 'test-kid-1' },
      {
        iss: 'accounts.google.com',
        aud: CLIENT_ID,
        exp: NOW_SEC - 120,
        email: 'fanto@lsdf.it',
        email_verified: true,
      },
      key1.privateKey,
    );
    await expect(
      verifyGoogleIdToken(expired, CLIENT_ID, { fetchImpl: mockFetch, nowMs: NOW_MS }),
    ).rejects.toThrow(/scaduto/i);

    // Unverified email
    const unverified = await signJwt(
      { alg: 'RS256', kid: 'test-kid-1' },
      {
        iss: 'https://accounts.google.com',
        aud: CLIENT_ID,
        exp: NOW_SEC + 3600,
        email: 'fanto@lsdf.it',
        email_verified: false,
      },
      key1.privateKey,
    );
    await expect(
      verifyGoogleIdToken(unverified, CLIENT_ID, { fetchImpl: mockFetch, nowMs: NOW_MS }),
    ).rejects.toThrow(/verificato/i);

    // Tampered payload
    const parts = validToken.split('.');
    const tamperedPayload = toBase64Url(
      JSON.stringify({
        iss: 'https://accounts.google.com',
        aud: CLIENT_ID,
        exp: NOW_SEC + 3600,
        email: 'hacker@evil.com',
        email_verified: true,
      }),
    );
    await expect(
      verifyGoogleIdToken(`${parts[0]}.${tamperedPayload}.${parts[2]}`, CLIENT_ID, {
        fetchImpl: mockFetch,
        nowMs: NOW_MS,
      }),
    ).rejects.toThrow(/Firma/i);
  });

  it('refetches Google JWKS once when key kid rotates', async () => {
    const oldKey = await generateRsaTestKey('old-kid');
    const newKey = await generateRsaTestKey('new-kid');
    let callCount = 0;

    const rotatingFetch = vi.fn(async () => {
      callCount += 1;
      const keys = callCount === 1 ? [oldKey.publicJwk] : [newKey.publicJwk];
      return new Response(JSON.stringify({ keys }), {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=3600',
        },
      });
    });

    const oldToken = await signJwt(
      { alg: 'RS256', kid: 'old-kid' },
      {
        iss: 'https://accounts.google.com',
        aud: CLIENT_ID,
        exp: NOW_SEC + 3600,
        email: 'first@lsdf.it',
        email_verified: true,
      },
      oldKey.privateKey,
    );
    await verifyGoogleIdToken(oldToken, CLIENT_ID, {
      fetchImpl: rotatingFetch,
      nowMs: NOW_MS,
    });
    expect(callCount).toBe(1);

    const newToken = await signJwt(
      { alg: 'RS256', kid: 'new-kid' },
      {
        iss: 'https://accounts.google.com',
        aud: CLIENT_ID,
        exp: NOW_SEC + 3600,
        email: 'rotated@lsdf.it',
        email_verified: true,
      },
      newKey.privateKey,
    );
    const verified = await verifyGoogleIdToken(newToken, CLIENT_ID, {
      fetchImpl: rotatingFetch,
      nowMs: NOW_MS,
    });
    expect(verified.email).toBe('rotated@lsdf.it');
    expect(callCount).toBe(2);
  });
});
