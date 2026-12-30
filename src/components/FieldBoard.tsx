import React from 'react';
import { ArrowLeft, ArrowRight, Disc } from 'lucide-react';
import type { FieldZone, PlayerIndex } from '../engine/types';
import type { TeamConfig } from '../teams';

interface FieldBoardProps {
  discZone: FieldZone;
  attacker: PlayerIndex;
  trapped: boolean;
  freeThrowActive: boolean;
  teams: [TeamConfig, TeamConfig];
}

export const FieldBoard: React.FC<FieldBoardProps> = ({
  discZone,
  attacker,
  trapped,
  freeThrowActive,
  teams,
}) => {
  const attackingTeam = teams[attacker];

  const zoneDescriptors: Array<{
    zone: FieldZone;
    title: string;
    subtitle: string;
    bgStyle: React.CSSProperties;
    isEndZone: boolean;
  }> = [
    {
      zone: 0,
      title: `EZ ${teams[0].shortName}`,
      subtitle: attacker === 0 ? 'Tua End Zone' : 'META per P2',
      bgStyle: {
        backgroundColor: `${teams[0].colors.primary}38`,
        borderColor: `${teams[0].colors.primary}90`,
      },
      isEndZone: true,
    },
    {
      zone: 1,
      title: `Metà ${teams[0].shortName}`,
      subtitle: attacker === 0 ? 'Metà Attacco' : 'Metà Difesa',
      bgStyle: {
        backgroundColor: '#065f4666',
        borderColor: '#10b98155',
      },
      isEndZone: false,
    },
    {
      zone: 2,
      title: `Metà ${teams[1].shortName}`,
      subtitle: attacker === 1 ? 'Metà Attacco' : 'Metà Difesa',
      bgStyle: {
        backgroundColor: '#065f4666',
        borderColor: '#10b98155',
      },
      isEndZone: false,
    },
    {
      zone: 3,
      title: `EZ ${teams[1].shortName}`,
      subtitle: attacker === 1 ? 'Tua End Zone' : 'META per P1',
      bgStyle: {
        backgroundColor: `${teams[1].colors.primary}38`,
        borderColor: `${teams[1].colors.primary}90`,
      },
      isEndZone: true,
    },
  ];

  return (
    <div className="rounded-2xl border border-emerald-500/30 bg-gradient-to-b from-emerald-950/70 to-slate-900/90 p-3 shadow-xl sm:p-4">
      {/* Direction header */}
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 font-bold text-emerald-200">
          <span>Attacca:</span>
          <span
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-white"
            style={{ backgroundColor: attackingTeam.colors.primary }}
          >
            {attackingTeam.name}
            {attacker === 0 ? (
              <ArrowRight className="h-3.5 w-3.5" />
            ) : (
              <ArrowLeft className="h-3.5 w-3.5" />
            )}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {trapped && (
            <span className="rounded-full border border-rose-400/60 bg-rose-500/20 px-2.5 py-0.5 text-[11px] font-extrabold text-rose-200">
              SIDELINE TRAP (Solo Break!)
            </span>
          )}
          {freeThrowActive && (
            <span className="rounded-full border border-amber-400/60 bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-200">
              FREE THROW ATTIVO
            </span>
          )}
        </div>
      </div>

      {/* 4-Zone Pitch */}
      <div className="grid grid-cols-4 gap-1.5 sm:gap-2.5">
        {zoneDescriptors.map((item) => {
          const hasDisc = discZone === item.zone;
          return (
            <div
              key={item.zone}
              style={item.bgStyle}
              className={`relative flex min-h-[104px] flex-col items-center justify-between rounded-xl border-2 p-2 transition-all sm:min-h-[124px] ${
                hasDisc
                  ? 'ring-2 ring-amber-400 shadow-lg shadow-amber-500/20'
                  : 'opacity-85'
              }`}
            >
              <div className="w-full text-center">
                <div className="truncate text-[10px] font-extrabold tracking-wide text-white uppercase sm:text-xs">
                  {item.title}
                </div>
                <div className="truncate text-[9px] text-slate-300 sm:text-[10px]">
                  {item.subtitle}
                </div>
              </div>

              {/* Disc area: centered normally, pushed to sideline (bottom) if trapped */}
              <div
                className={`flex w-full flex-1 items-center justify-center ${
                  hasDisc && trapped ? 'items-end pb-0.5' : ''
                }`}
              >
                {hasDisc ? (
                  <div
                    key={`${discZone}-${attacker}-${trapped}`}
                    className="animate-disc-flip flex flex-col items-center gap-0.5"
                  >
                    <div
                      className="flex h-10 w-10 items-center justify-center rounded-full border-2 shadow-lg sm:h-12 sm:w-12"
                      style={{
                        backgroundColor: attackingTeam.colors.discBg,
                        borderColor: attackingTeam.colors.primary,
                        color: attackingTeam.colors.discText,
                      }}
                      title={`Disco in possesso di ${attackingTeam.name}`}
                    >
                      <Disc className="h-6 w-6 sm:h-7 sm:w-7" />
                    </div>
                    <span className="rounded bg-slate-950/85 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-300 uppercase">
                      {trapped ? 'Sideline' : 'Centro'}
                    </span>
                  </div>
                ) : (
                  <div className="h-2 w-2 rounded-full bg-white/10" />
                )}
              </div>

              {item.isEndZone && (
                <div className="w-full border-t border-white/10 pt-0.5 text-center text-[8px] font-bold tracking-widest text-white/60 uppercase">
                  End Zone
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
