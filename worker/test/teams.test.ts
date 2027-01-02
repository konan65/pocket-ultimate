import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';
import worker, { type Env } from '../src/index';

const ORIGIN = 'https://w.example';
const SECRET = 's'.repeat(64);
const ANNA = 'anna@example.com';
const BRUNO = 'bruno@example.com';
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);

/** Il minimo di D1 e R2 che usa il Worker, sopra SQLite vero e una mappa */
function fakeD1() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../migrations/0001_squadre_e_immagini.sql', import.meta.url), 'utf8'));
  const statement = (sql: string, args: string[] = []) => ({
    bind: (...next: string[]) => statement(sql, next),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } }),
  });
  return {
    db,
    prepare: (sql: string) => statement(sql),
    batch: async (list: Array<ReturnType<typeof statement>>) => {
      db.exec('BEGIN');
      try {
        for (const s of list) await s.run();
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
  };
}
function fakeR2() {
  const files = new Map<string, Uint8Array>();
  return {
    files,
    put: async (key: string, value: string | ArrayBuffer | Uint8Array) =>
      void files.set(key, typeof value === 'string' ? new TextEncoder().encode(value) : new Uint8Array(value)),
    get: async (key: string) => {
      const bytes = files.get(key);
      if (!bytes) return null;
      const res = () => new Response(bytes.slice());
      return { body: res().body, json: () => res().json(), arrayBuffer: () => res().arrayBuffer() };
    },
    delete: async (keys: string | string[]) => void [keys].flat().forEach((k) => files.delete(k)),
  };
}

let d1: ReturnType<typeof fakeD1>;
let r2: ReturnType<typeof fakeR2>;
let env: Env;

beforeEach(async () => {
  d1 = fakeD1();
  r2 = fakeR2();
  env = { DB: d1, INBOX_BUCKET: r2, ALLOWED_ORIGINS: 'https://game.example' } as unknown as Env;
  await r2.put('_meta/auth.json', JSON.stringify({
    sessionSecret: SECRET, sessionVersion: 1, totpSecret: 'A'.repeat(32), totpEnabled: true, allowedEmails: [ANNA, BRUNO],
  }));
});

function session(email: string): string {
  const payload = Buffer.from(JSON.stringify({
    kind: 'admin_session', ver: 1, iat: Date.now(), exp: Date.now() + 60_000, email, authProvider: 'google',
  })).toString('base64url');
  return `${payload}.${createHmac('sha256', SECRET).update(payload).digest('base64url')}`;
}
async function call(method: string, url: string, who?: string, body?: BodyInit) {
  const path = url.replace(ORIGIN, '');
  const res = await worker.fetch(new Request(ORIGIN + path, {
    method, body, headers: who ? { Authorization: `Bearer ${session(who)}` } : {},
  }), env);
  const isJson = res.headers.get('content-type')?.includes('json');
  return { status: res.status, body: (isJson ? await res.json() : null) as any, type: res.headers.get('content-type') };
}
const team = (logo?: string, photo?: string) => ({
  id: 'prova', name: 'Prova', shortName: 'PRV', divisions: ['Open'], colors: { primary: '#dc2626', secondary: '#ffffff' },
  ...(logo ? { logo } : {}),
  ...(photo ? { cardArt: { huck: [{ src: photo, playerName: 'Giò' }] } } : {}),
});
const save = (who: string, version: number, teams: unknown[], removedIds: string[] = []) =>
  call('PUT', '/admin/teams', who, JSON.stringify({ version, teams, removedIds }));
const upload = async (who: string) => (await call('POST', '/admin/images', who, JPEG)).body.src as string;

describe('squadre e approvazione delle immagini', () => {
  it('shows an admin upload to players only after another admin approves it', async () => {
    const src = await upload(ANNA);
    const id = src.split('/').pop()!;
    expect((await save(ANNA, 0, [team(src, src)])).status).toBe(200);

    let seen = (await call('GET', '/teams')).body;
    expect(seen.teams[0].logo).toBeUndefined();
    expect(JSON.stringify(seen)).not.toContain(id);
    expect(JSON.stringify(seen)).not.toContain('Giò');
    expect((await call('GET', src)).status).toBe(404);
    expect((await call('GET', `/admin/images/${id}`)).status).toBe(401);

    expect((await call('POST', `/admin/images/${id}/approve`, ANNA)).status).toBe(403);
    expect((await call('GET', src)).status).toBe(404);
    expect((await call('GET', '/admin/teams', BRUNO)).body.pending).toMatchObject([{ id, uploadedBy: ANNA }]);
    expect((await call('GET', `/admin/images/${id}`, BRUNO)).status).toBe(200);
    expect((await call('POST', `/admin/images/${id}/approve`, BRUNO)).status).toBe(200);

    seen = (await call('GET', '/teams')).body;
    expect(seen.teams[0]).toMatchObject({ logo: src, cardArt: { huck: [{ src, playerName: 'Giò' }] } });
    expect(await call('GET', src)).toMatchObject({ status: 200, type: 'image/jpeg' });
  });

  it('deletes a rejected image at once', async () => {
    const src = await upload(ANNA);
    const id = src.split('/').pop()!;
    await save(ANNA, 0, [team(src)]);
    expect((await call('POST', `/admin/images/${id}/reject`, BRUNO)).status).toBe(200);
    expect(r2.files.has(`images/${id}`)).toBe(false);
    expect((await call('GET', '/admin/teams', ANNA)).body.teams[0].logo).toBeUndefined();
  });

  it('deletes the file and the player name when a photo is taken out of a team', async () => {
    const src = await upload(ANNA);
    await save(ANNA, 0, [team(undefined, src)]);
    expect((await save(ANNA, 1, [team()])).status).toBe(200);
    expect([...r2.files.keys()].filter((k) => k.startsWith('images/'))).toEqual([]);
    const rows = ['teams_state', 'images', 'audit_log'].map((t) => d1.db.prepare(`SELECT * FROM ${t}`).all());
    expect(JSON.stringify(rows)).not.toContain('Giò');
  });

  it('refuses a save made on old data and keeps what the other admin saved', async () => {
    await save(ANNA, 0, [team()]);
    expect((await save(BRUNO, 0, [{ ...team(), name: 'Altra' }])).status).toBe(409);
    expect((await call('GET', '/teams')).body).toMatchObject({ version: 1, teams: [{ name: 'Prova' }] });
  });

  it('refuses images that did not go through the upload', async () => {
    for (const src of ['https://evil.example/x.jpg', 'data:image/png;base64,AAAA', './teams/../../x.png', `${ORIGIN}/images/a/b`]) {
      expect((await save(ANNA, 0, [team(src)])).status, src).toBe(400);
    }
    expect((await save(ANNA, 0, [team(`${ORIGIN}/images/inventata`)])).status).toBe(409);
    expect((await save(ANNA, 0, [team('./teams/gremlins/logo.png')])).status).toBe(200);
    expect((await call('POST', '/admin/images', ANNA, '<svg onload="x()"/>')).status).toBe(415);
  });

  it('publishes a player submission with one approval, also when asked twice', async () => {
    await r2.put('submissions/123-ab.jpg', JPEG);
    const first = await call('POST', '/admin/submissions/123-ab/approve', ANNA);
    expect(first.status).toBe(200);
    expect(r2.files.has('submissions/123-ab.jpg')).toBe(false);
    expect((await call('POST', '/admin/submissions/123-ab/approve', ANNA)).body).toEqual(first.body);
    expect((await call('GET', first.body.src)).status).toBe(200);
  });

  it('keeps everybody else out', async () => {
    expect((await save('estraneo@example.com', 0, [team()])).status).toBe(401);
    expect((await call('POST', '/admin/images', undefined, JPEG)).status).toBe(401);
    expect((await call('POST', '/admin/github/commit', ANNA, '{}')).status).toBe(404);
  });
});
