import React, { useState } from 'react';
import { pick, tr } from '../i18n';
import { motion } from 'framer-motion';
import { Trophy } from 'lucide-react';
import { DEFENSE_CARDS, OFFENSE_CARDS } from '../engine/cards';
import { getClashDifficulty, otherPlayer, toRelZone } from '../engine/engine';
import type {
  CardTypeId,
  DefenseCardId,
  LastClash,
  LastResolution,
  OffenseCardId,
  PublicPlayerView,
} from '../engine/types';
import { resolveCardArt, useTeams, type TeamConfig } from '../teams';
import type { RollReveal } from '../diceReveal';
import { useMediaQuery } from '../useMediaQuery';
import { CardArt } from './CardArt';
import { Dialog } from './Dialog';
import { Die3D } from './Die3D';
import { withTeamNames, type TeamPair } from './gameText';

const OUTCOME_STYLE: Record<LastResolution['outcome'], string> = {
  complete: 'bg-emerald-500/15 text-emerald-100',
  score: 'bg-amber-500/20 text-amber-100',
  turnover: 'bg-rose-500/15 text-rose-100',
  cancelled: 'bg-sky-500/15 text-sky-100',
  pull: 'bg-indigo-500/20 text-indigo-100',
  info: 'bg-slate-800/80 text-slate-100',
};

const STAMP_STYLE: Record<LastClash['outcome'], string> = {
  complete: 'bg-emerald-400 text-slate-950',
  score: 'bg-amber-400 text-slate-950',
  turnover: 'bg-rose-600 text-white',
  cancelled: 'bg-sky-400 text-slate-950',
};

