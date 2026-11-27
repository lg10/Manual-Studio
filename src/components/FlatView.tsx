import type { CSSProperties } from "react";
import type { Panel, PanelHit, Project, Side } from "../types";
import { ROLE_LABELS, isBook, pagePanels, panelsOn } from "../types";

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
  onSelect: (panel: Panel) => void;
  onHit: (hit: PanelHit) => void;
}) {
  if (isBook(project.format)) {
    const pages = pagePanels(project.format);
    const { trim_w_mm: trimW, trim_h_mm: trimH } = project.format;
    return (
      <div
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
    <div className="sheets">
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
