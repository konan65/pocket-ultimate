import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import type { PublicPlayerView } from '../engine/types';
import type { TeamPair } from './gameText';
import { describeMoment, type TableMoment } from './tableMoment';

const SHOW_MS = 2200;

interface MomentBannerProps {
  view: PublicPlayerView;
  teams: TeamPair;
  /** Something is covering the table: wait, or nobody would see it */
  covered: boolean;
}

/** Over the field only, and never in the way: cards and buttons keep working meanwhile. */
export const MomentBanner: React.FC<MomentBannerProps> = ({ view, teams, covered }) => {
  const eventId = view.log[0]?.id ?? 0;
  const [seenId, setSeenId] = useState(eventId);
  // Kept apart from the view: a fast opponent must not wipe it before it has been read
  const [moment, setMoment] = useState<(TableMoment & { id: number }) | null>(null);

  if (eventId !== seenId) {
    setSeenId(eventId);
    const next = describeMoment(view, teams);
    if (next) setMoment({ ...next, id: eventId });
    // I have already played: show me the field, where my throw is going
    else if (view.phase === 'DEFENSE_PLAY' && view.attacker === view.myIndex) setMoment(null);
  }

  useEffect(() => {
    if (!moment || covered) return;
    const timer = window.setTimeout(() => setMoment(null), SHOW_MS);
    return () => window.clearTimeout(timer);
  }, [moment, covered]);

  if (!moment || covered) return null;
  return (
    <motion.div
      key={moment.id}
      role="status"
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: [0, 1, 1, 0], scale: [0.8, 1, 1, 1] }}
      transition={{ duration: SHOW_MS / 1000, times: [0, 0.07, 0.88, 1] }}
      className={`pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center rounded-lg px-2 text-center ${
        moment.good ? 'bg-emerald-400 text-slate-950' : 'bg-rose-700 text-white'
      }`}
    >
      <p className="text-3xl leading-none font-black uppercase low:text-2xl short:text-2xl desk:text-6xl">
        {moment.title}
      </p>
      <p className="mt-1.5 text-base leading-tight font-extrabold low:mt-1 low:text-sm short:mt-1 short:text-sm desk:mt-4 desk:text-2xl">
        {moment.effect}
      </p>
      <p className="mt-1 text-xs leading-tight font-semibold desk:mt-2 desk:text-lg">{moment.reason}</p>
    </motion.div>
  );
};
