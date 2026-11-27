import { useCallback, useEffect, useRef, useState } from 'react';

const MOUSE_THRESHOLD = 5; // px of movement before a mouse press becomes a drag
const LONG_PRESS_MS = 300; // touch: hold this long to pick a card up (a quick swipe still scrolls)
const TOUCH_SLOP = 10; // px a finger may wander during the long press
const EDGE = 48; // px from the board edge where dragging auto-scrolls

// Drag-and-drop for the application board with mouse and touch. Columns carry data-status;
// `onMove(itemId, status)` is called on drop over a different column. Returns props for cards and
// the board, plus the current drag state for rendering a ghost and highlighting the target column.
export default function useBoardDrag({ boardRef, onMove }) {
  const [drag, setDrag] = useState(null); // { id, label, x, y, over }
  const state = useRef(null);
  const suppressClick = useRef(false);
  const raf = useRef(0);

  const columnAt = (x, y) => document.elementFromPoint(x, y)?.closest('[data-status]')?.getAttribute('data-status') || null;

  const autoScroll = useCallback(() => {
    cancelAnimationFrame(raf.current);
    const step = () => {
      const s = state.current;
      const board = boardRef.current;
      if (!s?.active || !board) return;
      const r = board.getBoundingClientRect();
      const dx = s.x < r.left + EDGE ? -14 : s.x > r.right - EDGE ? 14 : 0;
      if (dx) { board.scrollLeft += dx; setDrag((d) => d && { ...d, over: columnAt(s.x, s.y) }); }
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
  }, [boardRef]);

  const begin = useCallback((s) => {
    s.active = true;
    setDrag({ id: s.id, label: s.label, x: s.x, y: s.y, over: columnAt(s.x, s.y), from: s.from });
    autoScroll();
  }, [autoScroll]);

  const finish = useCallback((commit) => {
    const s = state.current;
    state.current = null;
    clearTimeout(s?.timer);
    cancelAnimationFrame(raf.current);
    if (s?.active) {
      suppressClick.current = true;
      setTimeout(() => { suppressClick.current = false; }, 0);
      const over = columnAt(s.x, s.y);
      if (commit && over && over !== s.from) onMove(s.id, over);
    }
    setDrag(null);
  }, [onMove]);

  // Document-level listeners while a press or drag is in progress.
  useEffect(() => {
    const move = (x, y, e) => {
      const s = state.current;
      if (!s) return;
      s.x = x; s.y = y;
      if (!s.active) {
        const dist = Math.hypot(x - s.startX, y - s.startY);
        if (s.touch) { if (dist > TOUCH_SLOP) { clearTimeout(s.timer); state.current = null; } return; }
        if (dist > MOUSE_THRESHOLD) begin(s); else return;
      }
      if (e?.cancelable) e.preventDefault(); // keep the page from scrolling under a dragged card
      setDrag((d) => d && { ...d, x, y, over: columnAt(x, y) });
    };
    const onPointerMove = (e) => { if (state.current && !state.current.touch && e.pointerId === state.current.pointerId) move(e.clientX, e.clientY, e); };
    const onPointerUp = (e) => { if (state.current && !state.current.touch && e.pointerId === state.current.pointerId) finish(true); };
    const onTouchMove = (e) => { const t = e.touches[0]; if (state.current?.touch && t) move(t.clientX, t.clientY, e); };
    const onTouchEnd = () => { if (state.current?.touch) finish(true); };
    const onKey = (e) => { if (e.key === 'Escape' && state.current) finish(false); };
    document.addEventListener('pointermove', onPointerMove);
    document.addEventListener('pointerup', onPointerUp);
    document.addEventListener('touchmove', onTouchMove, { passive: false });
    document.addEventListener('touchend', onTouchEnd);
    document.addEventListener('touchcancel', onTouchEnd);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerup', onPointerUp);
      document.removeEventListener('touchmove', onTouchMove);
      document.removeEventListener('touchend', onTouchEnd);
      document.removeEventListener('touchcancel', onTouchEnd);
      document.removeEventListener('keydown', onKey);
    };
  }, [begin, finish]);

  const cardProps = useCallback((item, from, label) => ({
    onPointerDown: (e) => {
      if (e.pointerType === 'touch' || e.button !== 0) return;
      state.current = { id: item.id, from, label, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY, touch: false, active: false };
    },
    onTouchStart: (e) => {
      const t = e.touches[0];
      if (!t || e.touches.length > 1) return;
      const s = { id: item.id, from, label, startX: t.clientX, startY: t.clientY, x: t.clientX, y: t.clientY, touch: true, active: false };
      s.timer = setTimeout(() => { if (state.current === s) { begin(s); navigator.vibrate?.(15); } }, LONG_PRESS_MS);
      state.current = s;
    },
    onClickCapture: (e) => { if (suppressClick.current) { e.preventDefault(); e.stopPropagation(); } },
    onContextMenu: (e) => { if (state.current?.touch) e.preventDefault(); },
    'aria-grabbed': drag?.id === item.id ? true : undefined,
  }), [begin, drag?.id]);

  return { drag, cardProps };
}
