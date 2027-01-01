import React from 'react';
import throwUrl from '../art/sapucThrow.webp';

/** The rare card: a chrome player behind a foil that catches the light. */
export const SapucArt: React.FC<{ className?: string; showName?: boolean }> = ({
  className = '',
  showName = false,
}) => (
  <div className={`sapuc-art relative overflow-hidden ${className}`}>
    <div className="sapuc-rays absolute inset-[-60%]" />
    <img
      src={throwUrl}
      alt=""
      draggable={false}
      className="absolute inset-x-0 top-[3%] mx-auto h-[116%] w-full object-contain object-top drop-shadow-[0_0_10px_rgba(255,255,255,0.65)]"
    />
    <div className="sapuc-foil pointer-events-none absolute inset-0" />
    <div className="sapuc-glare pointer-events-none absolute inset-0" />
    {showName && (
      <span className="absolute inset-x-1.5 bottom-1.5 rounded-md bg-slate-950/85 px-1.5 py-0.5 text-center text-sm font-black tracking-widest text-amber-300 uppercase">
        ★ Sapuc ★
      </span>
    )}
  </div>
);
