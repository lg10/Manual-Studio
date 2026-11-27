import type { Panel, Project, Side } from "../types";
import { ROLE_LABELS, isBook, pagePanels, panelsOn } from "../types";

export default function FlatView({
  project,
  textures,
  selected,
  marks,
  loading,
  onSelect,
}: {
  project: Project;
  textures: string[] | null;
  selected: number;
  marks: boolean;
  loading: boolean;
  onSelect: (panel: Panel) => void;
}) {
  if (isBook(project.format)) {
    const pages = pagePanels(project.format);
    return (
      <div className="page-grid">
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
                aspectRatio: `${project.format.trim_w_mm} / ${project.format.trim_h_mm}`,
              }}
            >
              {textures?.[index] ? (
                <img src={textures[index]} alt={`第 ${index + 1} 页`} draggable={false} />
              ) : (
                <span className="page-empty">{loading ? "排版中…" : "待排版"}</span>
              )}
              {marks && <span className="page-number">{index + 1}</span>}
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
        texture={textures?.[0]}
        selected={selected}
        marks={marks}
        loading={loading}
        onSelect={onSelect}
      />
      <Sheet
        project={project}
        side="Inside"
        texture={textures?.[1]}
        selected={selected}
        marks={marks}
        loading={loading}
        onSelect={onSelect}
      />
    </div>
  );
}

function Sheet({
  project,
  side,
  texture,
  selected,
  marks,
  loading,
  onSelect,
}: {
  project: Project;
  side: Side;
  texture?: string;
  selected: number;
  marks: boolean;
  loading: boolean;
  onSelect: (panel: Panel) => void;
}) {
  const format = project.format;
  const panels = panelsOn(format, side);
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
    <div className="sheet-wrap">
      <div className="sheet-head">
        <span>{side === "Outside" ? "外面 · 印刷面 1" : "里面 · 印刷面 2"}</span>
        <span>
          展开 {format.trim_w_mm}×{format.trim_h_mm} mm
        </span>
      </div>
      <div
        className={`sheet ${!texture && loading ? "is-loading" : ""}`}
        style={{ aspectRatio: `${format.trim_w_mm} / ${format.trim_h_mm}` }}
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
