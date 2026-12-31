export interface VerifiedGoogleUser {
  email: string;
  name: string;
  picture?: string;
}

interface GoogleJwk extends JsonWebKey {
  kid?: string;
  kty?: string;
  alg?: string;
  use?: string;
}

interface GoogleJwksResponse {
  keys?: GoogleJwk[];
}

interface JwtHeader {
  alg?: string;
  kid?: string;
}

interface GoogleIdTokenPayload {
  iss?: string;
  aud?: string;
  exp?: number;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
}

const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DEFAULT_JWKS_TTL_MS = 3600 * 1000;
const MIN_JWKS_TTL_MS = 60 * 1000;
const MAX_JWKS_TTL_MS = 3600 * 1000;
const CLOCK_SKEW_SECONDS = 60;

let jwksCache: { keys: GoogleJwk[]; expiresAt: number } | null = null;

export function resetGoogleJwksCacheForTests(): void {
  jwksCache = null;
}

export function normalizeAdminEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const normalized = raw.trim().toLowerCase();
  if (!normalized || normalized.length > 120) return null;
  if (!EMAIL_RE.test(normalized)) return null;
  return normalized;
}

function base64UrlDecodeBytes(input: string): Uint8Array<ArrayBuffer> | null {
  try {
    const padded = input.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const binary = atob(padded + '='.repeat(padLen));
    const bytes = new Uint8Array(new ArrayBuffer(binary.length));
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function parseJsonBase64Url<T>(segment: string): T | null {
  const bytes = base64UrlDecodeBytes(segment);
  if (!bytes) return null;
  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as T;
  } catch {
    return null;
  }
}

function parseCacheControlMaxAgeMs(headerValue: string | null): number {
  if (!headerValue) return DEFAULT_JWKS_TTL_MS;
  const match = /max-age=(\d+)/i.exec(headerValue);
  if (!match) return DEFAULT_JWKS_TTL_MS;
  const seconds = Number(match[1]);
  if (!Number.isFinite(seconds) || seconds <= 0) return DEFAULT_JWKS_TTL_MS;
  const ms = seconds * 1000;
  return Math.max(MIN_JWKS_TTL_MS, Math.min(MAX_JWKS_TTL_MS, ms));
}

async function fetchGoogleJwks(
  fetchImpl: typeof fetch,
  nowMs: number,
  bypassCache: boolean,
): Promise<{ keys: GoogleJwk[]; fromCache: boolean }> {
  if (!bypassCache && jwksCache && jwksCache.expiresAt > nowMs) {
    return { keys: jwksCache.keys, fromCache: true };
  }

  const res = await fetchImpl(GOOGLE_JWKS_URL, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`Impossibile recuperare le chiavi pubbliche Google (${res.status}).`);
  }

  const body = (await res.json()) as GoogleJwksResponse;
  const keys = Array.isArray(body?.keys) ? body.keys : [];
  const ttlMs = parseCacheControlMaxAgeMs(res.headers.get('Cache-Control'));
  jwksCache = { keys, expiresAt: nowMs + ttlMs };
  return { keys, fromCache: false };
}

export async function verifyGoogleIdToken(
  idToken: string,
  expectedClientId: string,
  options?: { fetchImpl?: typeof fetch; nowMs?: number },
): Promise<VerifiedGoogleUser> {
  const cleanClientId = expectedClientId.trim();
  if (!cleanClientId) {
    throw new Error('GOOGLE_CLIENT_ID non configurato sul Worker.');
  }

  const parts = idToken.trim().split('.');
  if (parts.length !== 3) {
    throw new Error('Token Google non valido (formato JWT errato).');
  }

  const [headerB64, payloadB64, sigB64] = parts;
  const header = parseJsonBase64Url<JwtHeader>(headerB64);
  if (!header || header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid.trim()) {
    throw new Error('Intestazione del token Google non valida o algoritmo non supportato.');
  }

  const payload = parseJsonBase64Url<GoogleIdTokenPayload>(payloadB64);
  if (!payload) {
    throw new Error('Payload del token Google non leggibile.');
  }

  const sigBytes = base64UrlDecodeBytes(sigB64);
  if (!sigBytes || sigBytes.length === 0) {
    throw new Error('Firma del token Google mancante o malformata.');
  }

  if (payload.aud !== cleanClientId) {
    throw new Error('Token Google non destinato a questa applicazione (audience non valida).');
  }

  if (payload.iss !== 'https://accounts.google.com' && payload.iss !== 'accounts.google.com') {
    throw new Error('Emittente del token Google non valido.');
  }

  const nowMs = options?.nowMs ?? Date.now();
  const nowSec = Math.floor(nowMs / 1000);
  if (typeof payload.exp !== 'number' || nowSec >= payload.exp + CLOCK_SKEW_SECONDS) {
    throw new Error('Token Google scaduto. Riprova ad accedere.');
  }

  if (payload.email_verified !== true) {
    throw new Error('L’indirizzo email dell’account Google non risulta verificato.');
  }

  const normalizedEmail = normalizeAdminEmail(payload.email);
  if (!normalizedEmail) {
    throw new Error('Email dell’account Google mancante o non valida.');
  }

  const fetchImpl = options?.fetchImpl ?? fetch;
  let { keys, fromCache } = await fetchGoogleJwks(fetchImpl, nowMs, false);
  let jwk = keys.find((k) => k.kid === header.kid && k.kty === 'RSA');

  if (!jwk && fromCache) {
    const refreshed = await fetchGoogleJwks(fetchImpl, nowMs, true);
    jwk = refreshed.keys.find((k) => k.kid === header.kid && k.kty === 'RSA');
  }

  if (!jwk) {
    throw new Error('Chiave di firma Google non trovata. Riprova ad accedere.');
  }

  let cryptoKey: CryptoKey;
  try {
    cryptoKey = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    );
  } catch {
    throw new Error('Chiave pubblica Google non valida.');
  }

  const signedData = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const isValid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    sigBytes,
    signedData,
  );

  if (!isValid) {
    throw new Error('Firma del token Google non valida.');
  }

  return {
    email: normalizedEmail,
    name:
      typeof payload.name === 'string' && payload.name.trim()
        ? payload.name.trim()
        : normalizedEmail,
    ...(typeof payload.picture === 'string' && payload.picture.trim()
      ? { picture: payload.picture.trim() }
      : {}),
  };
}
