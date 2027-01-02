import React from 'react';
import { deriveTeamColors, type TeamColors } from '../../teams';

interface TeamColorFieldsProps {
  colors: TeamColors;
  onChange: (colors: TeamColors) => void;
}

/** I due colori della squadra; accento e disco seguono da soli. */
export const TeamColorFields: React.FC<TeamColorFieldsProps> = ({ colors, onChange }) => (
  <div className="grid grid-cols-2 gap-2">
    {(
      [
        ['primary', 'Colore principale'],
        ['secondary', 'Secondo colore'],
      ] as const
    ).map(([key, label]) => (
      <label
        key={key}
        className="flex flex-col gap-1 rounded-xl border border-slate-800 bg-slate-950/70 p-2 text-xs font-bold text-slate-300"
      >
        <span>{label}</span>
        <input
          type="color"
          value={colors[key]}
          onChange={(e) => {
            const next = { ...colors, [key]: e.target.value };
            onChange(deriveTeamColors(next.primary, next.secondary));
          }}
          className="h-11 w-full cursor-pointer rounded bg-transparent"
        />
      </label>
    ))}
  </div>
);
