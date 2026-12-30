import React, { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, History, LogOut, Volume2, VolumeX, X } from 'lucide-react';
import { fromRelZone, getTargetRelZone, toRelZone } from '../engine/engine';
import type { PlayerAction, PublicPlayerView } from '../engine/types';
import { soundEffects } from '../utils/sound';
import { ActionBar } from './ActionBar';
import { ClashPanel } from './ClashPanel';
import { Dialog } from './Dialog';
import { FieldBoard } from './FieldBoard';
import { getPlayAction, type SelectedCard, type TeamPair } from './gameText';
import { HandDock, type HandTab } from './HandDock';
import { MobileScoreboard } from './MobileScoreboard';

/** Two taps on the same card within this time play it. */
const DOUBLE_TAP_MS = 350;

/** Tutorial mode: a message in place of the last event, and what to touch next. */
export interface TableGuide {
  message: React.ReactNode;
  highlightUid: string | null;
  highlightAction: boolean;
  onSelect: (uid: string) => void;
  onSkip: () => void;
}

interface MobileTableProps {
  view: PublicPlayerView;
  teams: TeamPair;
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
}

/** The whole match on one screen: score, field, table, action and hand never scroll away. */
export const MobileTable: React.FC<MobileTableProps> = ({
  view,
  teams,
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
}) => {
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [manualTab, setManualTab] = useState<HandTab | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  // Every new step of the match brings back the hand that matters and clears the selection
  const step = `${view.phase}|${view.myIndex}|${view.log[0]?.id ?? 0}`;
  const [prevStep, setPrevStep] = useState(step);
  if (step !== prevStep) {
    setPrevStep(step);
    setSelectedUid(null);
    setManualTab(null);
  }

  const me = view.myIndex;
  const tab: HandTab = manualTab ?? (view.attacker === me ? 'offense' : 'defense');

  const offenseCard = view.myHand.offense.find((c) => c.uid === selectedUid);
  const defenseCard = view.myHand.defense.find((c) => c.uid === selectedUid);
  const selected: SelectedCard | null = offenseCard
    ? { deck: 'offense', card: offenseCard }
    : defenseCard
      ? { deck: 'defense', card: defenseCard }
      : null;

  const throwOnTable =
    view.pendingOffenseCard ??
    (view.phase === 'OFFENSE_PLAY' && view.attacker === me ? offenseCard : undefined);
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

  const attackerName = view.attacker === me ? 'Attacchi tu' : `Attacca ${teams[view.attacker].name}`;
  const Arrow = view.attacker === 0 ? ArrowRight : ArrowLeft;

  const menuItems = [
    { label: 'Regolamento', Icon: BookOpen, onClick: onOpenRules },
    { label: 'Cronologia', Icon: History, onClick: onOpenLog },
    {
      label: muted ? 'Attiva i suoni' : 'Disattiva i suoni',
      Icon: muted ? VolumeX : Volume2,
      onClick: onToggleMute,
    },
    { label: 'Esci dalla partita', Icon: LogOut, onClick: onLeave },
  ];

  return (
    <div className="game-screen mx-auto flex max-w-3xl flex-col gap-2 overflow-x-hidden overflow-y-auto low:gap-1 short:max-w-none short:gap-1">
      <MobileScoreboard
        view={view}
        teams={teams}
        offline={offline}
        onOpenDiscards={onOpenDiscards}
        onOpenMenu={() => setMenuOpen(true)}
        onSkip={guide?.onSkip}
      />

      {error && (
        <div
          role="alert"
          className="flex shrink-0 items-center justify-between gap-2 rounded-lg bg-rose-500/20 pl-3 text-sm text-rose-100"
        >
          {error}
          <button type="button" onClick={onDismissError} aria-label="Chiudi avviso" className="p-3">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col gap-2 low:gap-1 short:flex-row short:gap-4">
        <div className="flex flex-1 flex-col justify-between gap-2 low:gap-1 short:min-w-0 short:basis-1/2">
          <section aria-label="Campo" className="flex max-h-[calc(100vw/2.2+1.5rem)] min-h-28 flex-1 flex-col gap-1 low:min-h-24 short:max-h-none short:min-h-24">
            <div className="flex h-5 shrink-0 items-center justify-between gap-2 text-xs">
              <span className="flex min-w-0 items-center gap-1 font-bold text-emerald-200">
                <Arrow className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{attackerName}</span>
              </span>
              {view.trapped ? (
                <span className="shrink-0 rounded-full bg-rose-500/30 px-2 py-0.5 font-bold text-rose-100">
                  Sideline Trap: solo Break
                </span>
              ) : view.freeThrowActive || view.isFreeThrowClash ? (
                <span className="shrink-0 rounded-full bg-amber-500/30 px-2 py-0.5 font-bold text-amber-100">
                  Free Throw attivo
                </span>
              ) : (
                <span className="shrink-0 text-slate-300">
                  Avversario: {view.opponentOffenseCount} att · {view.opponentDefenseCount} dif
                </span>
              )}
            </div>
            <FieldBoard
              fluid
              discZone={view.discZone}
              prevDiscZone={view.prevDiscZone}
              attacker={view.attacker}
              trapped={view.trapped}
              freeThrowActive={view.freeThrowActive}
              teams={teams}
              targetZone={targetZone}
            />
          </section>
          <ClashPanel view={view} teams={teams} message={guide?.message} />
        </div>

        <div className="flex shrink-0 flex-col gap-1.5 low:gap-1 short:min-w-0 short:shrink short:basis-1/2 short:justify-end">
          <ActionBar
            // Fresh buttons at every step: a pending dice roll can't leak into the next one
            key={step}
            view={view}
            teams={teams}
            highlight={guide?.highlightAction}
            selected={selected}
            onPlaySelected={
              selected && getPlayAction(view, selected) ? () => play(selected) : null
            }
            onAction={onAction}
            onRematch={onRematch}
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
            onSelect={handleCardTap}
          />
        </div>
      </div>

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
            Torna al gioco
          </button>
          <p className="mt-3 text-[11px] text-slate-400">
            © Palladino Production — Tutti i diritti riservati
          </p>
        </Dialog>
      )}
    </div>
  );
};
