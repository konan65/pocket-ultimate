import React from 'react';
import { Shield, Swords } from 'lucide-react';
import { isDefenseCardPlayable, isOffenseCardPlayable, toRelZone } from '../engine/engine';
import type { PublicPlayerView } from '../engine/types';
import type { TeamConfig } from '../teams';
import { HandCard } from './HandCard';

export type HandTab = 'offense' | 'defense';

interface HandDockProps {
  view: PublicPlayerView;
  team: TeamConfig;
  tab: HandTab;
  onTabChange: (tab: HandTab) => void;
  selectedUid: string | null;
  onSelect: (uid: string) => void;
}

const HANDS = [
  { id: 'offense', label: 'Attacco', Icon: Swords, tone: 'text-rose-300', active: 'border-rose-500' },
  { id: 'defense', label: 'Difesa', Icon: Shield, tone: 'text-sky-300', active: 'border-sky-500' },
] as const;

/** Player's cards, one hand at a time. */
export const HandDock: React.FC<HandDockProps> = ({
  view,
  team,
  tab,
  onTabChange,
  selectedUid,
  onSelect,
}) => {
  const relZone = toRelZone(view.discZone, view.attacker);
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

  return (
    <section aria-label="Le tue carte" className="shrink-0">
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
            {label} ({view.myHand[id].length})
          </button>
        ))}
      </div>

      <div className="grid grid-cols-5 gap-1.5 pt-3 low:pt-2.5 sm:gap-2.5">
        {view.myHand[tab].map((card) => (
          <HandCard
            key={card.uid}
            cardId={card.typeId}
            team={team}
            relZone={relZone}
            blocked={myTurnWith === tab && !allowedUids.has(card.uid)}
            selected={card.uid === selectedUid}
            onSelect={() => onSelect(card.uid)}
          />
        ))}
      </div>
    </section>
  );
};
