import React, { useEffect, useState } from 'react';
import { tr } from '../i18n';

interface Die3DProps {
  value: number | null;
  rollSeq: number;
  size?: number;
  highlight?: 'neutral' | 'success' | 'fail';
}

const FACE_TARGET_ROTATION: Record<number, { rx: number; ry: number }> = {
  1: { rx: 0, ry: 0 },
  2: { rx: -90, ry: 0 },
  3: { rx: 0, ry: -90 },
  4: { rx: 0, ry: 90 },
  5: { rx: 90, ry: 0 },
  6: { rx: 0, ry: 180 },
};

const PIPS_BY_FACE: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

export const Die3D: React.FC<Die3DProps> = ({
  value,
  rollSeq,
  size = 64,
  highlight = 'neutral',
}) => {
  const safeVal = value && value >= 1 && value <= 6 ? value : 1;
  const [rotation, setRotation] = useState(() => FACE_TARGET_ROTATION[safeVal]);
  const [bouncing, setBouncing] = useState(false);

  useEffect(() => {
    const target = FACE_TARGET_ROTATION[safeVal];
    if (rollSeq <= 0) {
      setRotation(target);
      return;
    }

    // Add full 360-degree spins on each new rollSeq so the cube always tumbles visibly
    const spinCycles = 2;
    const parity = rollSeq % 2 === 0 ? 1 : -1;
    setRotation({
      rx: target.rx + 360 * spinCycles * parity,
      ry: target.ry + 360 * spinCycles,
    });
    setBouncing(true);
    const t = window.setTimeout(() => setBouncing(false), 720);
    return () => window.clearTimeout(t);
  }, [rollSeq, safeVal]);

  const half = size / 2;

  const ringClass =
    highlight === 'success'
      ? 'ring-2 ring-emerald-400 shadow-emerald-500/30'
      : highlight === 'fail'
        ? 'ring-2 ring-rose-500 shadow-rose-500/30'
        : 'ring-1 ring-white/20 shadow-black/50';

  const faces: Array<{ num: number; transform: string }> = [
    { num: 1, transform: `rotateY(0deg) translateZ(${half}px)` },
    { num: 2, transform: `rotateX(90deg) translateZ(${half}px)` },
    { num: 3, transform: `rotateY(90deg) translateZ(${half}px)` },
    { num: 4, transform: `rotateY(-90deg) translateZ(${half}px)` },
    { num: 5, transform: `rotateX(-90deg) translateZ(${half}px)` },
    { num: 6, transform: `rotateY(180deg) translateZ(${half}px)` },
  ];

  return (
    <div
      className="relative flex items-center justify-center select-none"
      style={{
        width: size,
        height: size,
        perspective: 360,
      }}
      aria-label={value ? tr(`Dado: ${value}`, `Die: ${value}`) : tr('Dado pronto', 'Die ready')}
    >
      <div
        className={`relative transition-transform duration-700 ease-out ${
          bouncing ? 'scale-110' : 'scale-100'
        }`}
        style={{
          width: size,
          height: size,
          transformStyle: 'preserve-3d',
          transform: `rotateX(${rotation.rx}deg) rotateY(${rotation.ry}deg)`,
        }}
      >
        {faces.map((face) => {
          const pips = PIPS_BY_FACE[face.num];
          return (
            <div
              key={face.num}
              className={`absolute inset-0 grid grid-cols-3 grid-rows-3 gap-1 rounded-xl border border-slate-300/80 bg-gradient-to-br from-white via-slate-100 to-slate-200 p-2 shadow-inner ${ringClass}`}
              style={{
                transform: face.transform,
                backfaceVisibility: 'hidden',
              }}
            >
              {Array.from({ length: 9 }).map((_, cellIdx) => {
                const hasPip = pips.includes(cellIdx);
                const isAce = face.num === 1;
                return (
                  <div
                    key={cellIdx}
                    className="flex items-center justify-center"
                  >
                    {hasPip && (
                      <span
                        className={`block rounded-full shadow-inner ${
                          isAce
                            ? 'h-3.5 w-3.5 bg-rose-600'
                            : 'h-2.5 w-2.5 bg-slate-900'
                        }`}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
};
