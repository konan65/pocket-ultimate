import { TEAMS, parseTeamsManifest, serializeTeamsManifest, type TeamConfig } from '../teams';
import {
  base64ToUtf8,
  type AdminAuthSession,
  type CommitAdminResult,
  type StagedUpload,
} from './githubApi';
import { INBOX_API_URL } from './inboxApi';

export const ADMIN_SESSION_STORAGE_KEY = 'pu_admin_session_v1';

export interface SavedAdminSession {
  token: string;
  expiresAt: string;
}

export interface AuthStatusResponse {
  passwordAuthConfigured: boolean;
  totpEnabled: boolean;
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
    return { token: parsed.token, expiresAt: parsed.expiresAt };
  } catch {
    return null;
  }
}

export function saveAdminSession(token: string, expiresAt: string): void {
  try {
    window.localStorage.setItem(
      ADMIN_SESSION_STORAGE_KEY,
      JSON.stringify({ token, expiresAt }),
    );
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
  if (!clean) {
    return { passwordAuthConfigured: false, totpEnabled: false };
  }
  const res = await fetch(`${clean}/auth/status`, { cache: 'no-store' });
  if (!res.ok) {
    return { passwordAuthConfigured: false, totpEnabled: false };
  }
  return (await res.json()) as AuthStatusResponse;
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
