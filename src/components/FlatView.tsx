import {
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type {
  Asset,
  BackdropElement,
  Panel,
  PanelBackdrop,
  PanelHit,
  Project,
  Side,
} from "../types";
import { ROLE_LABELS, isBook, pagePanels, panelsOn } from "../types";
import { useCanvasZoom } from "../useCanvasZoom";

export interface ElementSelection {
  panelId: number;
  index: number;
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

function roleMark(panel: Panel): string | null {
  if (panel.role === "FrontCover") return "封面";
  if (panel.role === "BackCover") return "封底";
  return null;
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
  backdropMode = false,
  backdropSelection = null,
  onSelectBackdrop = () => {},
  onBackdropChange = () => {},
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
  backdropMode?: boolean;
  backdropSelection?: ElementSelection | null;
  onSelectBackdrop?: (selection: ElementSelection | null) => void;
  onBackdropChange?: (panelId: number, elements: BackdropElement[]) => void;
}) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  useCanvasZoom(scrollRef, zoom, onZoom);

  const backdropOf = (panelId: number): PanelBackdrop | undefined =>
    project.backgrounds?.find((item) => item.panel_id === panelId);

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
        {pages.map((panel, index) => {
          const mark = roleMark(panel);
          return (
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
                {marks && (
                  <span className={`page-number ${mark ? "role-mark" : ""}`}>
                    {index + 1}
                    {mark && <em>{mark}</em>}
                  </span>
                )}
                {backdropMode && (
                  <BackdropLayer
                    panelW={trimW}
                    panelH={trimH}
                    elements={backdropOf(panel.id)?.elements ?? []}
                    assets={project.assets ?? []}
                    selectedIndex={
                      backdropSelection?.panelId === panel.id
                        ? backdropSelection.index
                        : null
                    }
                    onSelect={(index) =>
                      onSelectBackdrop(
                        index == null ? null : { panelId: panel.id, index },
                      )
                    }
                    onChange={(elements) => onBackdropChange(panel.id, elements)}
                  />
                )}
                {!backdropMode &&
                  hits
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
          );
        })}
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
        backdropMode={backdropMode}
        backdropSelection={backdropSelection}
        onSelectBackdrop={onSelectBackdrop}
        onBackdropChange={onBackdropChange}
        backdropOf={backdropOf}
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
        backdropMode={backdropMode}
        backdropSelection={backdropSelection}
        onSelectBackdrop={onSelectBackdrop}
        onBackdropChange={onBackdropChange}
        backdropOf={backdropOf}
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
  backdropMode,
  backdropSelection,
  onSelectBackdrop,
  onBackdropChange,
  backdropOf,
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
  backdropMode: boolean;
  backdropSelection: ElementSelection | null;
  onSelectBackdrop: (selection: ElementSelection | null) => void;
  onBackdropChange: (panelId: number, elements: BackdropElement[]) => void;
  backdropOf: (panelId: number) => PanelBackdrop | undefined;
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
  const panelHeight = (panel: Panel) =>
    panel.h_mm && panel.h_mm > 0 ? panel.h_mm : format.trim_h_mm;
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
        {backdropMode &&
          panels.map((panel) => (
            <div key={`bd-${panel.id}`} className="backdrop-layer" style={cell(panel)}>
              <BackdropLayer
                panelW={panel.w_mm}
                panelH={panelHeight(panel)}
                elements={backdropOf(panel.id)?.elements ?? []}
                assets={project.assets ?? []}
                selectedIndex={
                  backdropSelection?.panelId === panel.id
                    ? backdropSelection.index
                    : null
                }
                onSelect={(index) =>
                  onSelectBackdrop(index == null ? null : { panelId: panel.id, index })
                }
                onChange={(elements) => onBackdropChange(panel.id, elements)}
              />
            </div>
          ))}
        {!backdropMode &&
          pageHits.map((hit) => (
            <span
              key={`${hit.panel_id}-${hit.kind}-${hit.index}`}
              className="block-hit"
              style={hitBand(hit, format.trim_w_mm, format.trim_h_mm)}
              data-label={hitLabel(hit)}
              onClick={() => onHit(hit)}
            />
          ))}
        {marks &&
          panels.map((panel) => {
            const mark = roleMark(panel);
            return (
              <span
                key={`mark-${panel.id}`}
                className={`panel-mark ${mark ? "role-mark" : ""}`}
                style={
                  {
                    ...cell(panel),
                    "--mark-w": (panel.w_mm / format.trim_w_mm) * 100,
                  } as CSSProperties
                }
              >
                {panel.reading_index + 1}
                {mark && <em>{mark}</em>}
              </span>
            );
          })}
      </div>
    </div>
  );
}

