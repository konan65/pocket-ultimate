import { afterEach, describe, expect, it, vi } from 'vitest';
import { TEAMS } from '../teams';
import {
  buildPlayerInviteUrl,
  extractInviteKeyFromLocation,
  fetchAdminInbox,
  findBestMatchingTeamId,
  submitPlayerPhoto,
} from './inboxApi';

function mockJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('inboxApi helpers', () => {
  it('extracts invite key from hash route, query string, or returns empty string', () => {
    expect(extractInviteKeyFromLocation('#/invia-foto?k=lsdf-ab12cd34', '')).toBe(
      'lsdf-ab12cd34',
    );
    expect(extractInviteKeyFromLocation('#/invia-foto', '?k=lsdf-9988')).toBe('lsdf-9988');
    expect(extractInviteKeyFromLocation('#/invia-foto', '')).toBe('');
  });

  it('builds the WhatsApp invite URL pointing to #/invia-foto?k=...', () => {
    expect(
      buildPlayerInviteUrl(
        'lsdf-a1b2c3d4',
        'https://konan65.github.io',
        '/pocket-ultimate/',
      ),
    ).toBe('https://konan65.github.io/pocket-ultimate/#/invia-foto?k=lsdf-a1b2c3d4');
  });

  it('matches free-text team names against non-mix teams and returns null for unknown teams', () => {
    expect(findBestMatchingTeamId('Cotarica Grandes', TEAMS)).toBe('cotarica-grandes');
    expect(findBestMatchingTeamId('  cotarica grandes  ', TEAMS)).toBe('cotarica-grandes');
    expect(findBestMatchingTeamId('TBB', TEAMS)).toBe('tequila-boom-boom');
    expect(findBestMatchingTeamId('Gremlin', TEAMS)).toBe('gremlins');
    expect(findBestMatchingTeamId('LSDF Mix', TEAMS)).toBeNull();
    expect(findBestMatchingTeamId('Squadra Nuova Inventata 2027', TEAMS)).toBeNull();
  });
});

describe('inboxApi network calls', () => {
  it('sends player photo with X-Invite-Key header', async () => {
    let capturedHeaders: Record<string, string> = {};
    let capturedBody: Record<string, unknown> = {};

    vi.stubGlobal(
      'fetch',
      vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        capturedHeaders = (init?.headers ?? {}) as Record<string, string>;
        capturedBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
        return mockJsonResponse({ id: '123-abcd', createdAt: '2026-12-30T18:00:00Z' }, 201);
      }),
    );

    const res = await submitPlayerPhoto(
      {
        inviteKey: 'lsdf-secret',
        teamName: 'Cotarica Young',
        playerName: 'Fanto',
        suggestedCard: 'layout_d',
        note: 'Paganello',
        imageBase64: '/9j/4AAQ',
      },
      'https://inbox.example.workers.dev/',
    );

    expect(res.id).toBe('123-abcd');
    expect(capturedHeaders['X-Invite-Key']).toBe('lsdf-secret');
    expect(capturedBody.teamName).toBe('Cotarica Young');
    expect(capturedBody.playerName).toBe('Fanto');
    expect(capturedBody.suggestedCard).toBe('layout_d');
  });

  it('fetches admin inbox with GitHub bearer token', async () => {
    let authHeader = '';
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        authHeader = ((init?.headers ?? {}) as Record<string, string>).Authorization;
        return mockJsonResponse({
          inviteCode: 'lsdf-11223344',
          submissions: [
            {
              id: '1-aa',
              teamName: 'Gremlins',
              playerName: 'Mauri',
              suggestedCard: 'huck',
              note: '',
              createdAt: '2026-12-30T18:05:00Z',
            },
          ],
        });
      }),
    );

    const data = await fetchAdminInbox('gh-token-test', 'https://inbox.example.workers.dev');
    expect(authHeader).toBe('Bearer gh-token-test');
    expect(data.inviteCode).toBe('lsdf-11223344');
    expect(data.submissions).toHaveLength(1);
    expect(data.submissions[0].teamName).toBe('Gremlins');
  });
});
