import React, { useEffect, useMemo, useRef, useState } from 'react';
import { drawCard, isCardArtReady, loadTeamCardArt } from '../art/cardArt';
import { getCast } from '../art/casts';
import { getFaceImage, loadFaceImage } from '../art/faceImages';
import { toKit } from '../art/paint';
import type { CardTypeId } from '../engine/types';
import type { TeamConfig } from '../teams';

interface PaintedCardProps {
  cardId: CardTypeId;
  team: TeamConfig;
  /** Volto ritagliato da mettere sulla testa */
  face?: string;
  className?: string;
  /** The pictures could not be downloaded */
  onError?: () => void;
}

/** The drawing of a card in team colours, painted again whenever its box changes shape. */
export const PaintedCard: React.FC<PaintedCardProps> = ({ cardId, team, face, className = '', onError }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cast = getCast(team.id);
  // Only asks for a new look once a download ends
  const [, setLoaded] = useState(0);
  const ready = isCardArtReady(cast);
  const faceImage = face ? getFaceImage(face) : undefined;
  const { main, shorts, accent } = toKit(team);
  const kit = useMemo(() => ({ main, shorts, accent }), [main, shorts, accent]);
  const failed = useRef(onError);
  useEffect(() => {
    failed.current = onError;
  });

  useEffect(() => {
    if (ready) return;
    let mounted = true;
    loadTeamCardArt(cast).then(
      () => mounted && setLoaded((n) => n + 1),
      () => mounted && failed.current?.(),
    );
    return () => {
      mounted = false;
    };
  }, [ready, cast]);

  useEffect(() => {
    if (!face || faceImage) return;
    let mounted = true;
    loadFaceImage(face).then(
      () => mounted && setLoaded((n) => n + 1),
      () => {
        // Senza volto resta il disegno normale
      },
    );
    return () => {
      mounted = false;
    };
  }, [face, faceImage]);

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
      drawCard(g, w, h, cardId, kit, cast, faceImage);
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
  }, [ready, cardId, kit, cast, faceImage]);

  return <canvas ref={canvasRef} aria-hidden className={`block h-full w-full ${className}`} />;
};
