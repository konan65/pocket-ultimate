import React, { useState } from 'react';
import { Dices } from 'lucide-react';
import type { LastRollEvent } from '../engine/types';
import { soundEffects } from '../utils/sound';
import { Die3D } from './Die3D';

interface DiceRollerProps {
  label: string;
  sublabel?: string;
  lastRollEvent: LastRollEvent | null;
  disabled?: boolean;
  onRoll: () => void;
}

export const DiceRoller: React.FC<DiceRollerProps> = ({
  label,
  sublabel,
  lastRollEvent,
  disabled = false,
  onRoll,
}) => {
  const [triggering, setTriggering] = useState(false);

  const handleClick = () => {
    if (disabled || triggering) return;
    soundEffects.diceRoll();
    setTriggering(true);
    window.setTimeout(() => {
      setTriggering(false);
      onRoll();
    }, 180);
  };

  const highlight =
    lastRollEvent?.success === true
      ? 'success'
      : lastRollEvent?.success === false
        ? 'fail'
        : 'neutral';

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex items-center gap-4">
        <Die3D
          value={lastRollEvent?.value ?? null}
          rollSeq={lastRollEvent?.seq ?? 0}
          size={62}
          highlight={highlight}
        />
        <button
          type="button"
          onClick={handleClick}
          disabled={disabled || triggering}
          className="inline-flex items-center gap-2.5 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-400 px-5 py-3.5 text-sm font-black text-slate-950 shadow-lg shadow-amber-500/25 transition hover:brightness-105 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Dices className="h-5 w-5" />
          <span>{triggering ? 'Lancio...' : label}</span>
        </button>
      </div>
      {sublabel && (
        <span className="max-w-md text-center text-xs text-slate-300">
          {sublabel}
        </span>
      )}
    </div>
  );
};
