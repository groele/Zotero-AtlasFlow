import { useEffect, useLayoutEffect, useRef } from 'react';
import type { ViewportTransform } from '../../core/model/types';

type Point = { x: number; y: number };
type Gesture =
  | { kind: 'pan'; offset: Point }
  | { kind: 'pinch'; start: ViewportTransform; center: Point; distance: number; origin: Point };

function zoomAround(start: ViewportTransform, factor: number, anchor: Point, destination = anchor) {
  const scale = Math.min(Math.max(start.scale * factor, 0.05), 3);
  return {
    x: destination.x - (anchor.x - start.x) * (scale / start.scale),
    y: destination.y - (anchor.y - start.y) * (scale / start.scale),
    scale,
  };
}

function midpoint(a: Touch, b: Touch, origin: Point): Point {
  return { x: (a.clientX + b.clientX) / 2 - origin.x, y: (a.clientY + b.clientY) / 2 - origin.y };
}

export function bindCanvasGestures(
  el: HTMLDivElement,
  view: { current: ViewportTransform },
  onViewportChange: (vp: ViewportTransform) => void,
  zoomStep: number,
) {
  const lifecycle = new AbortController();
  const signal = lifecycle.signal;
  let gesture: Gesture | undefined;

  // Several native wheel/touch events can arrive before React commits. Start
  // each event from the last requested transform rather than a stale render.
  const apply = (next: ViewportTransform) => {
    view.current = next;
    onViewportChange(next);
  };

  el.addEventListener('wheel', e => {
    e.preventDefault();
    const current = view.current;
    if (e.ctrlKey || e.metaKey) {
      if (!e.deltaY) return;
      const rect = el.getBoundingClientRect();
      const factor = e.deltaY < 0 ? 1 + zoomStep : 1 / (1 + zoomStep);
      const next = zoomAround(current, factor, { x: e.clientX - rect.left, y: e.clientY - rect.top });
      if (next.scale !== current.scale) apply(next);
    } else {
      // Gecko can supply wheel deltas in lines or pages instead of CSS pixels.
      const unit = e.deltaMode === 1 ? 16 : 1;
      apply({
        x: current.x - e.deltaX * (e.deltaMode === 2 ? el.clientWidth : unit),
        y: current.y - e.deltaY * (e.deltaMode === 2 ? el.clientHeight : unit),
        scale: current.scale,
      });
    }
  }, { passive: false, signal });

  function begin(touches: TouchList) {
    const [a, b] = touches;
    if (touches.length === 1) {
      gesture = { kind: 'pan', offset: { x: a.clientX - view.current.x, y: a.clientY - view.current.y } };
    } else if (touches.length === 2) {
      const rect = el.getBoundingClientRect();
      const origin = { x: rect.left, y: rect.top };
      gesture = {
        kind: 'pinch', start: view.current, origin, center: midpoint(a, b, origin),
        distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1,
      };
    } else {
      gesture = undefined;
    }
  }

  el.addEventListener('touchstart', e => {
    const target = e.target as HTMLElement | null;
    const isCanvasBg = target === el || target?.classList?.contains('canvas-background') ||
      target?.tagName?.toLowerCase() === 'svg' || target?.id === 'canvas-svg-layer';
    if (isCanvasBg || gesture) begin(e.touches);
  }, { passive: true, signal });

  el.addEventListener('touchmove', e => {
    if (!gesture) return;
    const [a, b] = e.touches;
    if (gesture.kind === 'pinch' && e.touches.length === 2) {
      if (e.cancelable) e.preventDefault();
      const distance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      apply(zoomAround(gesture.start, distance / gesture.distance, gesture.center, midpoint(a, b, gesture.origin)));
    } else if (gesture.kind === 'pan' && e.touches.length === 1) {
      if (e.cancelable) e.preventDefault();
      apply({ x: a.clientX - gesture.offset.x, y: a.clientY - gesture.offset.y, scale: view.current.scale });
    }
  }, { passive: false, signal });

  // Re-anchor the remaining finger after a pinch, without jumping or freezing.
  el.addEventListener('touchend', e => { if (gesture) begin(e.touches); }, { passive: true, signal });
  el.addEventListener('touchcancel', () => { gesture = undefined; }, { passive: true, signal });
  return () => lifecycle.abort();
}

export const useCanvasTouch = (
  containerRef: { current: HTMLDivElement | null },
  viewport: ViewportTransform,
  onViewportChange: (vp: ViewportTransform) => void,
  zoomStep = 0.15,
) => {
  const view = useRef(viewport);
  useLayoutEffect(() => { view.current = viewport; }, [viewport]);
  useEffect(() => {
    const el = containerRef.current;
    if (el) return bindCanvasGestures(el, view, onViewportChange, zoomStep);
  }, [containerRef, onViewportChange, zoomStep]);
};
