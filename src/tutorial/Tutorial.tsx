import React, { useEffect, useMemo, useState } from 'react';
import { pick, tr } from '../i18n';
import confetti from 'canvas-confetti';
import { Dialog } from '../components/Dialog';
import { GameTable } from '../components/GameTable';
import type { TeamPair } from '../components/gameText';
import { GoalRollCloseUp } from '../components/GoalRollCloseUp';
import { GoalCelebration } from '../goal/GoalCelebration';
import { useGoalCelebration, type Goal } from '../goal/useGoalCelebration';
import { useDiceReveal } from '../diceReveal';
import { sanitizeStateForPlayer } from '../engine/engine';
import type { PlayerAction } from '../engine/types';
import { DEFAULT_TEAM_P1, DEFAULT_TEAM_P2, useTeams } from '../teams';
import { startsOnTabletop } from '../table/look';
import { TabletopTable } from '../table/TabletopTable';
import { useMediaQuery } from '../useMediaQuery';
import { soundEffects } from '../utils/sound';
import { Giorgio } from './Giorgio';
import {
  LEARNER,
  TUTORIAL_STEPS,
  applyTutorialAction,
  createTutorialState,
  getStepAction,
  getStepCardUid,
} from './script';

interface TutorialProps {
  onExit: () => void;
  onPlayCpu: () => void;
}

const OPPONENT_DELAY_MS = 1600;
const PRIMARY = 'h-12 w-full rounded-xl bg-amber-400 font-extrabold text-slate-950';
const SECONDARY = 'h-12 w-full font-semibold text-slate-300';
const noop = () => {};

