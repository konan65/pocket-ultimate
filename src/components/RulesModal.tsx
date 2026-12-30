import React from 'react';
import { getLang, tr } from '../i18n';
import { X } from 'lucide-react';
import { describeDefenseShort } from './gameText';
import { RulesEn } from './RulesEn';
import { RulesIt } from './RulesIt';
import { ALL_DEFENSE_CARD_LIST, ALL_OFFENSE_CARD_LIST } from '../engine/cards';

interface RulesModalProps {
  onClose: () => void;
}

export const RulesModal: React.FC<RulesModalProps> = ({ onClose }) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-sm sm:p-6">
      <div className="flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div>
            <h2 className="text-lg font-black text-white sm:text-xl">
              {tr('Regolamento — Pocket Ultimate', 'Rules — Pocket Ultimate')}
            </h2>
            <p className="text-xs text-slate-400">
              {tr('Un gioco originale Palladino Production (Giò #14, Mauri #27, Cris #30 — Cotarica Rimini) · Tutti i diritti riservati (opera originale certificata) · Terminologia Ultimate moderna', 'An original Palladino Production game (Giò #14, Mauri #27, Cris #30 — Cotarica Rimini) · All rights reserved (certified original work) · Modern Ultimate terminology')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr('Chiudi regolamento', 'Close rules')}
            className="-mr-2 rounded-lg p-3 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-6 overflow-y-auto p-5 text-sm leading-relaxed text-slate-200">
          {getLang() === 'it' ? <RulesIt /> : <RulesEn />}

          <section className="space-y-2">
            <h3 className="text-base font-extrabold text-amber-300">
              {tr('6. Tabella completa delle 63 carte (Moderno vs 2004)', '6. Full list of the 63 cards (modern vs 2004)')}
            </h3>
            <p>
              {tr(
                '“Difesa +3” significa che, contro il lancio giusto, il numero da fare al dado sale di 3.',
                '“Defense +3” means that, against the right throw, the number to roll goes up by 3.',
              )}
            </p>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="overflow-x-auto rounded-xl border border-rose-500/30 bg-slate-950/60 p-3">
                <h4 className="mb-2 text-xs font-black text-rose-300 uppercase">
                  {tr('Mazzo Attacco (32 carte)', 'Offense deck (32 cards)')}
                </h4>
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-1 pr-2 align-bottom">{tr('Nome moderno', 'Modern name')}</th>
                      <th className="py-1 pr-2 align-bottom">2004</th>
                      <th className="py-1 pr-2 align-bottom">{tr('Qtà', 'Qty')}</th>
                      <th className="py-1 pr-2 align-bottom">{tr('Numero da fare al dado', 'Number to roll')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ALL_OFFENSE_CARD_LIST.map((c) => (
                      <tr key={c.id} className="border-b border-slate-800/50">
                        <td className="py-1 pr-2 align-top font-bold text-white">{c.name}</td>
                        <td className="py-1 pr-2 align-top text-slate-400">{c.legacyName}</td>
                        <td className="py-1 pr-2 align-top">{c.quantity}</td>
                        <td className="py-1 pr-2 align-top">
                          {c.scByRelZone
                            ? tr(
                                `${c.scByRelZone[0]} o più dalla tua End Zone, ${c.scByRelZone[1]} dalla tua metà, ${c.scByRelZone[2]} dalla metà avversaria`,
                                `${c.scByRelZone[0]} or more from your end zone, ${c.scByRelZone[1]} from your half, ${c.scByRelZone[2]} from the opponent’s half`,
                              )
                            : c.sc === 0
                              ? tr('Sicuro', 'Safe')
                              : tr(`${c.sc} o più`, `${c.sc} or more`)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="overflow-x-auto rounded-xl border border-sky-500/30 bg-slate-950/60 p-3">
                <h4 className="mb-2 text-xs font-black text-sky-300 uppercase">
                  {tr('Mazzo Difesa (31 carte)', 'Defense deck (31 cards)')}
                </h4>
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-1 pr-2 align-bottom">{tr('Nome moderno', 'Modern name')}</th>
                      <th className="py-1 pr-2 align-bottom">2004</th>
                      <th className="py-1 pr-2 align-bottom">{tr('Qtà', 'Qty')}</th>
                      <th className="py-1 pr-2 align-bottom">{tr('Effetto', 'Effect')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ALL_DEFENSE_CARD_LIST.map((c) => (
                      <tr key={c.id} className="border-b border-slate-800/50">
                        <td className="py-1 pr-2 align-top font-bold text-white">{c.name}</td>
                        <td className="py-1 pr-2 align-top text-slate-400">{c.legacyName}</td>
                        <td className="py-1 pr-2 align-top">{c.quantity}</td>
                        <td className="py-1 pr-2 align-top">{describeDefenseShort(c.id)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
