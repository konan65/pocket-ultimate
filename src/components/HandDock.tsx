import React from 'react';
import { pick, text, tr } from '../i18n';
import { Shield, Swords } from 'lucide-react';
import { isDefenseCardPlayable, isOffenseCardPlayable } from '../engine/engine';
import type { PublicPlayerView } from '../engine/types';
import type { TeamConfig } from '../teams';
import { getCardLabel, type SelectedCard } from './gameText';
import { HandCard } from './HandCard';

export type HandTab = 'offense' | 'defense';

interface HandDockProps {
  view: PublicPlayerView;
  team: TeamConfig;
  tab: HandTab;
  onTabChange: (tab: HandTab) => void;
  selectedUid: string | null;
  highlightUid?: string | null;
  highlightHint?: string;
  onSelect: (target: SelectedCard) => void;
  /** Card under the mouse, null when it leaves */
  onHover: (uid: string | null) => void;
}

const HANDS = [
  { id: 'offense', label: text('Attacco', 'Offense'), Icon: Swords, tone: 'text-rose-300', active: 'border-rose-500' },
  { id: 'defense', label: text('Difesa', 'Defense'), Icon: Shield, tone: 'text-sky-300', active: 'border-sky-500' },
] as const;

/** Player's cards, one hand at a time. */
export const HandDock: React.FC<HandDockProps> = ({
  view,
  team,
  tab,
  onTabChange,
  selectedUid,
  highlightUid = null,
  highlightHint,
  onSelect,
  onHover,
}) => {
  const myTurnWith: HandTab | null =
    view.phase === 'OFFENSE_PLAY' && view.attacker === view.myIndex
      ? 'offense'
      : view.phase === 'DEFENSE_PLAY' && view.defender === view.myIndex
        ? 'defense'
        : null;

  const allowedUids = new Set([
    ...view.myHand.offense.filter((c) => isOffenseCardPlayable(c.typeId, view.trapped)),
    ...view.myHand.defense.filter((c) => isDefenseCardPlayable(c.typeId, view.isFreeThrowClash)),
  ].map((c) => c.uid));

  const cards: SelectedCard[] =
    tab === 'offense'
      ? view.myHand.offense.map((card) => ({ deck: 'offense', card }))
      : view.myHand.defense.map((card) => ({ deck: 'defense', card }));

  return (
    <section aria-label={tr('Le tue carte', 'Your cards')} className="shrink-0">
      <div className="grid grid-cols-2 gap-1.5">
        {HANDS.map(({ id, label, Icon, tone, active }) => (
          <button
            key={id}
            type="button"
            aria-pressed={tab === id}
            onClick={() => onTabChange(id)}
            className={`flex h-10 items-center justify-center gap-1.5 border-b-2 text-sm font-bold transition low:h-9 short:h-8 ${
              tab === id ? `${active} text-white` : 'border-slate-800 text-slate-400'
            }`}
          >
            <Icon className={`h-4 w-4 ${tone}`} />
            {pick(label)} ({view.myHand[id].length})
          </button>
        ))}
      </div>

      <div className="grid grid-cols-5 gap-1.5 pt-3 low:pt-2.5 sm:gap-2.5 desk:gap-3">
        {cards.map((item) => (
          <HandCard
            key={item.card.uid}
            cardId={item.card.typeId}
            cardUid={item.card.uid}
            team={team}
            label={getCardLabel(view, item)}
            blocked={myTurnWith === tab && !allowedUids.has(item.card.uid)}
            highlighted={item.card.uid === highlightUid}
            hint={highlightHint}
            selected={item.card.uid === selectedUid}
            onSelect={() => onSelect(item)}
            onHover={(inside) => onHover(inside ? item.card.uid : null)}
          />
        ))}
      </div>
    </section>
  );
};
