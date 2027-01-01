import React, { useLayoutEffect, useRef } from 'react';
import { tr } from '../i18n';
import { prefersReducedMotion } from '../useMediaQuery';

interface Die3DProps {
  value: number;
  size?: number;
  highlight?: 'neutral' | 'success' | 'fail';
  /** Tumbles for this long before stopping on the value */
  rollMs?: number;
  /** The tumble is over */
  landed?: boolean;
  /** At rest, but turned a little: it looks like something to pick up */
  tilted?: boolean;
}

type Vec = readonly [number, number, number];

/** Turns that bring each face in front of the viewer, in degrees. */
const FACE_TARGET_ROTATION: Record<number, { rx: number; ry: number }> = {
  1: { rx: 0, ry: 0 },
  2: { rx: -90, ry: 0 },
  3: { rx: 0, ry: -90 },
  4: { rx: 0, ry: 90 },
  5: { rx: 90, ry: 0 },
  6: { rx: 0, ry: 180 },
};

/** For each face: right, down and outward directions on a die that is not turned. */
const FACES: Array<{ num: number; u: Vec; v: Vec; n: Vec }> = [
  { num: 1, u: [1, 0, 0], v: [0, 1, 0], n: [0, 0, 1] },
  { num: 2, u: [1, 0, 0], v: [0, 0, 1], n: [0, -1, 0] },
  { num: 3, u: [0, 0, -1], v: [0, 1, 0], n: [1, 0, 0] },
  { num: 4, u: [0, 0, 1], v: [0, 1, 0], n: [-1, 0, 0] },
  { num: 5, u: [1, 0, 0], v: [0, 0, -1], n: [0, 1, 0] },
  { num: 6, u: [-1, 0, 0], v: [0, 1, 0], n: [0, 0, -1] },
];

const PIPS_BY_FACE: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

const STROKE = { neutral: '#94a3b8', success: '#34d399', fail: '#f43f5e' } as const;

function rotate([x, y, z]: Vec, rx: number, ry: number): Vec {
  const [sx, cx, sy, cy] = [Math.sin(rx), Math.cos(rx), Math.sin(ry), Math.cos(ry)];
  const [x1, z1] = [x * cy + z * sy, z * cy - x * sy];
  return [x1, y * cx - z1 * sx, y * sx + z1 * cx];
}

/**
 * A die in plain SVG: each face is projected here, frame by frame. CSS 3D would be shorter,
 * but Safari cuts or flattens the cube as soon as a shadow or a fade is around it.
 */
export const Die3D: React.FC<Die3DProps> = ({
  value,
  size = 64,
  highlight = 'neutral',
  rollMs = 0,
  landed = rollMs === 0,
  tilted = false,
}) => {
  const faceRefs = useRef<Array<SVGGElement | null>>([]);

  useLayoutEffect(() => {
    const draw = (rxDeg: number, ryDeg: number) => {
      const [rx, ry] = [(rxDeg * Math.PI) / 180, (ryDeg * Math.PI) / 180];
      FACES.forEach(({ u, v, n }, i) => {
        const face = faceRefs.current[i];
        if (!face) return;
        const normal = rotate(n, rx, ry);
        const visible = normal[2] > 0.001;
        face.style.display = visible ? '' : 'none';
        if (!visible) return;
        const right = rotate(u, rx, ry);
        const down = rotate(v, rx, ry);
        face.setAttribute(
          'transform',
          `matrix(${[right[0], right[1], down[0], down[1], normal[0] * 50, normal[1] * 50]
            .map((k) => k.toFixed(4))
            .join(' ')})`,
        );
        // Light comes from the viewer: faces seen at an angle are darker
        face.querySelector('[data-shade]')?.setAttribute('opacity', ((1 - normal[2]) * 0.45).toFixed(3));
      });
    };
    const show = (num: number) => draw(FACE_TARGET_ROTATION[num].rx, FACE_TARGET_ROTATION[num].ry);

    const target = FACE_TARGET_ROTATION[value] ? value : 1;
    if (!rollMs) {
      if (tilted) draw(FACE_TARGET_ROTATION[target].rx - 24, FACE_TARGET_ROTATION[target].ry + 32);
      else show(target);
      return;
    }

    const { rx, ry } = FACE_TARGET_ROTATION[target];
    const turns = Math.max(2, Math.round((rollMs / 1000) * 1.4));
    // "Reduce motion": the die stays still and only its numbers run, slower and slower
    const calm = prefersReducedMotion();
    const changes = Math.round(rollMs / 130);
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / rollMs));
      const eased = 1 - (1 - t) ** 2.6;
      if (calm) {
        const left = Math.ceil((1 - eased) * changes);
        show(((target - 1 + left * 5) % 6) + 1);
      } else {
        const back = 1 - eased;
        draw(rx - (360 * turns + 70) * back, ry - (360 * turns - 50) * back);
      }
      if (t < 1) frame = requestAnimationFrame(step);
    };
    step(start);
    return () => cancelAnimationFrame(frame);
  }, [value, rollMs, tilted]);

  return (
    <svg
      viewBox="-90 -90 180 180"
      width={size * 1.8}
      height={size * 1.8}
      // The drawing is larger than the die, to leave room for its corners while it turns
      style={{ margin: -size * 0.4 }}
      className="block shrink-0 select-none"
      // While it tumbles nobody should know the result, screen readers included
      aria-hidden={tilted || undefined}
      aria-label={landed ? tr(`Dado: ${value}`, `Die: ${value}`) : tr('Il dado rotola', 'The die is rolling')}
      role="img"
    >
      {FACES.map(({ num }, i) => (
        <g
          key={num}
          ref={(el) => {
            faceRefs.current[i] = el;
          }}
        >
          <rect x={-50} y={-50} width={100} height={100} rx={14} fill="#cbd5e1" />
          <rect
            x={-48}
            y={-48}
            width={96}
            height={96}
            rx={14}
            fill="#f8fafc"
            stroke={STROKE[highlight]}
            strokeWidth={highlight === 'neutral' ? 2 : 6}
          />
          {PIPS_BY_FACE[num].map((cell) => (
            <circle
              key={cell}
              cx={((cell % 3) - 1) * 26}
              cy={(Math.floor(cell / 3) - 1) * 26}
              r={num === 1 ? 14 : 10}
              fill={num === 1 ? '#e11d48' : '#0f172a'}
            />
          ))}
          <rect data-shade x={-50} y={-50} width={100} height={100} rx={14} fill="#0f172a" opacity={0} />
        </g>
      ))}
    </svg>
  );
};
