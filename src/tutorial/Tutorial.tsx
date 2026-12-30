import React, { useEffect, useMemo, useState } from 'react';
import confetti from 'canvas-confetti';
import { Dialog } from '../components/Dialog';
import { GameTable } from '../components/GameTable';
import type { TeamPair } from '../components/gameText';
import { sanitizeStateForPlayer } from '../engine/engine';
import type { PlayerAction } from '../engine/types';
import { DEFAULT_TEAM_P1, DEFAULT_TEAM_P2, useTeams } from '../teams';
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
  const { getTeamById } = useTeams();
  const teams: TeamPair = [getTeamById(DEFAULT_TEAM_P1.id), getTeamById(DEFAULT_TEAM_P2.id)];
  const [started, setStarted] = useState(false);
  const [index, setIndex] = useState(0);
  const [state, setState] = useState(createTutorialState);
  const [showHint, setShowHint] = useState(false);

  const step = index < TUTORIAL_STEPS.length ? TUTORIAL_STEPS[index] : null;
  const view = useMemo(() => sanitizeStateForPlayer(state, LEARNER), [state]);

  // Only valid for `stepIndex`, which must be a 'play' or 'auto' step
  const perform = (stepIndex: number) => {
    const target = TUTORIAL_STEPS[stepIndex];
    const next = applyTutorialAction(state, getStepAction(state, target), target.roll);
    if (target.kind === 'auto') {
      if (target.card) soundEffects.cardPlay();
      else soundEffects.diceRoll();
    }
    if (next.lastResolution?.outcome === 'score') {
      soundEffects.score();
      void confetti({ particleCount: 90, spread: 75, origin: { y: 0.4 } });
    }
    setState(next);
    setIndex(stepIndex + 1);
    setShowHint(false);
  };

  useEffect(() => {
    if (!started || step?.kind !== 'auto') return;
    const timer = window.setTimeout(() => perform(index), OPPONENT_DELAY_MS);
    return () => window.clearTimeout(timer);
    // `perform` only depends on the state of this step
  }, [started, index]);

  const handleAction = (action: PlayerAction) => {
    if (!step || step.kind === 'auto') return;
    // A double tap on the very first card skips the "read it" step
    const target = step.kind === 'select' ? index + 1 : index;
    const expected = getStepAction(state, TUTORIAL_STEPS[target]);
    const sameCard =
      !('cardUid' in expected) || ('cardUid' in action && action.cardUid === expected.cardUid);
    if (action.type === expected.type && sameCard) perform(target);
    else setShowHint(true);
  };

  const targetUid = step && step.kind !== 'auto' ? getStepCardUid(state, step) : null;

  return (
    <>
      <GameTable
        view={view}
        teams={teams}
        offline={false}
        error={null}
        muted={soundEffects.muted}
        onAction={handleAction}
        onRematch={noop}
        onBackToLobby={onExit}
        onDismissError={noop}
        onToggleMute={noop}
        onOpenDiscards={noop}
        onOpenLog={noop}
        onOpenRules={noop}
        onLeave={onExit}
        guide={{
          message: (
            <div className="flex items-stretch gap-2">
              <Giorgio variant="head" className="-mb-1.5 -ml-1 h-auto w-[4.5rem] shrink-0 self-end low:w-14" />
              <div className="min-w-0 flex-1 self-center">
                <span className="mb-0.5 block text-[11px] font-bold text-amber-900">
                  Giorgio · {Math.min(index + 1, TUTORIAL_STEPS.length)} di {TUTORIAL_STEPS.length}
                </span>
                {showHint && step?.hint ? step.hint : (step?.text ?? 'Turnover: il disco è tuo!')}
              </div>
            </div>
          ),
          highlightUid: targetUid,
          highlightHint: step?.kind === 'select' ? (hasMouse ? 'Clicca' : 'Tocca') : hasMouse ? 'Doppio clic' : '2 tocchi',
          highlightAction: step?.kind === 'play',
          onSelect: (uid) => {
            if (step?.kind === 'select' && uid === targetUid) {
              setIndex(index + 1);
              setShowHint(false);
            }
          },
          onSkip: onExit,
        }}
      />

      {!started && (
        <Dialog title="Ciao, sono Giorgio!" onDismiss={onExit}>
          <Giorgio variant="scene" className="mt-3 h-44 rounded-xl low:h-32 short:hidden" />
          <p className="mt-3 text-sm">
            Sono uno dei creatori di Pocket Ultimate. Ti insegno a giocare in un minuto:
          </p>
          <ol className="mt-3 space-y-2 text-left text-sm leading-snug">
            <li>
              <strong className="text-amber-300">1. Attacca.</strong> Gioca un lancio per avanzare
              verso la meta.
            </li>
            <li>
              <strong className="text-amber-300">2. Difendi.</strong> L’avversario risponde con una
              carta per fermarti.
            </li>
            <li>
              <strong className="text-amber-300">3. Tira il dado.</strong> Se la difesa è giusta,
              decide lui.
            </li>
          </ol>
          <div className="mt-4 space-y-1">
            <button type="button" onClick={() => setStarted(true)} className={PRIMARY}>
              Proviamo insieme
            </button>
            <button type="button" onClick={onExit} className={SECONDARY}>
              Salta
            </button>
          </div>
        </Dialog>
      )}

      {started && !step && (
        <Dialog title="Bravo, sei pronto!" onDismiss={onExit}>
          <Giorgio variant="scene" className="mt-3 h-36 rounded-xl low:h-24 short:hidden" />
          <p className="mt-3 text-sm">
            Con 2 l’avversario ha perso il disco: turnover, ora attacchi tu. Vince chi arriva per primo ai punti scelti.
          </p>
          <ul className="mt-3 space-y-2 text-left text-sm leading-snug">
            <li>
              <strong className="text-amber-300">Dado 1:</strong> Handblock, il lancio è bloccato
              subito.
            </li>
            <li>
              <strong className="text-amber-300">Sideline Trap:</strong> sei intrappolato, puoi
              giocare solo carte Break.
            </li>
            <li>
              <strong className="text-amber-300">Break completato:</strong> il lancio dopo è un Free
              Throw, quasi impossibile da fermare.
            </li>
          </ul>
          <div className="mt-4 space-y-1">
            <button type="button" onClick={onPlayCpu} className={PRIMARY}>
              Gioca contro la CPU
            </button>
            <button type="button" onClick={onExit} className={SECONDARY}>
              Torna al menu
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
};
