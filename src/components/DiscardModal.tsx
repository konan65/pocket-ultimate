import React from 'react';
import { tr } from '../i18n';
import { Layers, Shield, Swords, X } from 'lucide-react';
import { DEFENSE_CARDS, OFFENSE_CARDS } from '../engine/cards';
import type { DefenseCardInstance, OffenseCardInstance } from '../engine/types';
import { DEFAULT_TEAM_P1, DEFAULT_TEAM_P2, resolveCardArt, useTeams, type TeamConfig } from '../teams';

interface DiscardModalProps {
  offenseDiscard: OffenseCardInstance[];
  defenseDiscard: DefenseCardInstance[];
  offenseDeckCount: number;
  defenseDeckCount: number;
  teams?: [TeamConfig, TeamConfig];
  onClose: () => void;
}

export const DiscardModal: React.FC<DiscardModalProps> = ({
  offenseDiscard,
  defenseDiscard,
  offenseDeckCount,
  defenseDeckCount,
  teams = [DEFAULT_TEAM_P1, DEFAULT_TEAM_P2],
  onClose,
}) => {
  const { teams: allTeams } = useTeams();
  const reversedOff = [...offenseDiscard].reverse();
  const reversedDef = [...defenseDiscard].reverse();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-sm sm:p-6">
      <div className="flex max-h-[88dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Layers className="h-5 w-5 text-amber-300" />
            <div>
              <h2 className="text-base font-black text-white sm:text-lg">
                {tr('Carte già giocate (Scarti)', 'Cards already played (discards)')}
              </h2>
              <p className="text-xs text-slate-400">
                {tr(
                  `In ordine dalla più recente · Mazzi rimasti: ${offenseDeckCount} Attacco / ${defenseDeckCount} Difesa`,
                  `Most recent first · Left in the decks: ${offenseDeckCount} offense / ${defenseDeckCount} defense`,
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr('Chiudi carte giocate', 'Close played cards')}
            className="-mr-2 rounded-lg p-3 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-5 sm:grid-cols-2">
          {/* Offense Discard */}
          <div className="rounded-xl border border-rose-500/30 bg-slate-950/70 p-3.5">
            <div className="mb-3 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-black text-rose-300 uppercase">
                <Swords className="h-4 w-4" />
                {tr('Scarti Attacco', 'Offense discards')} ({reversedOff.length})
              </span>
              <span className="text-[11px] text-slate-400">
                {tr('Nel mazzo:', 'In the deck:')} {offenseDeckCount}
              </span>
            </div>
            {reversedOff.length === 0 ? (
              <p className="text-xs text-slate-500">{tr('Nessuna carta attacco scartata finora.', 'No offense cards discarded yet.')}</p>
            ) : (
              <ul className="space-y-1.5">
                {reversedOff.map((card, i) => {
                  const def = OFFENSE_CARDS[card.typeId];
                  const art = resolveCardArt(teams[0], card.typeId, card.uid, allTeams);
                  return (
                    <li
                      key={`${card.uid}-${i}`}
                      className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-1.5 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <img
                          src={art.src}
                          alt={def.name}
                          onError={(e) => {
                            e.currentTarget.src = art.defaultSrc;
                          }}
                          className="h-9 w-12 shrink-0 rounded object-cover object-[50%_20%] border border-rose-500/40"
                        />
                        <span className="font-bold text-white">{def.name}</span>
                      </div>
                      <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-200">
                        {def.scByRelZone
                          ? `SC ${def.scByRelZone[0]}-${def.scByRelZone[1]}-${def.scByRelZone[2]}`
                          : `SC ${def.sc}`}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Defense Discard */}
          <div className="rounded-xl border border-sky-500/30 bg-slate-950/70 p-3.5">
            <div className="mb-3 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-black text-sky-300 uppercase">
                <Shield className="h-4 w-4" />
                {tr('Scarti Difesa', 'Defense discards')} ({reversedDef.length})
              </span>
              <span className="text-[11px] text-slate-400">
                {tr('Nel mazzo:', 'In the deck:')} {defenseDeckCount}
              </span>
            </div>
            {reversedDef.length === 0 ? (
              <p className="text-xs text-slate-500">{tr('Nessuna carta difesa scartata finora.', 'No defense cards discarded yet.')}</p>
            ) : (
              <ul className="space-y-1.5">
                {reversedDef.map((card, i) => {
                  const def = DEFENSE_CARDS[card.typeId];
                  const art = resolveCardArt(teams[1], card.typeId, card.uid, allTeams);
                  return (
                    <li
                      key={`${card.uid}-${i}`}
                      className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-1.5 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <img
                          src={art.src}
                          alt={def.name}
                          onError={(e) => {
                            e.currentTarget.src = art.defaultSrc;
                          }}
                          className="h-9 w-12 shrink-0 rounded object-cover border border-sky-500/40"
                        />
                        <span className="font-bold text-white">{def.name}</span>
                      </div>
                      <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-200">
                        {def.dc !== null ? `DC +${def.dc}` : 'SR'}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
