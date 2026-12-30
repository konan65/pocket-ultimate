import type { CardTypeId } from '../engine/types';
import { TEAMS, parseTeamsManifest, serializeTeamsManifest, type TeamConfig } from '../teams';

export const GITHUB_OWNER = 'konan65';
export const GITHUB_REPO = 'pocket-ultimate';
export const MANIFEST_REPO_PATH = 'public/teams/manifest.json';
export const ALLOWED_DELETE_PREFIX = 'public/teams/';

const GITHUB_API_BASE = 'https://api.github.com';
const GITHUB_API_VERSION = '2022-11-28';

export interface AdminAuthSession {
  login: string;
  avatarUrl: string;
  name: string;
  branches: string[];
  defaultBranch: string;
}

export interface StagedUpload {
  repoPath: string;
  base64: string;
}

export interface CommitAdminChangesParams {
  token: string;
  owner?: string;
  repo?: string;
  branch: string;
  message: string;
  teams: TeamConfig[];
  uploads: StagedUpload[];
  deleteRepoPaths: string[];
}

export interface CommitAdminResult {
  commitSha: string;
  commitUrl: string;
}

export class GitHubApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'GitHubApiError';
    this.status = status;
  }
}

export function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export function base64ToUtf8(b64: string): string {
  const clean = b64.replace(/[\r\n\s]+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8').decode(bytes);
}

export function slugifyId(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
}

export function buildCardPhotoRepoPath(
  teamId: string,
  cardId: CardTypeId,
  playerName?: string,
  timestamp: number = Date.now(),
): string {
  const safeTeam = slugifyId(teamId) || 'team';
  const playerSlug = playerName ? slugifyId(playerName).slice(0, 28) : '';
  const suffix = playerSlug ? `-${playerSlug}` : '';
  return `public/teams/${safeTeam}/cards/${cardId}${suffix}-${timestamp}.jpg`;
}

export function buildTeamLogoRepoPath(
  teamId: string,
  timestamp: number = Date.now(),
): string {
  const safeTeam = slugifyId(teamId) || 'team';
  return `public/teams/${safeTeam}/logo-${timestamp}.png`;
}

export function repoPathToPublicPath(repoPath: string): string {
  const clean = repoPath.replace(/^\/+/, '');
  if (clean.startsWith('public/')) {
    return `./${clean.slice('public/'.length)}`;
  }
  return `./${clean}`;
}

export function publicPathToRepoPath(publicPath: string): string | null {
  const trimmed = publicPath.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('data:')) {
    return null;
  }
  const normalized = trimmed.replace(/^\.?\//, '');
  if (!normalized.startsWith('teams/')) {
    return null;
  }
  const repoPath = `public/${normalized}`;
  if (repoPath.includes('..')) {
    return null;
  }
  return repoPath;
}

export function getRawGithubImageUrl(
  owner: string,
  repo: string,
  branch: string,
  publicPath: string,
): string {
  const repoPath = publicPathToRepoPath(publicPath);
  if (!repoPath) return publicPath;
  const encodedPath = repoPath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  return `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(branch)}/${encodedPath}`;
}

function buildHeaders(token: string, hasBody = false): Record<string, string> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token.trim()}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': GITHUB_API_VERSION,
  };
  if (hasBody) {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
}

function formatHttpError(status: number, fallback: string): string {
  switch (status) {
    case 401:
      return 'Token GitHub non valido o scaduto. Generane uno nuovo e riprova.';
    case 403:
      return 'Permesso negato da GitHub: verifica che il token abbia "Contents: Read and write" su questa repository e che il limite richieste non sia superato.';
    case 404:
      return 'Risorsa non trovata su GitHub. Verifica accesso e nome del branch.';
    case 409:
      return 'Conflitto sul branch: qualcuno ha appena fatto un commit. Ricarica i dati e riprova.';
    case 422:
      return `Richiesta rifiutata da GitHub (422): ${fallback}`;
    default:
      return fallback || `Errore GitHub API (${status}).`;
  }
}

async function githubFetchJson<T>(
  path: string,
  token: string,
  init?: RequestInit,
): Promise<T> {
  const hasBody = init?.body !== undefined;
  const response = await fetch(`${GITHUB_API_BASE}${path}`, {
    ...init,
    headers: {
      ...buildHeaders(token, hasBody),
      ...(init?.headers as Record<string, string> | undefined),
    },
  });

  if (!response.ok) {
    let apiMessage = '';
    try {
      const errBody = (await response.json()) as { message?: string };
      if (typeof errBody?.message === 'string') {
        apiMessage = errBody.message;
      }
    } catch {
      // ignora corpo non JSON
    }
    throw new GitHubApiError(
      response.status,
      formatHttpError(response.status, apiMessage),
    );
  }

  return (await response.json()) as T;
}

