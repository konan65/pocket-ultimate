import React from 'react';
import { tr } from '../i18n';
import { Eye, ShieldCheck } from 'lucide-react';
import type { TeamConfig } from '../teams';

interface HotseatGateProps {
  activeTeam: TeamConfig;
  roleLabel: string;
  onUnlock: () => void;
}

export const HotseatGate: React.FC<HotseatGateProps> = ({
  activeTeam,
  roleLabel,
  onUnlock,
}) => {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950 p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6 text-center shadow-2xl">
        <div
          className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl text-white shadow-lg"
          style={{
            background: `linear-gradient(135deg, ${activeTeam.colors.primary}, ${activeTeam.colors.secondary})`,
          }}
        >
          <ShieldCheck className="h-7 w-7" />
        </div>
        <div className="text-xs font-bold tracking-widest text-amber-300 uppercase">
          {tr('Modalità Locale 2 Giocatori', 'Two players, same device')}
        </div>
        <h2 className="mt-1 text-2xl font-black text-white">
          {tr(`Passa il dispositivo a ${activeTeam.name}`, `Pass the device to ${activeTeam.name}`)}
        </h2>
        <p className="mt-2 text-sm text-slate-300">
          {tr('Prossima azione:', 'Next action:')} <strong className="text-white">{roleLabel}</strong>.{' '}
          {tr(
            'Assicurati che l’avversario non guardi le tue carte!',
            'Make sure your opponent isn’t looking at your cards!',
          )}
        </p>
        <button
          type="button"
          onClick={onUnlock}
          className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3 text-sm font-extrabold text-slate-950 shadow-lg transition hover:bg-amber-300"
        >
          <Eye className="h-4 w-4" />
          {tr('Sono pronto — Mostra le mie carte', 'I’m ready — show my cards')}
        </button>
      </div>
    </div>
  );
};
