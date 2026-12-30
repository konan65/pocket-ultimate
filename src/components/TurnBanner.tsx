import React from 'react';
import { Dices, Loader2, Shield, Swords, Trophy } from 'lucide-react';
import { OFFENSE_CARDS } from '../engine/cards';
import type { PlayerIndex, PublicPlayerView } from '../engine/types';
import type { GameMode } from '../network/types';
import type { TeamConfig } from '../teams';

interface TurnBannerProps {
  view: PublicPlayerView;
  teams: [TeamConfig, TeamConfig];
  mode: GameMode;
  actingPlayer: PlayerIndex | null;
}

export const TurnBanner: React.FC<TurnBannerProps> = ({
  view,
  teams,
  mode,
  actingPlayer,
}) => {
  if (view.phase === 'GAME_OVER' && view.winner !== null) {
    return (
      <div className="flex items-center justify-center gap-2.5 rounded-xl border border-amber-400/70 bg-gradient-to-r from-amber-500/25 via-amber-400/20 to-amber-500/25 px-4 py-2.5 text-center shadow-lg">
        <Trophy className="h-5 w-5 text-amber-300" />
        <span className="text-sm font-black text-amber-100 sm:text-base">
          PARTITA CONCLUSA — Vince {teams[view.winner].name}!
        </span>
      </div>
    );
  }

  const isMyTurn = actingPlayer === view.myIndex;
  const actingTeam = actingPlayer !== null ? teams[actingPlayer] : teams[0];
  const isCpuActor = mode === 'cpu' && actingPlayer === 1;

  let roleTag = '';
  let instruction = '';
  let tone: 'offense' | 'defense' | 'dice' | 'wait' = 'wait';

  if (!isMyTurn) {
    tone = 'wait';
    switch (view.phase) {
      case 'PULL_ROLL':
        instruction = `${actingTeam.name}${isCpuActor ? ' (CPU)' : ''} sta lanciando il Pull...`;
        break;
      case 'PULL_6_CHOICE':
        instruction = `${actingTeam.name}${isCpuActor ? ' (CPU)' : ''} sta scegliendo tra Opzione A e B...`;
        break;
      case 'PULL_6_CATCH_ROLL':
        instruction = `${actingTeam.name}${isCpuActor ? ' (CPU)' : ''} sta tirando per ricevere il Pull...`;
        break;
      case 'OFFENSE_PLAY':
        instruction = `${actingTeam.name}${isCpuActor ? ' (CPU)' : ''} sta scegliendo il lancio d’attacco...`;
        break;
      case 'DEFENSE_PLAY':
        instruction = `${actingTeam.name}${isCpuActor ? ' (CPU)' : ''} sta scegliendo la difesa...`;
        break;
      case 'OFFENSE_ROLL':
        instruction = `${actingTeam.name}${isCpuActor ? ' (CPU)' : ''} sta tirando il dado (serve ${view.pendingNeededRoll}+)...`;
        break;
    }
  } else {
    switch (view.phase) {
      case 'PULL_ROLL':
        tone = 'dice';
        roleTag = 'TU SEI IN DIFESA';
        instruction = 'Lancia il dado per eseguire il Pull iniziale del punto!';
        break;
      case 'PULL_6_CHOICE':
        tone = 'defense';
        roleTag = 'PULL PERFETTO (6)';
        instruction = 'Scegli Opzione A (Trap in End Zone) o Opzione B (Test ricezione)!';
        break;
      case 'PULL_6_CATCH_ROLL':
        tone = 'dice';
        roleTag = 'TU SEI IN ATTACCO';
        instruction = 'Tira il dado per ricevere il Pull (serve 3+ per non dropparlo)!';
        break;
      case 'OFFENSE_PLAY':
        tone = 'offense';
        roleTag = 'TU SEI IN ATTACCO';
        instruction = view.trapped
          ? 'Sei in Sideline Trap: scegli una carta BREAK dalla tua mano!'
          : view.freeThrowActive
            ? 'Free Throw attivo! Scegli un lancio dalla tua mano Attacco.'
            : 'Tocca a te: scegli una carta lancio dalla mano Attacco in basso!';
        break;
      case 'DEFENSE_PLAY':
        tone = 'defense';
        roleTag = 'TU SEI IN DIFESA';
        instruction = view.isFreeThrowClash
          ? 'Free Throw! Gioca Layout D, Travel oppure Passa.'
          : `Rispondi a ${
              view.pendingOffenseCard
                ? OFFENSE_CARDS[view.pendingOffenseCard.typeId].name
                : 'lancio'
            } con una carta Difesa!`;
        break;
      case 'OFFENSE_ROLL':
        tone = 'dice';
        roleTag = 'TIRO DECISIVO';
        instruction = `Tocca a te: lancia il dado d6 (serve ${view.pendingNeededRoll}+ per completare)!`;
        break;
    }
  }

  const styleMap = {
    offense:
      'border-rose-400/80 bg-gradient-to-r from-rose-600/30 via-rose-500/20 to-amber-500/20 text-white shadow-lg shadow-rose-500/15',
    defense:
      'border-sky-400/80 bg-gradient-to-r from-sky-600/30 via-sky-500/20 to-indigo-500/20 text-white shadow-lg shadow-sky-500/15',
    dice:
      'border-amber-400/90 bg-gradient-to-r from-amber-500/30 via-orange-500/20 to-amber-500/25 text-white shadow-lg shadow-amber-500/20',
    wait:
      'border-slate-700 bg-slate-900/80 text-slate-300',
  };

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 px-4 py-2.5 transition-all ${styleMap[tone]}`}
    >
      <div className="flex items-center gap-2.5">
        {tone === 'offense' && <Swords className="h-5 w-5 shrink-0 text-rose-300" />}
        {tone === 'defense' && <Shield className="h-5 w-5 shrink-0 text-sky-300" />}
        {tone === 'dice' && <Dices className="h-5 w-5 shrink-0 text-amber-300" />}
        {tone === 'wait' && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-amber-300" />}

        <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
          {isMyTurn ? (
            <span className="rounded-md bg-white/15 px-2 py-0.5 text-[11px] font-black tracking-wider uppercase">
              TOCCA A TE · {roleTag}
            </span>
          ) : (
            <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] font-extrabold tracking-wider text-slate-300 uppercase">
              ATTESA AVVERSARIO
            </span>
          )}
          <span className="font-bold">{instruction}</span>
        </div>
      </div>
    </div>
  );
};