function encodeBranchRef(branch: string): string {
  return branch
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/');
}

interface GitHubUserResponse {
  login: string;
  avatar_url: string;
  name?: string | null;
}

interface GitHubRepoResponse {
  default_branch: string;
  permissions?: {
    push?: boolean;
    admin?: boolean;
  };
}

interface GitHubBranchResponse {
  name: string;
}

interface GitHubContentsResponse {
  content?: string;
  encoding?: string;
}

export async function verifyAdminToken(
  token: string,
  owner: string = GITHUB_OWNER,
  repo: string = GITHUB_REPO,
): Promise<AdminAuthSession> {
  const cleanToken = token.trim();
  if (!cleanToken) {
    throw new GitHubApiError(401, 'Inserisci un GitHub Personal Access Token.');
  }

  const [user, repoData, branchesData] = await Promise.all([
    githubFetchJson<GitHubUserResponse>('/user', cleanToken),
    githubFetchJson<GitHubRepoResponse>(`/repos/${owner}/${repo}`, cleanToken),
    githubFetchJson<GitHubBranchResponse[]>(
      `/repos/${owner}/${repo}/branches?per_page=100`,
      cleanToken,
    ),
  ]);

  if (!repoData.permissions?.push) {
    throw new GitHubApiError(
      403,
      `Questo token non ha permessi di scrittura (Contents: Read & Write) su ${owner}/${repo}.`,
    );
  }

  const branches = branchesData.map((b) => b.name);
  if (repoData.default_branch && !branches.includes(repoData.default_branch)) {
    branches.unshift(repoData.default_branch);
  }

  return {
    login: user.login,
    avatarUrl: user.avatar_url,
    name: user.name?.trim() || user.login,
    branches,
    defaultBranch: repoData.default_branch || 'main',
  };
}

export async function fetchBranchManifest(
  token: string,
  branch: string,
  owner: string = GITHUB_OWNER,
  repo: string = GITHUB_REPO,
): Promise<{ teams: TeamConfig[]; existsOnBranch: boolean }> {
  try {
    const file = await githubFetchJson<GitHubContentsResponse>(
      `/repos/${owner}/${repo}/contents/${MANIFEST_REPO_PATH}?ref=${encodeURIComponent(branch)}`,
      token,
    );
    if (!file.content) {
      throw new GitHubApiError(500, 'File manifest.json vuoto o illeggibile.');
    }
    const decoded = base64ToUtf8(file.content);
    const parsedJson: unknown = JSON.parse(decoded);
    const teams = parseTeamsManifest(parsedJson);
    if (!teams) {
      throw new GitHubApiError(500, 'Formato di public/teams/manifest.json non valido.');
    }
    return { teams, existsOnBranch: true };
  } catch (err) {
    if (err instanceof GitHubApiError && err.status === 404) {
      return { teams: TEAMS.map((t) => ({ ...t, colors: { ...t.colors }, divisions: [...t.divisions] })), existsOnBranch: false };
    }
    throw err;
  }
}

interface GitRefResponse {
  object: { sha: string };
}

interface GitCommitResponse {
  sha: string;
  tree: { sha: string };
  html_url?: string;
}

interface GitTreeResponse {
  sha: string;
  tree?: Array<{ path?: string; type?: string }>;
}

interface GitBlobResponse {
  sha: string;
}

async function createBlobsInBatches(
  token: string,
  owner: string,
  repo: string,
  items: Array<{ path: string; content: string; encoding: 'utf-8' | 'base64' }>,
  batchSize = 4,
): Promise<Array<{ path: string; sha: string }>> {
  const results: Array<{ path: string; sha: string }> = [];
  for (let i = 0; i < items.length; i += batchSize) {
    const slice = items.slice(i, i + batchSize);
    const batchResults = await Promise.all(
      slice.map(async (item) => {
        const blob = await githubFetchJson<GitBlobResponse>(
          `/repos/${owner}/${repo}/git/blobs`,
          token,
          {
            method: 'POST',
            body: JSON.stringify({
              content: item.content,
              encoding: item.encoding,
            }),
          },
        );
        return { path: item.path, sha: blob.sha };
      }),
    );
    results.push(...batchResults);
  }
  return results;
}

