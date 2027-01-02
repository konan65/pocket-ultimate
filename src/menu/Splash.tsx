import React, { useEffect, useState } from 'react';
import { tr } from '../i18n';

const SHOW_MS = 2000;
const SHOW_REDUCED_MS = 500;
const FADE_MS = 300;

/** Schermata di caricamento con il logo: un tocco la salta. */
export const Splash: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(() => setLeaving(true), calm ? SHOW_REDUCED_MS : SHOW_MS);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(onDone, FADE_MS);
    return () => window.clearTimeout(timer);
  }, [leaving, onDone]);

  return (
    <div
      role="status"
      onClick={() => setLeaving(true)}
      className={`fixed inset-0 z-[100] grid place-items-center bg-[radial-gradient(ellipse_90%_55%_at_50%_30%,#e0d5fb,#efedf4_70%)] font-pu transition-opacity duration-300 ${
        leaving ? 'pointer-events-none opacity-0' : ''
      }`}
    >
      <div className="flex flex-col items-center px-10 text-center">
        <div className="pu-splash-logo grid h-28 w-44 place-items-center rounded-[34px] bg-white p-3.5 shadow-[0_18px_40px_rgba(76,34,168,0.22)]">
          <img src="./teams/lsdf-mix/logo.png" alt="LSDF" className="max-h-full max-w-full object-contain" />
        </div>
        <h1 className="pu-splash-1 mt-6 text-[32px] leading-[1.1] font-black tracking-tight text-pu-ink">
          Pocket Ultimate
        </h1>
        <p className="pu-splash-2 mt-1.5 text-[15px] font-extrabold text-pu-mut">
          {tr('Carte e frisbee', 'Cards and frisbee')}
        </p>
        <div className="pu-splash-3 mt-10 h-2.5 w-44 overflow-hidden rounded-full bg-pu-tint">
          <i className="pu-splash-bar block h-full rounded-full bg-gradient-to-r from-pu-pur2 to-pu-gold" />
        </div>
        <small className="pu-splash-3 mt-2.5 text-xs font-extrabold text-pu-mut">
          {tr('Caricamento…', 'Loading…')}
        </small>
      </div>
    </div>
  );
};
