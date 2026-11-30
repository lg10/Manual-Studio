import {
  useEffect,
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
  PanelHit,
  Project,
  SheetBackdrop,
  Side,
} from "../types";
import { ROLE_LABELS, isBook, pagePanels, panelsOn } from "../types";
import { useCanvasZoom } from "../useCanvasZoom";
import LogoLoader from "./LogoLoader";

export interface ElementSelection {
  sheet: number;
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
  onBackdropChange?: (sheet: number, elements: BackdropElement[]) => void;
}) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  useCanvasZoom(scrollRef, zoom, onZoom);

  const backdropOf = (sheet: number): SheetBackdrop | undefined =>
    project.backgrounds?.find((item) => item.sheet === sheet);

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
                    sheetW={trimW}
                    sheetH={trimH}
                    elements={backdropOf(index)?.elements ?? []}
                    assets={project.assets ?? []}
                    selectedIndex={
                      backdropSelection?.sheet === index
                        ? backdropSelection.index
                        : null
                    }
                    onSelect={(selectedIndex) =>
                      onSelectBackdrop(
                        selectedIndex == null ? null : { sheet: index, index: selectedIndex },
                      )
                    }
                    onChange={(elements) => onBackdropChange(index, elements)}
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
  onBackdropChange: (sheet: number, elements: BackdropElement[]) => void;
  backdropOf: (sheet: number) => SheetBackdrop | undefined;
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
  // 缩到很小时提示文字不再跟着画板变窄，避免“外面 · 印刷面”被逐字折行。
  const headWidth = Math.max(260, Math.round(980 * zoom));
  return (
    <div
      className={`sheet-wrap ${zoom < 0.45 ? "compact" : ""}`}
      style={{ width: `${zoom * 100}%` }}
    >
      <div className="sheet-head" style={{ width: `min(100%, ${headWidth}px)` }}>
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
            <LogoLoader size={30} />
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
        {backdropMode && (
          <div className="backdrop-layer">
            <BackdropLayer
              sheetW={format.trim_w_mm}
              sheetH={format.trim_h_mm}
              elements={backdropOf(page)?.elements ?? []}
              assets={project.assets ?? []}
              selectedIndex={
                backdropSelection?.sheet === page ? backdropSelection.index : null
              }
              onSelect={(selectedIndex) =>
                onSelectBackdrop(
                  selectedIndex == null ? null : { sheet: page, index: selectedIndex },
                )
              }
              onChange={(elements) => onBackdropChange(page, elements)}
            />
          </div>
        )}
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

type Corner = "nw" | "ne" | "sw" | "se";

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  rotate: number;
}

type Gesture =
  | {
      mode: "move";
      index: number;
      startX: number;
      startY: number;
      scaleX: number;
      scaleY: number;
      base: Box;
    }
  | {
      mode: "resize";
      index: number;
      corner: Corner;
      kind: "image" | "text";
      aspect: number;
      startX: number;
      startY: number;
      scaleX: number;
      scaleY: number;
      base: Box;
    }
  | {
      mode: "rotate";
      index: number;
      base: Box;
      cx: number;
      cy: number;
      start: number;
    };

interface Draft extends Box {
  index: number;
}

const round = (value: number) => Math.round(value * 10) / 10;
const clampDeg = (value: number) => ((value + 540) % 360) - 180;

function boxOf(element: BackdropElement): Box {
  return {
    x: element.x_mm,
    y: element.y_mm,
    w: element.w_mm,
    h: element.kind === "image" ? element.h_mm : 0,
    rotate: element.rotate_deg ?? 0,
  };
}