function BackdropLayer({
  panelW,
  panelH,
  elements,
  assets,
  selectedIndex,
  onSelect,
  onChange,
}: {
  panelW: number;
  panelH: number;
  elements: BackdropElement[];
  assets: Asset[];
  selectedIndex: number | null;
  onSelect: (index: number | null) => void;
  onChange: (elements: BackdropElement[]) => void;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [drag, setDrag] = useState<{
    index: number;
    startX: number;
    startY: number;
    x: number;
    y: number;
    scaleX: number;
    scaleY: number;
  } | null>(null);
  const [delta, setDelta] = useState<{ dx: number; dy: number } | null>(null);

  const assetData = (assetId: string) =>
    assets.find((asset) => asset.id === assetId)?.data ?? null;

  const beginDrag = (event: ReactPointerEvent, index: number) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    const host = hostRef.current;
    if (!host) return;
    const rect = host.getBoundingClientRect();
    const element = elements[index];
    onSelect(index);
    setDrag({
      index,
      startX: event.clientX,
      startY: event.clientY,
      x: element.x_mm,
      y: element.y_mm,
      scaleX: panelW / Math.max(1, rect.width),
      scaleY: panelH / Math.max(1, rect.height),
    });
    setDelta(null);
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  };

  const moveDrag = (event: ReactPointerEvent) => {
    if (!drag) return;
    setDelta({
      dx: (event.clientX - drag.startX) * drag.scaleX,
      dy: (event.clientY - drag.startY) * drag.scaleY,
    });
  };

  const endDrag = () => {
    if (drag && delta) {
      const next = elements.slice();
      const element = next[drag.index];
      if (element) {
        next[drag.index] = {
          ...element,
          x_mm: Math.round((drag.x + delta.dx) * 10) / 10,
          y_mm: Math.round((drag.y + delta.dy) * 10) / 10,
        };
        onChange(next);
      }
    }
    setDrag(null);
    setDelta(null);
  };

  return (
    <div
      ref={hostRef}
      className="backdrop-elements"
      onClick={(event) => {
        if (event.target === event.currentTarget) onSelect(null);
      }}
    >
      {elements.map((element, index) => {
        const active = selectedIndex === index;
        const offset =
          drag && drag.index === index && delta
            ? { x: drag.x + delta.dx, y: drag.y + delta.dy }
            : { x: element.x_mm, y: element.y_mm };
        const style: CSSProperties = {
          left: `${(offset.x / Math.max(1, panelW)) * 100}%`,
          top: `${(offset.y / Math.max(1, panelH)) * 100}%`,
          width: `${(element.w_mm / Math.max(1, panelW)) * 100}%`,
        };
        const handlers = {
          onPointerDown: (event: ReactPointerEvent) => beginDrag(event, index),
          onPointerMove: moveDrag,
          onPointerUp: endDrag,
          onPointerCancel: endDrag,
          onClick: (event: ReactMouseEvent) => {
            event.stopPropagation();
            onSelect(index);
          },
        };
        if (element.kind === "image") {
          const src = assetData(element.asset_id);
          return (
            <div
              key={index}
              className={`backdrop-item image ${active ? "active" : ""}`}
              style={{ ...style, height: `${(element.h_mm / Math.max(1, panelH)) * 100}%` }}
              {...handlers}
            >
              {src ? (
                <img src={src} alt="" draggable={false} />
              ) : (
                <span className="backdrop-missing">图片缺失</span>
              )}
            </div>
          );
        }
        const sizeMm = (element.size_pt * 25.4) / 72;
        return (
          <div
            key={index}
            className={`backdrop-item text ${active ? "active" : ""}`}
            style={{
              ...style,
              color: element.color,
              fontSize: `${(sizeMm / Math.max(1, panelW)) * 100}cqw`,
            }}
            {...handlers}
          >
            <span
              style={{
                textAlign: element.align ?? "left",
                display: "block",
                lineHeight: 1.25,
                whiteSpace: "pre-wrap",
              }}
            >
              {element.text}
            </span>
          </div>
        );
      })}
    </div>
  );
}
