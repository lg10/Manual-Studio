import {
  useEffect,
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type RefObject,
} from "react";
import type { Panel, PanelHit, Project, Side } from "../types";
import { ROLE_LABELS, isBook, pagePanels, panelsOn } from "../types";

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

/** 滚轮下的缩放基准：优先取光标所在的画板，其次取距离最近的画板。 */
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

function targetAt(el: HTMLElement, x: number, y: number): Element | null {
  const cards = el.querySelectorAll(".sheet, .page-thumb");
  let node: Element | null = document.elementFromPoint(x, y);
  while (node && node !== el) {
    if (node.classList.contains("sheet") || node.classList.contains("page-thumb")) {
      return node;
    }
    node = node.parentElement;
  }
  let best: Element | null = null;
  let bestDistance = Infinity;
  cards.forEach((card) => {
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

function useCanvasZoom(
  ref: RefObject<HTMLDivElement | null>,
  zoom: number,
  onZoom: (next: number) => void,
) {
  const zoomRef = useRef(zoom);
  const onZoomRef = useRef(onZoom);
  const lastZoom = useRef(zoom);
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
      const target = targetAt(el, x, y);
      anchor.current = target ? anchorAt(target, x, y) : null;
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
      const target = targetAt(el, clientX, clientY);
      anchor.current = target ? anchorAt(target, clientX, clientY) : null;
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
  }, [ref]);

  useLayoutEffect(() => {
    const el = ref.current;
    const previous = lastZoom.current;
    if (!el || previous === zoom) return;
    lastZoom.current = zoom;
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
    if (!el) return;
    const id = requestAnimationFrame(() => {
      const rect = el.getBoundingClientRect();
      const target = targetAt(el, rect.left + rect.width / 2, rect.top + rect.height / 2);
      center.current = {
        zoom: zoomRef.current,
        target,
        rect: target?.getBoundingClientRect() ?? null,
      };
    });
    return () => cancelAnimationFrame(id);
  }, [ref, zoom]);
}

function hitBand(
  hit: PanelHit,
  trimW: number,
  trimH: number,
): CSSProperties {
  return {
    left: `${(hit.x_mm / trimW) * 100}%`,
    top: `${(hit.y_mm / trimH) * 100}%`,
    width: `${(hit.w_mm / trimW) * 100}%`,
    height: `${(hit.h_mm / trimH) * 100}%`,
  };
}

function hitLabel(hit: PanelHit): string {
  if (hit.kind === "kicker") return "定位眉题";
  if (hit.kind === "heading") return "定位标题";
  return `定位内容块 ${hit.index + 1}`;
}

export default function FlatView({
  project,
  textures,
  hits,
  selected,
  marks,
  loading,
  zoom,
  onZoom,
  onSelect,
  onHit,
}: {
  project: Project;
  textures: string[] | null;
  hits: PanelHit[];
  selected: number;
  marks: boolean;
  loading: boolean;
  zoom: number;
  onZoom: (next: number) => void;
  onSelect: (panel: Panel) => void;
  onHit: (hit: PanelHit) => void;
}) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  useCanvasZoom(scrollRef, zoom, onZoom);

  if (isBook(project.format)) {
    const pages = pagePanels(project.format);
    const { trim_w_mm: trimW, trim_h_mm: trimH } = project.format;
    return (
      <div
        ref={scrollRef}
        className="page-grid"
        style={{
          gridTemplateColumns: `repeat(auto-fill, minmax(${Math.round(168 * zoom)}px, 1fr))`,
        }}
      >
        {pages.map((panel, index) => (
          <button
            key={panel.id}
            className={`page-card ${selected === panel.id ? "active" : ""} ${
              !textures && loading ? "is-loading" : ""
            }`}
            onClick={() => onSelect(panel)}
          >
            <div
              className="page-thumb"
              style={{
                aspectRatio: `${trimW} / ${trimH}`,
              }}
            >
              {textures?.[index] ? (
                <img src={textures[index]} alt={`第 ${index + 1} 页`} draggable={false} />
              ) : (
                <span className="page-empty">{loading ? "排版中…" : "待排版"}</span>
              )}
              {marks && <span className="page-number">{index + 1}</span>}
              {hits
                .filter((hit) => hit.page === index)
                .map((hit) => (
                  <span
                    key={`${hit.panel_id}-${hit.kind}-${hit.index}`}
                    className="block-hit"
                    style={hitBand(hit, trimW, trimH)}
                    data-label={hitLabel(hit)}
                    onClick={(event) => {
                      event.stopPropagation();
                      onHit(hit);
                    }}
                  />
                ))}
            </div>
            <div className="page-meta">
              <strong>第 {index + 1} 页</strong>
              <span>{ROLE_LABELS[panel.role]}</span>
            </div>
          </button>
        ))}
      </div>
    );
  }

  return (
    <div ref={scrollRef} className="sheets">
      <Sheet
        project={project}
        side="Outside"
        page={0}
        texture={textures?.[0]}
        hits={hits}
        selected={selected}
        marks={marks}
        loading={loading}
        zoom={zoom}
        onSelect={onSelect}
        onHit={onHit}
      />
      <Sheet
        project={project}
        side="Inside"
        page={1}
        texture={textures?.[1]}
        hits={hits}
        selected={selected}
        marks={marks}
        loading={loading}
        zoom={zoom}
        onSelect={onSelect}
        onHit={onHit}
      />
    </div>
  );
}

