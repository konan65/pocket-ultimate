import React, { useEffect, useRef, useState } from 'react';
import { tr } from '../i18n';
import { Dices, Hourglass } from 'lucide-react';
import { DEFENSE_CARDS, OFFENSE_CARDS } from '../engine/cards';
import { getActingPlayer } from '../engine/engine';
import type { PlayerAction, PublicPlayerView } from '../engine/types';
import { useMediaQuery } from '../useMediaQuery';
import { describeCard, describePlay, type SelectedCard, type TeamPair } from './gameText';

interface ActionBarProps {
  view: PublicPlayerView;
  teams: TeamPair;
  selected: SelectedCard | null;
  /** Card to describe: the selected one, or the one under the mouse */
  shown: SelectedCard | null;
  /** Plays the selected card; null when it cannot be played now */
  onPlaySelected: (() => void) | null;
  rolling: boolean;
  /** Draws attention to the button (tutorial) */
  highlight?: boolean;
  onAction: (action: PlayerAction) => void;
  onRematch: () => void;
  onLeave: () => void;
}

const PRIMARY =
  'flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 px-3 text-base font-extrabold text-slate-950 transition hover:brightness-105 active:scale-[0.98] short:h-10 desk:h-14 desk:text-lg';
const SECONDARY =
  'flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl border border-slate-600 bg-slate-800 px-3 text-sm font-bold text-slate-100 transition hover:bg-slate-700 active:scale-[0.98] short:h-10 desk:h-14 desk:text-lg';
const IDLE =
  'flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl border border-dashed border-slate-700 px-3 text-sm font-semibold text-slate-400 short:h-10 desk:h-14 desk:text-lg';

const RollButton: React.FC<{ label: string; onRoll: () => void }> = ({ label, onRoll }) => {
  // The table takes over as soon as the roll comes back, which online can take a moment
  const [rolling, setRolling] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <button
      type="button"
      disabled={rolling}
      onClick={() => {
        setRolling(true);
        timer.current = window.setTimeout(() => setRolling(false), 2000);
        onRoll();
      }}
      className={PRIMARY}
    >
      <Dices className={`h-5 w-5 shrink-0 ${rolling ? 'animate-spin' : ''}`} />
      {rolling ? tr('Il dado rotola...', 'Rolling...') : label}
    </button>
  );
};