function BackdropLayer({
  sheetW,
  sheetH,
  elements,
  assets,
  selectedIndex,
  onSelect,
  onChange,
}: {
  sheetW: number;
  sheetH: number;
  elements: BackdropElement[];
  assets: Asset[];
  selectedIndex: number | null;
  onSelect: (index: number | null) => void;
  onChange: (elements: BackdropElement[]) => void;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [gesture, setGesture] = useState<Gesture | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const draftRef = useRef<Draft | null>(null);
  const movedRef = useRef(false);

  const assetData = (assetId: string) =>
    assets.find((asset) => asset.id === assetId)?.data ?? null;

  const hostScale = () => {
    const rect = hostRef.current?.getBoundingClientRect();
    return {
      scaleX: sheetW / Math.max(1, rect?.width ?? 1),
      scaleY: sheetH / Math.max(1, rect?.height ?? 1),
    };
  };

  const beginMove = (event: ReactPointerEvent, index: number) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    const element = elements[index];
    if (!element) return;
    onSelect(index);
    const { scaleX, scaleY } = hostScale();
    const base = boxOf(element);
    movedRef.current = false;
    setGesture({
      mode: "move",
      index,
      startX: event.clientX,
      startY: event.clientY,
      scaleX,
      scaleY,
      base,
    });
    setDraft({ index, ...base });
  };

  const beginResize = (event: ReactPointerEvent, index: number, corner: Corner) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    const element = elements[index];
    if (!element) return;
    onSelect(index);
    const { scaleX, scaleY } = hostScale();
    const base = boxOf(element);
    movedRef.current = false;
    setGesture({
      mode: "resize",
      index,
      corner,
      kind: element.kind,
      aspect: base.h > 0 ? base.w / base.h : 0,
      startX: event.clientX,
      startY: event.clientY,
      scaleX,
      scaleY,
      base,
    });
    setDraft({ index, ...base });
  };

  const beginRotate = (event: ReactPointerEvent, index: number) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    const element = elements[index];
    const item = (event.currentTarget as HTMLElement).parentElement;
    if (!element || !item) return;
    onSelect(index);
    const rect = item.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const base = boxOf(element);
    movedRef.current = false;
    setGesture({
      mode: "rotate",
      index,
      base,
      cx,
      cy,
      start: (Math.atan2(event.clientY - cy, event.clientX - cx) * 180) / Math.PI,
    });
    setDraft({ index, ...base });
  };

  useEffect(() => {
    if (!gesture) return;
    const apply = (next: Draft) => {
      draftRef.current = next;
      setDraft(next);
    };
    const angleOf = (event: PointerEvent) =>
      (Math.atan2(event.clientY - (gesture as Extract<Gesture, { mode: "rotate" }>).cy,
        event.clientX - (gesture as Extract<Gesture, { mode: "rotate" }>).cx) * 180) /
      Math.PI;

    const handleMove = (event: PointerEvent) => {
      if (gesture.mode === "rotate") {
        const delta = clampDeg(angleOf(event) - gesture.start);
        movedRef.current = true;
        apply({
          index: gesture.index,
          ...gesture.base,
          rotate: clampDeg(gesture.base.rotate + delta),
        });
        return;
      }
      const dx = (event.clientX - gesture.startX) * gesture.scaleX;
      const dy = (event.clientY - gesture.startY) * gesture.scaleY;
      if (gesture.mode === "move") {
        movedRef.current = true;
        apply({
          index: gesture.index,
          ...gesture.base,
          x: gesture.base.x + dx,
          y: gesture.base.y + dy,
        });
        return;
      }
      const { base, corner, kind } = gesture;
      const rad = (base.rotate * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      // 把屏幕位移换算到元素自身（未旋转）的坐标轴里。
      const localX = dx * cos + dy * sin;
      const localY = -dx * sin + dy * cos;
      const sx = corner.endsWith("e") ? 1 : -1;
      const sy = corner.startsWith("s") ? 1 : -1;
      movedRef.current = true;

      if (kind === "text") {
        // 文字没有固定高度，只调整换行宽度。
        apply({
          index: gesture.index,
          ...base,
          x: sx < 0 ? base.x + localX : base.x,
          w: Math.max(6, base.w + sx * localX),
        });
        return;
      }

      let w = Math.max(4, base.w + sx * localX);
      let h = Math.max(4, base.h + sy * localY);
      if (event.shiftKey && gesture.aspect > 0) {
        const k = Math.max(w / base.w, h / base.h);
        w = base.w * k;
        h = base.h * k;
      }
      // 旋转后的图片以对角为锚点缩放，拖哪个角就固定对面的角。
      const cx0 = base.x + base.w / 2;
      const cy0 = base.y + base.h / 2;
      const anchorX = cx0 - (cos * sx * base.w) / 2 + (sin * sy * base.h) / 2;
      const anchorY = cy0 - (sin * sx * base.w) / 2 - (cos * sy * base.h) / 2;
      const cx = anchorX + (cos * sx * w) / 2 - (sin * sy * h) / 2;
      const cy = anchorY + (sin * sx * w) / 2 + (cos * sy * h) / 2;
      apply({
        index: gesture.index,
        ...base,
        x: cx - w / 2,
        y: cy - h / 2,
        w,
        h,
      });
    };

    const handleUp = () => {
      const next = draftRef.current;
      if (movedRef.current && next) {
        const list = elements.slice();
        const current = list[next.index];
        if (current) {
          const geometry = {
            x_mm: round(next.x),
            y_mm: round(next.y),
            w_mm: round(next.w),
            rotate_deg: round(next.rotate),
          };
          list[next.index] =
            current.kind === "image"
              ? { ...current, ...geometry, h_mm: round(next.h) }
              : { ...current, ...geometry };
          onChange(list);
        }
      }
      draftRef.current = null;
      setGesture(null);
      setDraft(null);
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
    };
  }, [gesture, elements, onChange]);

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
        const box =
          draft && draft.index === index ? draft : boxOf(element);
        const style: CSSProperties = {
          left: `${(box.x / Math.max(1, sheetW)) * 100}%`,
          top: `${(box.y / Math.max(1, sheetH)) * 100}%`,
          width: `${(box.w / Math.max(1, sheetW)) * 100}%`,
          transform: box.rotate ? `rotate(${box.rotate}deg)` : undefined,
        };
        const handles = active ? (
          <>
            <i
              className="backdrop-rotate"
              title="拖动旋转"
              onPointerDown={(event) => beginRotate(event, index)}
            />
            {(["nw", "ne", "sw", "se"] as Corner[]).map((corner) => (
              <i
                key={corner}
                className={`backdrop-handle ${corner}`}
                onPointerDown={(event) => beginResize(event, index, corner)}
              />
            ))}
          </>
        ) : null;
        const handlers = {
          onPointerDown: (event: ReactPointerEvent) => beginMove(event, index),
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
              style={{
                ...style,
                height: `${(box.h / Math.max(1, sheetH)) * 100}%`,
                opacity: element.opacity ?? 1,
              }}
              {...handlers}
            >
              <span className="backdrop-media">
                {src ? (
                  <img src={src} alt="" draggable={false} />
                ) : (
                  <span className="backdrop-missing">图片缺失</span>
                )}
              </span>
              {handles}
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
              fontSize: `${(sizeMm / Math.max(1, sheetW)) * 100}cqw`,
              opacity: element.opacity ?? 1,
            }}
            {...handlers}
          >
            <span
              style={{
                textAlign: element.align ?? "left",
                display: "block",
                lineHeight: element.line_height ?? 1.4,
                fontWeight: element.weight ?? 400,
                whiteSpace: "pre-wrap",
              }}
            >
              {element.text}
            </span>
            {handles}
          </div>
        );
      })}
    </div>
  );
}
