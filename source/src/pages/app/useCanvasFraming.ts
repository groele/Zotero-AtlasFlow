import { useCallback, useLayoutEffect, useRef } from 'react';
import type { ViewportTransform } from '../../core/model/types';
import type { AppContext } from './appContext';

type Bounds = { minX: number; maxX: number; minY: number; maxY: number };
type Size = { width: number; height: number };

function fit({width, height}: Size, b: Bounds, minimum: number): ViewportTransform {
  const scale = Math.min(1.15, Math.max(minimum, Math.min(
    (width - Math.min(100, width * .15)) / Math.max(b.maxX - b.minX, 200),
    (height - Math.min(140, height * .25)) / Math.max(b.maxY - b.minY, 200)
  )));
  return { x: (width - (b.minX + b.maxX) * scale) / 2,
           y: (height - (b.minY + b.maxY) * scale) / 2, scale };
}

// Follow the editor's content box, including changes that don't resize the window.
// Keep the user's world-space center after manual navigation or a jump to a node.
export function useCanvasFraming(ctx: AppContext) {
  const { containerRef, setContainerSize, setViewport } = ctx;
  const state = useRef<{bounds?: Bounds; size?: Size; fitted?: ViewportTransform; view?: ViewportTransform}>({});
  useLayoutEffect(() => {
    state.current.bounds = ctx.layout?.bounds;
    state.current.view = ctx.viewport;
  });
  const frame = useCallback((target?: Bounds, minimum = .05, resize = false) => {
    const el = containerRef.current;
    if (!el?.clientWidth || !el.clientHeight) return;
    const size = {width: el.clientWidth, height: el.clientHeight};
    const current = state.current;
    const { size: previous, view, fitted } = current;
    if (resize && previous && previous.width === size.width && previous.height === size.height) return;
    const bounds = target ?? current.bounds;
    if (!bounds) return;
    current.size = size;
    setContainerSize(size);
    if (resize && previous && view && view !== fitted) {
      // A resize notification can arrive again before React commits this view.
      current.view = {...view, x: view.x + (size.width - previous.width) / 2,
        y: view.y + (size.height - previous.height) / 2};
      setViewport(current.view);
      return;
    }
    const next = fit(size, bounds, minimum);
    current.fitted = !target || target === current.bounds ? next : undefined;
    current.view = next;
    setViewport(next);
  }, [containerRef, setContainerSize, setViewport]);

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    // A map opened in a hidden tab may initially have no measurable size.
    // Never reuse the previous map's fit when the tab becomes visible.
    state.current.size = undefined;
    state.current.fitted = undefined;
    frame();
    const update = () => frame(undefined, .05, true);
    const observer = new ResizeObserver(update);
    const lifecycle = new AbortController();
    window.addEventListener('resize', update, { signal: lifecycle.signal });
    document.addEventListener('visibilitychange', update, { signal: lifecycle.signal });
    observer.observe(el);
    return () => { observer.disconnect(); lifecycle.abort(); };
  }, [ctx.doc?.id, containerRef, frame]);
  return frame;
}