/** One guided point on the real table, against a scripted opponent. */
export const Tutorial: React.FC<TutorialProps> = ({ onExit, onPlayCpu }) => {
  const hasMouse = useMediaQuery('(hover: hover)');
  // Same choice as in a match: learn on the table you will play on
  const tallEnough = useMediaQuery('(min-height: 501px)');
  const { getTeamById } = useTeams();
  const teams: TeamPair = [getTeamById(DEFAULT_TEAM_P1.id), getTeamById(DEFAULT_TEAM_P2.id)];
  const [started, setStarted] = useState(false);
  const [index, setIndex] = useState(0);
  const [state, setState] = useState(createTutorialState);
  const [showHint, setShowHint] = useState(false);

  const step = index < TUTORIAL_STEPS.length ? TUTORIAL_STEPS[index] : null;
  // What is on screen stays one step behind while the die tumbles
  const latest = useMemo(
    () => ({ view: sanitizeStateForPlayer(state, LEARNER), index }),
    [state, index],
  );
  const [goal, setGoal] = useState<Goal | null>(null);
  const { shown, roll, verdict, finishRoll } = useDiceReveal(latest, goal !== null);
  const { view, index: shownIndex } = shown ?? latest;
  const shownStep = shownIndex < TUTORIAL_STEPS.length ? TUTORIAL_STEPS[shownIndex] : null;

  // Only valid for `stepIndex`, which must be a 'play' or 'auto' step
  const perform = (stepIndex: number) => {
    const target = TUTORIAL_STEPS[stepIndex];
    const next = applyTutorialAction(state, getStepAction(state, target), target.roll);
    if (target.kind === 'auto' && target.card) soundEffects.cardPlay();
    setState(next);
    setIndex(stepIndex + 1);
    setShowHint(false);
  };

  useEffect(() => {
    if (roll) soundEffects.diceRoll(roll.ms, roll.goal);
  }, [roll]);

  useGoalCelebration(view.scores, true, false, false, setGoal, () => {
    soundEffects.score();
    void confetti({ particleCount: 90, spread: 75, origin: { y: 0.4 } });
  });

  useEffect(() => {
    if (!started || roll || goal || step?.kind !== 'auto') return;
    const timer = window.setTimeout(() => perform(index), OPPONENT_DELAY_MS);
    return () => window.clearTimeout(timer);
    // `perform` only depends on the state of this step
  }, [started, index, roll, goal]);

  const handleAction = (action: PlayerAction) => {
    if (roll || !step || step.kind === 'auto') return;
    // A double tap on the very first card skips the "read it" step
    const target = step.kind === 'select' ? index + 1 : index;
    const expected = getStepAction(state, TUTORIAL_STEPS[target]);
    const sameCard =
      !('cardUid' in expected) || ('cardUid' in action && action.cardUid === expected.cardUid);
    if (action.type === expected.type && sameCard) perform(target);
    else setShowHint(true);
  };

  const targetUid =
    !roll && step && step.kind !== 'auto' ? getStepCardUid(state, step) : null;

  const table = {
    view,
    teams,
    rolling: roll,
    covered: verdict !== null || goal !== null,
    offline: false,
    error: null,
    muted: soundEffects.muted,
    onAction: handleAction,
    onRematch: noop,
    onBackToLobby: onExit,
    onDismissError: noop,
    onToggleMute: noop,
    onOpenDiscards: noop,
    onOpenLog: noop,
    onOpenRules: noop,
    onLeave: onExit,
    guide: {
      message: (
        <div className="flex items-stretch gap-2">
          <Giorgio variant="head" className="-mb-1.5 -ml-1 h-auto w-[4.5rem] shrink-0 self-end low:w-14" />
          <div className="min-w-0 flex-1 self-center">
            <span className="mb-0.5 block text-[11px] font-bold text-amber-900">
              Giorgio · {Math.min(shownIndex + 1, TUTORIAL_STEPS.length)} {tr('di', 'of')} {TUTORIAL_STEPS.length}
            </span>
            {showHint && shownStep?.hint ? pick(shownStep.hint) : (shownStep ? pick(shownStep.text) : tr('Turnover: il disco è tuo!', 'Turnover: it’s your disc!'))}
          </div>
        </div>
      ),
      highlightUid: targetUid,
      highlightHint: step?.kind === 'select' ? (hasMouse ? tr('Clicca', 'Click') : tr('Tocca', 'Tap')) : hasMouse ? tr('Doppio clic', 'Double click') : tr('2 tocchi', '2 taps'),
      highlightAction: !roll && step?.kind === 'play',
      onSelect: (uid: string) => {
        if (step?.kind === 'select' && uid === targetUid) {
          setIndex(index + 1);
          setShowHint(false);
        }
      },
      onSkip: onExit,
    },
  };

  return (
    <>
      {tallEnough && startsOnTabletop() ? (
        <TabletopTable {...table} onUseClassic={noop} />
      ) : (
        <GameTable {...table} />
      )}

      {!started && (
        <Dialog title={tr('Ciao, sono Giorgio!', 'Hi, I’m Giorgio!')} onDismiss={onExit}>
          <Giorgio variant="scene" className="mt-3 h-44 rounded-xl low:h-32 short:hidden" />
          <p className="mt-3 text-sm">
            {tr('Sono uno dei creatori di Pocket Ultimate. Ti insegno a giocare in un minuto:', 'I’m one of the creators of Pocket Ultimate. I’ll teach you to play in a minute:')}
          </p>
          <ol className="mt-3 space-y-2 text-left text-sm leading-snug">
            <li>
              <strong className="text-amber-300">{tr('1. Attacca.', '1. Attack.')}</strong>{' '}
              {tr('Gioca un lancio per avanzare verso la meta.', 'Play a throw to move towards the goal.')}
            </li>
            <li>
              <strong className="text-amber-300">{tr('2. Difendi.', '2. Defend.')}</strong>{' '}
              {tr('L’avversario risponde con una carta per fermarti.', 'Your opponent answers with a card to stop you.')}
            </li>
            <li>
              <strong className="text-amber-300">{tr('3. Tira il dado.', '3. Roll the die.')}</strong>{' '}
              {tr('Se la difesa è giusta, decide lui.', 'If the defense is the right one, the die decides.')}
            </li>
          </ol>
          <div className="mt-4 space-y-1">
            <button type="button" onClick={() => setStarted(true)} className={PRIMARY}>
              {tr('Proviamo insieme', 'Let’s try together')}
            </button>
            <button type="button" onClick={onExit} className={SECONDARY}>
              {tr('Salta', 'Skip')}
            </button>
          </div>
        </Dialog>
      )}

      {(roll?.goal ? roll : verdict) && (
        <GoalRollCloseUp
          key={(roll ?? verdict)!.event.seq}
          roll={(roll ?? verdict)!}
          landed={!roll}
          team={teams[(roll ?? verdict)!.event.roller]}
          onSkip={finishRoll}
        />
      )}

      {goal && !verdict && (
        <GoalCelebration goal={goal} teams={teams} onDone={() => setGoal(null)} />
      )}

      {started && !shownStep && (
        <Dialog title={tr('Bravo, sei pronto!', 'Well done, you’re ready!')} onDismiss={onExit}>
          <Giorgio variant="scene" className="mt-3 h-36 rounded-xl low:h-24 short:hidden" />
          <p className="mt-3 text-sm">
            {tr('Con 2 l’avversario ha perso il disco: turnover, ora attacchi tu. Vince chi arriva per primo ai punti scelti.', 'With a 2 your opponent lost the disc: turnover, now you’re on offense. The first to reach the chosen score wins.')}
          </p>
          <ul className="mt-3 space-y-2 text-left text-sm leading-snug">
            <li>
              <strong className="text-amber-300">{tr('Dado 1:', 'Rolling a 1:')}</strong>{' '}
              {tr('Handblock, il lancio è bloccato subito.', 'Handblock, the throw is blocked right away.')}
            </li>
            <li>
              <strong className="text-amber-300">Sideline Trap:</strong>{' '}
              {tr('sei intrappolato, puoi giocare solo carte Buco.', 'you’re trapped and can only play Break cards.')}
            </li>
            <li>
              <strong className="text-amber-300">{tr('Buco completato:', 'Completed Break:')}</strong>{' '}
              {tr('il lancio dopo è un Free Throw, quasi impossibile da fermare.', 'your next throw is a Free Throw, almost impossible to stop.')}
            </li>
          </ul>
          <div className="mt-4 space-y-1">
            <button type="button" onClick={onPlayCpu} className={PRIMARY}>
              {tr('Gioca contro la CPU', 'Play against the computer')}
            </button>
            <button type="button" onClick={onExit} className={SECONDARY}>
              {tr('Torna al menu', 'Back to menu')}
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
};
