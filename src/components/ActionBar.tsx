import React, { useEffect, useRef, useState } from 'react';
import { Dices, Hourglass } from 'lucide-react';
import { DEFENSE_CARDS, OFFENSE_CARDS } from '../engine/cards';
import {
  getActingPlayer,
  isDefenseCardPlayable,
  isOffenseCardPlayable,
  toRelZone,
} from '../engine/engine';
import type {
  DefenseCardInstance,
  OffenseCardInstance,
  PlayerAction,
  PublicPlayerView,
} from '../engine/types';
import { soundEffects } from '../utils/sound';
import { describeDefenseEffect, type TeamPair } from './gameText';

export type SelectedCard =
  | { deck: 'offense'; card: OffenseCardInstance }
  | { deck: 'defense'; card: DefenseCardInstance };

interface ActionBarProps {
  view: PublicPlayerView;
  teams: TeamPair;
  selected: SelectedCard | null;
  onAction: (action: PlayerAction) => void;
  onRematch: () => void;
  onLeave: () => void;
}

const PRIMARY =
  'flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 px-3 text-base font-extrabold text-slate-950 transition hover:brightness-105 active:scale-[0.98] short:h-10';
const SECONDARY =
  'flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl border border-slate-600 bg-slate-800 px-3 text-sm font-bold text-slate-100 transition hover:bg-slate-700 active:scale-[0.98] short:h-10';
const IDLE =
  'flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl border border-dashed border-slate-700 px-3 text-sm font-semibold text-slate-400 short:h-10';

const RollButton: React.FC<{ label: string; onRoll: () => void }> = ({ label, onRoll }) => {
  const [rolling, setRolling] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <button
      type="button"
      disabled={rolling}
      onClick={() => {
        soundEffects.diceRoll();
        setRolling(true);
        timer.current = window.setTimeout(() => {
          setRolling(false);
          onRoll();
        }, 180);
      }}
      className={PRIMARY}
    >
      <Dices className={`h-5 w-5 shrink-0 ${rolling ? 'animate-spin' : ''}`} />
      {rolling ? 'Il dado rotola...' : label}
    </button>
  );
};

