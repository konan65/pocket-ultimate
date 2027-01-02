import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Inbox,
  Loader2,
  Plus,
  RefreshCw,
  RotateCw,
  Share2,
  Sparkles,
  Trash2,
  ZoomIn,
} from 'lucide-react';
import { ALL_DEFENSE_CARD_LIST, ALL_OFFENSE_CARD_LIST, getCardName } from '../../engine/cards';
import type { CardTypeId } from '../../engine/types';
import {
  buildPlayerInviteUrl,
  deleteInboxSubmission,
  fetchAdminInbox,
  fetchInboxImageAsDataUrl,
  findBestMatchingTeamId,
  isInboxConfigured,
  rotateInboxInviteCode,
  type InboxSubmission,
} from '../../admin/inboxApi';
import { cartoonizeImageUrl, formatBytes } from '../../admin/imageProcessor';
import type { TeamConfig } from '../../teams';

export interface ApprovedSubmissionPayload {
  submissionId: string;
  teamId: string;
  cardId: CardTypeId;
  playerName: string;
  dataUrl: string;
  base64: string;
  sizeBytes: number;
  /** Ritoccata qui con il filtro: non è più la foto inviata */
  edited: boolean;
}

interface InboxPanelProps {
  githubToken: string;
  teams: TeamConfig[];
  approvedIds: string[];
  onApprove: (payload: ApprovedSubmissionPayload) => void;
  onCreateTeamFromName: (suggestedName: string) => void;
  onZoom: (payload: {
    src: string;
    title: string;
    subtitle?: string;
    playerName?: string;
  }) => void;
  onCountChange?: (pendingCount: number) => void;
}

interface LoadedImage {
  edited?: boolean;
  dataUrl: string;
  base64: string;
  sizeBytes: number;
}

interface DraftAssignment {
  teamId: string;
  cardId: CardTypeId | '';
  playerName: string;
}

const VALID_CARD_IDS = new Set<string>([
  ...ALL_OFFENSE_CARD_LIST.map((c) => c.id),
  ...ALL_DEFENSE_CARD_LIST.map((c) => c.id),
]);

function getCardLabel(cardId: string): string {
  const off = ALL_OFFENSE_CARD_LIST.find((c) => c.id === cardId);
  if (off) return `${getCardName(off.id)} (Attacco)`;
  const def = ALL_DEFENSE_CARD_LIST.find((c) => c.id === cardId);
  if (def) return `${getCardName(def.id)} (Difesa)`;
  return cardId;
}

