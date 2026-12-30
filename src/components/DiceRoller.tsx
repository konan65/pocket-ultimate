import React, { useState } from 'react';
import { Dices } from 'lucide-react';

interface DiceRollerProps {
  label: string;
  sublabel?: string;
  lastRoll?: number | null;
  disabled?: boolean;
  onRoll: () => void;
}

export const DiceRoller: React.FC<DiceRollerProps> = ({
  label,
  sublabel,
  lastRoll,
  disabled = false,
  onRoll,
}) => {
  const [rolling, setRolling] = useState(false);

  const handleClick = () => {
    if (disabled || rolling) return;
    setRolling(true);
    window.setTimeout(() => {
      setRolling(false);
      onRoll();
    }, 320);
  };

  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        onClick={handleClick}
        disabled={disabled || rolling}
        className={`inline-flex items-center gap-2.5 rounded-xl bg-amber-400 px-5 py-3 text-sm font-extrabold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-300 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 ${
          rolling ? 'animate-dice-shake' : ''
        }`}
      >
        <Dices className="h-5 w-5" />
        <span>{rolling ? 'Lancio dado...' : label}</span>
      </button>
      {sublabel && <span className="text-xs text-slate-300">{sublabel}</span>}
      {lastRoll !== null && lastRoll !== undefined && (
        <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-xs font-bold text-amber-300">
          Ultimo dado: {lastRoll}
        </span>
      )}
    </div>
  );
};
