import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { BookOpen, History, Languages, LayoutPanelTop, LogOut, Menu, Trophy, Volume2, VolumeX, X } from 'lucide-react';
import { CardArt } from '../components/CardArt';
import { DiceSpot } from '../components/DiceSpot';
import { Dialog } from '../components/Dialog';
import type { TableGuide } from '../components/GameTable';
import { describeCard, describePlay, describeThrow, getPlayAction, withTeamNames, type SelectedCard, type TeamPair } from '../components/gameText';
import { MomentBanner } from '../components/MomentBanner';
import { PullSixDialog } from '../components/PullSixDialog';
import { PULL_FLIGHT_MS, type RollReveal } from '../diceReveal';
import { getCardName, isSapuc } from '../engine/cards';
import { fromRelZone, getActingPlayer, getTargetRelZone, isDefenseCardPlayable, isOffenseCardPlayable, toRelZone } from '../engine/engine';
import type { PlayerAction, PlayerIndex, PublicPlayerView } from '../engine/types';
import { getLang, pick, setLang, tr } from '../i18n';
import type { TeamConfig } from '../teams';
import { soundEffects } from '../utils/sound';
import { CardFace } from './CardFace';
import { DrawFlights, useDraws } from './draws';
import { TableField } from './TableField';
import type { SeriesInfo } from '../network/series';
import type { GoalApproach } from '../diceReveal';
import './tabletop.css';

const DOUBLE_TAP_MS = 350;
/** After a throw is cancelled or returned, the cards stay a moment (mine greyed) before the places empty */
const CLASH_HOLD_MS = 1150;
type Hand = 'offense' | 'defense';

interface TabletopTableProps {
  view: PublicPlayerView;
  teams: TeamPair;
  rolling: RollReveal | null;
  covered: boolean;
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
  /** The previous look, for this visit only */
  onUseClassic: () => void;
  /** Tutorial: who explains, and what to touch next */
  guide?: TableGuide;
  /** Al meglio delle 3: partita in corso e vittorie */
  series?: SeriesInfo | null;
  /** Goal just scored: the table still shows the throw while the disc goes into the end zone */
  approach?: GoalApproach;
}

const BUTTON = 'rounded-[calc(12*var(--u))] px-[calc(16*var(--u))] py-[calc(9*var(--u))] text-[max(14px,calc(18*var(--u)))] leading-none transition active:scale-95';

