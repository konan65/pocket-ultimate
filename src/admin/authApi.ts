import { TEAMS, parseTeamsManifest, serializeTeamsManifest, type TeamConfig } from '../teams';
import {
  base64ToUtf8,
  type AdminAuthSession,
  type CommitAdminResult,
  type StagedUpload,
} from './githubApi';
import { INBOX_API_URL } from './inboxApi';

export const ADMIN_SESSION_STORAGE_KEY = 'pu_admin_session_v1';

export type AdminSessionProvider = 'password_2fa' | 'google';

export interface SavedAdminSession {
  token: string;
  expiresAt: string;
  email?: string;
  provider?: AdminSessionProvider;
}

export interface AuthStatusResponse {
  passwordAuthConfigured: boolean;
  totpEnabled: boolean;
  googleAuthConfigured: boolean;
  googleClientId: string | null;
}

export interface GoogleLoginResponse {
  status: 'ok';
  sessionToken: string;
  expiresAt: string;
  email: string;
  name: string;
}

export type LoginResponse =
  | { status: 'ok'; sessionToken: string; expiresAt: string }
  | { status: 'needs_2fa' }
  | {
      status: 'setup_2fa';
      setupToken: string;
      otpauthUrl: string;
      manualSecret: string;
    };

export function loadSavedAdminSession(): SavedAdminSession | null {
  try {
    const raw = window.localStorage.getItem(ADMIN_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedAdminSession>;
    if (typeof parsed.token !== 'string' || typeof parsed.expiresAt !== 'string') {
      return null;
    }
    const expMs = Date.parse(parsed.expiresAt);
    if (Number.isNaN(expMs) || Date.now() >= expMs) {
      window.localStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
      return null;
    }
    return {
      token: parsed.token,
      expiresAt: parsed.expiresAt,
      ...(typeof parsed.email === 'string' && parsed.email.trim()
        ? { email: parsed.email.trim() }
        : {}),
      ...(parsed.provider === 'google' || parsed.provider === 'password_2fa'
        ? { provider: parsed.provider }
        : {}),
    };
  } catch {
    return null;
  }
}

export function saveAdminSession(
  token: string,
  expiresAt: string,
  meta?: { email?: string; provider?: AdminSessionProvider },
): void {
  try {
    const payload: SavedAdminSession = {
      token,
      expiresAt,
      ...(meta?.email ? { email: meta.email } : {}),
      ...(meta?.provider ? { provider: meta.provider } : {}),
    };
    window.localStorage.setItem(ADMIN_SESSION_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage errors
  }
}

export function clearSavedAdminSession(): void {
  try {
    window.localStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
}

async function parseError(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string };
    if (typeof body?.error === 'string' && body.error.trim()) {
      return body.error;
    }
  } catch {
    // ignore
  }
  return fallback;
}

export async function fetchAuthStatus(
  baseUrl: string = INBOX_API_URL,
): Promise<AuthStatusResponse> {
  const clean = baseUrl.replace(/\/+$/, '');
  const fallback: AuthStatusResponse = {
    passwordAuthConfigured: false,
    totpEnabled: false,
    googleAuthConfigured: false,
    googleClientId: null,
  };
  if (!clean) {
    return fallback;
  }
  const res = await fetch(`${clean}/auth/status`, { cache: 'no-store' });
  if (!res.ok) {
    return fallback;
  }
  const data = (await res.json()) as Partial<AuthStatusResponse>;
  return {
    passwordAuthConfigured: data.passwordAuthConfigured === true,
    totpEnabled: data.totpEnabled === true,
    googleAuthConfigured: data.googleAuthConfigured === true,
    googleClientId:
      typeof data.googleClientId === 'string' && data.googleClientId.trim()
        ? data.googleClientId.trim()
        : null,
  };
}

export async function loginAdminGoogle(
  credential: string,
  baseUrl: string = INBOX_API_URL,
): Promise<GoogleLoginResponse> {
  const clean = baseUrl.replace(/\/+$/, '');
  const res = await fetch(`${clean}/auth/google`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ credential }),
  });
  if (!res.ok) {
    throw new Error(await parseError(res, `Errore accesso Google (${res.status}).`));
  }
  return (await res.json()) as GoogleLoginResponse;
}

export async function fetchAllowedAdminEmails(
  sessionToken: string,
  baseUrl: string = INBOX_API_URL,
): Promise<{ emails: string[]; googleAuthConfigured: boolean }> {
  const clean = baseUrl.replace(/\/+$/, '');
  const res = await fetch(`${clean}/admin/allowed-emails`, {
    headers: { Authorization: `Bearer ${sessionToken.trim()}` },
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(await parseError(res, `Errore caricamento admin (${res.status}).`));
  }
  const data = (await res.json()) as { emails?: string[]; googleAuthConfigured?: boolean };
  return {
    emails: Array.isArray(data.emails) ? data.emails : [],
    googleAuthConfigured: data.googleAuthConfigured === true,
  };
}

export async function addAllowedAdminEmail(
  sessionToken: string,
  email: string,
  baseUrl: string = INBOX_API_URL,
): Promise<{ emails: string[] }> {
  const clean = baseUrl.replace(/\/+$/, '');
  const res = await fetch(`${clean}/admin/allowed-emails`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${sessionToken.trim()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email: email.trim().toLowerCase() }),
  });
  if (!res.ok) {
    throw new Error(await parseError(res, `Errore aggiunta email (${res.status}).`));
  }
  const data = (await res.json()) as { emails?: string[] };
  return { emails: Array.isArray(data.emails) ? data.emails : [] };
}

