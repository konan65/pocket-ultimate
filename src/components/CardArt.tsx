import React, { useState } from 'react';
import type { CardTypeId } from '../engine/types';
import type { TeamConfig } from '../teams';

interface CardArtProps {
  cardId: CardTypeId;
  deck: 'offense' | 'defense';
  team: TeamConfig;
  className?: string;
}

export const CardArt: React.FC<CardArtProps> = ({
  cardId,
  deck,
  team,
  className = '',
}) => {
  const customSrc = team.cardArt?.[cardId];
  const [imgFailed, setImgFailed] = useState(false);

  if (customSrc && !imgFailed) {
    return (
      <div
        className={`relative overflow-hidden rounded-md bg-slate-900 ${className}`}
      >
        <img
          src={customSrc}
          alt={cardId}
          className="h-full w-full object-cover"
          onError={() => setImgFailed(true)}
        />
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden rounded-md ${className}`}
      style={{
        background: `linear-gradient(145deg, ${team.colors.secondary} 0%, ${team.colors.primary}33 100%)`,
      }}
    >
      <FallbackCardSvg cardId={cardId} deck={deck} team={team} />
      <span
        className="absolute bottom-1 right-1.5 rounded px-1 py-0.5 text-[8px] font-bold tracking-wider uppercase opacity-80"
        style={{
          backgroundColor: `${team.colors.secondary}cc`,
          color: team.colors.accent,
        }}
      >
        {team.shortName}
      </span>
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

  // Render tailored vector trajectory/action graphic per card type
  switch (cardId) {
    case 'huck':
    case 'break_huck': {
      const isBreak = cardId === 'break_huck';
      return (
        <svg viewBox="0 0 120 72" className="h-full w-full">
          <rect x="4" y="8" width="112" height="56" rx="4" fill="none" stroke="#ffffff22" strokeWidth="1.5" />
          <line x1="94" y1="8" x2="94" y2="64" stroke="#ffffff44" strokeDasharray="3 2" />
          {isBreak ? (
            <path d="M 18 52 Q 55 6 102 28" fill="none" stroke={accent} strokeWidth="3" strokeLinecap="round" />
          ) : (
            <path d="M 18 46 Q 60 12 102 36" fill="none" stroke={stroke} strokeWidth="3" strokeLinecap="round" />
          )}
          <ellipse cx="102" cy={isBreak ? 28 : 36} rx="8" ry="4" fill={accent} stroke={primary} strokeWidth="1.5" />
          <circle cx="18" cy={isBreak ? 52 : 46} r="4" fill={stroke} />
          {isBreak && <circle cx="42" cy="40" r="6" fill="none" stroke="#f87171" strokeWidth="2" />}
        </svg>
      );
    }
    case 'break_backhand':
    case 'break_forehand':
    case 'break_backhand_d':
    case 'break_forehand_d': {
      const isDef = cardId.endsWith('_d');
      const isBack = cardId.includes('backhand');
      return (
        <svg viewBox="0 0 120 72" className="h-full w-full">
          <circle cx="52" cy="36" r="10" fill={isDef ? '#3b82f655' : '#ef444444'} stroke={stroke} strokeWidth="2" />
          <line x1="52" y1="20" x2="52" y2="52" stroke="#ffffff55" strokeWidth="2" strokeLinecap="round" />
          <path
            d={isBack ? 'M 22 44 C 36 62, 68 62, 92 28' : 'M 22 28 C 36 10, 68 10, 92 44'}
            fill="none"
            stroke={accent}
            strokeWidth="3"
            strokeDasharray={isDef ? '4 3' : undefined}
            strokeLinecap="round"
          />
          <ellipse cx="92" cy={isBack ? 28 : 44} rx="8" ry="4" fill={isDef ? '#60a5fa' : accent} />
        </svg>
      );
    }
    case 'hammer':
    case 'hammer_d':
    case 'scoober':
    case 'scoober_d': {
      const isDef = cardId.endsWith('_d');
      const isHammer = cardId.startsWith('hammer');
      return (
        <svg viewBox="0 0 120 72" className="h-full w-full">
          <path
            d={isHammer ? 'M 22 52 Q 60 4 98 46' : 'M 24 46 Q 60 18 96 42'}
            fill="none"
            stroke={isDef ? '#60a5fa' : stroke}
            strokeWidth="3"
            strokeDasharray={isDef ? '3 3' : undefined}
          />
          <g transform={`translate(60, ${isHammer ? 18 : 24}) rotate(${isHammer ? 165 : 180})`}>
            <ellipse cx="0" cy="0" rx="11" ry="4.5" fill={accent} stroke={primary} strokeWidth="1.5" />
          </g>
          {isDef && <path d="M 52 10 L 68 28 M 68 10 L 52 28" stroke="#f87171" strokeWidth="2.5" strokeLinecap="round" />}
        </svg>
      );
    }
    case 'blade':
    case 'blade_d': {
      const isDef = cardId === 'blade_d';
      return (
        <svg viewBox="0 0 120 72" className="h-full w-full">
          <path d="M 18 22 L 96 50" fill="none" stroke={accent} strokeWidth="3" strokeLinecap="round" />
          <ellipse cx="64" cy="38" rx="4" ry="12" transform="rotate(-18 64 38)" fill={stroke} />
          {isDef && <circle cx="64" cy="38" r="16" fill="none" stroke="#60a5fa" strokeWidth="2.5" strokeDasharray="4 2" />}
        </svg>
      );
    }
    case 'lockdown_backhand_d':
    case 'lockdown_forehand_d': {
      return (
        <svg viewBox="0 0 120 72" className="h-full w-full">
          <path d="M 38 14 L 82 14 L 82 40 C 82 54, 60 62, 60 62 C 60 62, 38 54, 38 40 Z" fill="#1d4ed844" stroke="#60a5fa" strokeWidth="2.5" />
          <path d="M 48 28 L 72 48 M 72 28 L 48 48" stroke={accent} strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      );
    }
    case 'layout_d': {
      return (
        <svg viewBox="0 0 120 72" className="h-full w-full">
          <line x1="16" y1="54" x2="104" y2="54" stroke="#ffffff33" strokeWidth="2" />
          <path d="M 22 46 L 68 30 L 82 34" fill="none" stroke="#60a5fa" strokeWidth="4.5" strokeLinecap="round" />
          <circle cx="72" cy="28" r="5" fill="#93c5fd" />
          <ellipse cx="94" cy="30" rx="10" ry="4.5" fill={accent} stroke="#ffffff" strokeWidth="1.5" />
          <path d="M 88 18 L 96 24 M 102 20 L 98 26" stroke="#fbbf24" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    }
    case 'sideline_trap': {
      return (
        <svg viewBox="0 0 120 72" className="h-full w-full">
          <line x1="94" y1="8" x2="94" y2="64" stroke="#f87171" strokeWidth="3" />
          <rect x="70" y="14" width="24" height="44" fill="#ef444422" />
          <ellipse cx="82" cy="36" rx="7" ry="4" fill={accent} />
          <path d="M 44 24 L 68 32 M 44 48 L 68 40" stroke="#60a5fa" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    }
    case 'stall_out': {
      return (
        <svg viewBox="0 0 120 72" className="h-full w-full">
          <circle cx="60" cy="36" r="22" fill="#1e3a8a55" stroke="#60a5fa" strokeWidth="2.5" />
          <text x="60" y="43" textAnchor="middle" fill={accent} fontSize="22" fontWeight="900" fontFamily="sans-serif">
            10
          </text>
        </svg>
      );
    }
    case 'travel': {
      return (
        <svg viewBox="0 0 120 72" className="h-full w-full">
          <circle cx="48" cy="46" r="8" fill="none" stroke={accent} strokeWidth="2.5" />
          <path d="M 58 46 L 80 46" stroke="#f87171" strokeWidth="3" strokeDasharray="4 3" />
          <polygon points="84,46 76,41 76,51" fill="#f87171" />
          <path d="M 40 18 L 80 18" stroke="#60a5fa" strokeWidth="2" />
          <text x="60" y="30" textAnchor="middle" fill="#93c5fd" fontSize="11" fontWeight="800" fontFamily="sans-serif">
            PIVOT!
          </text>
        </svg>
      );
    }
    case 'reset': {
      return (
        <svg viewBox="0 0 120 72" className="h-full w-full">
          <path d="M 84 26 Q 60 12 36 42" fill="none" stroke="#60a5fa" strokeWidth="3" strokeLinecap="round" />
          <polygon points="32,46 34,36 43,43" fill="#60a5fa" />
          <ellipse cx="86" cy="28" rx="8" ry="4" fill={accent} />
        </svg>
      );
    }
    default: {
      // Backhand / Forehand / Backhand D / Forehand D
      const isDef = cardId.endsWith('_d');
      const isFore = cardId.startsWith('forehand');
      return (
        <svg viewBox="0 0 120 72" className="h-full w-full">
          <path
            d={isFore ? 'M 22 48 Q 64 56 96 24' : 'M 22 24 Q 64 16 96 48'}
            fill="none"
            stroke={isDef ? '#60a5fa' : stroke}
            strokeWidth="3.5"
            strokeDasharray={isDef ? '4 3' : undefined}
            strokeLinecap="round"
          />
          <ellipse cx="96" cy={isFore ? 24 : 48} rx="9" ry="4" fill={accent} stroke={primary} strokeWidth="1.5" />
          <circle cx="22" cy={isFore ? 48 : 24} r="4.5" fill={stroke} />
          {isDef && <circle cx="62" cy="36" r="10" fill="none" stroke="#f87171" strokeWidth="2.5" />}
        </svg>
      );
    }
  }
};