export async function commitAdminChanges(
  params: CommitAdminChangesParams,
): Promise<CommitAdminResult> {
  const {
    token,
    owner = GITHUB_OWNER,
    repo = GITHUB_REPO,
    branch,
    message,
    teams,
    uploads,
    deleteRepoPaths,
  } = params;

  const refPath = encodeBranchRef(branch);

  // 1. Leggi commit HEAD del branch
  const ref = await githubFetchJson<GitRefResponse>(
    `/repos/${owner}/${repo}/git/ref/heads/${refPath}`,
    token,
  );
  const baseCommitSha = ref.object.sha;

  // 2. Leggi tree del commit base
  const baseCommit = await githubFetchJson<GitCommitResponse>(
    `/repos/${owner}/${repo}/git/commits/${baseCommitSha}`,
    token,
  );
  const baseTreeSha = baseCommit.tree.sha;

  // 3. Filtra eliminazioni consentite e realmente presenti sul branch
  const safeDeleteCandidates = Array.from(
    new Set(
      deleteRepoPaths
        .map((p) => p.replace(/^\/+/, ''))
        .filter(
          (p) =>
            p.startsWith(ALLOWED_DELETE_PREFIX) &&
            !p.includes('..') &&
            p !== MANIFEST_REPO_PATH,
        ),
    ),
  );

  let validDeletes: string[] = [];
  if (safeDeleteCandidates.length > 0) {
    const fullTree = await githubFetchJson<GitTreeResponse>(
      `/repos/${owner}/${repo}/git/trees/${baseTreeSha}?recursive=1`,
      token,
    );
    const existingPaths = new Set(
      (fullTree.tree ?? [])
        .filter((entry) => entry.type === 'blob' && typeof entry.path === 'string')
        .map((entry) => entry.path as string),
    );
    validDeletes = safeDeleteCandidates.filter((p) => existingPaths.has(p));
  }

  // 4. Crea i blob (nuove immagini + manifest.json)
  const safeUploads = uploads.filter(
    (u) => u.repoPath.startsWith(ALLOWED_DELETE_PREFIX) && !u.repoPath.includes('..'),
  );
  const uploadedPathSet = new Set(safeUploads.map((u) => u.repoPath));

  const blobInputs: Array<{ path: string; content: string; encoding: 'utf-8' | 'base64' }> = [
    ...safeUploads.map((u) => ({
      path: u.repoPath,
      content: u.base64,
      encoding: 'base64' as const,
    })),
    {
      path: MANIFEST_REPO_PATH,
      content: serializeTeamsManifest(teams),
      encoding: 'utf-8' as const,
    },
  ];

  const createdBlobs = await createBlobsInBatches(token, owner, repo, blobInputs);

  // 5. Crea nuovo Git tree atomico
  const treeEntries: Array<{
    path: string;
    mode: '100644';
    type: 'blob';
    sha: string | null;
  }> = [
    ...createdBlobs.map((b) => ({
      path: b.path,
      mode: '100644' as const,
      type: 'blob' as const,
      sha: b.sha,
    })),
    ...validDeletes
      .filter((path) => !uploadedPathSet.has(path))
      .map((path) => ({
        path,
        mode: '100644' as const,
        type: 'blob' as const,
        sha: null,
      })),
  ];

  const newTree = await githubFetchJson<GitTreeResponse>(
    `/repos/${owner}/${repo}/git/trees`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        base_tree: baseTreeSha,
        tree: treeEntries,
      }),
    },
  );

  // 6. Crea il commit unico
  const commit = await githubFetchJson<GitCommitResponse>(
    `/repos/${owner}/${repo}/git/commits`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        message: message.trim() || 'chore(teams): aggiornamento squadre e foto da Admin',
        tree: newTree.sha,
        parents: [baseCommitSha],
      }),
    },
  );

  // 7. Aggiorna il riferimento del branch
  await githubFetchJson<GitRefResponse>(
    `/repos/${owner}/${repo}/git/refs/heads/${refPath}`,
    token,
    {
      method: 'PATCH',
      body: JSON.stringify({
        sha: commit.sha,
      }),
    },
  );

  return {
    commitSha: commit.sha,
    commitUrl:
      commit.html_url ||
      `https://github.com/${owner}/${repo}/commit/${commit.sha}`,
  };
}