function Sheet({
  project,
  side,
  page,
  texture,
  hits,
  selected,
  marks,
  loading,
  zoom,
  onSelect,
  onHit,
}: {
  project: Project;
  side: Side;
  page: number;
  texture?: string;
  hits: PanelHit[];
  selected: number;
  marks: boolean;
  loading: boolean;
  zoom: number;
  onSelect: (panel: Panel) => void;
  onHit: (hit: PanelHit) => void;
}) {
  const format = project.format;
  const panels = panelsOn(format, side);
  const pageHits = hits.filter((hit) => hit.page === page);
  const cell = (panel: Panel) => {
    const h = panel.h_mm ?? 0;
    const y = panel.y_mm ?? 0;
    const top = h > 0 ? (y / format.trim_h_mm) * 100 : 0;
    const height = h > 0 ? (h / format.trim_h_mm) * 100 : 100;
    return {
      top: `${top}%`,
      height: `${height}%`,
      left: `${(panel.x_mm / format.trim_w_mm) * 100}%`,
      width: `${(panel.w_mm / format.trim_w_mm) * 100}%`,
    };
  };
  return (
    <div className="sheet-wrap" style={{ width: `${zoom * 100}%` }}>
      <div className="sheet-head" style={{ width: `min(100%, ${980 * zoom}px)` }}>
        <span>{side === "Outside" ? "外面 · 印刷面 1" : "里面 · 印刷面 2"}</span>
        <span>
          展开 {format.trim_w_mm}×{format.trim_h_mm} mm
        </span>
      </div>
      <div
        className={`sheet ${!texture && loading ? "is-loading" : ""}`}
        style={{
          aspectRatio: `${format.trim_w_mm} / ${format.trim_h_mm}`,
          width: `min(100%, ${980 * zoom}px)`,
        }}
      >
        {texture && <img src={texture} alt={`${side} 版面`} draggable={false} />}
        {!texture && loading && (
          <div className="sheet-loading">
            <span className="spinner" />
            <strong>正在排版当前版式…</strong>
            <span>Typst 引擎生成印刷样张后可点击画板</span>
          </div>
        )}
        {panels.map((panel) => (
          <button
            key={panel.id}
            className={`hit ${selected === panel.id ? "active" : ""}`}
            style={cell(panel)}
            onClick={() => onSelect(panel)}
          >
            <span>{ROLE_LABELS[panel.role]}</span>
          </button>
        ))}
        {pageHits.map((hit) => (
          <span
            key={`${hit.panel_id}-${hit.kind}-${hit.index}`}
            className="block-hit"
            style={hitBand(hit, format.trim_w_mm, format.trim_h_mm)}
            data-label={hitLabel(hit)}
            onClick={() => onHit(hit)}
          />
        ))}
        {marks &&
          panels.map((panel) => (
            <span
              key={`mark-${panel.id}`}
              className="panel-mark"
              style={cell(panel)}
            >
              {panel.reading_index + 1}
            </span>
          ))}
      </div>
    </div>
  );
}
