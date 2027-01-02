import React from 'react';
import { Check, Loader2, Trash2 } from 'lucide-react';
import type { PendingImage } from '../../admin/teamsApi';
import { getCardName } from '../../engine/cards';
import type { CardTypeId } from '../../engine/types';
import { normalizeCardArtEntries, type TeamConfig } from '../../teams';

interface PendingImagesPanelProps {
  pending: PendingImage[];
  teams: TeamConfig[];
  /** Immagini già scaricate, per indirizzo */
  previews: Record<string, string>;
  identity: string;
  busyId: string | null;
  onReview: (image: PendingImage, approve: boolean) => void;
  onZoom: (payload: { src: string; title: string; subtitle?: string; playerName?: string; isLogo?: boolean }) => void;
}

function describeUse(src: string, teams: TeamConfig[]) {
  for (const team of teams) {
    if (team.logo === src) return { title: `Logo ${team.name}`, isLogo: true };
    for (const [cardId, spec] of Object.entries(team.cardArt ?? {})) {
      const entry = normalizeCardArtEntries(spec).find((e) => e.src === src);
      if (entry) return { title: `${team.name} · ${getCardName(cardId as CardTypeId)}`, playerName: entry.playerName };
    }
  }
  return { title: 'Non più usata' };
}

/** Immagini caricate dagli admin: nel gioco non si vedono finché un altro admin non le approva. */
export const PendingImagesPanel: React.FC<PendingImagesPanelProps> = ({
  pending, teams, previews, identity, busyId, onReview, onZoom,
}) => {
  if (pending.length === 0) return null;
  return (
    <section className="rounded-2xl border border-amber-400/40 bg-slate-900/95 p-4 shadow-xl">
      <h2 className="text-sm font-black text-white sm:text-base">Caricate dagli admin, da approvare</h2>
      <p className="mt-0.5 text-xs text-slate-400">
        Nel gioco non si vedono ancora. Le approva un admin diverso da chi le ha caricate.
      </p>
      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
        {pending.map((image) => {
          const use = describeUse(image.src, teams);
          const preview = previews[image.src];
          const own = image.uploadedBy === identity;
          const busy = busyId === image.id;
          return (
            <div key={image.id} className="flex gap-3 rounded-2xl border border-slate-800 bg-slate-950/70 p-3">
              <button
                type="button"
                disabled={!preview}
                onClick={() => onZoom({ src: preview, ...use })}
                title="Clicca per ingrandire"
                className="h-24 w-32 shrink-0 cursor-zoom-in overflow-hidden rounded-xl bg-slate-800"
              >
                {preview ? (
                  <img src={preview} alt={use.title} className={`h-full w-full ${use.isLogo ? 'bg-white object-contain' : 'object-cover object-[50%_20%]'}`} />
                ) : (
                  <Loader2 className="mx-auto h-5 w-5 animate-spin text-slate-500" />
                )}
              </button>
              <div className="min-w-0 flex-1 space-y-2">
                <div>
                  <div className="text-xs font-black text-white">{use.title}</div>
                  {use.playerName && <div className="text-xs text-amber-200">{use.playerName}</div>}
                  <div className="truncate text-[11px] text-slate-400">
                    {own ? 'Caricata da te: serve un altro admin' : `Caricata da ${image.uploadedBy === 'password' ? 'chi usa la password' : image.uploadedBy}`}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {!own && (
                    <button
                      type="button"
                      disabled={busy || !preview}
                      onClick={() => onReview(image, true)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-500 px-3 text-xs font-black text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Approva
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onReview(image, false)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 text-xs font-bold text-rose-200 hover:bg-rose-500/25 disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {own ? 'Ritira' : 'Rifiuta'}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