const TableCard: React.FC<{
  cardId: CardTypeId | null;
  cardUid?: string;
  deck: 'offense' | 'defense';
  team: TeamConfig;
  placeholder: string;
  /** How the clash ended for this card */
  result?: 'won' | 'lost';
}> = ({ cardId, cardUid, deck, team, placeholder, result }) => {
  const { teams: allTeams } = useTeams();
  const [zoomed, setZoomed] = useState(false);
  const tone = deck === 'offense' ? 'border-rose-600' : 'border-blue-600';
  const resultStyle =
    result === 'won' ? 'ring-4 ring-emerald-400' : result === 'lost' ? 'brightness-50 grayscale' : '';
  if (!cardId) {
    return (
      <div
        className={`flex h-[min(3.5rem+var(--extra)*0.35,7rem)] min-w-0 items-center justify-center rounded-lg border-2 border-dashed ${tone} px-2 text-center text-xs text-slate-300 opacity-70 low:h-10 short:h-11 desk:h-full desk:text-base`}
      >
        {placeholder}
      </div>
    );
  }
  const name =
    deck === 'offense'
      ? OFFENSE_CARDS[cardId as OffenseCardId].name
      : DEFENSE_CARDS[cardId as DefenseCardId].name;
  const art = resolveCardArt(team, cardId, cardUid, allTeams);
  return (
    <>
    <motion.button
      type="button"
      onClick={() => setZoomed(true)}
      aria-label={tr(`Ingrandisci ${name}`, `Enlarge ${name}`)}
      key={`${cardId}-${cardUid ?? 'none'}`}
      initial={{ y: deck === 'offense' ? 12 : -12, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className={`flex h-[min(3.5rem+var(--extra)*0.35,7rem)] min-w-0 items-center gap-2 overflow-hidden rounded-lg border-2 ${tone} ${resultStyle} bg-white pr-1.5 text-left low:h-10 short:h-11 desk:h-full desk:flex-col desk:gap-0 desk:rounded-xl desk:pr-0 desk:text-center`}
    >
      <CardArt
        cardId={cardId}
        cardUid={cardUid}
        deck={deck}
        team={team}
        showBadges={false}
        className="h-full w-2/5 shrink-0 desk:h-auto desk:min-h-0 desk:w-full desk:flex-1"
      />
      <div className="min-w-0 desk:py-2">
        {art.playerName && (
          <div className="truncate text-[10px] leading-none font-black tracking-wide text-amber-600 uppercase">
            {art.playerName}
          </div>
        )}
        <span className="block text-xs leading-tight font-extrabold text-slate-900 sm:text-sm tall:text-sm desk:text-lg">
          {name}
        </span>
      </div>
    </motion.button>
    {zoomed && (
      <Dialog title={name} onDismiss={() => setZoomed(false)}>
        <CardArt
          cardId={cardId}
          cardUid={cardUid}
          deck={deck}
          team={team}
          className="mt-3 aspect-[4/3] w-full rounded-xl"
        />
        <button
          type="button"
          onClick={() => setZoomed(false)}
          className="mt-4 h-12 w-full rounded-xl bg-amber-400 font-extrabold text-slate-950"
        >
          {tr('Chiudi', 'Close')}
        </button>
      </Dialog>
    )}
    </>
  );
};

interface ClashPanelProps {
  view: PublicPlayerView;
  teams: TeamPair;
  /** The die is tumbling: the result is not known yet */
  rolling?: RollReveal | null;
  /** Tutorial only: takes the place of the last event */
  message?: React.ReactNode;
}

/** What is on the table: last event plus the two cards facing each other. */
export const ClashPanel: React.FC<ClashPanelProps> = ({ view, teams, rolling = null, message }) => {
  const last = view.lastResolution;
  const hasRoom = useMediaQuery('(min-width: 1024px) and (min-height: 501px)');

  if (view.phase === 'GAME_OVER' && view.winner !== null) {
    return (
      <section className="shrink-0 rounded-xl bg-amber-500/15 p-3 text-center desk:flex desk:flex-col desk:justify-center" aria-live="polite">
        <Trophy className="mx-auto mb-1 h-8 w-8 text-amber-300" />
        <h2 className="text-lg leading-tight font-black text-white desk:text-3xl">
          {tr(
            `${teams[view.winner].name} vince la partita!`,
            `${teams[view.winner].name} wins the match!`,
          )}
        </h2>
        <p className="mt-1 text-sm text-slate-200">
          {view.scores[0]} - {view.scores[1]} ·{' '}
          {view.winner === view.myIndex ? tr('Grande vittoria!', 'Great win!') : tr('Bella partita, Spirit of the Game!', 'Good game, Spirit of the Game!')}
        </p>
      </section>
    );
  }

  // Between clashes the resolved cards stay on the table, so nobody misses what was played
  const pendingOffense = view.pendingOffenseCard?.typeId ?? null;
  const pendingDefense = view.pendingDefenseCard?.typeId ?? null;
  const resolved = pendingOffense ? null : view.lastClash;
  const thrower = resolved?.attacker ?? view.attacker;
  const clash =
    view.phase === 'OFFENSE_ROLL' && pendingOffense && pendingDefense
      ? getClashDifficulty(pendingOffense, pendingDefense, toRelZone(view.discZone, view.attacker))
      : null;
  const roll = view.lastRollEvent;
  // At a glance: the card that stopped the other one shines, the stopped one goes dark
  const stopped = resolved?.outcome === 'turnover' || resolved?.outcome === 'cancelled';
  const trapSet = resolved?.outcome === 'complete' && resolved.defenseCard === 'sideline_trap' && view.trapped;
  const defenseWon =
    trapSet ||
    (stopped && !!resolved?.defenseCard && (resolved.roll === null || resolved.dc > 0));

  return (
    <section className="shrink-0 space-y-1.5 desk:flex desk:min-h-0 desk:flex-col desk:gap-3 desk:space-y-0">
      {message && (
        <div
          aria-live="polite"
          className="min-h-20 overflow-hidden rounded-lg bg-amber-300 px-3 py-1.5 text-sm leading-[1.15rem] font-semibold text-slate-950 desk:shrink-0 desk:text-base"
        >
          {message}
        </div>
      )}
      {!message && last && (
        <div
          aria-live="polite"
          className={`flex min-h-[min(3.5rem+var(--extra)*0.12,5rem)] items-center gap-3 overflow-hidden rounded-lg px-2.5 py-1.5 desk:min-h-20 desk:shrink-0 desk:gap-4 desk:px-4 low:min-h-12 low:py-0.5 short:min-h-11 short:py-0.5 ${OUTCOME_STYLE[last.outcome]}`}
        >
          {roll && last.roll === roll.value && (
            <Die3D
              value={roll.value}
              size={42}
              highlight={roll.success === undefined ? 'neutral' : roll.success ? 'success' : 'fail'}
            />
          )}
          <div className="min-w-0">
            <p className="text-sm leading-tight font-extrabold tall:text-base desk:text-lg">{withTeamNames(last.title, teams)}</p>
            <p className="mt-0.5 line-clamp-2 text-xs leading-snug opacity-90 desk:text-sm">
              {clash
                ? tr(
                    `Lancio ${clash.sc} + difesa ${clash.dc}: serve ${clash.needed > 6 ? 'più di 6' : `${clash.needed} o più`}. Con 1 è Handblock.`,
                    `Throw ${clash.sc} + defense ${clash.dc}: needs ${clash.needed > 6 ? 'more than 6' : `${clash.needed} or more`}. A 1 is a Handblock.`,
                  )
                : withTeamNames(last.detail, teams)}
            </p>
          </div>
        </div>
      )}

      <div className="relative grid grid-cols-2 gap-1.5 desk:min-h-0 desk:flex-1 desk:auto-rows-fr desk:gap-3">
        <TableCard
          cardId={pendingOffense ?? resolved?.offenseCard ?? null}
          cardUid={view.pendingOffenseCard?.uid ?? resolved?.offenseUid}
          deck="offense"
          team={teams[thrower]}
          placeholder={tr('Carta attacco', 'Offense card')}
          result={stopped ? 'lost' : undefined}
        />
        <TableCard
          cardId={pendingOffense ? pendingDefense : (resolved?.defenseCard ?? null)}
          cardUid={
            view.pendingOffenseCard
              ? view.pendingDefenseCard?.uid
              : (resolved?.defenseUid ?? undefined)
          }
          deck="defense"
          team={teams[otherPlayer(thrower)]}
          result={defenseWon ? 'won' : undefined}
          placeholder={resolved ? tr('Nessuna difesa', 'No defense') : tr('Carta difesa', 'Defense card')}
        />
        {rolling && (
          <motion.div
            key={rolling.event.seq}
            initial={{ x: '-50%', y: '-50%', scale: 0.6 }}
            animate={{ x: '-50%', y: ['-50%', '-85%', '-50%', '-62%', '-50%'], scale: [0.6, 1.2, 1, 1.05, 1] }}
            transition={{ duration: rolling.ms / 1000 }}
            className="pointer-events-none absolute top-1/2 left-1/2 z-10 drop-shadow-2xl"
          >
            <Die3D value={rolling.event.value} size={hasRoom ? 104 : 58} rollMs={rolling.ms} />
          </motion.div>
        )}
        {resolved && !rolling && (
          <motion.span
            key={resolved.seq}
            initial={{ scale: 1.5, opacity: 0, rotate: -14 }}
            animate={{ scale: 1, opacity: 1, rotate: -4 }}
            className={`pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 rounded-md px-2 py-0.5 text-[11px] font-black whitespace-nowrap shadow-lg desk:text-base ${STAMP_STYLE[resolved.outcome]}`}
          >
            {pick(resolved.badge)}
          </motion.span>
        )}
      </div>
    </section>
  );
};
