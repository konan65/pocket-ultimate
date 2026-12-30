import React from 'react';
import { X } from 'lucide-react';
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
              Regolamento — Pocket Ultimate
            </h2>
            <p className="text-xs text-slate-400">
              Un gioco originale Palladino Production (Giò #14, Mauri #27, Cris #30 — Cotarica Rimini) · Tutti i diritti riservati (opera originale certificata) · Terminologia Ultimate moderna
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi regolamento"
            className="-mr-2 rounded-lg p-3 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-6 overflow-y-auto p-5 text-sm leading-relaxed text-slate-200">
          <section className="space-y-2">
            <h3 className="text-base font-extrabold text-amber-300">
              1. Materiale & Mazzi separati
            </h3>
            <p>
              <strong>Pocket Ultimate</strong> utilizza due mazzi sempre separati:
              <strong> 32 carte Attacco</strong> (rosse) e <strong>31 carte Difesa</strong> (blu),
              un dado d6, un disco bifacciale e il campo diviso in 4 zone (due End Zone e due metà campo).
              All’inizio ogni giocatore riceve <strong>5 carte Attacco</strong> e{' '}
              <strong>5 carte Difesa</strong>.
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="text-base font-extrabold text-amber-300">
              2. Il Pull (inizio di ogni punto)
            </h3>
            <ul className="list-disc space-y-1 pl-5 text-slate-300">
              <li><strong>Dado 1:</strong> l’attacco parte nella metà campo difensiva (a 1 passo dalla meta!).</li>
              <li><strong>Dado 2:</strong> l’attacco parte nella propria metà campo.</li>
              <li><strong>Dado 3, 4 o 5:</strong> l’attacco parte nella propria End Zone.</li>
              <li>
                <strong>Dado 6 (Pull perfetto):</strong> la difesa sceglie tra:
                <ul className="mt-1 list-[circle] space-y-0.5 pl-5">
                  <li><strong>Opzione A:</strong> l’attacco parte nella propria End Zone ma <em>intrappolato</em> (Sideline Trap).</li>
                  <li><strong>Opzione B:</strong> l’attacco tira d6: con <strong>1 o 2</strong> droppa il Pull (turnover nella metà difensiva dell’altro!), con <strong>3–6</strong> parte al centro della propria End Zone.</li>
                </ul>
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h3 className="text-base font-extrabold text-amber-300">
              3. Svolgimento e Passaggi completi
            </h3>
            <p>
              L’attaccante gioca una carta Attacco e il difensore risponde con una carta Difesa.
              Se il difensore gioca una difesa efficace contro quel lancio, il suo <strong>DC</strong> si somma allo <strong>SC</strong> del lancio:
              il lancio è completo se il tiro di d6 è <strong>maggiore o uguale a SC + DC</strong>. Se <strong>SC + DC = 0</strong>, il passaggio è automatico senza tirare il dado!
            </p>
            <p>
              In caso di lancio fallito: con <strong>dado 1 (Handblock)</strong> il turnover avviene nella zona del lanciatore (se era nella propria End Zone si sposta nella metà campo che aveva davanti, mantenendo un’eventuale Trap); con <strong>dado 2+</strong> il turnover avviene nella zona in cui il disco sarebbe arrivato.
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="text-base font-extrabold text-amber-300">
              4. Pesca delle carte
            </h3>
            <p>
              Durante un punto, ogni volta che una mano scende a <strong>2 carte</strong>, il giocatore pesca subito 1 carta dal mazzo corrispondente.
              <strong> Non si pesca dopo un turnover!</strong> Le mani vengono riportate a 5+5 solo dopo una meta, e <strong>chi ha segnato pesca per primo</strong> da entrambi i mazzi.
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="text-base font-extrabold text-amber-300">
              5. Regole Speciali (SR) e Chiamate Moderne
            </h3>
            <ul className="list-disc space-y-1.5 pl-5 text-slate-300">
              <li><strong>Travel</strong> <em>(ex Travelling)</em>: annulla la carta Attacco senza tiro di dado (valido anche contro Free Throw e Break).</li>
              <li><strong>Reset</strong> <em>(ex Dump)</em>: annulla il lancio senza tiro di dado, ma <strong>non ha effetto su Break e Huck</strong>.</li>
              <li><strong>Stall-Out</strong> <em>(ex Stall)</em>: turnover immediato nella posizione del lanciatore (senza dado). Se era intrappolato, resta intrappolato.</li>
              <li><strong>Layout D</strong>: intercetto automatico senza dado nella zona di arrivo (valido anche su Free Throw).</li>
              <li>
                <strong>Sideline Trap</strong> <em>(ex Trap)</em>: non si applica su Break, Huck o se il lancio porta in End Zone (meta!). Altrimenti il lancio avanza di 1 zona e intrappola l’attacco sulla linea laterale: al turno dopo può giocare <strong>solo una carta Break</strong>. Se non ne ha: <strong>Primo Stall</strong> (turnover nella stessa zona, sempre intrappolato); se anche l’avversario non ha Break: <strong>Secondo Stall</strong> (torna al primo attaccante al centro, una zona indietro).
              </li>
              <li>
                <strong>Break Backhand / Break Forehand</strong>: se completati, liberano da qualsiasi Trap e concedono un <strong>Free Throw</strong> al turno successivo (automatico per qualsiasi lancio non-Huck; la difesa può rispondere solo con <em>Layout D</em>, <em>Travel</em> o passare senza scartare).
              </li>
              <li>
                <strong>Lockdown Backhand / Forehand D</strong> <em>(ex Hard Defense)</em>: +4 ma funziona <strong>solo</strong> contro Backhand/Forehand normali, non contro le varianti Break.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h3 className="text-base font-extrabold text-amber-300">
              6. Tabella completa delle 63 carte (Moderno vs 2004)
            </h3>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="overflow-x-auto rounded-xl border border-rose-500/30 bg-slate-950/60 p-3">
                <h4 className="mb-2 text-xs font-black text-rose-300 uppercase">
                  Mazzo Attacco (32 carte)
                </h4>
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-1">Nome moderno</th>
                      <th className="py-1">2004</th>
                      <th className="py-1">Qtà</th>
                      <th className="py-1">SC</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ALL_OFFENSE_CARD_LIST.map((c) => (
                      <tr key={c.id} className="border-b border-slate-800/50">
                        <td className="py-1 font-bold text-white">{c.name}</td>
                        <td className="py-1 text-slate-400">{c.legacyName}</td>
                        <td className="py-1">{c.quantity}</td>
                        <td className="py-1">
                          {c.scByRelZone
                            ? `${c.scByRelZone[0]}/${c.scByRelZone[1]}/${c.scByRelZone[2]}`
                            : c.sc}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="overflow-x-auto rounded-xl border border-sky-500/30 bg-slate-950/60 p-3">
                <h4 className="mb-2 text-xs font-black text-sky-300 uppercase">
                  Mazzo Difesa (31 carte)
                </h4>
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-1">Nome moderno</th>
                      <th className="py-1">2004</th>
                      <th className="py-1">Qtà</th>
                      <th className="py-1">DC</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ALL_DEFENSE_CARD_LIST.map((c) => (
                      <tr key={c.id} className="border-b border-slate-800/50">
                        <td className="py-1 font-bold text-white">{c.name}</td>
                        <td className="py-1 text-slate-400">{c.legacyName}</td>
                        <td className="py-1">{c.quantity}</td>
                        <td className="py-1">{c.dc !== null ? `+${c.dc}` : 'SR'}</td>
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
