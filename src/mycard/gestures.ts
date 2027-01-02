import { useRef, type PointerEvent } from 'react';

interface Point { x: number; y: number }

/** One finger moves, two fingers also zoom. Distances are in the element's own pixels. */
export function useMoveAndPinch(onChange: (move: { dx: number; dy: number; zoom: number }) => void) {
  const fingers = useRef(new Map<number, Point>());
  const centre = (list: Point[]) => ({
    x: list.reduce((s, p) => s + p.x, 0) / list.length,
    y: list.reduce((s, p) => s + p.y, 0) / list.length,
  });
  const spread = (list: Point[]) => (list.length < 2 ? 0 : Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y));
  const end = (e: PointerEvent) => void fingers.current.delete(e.pointerId);
  return {
    onPointerDown: (e: PointerEvent) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    },
    onPointerMove: (e: PointerEvent) => {
      if (!fingers.current.has(e.pointerId)) return;
      const before = [...fingers.current.values()];
      fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const after = [...fingers.current.values()];
      const a = centre(before);
      const b = centre(after);
      onChange({ dx: b.x - a.x, dy: b.y - a.y, zoom: spread(before) ? spread(after) / spread(before) : 1 });
    },
    onPointerUp: end,
    onPointerCancel: end,
  };
}