export async function removeAllowedAdminEmail(
  sessionToken: string,
  email: string,
  baseUrl: string = INBOX_API_URL,
): Promise<{ emails: string[] }> {
  const clean = baseUrl.replace(/\/+$/, '');
  const res = await fetch(
    `${clean}/admin/allowed-emails?email=${encodeURIComponent(email.trim().toLowerCase())}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${sessionToken.trim()}` },
    },
  );
  if (!res.ok) {
    throw new Error(await parseError(res, `Errore rimozione email (${res.status}).`));
  }
  const data = (await res.json()) as { emails?: string[] };
  return { emails: Array.isArray(data.emails) ? data.emails : [] };
}

export async function loginAdminPassword(
  params: { password: string; totpCode?: string },
  baseUrl: string = INBOX_API_URL,
): Promise<LoginResponse> {
  const clean = baseUrl.replace(/\/+$/, '');
  const res = await fetch(`${clean}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      password: params.password,
      ...(params.totpCode ? { totpCode: params.totpCode.trim() } : {}),
    }),
  });
  if (!res.ok) {
    throw new Error(await parseError(res, `Errore accesso (${res.status}).`));
  }
  return (await res.json()) as LoginResponse;
}

export async function completeAdmin2FASetup(
  params: { setupToken: string; totpCode: string },
  baseUrl: string = INBOX_API_URL,
): Promise<{ status: 'ok'; sessionToken: string; expiresAt: string }> {
  const clean = baseUrl.replace(/\/+$/, '');
  const res = await fetch(`${clean}/auth/setup-2fa`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      setupToken: params.setupToken,
      totpCode: params.totpCode.trim(),
    }),
  });
  if (!res.ok) {
    throw new Error(await parseError(res, `Errore attivazione 2FA (${res.status}).`));
  }
  return (await res.json()) as { status: 'ok'; sessionToken: string; expiresAt: string };
}

export async function logoutAllAdminDevices(
  sessionToken: string,
  baseUrl: string = INBOX_API_URL,
): Promise<void> {
  const clean = baseUrl.replace(/\/+$/, '');
  const res = await fetch(`${clean}/admin/logout-all`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${sessionToken.trim()}` },
  });
  if (!res.ok) {
    throw new Error(await parseError(res, `Errore disconnessione (${res.status}).`));
  }
}

export async function verifyProxyAdminSession(
  sessionToken: string,
  baseUrl: string = INBOX_API_URL,
): Promise<AdminAuthSession> {
  const clean = baseUrl.replace(/\/+$/, '');
  const res = await fetch(`${clean}/admin/github/session`, {
    headers: { Authorization: `Bearer ${sessionToken.trim()}` },
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(await parseError(res, `Sessione scaduta o non valida (${res.status}).`));
  }
  return (await res.json()) as AdminAuthSession;
}

export async function fetchProxyBranchManifest(
  sessionToken: string,
  branch: string,
  baseUrl: string = INBOX_API_URL,
): Promise<{ teams: TeamConfig[]; existsOnBranch: boolean }> {
  const clean = baseUrl.replace(/\/+$/, '');
  const res = await fetch(
    `${clean}/admin/github/manifest?branch=${encodeURIComponent(branch)}`,
    {
      headers: { Authorization: `Bearer ${sessionToken.trim()}` },
      cache: 'no-store',
    },
  );
  if (!res.ok) {
    throw new Error(await parseError(res, `Errore lettura manifest (${res.status}).`));
  }
  const data = (await res.json()) as { existsOnBranch: boolean; contentBase64?: string };
  if (!data.existsOnBranch) {
    return {
      teams: TEAMS.map((t) => ({ ...t, colors: { ...t.colors }, divisions: [...t.divisions] })),
      existsOnBranch: false,
    };
  }
  const decoded = base64ToUtf8(data.contentBase64 ?? '');
  const parsed = parseTeamsManifest(JSON.parse(decoded));
  if (!parsed) {
    throw new Error('Formato di public/teams/manifest.json non valido.');
  }
  return { teams: parsed, existsOnBranch: true };
}

export async function commitProxyAdminChanges(params: {
  sessionToken: string;
  branch: string;
  message: string;
  teams: TeamConfig[];
  uploads: StagedUpload[];
  deleteRepoPaths: string[];
  baseUrl?: string;
}): Promise<CommitAdminResult> {
  const clean = (params.baseUrl ?? INBOX_API_URL).replace(/\/+$/, '');
  const res = await fetch(`${clean}/admin/github/commit`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.sessionToken.trim()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      branch: params.branch,
      message: params.message,
      manifestJson: serializeTeamsManifest(params.teams),
      uploads: params.uploads,
      deleteRepoPaths: params.deleteRepoPaths,
    }),
  });
  if (!res.ok) {
    throw new Error(await parseError(res, `Errore commit (${res.status}).`));
  }
  return (await res.json()) as CommitAdminResult;
}
