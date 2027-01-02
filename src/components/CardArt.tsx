import React, { useEffect, useState } from 'react';
import type { CardTypeId } from '../engine/types';
import { isSapuc } from '../engine/cards';
import { PaintedCard } from './PaintedCard';
import { ink } from '../art/paint';
import { SapucArt } from './SapucArt';
import { resolveCardArt, useTeams, type TeamConfig } from '../teams';

interface CardArtProps {
  cardId: CardTypeId;
  cardUid?: string;
  deck: 'offense' | 'defense';
  team: TeamConfig;
  className?: string;
  showBadges?: boolean;
}

/** Team photo, else our drawing; the old photo and the sketch only if downloads fail */
type ArtStage = 'custom' | 'painted' | 'default' | 'svg';

export const CardArt: React.FC<CardArtProps> = ({
  cardId,
  cardUid,
  deck,
  team,
  className = '',
  showBadges = true,
}) => {
  const { teams: allTeams } = useTeams();
  const resolved = resolveCardArt(team, cardId, cardUid, allTeams);

  const firstStage: ArtStage = resolved.isCustom && !resolved.face ? 'custom' : 'painted';
  const [stage, setStage] = useState<ArtStage>(firstStage);

  useEffect(() => {
    setStage(firstStage);
  }, [cardId, cardUid, team.id, firstStage]);

  // The same for every team, photos or not
  if (isSapuc(cardUid)) return <SapucArt className={className} showName={showBadges} />;

  const activeSrc =
    stage === 'custom'
      ? resolved.src
      : stage === 'default'
        ? resolved.defaultSrc
        : null;

  if (activeSrc || stage === 'painted') {
    return (
      <div
        className={`relative overflow-hidden bg-slate-200 ${className}`}
      >
        {activeSrc ? (
          <img
            src={activeSrc}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover object-[50%_20%]"
            onError={() => setStage(stage === 'custom' ? 'painted' : 'svg')}
          />
        ) : (
          <PaintedCard
            cardId={cardId}
            team={team}
            face={resolved.face && resolved.src}
            onError={() => setStage('default')}
          />
        )}
        {showBadges && (
          <div className="pointer-events-none absolute inset-x-1.5 bottom-1.5 flex items-end justify-between gap-1">
            {resolved.playerName ? (
              <span className="max-w-[70%] truncate rounded-md bg-slate-950/85 px-1.5 py-0.5 text-[10px] font-black tracking-wide text-white uppercase shadow-md ring-1 ring-white/20">
                {resolved.playerName}
              </span>
            ) : (
              <span />
            )}
            <span
              className="shrink-0 rounded-md px-1.5 py-0.5 text-[8px] font-black tracking-wider text-white uppercase shadow"
              style={{
                backgroundColor: `${resolved.badgeColor}eb`,
              }}
            >
              {resolved.badgeLabel}
            </span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden ${className}`}
      style={{
        background: `linear-gradient(145deg, ${team.colors.secondary} 0%, ${team.colors.primary}55 100%)`,
      }}
    >
      <FallbackCardSvg cardId={cardId} deck={deck} team={team} />
      {showBadges && (
        <span
          className="absolute bottom-1.5 right-1.5 rounded-md px-1.5 py-0.5 text-[8px] font-black tracking-wider uppercase shadow"
          style={{
            backgroundColor: `${team.colors.secondary}e6`,
            color: ink(team.colors.secondary),
          }}
        >
          {resolved.badgeLabel}
        </span>
      )}
    </div>
  );
};

const FallbackCardSvg: React.FC<{
  cardId: CardTypeId;
  deck: 'offense' | 'defense';
  team: TeamConfig;
}> = ({ cardId, deck, team }) => {
  const stroke = deck === 'offense' ? '#fca5a5' : '#93c5fd';
  const accent = team.colors.accent;
  const primary = team.colors.primary;

  switch (cardId) {
    case 'huck':
    case 'break_huck': {
      const isBreak = cardId === 'break_huck';
      return (
        <svg viewBox="0 0 120 90" className="h-full w-full">
          <rect x="4" y="10" width="112" height="70" rx="4" fill="none" stroke="#ffffff22" strokeWidth="1.5" />
          <line x1="94" y1="10" x2="94" y2="80" stroke="#ffffff44" strokeDasharray="3 2" />
          <path
            d={isBreak ? 'M 18 66 Q 55 8 102 36' : 'M 18 58 Q 60 14 102 45'}
            fill="none"
            stroke={isBreak ? accent : stroke}
            strokeWidth="3"
            strokeLinecap="round"
          />
          <ellipse cx="102" cy={isBreak ? 36 : 45} rx="8" ry="4" fill={accent} stroke={primary} strokeWidth="1.5" />
        </svg>
      );
    }
    case 'layout_d': {
      return (
        <svg viewBox="0 0 120 90" className="h-full w-full">
          <line x1="16" y1="68" x2="104" y2="68" stroke="#ffffff33" strokeWidth="2" />
          <path d="M 22 58 L 68 38 L 82 42" fill="none" stroke="#60a5fa" strokeWidth="4.5" strokeLinecap="round" />
          <circle cx="72" cy="34" r="5" fill="#93c5fd" />
          <ellipse cx="94" cy="38" rx="10" ry="4.5" fill={accent} stroke="#ffffff" strokeWidth="1.5" />
        </svg>
      );
    }
    default: {
      const isDef = cardId.endsWith('_d') || deck === 'defense';
      return (
        <svg viewBox="0 0 120 90" className="h-full w-full">
          <path
            d="M 22 58 Q 64 20 96 50"
            fill="none"
            stroke={isDef ? '#60a5fa' : stroke}
            strokeWidth="3.5"
            strokeDasharray={isDef ? '4 3' : undefined}
            strokeLinecap="round"
          />
          <ellipse cx="96" cy="50" rx="9" ry="4" fill={accent} stroke={primary} strokeWidth="1.5" />
          <circle cx="22" cy="58" r="4.5" fill={stroke} />
        </svg>
      );
    }
  }
};
