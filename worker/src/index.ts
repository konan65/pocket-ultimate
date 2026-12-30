export interface Env {
  INBOX_BUCKET: R2Bucket;
  GITHUB_OWNER: string;
  GITHUB_REPO: string;
  ALLOWED_ORIGINS: string;
}

interface InboxConfig {
  inviteCode: string;
  updatedAt: string;
}

interface SubmissionMetadata {
  id: string;
  teamName: string;
  playerName: string;
  suggestedCard: string;
  note: string;
  createdAt: string;
}

const CONFIG_KEY = '_meta/config.json';
const SUBMISSIONS_PREFIX = 'submissions/';
const MAX_PENDING_SUBMISSIONS = 200;
const MAX_IMAGE_BYTES = 500 * 1024;
const TOKEN_CACHE_TTL_MS = 60_000;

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

function generateInviteCode(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `lsdf-${hex}`;
}

function generateSubmissionId(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${Date.now()}-${hex}`;
}

function isValidSubmissionId(id: string): boolean {
  return /^[0-9a-zA-Z_-]+$/.test(id) && id.length <= 64;
}

function constantTimeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const bufA = enc.encode(a);
  const bufB = enc.encode(b);
  if (bufA.length !== bufB.length) {
    let dummy = 0;
    for (let i = 0; i < bufA.length; i += 1) {
      dummy |= bufA[i] ^ (bufB[i % Math.max(1, bufB.length)] ?? 0);
    }
    return dummy === 0 && false;
  }
  let diff = 0;
  for (let i = 0; i < bufA.length; i += 1) {
    diff |= bufA[i] ^ bufB[i];
  }
  return diff === 0;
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

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function requireGitHubAdmin(request: Request, env: Env): Promise<boolean> {
  const auth = request.headers.get('Authorization') ?? '';
  const match = /^Bearer\s+(.+)$/i.exec(auth);
  if (!match) return false;
  const token = match[1].trim();
  if (!token) return false;

  const cacheKey = await sha256Hex(token);
  const now = Date.now();
  const cached = tokenCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.allowed;
  }

  let allowed = false;
  try {
    const ghRes = await fetch(
      `https://api.github.com/repos/${encodeURIComponent(env.GITHUB_OWNER)}/${encodeURIComponent(env.GITHUB_REPO)}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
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

      // Public upload endpoint protected by invite code
      if (request.method === 'POST' && path === '/submissions') {
        const providedKey = (
          request.headers.get('X-Invite-Key') ??
          url.searchParams.get('k') ??
          ''
        ).trim();
        const activeKey = await getOrCreateInviteCode(env.INBOX_BUCKET);
        if (!providedKey || !constantTimeEqual(providedKey, activeKey)) {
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

      // All /admin/* endpoints require a GitHub token with push access on konan65/pocket-ultimate
      if (path.startsWith('/admin/')) {
        const isAdmin = await requireGitHubAdmin(request, env);
        if (!isAdmin) {
          return jsonResponse(
            { error: 'Non autorizzato: serve un token GitHub con permessi di scrittura sulla repo.' },
            401,
            cors,
          );
        }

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
