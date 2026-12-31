import React, { useEffect, useMemo, useRef, useState } from 'react';
import { drawCard, isCardArtReady, loadCardArt } from '../art/cardArt';
import { toKit } from '../art/paint';
import type { CardTypeId } from '../engine/types';
import type { TeamConfig } from '../teams';

interface PaintedCardProps {
  cardId: CardTypeId;
  team: TeamConfig;
  className?: string;
  /** The pictures could not be downloaded */
  onError?: () => void;
}

/** The drawing of a card in team colours, painted again whenever its box changes shape. */
export const PaintedCard: React.FC<PaintedCardProps> = ({ cardId, team, className = '', onError }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(isCardArtReady);
  const { main, shorts, accent } = toKit(team);
  const kit = useMemo(() => ({ main, shorts, accent }), [main, shorts, accent]);
  const failed = useRef(onError);
  useEffect(() => {
    failed.current = onError;
  });

  useEffect(() => {
    if (ready) return;
    let mounted = true;
    loadCardArt().then(
      () => mounted && setReady(true),
      () => mounted && failed.current?.(),
    );
    return () => {
      mounted = false;
    };
  }, [ready]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const g = canvas?.getContext('2d');
    if (!ready || !canvas || !g) return;
    const paint = () => {
      // Layout size: cards being dealt are scaled by animations
      const dpr = Math.min(2.5, Math.max(2, window.devicePixelRatio || 1));
      const w = Math.round(canvas.clientWidth * dpr);
      const h = Math.round(canvas.clientHeight * dpr);
      if (!w || !h) return;
      canvas.width = w;
      canvas.height = h;
      drawCard(g, w, h, cardId, kit);
    };
    paint();
    const observer = new ResizeObserver(() => {
      const dpr = Math.min(2.5, Math.max(2, window.devicePixelRatio || 1));
      if (
        canvas.width !== Math.round(canvas.clientWidth * dpr) ||
        canvas.height !== Math.round(canvas.clientHeight * dpr)
      ) {
        paint();
      }
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [ready, cardId, kit]);

  return <canvas ref={canvasRef} aria-hidden className={`block h-full w-full ${className}`} />;
};