/** One fixed place, within thumb reach, for the prompt and every action of the match. */
export const ActionBar: React.FC<ActionBarProps> = ({
  view,
  teams,
  selected,
  shown,
  onPlaySelected,
  rolling,
  highlight = false,
  onAction,
  onRematch,
  onLeave,
}) => {
  const me = view.myIndex;
  const acting = getActingPlayer(view);

  const selectedName =
    selected?.deck === 'offense'
      ? OFFENSE_CARDS[selected.card.typeId].name
      : selected && DEFENSE_CARDS[selected.card.typeId].name;
  const playButton = onPlaySelected && (
    <button type="button" className={PRIMARY} onClick={onPlaySelected}>
      <span className="truncate">{tr('Gioca', 'Play')} {selectedName}</span>
    </button>
  );

  const tap = useMediaQuery('(hover: hover)') ? tr('clic', 'click') : tr('tocco', 'tap');
  let prompt = '';
  let controls: React.ReactNode;

  if (rolling) {
    controls = (
      <div className={IDLE}>
        <Dices className="h-5 w-5 shrink-0 animate-spin" />
        {tr('Il dado rotola...', 'Rolling...')}
      </div>
    );
  } else if (acting === null) {
    prompt = tr('Partita finita. Un’altra?', 'Match over. Another one?');
    controls = (
      <>
        <button type="button" onClick={onLeave} className={SECONDARY}>
          {tr('Torna alla lobby', 'Back to lobby')}
        </button>
        <button type="button" onClick={onRematch} className={PRIMARY}>
          {tr('Rivincita', 'Rematch')}
        </button>
      </>
    );
  } else if (acting !== me) {
    prompt = tr('Intanto puoi toccare le tue carte per leggerle.', 'Meanwhile, you can read your cards.');
    controls = (
      <div className={IDLE}>
        <Hourglass className="h-4 w-4 shrink-0" />
        <span className="truncate">{tr(`Tocca a ${teams[acting].name}`, `${teams[acting].name}’s turn`)}</span>
      </div>
    );
  } else {
    switch (view.phase) {
      case 'PULL_ROLL':
        prompt = tr('1: parte vicino alla tua End Zone · 2: dalla sua metà · 3-5: dalla sua End Zone · 6: scegli tu', '1: they start near your end zone · 2: from their half · 3-5: from their end zone · 6: you choose');
        controls = (
          <RollButton label={tr('Lancia il Pull', 'Throw the pull')} onRoll={() => onAction({ type: 'ROLL_PULL', player: me })} />
        );
        break;
      case 'PULL_6_CHOICE':
        prompt =
          tr('Trap: l’attacco parte intrappolato e può giocare solo Break. Ricezione: con 1 o 2 perde il disco.', 'Trap: the offense starts trapped and can only play Break cards. Catch test: on a 1 or 2 they lose the disc.');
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
              {tr('Ricezione', 'Catch test')}
            </button>
          </>
        );
        break;
      case 'PULL_6_CATCH_ROLL':
        prompt = tr('Pull profondo: con 3 o più lo prendi, con 1 o 2 è turnover.', 'Deep pull: 3 or more is a catch, 1 or 2 is a turnover.');
        controls = (
          <RollButton
            label={tr('Ricevi il Pull (3+)', 'Catch the pull (3+)')}
            onRoll={() => onAction({ type: 'ROLL_PULL_CATCH', player: me })}
          />
        );
        break;
      case 'OFFENSE_ROLL':
        prompt = tr(
          `Per completare il lancio serve ${view.pendingNeededRoll} o più.`,
          `You need ${view.pendingNeededRoll} or more to complete the throw.`,
        );
        controls = (
          <RollButton
            label={
              (view.pendingNeededRoll ?? 0) > 6
                ? tr('Tira il dado', 'Roll the die')
                : tr(
                    `Tira il dado (${view.pendingNeededRoll} o più)`,
                    `Roll the die (${view.pendingNeededRoll} or more)`,
                  )
            }
            onRoll={() => onAction({ type: 'ROLL_OFFENSE_THROW', player: me })}
          />
        );
        if ((view.pendingNeededRoll ?? 0) > 6) {
          prompt = tr('Il lancio non può riuscire: il dado decide solo dove avviene il turnover.', 'The throw can’t succeed: the die only decides where the turnover happens.');
        }
        break;
      case 'OFFENSE_PLAY': {
        prompt = view.trapped
          ? tr('Sei in Sideline Trap: puoi giocare solo una carta Break.', 'You’re in a Sideline Trap: you can only play a Break card.')
          : view.freeThrowActive
            ? tr('Free Throw: solo Layout D o Travel possono fermarti (Huck esclusi).', 'Free Throw: only Layout D or Travel can stop you (Hucks excluded).')
            : tr(`Un ${tap} per leggere la carta, due per giocarla.`, `One ${tap} to read a card, two to play it.`);
        controls = playButton ?? (
          <div className={IDLE}>
            {selected?.deck === 'offense'
              ? tr('Serve una carta Break', 'You need a Break card')
              : selected
                ? tr('Ora serve una carta attacco', 'Now you need an offense card')
                : tr('Tocca a te: scegli un lancio', 'Your turn: pick a throw')}
          </div>
        );
        break;
      }
      case 'DEFENSE_PLAY': {
        prompt = view.isFreeThrowClash
          ? tr('Free Throw: puoi giocare Layout D o Travel, oppure passare senza scartare.', 'Free Throw: play Layout D or Travel, or pass without discarding.')
          : tr(
              `Un ${tap} per vedere cosa succede, due per giocare la carta.`,
              `One ${tap} to see what happens, two to play the card.`,
            );
        controls = (
          <>
            {view.isFreeThrowClash && (
              <button
                type="button"
                className={playButton ? SECONDARY : PRIMARY}
                onClick={() => onAction({ type: 'PASS_FREE_THROW', player: me })}
              >
                {tr('Passa', 'Pass')}
              </button>
            )}
            {playButton ?? (
              !view.isFreeThrowClash && (
                <div className={IDLE}>
                  {selected ? tr('Ora serve una carta difesa', 'Now you need a defense card') : tr('Tocca a te: scegli una difesa', 'Your turn: pick a defense')}
                </div>
              )
            )}
          </>
        );
        break;
      }
    }
  }

  return (
    <section aria-label={tr('Azioni', 'Actions')} className="shrink-0 space-y-1.5 desk:order-last desk:flex desk:flex-col desk:justify-center desk:gap-3 desk:rounded-2xl desk:bg-slate-900/70 desk:p-5">
      <div
        aria-live="polite"
        className="flex min-h-[min(3.5rem+var(--extra)*0.15,5.5rem)] flex-col items-center justify-center gap-0.5 text-center text-xs leading-4 text-slate-300 sm:text-sm tall:text-sm tall:leading-[1.15rem] short:min-h-8 desk:min-h-24 desk:gap-2 desk:text-base desk:leading-snug"
      >
        {shown ? (
          <>
            <p>{describeCard(shown)}</p>
            <p className="font-bold text-amber-200">{describePlay(view, shown)}</p>
          </>
        ) : (
          <p>{prompt}</p>
        )}
      </div>
      <div className={`flex gap-2 rounded-xl ${highlight ? '[&>button]:animate-pulse-ring' : ''}`}>{controls}</div>
    </section>
  );
};
