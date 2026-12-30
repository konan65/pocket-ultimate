import React from 'react';
import { tr } from '../i18n';
import { OFFENSE_CARDS } from '../engine/cards';
import type { Pull6Choice, PublicPlayerView } from '../engine/types';
import type { TeamPair } from './gameText';
import { Dialog } from './Dialog';

interface PullSixDialogProps {
  view: PublicPlayerView;
  teams: TeamPair;
  onChoose: (choice: Pull6Choice) => void;
  onLookAtTable: () => void;
}

const Outcome: React.FC<{ when: string; good?: boolean; children: React.ReactNode }> = ({
  when,
  good = false,
  children,
}) => (
  <li className={`rounded-lg px-2.5 py-1 ${good ? 'bg-emerald-400/15' : 'bg-slate-800'}`}>
    <strong className={`block ${good ? 'text-emerald-300' : 'text-slate-100'}`}>{when}</strong>
    {children}
  </li>
);

const Choice: React.FC<{
  title: string;
  summary: string;
  button: string;
  onChoose: () => void;
  children: React.ReactNode;
}> = ({ title, summary, button, onChoose, children }) => (
  <section className="rounded-xl border border-slate-600 bg-slate-950/60 p-2.5">
    <div className="flex items-center justify-between gap-2">
      <h3 className="text-lg leading-tight font-black text-amber-300">{title}</h3>
      <button
        type="button"
        onClick={onChoose}
        className="h-11 shrink-0 rounded-xl bg-amber-400 px-3 text-sm font-extrabold text-slate-950 hover:bg-amber-300"
      >
        {button}
      </button>
    </div>
    <p className="mt-1.5 text-sm leading-snug font-semibold text-white">{summary}</p>
    <ul className="mt-1.5 space-y-1.5 text-[13px] leading-[1.15rem] text-slate-200 sm:text-sm">{children}</ul>
  </section>
);

/** A 6 on the pull: what each choice leads to, before choosing. */
export const PullSixDialog: React.FC<PullSixDialogProps> = ({
  view,
  teams,
  onChoose,
  onLookAtTable,
}) => {
  const opponent = teams[view.attacker].name;
  // My own hand decides what a failed Break is worth to me
  const myBreaks = view.myHand.offense.filter((c) => OFFENSE_CARDS[c.typeId].isBreakMark).length;

  return (
    <Dialog wide title={tr('Pull perfetto: è uscito 6!', 'Perfect pull: you rolled a 6!')} onDismiss={onLookAtTable}>
      <p className="text-sm">
        {tr(`Decidi tu come parte ${opponent}:`, `You decide how ${opponent} starts:`)}
      </p>
      <div className="mt-2 grid gap-2 text-left sm:gap-3 sm:grid-cols-2">
        <Choice
          title="Trap"
          summary={tr(
            'Li blocchi: possono giocare solo una carta Break.',
            'You trap them: they can only play a Break card.',
          )}
          button={tr('Scelgo Trap', 'Choose Trap')}
          onChoose={() => onChoose('TRAP_IN_ENDZONE')}
        >
          <Outcome when={tr('Se hanno un Break', 'If they have a Break')}>
            {tr(
              'Lo giocano dalla loro End Zone, ma è un lancio difficile.',
              'They play it from their end zone, but it’s a hard throw.',
            )}
          </Outcome>
          <Outcome good={myBreaks > 0} when={tr('Se non ce l’hanno', 'If they don’t')}>
            {myBreaks > 0
              ? tr(
                  'Il disco è tuo, a un passo dalla meta! Anche tu dovrai giocare un Break: ce l’hai.',
                  'You get the disc, one step from the goal! You’ll have to play a Break too: you have one.',
                )
              : tr(
                  'Servirebbe un Break anche a te, ma non ce l’hai: il disco torna a loro, senza Trap.',
                  'You would need a Break too, but you don’t have one: they get the disc back, with no Trap.',
                )}
          </Outcome>
        </Choice>
        <Choice
          title={tr('Ricezione', 'Catch test')}
          summary={tr(
            'Devono prendere il disco tirando il dado.',
            'They must roll the die to catch the disc.',
          )}
          button={tr('Scelgo Ricezione', 'Choose Catch test')}
          onChoose={() => onChoose('DROP_PULL_ROLL')}
        >
          <Outcome good when={tr('Se fanno 1 o 2', 'If they roll 1 or 2')}>
            {tr(
              'Il disco cade ed è tuo, a un passo dalla meta! Puoi giocare qualsiasi lancio.',
              'They drop it and it’s yours, one step from the goal! You can play any throw.',
            )}
          </Outcome>
          <Outcome when={tr('Se fanno da 3 a 6', 'If they roll 3 to 6')}>
            {tr(
              'Lo prendono e partono dalla loro End Zone, liberi di giocare qualsiasi lancio.',
              'They catch it and start from their end zone, free to play any throw.',
            )}
          </Outcome>
        </Choice>
      </div>
      <button
        type="button"
        onClick={onLookAtTable}
        className="mt-1 h-10 w-full text-sm font-semibold text-slate-300 hover:text-white"
      >
        {tr('Prima guardo le mie carte', 'Let me see my cards first')}
      </button>
    </Dialog>
  );
};
