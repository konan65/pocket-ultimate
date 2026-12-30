import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Loader2,
  Send,
  ShieldCheck,
  UploadCloud,
  X,
} from 'lucide-react';
import { ALL_DEFENSE_CARD_LIST, ALL_OFFENSE_CARD_LIST } from '../engine/cards';
import { formatBytes, processCardPhoto, type ProcessedImage } from '../admin/imageProcessor';
import {
  extractInviteKeyFromLocation,
  isInboxConfigured,
  submitPlayerPhoto,
} from '../admin/inboxApi';
import { useTeams } from '../teams';

const MAX_FILES_PER_SUBMIT = 15;

interface PhotoSubmitPageProps {
  onExit: () => void;
}

interface QueuedPhoto {
  localId: string;
  originalName: string;
  image: ProcessedImage;
  playerName: string;
  suggestedCard: string;
  status: 'ready' | 'uploading' | 'sent' | 'error';
  error?: string;
}

export const PhotoSubmitPage: React.FC<PhotoSubmitPageProps> = ({ onExit }) => {
  const { teams } = useTeams();
  const configured = isInboxConfigured();

  const initialKey = useMemo(
    () => extractInviteKeyFromLocation(window.location.hash, window.location.search),
    [],
  );

  const [inviteKey, setInviteKey] = useState(initialKey);
  const [teamName, setTeamName] = useState('');
  const [defaultPlayerName, setDefaultPlayerName] = useState('');
  const [note, setNote] = useState('');
  const [photos, setPhotos] = useState<QueuedPhoto[]>([]);
  const [processing, setProcessing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [sentTotal, setSentTotal] = useState(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const teamSuggestions = useMemo(
    () => teams.filter((t) => !t.isMixTeam).map((t) => t.name),
    [teams],
  );

  const readyPhotos = photos.filter((p) => p.status !== 'sent');

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setGlobalError(null);

    const remainingSlots = MAX_FILES_PER_SUBMIT - photos.length;
    if (remainingSlots <= 0) {
      setGlobalError(`Puoi caricare al massimo ${MAX_FILES_PER_SUBMIT} foto per invio.`);
      return;
    }

    const picked = Array.from(fileList).slice(0, remainingSlots);
    if (fileList.length > remainingSlots) {
      setGlobalError(
        `Aggiunte solo le prime ${remainingSlots} foto (limite ${MAX_FILES_PER_SUBMIT} per invio).`,
      );
    }

    setProcessing(true);
    const added: QueuedPhoto[] = [];
    const errors: string[] = [];

    for (const file of picked) {
      try {
        const processed = await processCardPhoto(file);
        added.push({
          localId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          originalName: file.name,
          image: processed,
          playerName: defaultPlayerName.trim(),
          suggestedCard: '',
          status: 'ready',
        });
      } catch (err) {
        errors.push(
          `${file.name}: ${err instanceof Error ? err.message : 'errore lettura immagine'}`,
        );
      }
    }

    setPhotos((prev) => [...prev, ...added]);
    if (errors.length > 0) {
      setGlobalError(errors.join(' · '));
    }
    setProcessing(false);
  };

  const updatePhoto = (
    localId: string,
    patch: Partial<Pick<QueuedPhoto, 'playerName' | 'suggestedCard' | 'status' | 'error'>>,
  ) => {
    setPhotos((prev) => prev.map((p) => (p.localId === localId ? { ...p, ...patch } : p)));
  };

  const removePhoto = (localId: string) => {
    setPhotos((prev) => prev.filter((p) => p.localId !== localId));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGlobalError(null);

    if (!configured) {
      setGlobalError('Il servizio di invio foto non è ancora attivo.');
      return;
    }
    if (!inviteKey.trim()) {
      setGlobalError('Manca il codice invito. Usa il link condiviso sul gruppo della squadra.');
      return;
    }
    if (!teamName.trim()) {
      setGlobalError('Scrivi il nome della tua squadra.');
      return;
    }
    if (readyPhotos.length === 0) {
      setGlobalError('Seleziona almeno una foto da inviare.');
      return;
    }

    setSubmitting(true);
    let okCount = 0;

    for (let i = 0; i < readyPhotos.length; i += 1) {
      const item = readyPhotos[i];
      setProgressText(`Invio foto ${i + 1} di ${readyPhotos.length}...`);
      updatePhoto(item.localId, { status: 'uploading', error: undefined });
      try {
        await submitPlayerPhoto({
          inviteKey,
          teamName,
          playerName: item.playerName || defaultPlayerName,
          suggestedCard: item.suggestedCard,
          note,
          imageBase64: item.image.base64,
        });
        updatePhoto(item.localId, { status: 'sent' });
        okCount += 1;
      } catch (err) {
        updatePhoto(item.localId, {
          status: 'error',
          error: err instanceof Error ? err.message : 'Errore invio.',
        });
      }
    }

    setSubmitting(false);
    setProgressText('');
    if (okCount > 0) {
      setSentTotal((prev) => prev + okCount);
    }
  };

  const allSent = photos.length > 0 && readyPhotos.length === 0 && !submitting;

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:py-10">
      <div className="rounded-3xl border border-emerald-500/25 bg-slate-900/95 p-5 shadow-2xl sm:p-8">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-5">
          <div className="flex items-center gap-3">
            <div className="flex h-12 shrink-0 items-center justify-center rounded-2xl bg-white px-2.5 shadow-lg">
              <img
                src="./teams/lsdf-mix/logo.png"
                alt="LSDF"
                className="h-8 w-auto object-contain"
              />
            </div>
            <div>
              <div className="text-[11px] font-extrabold tracking-widest text-amber-300 uppercase">
                Pocket Ultimate · Raccolta Foto
              </div>
              <h1 className="text-xl font-black text-white sm:text-2xl">
                Invia le tue foto per le carte
              </h1>
              <p className="text-xs text-slate-400">
                Nessun account richiesto: l’admin controllerà e assegnerà ogni foto alla carta giusta.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onExit}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 text-xs font-bold text-slate-200 hover:bg-slate-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Torna al gioco
          </button>
        </div>

        {!configured ? (
          <div className="mt-6 rounded-2xl border border-amber-400/40 bg-amber-400/10 p-5 text-sm text-amber-100">
            <p className="font-black text-amber-300">
              Raccolta foto in fase di attivazione
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
              L’amministratore non ha ancora collegato il servizio Cloudflare Worker per ricevere le foto.
              Appena sarà attivo potrai caricare le tue foto direttamente da questa pagina!
            </p>
          </div>
        ) : allSent ? (
          <div className="mt-6 space-y-4 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-6 text-center">
            <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-400" />
            <div>
              <h2 className="text-xl font-black text-white">
                Grazie! {sentTotal === 1 ? 'Foto inviata' : `${sentTotal} foto inviate`}
              </h2>
              <p className="mt-1 text-sm text-slate-300">
                Le foto di <strong>{teamName}</strong> sono nella coda dell’admin: appena approvate compariranno nel gioco!
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setPhotos([]);
                  setSentTotal(0);
                  setNote('');
                }}
                className="h-11 rounded-xl bg-amber-400 px-5 text-sm font-black text-slate-950 hover:bg-amber-300"
              >
                Invia altre foto
              </button>
              <button
                type="button"
                onClick={onExit}
                className="h-11 rounded-xl border border-slate-700 bg-slate-800 px-5 text-sm font-bold text-slate-200 hover:bg-slate-700"
              >
                Torna al gioco
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-5">
            {/* Invite key status / fallback input */}
            {initialKey ? (
              <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs font-bold text-emerald-200">
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                Link invito squadra riconosciuto automaticamente
              </div>
            ) : (
              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-bold tracking-wider text-slate-300 uppercase">
                  <KeyRound className="h-3.5 w-3.5 text-amber-300" />
                  Codice invito squadra *
                </label>
                <input
                  type="text"
                  value={inviteKey}
                  onChange={(e) => setInviteKey(e.target.value)}
                  placeholder="lsdf-..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-base text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  Apri il link completo ricevuto sul gruppo WhatsApp oppure inserisci il codice fornito dall’admin.
                </p>
              </div>
            )}

            {/* Free-text Team Name + Default Player Name */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold tracking-wider text-slate-300 uppercase">
                  Squadra * (puoi scriverla liberamente)
                </label>
                <input
                  type="text"
                  list="lsdf-team-suggestions"
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  maxLength={60}
                  placeholder="Es. Cotarica Grandes, nuova squadra..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-base text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                />
                <datalist id="lsdf-team-suggestions">
                  {teamSuggestions.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold tracking-wider text-slate-300 uppercase">
                  Nome o soprannome (opzionale)
                </label>
                <input
                  type="text"
                  value={defaultPlayerName}
                  onChange={(e) => setDefaultPlayerName(e.target.value)}
                  maxLength={40}
                  placeholder='Es. "Fanto" o "Giò #14"'
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-base text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  Verrà precompilato sulle nuove foto che aggiungi (modificabile foto per foto).
                </p>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold tracking-wider text-slate-300 uppercase">
                Nota per l’admin (opzionale)
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={120}
                placeholder="Es. Foto dal Paganello 2026 / torneo di casa..."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </div>

            {/* Multi-photo dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                void handleFiles(e.dataTransfer.files);
              }}
              className={`rounded-2xl border-2 border-dashed p-6 text-center transition ${
                dragging
                  ? 'border-amber-400 bg-amber-400/10'
                  : 'border-slate-700 bg-slate-950/60 hover:border-slate-600'
              }`}
            >
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={processing || submitting}
                className="flex w-full flex-col items-center justify-center gap-2"
              >
                {processing ? (
                  <Loader2 className="h-9 w-9 animate-spin text-amber-400" />
                ) : (
                  <UploadCloud className="h-9 w-9 text-amber-300" />
                )}
                <span className="text-sm font-black text-white">
                  {processing
                    ? 'Ottimizzazione foto in corso...'
                    : `Scegli una o più foto (max ${MAX_FILES_PER_SUBMIT})`}
                </span>
                <span className="text-xs text-slate-400">
                  Vengono ritagliate in 4:3 (volti in alto) e compresse sul tuo telefono prima dell’invio.
                </span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  void handleFiles(e.target.files);
                  e.target.value = '';
                }}
              />
            </div>

            {/* Queued photos preview & metadata */}
            {photos.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs font-bold text-slate-300">
                  <span>Foto pronte ({readyPhotos.length}/{photos.length})</span>
                  {photos.length > 0 && (
                    <span className="text-[11px] text-slate-400">
                      Totale:{' '}
                      {formatBytes(photos.reduce((sum, p) => sum + p.image.sizeBytes, 0))}
                    </span>
                  )}
                </div>

                <div className="space-y-2.5">
                  {photos.map((photo) => (
                    <div
                      key={photo.localId}
                      className={`flex flex-col gap-3 rounded-2xl border p-3 sm:flex-row sm:items-center ${
                        photo.status === 'sent'
                          ? 'border-emerald-500/40 bg-emerald-950/20'
                          : photo.status === 'error'
                            ? 'border-rose-500/50 bg-rose-950/20'
                            : 'border-slate-800 bg-slate-950/70'
                      }`}
                    >
                      <div className="relative h-24 w-32 shrink-0 overflow-hidden rounded-xl bg-slate-900">
                        <img
                          src={photo.image.dataUrl}
                          alt={photo.originalName}
                          className="h-full w-full object-cover object-[50%_20%]"
                        />
                        {photo.status === 'sent' && (
                          <span className="absolute inset-0 flex items-center justify-center bg-emerald-950/70 text-xs font-black text-emerald-300">
                            Inviata!
                          </span>
                        )}
                        {photo.status === 'uploading' && (
                          <span className="absolute inset-0 flex items-center justify-center bg-slate-950/70">
                            <Loader2 className="h-5 w-5 animate-spin text-amber-300" />
                          </span>
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                          <span className="truncate font-bold text-slate-200">
                            {photo.originalName}
                          </span>
                          <span>{formatBytes(photo.image.sizeBytes)}</span>
                        </div>

                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <input
                            type="text"
                            value={photo.playerName}
                            disabled={photo.status === 'sent' || submitting}
                            onChange={(e) =>
                              updatePhoto(photo.localId, { playerName: e.target.value })
                            }
                            maxLength={40}
                            placeholder='Giocatore nella foto (es. "Fanto")'
                            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none disabled:opacity-50"
                          />
                          <select
                            value={photo.suggestedCard}
                            disabled={photo.status === 'sent' || submitting}
                            onChange={(e) =>
                              updatePhoto(photo.localId, { suggestedCard: e.target.value })
                            }
                            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white focus:border-amber-400 focus:outline-none disabled:opacity-50"
                          >
                            <option value="">Carta suggerita: sceglie l’admin</option>
                            <optgroup label="Attacco">
                              {ALL_OFFENSE_CARD_LIST.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name}
                                </option>
                              ))}
                            </optgroup>
                            <optgroup label="Difesa">
                              {ALL_DEFENSE_CARD_LIST.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name}
                                </option>
                              ))}
                            </optgroup>
                          </select>
                        </div>

                        {photo.error && (
                          <div className="text-[11px] font-semibold text-rose-300">
                            {photo.error}
                          </div>
                        )}
                      </div>

                      {photo.status !== 'sent' && (
                        <button
                          type="button"
                          onClick={() => removePhoto(photo.localId)}
                          disabled={submitting}
                          aria-label="Rimuovi foto"
                          className="self-end rounded-lg border border-slate-700 bg-slate-900 p-2 text-slate-400 hover:text-rose-300 sm:self-center"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {globalError && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs font-semibold text-rose-200">
                {globalError}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || processing || readyPhotos.length === 0}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-amber-400 px-5 py-3 text-sm font-black text-slate-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-300 disabled:opacity-40"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {progressText || 'Invio in corso...'}
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  {readyPhotos.length <= 1
                    ? "Invia la foto all'Admin"
                    : `Invia ${readyPhotos.length} foto all'Admin`}
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