export const InboxPanel: React.FC<InboxPanelProps> = ({
  githubToken,
  teams,
  approvedIds,
  onApprove,
  onCreateTeamFromName,
  onZoom,
  onCountChange,
}) => {
  const configured = isInboxConfigured();
  const assignableTeams = teams.filter((t) => !t.isMixTeam);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inviteCode, setInviteCode] = useState('');
  const [submissions, setSubmissions] = useState<InboxSubmission[]>([]);
  const [images, setImages] = useState<Record<string, LoadedImage>>({});
  const [drafts, setDrafts] = useState<Record<string, DraftAssignment>>({});
  const [copied, setCopied] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [cartoonizingId, setCartoonizingId] = useState<string | null>(null);

  const loadInbox = useCallback(async () => {
    if (!configured) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAdminInbox(githubToken);
      setInviteCode(data.inviteCode);
      setSubmissions(data.submissions);

      // Initialize draft assignments for newly seen submissions
      setDrafts((prev) => {
        const next = { ...prev };
        for (const sub of data.submissions) {
          if (!next[sub.id]) {
            const matchedTeam = findBestMatchingTeamId(sub.teamName, teams) ?? '';
            const suggested = VALID_CARD_IDS.has(sub.suggestedCard)
              ? (sub.suggestedCard as CardTypeId)
              : '';
            next[sub.id] = {
              teamId: matchedTeam,
              cardId: suggested,
              playerName: sub.playerName,
            };
          }
        }
        return next;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore lettura coda foto.');
    } finally {
      setLoading(false);
    }
  }, [configured, githubToken, teams]);

  useEffect(() => {
    void loadInbox();
  }, [loadInbox]);

  // If a new team is created while reviewing submissions, auto-match drafts that had no team yet
  useEffect(() => {
    setDrafts((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const sub of submissions) {
        const draft = next[sub.id];
        if (draft && !draft.teamId) {
          const matched = findBestMatchingTeamId(sub.teamName, teams);
          if (matched) {
            next[sub.id] = { ...draft, teamId: matched };
            changed = true;
          }
        }
      }
      return changed ? next : prev;
    });
  }, [teams, submissions]);

  const visibleSubmissions = submissions.filter((s) => !approvedIds.includes(s.id));

  useEffect(() => {
    onCountChange?.(visibleSubmissions.length);
  }, [visibleSubmissions.length, onCountChange]);

  // Load authenticated JPEG previews for visible submissions
  useEffect(() => {
    if (!configured) return;
    const missing = visibleSubmissions.filter((s) => !images[s.id]);
    if (missing.length === 0) return;

    let cancelled = false;
    (async () => {
      for (const sub of missing.slice(0, 12)) {
        try {
          const loaded = await fetchInboxImageAsDataUrl(githubToken, sub.id);
          if (!cancelled) {
            setImages((prev) => ({ ...prev, [sub.id]: loaded }));
          }
        } catch {
          // Preview fallback handled gracefully
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [configured, githubToken, visibleSubmissions, images]);

  if (!configured) {
    return (
      <div className="rounded-2xl border border-amber-400/35 bg-slate-900/90 p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-300">
            <Inbox className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-lg font-black text-white">
              Coda Foto Giocatori (Cloudflare Worker + R2)
            </h2>
            <p className="text-xs text-slate-400">
              Backend pronto nella cartella <code>worker/</code> — manca solo il primo deploy su Cloudflare.
            </p>
          </div>
        </div>

        <ol className="list-decimal space-y-2 rounded-xl border border-slate-800 bg-slate-950/70 px-8 py-4 text-xs leading-relaxed text-slate-300">
          <li>
            Dal terminale accedi a Cloudflare: <code>npx wrangler login</code> (apre il browser per l’OAuth, nessun segreto in chat).
          </li>
          <li>
            Crea il bucket R2 gratuito: <code>npx wrangler r2 bucket create pocket-ultimate-inbox</code>.
          </li>
          <li>
            Fai il deploy del Worker in <code>worker/</code>: <code>npx wrangler deploy</code>.
          </li>
          <li>
            Imposta l’URL del Worker in <code>VITE_INBOX_API_URL</code> (o in <code>src/admin/inboxApi.ts</code>) e pubblica il sito.
          </li>
        </ol>

        <p className="text-xs text-slate-400">
          Una volta attivo, qui vedrai il <strong>link invito WhatsApp</strong> pronto da condividere e tutte le foto inviate dai giocatori pronte da approvare o scartare.
        </p>
      </div>
    );
  }

  const inviteUrl = inviteCode ? buildPlayerInviteUrl(inviteCode) : '';
  const canShare = typeof navigator.share === 'function';

  const copyInvite = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const shareInvite = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.share({
        title: 'Invia le tue foto per Pocket Ultimate!',
        text: 'Carica le tue foto di gioco per le carte LSDF di Pocket Ultimate:',
        url: inviteUrl,
      });
    } catch {
      // ignore
    }
  };

  const handleRotateInvite = async () => {
    if (
      !window.confirm(
        'Rigenerare il link invito? Il vecchio link condiviso smetterà di accettare nuove foto.',
      )
    ) {
      return;
    }
    setRotating(true);
    setError(null);
    try {
      const res = await rotateInboxInviteCode(githubToken);
      setInviteCode(res.inviteCode);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore rigenerazione link.');
    } finally {
      setRotating(false);
    }
  };

  const handleDiscard = async (sub: InboxSubmission) => {
    if (!window.confirm(`Scartare definitivamente questa foto di ${sub.teamName}?`)) return;
    setDeletingId(sub.id);
    setError(null);
    try {
      await deleteInboxSubmission(githubToken, sub.id);
      setSubmissions((prev) => prev.filter((s) => s.id !== sub.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore eliminazione foto.');
    } finally {
      setDeletingId(null);
    }
  };

  const updateDraft = (id: string, patch: Partial<DraftAssignment>) => {
    setDrafts((prev) => ({
      ...prev,
      [id]: { ...(prev[id] ?? { teamId: '', cardId: '', playerName: '' }), ...patch },
    }));
  };

  const handleCartoonize = async (id: string) => {
    const current = images[id];
    if (!current) return;
    setCartoonizingId(id);
    setError(null);
    try {
      const processed = await cartoonizeImageUrl(current.dataUrl);
      setImages((prev) => ({
        ...prev,
        [id]: {
          edited: true,
          dataUrl: processed.dataUrl,
          base64: processed.base64,
          sizeBytes: processed.sizeBytes,
        },
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore applicazione filtro cartoon.');
    } finally {
      setCartoonizingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Share invite link box */}
      <div className="rounded-2xl border border-cyan-500/35 bg-slate-900/95 p-4 shadow-xl">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-black text-white sm:text-base">
              Link invito per i giocatori (gruppo WhatsApp)
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Chi apre questo link può caricare più foto e scrivere la propria squadra senza account. Le foto arrivano qui in attesa della tua approvazione.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadInbox()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-slate-700 disabled:opacity-40"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Aggiorna coda
          </button>
        </div>

        {inviteUrl && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-cyan-200">
              {inviteUrl}
            </code>
            <button
              type="button"
              onClick={() => void copyInvite()}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 text-xs font-black text-slate-950 hover:bg-amber-300"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copiato!' : 'Copia link'}
            </button>
            {canShare && (
              <button
                type="button"
                onClick={() => void shareInvite()}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-amber-400/60 px-3.5 text-xs font-bold text-amber-200 hover:bg-amber-400/15"
              >
                <Share2 className="h-3.5 w-3.5" />
                Condividi
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleRotateInvite()}
              disabled={rotating}
              title="Invalida il vecchio link e ne crea uno nuovo"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 text-xs font-bold text-slate-300 hover:bg-slate-700 disabled:opacity-40"
            >
              <RotateCw className={`h-3.5 w-3.5 ${rotating ? 'animate-spin' : ''}`} />
              Rigenera
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2.5 text-xs font-semibold text-rose-200">
          {error}
        </div>
      )}

      {approvedIds.length > 0 && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>
            {approvedIds.length}{' '}
            {approvedIds.length === 1 ? 'foto approvata' : 'foto approvate'} in attesa del salvataggio: premi{' '}
            <strong>&ldquo;Salva&rdquo;</strong> in basso per pubblicarle e pulire la coda.
          </span>
        </div>
      )}

      {/* Submissions list */}
      {loading && submissions.length === 0 ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-800 bg-slate-900/80 py-14 text-sm text-slate-300">
          <Loader2 className="h-5 w-5 animate-spin text-amber-400" />
          Caricamento foto inviate...
        </div>
      ) : visibleSubmissions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/60 px-6 py-14 text-center">
          <Inbox className="mx-auto mb-2 h-8 w-8 text-slate-500" />
          <p className="text-sm font-extrabold text-slate-200">
            Nessuna foto in attesa di revisione
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Condividi il link invito qui sopra con i giocatori per iniziare a ricevere le foto!
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {visibleSubmissions.map((sub) => {
            const img = images[sub.id];
            const draft = drafts[sub.id] ?? {
              teamId: '',
              cardId: '' as CardTypeId | '',
              playerName: sub.playerName,
            };
            const matchedExisting = findBestMatchingTeamId(sub.teamName, teams);
            const canApprove = Boolean(img && draft.teamId && draft.cardId);

            return (
              <div
                key={sub.id}
                className="flex flex-col gap-3 rounded-2xl border border-slate-800 bg-slate-900/95 p-3.5 shadow"
              >
                <div className="flex gap-3">
                  {/* Click-to-zoom preview */}
                  <button
                    type="button"
                    disabled={!img}
                    onClick={() =>
                      img &&
                      onZoom({
                        src: img.dataUrl,
                        title: `${sub.teamName}${sub.suggestedCard ? ` · ${getCardLabel(sub.suggestedCard)}` : ''}`,
                        subtitle: sub.note || `Inviata il ${new Date(sub.createdAt).toLocaleString('it-IT')}`,
                        playerName: draft.playerName || sub.playerName || undefined,
                      })
                    }
                    title="Clicca per ingrandire"
                    className="group relative h-24 w-32 shrink-0 cursor-zoom-in overflow-hidden rounded-xl bg-slate-950 ring-1 ring-slate-700 transition hover:ring-amber-400 disabled:cursor-wait"
                  >
                    {img ? (
                      <>
                        <img
                          src={img.dataUrl}
                          alt={sub.teamName}
                          className="h-full w-full object-cover object-[50%_20%] transition group-hover:scale-105"
                        />
                        <span className="absolute inset-0 flex items-center justify-center bg-slate-950/45 opacity-0 transition group-hover:opacity-100">
                          <ZoomIn className="h-5 w-5 text-white" />
                        </span>
                      </>
                    ) : (
                      <span className="flex h-full w-full items-center justify-center">
                        <Loader2 className="h-5 w-5 animate-spin text-slate-500" />
                      </span>
                    )}
                  </button>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md bg-amber-400/20 px-2 py-0.5 text-[11px] font-black text-amber-200">
                        {sub.teamName}
                      </span>
                      {img && (
                        <span className="text-[10px] text-slate-500">
                          {formatBytes(img.sizeBytes)}
                        </span>
                      )}
                    </div>
                    {sub.suggestedCard && (
                      <div className="text-[11px] text-cyan-200">
                        Carta suggerita: <strong>{getCardLabel(sub.suggestedCard)}</strong>
                      </div>
                    )}
                    {sub.note && (
                      <div className="line-clamp-2 text-[11px] text-slate-400">
                        &ldquo;{sub.note}&rdquo;
                      </div>
                    )}
                    <div className="text-[10px] text-slate-500">
                      {new Date(sub.createdAt).toLocaleString('it-IT')}
                    </div>
                    {!matchedExisting && !draft.teamId && (
                      <button
                        type="button"
                        onClick={() => onCreateTeamFromName(sub.teamName)}
                        className="mt-1 inline-flex items-center gap-1 rounded-lg border border-cyan-400/50 bg-cyan-500/15 px-2 py-1 text-[10px] font-extrabold text-cyan-200 hover:bg-cyan-500/25"
                      >
                        <Plus className="h-3 w-3" />
                        Crea squadra &ldquo;{sub.teamName}&rdquo;
                      </button>
                    )}
                  </div>
                </div>

                {/* Assignment controls */}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <select
                    value={draft.teamId}
                    onChange={(e) => updateDraft(sub.id, { teamId: e.target.value })}
                    className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs font-bold text-white focus:border-amber-400 focus:outline-none"
                  >
                    <option value="">Scegli squadra...</option>
                    {assignableTeams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>

                  <select
                    value={draft.cardId}
                    onChange={(e) =>
                      updateDraft(sub.id, { cardId: e.target.value as CardTypeId | '' })
                    }
                    className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs font-bold text-white focus:border-amber-400 focus:outline-none"
                  >
                    <option value="">Scegli carta (23)...</option>
                    <optgroup label="Attacco">
                      {ALL_OFFENSE_CARD_LIST.map((c) => (
                        <option key={c.id} value={c.id}>
                          {getCardName(c.id)}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Difesa">
                      {ALL_DEFENSE_CARD_LIST.map((c) => (
                        <option key={c.id} value={c.id}>
                          {getCardName(c.id)}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>

                <input
                  type="text"
                  value={draft.playerName}
                  onChange={(e) => updateDraft(sub.id, { playerName: e.target.value })}
                  placeholder='Nome giocatore (es. "Fanto")'
                  maxLength={40}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-bold text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                />

                {img?.edited && (
                  <p className="text-[11px] font-semibold text-amber-200">
                    Ritoccata da te: dopo il salvataggio dovrà approvarla un altro admin.
                  </p>
                )}

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={!canApprove}
                    onClick={() => {
                      if (!img || !draft.teamId || !draft.cardId) return;
                      onApprove({
                        submissionId: sub.id,
                        teamId: draft.teamId,
                        cardId: draft.cardId,
                        playerName: draft.playerName.trim(),
                        dataUrl: img.dataUrl,
                        base64: img.base64,
                        sizeBytes: img.sizeBytes,
                        edited: img.edited === true,
                      });
                    }}
                    className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 text-xs font-black text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Approva e assegna
                  </button>
                  <button
                    type="button"
                    disabled={!img || cartoonizingId === sub.id}
                    onClick={() => void handleCartoonize(sub.id)}
                    title="Applica stile Cartoon (come Giorgio)"
                    className="inline-flex h-9 items-center justify-center gap-1 rounded-xl border border-amber-400/40 bg-amber-400/15 px-3 text-xs font-bold text-amber-200 hover:bg-amber-400/25 disabled:opacity-40"
                  >
                    {cartoonizingId === sub.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    Cartoon
                  </button>
                  <button
                    type="button"
                    disabled={deletingId === sub.id}
                    onClick={() => void handleDiscard(sub)}
                    className="inline-flex h-9 items-center justify-center gap-1 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 text-xs font-bold text-rose-200 hover:bg-rose-500/25 disabled:opacity-40"
                  >
                    {deletingId === sub.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                    Scarta
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
