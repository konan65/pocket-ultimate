import React, { useRef, useState } from 'react';
import { getLang, setLang, tr } from '../i18n';
import { ArrowLeft, ArrowRight, BookOpen, History, Languages, LogOut, Volume2, VolumeX, X } from 'lucide-react';
import { fromRelZone, getTargetRelZone, toRelZone } from '../engine/engine';
import type { RollReveal } from '../diceReveal';
import type { PlayerAction, PublicPlayerView } from '../engine/types';
import { useMediaQuery } from '../useMediaQuery';
import { soundEffects } from '../utils/sound';
import { ActionBar } from './ActionBar';
import { ClashPanel } from './ClashPanel';
import { DiceSpot } from './DiceSpot';
import { Dialog } from './Dialog';
import { FieldBoard } from './FieldBoard';
import { getPlayAction, type SelectedCard, type TeamPair } from './gameText';
import { HandDock, type HandTab } from './HandDock';
import { MomentBanner } from './MomentBanner';
import type { SeriesInfo } from '../network/series';
import { Scoreboard } from './Scoreboard';
import { ThrowPreview } from './ThrowPreview';

/** Two taps on the same card within this time play it. */
const DOUBLE_TAP_MS = 350;

/** Tutorial mode: a message in place of the last event, and what to touch next. */
export interface TableGuide {
  message: React.ReactNode;
  highlightUid: string | null;
  highlightHint: string;
  highlightAction: boolean;
  onSelect: (uid: string) => void;
  onSkip: () => void;
}

interface GameTableProps {
  view: PublicPlayerView;
  teams: TeamPair;
  /** The die is tumbling: nothing can be played until it stops */
  rolling?: RollReveal | null;
  /** The table is hidden by something else for now */
  covered?: boolean;
  offline: boolean;
  error: string | null;
  muted: boolean;
  onAction: (action: PlayerAction) => void;
  onRematch: () => void;
  onBackToLobby: () => void;
  onDismissError: () => void;
  onToggleMute: () => void;
  onOpenDiscards: () => void;
  onOpenLog: () => void;
  onOpenRules: () => void;
  onLeave: () => void;
  guide?: TableGuide;
  series?: SeriesInfo | null;
}

