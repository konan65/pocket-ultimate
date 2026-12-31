import React, { useEffect, useRef } from 'react';
import { tr } from '../i18n';
import type { TeamConfig } from '../teams';
import { soundEffects } from '../utils/sound';
import { SCENES, SCENE_MS, STAGE_H, STAGE_W, forgetSprites, setBox, type GoalSide } from './scenes';
import type { Goal } from './useGoalCelebration';

interface GoalCelebrationProps {
  goal: Goal;
  teams: readonly [TeamConfig, TeamConfig];
  onDone: () => void;
}

/** With "reduce motion" on, only the final part is shown: no run-up, shaking or flashes. */
const CALM_START = { tuffo: 2000, faccia: 1500, tabellone: 1950, spike: 1700 };

const isHex = (color: string) => /^#[0-9a-f]{6}$/i.test(color);
function toSide({ shortName, colors }: TeamConfig): GoalSide {
  const primary = isHex(colors.primary) ? colors.primary.toLowerCase() : '#dc2626';
  const accent = isHex(colors.accent) ? colors.accent.toLowerCase() : '#fbbf24';
  const secondary = isHex(colors.secondary) ? colors.secondary.toLowerCase() : '#ffffff';
  return {
    tag: shortName.toUpperCase().slice(0, 5),
    // Pure black leaves no room for shadows
    main: primary === '#000000' ? '#2b2b31' : primary,
    shorts: secondary === primary ? accent : secondary,
    accent,
  };
}

/** Full-screen retro celebration, right after a goal. A tap skips it. */
export const GoalCelebration: React.FC<GoalCelebrationProps> = ({ goal, teams, onDone }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const latest = useRef({ teams, onDone });
  useEffect(() => {
    latest.current = { teams, onDone };
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    const g = canvas?.getContext('2d');
    if (!canvas || !g) {
      latest.current.onDone();
      return;
    }
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const from = calm ? CALM_START[goal.scene] : 0;
    const info = {
      team: toSide(latest.current.teams[goal.scorer]),
      rival: toSide(latest.current.teams[goal.scorer === 0 ? 1 : 0]),
      a: goal.before[0],
      b: goal.before[1],
      calm,
    };
    const draw = (t: number) => {
      const width = canvas.clientWidth || 1;
      const height = canvas.clientHeight || 1;
      const fit = Math.min(width / STAGE_W, height / STAGE_H);
      // The pictures are painted for this size: more pixels would only cost battery
      const dpr = Math.min(window.devicePixelRatio || 1, 1.6 / fit, 2);
      const w = Math.round(width * dpr);
      const h = Math.round(height * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const scale = fit * dpr;
      const x = (w / scale - STAGE_W) / 2;
      const y = (h / scale - STAGE_H) / 2;
      setBox(-x, STAGE_W + x, -y, STAGE_H + y);
      g.setTransform(scale, 0, 0, scale, x * scale, y * scale);
      SCENES[goal.scene](g, t, info);
    };
    const stopSound = soundEffects.goal(goal.scene, from);
    const start = performance.now();
    let frame = 0;
    const tick = () => {
      try {
        draw(Math.min(from + performance.now() - start, SCENE_MS));
      } catch {
        // A celebration must never block the match
        latest.current.onDone();
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    tick();
    // Not tied to the frames: they stop while the page is in the background
    const timer = window.setTimeout(() => latest.current.onDone(), SCENE_MS - from);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      stopSound();
      forgetSprites();
      canvas.width = canvas.height = 0;
    };
  }, [goal]);

  const team = teams[goal.scorer];
  const score = `${goal.before[0] + 1}-${goal.before[1]}`;
  return (
    <button
      type="button"
      onClick={onDone}
      aria-label={tr(`Meta di ${team.name}, ${score}. Tocca per continuare`, `Goal by ${team.name}, ${score}. Tap to go on`)}
      className="fixed inset-0 z-[60] block cursor-pointer overflow-hidden bg-slate-950"
    >
      <canvas ref={canvasRef} data-scene={goal.scene} className="block h-full w-full" />
    </button>
  );
};