/** One fixed place, within thumb reach, for the prompt and every action of the match. */
export const ActionBar: React.FC<ActionBarProps> = ({
  view,
  teams,
  selected,
  onAction,
  onRematch,
  onLeave,
}) => {
  const me = view.myIndex;
  const acting = getActingPlayer(view);
  const relZone = toRelZone(view.discZone, view.attacker);

  let prompt = '';
  let controls: React.ReactNode;

  if (acting === null) {
    prompt = 'Partita finita. Un’altra?';
    controls = (
      <>
        <button type="button" onClick={onLeave} className={SECONDARY}>
          Torna alla lobby
        </button>
        <button type="button" onClick={onRematch} className={PRIMARY}>
          Rivincita
        </button>
      </>
    );
  } else if (acting !== me) {
    prompt = 'Intanto puoi toccare le tue carte per leggerle.';
    controls = (
      <div className={IDLE}>
        <Hourglass className="h-4 w-4 shrink-0" />
        <span className="truncate">Tocca a {teams[acting].name}</span>
      </div>
    );
  } else {
    switch (view.phase) {
      case 'PULL_ROLL':
        prompt = '1: parte vicino alla tua End Zone · 2: dalla sua metà · 3-5: dalla sua End Zone · 6: scegli tu';
        controls = (
          <RollButton label="Lancia il Pull" onRoll={() => onAction({ type: 'ROLL_PULL', player: me })} />
        );
        break;
      case 'PULL_6_CHOICE':
        prompt =
          'Trap: l’attacco parte intrappolato e può giocare solo Break. Ricezione: con 1 o 2 perde il disco.';
        controls = (
          <>
            <button
              type="button"
              className={PRIMARY}
              onClick={() => onAction({ type: 'CHOOSE_PULL_6', player: me, choice: 'TRAP_IN_ENDZONE' })}
            >
              Trap
            </button>
            <button
              type="button"
              className={PRIMARY}
              onClick={() => onAction({ type: 'CHOOSE_PULL_6', player: me, choice: 'DROP_PULL_ROLL' })}
            >
              Ricezione
            </button>
          </>
        );
        break;
      case 'PULL_6_CATCH_ROLL':
        prompt = 'Pull profondo: con 3 o più lo prendi, con 1 o 2 è turnover.';
        controls = (
          <RollButton
            label="Ricevi il Pull (3+)"
            onRoll={() => onAction({ type: 'ROLL_PULL_CATCH', player: me })}
          />
        );
        break;
      case 'OFFENSE_ROLL':
        prompt = `Per completare il lancio serve ${view.pendingNeededRoll}+.`;
        controls = (
          <RollButton
            label={
              (view.pendingNeededRoll ?? 0) > 6
                ? 'Tira il dado'
                : `Tira il dado (${view.pendingNeededRoll}+)`
            }
            onRoll={() => onAction({ type: 'ROLL_OFFENSE_THROW', player: me })}
          />
        );
        if ((view.pendingNeededRoll ?? 0) > 6) {
          prompt = 'Il lancio non può riuscire: il dado decide solo dove avviene il turnover.';
        }
        break;
      case 'OFFENSE_PLAY': {
        prompt = view.trapped
          ? 'Sei in Sideline Trap: puoi giocare solo una carta Break.'
          : view.freeThrowActive
            ? 'Free Throw: solo Layout D o Travel possono fermarti (Huck esclusi).'
            : 'Tocca una carta attacco per leggerla, poi giocala.';
        const canPlay =
          selected?.deck === 'offense' && isOffenseCardPlayable(selected.card.typeId, view.trapped);
        controls = canPlay ? (
          <button
            type="button"
            className={PRIMARY}
            onClick={() => {
              soundEffects.cardPlay();
              onAction({ type: 'PLAY_OFFENSE_CARD', player: me, cardUid: selected.card.uid });
            }}
          >
            <span className="truncate">Gioca {OFFENSE_CARDS[selected.card.typeId].name}</span>
          </button>
        ) : (
          <div className={IDLE}>
            {selected?.deck === 'offense'
              ? 'Serve una carta Break'
              : selected
                ? 'Ora serve una carta attacco'
                : 'Tocca a te: scegli un lancio'}
          </div>
        );
        break;
      }
      case 'DEFENSE_PLAY': {
        prompt = view.isFreeThrowClash
          ? 'Free Throw: puoi giocare Layout D o Travel, oppure passare senza scartare.'
          : 'Tocca una carta difesa per vedere cosa succede, poi giocala.';
        const canPlay =
          selected?.deck === 'defense' &&
          isDefenseCardPlayable(selected.card.typeId, view.isFreeThrowClash);
        controls = (
          <>
            {view.isFreeThrowClash && (
              <button
                type="button"
                className={canPlay ? SECONDARY : PRIMARY}
                onClick={() => onAction({ type: 'PASS_FREE_THROW', player: me })}
              >
                Passa
              </button>
            )}
            {canPlay ? (
              <button
                type="button"
                className={PRIMARY}
                onClick={() => {
                  soundEffects.cardPlay();
                  onAction({ type: 'PLAY_DEFENSE_CARD', player: me, cardUid: selected.card.uid });
                }}
              >
                <span className="truncate">Gioca {DEFENSE_CARDS[selected.card.typeId].name}</span>
              </button>
            ) : (
              !view.isFreeThrowClash && (
                <div className={IDLE}>
                  {selected ? 'Ora serve una carta difesa' : 'Tocca a te: scegli una difesa'}
                </div>
              )
            )}
          </>
        );
        break;
      }
    }
  }

  // A selected card explains itself in place of the generic prompt
  if (selected) {
    prompt =
      selected.deck === 'offense'
        ? OFFENSE_CARDS[selected.card.typeId].description
        : view.phase === 'DEFENSE_PLAY' && acting === me && view.pendingOffenseCard
          && isDefenseCardPlayable(selected.card.typeId, view.isFreeThrowClash)
          ? describeDefenseEffect(
              selected.card.typeId,
              view.pendingOffenseCard.typeId,
              relZone,
              view.trapped,
            )
          : DEFENSE_CARDS[selected.card.typeId].description;
  }

  return (
    <section aria-label="Azioni" className="shrink-0 space-y-1.5">
      <p className="flex min-h-[min(3rem+var(--extra)*0.15,5rem)] low:min-h-10 items-center justify-center text-center text-xs leading-4 text-slate-200 sm:text-sm tall:text-sm short:min-h-8">
        <span className="line-clamp-4">{prompt}</span>
      </p>
      <div className="flex gap-2">{controls}</div>
    </section>
  );
};
