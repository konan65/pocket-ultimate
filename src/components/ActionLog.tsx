import React from 'react';
import { X } from 'lucide-react';
import type { ActionLogEntry } from '../engine/types';

interface ActionLogProps {
  entries: ActionLogEntry[];
  onClose: () => void;
}

const BADGE_STYLE: Record<ActionLogEntry['type'], string> = {
  pull: 'bg-indigo-500/20 text-indigo-300',
  throw: 'bg-rose-500/20 text-rose-300',
  defense: 'bg-sky-500/20 text-sky-300',
  roll: 'bg-amber-500/20 text-amber-300',
  turnover: 'bg-orange-500/20 text-orange-300',
  score: 'bg-emerald-500/20 text-emerald-300',
  rule: 'bg-purple-500/20 text-purple-300',
};

export const ActionLog: React.FC<ActionLogProps> = ({ entries, onClose }) => {
  return (
    <div className="fixed inset-y-0 right-0 z-50 flex w-full max-w-sm flex-col border-l border-slate-800 bg-slate-950/95 shadow-2xl backdrop-blur">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <h3 className="text-sm font-extrabold tracking-wide text-white uppercase">
          Cronologia partita
        </h3>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="flex-1 space-y-2 overflow-y-auto p-3">
        {entries.length === 0 && (
          <p className="text-xs text-slate-500">Nessuna azione registrata.</p>
        )}
        {entries.map((item) => (
          <div
            key={item.id}
            className="rounded-xl border border-slate-800/80 bg-slate-900/70 p-2.5 text-xs"
          >
            <div className="mb-1 flex items-center justify-between">
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                  BADGE_STYLE[item.type]
                }`}
              >
                {item.type}
              </span>
              <span className="text-[10px] text-slate-500">
                Punto {item.pointNumber}
              </span>
            </div>
            <p className="leading-relaxed text-slate-200">{item.text}</p>
          </div>
        ))}
      </div>
    </div>
  );
};
