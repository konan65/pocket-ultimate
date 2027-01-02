import React from 'react';
import { tr } from '../i18n';
import { Lock, ShieldCheck } from 'lucide-react';

export const Footer: React.FC = () => {
  return (
    <footer className="mt-8 border-t border-slate-800/80 bg-slate-950/90 px-4 py-5 text-slate-400">
      <div className="mx-auto flex max-w-6xl flex-col gap-2.5 text-center sm:text-left">
        <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-extrabold text-slate-200 sm:justify-between">
          <div className="inline-flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-amber-400" />
            <span>{tr('© Palladino Production — Tutti i diritti riservati', '© Palladino Production — All rights reserved')}</span>
          </div>
          <span className="text-[11px] font-semibold text-amber-300/90">
            {tr('Pocket Ultimate · Gioco originale', 'Pocket Ultimate · Original game')} (Giò #14, Mauri #27, Cris #30 — Cotarica Rimini, 2004)
          </span>
        </div>

        <p className="text-[11px] leading-relaxed text-slate-400">
          {tr(
            'Opera originale certificata con data certa (deposito tramite raccomandata). È vietata qualsiasi riproduzione, appropriazione, distribuzione o sfruttamento commerciale non autorizzato del gioco, del regolamento, delle meccaniche e del concept originale senza consenso scritto di',
            'Original work with certified date (registered mail deposit). Any unauthorised copying, appropriation, distribution or commercial use of the game, its rules, mechanics and original concept is forbidden without written consent from',
          )}{' '}
          <strong className="text-slate-200">Palladino Production</strong>.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-2 text-[10px] text-slate-500 sm:justify-between">
          <p>
            {tr(
              'Foto predefinite delle carte: fotografie originali di azione e scatti di tornei internazionali via Wikimedia Commons (CC BY / CC BY-SA 2.0–4.0), sostituibili con foto personalizzate per ciascuna squadra.',
              'Default card photos: original action shots and pictures from international tournaments via Wikimedia Commons (CC BY / CC BY-SA 2.0–4.0), replaceable with custom photos for each team.',
            )}
          </p>
          <a
            href="#/admin"
            className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold text-slate-500 transition hover:bg-slate-900 hover:text-amber-300"
            title="Gestione squadre e foto (solo amministratori GitHub)"
          >
            <Lock className="h-3 w-3" />
            Admin
          </a>
        </div>
      </div>
    </footer>
  );
};

/** Le stesse note legali, in una scheda del menu (scheda "Altro"). */
export const LegalCard: React.FC = () => (
  <section className="rounded-3xl bg-white p-4 text-xs leading-relaxed font-semibold text-pu-mut shadow-pu">
    <div className="flex items-center gap-2 text-[13px] font-black text-pu-ink">
      <ShieldCheck className="h-[18px] w-[18px] shrink-0 text-pu-pur" />
      <span>{tr('© Palladino Production — Tutti i diritti riservati', '© Palladino Production — All rights reserved')}</span>
    </div>
    <p className="mt-1 font-extrabold">
      {tr('Pocket Ultimate · Gioco originale', 'Pocket Ultimate · Original game')} (Giò #14, Mauri #27, Cris #30 — Cotarica Rimini, 2004)
    </p>
    <p className="mt-2.5">
      {tr(
        'Opera originale certificata con data certa (deposito tramite raccomandata). È vietata qualsiasi riproduzione, appropriazione, distribuzione o sfruttamento commerciale non autorizzato del gioco, del regolamento, delle meccaniche e del concept originale senza consenso scritto di',
        'Original work with certified date (registered mail deposit). Any unauthorised copying, appropriation, distribution or commercial use of the game, its rules, mechanics and original concept is forbidden without written consent from',
      )}{' '}
      <strong className="text-pu-ink">Palladino Production</strong>.
    </p>
    <p className="mt-2.5 text-[11px]">
      {tr(
        'Foto predefinite delle carte: fotografie originali di azione e scatti di tornei internazionali via Wikimedia Commons (CC BY / CC BY-SA 2.0–4.0), sostituibili con foto personalizzate per ciascuna squadra.',
        'Default card photos: original action shots and pictures from international tournaments via Wikimedia Commons (CC BY / CC BY-SA 2.0–4.0), replaceable with custom photos for each team.',
      )}
    </p>
    <a
      href="#/admin"
      className="mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-pu-bg px-3 text-xs font-extrabold text-pu-mut transition hover:text-pu-pur"
      title="Gestione squadre e foto (solo amministratori GitHub)"
    >
      <Lock className="h-3.5 w-3.5" />
      Admin
    </a>
  </section>
);
