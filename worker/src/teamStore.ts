import { mapTeamImages, parseTeamsManifest } from '../../src/teams/manifest';
import type { TeamConfig } from '../../src/teams/types';

/** Chi carica dal link di invito: non è un admin, quindi ne basta uno per approvare */
export const INVITE_UPLOADER = 'invito';
const MAX_IMAGE_BYTES = 600 * 1024;
const MAX_STATE_BYTES = 500_000;
/** Immagini caricate ma mai salvate in una squadra */
const ORPHAN_TTL_MS = 24 * 60 * 60 * 1000;
const DB_SRC = 'db:';
/** File già pubblicati insieme al sito */
const SITE_SRC = /^\.\/teams\/[a-z0-9-]+\/(?:cards\/)?[A-Za-z0-9_-]+\.(?:png|jpe?g|webp)$/;
const IMAGE_ID = /^[0-9a-zA-Z_-]{1,64}$/;

interface Store { DB: D1Database; INBOX_BUCKET: R2Bucket }
interface TeamsState { teams: TeamConfig[]; removedIds: string[] }
interface ImageRow { id: string; mime: string; status: 'pending' | 'approved'; uploaded_by: string; created_at: string }

/** Errore da mostrare all’admin */
export class StoreError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

const imageKey = (id: string) => `images/${id}`;
const audit = (db: D1Database, actor: string, action: string, target: string) =>
  db.prepare('INSERT INTO audit_log (at, actor, action, target) VALUES (?, ?, ?, ?)')
    .bind(new Date().toISOString(), actor, action, target);

async function readState(db: D1Database): Promise<TeamsState & { version: number }> {
  const row = await db.prepare('SELECT version, data FROM teams_state WHERE id = 1').first<{ version: number; data: string }>();
  if (!row) throw new Error('Database non inizializzato.');
  return { ...(JSON.parse(row.data) as TeamsState), version: row.version };
}

function imageIds(teams: TeamConfig[]): Set<string> {
  const ids = new Set<string>();
  for (const team of teams) {
    mapTeamImages(team, (src) => {
      if (src.startsWith(DB_SRC)) ids.add(src.slice(DB_SRC.length));
      return src;
    });
  }
  return ids;
}

/** Con gli indirizzi completi, senza le immagini che `visible` esclude. */
function withUrls(teams: TeamConfig[], origin: string, visible: (id: string) => boolean): TeamConfig[] {
  return teams.map((team) =>
    mapTeamImages(team, (src) => {
      if (!src.startsWith(DB_SRC)) return src;
      const id = src.slice(DB_SRC.length);
      return visible(id) ? `${origin}/images/${id}` : null;
    }),
  );
}

export async function getPublicTeams({ DB }: Store, origin: string) {
  const [state, approved] = await Promise.all([
    readState(DB),
    DB.prepare("SELECT id FROM images WHERE status = 'approved'").all<{ id: string }>(),
  ]);
  const ids = new Set(approved.results.map((r) => r.id));
  return { ...state, teams: withUrls(state.teams, origin, (id) => ids.has(id)) };
}

export async function getAdminTeams({ DB }: Store, origin: string) {
  const [state, all] = await Promise.all([
    readState(DB),
    DB.prepare('SELECT * FROM images').all<ImageRow>(),
  ]);
  const used = imageIds(state.teams);
  const rows = all.results.filter((r) => used.has(r.id));
  const ids = new Set(rows.map((r) => r.id));
  return {
    ...state,
    teams: withUrls(state.teams, origin, (id) => ids.has(id)),
    pending: rows
      .filter((r) => r.status === 'pending')
      .map((r) => ({ src: `${origin}/images/${r.id}`, id: r.id, uploadedBy: r.uploaded_by, createdAt: r.created_at })),
  };
}

export async function saveTeams(store: Store, actor: string, origin: string, body: unknown): Promise<{ version: number }> {
  const { DB, INBOX_BUCKET } = store;
  const raw = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  const parsed = parseTeamsManifest(raw);
  if (!parsed || !Number.isInteger(raw.version)) throw new StoreError(400, 'Dati delle squadre non validi.');

  const ownPrefix = `${origin}/images/`;
  const teams = parsed.map((team) =>
    mapTeamImages(team, (src) => {
      if (SITE_SRC.test(src)) return src;
      const id = src.startsWith(ownPrefix) ? src.slice(ownPrefix.length) : '';
      if (!IMAGE_ID.test(id)) throw new StoreError(400, 'Una squadra usa un’immagine non caricata da qui.');
      return DB_SRC + id;
    }),
  );
  const existing = new Map((await DB.prepare('SELECT id, created_at FROM images').all<Pick<ImageRow, 'id' | 'created_at'>>())
    .results.map((r) => [r.id, r.created_at]));
  const used = imageIds(teams);
  for (const id of used) {
    if (!existing.has(id)) throw new StoreError(409, 'Una foto è stata rifiutata o cancellata nel frattempo. Ricarica le squadre.');
  }

  const teamIds = new Set(teams.map((t) => t.id));
  const removedIds = (Array.isArray(raw.removedIds) ? raw.removedIds : [])
    .filter((id): id is string => typeof id === 'string' && IMAGE_ID.test(id) && !teamIds.has(id));
  const data = JSON.stringify({ teams, removedIds: [...new Set(removedIds)] } satisfies TeamsState);
  if (data.length > MAX_STATE_BYTES) throw new StoreError(413, 'Troppi dati nelle squadre.');

  const before = await readState(DB);
  const version = raw.version as number;
  const saved = await DB.prepare(
    'UPDATE teams_state SET version = version + 1, data = ?, updated_at = ?, updated_by = ? WHERE id = 1 AND version = ?',
  ).bind(data, new Date().toISOString(), actor, version).run();
  if (saved.meta.changes !== 1) {
    throw new StoreError(409, 'Un altro admin ha salvato nel frattempo. Ricarica le squadre e rifai le modifiche.');
  }

  // Tolte da una squadra vuol dire cancellate davvero
  const wasUsed = imageIds(before.teams);
  const expired = new Date(Date.now() - ORPHAN_TTL_MS).toISOString();
  const gone = [...existing].filter(([id, at]) => !used.has(id) && (wasUsed.has(id) || at < expired)).map(([id]) => id);
  if (gone.length > 0) {
    for (let i = 0; i < gone.length; i += 1000) await INBOX_BUCKET.delete(gone.slice(i, i + 1000).map(imageKey));
    await DB.batch(gone.flatMap((id) => [
      DB.prepare('DELETE FROM images WHERE id = ?').bind(id),
      audit(DB, actor, 'cancella immagine', id),
    ]));
  }
  await audit(DB, actor, 'salva squadre', `v${version + 1}`).run();
  return { version: version + 1 };
}

