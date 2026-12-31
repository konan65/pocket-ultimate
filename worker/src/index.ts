import { normalizeAdminEmail, verifyGoogleIdToken } from './googleAuth';
import {
  buildOtpAuthUri,
  constantTimeEqualStr,
  generateBase32Secret,
  verifyTotpCode,
} from './totp';

export interface Env {
  INBOX_BUCKET: R2Bucket;
  GITHUB_OWNER: string;
  GITHUB_REPO: string;
  ALLOWED_ORIGINS: string;
  GITHUB_TOKEN?: string;
  ADMIN_PASSWORD?: string;
  GOOGLE_CLIENT_ID?: string;
}

interface InboxConfig {
  inviteCode: string;
  updatedAt: string;
}

interface AuthState {
  sessionSecret: string;
  sessionVersion: number;
  totpSecret: string;
  totpEnabled: boolean;
  allowedEmails: string[];
  updatedAt: string;
}

interface RateLimitEntry {
  fails: number;
  resetAt: number;
}

type RateLimitMap = Record<string, RateLimitEntry>;

interface SignedTokenPayload {
  kind: 'admin_session' | 'setup_2fa';
  ver: number;
  iat: number;
  exp: number;
  email?: string;
  authProvider?: 'password_2fa' | 'google';
}

interface SubmissionMetadata {
  id: string;
  teamName: string;
  playerName: string;
  suggestedCard: string;
  note: string;
  createdAt: string;
}

type AdminAuthResult =
  | { ok: true; mode: 'session' | 'pat'; githubToken: string }
  | { ok: false };

const CONFIG_KEY = '_meta/config.json';
const AUTH_STATE_KEY = '_meta/auth.json';
const RATELIMIT_KEY = '_meta/ratelimit.json';
const SUBMISSIONS_PREFIX = 'submissions/';
const MAX_PENDING_SUBMISSIONS = 200;
const MAX_ALLOWED_EMAILS = 50;
const MAX_IMAGE_BYTES = 500 * 1024;
const TOKEN_CACHE_TTL_MS = 60_000;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 giorni
const SETUP_2FA_TTL_MS = 10 * 60 * 1000; // 10 minuti
const RATELIMIT_MAX_FAILS = 5;
const RATELIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minuti
const GITHUB_API_BASE = 'https://api.github.com';
const GITHUB_API_VERSION = '2022-11-28';
const MANIFEST_REPO_PATH = 'public/teams/manifest.json';
const ALLOWED_TEAM_PREFIX = 'public/teams/';

const tokenCache = new Map<string, { allowed: boolean; expiresAt: number }>();

function getCorsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get('Origin') ?? '';
  const allowed = env.ALLOWED_ORIGINS.split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const allowOrigin = origin && allowed.includes(origin) ? origin : allowed[0] ?? '*';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Invite-Key',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function jsonResponse(
  data: unknown,
  status: number,
  cors: Record<string, string>,
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...cors,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function generateInviteCode(): string {
  return `lsdf-${randomHex(4)}`;
}

function generateSubmissionId(): string {
  return `${Date.now()}-${randomHex(4)}`;
}

