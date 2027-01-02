import React, { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { motion } from 'framer-motion';
import type { SelectedCard } from '../components/gameText';
import type { PublicPlayerView } from '../engine/types';
import type { TeamConfig } from '../teams';
import { prefersReducedMotion } from '../useMediaQuery';
import { CardFace } from './CardFace';

/** The card drawn with two left arrives once the action has been resolved, not while it is being played. */
export const DRAW_DELAY_MS = 1300;
const EASE_OUT = [0.23, 1, 0.32, 1] as const;
const EASE_IN_OUT = [0.77, 0, 0.175, 1] as const;

interface Point {
  x: number;
  y: number;
}

export interface Flight {
  item: SelectedCard;
  from: Point;
  mid: Point;
  to: Point;
  w: number;
  h: number;
  /** Size while it sits on the deck, and while it is shown in the middle */
  k0: number;
  kc: number;
  rot: number;
  /** A single card stops in the middle, face up, so that one can see what it is */
  big: boolean;
  delay: number;
}

type Deck = 'offense' | 'defense';

/**
 * Cards drawn during a point are kept out of my hand until the action is over, then they fly
 * from their deck to the hand. `blocked`: something covers the table, wait.
 */
export function useDraws(view: PublicPlayerView, blocked: boolean, shownDeck: Deck, root: RefObject<HTMLElement | null>) {
  const me = view.myIndex;
  const seen = useRef(new Map<number, Set<string>>());
  /** uid -> when it may arrive; null while the action that made me draw is still going */
  const due = useRef(new Map<string, number | null>());
  const [tick, setTick] = useState(0);
  const [arriving, setArriving] = useState<ReadonlySet<string>>(new Set());
  const [flights, setFlights] = useState<Flight[]>([]);

  // The hand I see for the first time is already mine: nothing to draw
  if (!seen.current.has(me)) {
    seen.current.set(me, new Set([...view.myHand.offense, ...view.myHand.defense].map((c) => c.uid)));
  }
  let known = seen.current.get(me)!;
  const all: SelectedCard[] = [
    ...view.myHand.offense.map((card): SelectedCard => ({ deck: 'offense', card })),
    ...view.myHand.defense.map((card): SelectedCard => ({ deck: 'defense', card })),
  ];
  // New deal (rematch): none of the cards I knew is left, so nothing is being drawn
  if (all.length && !all.some((i) => known.has(i.card.uid))) {
    known = new Set(all.map((i) => i.card.uid));
    seen.current.set(me, known);
    due.current.clear();
  }
  const hiddenItems = all.filter((item) => !known.has(item.card.uid));
  const hidden = new Set(hiddenItems.map((item) => item.card.uid));
  const hiddenByDeck = { offense: hiddenItems.filter((i) => i.deck === 'offense').length, defense: hiddenItems.filter((i) => i.deck === 'defense').length };

  // When may each hidden card arrive
  useEffect(() => {
    const now = Date.now();
    const pending = !!view.pendingOffenseCard;
    for (const uid of hidden) {
      const current = due.current.get(uid);
      if (current === undefined) due.current.set(uid, pending ? null : now + DRAW_DELAY_MS);
      else if (current === null && !pending) due.current.set(uid, now + DRAW_DELAY_MS);
    }
    for (const uid of [...due.current.keys()]) if (!hidden.has(uid)) due.current.delete(uid);
    setTick((t) => t + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  const busy = arriving.size > 0 || flights.length > 0;
  useEffect(() => {
    if (busy || blocked) return;
    const times = [...hidden].map((uid) => due.current.get(uid)).filter((t): t is number => typeof t === 'number');
    if (!times.length) return;
    const timer = window.setTimeout(() => {
      const now = Date.now();
      const ids = [...hidden].filter((uid) => {
        const t = due.current.get(uid);
        return typeof t === 'number' && t <= now;
      });
      if (!ids.length) {
        setTick((t) => t + 1);
        return;
      }
      ids.forEach((uid) => {
        known.add(uid);
        due.current.delete(uid);
      });
      const fly = ids.filter((uid) => all.find((i) => i.card.uid === uid)?.deck === shownDeck);
      if (fly.length && !prefersReducedMotion() && view.phase !== 'GAME_OVER') setArriving(new Set(fly));
      else setTick((t) => t + 1);
    }, Math.max(0, Math.min(...times) - Date.now()));
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy, blocked, tick, view, shownDeck]);

  // The arriving cards are in the hand but invisible: measure where they will land
  useLayoutEffect(() => {
    if (!arriving.size) return;
    const el = root.current;
    if (!el) {
      setArriving(new Set());
      return;
    }
    const box = el.getBoundingClientRect();
    const scale = box.width / el.offsetWidth || 1;
    const centre = (r: DOMRect): Point => ({ x: (r.left + r.width / 2 - box.left) / scale, y: (r.top + r.height / 2 - box.top) / scale });
    const big = arriving.size === 1;
    const list: Flight[] = [];
    [...arriving].forEach((uid, i) => {
      const item = all.find((it) => it.card.uid === uid);
      const card = el.querySelector<HTMLElement>(`[data-hand-uid="${uid}"]`);
      const pile = item && el.querySelector<HTMLElement>(`[data-pile="${item.deck}"]`);
      if (!item || !card || !pile) return;
      const w = card.offsetWidth;
      const h = card.offsetHeight;
      const rot = Number(/rotate\((-?[\d.]+)deg\)/.exec(card.style.transform)?.[1] ?? 0);
      list.push({
        item,
        from: centre(pile.getBoundingClientRect()),
        mid: { x: box.width / scale / 2, y: (box.height / scale) * 0.42 },
        to: centre(card.getBoundingClientRect()),
        w,
        h,
        k0: pile.getBoundingClientRect().width / scale / w,
        kc: Math.min(1.55, (box.width / scale) * 0.5 / w),
        rot,
        big,
        delay: big ? 0 : i * 0.14,
      });
    });
    if (!list.length) setArriving(new Set());
    else setFlights(list);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arriving]);

  const landed = useCallback((uid: string) => {
    setFlights((list) => list.filter((f) => f.item.card.uid !== uid));
    setArriving((set) => {
      const next = new Set(set);
      next.delete(uid);
      return next;
    });
  }, []);

  // Never leave a card invisible if an animation does not report back
  useEffect(() => {
    if (!arriving.size) return;
    const timer = window.setTimeout(() => {
      setFlights([]);
      setArriving(new Set());
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [arriving]);

  return { hidden, hiddenByDeck, arriving, flights, landed };
}

const DrawFlight: React.FC<{ flight: Flight; view: PublicPlayerView; team: TeamConfig; onLanded: (uid: string) => void }> = ({ flight: f, view, team, onLanded }) => {
  const at = (p: Point) => ({ x: p.x - f.w / 2, y: p.y - f.h / 2 });
  const a = at(f.from);
  const m = at(f.mid);
  const z = at(f.to);
  return (
    <motion.div
      aria-hidden
      data-draw-flight
      className="pointer-events-none absolute top-0 left-0 z-[60]"
      style={{ width: f.w, height: f.h }}
      initial={{ x: a.x, y: a.y, scale: f.k0, rotate: 0 }}
      animate={
        f.big
          ? { x: [a.x, m.x, m.x, z.x], y: [a.y, m.y, m.y, z.y], scale: [f.k0, f.kc, f.kc, 1], rotate: [0, 0, 0, f.rot] }
          : { x: [a.x, z.x], y: [a.y, z.y], scale: [f.k0, 1], rotate: [0, f.rot] }
      }
      transition={
        f.big
          ? { duration: 1.5, times: [0, 0.3, 0.72, 1], ease: [EASE_OUT, 'linear', EASE_IN_OUT], delay: f.delay }
          : { duration: 0.52, ease: EASE_IN_OUT, delay: f.delay }
      }
      onAnimationComplete={() => onLanded(f.item.card.uid)}
    >
      <div className="tabletop-card flex h-full w-full flex-col overflow-hidden rounded-[inherit] shadow-2xl">
        <CardFace view={view} item={f.item} team={team} />
      </div>
    </motion.div>
  );
};

export const DrawFlights: React.FC<{ flights: Flight[]; view: PublicPlayerView; team: TeamConfig; onLanded: (uid: string) => void }> = ({ flights, view, team, onLanded }) => (
  <>
    {flights.map((f) => (
      <DrawFlight key={f.item.card.uid} flight={f} view={view} team={team} onLanded={onLanded} />
    ))}
  </>
);