/** The match seen from my side of a table, my opponent in front of me. */
export const TabletopTable: React.FC<TabletopTableProps> = ({
  view,
  teams,
  rolling,
  covered,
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
  onUseClassic,
  guide,
  series = null,
  approach = null,
}) => {
  const me = view.myIndex;
  const rival: PlayerIndex = me === 0 ? 1 : 0;
  const attacking = view.attacker === me;
  const acting = getActingPlayer(view);

  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [manualHand, setManualHand] = useState<Hand | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [zoomed, setZoomed] = useState<{ item: SelectedCard; team: TeamConfig } | null>(null);
  const step = `${view.phase}|${me}|${view.log[0]?.id ?? 0}`;
  const [prevStep, setPrevStep] = useState(step);
  if (step !== prevStep) {
    setPrevStep(step);
    setSelectedUid(null);
    setManualHand(null);
  }

  const choosingPull = view.phase === 'PULL_6_CHOICE' && acting === me && !rolling;
  const [pullOpen, setPullOpen] = useState(false);
  useEffect(() => {
    if (!choosingPull) return;
    const timer = window.setTimeout(() => setPullOpen(true), PULL_FLIGHT_MS + 200);
    return () => {
      window.clearTimeout(timer);
      setPullOpen(false);
    };
  }, [choosingPull]);

  const hand: Hand = manualHand ?? (attacking ? 'offense' : 'defense');
  const root = useRef<HTMLDivElement>(null);
  const draws = useDraws(view, covered || !!rolling || !!approach || pullOpen || view.phase === 'GAME_OVER', hand, root);
  // The card drawn with two left is not in my hand until the action is resolved
  const cards: SelectedCard[] = (
    hand === 'offense'
      ? view.myHand.offense.map((card): SelectedCard => ({ deck: 'offense', card }))
      : view.myHand.defense.map((card): SelectedCard => ({ deck: 'defense', card }))
  ).filter((item) => !draws.hidden.has(item.card.uid));
  // While the disc goes into the end zone nothing must cover it
  const selected = approach ? null : (cards.find((item) => item.card.uid === selectedUid) ?? null);

  const play = (item: SelectedCard): boolean => {
    const action = rolling || approach || holding ? null : getPlayAction(view, item);
    if (!action) return false;
    soundEffects.cardPlay();
    onAction(action);
    return true;
  };
  const lastTap = useRef({ uid: '', time: 0 });
  const tapCard = (item: SelectedCard) => {
    const { uid } = item.card;
    const now = Date.now();
    const double = lastTap.current.uid === uid && now - lastTap.current.time < DOUBLE_TAP_MS;
    lastTap.current = { uid: double ? '' : uid, time: now };
    if (double) {
      if (!play(item)) setSelectedUid(uid);
      return;
    }
    setSelectedUid(selectedUid === uid ? null : uid);
    guide?.onSelect(uid);
  };

  // Cards already resolved stay on the table until the next throw, each on its owner's side
  const pending = view.pendingOffenseCard;
  // My turn to attack: the empty places are the sign that a card is due
  const myAttack = view.phase === 'OFFENSE_PLAY' && acting === me;
  const newPoint = view.phase.startsWith('PULL');
  const clashId = view.lastClash ? `${view.lastClash.offenseUid ?? ''}|${view.lastClash.defenseUid ?? ''}` : null;
  const [heldClash, setHeldClash] = useState<string | null>(null);
  const [doneClash, setDoneClash] = useState<string | null>(null);
  if (myAttack && clashId && heldClash !== clashId && doneClash !== clashId) setHeldClash(clashId);
  const holding = myAttack && !!clashId && heldClash === clashId && doneClash !== clashId;
  useEffect(() => {
    if (!holding) return;
    const timer = window.setTimeout(() => setDoneClash(clashId), CLASH_HOLD_MS);
    return () => window.clearTimeout(timer);
  }, [holding, clashId]);
  const resolved = pending || (myAttack && !holding) || newPoint ? null : view.lastClash;
  const thrower = resolved?.attacker ?? view.attacker;
  const offenseCard: SelectedCard | null = pending
    ? { deck: 'offense', card: pending }
    : resolved
      ? { deck: 'offense', card: { uid: resolved.offenseUid ?? '', typeId: resolved.offenseCard } }
      : null;
  const defenseCard: SelectedCard | null = pending
    ? view.pendingDefenseCard && { deck: 'defense', card: view.pendingDefenseCard }
    : resolved?.defenseCard
      ? { deck: 'defense', card: { uid: resolved.defenseUid ?? '', typeId: resolved.defenseCard } }
      : null;
  const stopped = resolved?.outcome === 'turnover' || resolved?.outcome === 'cancelled';

  const aimed =
    pending ?? (view.phase === 'OFFENSE_PLAY' && attacking && selected?.deck === 'offense' ? selected.card : null);
  const target = aimed
    ? fromRelZone(getTargetRelZone(aimed.typeId, toRelZone(view.discZone, view.attacker)), view.attacker)
    : null;

  const over = view.phase === 'GAME_OVER' && view.winner !== null;
  const last = view.lastResolution;
  const threat = pending && view.phase === 'DEFENSE_PLAY' ? describeThrow(view, pending.typeId, pending.uid) : null;
  const headline = threat ? threat.title : last ? withTeamNames(last.title, teams) : null;
  let prompt: string;
  if (approach) prompt = tr('Il disco entra in meta...', 'The disc goes into the end zone...');
  else if (rolling) prompt = tr('Il dado rotola...', 'Rolling...');
  else if (acting !== me) prompt = acting === null ? '' : tr(`Tocca a ${teams[acting].name}`, `${teams[acting].name}’s turn`);
  else if (view.phase === 'OFFENSE_PLAY') {
    prompt = view.trapped ? tr('Sei in Trap: gioca un Buco', 'Trapped: play a Break') : tr('Attacca: scegli una carta', 'Attack: pick a card');
  } else if (view.phase === 'DEFENSE_PLAY') {
    prompt = view.isFreeThrowClash ? tr('Free Throw: Layout D, Travel o passa', 'Free Throw: Layout D, Travel or pass') : tr('Difendi: scegli una carta', 'Defend: pick a card');
  } else if (view.phase === 'PULL_6_CHOICE') prompt = tr('Pull perfetto!', 'Perfect pull!');
  else prompt = tr('Tocca a te: tira il dado', 'Your turn: roll the die');

  const allowed = (item: SelectedCard) =>
    item.deck === 'offense' ? isOffenseCardPlayable(item.card.typeId, view.trapped) : isDefenseCardPlayable(item.card.typeId, view.isFreeThrowClash);
  const myTurnToPlay =
    acting === me && ((view.phase === 'OFFENSE_PLAY' && hand === 'offense') || (view.phase === 'DEFENSE_PLAY' && hand === 'defense'));
  const myThrow = selected?.deck === 'offense' && myTurnToPlay ? describeThrow(view, selected.card.typeId, selected.card.uid) : null;
  const canPlay = selected !== null && !rolling && !approach && !holding && getPlayAction(view, selected) !== null;

  const rivalCards = attacking ? view.opponentDefenseCount : view.opponentOffenseCount;
  const menu = [
    { label: tr('Regolamento', 'Rules'), Icon: BookOpen, onClick: onOpenRules },
    { label: tr('Cronologia', 'Match log'), Icon: History, onClick: onOpenLog },
    { label: muted ? tr('Attiva i suoni', 'Sound on') : tr('Disattiva i suoni', 'Sound off'), Icon: muted ? VolumeX : Volume2, onClick: onToggleMute },
    { label: getLang() === 'it' ? 'English' : 'Italiano', Icon: Languages, onClick: () => setLang(getLang() === 'it' ? 'en' : 'it') },
    { label: tr('Usa la grafica classica', 'Use the classic look'), Icon: LayoutPanelTop, onClick: onUseClassic },
    { label: tr('Esci dalla partita', 'Leave match'), Icon: LogOut, onClick: onLeave },
  ];

  const slot = (side: 'rival' | 'mine') => {
    const owner = side === 'mine' ? me : rival;
    const deck: Hand = owner === (offenseCard ? thrower : view.attacker) ? 'offense' : 'defense';
    const item = deck === 'offense' ? offenseCard : defenseCard;
    const beaten = item && deck === 'offense' && stopped;
    return (
      <div className="absolute left-1/2 z-[4] aspect-[0.68] h-[35%] -translate-x-1/2" style={{ top: side === 'rival' ? '4.5%' : '51.5%' }}>
        {item ? (
          <motion.button
            type="button"
            key={item.card.uid}
            initial={{ y: side === 'mine' ? 120 : -120, opacity: 0, scale: 0.8 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            transition={{ type: 'spring', stiffness: 220, damping: 22 }}
            onClick={() => setZoomed({ item, team: teams[owner] })}
            aria-label={tr(`Ingrandisci ${getCardName(item.card.typeId, item.card.uid)}`, `Enlarge ${getCardName(item.card.typeId, item.card.uid)}`)}
            className={`tabletop-card h-full w-full ${isSapuc(item.card.uid) ? 'sapuc-frame' : ''} ${beaten ? 'brightness-60 grayscale' : ''}`}
          >
            <CardFace view={view} item={item} team={teams[owner]} showLabel={false} />
          </motion.button>
        ) : (
          <div
            className={`grid h-full w-full place-items-center rounded-[calc(11*var(--u))] border-[calc(3*var(--u))] text-center text-[max(11px,calc(15*var(--u)))] leading-tight ${
              myAttack && side === 'mine' ? 'animate-pulse border-dashed border-[#ffc53d] bg-[#ffc53d]/20 text-[#ffc53d]' : 'border-white/70 bg-white/15 text-white'
            }`}
          >
            {deck === 'offense' ? tr('Carta attacco', 'Offense card') : tr('Carta difesa', 'Defense card')}
          </div>
        )}
      </div>
    );
  };

  const pile = (deck: Hand, top: string) => {
    const count = deck === 'offense' ? view.offenseDeckCount : view.defenseDeckCount;
    const name = deck === 'offense' ? tr('Attacco', 'Offense') : tr('Difesa', 'Defense');
    return (
      <button
        type="button"
        onClick={onOpenDiscards}
        data-pile={deck}
        aria-label={tr(`Mazzo ${name}: ${count} carte. Vedi le carte giocate`, `${name} deck: ${count} cards. See the cards played`)}
        className="absolute right-[1.5%] z-[3] h-[calc(68*var(--u))] w-[calc(50*var(--u))]"
        style={{ top }}
      >
        <span className="absolute inset-0 translate-x-[calc(5*var(--u))] translate-y-[calc(5*var(--u))] rounded-[calc(7*var(--u))] bg-[#cdbff0] shadow-lg" />
        <span className="absolute inset-0 translate-x-[calc(2.5*var(--u))] translate-y-[calc(2.5*var(--u))] rounded-[calc(7*var(--u))] bg-white" />
        <span className="tabletop-back absolute inset-0" />
        <span className="absolute -bottom-[calc(9*var(--u))] left-1/2 -translate-x-1/2 rounded-full bg-[#2c2140] px-[calc(7*var(--u))] text-[max(10px,calc(12*var(--u)))] whitespace-nowrap text-white">
          {name} {count}
        </span>
      </button>
    );
  };

  const score = (idx: PlayerIndex) => (
    <>
      <Logo team={teams[idx]} />
      <span className="text-[calc(36*var(--u))] leading-none tabular-nums" aria-label={`${teams[idx].name}: ${view.scores[idx]}`}>
        {view.scores[idx]}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[max(11px,calc(13*var(--u)))] leading-tight">{teams[idx].name}</span>
        {view.scoreLimit <= 7 ? (
          <span className="mt-[calc(3*var(--u))] flex gap-[calc(3.5*var(--u))]" aria-hidden>
            {Array.from({ length: view.scoreLimit }, (_, i) => (
              <i key={i} className={`h-[calc(8*var(--u))] w-[calc(8*var(--u))] rounded-full ${i < view.scores[idx] ? 'bg-[#ffc53d]' : 'bg-[#e1dcec]'}`} />
            ))}
          </span>
        ) : (
          <span className="block text-[max(10px,calc(12*var(--u)))] text-pu-mut">{tr('si vince a', 'first to')} {view.scoreLimit}</span>
        )}
      </span>
    </>
  );

  return (
    <div className="tabletop" data-tabletop ref={root}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="tabletop-bg" aria-hidden>
        <defs>
          <linearGradient id="tt-bg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#e3dbf8" />
            <stop offset="1" stopColor="#f3f0fb" />
          </linearGradient>
        </defs>
        <rect width="100" height="100" fill="url(#tt-bg)" />
        <circle cx="12" cy="20" r="26" fill="#d6cbf4" opacity=".7" />
        <circle cx="92" cy="44" r="30" fill="#f7f4fe" opacity=".9" />
        <circle cx="70" cy="8" r="14" fill="#c9bbf0" opacity=".6" />
        <path d="M0 79 Q50 70 100 79 V100 H0 Z" fill="#8a5cf2" />
        <path d="M0 86 Q50 77 100 86 V100 H0 Z" fill="#6b35dc" />
      </svg>

      <div className={`tabletop-column ${guide ? 'tabletop-guided' : ''}`}>
        {guide && (
          <div aria-live="polite" className="z-[9] mx-[calc(8*var(--u))] mb-[calc(8*var(--u))] min-h-20 shrink-0 overflow-hidden rounded-[calc(14*var(--u))] bg-amber-300 px-3 py-1.5 text-[max(15px,calc(17*var(--u)))] leading-[1.12] shadow-lg">
            {guide.message}
          </div>
        )}
        {/* The cards in my opponent's hand */}
        {!guide && <div
          role="img"
          aria-label={tr(`${teams[rival].name} ha ${rivalCards} carte`, `${teams[rival].name} has ${rivalCards} cards`)}
          className="absolute top-[calc(env(safe-area-inset-top)+10*var(--u))] left-[37%] h-[calc(88*var(--u))]"
        >
          {Array.from({ length: rivalCards }, (_, i) => {
            const at = i - (rivalCards - 1) / 2;
            return (
              <span
                key={i}
                className="tabletop-back absolute h-[calc(85*var(--u))] w-[calc(61*var(--u))] transition-transform"
                style={{ transform: `translateX(calc(${at * 26 - 30} * var(--u))) translateY(calc(${-Math.abs(at) * 1.5} * var(--u))) rotate(${-at * 6.5}deg)` }}
              />
            );
          })}
        </div>}

        <div className="relative min-h-0 flex-1 px-[calc(9*var(--u))]">
          <div className="relative h-full">
            <TableField view={approach === 'fly' ? { ...view, discZone: fromRelZone(3, view.attacker), trapped: false, freeThrowActive: false, isFreeThrowClash: false } : view} teams={teams} target={approach ? null : target} />
            {slot('rival')}
            {slot('mine')}
            {pile('offense', '11%')}
            {pile('defense', '66%')}
            {view.lastRollEvent && !rolling && <FlatDie value={view.lastRollEvent.value} />}
            <div className="tabletop-moment pointer-events-none absolute -inset-x-[1.5%] top-[31%] z-20 h-[29%] drop-shadow-2xl">
              {/* Choosing a card matters more than what has just happened */}
              {!selected && <MomentBanner view={view} teams={teams} covered={covered} />}
            </div>

            {!over && (
              <section aria-label={tr('Azioni', 'Actions')} aria-live="polite" className="absolute inset-x-0 top-[45.5%] z-[8] flex -translate-y-1/2 flex-col items-center gap-[calc(5*var(--u))]">
                <div className="max-w-[70%] rounded-[calc(18*var(--u))] bg-white px-[calc(15*var(--u))] py-[calc(6*var(--u))] text-center leading-tight shadow-lg">
                  {headline && <p className="text-[max(11px,calc(13*var(--u)))] text-[#6b35dc]">{headline}</p>}
                  {threat && <p className="text-[max(11px,calc(12.5*var(--u)))] text-slate-600">{threat.needs}</p>}
                  {prompt && <p className="text-[max(13px,calc(17*var(--u)))]">{prompt}</p>}
                </div>
                {acting === me && view.phase === 'DEFENSE_PLAY' && view.isFreeThrowClash && !rolling && !approach && (
                  <button type="button" className={`${BUTTON} bg-[#ffc53d] shadow-lg`} onClick={() => onAction({ type: 'PASS_FREE_THROW', player: me })}>
                    {tr('Passa', 'Pass')}
                  </button>
                )}
                {choosingPull && !pullOpen && (
                  <button type="button" className={`${BUTTON} bg-[#ffc53d] shadow-lg`} onClick={() => setPullOpen(true)}>
                    {tr('Scegli: Trap o Ricezione', 'Choose: Trap or Catch test')}
                  </button>
                )}
              </section>
            )}

            {over && (
              <section aria-live="polite" className="absolute inset-x-[6%] top-1/2 z-[21] -translate-y-1/2 rounded-[calc(18*var(--u))] bg-white p-[calc(18*var(--u))] text-center shadow-2xl">
                <Trophy className="mx-auto h-[calc(44*var(--u))] w-[calc(44*var(--u))] text-amber-500" />
                <h2 className="text-[calc(25*var(--u))] leading-tight">
                  {series?.winner != null
                    ? tr(`${teams[series.winner].name} vince la serie!`, `${teams[series.winner].name} wins the series!`)
                    : series
                      ? tr(`${teams[view.winner!].name} vince la partita ${series.game - 1}`, `${teams[view.winner!].name} wins match ${series.game - 1}`)
                      : tr(`${teams[view.winner!].name} vince la partita!`, `${teams[view.winner!].name} wins the match!`)}
                </h2>
                <p className="text-[calc(30*var(--u))]">{view.scores[me]} - {view.scores[rival]}</p>
                {series && (
                  <p className="text-[max(13px,calc(16*var(--u)))] text-pu-mut">
                    {tr('Serie', 'Series')} {series.wins[me]} - {series.wins[rival]}
                  </p>
                )}
                <div className="mt-[calc(10*var(--u))] flex justify-center gap-2">
                  <button type="button" className={`${BUTTON} bg-pu-tint`} onClick={onBackToLobby}>{tr('Torna alla lobby', 'Back to lobby')}</button>
                  <button type="button" className={`${BUTTON} bg-[#ffc53d]`} onClick={onRematch}>
                    {series && series.winner === null ? tr('Prossima partita', 'Next match') : tr('Rivincita', 'Rematch')}
                  </button>
                </div>
              </section>
            )}
          </div>
        </div>

        <section aria-label={tr('Le tue carte', 'Your cards')} className="absolute inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+53*var(--u))] z-10 h-[calc(160*var(--u))]">
          {cards.map((item, i) => {
            const { uid, typeId } = item.card;
            const at = i - (cards.length - 1) / 2;
            const isSelected = uid === selectedUid;
            const spread = Math.min(1, 4 / Math.max(1, cards.length - 1));
            const highlighted = uid === guide?.highlightUid;
            const dim = myTurnToPlay && !allowed(item);
            return (
              <button
                key={uid}
                type="button"
                data-hand-uid={uid}
                data-blocked={dim || undefined}
                aria-pressed={isSelected}
                aria-label={getCardName(typeId, uid)}
                onClick={() => tapCard(item)}
                className={`tabletop-card absolute top-[calc(6*var(--u))] left-1/2 h-[calc(150*var(--u))] w-[calc(98*var(--u))] transition-transform duration-150 ${isSapuc(uid) ? 'sapuc-frame' : ''} ${
                  isSelected ? 'outline-[calc(4*var(--u))] outline-[#ffc53d]' : ''
                } ${highlighted ? 'animate-pulse-ring' : ''
                }`}
                style={{
                  zIndex: isSelected ? 9 : highlighted ? 8 : i,
                  visibility: draws.arriving.has(uid) ? 'hidden' : undefined,
                  // Spread on the real width of the column, which grows with wide screens
                  transform: `translateX(calc(-50% + ${at * spread} * (var(--wide) - 114 * var(--u)) / 4)) translateY(calc(${isSelected ? -16 : Math.abs(at) ** 2 * 1.5} * var(--u))) rotate(${isSelected ? 0 : at * 4}deg)`,
                }}
              >
                <CardFace view={view} item={item} team={teams[me]} />
                {highlighted && (
                  <span className="absolute inset-x-[calc(4*var(--u))] top-[46%] rounded-full bg-[#ffc53d] py-[calc(3*var(--u))] text-center text-[max(12px,calc(15*var(--u)))] leading-none shadow-lg">
                    {guide?.highlightHint}
                  </span>
                )}
                {dim && !isSelected && <span className="absolute inset-0 bg-slate-500/60" />}
              </button>
            );
          })}
        </section>

        {selected && (
          <div role="status" className="absolute inset-x-[calc(8*var(--u))] bottom-[calc(env(safe-area-inset-bottom)+232*var(--u))] z-[22] rounded-[calc(16*var(--u))] bg-[#2c2140] p-[calc(12*var(--u))] text-center text-white shadow-2xl">
            {myThrow ? (
              <>
                <p className="text-[max(15px,calc(20*var(--u)))] leading-tight text-[#ffc53d]">{myThrow.title}</p>
                <p className="text-[max(13px,calc(16*var(--u)))] leading-tight">{myThrow.needs}</p>
                {myThrow.miss && <p className="text-[max(12px,calc(14*var(--u)))] leading-tight text-slate-300">{myThrow.miss}</p>}
                {!canPlay && <p className="text-[max(13px,calc(15*var(--u)))] leading-tight text-rose-300">{describePlay(view, selected)}</p>}
              </>
            ) : (
              <>
                <p className="text-[max(13px,calc(16*var(--u)))] leading-tight">{describeCard(selected)}</p>
                <p className="text-[max(13px,calc(16*var(--u)))] leading-tight text-[#ffc53d]">{describePlay(view, selected)}</p>
              </>
            )}
            {canPlay && (
              <button type="button" className={`${BUTTON} mt-[calc(8*var(--u))] w-full bg-[#ffc53d] text-[#2c2140] ${guide?.highlightAction ? 'animate-pulse-ring' : ''}`} onClick={() => play(selected)}>
                {tr('Gioca', 'Play')} {getCardName(selected.card.typeId, selected.card.uid)}
              </button>
            )}
          </div>
        )}

        {guide ? (
          <button
            type="button"
            onClick={guide.onSkip}
            className="tabletop-corner top-[calc(env(safe-area-inset-top)+7*var(--u))] left-[calc(8*var(--u))] h-[max(36px,calc(40*var(--u)))] rounded-full !bg-pu-plum !text-white px-[calc(18*var(--u))] text-[max(14px,calc(17*var(--u)))] shadow-lg"
          >
            {tr('Salta', 'Skip')}
          </button>
        ) : <button
          type="button"
          onClick={() => setMenuOpen(true)}
          aria-label="Menu"
          className="tabletop-corner top-[calc(env(safe-area-inset-top)+9*var(--u))] left-[calc(11*var(--u))] h-[calc(44*var(--u))] w-[calc(44*var(--u))] justify-center rounded-full !bg-pu-plum !text-white shadow-lg"
        >
          <Menu className="h-[58%] w-[58%]" strokeWidth={3} />
        </button>}
        <div className="tabletop-corner top-0 right-0 h-[calc(env(safe-area-inset-top)+49*var(--u))] max-w-[62%] flex-row-reverse gap-[calc(8*var(--u))] rounded-bl-[calc(14*var(--u))] pt-[env(safe-area-inset-top)] pr-[calc(10*var(--u))] pl-[calc(12*var(--u))]">
          {score(rival)}
        </div>
        {series && !over && (
          <div
            className="tabletop-corner top-[calc(env(safe-area-inset-top)+54*var(--u))] right-[calc(10*var(--u))] h-[calc(26*var(--u))] gap-[calc(6*var(--u))] rounded-full !bg-pu-plum !text-white px-[calc(12*var(--u))] text-[max(11px,calc(14*var(--u)))] whitespace-nowrap shadow-lg"
            aria-label={tr(`Partita ${series.game} di 3, serie ${series.wins[me]} a ${series.wins[rival]}`, `Match ${series.game} of 3, series ${series.wins[me]} to ${series.wins[rival]}`)}
          >
            <span>{tr('Partita', 'Match')} {series.game}/3</span>
            <span className="text-[#ffc53d]">{series.wins[me]}-{series.wins[rival]}</span>
          </div>
        )}
        <div className="tabletop-corner bottom-0 left-0 h-[calc(env(safe-area-inset-bottom)+49*var(--u))] max-w-[56%] gap-[calc(8*var(--u))] rounded-tr-[calc(14*var(--u))] pr-[calc(12*var(--u))] pb-[env(safe-area-inset-bottom)] pl-[calc(10*var(--u))]">
          {score(me)}
        </div>
        <div className="tabletop-corner right-0 bottom-0 h-[calc(env(safe-area-inset-bottom)+49*var(--u))] gap-[calc(2*var(--u))] rounded-tl-[calc(14*var(--u))] px-[calc(4*var(--u))] pb-[env(safe-area-inset-bottom)]">
          {(['offense', 'defense'] as const).map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={hand === id}
              onClick={() => {
                setManualHand(id);
                setSelectedUid(null);
              }}
              className={`h-[calc(40*var(--u))] rounded-[calc(9*var(--u))] px-[calc(8*var(--u))] text-[max(12px,calc(15*var(--u)))] whitespace-nowrap ${
                hand !== id ? 'text-pu-mut' : id === 'offense' ? 'bg-[#f0506e] text-white' : 'bg-[#3b82f6] text-white'
              }`}
            >
              {id === 'offense' ? tr('Attacco', 'Offense') : tr('Difesa', 'Defense')} ({view.myHand[id].length - draws.hiddenByDeck[id]})
            </button>
          ))}
        </div>
      </div>

      <DrawFlights flights={draws.flights} view={view} team={teams[me]} onLanded={draws.landed} />

      {error && (
        <div role="alert" className="absolute inset-x-3 top-[calc(env(safe-area-inset-top)+60*var(--u))] z-30 mx-auto flex max-w-md items-center justify-between rounded-lg bg-rose-700 pl-3 text-white">
          {error}
          <button type="button" onClick={onDismissError} aria-label={tr('Chiudi avviso', 'Close notice')} className="p-3">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <DiceSpot view={view} teams={teams} rolling={rolling} hidden={covered || offline || menuOpen} urge={guide?.highlightAction} rivalTop={guide && 'calc(env(safe-area-inset-top) + 62 * var(--u) + 6.5rem)'} onAction={onAction} />

      {choosingPull && pullOpen && (
        <PullSixDialog
          view={view}
          teams={teams}
          onChoose={(choice) => onAction({ type: 'CHOOSE_PULL_6', player: me, choice })}
          onLookAtTable={() => setPullOpen(false)}
        />
      )}
      {zoomed && (
        <Dialog title={getCardName(zoomed.item.card.typeId, zoomed.item.card.uid)} onDismiss={() => setZoomed(null)}>
          <CardArt cardId={zoomed.item.card.typeId} cardUid={zoomed.item.card.uid} deck={zoomed.item.deck} team={zoomed.team} className="mt-3 aspect-[4/3] w-full rounded-xl" />
          {resolved && <p className="mt-3 text-center text-sm text-slate-200">{pick(resolved.badge)}{last ? ` · ${withTeamNames(last.detail, teams)}` : ''}</p>}
          <button type="button" onClick={() => setZoomed(null)} className="mt-4 h-12 w-full rounded-xl bg-amber-400 font-extrabold text-slate-950">
            {tr('Chiudi', 'Close')}
          </button>
        </Dialog>
      )}
      {menuOpen && (
        <Dialog title="Pocket Ultimate" onDismiss={() => setMenuOpen(false)}>
          <div className="mt-3 divide-y divide-slate-800">
            {menu.map(({ label, Icon, onClick }) => (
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
          <button type="button" onClick={() => setMenuOpen(false)} className="mt-3 h-12 w-full rounded-xl bg-amber-400 font-extrabold text-slate-950">
            {tr('Torna al gioco', 'Back to the game')}
          </button>
        </Dialog>
      )}
    </div>
  );
};

const Logo: React.FC<{ team: TeamConfig }> = ({ team }) => {
  const size = 'h-[calc(37*var(--u))] w-[calc(37*var(--u))] shrink-0 rounded-[calc(8*var(--u))]';
  return team.logo ? (
    <img src={team.logo} alt="" className={`${size} bg-white object-contain p-[calc(2*var(--u))]`} />
  ) : (
    <span aria-hidden className={`${size} grid place-items-center text-[calc(13*var(--u))]`} style={{ background: team.colors.primary }}>
      {team.shortName}
    </span>
  );
};

const PIPS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

/** The last roll, lying on the table. */
const FlatDie: React.FC<{ value: number }> = ({ value }) => (
  <span
    role="img"
    aria-label={tr(`Ultimo dado: ${value}`, `Last roll: ${value}`)}
    className="absolute top-[47%] right-[1.5%] z-[3] grid h-[calc(42*var(--u))] w-[calc(42*var(--u))] -translate-y-1/2 grid-cols-3 grid-rows-3 place-items-center rounded-[calc(10*var(--u))] bg-white p-[calc(6*var(--u))] shadow-[0_calc(4*var(--u))_0_#cfd8ea,0_calc(7*var(--u))_9px_rgb(0_0_0/0.3)]"
  >
    {Array.from({ length: 9 }, (_, i) => (
      <i key={i} className={`h-[calc(7*var(--u))] w-[calc(7*var(--u))] rounded-full ${PIPS[value]?.includes(i) ? 'bg-[#2c2140]' : ''}`} />
    ))}
  </span>
);