function sniffMime(b: Uint8Array): string | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if ([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v)) return 'image/png';
  return null;
}

/** Ogni immagine caricata da un admin parte in attesa. */
export async function uploadImage({ DB, INBOX_BUCKET }: Store, actor: string, origin: string, id: string, body: ArrayBuffer) {
  if (body.byteLength > MAX_IMAGE_BYTES) throw new StoreError(413, 'Immagine troppo grande (massimo 600 KB).');
  const mime = sniffMime(new Uint8Array(body, 0, Math.min(8, body.byteLength)));
  if (!mime) throw new StoreError(415, 'Sono accettate solo immagini JPEG o PNG.');
  await INBOX_BUCKET.put(imageKey(id), body, { httpMetadata: { contentType: mime } });
  await DB.batch([
    DB.prepare("INSERT INTO images (id, mime, status, uploaded_by, created_at) VALUES (?, ?, 'pending', ?, ?)")
      .bind(id, mime, actor, new Date().toISOString()),
    audit(DB, actor, 'carica immagine', id),
  ]);
  return { src: `${origin}/images/${id}` };
}

/** Una foto arrivata dal link di invito, accettata così com’è. Si può ripetere. */
export async function approveSubmission({ DB, INBOX_BUCKET }: Store, actor: string, origin: string, id: string, submissionKey: string) {
  const src = `${origin}/images/${id}`;
  if (await DB.prepare('SELECT id FROM images WHERE id = ?').bind(id).first()) return { src };
  const sent = await INBOX_BUCKET.get(submissionKey);
  if (!sent) throw new StoreError(404, 'Foto non trovata: forse un altro admin l’ha già gestita.');
  const now = new Date().toISOString();
  await INBOX_BUCKET.put(imageKey(id), await sent.arrayBuffer(), { httpMetadata: { contentType: 'image/jpeg' } });
  await DB.batch([
    DB.prepare("INSERT INTO images VALUES (?, 'image/jpeg', 'approved', ?, ?, ?, ?)").bind(id, INVITE_UPLOADER, now, actor, now),
    audit(DB, actor, 'approva immagine', id),
  ]);
  await INBOX_BUCKET.delete(submissionKey);
  return { src };
}

export async function reviewImage({ DB, INBOX_BUCKET }: Store, actor: string, id: string, approve: boolean) {
  const row = await DB.prepare('SELECT * FROM images WHERE id = ?').bind(id).first<ImageRow>();
  if (!row) throw new StoreError(404, 'Immagine non trovata: forse un altro admin l’ha già gestita.');
  if (row.status !== 'pending') throw new StoreError(409, 'Immagine già approvata.');
  if (approve) {
    if (row.uploaded_by === actor) throw new StoreError(403, 'L’hai caricata tu: deve approvarla un altro admin.');
    await DB.batch([
      DB.prepare("UPDATE images SET status = 'approved', reviewed_by = ?, reviewed_at = ? WHERE id = ?")
        .bind(actor, new Date().toISOString(), id),
      audit(DB, actor, 'approva immagine', id),
    ]);
  } else {
    await INBOX_BUCKET.delete(imageKey(id));
    await DB.batch([
      DB.prepare('DELETE FROM images WHERE id = ?').bind(id),
      audit(DB, actor, 'rifiuta immagine', id),
    ]);
  }
  return { ok: true };
}

/** Il file, solo se approvato oppure se lo chiede un admin. Null se non c’è. */
export async function readImage({ DB, INBOX_BUCKET }: Store, id: string, isAdmin: boolean) {
  const row = await DB.prepare('SELECT * FROM images WHERE id = ?').bind(id).first<ImageRow>();
  if (!row || (row.status !== 'approved' && !isAdmin)) return null;
  const file = await INBOX_BUCKET.get(imageKey(id));
  return file && { body: file.body, mime: row.mime };
}