/** The whole match on one screen: score, field, table, action and hand never scroll away. */
export const GameTable: React.FC<GameTableProps> = ({
  view,
  teams,
  rolling = null,
  covered = false,
  offline,
  error,
  muted,
  onAction,
  onRematch,
  onBackToLobby,
  onDismissError,
  onToggleMute,
  onOpenDiscards,
  onOpenLog,
  onOpenRules,
  onLeave,
  guide,
  series = null,
}) => {
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [manualTab, setManualTab] = useState<HandTab | null>(null);
  const [hoveredUid, setHoveredUid] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  // Every new step of the match brings back the hand that matters and clears the selection
  const step = `${view.phase}|${view.myIndex}|${view.log[0]?.id ?? 0}`;
  const [prevStep, setPrevStep] = useState(step);
  if (step !== prevStep) {
    setPrevStep(step);
    setSelectedUid(null);
    setHoveredUid(null);
    setManualTab(null);
  }

  const me = view.myIndex;
  const tab: HandTab = manualTab ?? (view.attacker === me ? 'offense' : 'defense');

  const findCard = (uid: string | null): SelectedCard | null => {
    const offense = view.myHand.offense.find((c) => c.uid === uid);
    if (offense) return { deck: 'offense', card: offense };
    const defense = view.myHand.defense.find((c) => c.uid === uid);
    return defense ? { deck: 'defense', card: defense } : null;
  };
  const selected = findCard(selectedUid);
  // With a mouse, pointing at a card is enough to read it. Large screens only: there the text
  // has its own panel, elsewhere it would push the cards away from the pointer
  const hasSidePanel = useMediaQuery('(min-width: 1024px) and (min-height: 501px)');
  const shown = selected ?? (hasSidePanel ? findCard(hoveredUid) : null);

  const throwOnTable =
    view.pendingOffenseCard ??
    (view.phase === 'OFFENSE_PLAY' && view.attacker === me && shown?.deck === 'offense'
      ? shown.card
      : undefined);
  const targetZone = throwOnTable
    ? fromRelZone(
        getTargetRelZone(throwOnTable.typeId, toRelZone(view.discZone, view.attacker)),
        view.attacker,
      )
    : null;

  const play = (target: SelectedCard): boolean => {
    const action = getPlayAction(view, target);
    if (!action) return false;
    soundEffects.cardPlay();
    onAction(action);
    return true;
  };

  // Timed by hand: phones don't fire dblclick reliably
  const lastTap = useRef({ uid: '', time: 0 });
  const handleCardTap = (target: SelectedCard) => {
    const { uid } = target.card;
    const now = Date.now();
    const isDoubleTap = lastTap.current.uid === uid && now - lastTap.current.time < DOUBLE_TAP_MS;
    lastTap.current = { uid: isDoubleTap ? '' : uid, time: now };
    if (isDoubleTap) {
      // A card that can't be played stays open, to read why
      if (!play(target)) setSelectedUid(uid);
      return;
    }
    setSelectedUid(selectedUid === uid ? null : uid);
    guide?.onSelect(uid);
  };

  const attackerName = view.attacker === me ? tr('Attacchi tu', 'You’re on offense') : tr(`Attacca ${teams[view.attacker].name}`, `${teams[view.attacker].name} on offense`);
  const Arrow = view.attacker === 0 ? ArrowRight : ArrowLeft;

  const menuItems = [
    { label: tr('Regolamento', 'Rules'), Icon: BookOpen, onClick: onOpenRules },
    { label: tr('Cronologia', 'Match log'), Icon: History, onClick: onOpenLog },
    {
      label: muted ? tr('Attiva i suoni', 'Sound on') : tr('Disattiva i suoni', 'Sound off'),
      Icon: muted ? VolumeX : Volume2,
      onClick: onToggleMute,
    },
    {
      label: getLang() === 'it' ? 'English' : 'Italiano',
      Icon: Languages,
      onClick: () => setLang(getLang() === 'it' ? 'en' : 'it'),
    },
    { label: tr('Esci dalla partita', 'Leave match'), Icon: LogOut, onClick: onLeave },
  ];

  return (
    <div className="game-screen mx-auto flex max-w-3xl flex-col gap-2 overflow-x-hidden overflow-y-auto low:gap-1 short:max-w-none short:gap-1 desk:max-w-[90rem] desk:gap-3">
      <Scoreboard
        view={view}
        teams={teams}
        offline={offline}
        onOpenDiscards={onOpenDiscards}
        onOpenMenu={() => setMenuOpen(true)}
        actions={menuItems}
        onSkip={guide?.onSkip}
        series={series}
      />

      {error && (
        <div
          role="alert"
          className="flex shrink-0 items-center justify-between gap-2 rounded-lg bg-rose-500/20 pl-3 text-sm text-rose-100"
        >
          {error}
          <button type="button" onClick={onDismissError} aria-label={tr('Chiudi avviso', 'Close notice')} className="p-3">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col gap-2 low:gap-1 short:flex-row short:gap-4 desk:grid desk:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] desk:grid-rows-[minmax(0,1fr)_auto] desk:gap-x-6 desk:gap-y-3">
        <div className="flex flex-1 flex-col justify-between gap-2 low:gap-1 short:min-w-0 short:basis-1/2 desk:contents">
          <section aria-label={tr('Campo', 'Field')} className="flex max-h-[calc(100vw/2.2+1.5rem)] min-h-28 flex-1 flex-col gap-1 low:min-h-24 short:max-h-none short:min-h-24 desk:max-h-none">
            <div className="flex h-5 shrink-0 items-center justify-between gap-2 text-xs desk:h-6 desk:text-sm">
              <span className="flex min-w-0 items-center gap-1 font-bold text-emerald-200">
                <Arrow className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{attackerName}</span>
              </span>
              {view.trapped ? (
                <span className="shrink-0 rounded-full bg-rose-500/30 px-2 py-0.5 font-bold text-rose-100">
                  {tr('Sideline Trap: solo Buco', 'Sideline Trap: Break only')}
                </span>
              ) : view.freeThrowActive || view.isFreeThrowClash ? (
                <span className="shrink-0 rounded-full bg-amber-500/30 px-2 py-0.5 font-bold text-amber-100">
                  {tr('Free Throw attivo', 'Free Throw active')}
                </span>
              ) : (
                <span className="shrink-0 text-slate-300">
                  {tr(
                    `Avversario: ${view.opponentOffenseCount} att · ${view.opponentDefenseCount} dif`,
                    `Opponent: ${view.opponentOffenseCount} off · ${view.opponentDefenseCount} def`,
                  )}
                </span>
              )}
            </div>
            <div className="relative flex min-h-0 flex-1 flex-col">
              <FieldBoard
                fluid
                discZone={view.discZone}
                pulling={view.phase === 'PULL_ROLL'}
                attacker={view.attacker}
                trapped={view.trapped}
                freeThrowActive={view.freeThrowActive}
                teams={teams}
                targetZone={targetZone}
              />
              {throwOnTable && <ThrowPreview view={view} throwId={throwOnTable.typeId} throwUid={throwOnTable.uid} />}
              {/* Choosing a throw: its preview matters more than what has just happened */}
              {!(selected && throwOnTable) && (
                <MomentBanner view={view} teams={teams} covered={covered} />
              )}
            </div>
          </section>
          <ClashPanel view={view} teams={teams} rolling={rolling} message={guide?.message} />
        </div>

        <div className="flex shrink-0 flex-col gap-1.5 low:gap-1 short:min-w-0 short:shrink short:basis-1/2 short:justify-end desk:contents">
          <ActionBar
            // Fresh buttons at every step: a pending dice roll can't leak into the next one
            key={step}
            view={view}
            teams={teams}
            rolling={rolling !== null}
            highlight={guide?.highlightAction}
            selected={selected}
            shown={shown}
            onPlaySelected={
              selected && getPlayAction(view, selected) ? () => play(selected) : null
            }
            onAction={onAction}
            onRematch={onRematch}
            series={series}
            onLeave={onBackToLobby}
          />
          <HandDock
            view={view}
            team={teams[me]}
            tab={tab}
            onTabChange={(next) => {
              setManualTab(next);
              setSelectedUid(null);
            }}
            selectedUid={selectedUid}
            highlightUid={guide?.highlightUid}
            highlightHint={guide?.highlightHint}
            onSelect={handleCardTap}
            onHover={setHoveredUid}
          />
        </div>
      </div>

      <p className="hidden shrink-0 text-center text-[11px] text-slate-400 desk:block">
        {tr('© Palladino Production — Tutti i diritti riservati', '© Palladino Production — All rights reserved')}
      </p>

      <DiceSpot
        view={view}
        teams={teams}
        rolling={rolling}
        hidden={covered || offline || menuOpen}
        urge={guide?.highlightAction}
        onAction={onAction}
      />

      {menuOpen && (
        <Dialog title="Pocket Ultimate" onDismiss={() => setMenuOpen(false)}>
          <div className="mt-3 divide-y divide-slate-800">
            {menuItems.map(({ label, Icon, onClick }) => (
              <button
                key={label}
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onClick();
                }}
                className="flex h-12 w-full items-center gap-3 px-2 text-base font-semibold text-slate-100"
              >
                <Icon className="h-5 w-5 text-amber-300" />
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setMenuOpen(false)}
            className="mt-3 h-12 w-full rounded-xl bg-amber-400 font-extrabold text-slate-950"
          >
            {tr('Torna al gioco', 'Back to the game')}
          </button>
          <p className="mt-3 text-[11px] text-slate-400">
            {tr('© Palladino Production — Tutti i diritti riservati', '© Palladino Production — All rights reserved')}
          </p>
        </Dialog>
      )}
    </div>
  );
};
