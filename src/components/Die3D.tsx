import React from 'react';
import { motion } from 'framer-motion';
import { tr } from '../i18n';

interface Die3DProps {
  value: number;
  size?: number;
  highlight?: 'neutral' | 'success' | 'fail';
  /** Tumbles for this long before stopping on the value */
  rollMs?: number;
  /** The tumble is over */
  landed?: boolean;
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
  size = 64,
  highlight = 'neutral',
  rollMs = 0,
  landed = rollMs === 0,
}) => {
  const target = FACE_TARGET_ROTATION[value] ?? FACE_TARGET_ROTATION[1];
  const half = size / 2;
  const seconds = rollMs / 1000;
  // More time, more spins, but slow enough to follow the faces
  const spins = Math.max(2, Math.round(seconds * 1.4));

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
      className="relative flex shrink-0 items-center justify-center select-none"
      style={{ width: size, height: size, perspective: size * 8 }}
      // While it tumbles nobody should know the result, screen readers included
      aria-label={landed ? tr(`Dado: ${value}`, `Die: ${value}`) : tr('Il dado rotola', 'The die is rolling')}
      role="img"
    >
      <motion.div
        className="relative"
        style={{ width: size, height: size, transformStyle: 'preserve-3d' }}
        initial={
          rollMs
            ? { rotateX: target.rx - 360 * spins - 70, rotateY: target.ry - 360 * spins + 50 }
            : false
        }
        animate={{ rotateX: target.rx, rotateY: target.ry }}
        // Fast at first, then slower and slower: the last face takes its time
        transition={{ duration: seconds, ease: [0.16, 0.62, 0.3, 1] }}
      >
        {faces.map((face) => (
          <div
            key={face.num}
            className={`absolute inset-0 grid grid-cols-3 grid-rows-3 border border-slate-300/80 bg-gradient-to-br from-white via-slate-100 to-slate-200 shadow-inner ${ringClass}`}
            style={{
              transform: face.transform,
              backfaceVisibility: 'hidden',
              padding: size * 0.13,
              borderRadius: size * 0.18,
            }}
          >
            {Array.from({ length: 9 }, (_, cell) => (
              <div key={cell} className="flex items-center justify-center">
                {PIPS_BY_FACE[face.num].includes(cell) && (
                  <span
                    className={`block shrink-0 rounded-full shadow-inner ${face.num === 1 ? 'bg-rose-600' : 'bg-slate-900'}`}
                    style={{
                      width: size * (face.num === 1 ? 0.28 : 0.2),
                      height: size * (face.num === 1 ? 0.28 : 0.2),
                    }}
                  />
                )}
              </div>
            ))}
          </div>
        ))}
      </motion.div>
    </div>
  );
};
