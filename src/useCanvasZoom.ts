import {
  useEffect,
  useLayoutEffect,
  useRef,
  type RefObject,
} from "react";

/** 光标锚定缩放：滚轮缩放与 WebKit 双指捏合共用，普通滚轮保持原生平移。 */
interface ZoomAnchor {
  target: Element;
  /** 光标在目标元素内的相对位置（0–1） */
  u: number;
  v: number;
  x: number;
  y: number;
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

function anchorAt(target: Element, x: number, y: number): ZoomAnchor {
  const rect = target.getBoundingClientRect();
  return {
    target,
    u: clamp01((x - rect.left) / Math.max(1, rect.width)),
    v: clamp01((y - rect.top) / Math.max(1, rect.height)),
    x,
    y,
  };
}

function targetAt(el: HTMLElement, selector: string, x: number, y: number): Element | null {
  let node: Element | null = document.elementFromPoint(x, y);
  while (node && node !== el) {
    if (node.matches(selector)) return node;
    node = node.parentElement;
  }
  let best: Element | null = null;
  let bestDistance = Infinity;
  el.querySelectorAll(selector).forEach((card) => {
    const r = card.getBoundingClientRect();
    const dx = Math.max(r.left - x, 0, x - r.right);
    const dy = Math.max(r.top - y, 0, y - r.bottom);
    const distance = dx * dx + dy * dy;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = card;
    }
  });
  return best;
}

/**
 * 画布缩放：⌘/Ctrl+滚轮（及触控板捏合）缩放，缩放后保持光标下的版面位置不动。
 * `selector` 用于锚定缩放基准元素；`anchor: false` 时只缩放不滚动（预览需要始终居中）。
 */
export function useCanvasZoom(
  ref: RefObject<HTMLDivElement | null>,
  zoom: number,
  onZoom: (next: number) => void,
  selector = ".sheet, .page-thumb",
  { anchor: anchored = true }: { anchor?: boolean } = {},
) {
  const zoomRef = useRef(zoom);
  const onZoomRef = useRef(onZoom);
  const anchorRef = useRef(anchored);
  const lastZoom = useRef(zoom);
  anchorRef.current = anchored;
  const anchor = useRef<ZoomAnchor | null>(null);
  // 工具栏按钮没有指针位置，用画面中心对应的元素做锚点。
  const center = useRef<{ zoom: number; target: Element | null; rect: DOMRect | null }>({
    zoom,
    target: null,
    rect: null,
  });
  zoomRef.current = zoom;
  onZoomRef.current = onZoom;

  const applyAnchor = (el: HTMLElement, spot: ZoomAnchor) => {
    if (!el.contains(spot.target)) return;
    const rect = spot.target.getBoundingClientRect();
    el.scrollLeft += rect.left + spot.u * rect.width - spot.x;
    el.scrollTop += rect.top + spot.v * rect.height - spot.y;
  };

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let gestureBase: number | null = null;
    let gestureAt = 0;

    const zoomAt = (x: number, y: number, next: number) => {
      if (anchorRef.current) {
        const target = targetAt(el, selector, x, y);
        anchor.current = target ? anchorAt(target, x, y) : null;
      }
      onZoomRef.current(next);
    };

    const handleWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      // WebKit 捏合同时会派发 gesture 事件，避免同一手势缩放两次。
      if (gestureAt > 0 && performance.now() - gestureAt < 500) return;
      event.preventDefault();
      zoomAt(
        event.clientX,
        event.clientY,
        zoomRef.current * Math.exp(-event.deltaY * 0.0025),
      );
    };
    const handleGestureStart = (event: Event) => {
      event.preventDefault();
      gestureAt = performance.now();
      gestureBase = zoomRef.current;
      const { clientX, clientY } = event as Event & {
        clientX: number;
        clientY: number;
      };
      if (anchorRef.current) {
        const target = targetAt(el, selector, clientX, clientY);
        anchor.current = target ? anchorAt(target, clientX, clientY) : null;
      }
    };
    const handleGestureChange = (event: Event) => {
      event.preventDefault();
      gestureAt = performance.now();
      const { scale } = event as Event & { scale: number };
      if (gestureBase == null || !Number.isFinite(scale)) return;
      onZoomRef.current(gestureBase * scale);
    };
    const handleGestureEnd = () => {
      gestureBase = null;
    };
    const handleScroll = () => {
      const snapshot = center.current;
      if (snapshot.target) snapshot.rect = snapshot.target.getBoundingClientRect();
    };

    el.addEventListener("wheel", handleWheel, { passive: false });
    el.addEventListener("gesturestart", handleGestureStart as EventListener);
    el.addEventListener("gesturechange", handleGestureChange as EventListener);
    el.addEventListener("gestureend", handleGestureEnd as EventListener);
    el.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      el.removeEventListener("wheel", handleWheel);
      el.removeEventListener("gesturestart", handleGestureStart as EventListener);
      el.removeEventListener("gesturechange", handleGestureChange as EventListener);
      el.removeEventListener("gestureend", handleGestureEnd as EventListener);
      el.removeEventListener("scroll", handleScroll);
    };
  }, [ref, selector]);

  useLayoutEffect(() => {
    const el = ref.current;
    const previous = lastZoom.current;
    if (!el || previous === zoom) return;
    lastZoom.current = zoom;
    if (!anchorRef.current) return;
    const spot = anchor.current;
    anchor.current = null;
    if (spot) {
      applyAnchor(el, spot);
      return;
    }
    const snapshot = center.current;
    if (snapshot.target && snapshot.rect && snapshot.zoom === previous) {
      const rect = el.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      applyAnchor(el, {
        target: snapshot.target,
        u: clamp01((x - snapshot.rect.left) / Math.max(1, snapshot.rect.width)),
        v: clamp01((y - snapshot.rect.top) / Math.max(1, snapshot.rect.height)),
        x,
        y,
      });
      return;
    }
    const style = getComputedStyle(el);
    const padX = parseFloat(style.paddingLeft) || 0;
    const padY = parseFloat(style.paddingTop) || 0;
    const contentX = (el.scrollLeft + el.clientWidth / 2 - padX) / previous;
    const contentY = (el.scrollTop + el.clientHeight / 2 - padY) / previous;
    el.scrollLeft = contentX * zoom + padX - el.clientWidth / 2;
    el.scrollTop = contentY * zoom + padY - el.clientHeight / 2;
  }, [zoom, ref]);

  useEffect(() => {
    const el = ref.current;
    if (!el || !anchorRef.current) return;
    const id = requestAnimationFrame(() => {
      const rect = el.getBoundingClientRect();
      const target = targetAt(
        el,
        selector,
        rect.left + rect.width / 2,
        rect.top + rect.height / 2,
      );
      center.current = {
        zoom: zoomRef.current,
        target,
        rect: target?.getBoundingClientRect() ?? null,
      };
    });
    return () => cancelAnimationFrame(id);
  }, [ref, zoom, selector]);
}
