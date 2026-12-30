import { afterEach, describe, expect, it, vi } from 'vitest';
import { TEAMS } from '../teams';
import {
  MANIFEST_REPO_PATH,
  base64ToUtf8,
  buildCardPhotoRepoPath,
  commitAdminChanges,
  publicPathToRepoPath,
  repoPathToPublicPath,
  slugifyId,
  utf8ToBase64,
  verifyAdminToken,
} from './githubApi';

function mockJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('githubApi helpers', () => {
  it('encodes and decodes UTF-8 strings with Italian accents losslessly', () => {
    const sample = 'Libera Società del Frisbee · Giò #14 · Città di Rimini — è/à/ù';
    const encoded = utf8ToBase64(sample);
    expect(base64ToUtf8(encoded)).toBe(sample);
  });

  it('slugifies names and builds safe repo/public paths', () => {
    expect(slugifyId('Giò #14 (Cotarica!)')).toBe('gio-14-cotarica');
    const repoPath = buildCardPhotoRepoPath('cotarica-grandes', 'backhand_d', 'Fanto', 12345);
    expect(repoPath).toBe('public/teams/cotarica-grandes/cards/backhand_d-fanto-12345.jpg');
    expect(repoPathToPublicPath(repoPath)).toBe(
      './teams/cotarica-grandes/cards/backhand_d-fanto-12345.jpg',
    );
    expect(publicPathToRepoPath('./teams/cotarica-grandes/logo.png')).toBe(
      'public/teams/cotarica-grandes/logo.png',
    );
    // Non deve mai consentire di eliminare carte default o URL esterni
    expect(publicPathToRepoPath('./cards/default/backhand.jpg')).toBeNull();
    expect(publicPathToRepoPath('https://example.com/photo.jpg')).toBeNull();
    expect(publicPathToRepoPath('./teams/../secret.txt')).toBeNull();
  });
});

describe('verifyAdminToken', () => {
  it('succeeds when token has push permission on the repo', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith('/user')) {
          return mockJsonResponse({
            login: 'konan65',
            avatar_url: 'https://avatars.example/u/1',
            name: 'Ivan',
          });
        }
        if (url.endsWith('/branches?per_page=100')) {
          return mockJsonResponse([{ name: 'main' }, { name: 'feat/lsdf-teams' }]);
        }
        return mockJsonResponse({
          default_branch: 'main',
          permissions: { push: true },
        });
      }),
    );

    const session = await verifyAdminToken('fake-token');
    expect(session.login).toBe('konan65');
    expect(session.branches).toEqual(['main', 'feat/lsdf-teams']);
    expect(session.defaultBranch).toBe('main');
  });

  it('rejects token without push permission', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith('/user')) {
          return mockJsonResponse({ login: 'reader', avatar_url: '' });
        }
        if (url.endsWith('/branches?per_page=100')) {
          return mockJsonResponse([{ name: 'main' }]);
        }
        return mockJsonResponse({
          default_branch: 'main',
          permissions: { push: false },
        });
      }),
    );

    await expect(verifyAdminToken('read-only-token')).rejects.toThrow(
      /Contents: Read & Write/i,
    );
  });
});

describe('commitAdminChanges', () => {
  it('creates one atomic commit, filters nonexistent deletes, and blocks paths outside public/teams/', async () => {
    const capturedBodies: Record<string, unknown> = {};
    const blobPaths: Array<{ encoding: string; contentLength: number }> = [];
    let blobSeq = 0;
    let commitCount = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? 'GET';

        if (method === 'GET' && url.includes('/git/ref/heads/')) {
          return mockJsonResponse({ object: { sha: 'base-commit-sha' } });
        }
        if (method === 'GET' && url.includes('/git/commits/base-commit-sha')) {
          return mockJsonResponse({ sha: 'base-commit-sha', tree: { sha: 'base-tree-sha' } });
        }
        if (method === 'GET' && url.includes('/git/trees/base-tree-sha?recursive=1')) {
          return mockJsonResponse({
            sha: 'base-tree-sha',
            tree: [
              { path: 'public/teams/cotarica-grandes/cards/old.jpg', type: 'blob' },
              { path: 'public/cards/default/backhand.jpg', type: 'blob' },
            ],
          });
        }
        if (method === 'POST' && url.endsWith('/git/blobs')) {
          const body = JSON.parse(String(init?.body)) as { encoding: string; content: string };
          blobSeq += 1;
          blobPaths.push({ encoding: body.encoding, contentLength: body.content.length });
          return mockJsonResponse({ sha: `blob-${blobSeq}` });
        }
        if (method === 'POST' && url.endsWith('/git/trees')) {
          capturedBodies.tree = JSON.parse(String(init?.body));
          return mockJsonResponse({ sha: 'new-tree-sha' });
        }
        if (method === 'POST' && url.endsWith('/git/commits')) {
          commitCount += 1;
          capturedBodies.commit = JSON.parse(String(init?.body));
          return mockJsonResponse({
            sha: 'new-commit-sha',
            tree: { sha: 'new-tree-sha' },
            html_url: 'https://github.com/konan65/pocket-ultimate/commit/new-commit-sha',
          });
        }
        if (method === 'PATCH' && url.includes('/git/refs/heads/')) {
          capturedBodies.ref = JSON.parse(String(init?.body));
          return mockJsonResponse({ object: { sha: 'new-commit-sha' } });
        }
        throw new Error(`Unexpected fetch: ${method} ${url}`);
      }),
    );

    const res = await commitAdminChanges({
      token: 'fake-token',
      branch: 'feat/lsdf-teams',
      message: 'chore(teams): test commit',
      teams: TEAMS,
      uploads: [
        {
          repoPath: 'public/teams/cotarica-grandes/cards/huck-1.jpg',
          base64: 'AAAA',
        },
        {
          // Deve essere ignorato per sicurezza
          repoPath: 'src/hacked.ts',
          base64: 'BBBB',
        },
      ],
      deleteRepoPaths: [
        'public/teams/cotarica-grandes/cards/old.jpg',
        'public/teams/cotarica-grandes/cards/does-not-exist.jpg',
        'public/cards/default/backhand.jpg',
        MANIFEST_REPO_PATH,
      ],
    });

    expect(res.commitSha).toBe('new-commit-sha');
    expect(commitCount).toBe(1);
    expect(blobPaths).toHaveLength(2); // 1 foto valida + manifest.json

    const treeBody = capturedBodies.tree as {
      tree: Array<{ path: string; sha: string | null }>;
    };
    const paths = treeBody.tree.map((e) => e.path);
    expect(paths).toContain('public/teams/cotarica-grandes/cards/huck-1.jpg');
    expect(paths).toContain(MANIFEST_REPO_PATH);
    expect(paths).not.toContain('src/hacked.ts');
    expect(paths).not.toContain('public/cards/default/backhand.jpg');
    expect(paths).not.toContain('public/teams/cotarica-grandes/cards/does-not-exist.jpg');

    const oldDelete = treeBody.tree.find(
      (e) => e.path === 'public/teams/cotarica-grandes/cards/old.jpg',
    );
    expect(oldDelete?.sha).toBeNull();
  });
});