function isValidSubmissionId(id: string): boolean {
  return /^[0-9a-zA-Z_-]+$/.test(id) && id.length <= 64;
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlDecode(input: string): Uint8Array | null {
  try {
    const padded = input.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const binary = atob(padded + '='.repeat(padLen));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function hmacSign(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return base64UrlEncode(new Uint8Array(sig));
}

async function createSignedToken(
  secret: string,
  kind: SignedTokenPayload['kind'],
  version: number,
  ttlMs: number,
  extra?: { email?: string; authProvider?: 'password_2fa' | 'google' },
): Promise<{ token: string; expiresAt: string }> {
  const iat = Date.now();
  const exp = iat + ttlMs;
  const payload: SignedTokenPayload = {
    kind,
    ver: version,
    iat,
    exp,
    ...(extra?.email ? { email: extra.email } : {}),
    ...(extra?.authProvider ? { authProvider: extra.authProvider } : {}),
  };
  const encodedPayload = base64UrlEncode(new TextEncoder().encode(JSON.stringify(payload)));
  const signature = await hmacSign(secret, encodedPayload);
  return {
    token: `${encodedPayload}.${signature}`,
    expiresAt: new Date(exp).toISOString(),
  };
}

async function verifySignedToken(
  secret: string,
  token: string,
  expectedKind: SignedTokenPayload['kind'],
  expectedVersion?: number,
): Promise<SignedTokenPayload | null> {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, signature] = parts;
  if (!encodedPayload || !signature) return null;

  const expectedSig = await hmacSign(secret, encodedPayload);
  if (!constantTimeEqualStr(signature, expectedSig)) return null;

  const rawBytes = base64UrlDecode(encodedPayload);
  if (!rawBytes) return null;

  try {
    const payload = JSON.parse(new TextDecoder().decode(rawBytes)) as SignedTokenPayload;
    if (payload.kind !== expectedKind) return null;
    if (typeof payload.exp !== 'number' || Date.now() >= payload.exp) return null;
    if (expectedVersion !== undefined && payload.ver !== expectedVersion) return null;
    return payload;
  } catch {
    return null;
  }
}

async function getOrCreateInviteCode(bucket: R2Bucket): Promise<string> {
  const obj = await bucket.get(CONFIG_KEY);
  if (obj) {
    try {
      const cfg = (await obj.json()) as Partial<InboxConfig>;
      if (typeof cfg.inviteCode === 'string' && cfg.inviteCode.trim().length >= 4) {
        return cfg.inviteCode.trim();
      }
    } catch {
      // Rigenera se corrotto
    }
  }
  const inviteCode = generateInviteCode();
  const payload: InboxConfig = {
    inviteCode,
    updatedAt: new Date().toISOString(),
  };
  await bucket.put(CONFIG_KEY, JSON.stringify(payload), {
    httpMetadata: { contentType: 'application/json' },
  });
  return inviteCode;
}

async function rotateInviteCode(bucket: R2Bucket): Promise<string> {
  const inviteCode = generateInviteCode();
  const payload: InboxConfig = {
    inviteCode,
    updatedAt: new Date().toISOString(),
  };
  await bucket.put(CONFIG_KEY, JSON.stringify(payload), {
    httpMetadata: { contentType: 'application/json' },
  });
  return inviteCode;
}

async function getOrCreateAuthState(bucket: R2Bucket): Promise<AuthState> {
  const obj = await bucket.get(AUTH_STATE_KEY);
  if (obj) {
    try {
      const parsed = (await obj.json()) as Partial<AuthState>;
      if (
        typeof parsed.sessionSecret === 'string' &&
        parsed.sessionSecret.length >= 32 &&
        typeof parsed.totpSecret === 'string' &&
        parsed.totpSecret.length >= 16 &&
        typeof parsed.sessionVersion === 'number'
      ) {
        const allowedEmails = Array.isArray(parsed.allowedEmails)
          ? Array.from(
              new Set(
                parsed.allowedEmails
                  .map(normalizeAdminEmail)
                  .filter((e): e is string => Boolean(e)),
              ),
            ).sort()
          : [];
        return {
          sessionSecret: parsed.sessionSecret,
          sessionVersion: parsed.sessionVersion,
          totpSecret: parsed.totpSecret,
          totpEnabled: parsed.totpEnabled === true,
          allowedEmails,
          updatedAt: parsed.updatedAt || new Date().toISOString(),
        };
      }
    } catch {
      // Rigenera sotto se corrotto
    }
  }

  const state: AuthState = {
    sessionSecret: randomHex(32),
    sessionVersion: 1,
    totpSecret: generateBase32Secret(20),
    totpEnabled: false,
    allowedEmails: [],
    updatedAt: new Date().toISOString(),
  };
  await saveAuthState(bucket, state);
  return state;
}

async function saveAuthState(bucket: R2Bucket, state: AuthState): Promise<void> {
  state.updatedAt = new Date().toISOString();
  await bucket.put(AUTH_STATE_KEY, JSON.stringify(state), {
    httpMetadata: { contentType: 'application/json' },
  });
}

async function readRateLimits(bucket: R2Bucket): Promise<RateLimitMap> {
  const obj = await bucket.get(RATELIMIT_KEY);
  if (!obj) return {};
  try {
    const raw = (await obj.json()) as unknown;
    return typeof raw === 'object' && raw !== null ? (raw as RateLimitMap) : {};
  } catch {
    return {};
  }
}

async function checkRateLimit(
  bucket: R2Bucket,
  ipHash: string,
): Promise<{ blocked: boolean; retryMinutes: number }> {
  const now = Date.now();
  const map = await readRateLimits(bucket);
  const entry = map[ipHash];
  if (!entry || entry.resetAt <= now) {
    return { blocked: false, retryMinutes: 0 };
  }
  if (entry.fails >= RATELIMIT_MAX_FAILS) {
    return {
      blocked: true,
      retryMinutes: Math.max(1, Math.ceil((entry.resetAt - now) / 60_000)),
    };
  }
  return { blocked: false, retryMinutes: 0 };
}

async function recordAuthFailure(bucket: R2Bucket, ipHash: string): Promise<void> {
  const now = Date.now();
  const map = await readRateLimits(bucket);
  // Pulizia voci scadute
  for (const [k, v] of Object.entries(map)) {
    if (v.resetAt <= now) delete map[k];
  }
  const existing = map[ipHash];
  if (!existing || existing.resetAt <= now) {
    map[ipHash] = { fails: 1, resetAt: now + RATELIMIT_WINDOW_MS };
  } else {
    map[ipHash] = { fails: existing.fails + 1, resetAt: existing.resetAt };
  }
  await bucket.put(RATELIMIT_KEY, JSON.stringify(map), {
    httpMetadata: { contentType: 'application/json' },
  });
}

async function clearAuthFailure(bucket: R2Bucket, ipHash: string): Promise<void> {
  const map = await readRateLimits(bucket);
  if (!map[ipHash]) return;
  delete map[ipHash];
  await bucket.put(RATELIMIT_KEY, JSON.stringify(map), {
    httpMetadata: { contentType: 'application/json' },
  });
}

async function verifyPassword(provided: string, expected: string): Promise<boolean> {
  const [hashA, hashB] = await Promise.all([sha256Hex(provided), sha256Hex(expected)]);
  return constantTimeEqualStr(hashA, hashB);
}

async function verifyGitHubPatPush(token: string, env: Env): Promise<boolean> {
  const cacheKey = await sha256Hex(token);
  const now = Date.now();
  const cached = tokenCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.allowed;
  }

  let allowed = false;
  try {
    const ghRes = await fetch(
      `${GITHUB_API_BASE}/repos/${encodeURIComponent(env.GITHUB_OWNER)}/${encodeURIComponent(env.GITHUB_REPO)}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': GITHUB_API_VERSION,
          'User-Agent': 'pocket-ultimate-inbox-worker',
        },
      },
    );
    if (ghRes.ok) {
      const repo = (await ghRes.json()) as { permissions?: { push?: boolean } };
      allowed = repo.permissions?.push === true;
    }
  } catch {
    allowed = false;
  }

  tokenCache.set(cacheKey, { allowed, expiresAt: now + TOKEN_CACHE_TTL_MS });
  if (tokenCache.size > 100) {
    for (const [k, v] of tokenCache.entries()) {
      if (v.expiresAt <= now) tokenCache.delete(k);
    }
  }
  return allowed;
}

async function requireAdmin(request: Request, env: Env): Promise<AdminAuthResult> {
  const authHeader = request.headers.get('Authorization') ?? '';
  const match = /^Bearer\s+(.+)$/i.exec(authHeader);
  if (!match) return { ok: false };
  const token = match[1].trim();
  if (!token) return { ok: false };

  // 1. Prova prima come session token firmato (Password + 2FA o Google Sign-In)
  if (token.includes('.') && env.GITHUB_TOKEN) {
    const state = await getOrCreateAuthState(env.INBOX_BUCKET);
    const payload = await verifySignedToken(
      state.sessionSecret,
      token,
      'admin_session',
      state.sessionVersion,
    );
    if (payload) {
      if (payload.authProvider === 'google') {
        const sessionEmail = payload.email?.toLowerCase() ?? '';
        if (!sessionEmail || !state.allowedEmails.includes(sessionEmail)) {
          return { ok: false };
        }
      }
      return { ok: true, mode: 'session', githubToken: env.GITHUB_TOKEN };
    }
  }

  // 2. Fallback: verifica come GitHub PAT con permesso push sulla repo
  const patAllowed = await verifyGitHubPatPush(token, env);
  if (patAllowed) {
    return { ok: true, mode: 'pat', githubToken: token };
  }

  return { ok: false };
}

function encodeBranchRef(branch: string): string {
  return branch
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/');
}

async function ghJson<T>(
  path: string,
  githubToken: string,
  init?: RequestInit,
): Promise<{ ok: true; data: T } | { ok: false; status: number; message: string }> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${githubToken}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': GITHUB_API_VERSION,
    'User-Agent': 'pocket-ultimate-inbox-worker',
  };
  if (init?.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${GITHUB_API_BASE}${path}`, {
    ...init,
    headers,
  });
  if (!res.ok) {
    let message = `Errore GitHub (${res.status}).`;
    try {
      const errBody = (await res.json()) as { message?: string };
      if (typeof errBody?.message === 'string' && errBody.message.trim()) {
        message = errBody.message;
      }
    } catch {
      // ignore
    }
    return { ok: false, status: res.status, message };
  }
  return { ok: true, data: (await res.json()) as T };
}

function decodeBase64ToBytes(raw: string): Uint8Array | null {
  try {
    const clean = raw.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '').replace(/\s+/g, '');
    if (!clean) return null;
    const binary = atob(clean);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function isJpegMagic(bytes: Uint8Array): boolean {
  return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

function clampText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

async function listAllSubmissions(bucket: R2Bucket): Promise<SubmissionMetadata[]> {
  const results: SubmissionMetadata[] = [];
  let cursor: string | undefined;

  do {
    const page = await bucket.list({
      prefix: SUBMISSIONS_PREFIX,
      limit: 250,
      cursor,
      include: ['customMetadata'],
    });
    for (const obj of page.objects) {
      if (!obj.key.endsWith('.jpg')) continue;
      const meta = obj.customMetadata ?? {};
      const fallbackId = obj.key.slice(SUBMISSIONS_PREFIX.length, -4);
      results.push({
        id: meta.id || fallbackId,
        teamName: meta.teamName || 'Squadra non indicata',
        playerName: meta.playerName || '',
        suggestedCard: meta.suggestedCard || '',
        note: meta.note || '',
        createdAt: meta.createdAt || obj.uploaded.toISOString(),
      });
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);

  results.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return results;
}

async function countSubmissions(bucket: R2Bucket): Promise<number> {
  let count = 0;
  let cursor: string | undefined;
  do {
    const page = await bucket.list({ prefix: SUBMISSIONS_PREFIX, limit: 250, cursor });
    count += page.objects.length;
    if (count >= MAX_PENDING_SUBMISSIONS) return count;
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return count;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const cors = getCorsHeaders(request, env);
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    try {
      // Public health check
      if (request.method === 'GET' && path === '/health') {
        return jsonResponse({ ok: true }, 200, cors);
      }

      // ── Auth endpoints (Password + 2FA TOTP & Google Sign-In) ───────────────
      if (request.method === 'GET' && path === '/auth/status') {
        const passwordAuthConfigured = Boolean(env.ADMIN_PASSWORD && env.GITHUB_TOKEN);
        const googleClientId = (env.GOOGLE_CLIENT_ID ?? '').trim() || null;
        const googleAuthConfigured = Boolean(googleClientId && env.GITHUB_TOKEN);
        const state = await getOrCreateAuthState(env.INBOX_BUCKET);
        return jsonResponse(
          {
            passwordAuthConfigured,
            totpEnabled: state.totpEnabled,
            googleAuthConfigured,
            googleClientId,
          },
          200,
          cors,
        );
      }

      if (request.method === 'POST' && path === '/auth/google') {
        const googleClientId = (env.GOOGLE_CLIENT_ID ?? '').trim();
        if (!googleClientId || !env.GITHUB_TOKEN) {
          return jsonResponse(
            {
              error:
                'Accesso con Google non ancora configurato sul Worker (imposta GOOGLE_CLIENT_ID con wrangler secret put e rifai il deploy).',
            },
            503,
            cors,
          );
        }

        const ipHash = await sha256Hex(request.headers.get('cf-connecting-ip') ?? 'unknown');
        const rl = await checkRateLimit(env.INBOX_BUCKET, ipHash);
        if (rl.blocked) {
          return jsonResponse(
            {
              error: `Troppi tentativi falliti. Riprova tra ${rl.retryMinutes} ${rl.retryMinutes === 1 ? 'minuto' : 'minuti'}.`,
            },
            429,
            cors,
          );
        }

        let body: { credential?: unknown };
        try {
          body = (await request.json()) as { credential?: unknown };
        } catch {
          return jsonResponse({ error: 'Richiesta JSON non valida.' }, 400, cors);
        }

        const credential = typeof body.credential === 'string' ? body.credential.trim() : '';
        if (!credential) {
          return jsonResponse({ error: 'Token Google mancante.' }, 400, cors);
        }

        let verified: { email: string; name: string };
        try {
          verified = await verifyGoogleIdToken(credential, googleClientId);
        } catch (err) {
          await recordAuthFailure(env.INBOX_BUCKET, ipHash);
          return jsonResponse(
            {
              error: err instanceof Error ? err.message : 'Verifica account Google fallita.',
            },
            401,
            cors,
          );
        }

        const state = await getOrCreateAuthState(env.INBOX_BUCKET);
        if (!state.allowedEmails.includes(verified.email)) {
          await recordAuthFailure(env.INBOX_BUCKET, ipHash);
          return jsonResponse(
            {
              error: `L’account Google ${verified.email} non è autorizzato. Chiedi all’admin principale di aggiungere la tua email nel pannello Admin.`,
            },
            403,
            cors,
          );
        }

        await clearAuthFailure(env.INBOX_BUCKET, ipHash);
        const session = await createSignedToken(
          state.sessionSecret,
          'admin_session',
          state.sessionVersion,
          SESSION_TTL_MS,
          { email: verified.email, authProvider: 'google' },
        );
        return jsonResponse(
          {
            status: 'ok',
            sessionToken: session.token,
            expiresAt: session.expiresAt,
            email: verified.email,
            name: verified.name,
          },
          200,
          cors,
        );
      }

      if (request.method === 'POST' && path === '/auth/login') {
        if (!env.ADMIN_PASSWORD || !env.GITHUB_TOKEN) {
          return jsonResponse(
            {
              error:
                'Login con password non ancora configurato sul Worker (imposta ADMIN_PASSWORD e GITHUB_TOKEN con wrangler secret put).',
            },
            503,
            cors,
          );
        }

        const ipHash = await sha256Hex(request.headers.get('cf-connecting-ip') ?? 'unknown');
        const rl = await checkRateLimit(env.INBOX_BUCKET, ipHash);
        if (rl.blocked) {
          return jsonResponse(
            {
              error: `Troppi tentativi falliti. Riprova tra ${rl.retryMinutes} ${rl.retryMinutes === 1 ? 'minuto' : 'minuti'}.`,
            },
            429,
            cors,
          );
        }

        let body: { password?: unknown; totpCode?: unknown };
        try {
          body = (await request.json()) as { password?: unknown; totpCode?: unknown };
        } catch {
          return jsonResponse({ error: 'Richiesta JSON non valida.' }, 400, cors);
        }

        const password = typeof body.password === 'string' ? body.password : '';
        if (!password) {
          return jsonResponse({ error: 'Inserisci la password admin.' }, 400, cors);
        }

        const okPassword = await verifyPassword(password, env.ADMIN_PASSWORD);
        if (!okPassword) {
          await recordAuthFailure(env.INBOX_BUCKET, ipHash);
          return jsonResponse({ error: 'Password non valida.' }, 401, cors);
        }

        const state = await getOrCreateAuthState(env.INBOX_BUCKET);

        // Prima configurazione 2FA: restituisce QR URI + chiave manuale con token temporaneo
        if (!state.totpEnabled) {
          const setup = await createSignedToken(
            state.sessionSecret,
            'setup_2fa',
            state.sessionVersion,
            SETUP_2FA_TTL_MS,
          );
          return jsonResponse(
            {
              status: 'setup_2fa',
              setupToken: setup.token,
              otpauthUrl: buildOtpAuthUri(state.totpSecret, 'Admin', 'Pocket Ultimate'),
              manualSecret: state.totpSecret,
            },
            200,
            cors,
          );
        }

        const totpCode = typeof body.totpCode === 'string' ? body.totpCode.trim() : '';
        if (!totpCode) {
          return jsonResponse({ status: 'needs_2fa' }, 200, cors);
        }

        const okTotp = await verifyTotpCode(state.totpSecret, totpCode);
        if (!okTotp) {
          await recordAuthFailure(env.INBOX_BUCKET, ipHash);
          return jsonResponse({ error: 'Codice 2FA non valido o scaduto.' }, 401, cors);
        }

        await clearAuthFailure(env.INBOX_BUCKET, ipHash);
        const session = await createSignedToken(
          state.sessionSecret,
          'admin_session',
          state.sessionVersion,
          SESSION_TTL_MS,
          { authProvider: 'password_2fa' },
        );
        return jsonResponse(
          {
            status: 'ok',
            sessionToken: session.token,
            expiresAt: session.expiresAt,
          },
          200,
          cors,
        );
      }

      if (request.method === 'POST' && path === '/auth/setup-2fa') {
        if (!env.ADMIN_PASSWORD || !env.GITHUB_TOKEN) {
          return jsonResponse({ error: 'Auth non configurata sul Worker.' }, 503, cors);
        }

        const ipHash = await sha256Hex(request.headers.get('cf-connecting-ip') ?? 'unknown');
        const rl = await checkRateLimit(env.INBOX_BUCKET, ipHash);
        if (rl.blocked) {
          return jsonResponse(
            { error: `Troppi tentativi falliti. Riprova tra ${rl.retryMinutes} minuti.` },
            429,
            cors,
          );
        }

        let body: { setupToken?: unknown; totpCode?: unknown };
        try {
          body = (await request.json()) as { setupToken?: unknown; totpCode?: unknown };
        } catch {
          return jsonResponse({ error: 'Richiesta JSON non valida.' }, 400, cors);
        }

        const setupToken = typeof body.setupToken === 'string' ? body.setupToken.trim() : '';
        const totpCode = typeof body.totpCode === 'string' ? body.totpCode.trim() : '';
        if (!setupToken || !totpCode) {
          return jsonResponse({ error: 'Inserisci il codice a 6 cifre dall’app Authenticator.' }, 400, cors);
        }

        const state = await getOrCreateAuthState(env.INBOX_BUCKET);
        const verifiedSetup = await verifySignedToken(
          state.sessionSecret,
          setupToken,
          'setup_2fa',
          state.sessionVersion,
        );
        if (!verifiedSetup) {
          return jsonResponse(
            { error: 'Sessione di configurazione scaduta. Inserisci di nuovo la password.' },
            401,
            cors,
          );
        }

        const okTotp = await verifyTotpCode(state.totpSecret, totpCode);
        if (!okTotp) {
          await recordAuthFailure(env.INBOX_BUCKET, ipHash);
          return jsonResponse(
            { error: 'Codice non valido. Controlla che l’ora del telefono sia automatica e riprova.' },
            401,
            cors,
          );
        }

        state.totpEnabled = true;
        await saveAuthState(env.INBOX_BUCKET, state);
        await clearAuthFailure(env.INBOX_BUCKET, ipHash);

        const session = await createSignedToken(
          state.sessionSecret,
          'admin_session',
          state.sessionVersion,
          SESSION_TTL_MS,
          { authProvider: 'password_2fa' },
        );
        return jsonResponse(
          {
            status: 'ok',
            sessionToken: session.token,
            expiresAt: session.expiresAt,
          },
          200,
          cors,
        );
      }

      // ── Public player upload endpoint ───────────────────────────────────────
      if (request.method === 'POST' && path === '/submissions') {
        const providedKey = (
          request.headers.get('X-Invite-Key') ??
          url.searchParams.get('k') ??
          ''
        ).trim();
        const activeKey = await getOrCreateInviteCode(env.INBOX_BUCKET);
        if (!providedKey || !constantTimeEqualStr(providedKey, activeKey)) {
          return jsonResponse(
            { error: 'Link o codice invito non valido. Chiedi il link aggiornato all’admin.' },
            403,
            cors,
          );
        }

        const pendingCount = await countSubmissions(env.INBOX_BUCKET);
        if (pendingCount >= MAX_PENDING_SUBMISSIONS) {
          return jsonResponse(
            { error: 'La coda foto è piena (200 in attesa). Riprova dopo che l’admin ne avrà approvate alcune.' },
            429,
            cors,
          );
        }

        let body: Record<string, unknown>;
        try {
          body = (await request.json()) as Record<string, unknown>;
        } catch {
          return jsonResponse({ error: 'Richiesta JSON non valida.' }, 400, cors);
        }

        const teamName = clampText(body.teamName, 60);
        if (!teamName) {
          return jsonResponse({ error: 'Inserisci il nome della squadra.' }, 400, cors);
        }
        const playerName = clampText(body.playerName, 40);
        const suggestedCard = clampText(body.suggestedCard, 40);
        const note = clampText(body.note, 120);

        if (typeof body.imageBase64 !== 'string') {
          return jsonResponse({ error: 'Immagine mancante.' }, 400, cors);
        }
        const bytes = decodeBase64ToBytes(body.imageBase64);
        if (!bytes || bytes.length === 0) {
          return jsonResponse({ error: 'Immagine non valida.' }, 400, cors);
        }
        if (bytes.length > MAX_IMAGE_BYTES) {
          return jsonResponse({ error: 'Foto troppo grande (massimo 500 KB dopo compressione).' }, 413, cors);
        }
        if (!isJpegMagic(bytes)) {
          return jsonResponse({ error: 'Sono accettate solo immagini JPEG compresse.' }, 415, cors);
        }

        const id = generateSubmissionId();
        const createdAt = new Date().toISOString();
        const metadata: SubmissionMetadata = {
          id,
          teamName,
          playerName,
          suggestedCard,
          note,
          createdAt,
        };

        await env.INBOX_BUCKET.put(`${SUBMISSIONS_PREFIX}${id}.jpg`, bytes, {
          httpMetadata: { contentType: 'image/jpeg' },
          customMetadata: {
            id: metadata.id,
            teamName: metadata.teamName,
            playerName: metadata.playerName,
            suggestedCard: metadata.suggestedCard,
            note: metadata.note,
            createdAt: metadata.createdAt,
          },
        });

        return jsonResponse({ id, createdAt }, 201, cors);
      }

      // ── Protected /admin/* endpoints (Session 2FA OR GitHub PAT) ───────────
      if (path.startsWith('/admin/')) {
        const auth = await requireAdmin(request, env);
        if (!auth.ok) {
          return jsonResponse(
            { error: 'Non autorizzato o sessione scaduta. Effettua di nuovo l’accesso.' },
            401,
            cors,
          );
        }

        if (request.method === 'POST' && path === '/admin/logout-all') {
          const state = await getOrCreateAuthState(env.INBOX_BUCKET);
          state.sessionVersion += 1;
          await saveAuthState(env.INBOX_BUCKET, state);
          return jsonResponse({ ok: true }, 200, cors);
        }

        // Authorized Google admin emails allowlist
        if (request.method === 'GET' && path === '/admin/allowed-emails') {
          const state = await getOrCreateAuthState(env.INBOX_BUCKET);
          const googleAuthConfigured = Boolean(
            (env.GOOGLE_CLIENT_ID ?? '').trim() && env.GITHUB_TOKEN,
          );
          return jsonResponse(
            { emails: state.allowedEmails, googleAuthConfigured },
            200,
            cors,
          );
        }

        if (request.method === 'POST' && path === '/admin/allowed-emails') {
          let body: { email?: unknown };
          try {
            body = (await request.json()) as { email?: unknown };
          } catch {
            return jsonResponse({ error: 'Richiesta JSON non valida.' }, 400, cors);
          }
          const normalized = normalizeAdminEmail(body.email);
          if (!normalized) {
            return jsonResponse({ error: 'Inserisci un indirizzo email valido.' }, 400, cors);
          }
          const state = await getOrCreateAuthState(env.INBOX_BUCKET);
          if (
            !state.allowedEmails.includes(normalized) &&
            state.allowedEmails.length >= MAX_ALLOWED_EMAILS
          ) {
            return jsonResponse(
              { error: `Limite massimo raggiunto (${MAX_ALLOWED_EMAILS} email admin).` },
              400,
              cors,
            );
          }
          state.allowedEmails = Array.from(new Set([...state.allowedEmails, normalized])).sort();
          await saveAuthState(env.INBOX_BUCKET, state);
          return jsonResponse({ emails: state.allowedEmails }, 200, cors);
        }

        if (request.method === 'DELETE' && path === '/admin/allowed-emails') {
          let rawEmail: unknown = url.searchParams.get('email');
          if (!rawEmail) {
            try {
              const body = (await request.json()) as { email?: unknown };
              rawEmail = body.email;
            } catch {
              rawEmail = null;
            }
          }
          const normalized = normalizeAdminEmail(rawEmail);
          if (!normalized) {
            return jsonResponse({ error: 'Email da rimuovere non valida.' }, 400, cors);
          }
          const state = await getOrCreateAuthState(env.INBOX_BUCKET);
          state.allowedEmails = state.allowedEmails.filter((e) => e !== normalized);
          await saveAuthState(env.INBOX_BUCKET, state);
          return jsonResponse({ emails: state.allowedEmails }, 200, cors);
        }

        // GitHub Proxy: session info & branches
        if (request.method === 'GET' && path === '/admin/github/session') {
          const [userRes, repoRes, branchesRes] = await Promise.all([
            ghJson<{ login: string; avatar_url: string; name?: string | null }>(
              '/user',
              auth.githubToken,
            ),
            ghJson<{ default_branch: string; permissions?: { push?: boolean } }>(
              `/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}`,
              auth.githubToken,
            ),
            ghJson<Array<{ name: string }>>(
              `/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}/branches?per_page=100`,
              auth.githubToken,
            ),
          ]);
          if (!userRes.ok) return jsonResponse({ error: userRes.message }, userRes.status, cors);
          if (!repoRes.ok) return jsonResponse({ error: repoRes.message }, repoRes.status, cors);
          if (!branchesRes.ok) {
            return jsonResponse({ error: branchesRes.message }, branchesRes.status, cors);
          }
          if (!repoRes.data.permissions?.push) {
            return jsonResponse(
              { error: 'Il token GitHub del Worker non ha permessi Contents: Read & Write.' },
              403,
              cors,
            );
          }
          const branches = branchesRes.data.map((b) => b.name);
          const defaultBranch = repoRes.data.default_branch || 'main';
          if (!branches.includes(defaultBranch)) branches.unshift(defaultBranch);
          return jsonResponse(
            {
              login: userRes.data.login,
              avatarUrl: userRes.data.avatar_url,
              name: userRes.data.name?.trim() || userRes.data.login,
              branches,
              defaultBranch,
            },
            200,
            cors,
          );
        }

        // GitHub Proxy: read manifest.json for a branch
        if (request.method === 'GET' && path === '/admin/github/manifest') {
          const branch = (url.searchParams.get('branch') ?? 'main').trim() || 'main';
          const fileRes = await ghJson<{ content?: string }>(
            `/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}/contents/${MANIFEST_REPO_PATH}?ref=${encodeURIComponent(branch)}`,
            auth.githubToken,
          );
          if (!fileRes.ok) {
            if (fileRes.status === 404) {
              return jsonResponse({ existsOnBranch: false }, 200, cors);
            }
            return jsonResponse({ error: fileRes.message }, fileRes.status, cors);
          }
          return jsonResponse(
            { existsOnBranch: true, contentBase64: fileRes.data.content ?? '' },
            200,
            cors,
          );
        }

        // GitHub Proxy: single atomic commit via Git Data API
        if (request.method === 'POST' && path === '/admin/github/commit') {
          let body: {
            branch?: unknown;
            message?: unknown;
            manifestJson?: unknown;
            uploads?: unknown;
            deleteRepoPaths?: unknown;
          };
          try {
            body = (await request.json()) as typeof body;
          } catch {
            return jsonResponse({ error: 'Richiesta JSON non valida.' }, 400, cors);
          }

          const branch = typeof body.branch === 'string' && body.branch.trim()
            ? body.branch.trim()
            : 'main';
          const message =
            typeof body.message === 'string' && body.message.trim()
              ? body.message.trim()
              : 'chore(teams): aggiornamento squadre e foto da Admin';
          const manifestJson = typeof body.manifestJson === 'string' ? body.manifestJson : '';
          if (!manifestJson) {
            return jsonResponse({ error: 'Manifest mancante.' }, 400, cors);
          }

          const rawUploads = Array.isArray(body.uploads) ? body.uploads : [];
          const safeUploads = rawUploads
            .filter(
              (u): u is { repoPath: string; base64: string } =>
                typeof u === 'object' &&
                u !== null &&
                typeof (u as { repoPath?: unknown }).repoPath === 'string' &&
                typeof (u as { base64?: unknown }).base64 === 'string',
            )
            .map((u) => ({
              repoPath: u.repoPath.replace(/^\/+/, ''),
              base64: u.base64,
            }))
            .filter(
              (u) => u.repoPath.startsWith(ALLOWED_TEAM_PREFIX) && !u.repoPath.includes('..'),
            );

          const rawDeletes = Array.isArray(body.deleteRepoPaths) ? body.deleteRepoPaths : [];
          const safeDeleteCandidates = Array.from(
            new Set(
              rawDeletes
                .filter((p): p is string => typeof p === 'string')
                .map((p) => p.replace(/^\/+/, ''))
                .filter(
                  (p) =>
                    p.startsWith(ALLOWED_TEAM_PREFIX) &&
                    !p.includes('..') &&
                    p !== MANIFEST_REPO_PATH,
                ),
            ),
          );

          const refPath = encodeBranchRef(branch);
          const refRes = await ghJson<{ object: { sha: string } }>(
            `/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}/git/ref/heads/${refPath}`,
            auth.githubToken,
          );
          if (!refRes.ok) return jsonResponse({ error: refRes.message }, refRes.status, cors);
          const baseCommitSha = refRes.data.object.sha;

          const commitBaseRes = await ghJson<{ tree: { sha: string } }>(
            `/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}/git/commits/${baseCommitSha}`,
            auth.githubToken,
          );
          if (!commitBaseRes.ok) {
            return jsonResponse({ error: commitBaseRes.message }, commitBaseRes.status, cors);
          }
          const baseTreeSha = commitBaseRes.data.tree.sha;

          let validDeletes: string[] = [];
          if (safeDeleteCandidates.length > 0) {
            const fullTreeRes = await ghJson<{
              tree?: Array<{ path?: string; type?: string }>;
            }>(
              `/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}/git/trees/${baseTreeSha}?recursive=1`,
              auth.githubToken,
            );
            if (!fullTreeRes.ok) {
              return jsonResponse({ error: fullTreeRes.message }, fullTreeRes.status, cors);
            }
            const existingPaths = new Set(
              (fullTreeRes.data.tree ?? [])
                .filter((entry) => entry.type === 'blob' && typeof entry.path === 'string')
                .map((entry) => entry.path as string),
            );
            validDeletes = safeDeleteCandidates.filter((p) => existingPaths.has(p));
          }

          const uploadedPathSet = new Set(safeUploads.map((u) => u.repoPath));
          const blobInputs: Array<{ path: string; content: string; encoding: 'utf-8' | 'base64' }> = [
            ...safeUploads.map((u) => ({
              path: u.repoPath,
              content: u.base64,
              encoding: 'base64' as const,
            })),
            {
              path: MANIFEST_REPO_PATH,
              content: manifestJson,
              encoding: 'utf-8' as const,
            },
          ];

          const createdBlobs: Array<{ path: string; sha: string }> = [];
          for (let i = 0; i < blobInputs.length; i += 4) {
            const slice = blobInputs.slice(i, i + 4);
            const batch = await Promise.all(
              slice.map(async (item) => {
                const bRes = await ghJson<{ sha: string }>(
                  `/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}/git/blobs`,
                  auth.githubToken,
                  {
                    method: 'POST',
                    body: JSON.stringify({ content: item.content, encoding: item.encoding }),
                  },
                );
                if (!bRes.ok) throw new Error(bRes.message);
                return { path: item.path, sha: bRes.data.sha };
              }),
            );
            createdBlobs.push(...batch);
          }

          const treeEntries = [
            ...createdBlobs.map((b) => ({
              path: b.path,
              mode: '100644' as const,
              type: 'blob' as const,
              sha: b.sha,
            })),
            ...validDeletes
              .filter((p) => !uploadedPathSet.has(p))
              .map((p) => ({
                path: p,
                mode: '100644' as const,
                type: 'blob' as const,
                sha: null,
              })),
          ];

          const newTreeRes = await ghJson<{ sha: string }>(
            `/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}/git/trees`,
            auth.githubToken,
            {
              method: 'POST',
              body: JSON.stringify({ base_tree: baseTreeSha, tree: treeEntries }),
            },
          );
          if (!newTreeRes.ok) {
            return jsonResponse({ error: newTreeRes.message }, newTreeRes.status, cors);
          }

          const newCommitRes = await ghJson<{ sha: string; html_url?: string }>(
            `/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}/git/commits`,
            auth.githubToken,
            {
              method: 'POST',
              body: JSON.stringify({
                message,
                tree: newTreeRes.data.sha,
                parents: [baseCommitSha],
              }),
            },
          );
          if (!newCommitRes.ok) {
            return jsonResponse({ error: newCommitRes.message }, newCommitRes.status, cors);
          }

          const patchRes = await ghJson<{ object: { sha: string } }>(
            `/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}/git/refs/heads/${refPath}`,
            auth.githubToken,
            {
              method: 'PATCH',
              body: JSON.stringify({ sha: newCommitRes.data.sha }),
            },
          );
          if (!patchRes.ok) {
            return jsonResponse({ error: patchRes.message }, patchRes.status, cors);
          }

          return jsonResponse(
            {
              commitSha: newCommitRes.data.sha,
              commitUrl:
                newCommitRes.data.html_url ||
                `https://github.com/${env.GITHUB_OWNER}/${env.GITHUB_REPO}/commit/${newCommitRes.data.sha}`,
            },
            200,
            cors,
          );
        }

        // Inbox moderation endpoints
        if (request.method === 'GET' && path === '/admin/submissions') {
          const [inviteCode, submissions] = await Promise.all([
            getOrCreateInviteCode(env.INBOX_BUCKET),
            listAllSubmissions(env.INBOX_BUCKET),
          ]);
          return jsonResponse({ inviteCode, submissions }, 200, cors);
        }

        if (request.method === 'POST' && path === '/admin/invite/rotate') {
          const inviteCode = await rotateInviteCode(env.INBOX_BUCKET);
          return jsonResponse({ inviteCode }, 200, cors);
        }

        if (request.method === 'POST' && path === '/admin/submissions/delete-batch') {
          let body: { ids?: unknown };
          try {
            body = (await request.json()) as { ids?: unknown };
          } catch {
            return jsonResponse({ error: 'Richiesta JSON non valida.' }, 400, cors);
          }
          const ids = Array.isArray(body.ids)
            ? body.ids.filter((x): x is string => typeof x === 'string' && isValidSubmissionId(x))
            : [];
          const keys = ids.map((id) => `${SUBMISSIONS_PREFIX}${id}.jpg`);
          if (keys.length > 0) {
            await env.INBOX_BUCKET.delete(keys);
          }
          return jsonResponse({ deleted: keys.length }, 200, cors);
        }

        const imgMatch = /^\/admin\/submissions\/([^/]+)\/image$/.exec(path);
        if (request.method === 'GET' && imgMatch) {
          const id = imgMatch[1];
          if (!isValidSubmissionId(id)) {
            return jsonResponse({ error: 'ID non valido.' }, 400, cors);
          }
          const obj = await env.INBOX_BUCKET.get(`${SUBMISSIONS_PREFIX}${id}.jpg`);
          if (!obj) {
            return jsonResponse({ error: 'Foto non trovata.' }, 404, cors);
          }
          return new Response(obj.body, {
            status: 200,
            headers: {
              ...cors,
              'Content-Type': 'image/jpeg',
              'Cache-Control': 'private, max-age=300',
            },
          });
        }

        const delMatch = /^\/admin\/submissions\/([^/]+)$/.exec(path);
        if (request.method === 'DELETE' && delMatch) {
          const id = delMatch[1];
          if (!isValidSubmissionId(id)) {
            return jsonResponse({ error: 'ID non valido.' }, 400, cors);
          }
          await env.INBOX_BUCKET.delete(`${SUBMISSIONS_PREFIX}${id}.jpg`);
          return jsonResponse({ deleted: id }, 200, cors);
        }
      }

      return jsonResponse({ error: 'Endpoint non trovato.' }, 404, cors);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Errore interno del server.';
      return jsonResponse({ error: msg }, 500, cors);
    }
  },
};
