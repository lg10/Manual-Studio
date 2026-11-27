import { useEffect, useMemo, useRef, useState } from "react";
import {
  exportPdf,
  loadSampleProject,
  loadWorkspaceText,
  renderSheets,
  runningInTauri,
  saveWorkspaceText,
} from "./api";
import type {
  Block,
  CalloutLevel,
  FoldKind,
  Format,
  Panel,
  PanelContent,
  PanelHit,
  Project,
  Theme,
} from "./types";
import {
  BINDING_LABELS,
  ROLE_LABELS,
  formatPages,
  isBook,
  panelsOn,
} from "./types";
import FlatView from "./components/FlatView";
import FormatDialog from "./components/FormatDialog";
import Home from "./components/Home";
import Preview3D from "./components/Preview3D";
import {
  applyFormat,
  newId,
  normalizeWorkspace,
  replaceProject,
  seedWorkspace,
  type Workspace,
} from "./workspace";

type ViewMode = "edit" | "preview";

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 8;
const ZOOM_STEP = 1.25;

interface FocusTarget {
  panelId: number;
  kind: PanelHit["kind"];
  index: number;
  nonce: number;
}

const LOADER_STEPS = [
  "正在载入排版引擎与中文字体…",
  "正在生成页面样张…",
  "正在准备画布与阅读序号…",
];

export default function App() {
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [theme, setTheme] = useState<Theme | null>(null);
  const [active, setActive] = useState<{ groupId: string; projectId: string } | null>(null);
  const [textures, setTextures] = useState<string[] | null>(null);
  const [hits, setHits] = useState<PanelHit[]>([]);
  const [selected, setSelected] = useState(0);
  const [focus, setFocus] = useState<FocusTarget | null>(null);
  const [view, setView] = useState<ViewMode>("edit");
  const [zoom, setZoom] = useState(1);
  const [marks, setMarks] = useState(true);
  const [dirty, setDirty] = useState(false);
  const [rendering, setRendering] = useState(false);
  const [exporting, setExporting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [formatOpen, setFormatOpen] = useState(false);
  const [entering, setEntering] = useState(false);
  const [loaderLeaving, setLoaderLeaving] = useState(false);
  const [loaderStep, setLoaderStep] = useState(0);
  const enteredAt = useRef(0);

  const project = useMemo(() => {
    if (!workspace || !active) return null;
    return (
      workspace.groups
        .find((group) => group.id === active.groupId)
        ?.projects.find((item) => item.id === active.projectId)?.project ?? null
    );
  }, [workspace, active]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const sample = await loadSampleProject();
        const raw = await loadWorkspaceText();
        let loaded: Workspace | null = null;
        if (raw) {
          try {
            loaded = JSON.parse(raw) as Workspace;
          } catch {
            loaded = null;
          }
        }
        if (!cancelled) {
          setWorkspace(loaded ? normalizeWorkspace(loaded) : seedWorkspace(sample));
          setTheme(sample.theme);
        }
        if (!runningInTauri()) {
          const result = await renderSheets(sample);
          if (!cancelled) {
            setTextures(result.sheets);
            setHits(result.hits);
          }
        }
      } catch (reason) {
        if (!cancelled) setError(String(reason));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!workspace) return;
    const timer = setTimeout(() => {
      saveWorkspaceText(JSON.stringify(workspace)).catch((reason) =>
        setToast(`工作台保存失败：${String(reason)}`),
      );
    }, 600);
    return () => clearTimeout(timer);
  }, [workspace]);

  useEffect(() => {
    if (!project || !dirty || !runningInTauri()) return;
    let cancelled = false;
    setRendering(true);
    const timer = setTimeout(async () => {
      try {
        const result = await renderSheets(project);
        if (cancelled) return;
        setTextures(result.sheets);
        setHits(result.hits);
        setDirty(false);
      } catch (reason) {
        if (!cancelled) setError(String(reason));
      } finally {
        if (!cancelled) setRendering(false);
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [project, dirty]);

  useEffect(() => {
    if (!entering) return;
    const timer = setInterval(
      () => setLoaderStep((step) => (step + 1) % LOADER_STEPS.length),
      1400,
    );
    return () => clearInterval(timer);
  }, [entering]);

  useEffect(() => {
    if (!entering) return;
    if (!project) {
      setEntering(false);
      return;
    }
    if (!textures) return;
    const hold = Math.max(0, 550 - (performance.now() - enteredAt.current));
    const fade = setTimeout(() => setLoaderLeaving(true), hold);
    const done = setTimeout(() => {
      setEntering(false);
      setLoaderLeaving(false);
    }, hold + 280);
    return () => {
      clearTimeout(fade);
      clearTimeout(done);
    };
  }, [entering, textures, project]);

  const content = useMemo(
    () => project?.panels.find((panel) => panel.panel_id === selected) ?? null,
    [project, selected],
  );

  const updateProject = (next: Project) => {
    if (!workspace || !active) return;
    setWorkspace(replaceProject(workspace, active.groupId, active.projectId, next));
    setDirty(true);
  };

  const updatePanel = (panelId: number, next: PanelContent) => {
    if (!project) return;
    updateProject({
      ...project,
      panels: project.panels.map((panel) =>
        panel.panel_id === panelId ? next : panel,
      ),
    });
  };

  const openProject = (groupId: string, projectId: string, project: Project) => {
    const first = [...project.panels].sort(
      (a, b) => panelOrder(project.format, a.panel_id) - panelOrder(project.format, b.panel_id),
    )[0];
    enteredAt.current = performance.now();
    setLoaderStep(0);
    setLoaderLeaving(false);
    setEntering(true);
    setActive({ groupId, projectId });
    setSelected(first?.panel_id ?? 0);
    setView("edit");
    setZoom(1);
    setFocus(null);
    if (runningInTauri()) {
      setTextures(null);
      setHits([]);
      setRendering(true);
    }
    setDirty(true);
  };

  const leaveProject = () => {
    setActive(null);
    setFormatOpen(false);
    setRendering(false);
    setEntering(false);
    setLoaderLeaving(false);
    setZoom(1);
    setHits([]);
    setFocus(null);
    if (runningInTauri()) setTextures(null);
  };

  const applyZoom = (next: number) => {
    const clamped = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next));
    setZoom(Math.round(clamped * 100) / 100);
  };

  const zoomBy = (factor: number) =>
    setZoom((value) => {
      const clamped = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value * factor));
      return Math.round(clamped * 100) / 100;
    });

  const selectPanel = (panel: Panel) => {
    setSelected(panel.id);
    setFocus(null);
  };

  const focusHit = (hit: PanelHit) => {
    setSelected(hit.panel_id);
    setFocus({
      panelId: hit.panel_id,
      kind: hit.kind,
      index: hit.index,
      nonce: Date.now(),
    });
  };

  const applyNewFormat = (next: Format) => {
    if (!project) return;
    updateProject(applyFormat(project, next));
    setSelected((id) =>
      next.fold.panels.some((panel) => panel.id === id)
        ? id
        : next.fold.panels[0]?.id ?? 0,
    );
    setFormatOpen(false);
    setToast("版式已更新，已有内容已按位置迁移。");
  };

  const savePreset = (name: string, next: Format) => {
    if (!workspace) return;
    setWorkspace({
      ...workspace,
      presets: [...workspace.presets, { id: newId(), name, format: structuredClone(next) }],
    });
    setToast(`已保存为新版式：${name}`);
  };

  const handleExport = async (mode: "digital" | "print") => {
    if (!project) return;
    setExporting(mode);
    try {
      const path = await exportPdf(project, mode);
      setToast(`已导出：${path}`);
    } catch (reason) {
      setToast(String(reason));
    } finally {
      setExporting(null);
    }
  };

  if (error) {
    return (
      <div className="boot">
        <div className="boot-card">
          <h1>启动失败</h1>
          <p>{error}</p>
        </div>
      </div>
    );
  }

  if (!workspace || !theme) {
    return (
      <div className="boot">
        <div className="boot-card">
          <h1>Manual Studio</h1>
          <p>正在载入工作台…</p>
        </div>
      </div>
    );
  }

  if (!project || !active) {
    return (
      <Home
        workspace={workspace}
        theme={theme}
        onChange={setWorkspace}
        onOpen={openProject}
      />
    );
  }

  const format = project.format;
  const book = isBook(format);
  const kind = (format.fold.kind ?? "CFold") as FoldKind;

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-actions">
          <button className="ghost" onClick={leaveProject}>
            ← 工作台
          </button>
        </div>
        <div className="topbar-meta">
          <span className="chip title-chip">{project.meta.title}</span>
          <span className="chip">{format.fold.name}</span>
          <span className="chip">
            {format.trim_w_mm}×{format.trim_h_mm} mm
          </span>
          <span className="chip">{format.paper_gsm} g/m²</span>
          {book ? (
            <span className="chip">
              {BINDING_LABELS[format.binding ?? "None"]} · {formatPages(format)} 页
            </span>
          ) : (
            <span className="chip">
              单块 {panelWidth(format).toFixed(1)}×{format.trim_h_mm} mm
            </span>
          )}
        </div>
        <div className="topbar-actions">
          {rendering && <span className="status">排版中…</span>}
          <button
            className="ghost"
            onClick={() => handleExport("digital")}
            disabled={!runningInTauri() || exporting !== null}
          >
            {exporting === "digital" ? "导出中…" : "数字版 PDF"}
          </button>
          <button
            className="primary"
            onClick={() => handleExport("print")}
            disabled={!runningInTauri() || exporting !== null}
          >
            {exporting === "print" ? "导出中…" : "印刷版 PDF"}
          </button>
        </div>
      </header>

      {!runningInTauri() && (
        <div className="banner">
          浏览器模拟模式：当前显示 CLI 生成的样张。启动桌面端后，编辑内容会实时重新排版。
        </div>
      )}

      <main className="workspace">
        <aside className="rail">
          <section>
            <div className="rail-head">
              <h2>版式</h2>
              <button className="mini" onClick={() => setFormatOpen(true)}>
                编辑版式
              </button>
            </div>
            <dl className="spec">
              <div>
                <dt>{book ? "装订" : "折法"}</dt>
                <dd>{book ? BINDING_LABELS[format.binding ?? "None"] : format.fold.name}</dd>
              </div>
              <div>
                <dt>{book ? "成品尺寸" : "展开尺寸"}</dt>
                <dd>
                  {format.trim_w_mm}×{format.trim_h_mm} mm
                </dd>
              </div>
              <div>
                <dt>出血</dt>
                <dd>{format.bleed_mm} mm</dd>
              </div>
              <div>
                <dt>纸张</dt>
                <dd>{format.paper_gsm} g/m²</dd>
              </div>
              <div>
                <dt>
                  {book
                    ? "页数"
                    : kind === "Accordion" || kind === "ParallelFold"
                      ? "每面画板"
                      : kind === "CFold"
                        ? "折缝补偿"
                        : "单块宽"}
                </dt>
                <dd>
                  {book
                    ? `${formatPages(format)} 页`
                    : kind === "Accordion" || kind === "ParallelFold"
                      ? `${panelsOn(format, "Outside").length} 块`
                      : kind === "CFold"
                        ? `${compensation(format).toFixed(1)} mm / 折`
                        : `${panelWidth(format).toFixed(1)} mm`}
                </dd>
              </div>
            </dl>
          </section>

          <section>
            <h2>{book ? "页面 · 阅读顺序" : "面板 · 阅读顺序"}</h2>
            <div className="panel-list">
              {[...project.panels]
                .sort(
                  (a, b) =>
                    panelOrder(format, a.panel_id) - panelOrder(format, b.panel_id),
                )
                .map((panelContent) => {
                  const panel = format.fold.panels.find(
                    (item) => item.id === panelContent.panel_id,
                  );
                  if (!panel) return null;
                  return (
                    <button
                      key={panel.id}
                      className={`panel-item ${selected === panel.id ? "active" : ""}`}
                      onClick={() => selectPanel(panel)}
                    >
                      <span className={`dot ${panel.side.toLowerCase()}`} />
                      <span className="panel-role">{panelLabel(format, panel)}</span>
                      <span className="panel-width">
                        {panel.w_mm.toFixed(0)}
                      </span>
                    </button>
                  );
                })}
            </div>
          </section>

          <section className="rail-note">
            <h2>{book ? "装订说明" : format.fold.name}</h2>
            <p>{foldNote(format, kind)}</p>
          </section>
        </aside>

        <section className="stage">
          <div className="stage-toolbar">
            <div className="segmented">
              <button
                className={view === "edit" ? "on" : ""}
                onClick={() => setView("edit")}
              >
                编辑
              </button>
              <button
                className={view === "preview" ? "on" : ""}
                onClick={() => setView("preview")}
              >
                预览
              </button>
            </div>
            {view === "edit" && (
              <div className="zoom-control" title="滚轮平移 · ⌘/Ctrl+滚轮或双指捏合缩放">
                <button
                  className="mini"
                  onClick={() => zoomBy(1 / ZOOM_STEP)}
                  disabled={zoom <= MIN_ZOOM}
                >
                  −
                </button>
                <button
                  className="zoom-value"
                  onClick={() => applyZoom(1)}
                  title="点击恢复 100%"
                >
                  {Math.round(zoom * 100)}%
                </button>
                <button
                  className="mini"
                  onClick={() => zoomBy(ZOOM_STEP)}
                  disabled={zoom >= MAX_ZOOM}
                >
                  +
                </button>
              </div>
            )}
            {view === "edit" && (
              <label className="mark-toggle">
                <input
                  type="checkbox"
                  checked={marks}
                  onChange={(event) => setMarks(event.target.checked)}
                />
                阅读序号水印
              </label>
            )}
            <span className="hint">
              {view === "edit"
                ? book
                  ? "书册按页显示；点击页面编辑内容"
                  : "上面外面、下面里面；点击画板编辑内容"
                : kind === "CrossFold" || kind === "Single"
                  ? "拖动旋转查看 · 双击复位"
                  : "拖动旋转 360° · 滑杆控制开合"}
            </span>
          </div>

          {view === "edit" ? (
            <FlatView
              project={project}
              textures={textures}
              hits={hits}
              selected={selected}
              marks={marks}
              loading={rendering}
              zoom={zoom}
              onZoom={applyZoom}
              onSelect={selectPanel}
              onHit={focusHit}
            />
          ) : (
            <Preview3D project={project} textures={textures} loading={rendering} />
          )}
        </section>

        <aside className="inspector">
          {content && (
            <PanelEditor
              key={content.panel_id}
              content={content}
              format={format}
              focus={
                focus && focus.panelId === content.panel_id ? focus : null
              }
              onChange={(next) => updatePanel(content.panel_id, next)}
            />
          )}
        </aside>
      </main>

      {entering && (
        <div className={`editor-loader ${loaderLeaving ? "leaving" : ""}`}>
          <div className="loader-brand">
            <span className="mark">M</span>
            <strong>Manual Studio</strong>
          </div>
          <div className="loader-bar">
            <span />
          </div>
          <p className="loader-step">{LOADER_STEPS[loaderStep]}</p>
          <div className="loader-meta">
            <strong>{project.meta.title}</strong>
            <span>
              {format.fold.name} · {format.trim_w_mm}×{format.trim_h_mm} mm ·{" "}
              {format.paper_gsm} g/m² · 出血 {format.bleed_mm} mm
              {book ? ` · ${formatPages(format)} 页` : ""}
            </span>
          </div>
          <span className="loader-foot">
            Typst 排版内核 · {book ? "逐页样张生成" : "双面样张生成"}
          </span>
        </div>
      )}

      {formatOpen && (
        <FormatDialog
          format={format}
          onApply={applyNewFormat}
          onSavePreset={savePreset}
          onClose={() => setFormatOpen(false)}
        />
      )}

      {toast && (
        <div className="toast" onClick={() => setToast(null)}>
          {toast}
        </div>
      )}
    </div>
  );
}

function PanelEditor({
  content,
  format,
  focus,
  onChange,
}: {
  content: PanelContent;
  format: Format;
  focus: FocusTarget | null;
  onChange: (next: PanelContent) => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const panel = format.fold.panels.find((item) => item.id === content.panel_id);
  const setHeader = (value: Partial<PanelContent>) => onChange({ ...content, ...value });
  const setBlock = (index: number, block: Block) => {
    const blocks = content.blocks.slice();
    blocks[index] = block;
    onChange({ ...content, blocks });
  };
  const removeBlock = (index: number) =>
    onChange({
      ...content,
      blocks: content.blocks.filter((_, i) => i !== index),
    });
  const moveBlock = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= content.blocks.length) return;
    const blocks = content.blocks.slice();
    const [block] = blocks.splice(index, 1);
    blocks.splice(target, 0, block);
    onChange({ ...content, blocks });
  };
  const addBlock = (kind: Block["kind"]) =>
    onChange({ ...content, blocks: [...content.blocks, defaultBlock(kind, content.blocks.length)] });

  useEffect(() => {
    if (!focus) return;
    const selector =
      focus.kind === "block"
        ? `[data-block-index="${focus.index}"]`
        : `[data-field="${focus.kind}"]`;
    const target = rootRef.current?.querySelector<HTMLElement>(selector);
    if (!target) return;
    target.scrollIntoView({ block: "center", behavior: "smooth" });
    target.classList.remove("flash");
    void target.offsetWidth;
    target.classList.add("flash");
    const timer = setTimeout(() => target.classList.remove("flash"), 1500);
    return () => {
      clearTimeout(timer);
      target.classList.remove("flash");
    };
  }, [focus]);

  return (
    <div className="editor" ref={rootRef}>
      <div className="editor-head">
        <span className="eyebrow">{panel ? panelLabel(format, panel) : "面板"}</span>
        <h2>{content.heading || "未命名面板"}</h2>
        <span className="mono">
          {panel
            ? isBook(format)
              ? `成品 ${format.trim_w_mm} × ${format.trim_h_mm} mm`
              : `${panel.w_mm.toFixed(1)} × ${format.trim_h_mm} mm`
            : ""}
        </span>
      </div>

      <label className="field" data-field="kicker">
        <span>眉题</span>
        <input
          value={content.kicker ?? ""}
          placeholder="例如 02 / 操作"
          onChange={(event) => setHeader({ kicker: emptyToNull(event.target.value) })}
        />
      </label>
      <label className="field" data-field="heading">
        <span>标题</span>
        <input
          value={content.heading ?? ""}
          onChange={(event) => setHeader({ heading: emptyToNull(event.target.value) })}
        />
      </label>

      <div className="blocks">
        {content.blocks.map((block, index) => (
          <div className="block-card" key={index} data-block-index={index}>
            <div className="block-head">
              <span className="block-kind">{BLOCK_LABELS[block.kind]}</span>
              <div className="block-tools">
                <button title="上移" onClick={() => moveBlock(index, -1)}>
                  ↑
                </button>
                <button title="下移" onClick={() => moveBlock(index, 1)}>
                  ↓
                </button>
                <button title="删除" onClick={() => removeBlock(index)}>
                  ×
                </button>
              </div>
            </div>
            <BlockFields block={block} onChange={(next) => setBlock(index, next)} />
          </div>
        ))}
      </div>

      <div className="add-block">
        {(Object.keys(BLOCK_LABELS) as Block["kind"][]).map((kind) => (
          <button key={kind} onClick={() => addBlock(kind)}>
            + {BLOCK_LABELS[kind]}
          </button>
        ))}
      </div>
    </div>
  );
}

function BlockFields({
  block,
  onChange,
}: {
  block: Block;
  onChange: (next: Block) => void;
}) {
  switch (block.kind) {
    case "paragraph":
      return (
        <textarea
          rows={3}
          value={block.text}
          onChange={(event) => onChange({ ...block, text: event.target.value })}
        />
      );
    case "steps":
      return (
        <>
          <input
            placeholder="步骤组标题（可空）"
            value={block.title ?? ""}
            onChange={(event) => onChange({ ...block, title: emptyToNull(event.target.value) })}
          />
          {block.items.map((item, index) => (
            <div className="row-card" key={index}>
              <input
                placeholder={`步骤 ${index + 1} 标题`}
                value={item.title}
                onChange={(event) => {
                  const items = block.items.slice();
                  items[index] = { ...item, title: event.target.value };
                  onChange({ ...block, items });
                }}
              />
              <textarea
                rows={2}
                placeholder="步骤说明"
                value={item.body}
                onChange={(event) => {
                  const items = block.items.slice();
                  items[index] = { ...item, body: event.target.value };
                  onChange({ ...block, items });
                }}
              />
              <button
                className="mini"
                onClick={() =>
                  onChange({
                    ...block,
                    items: block.items.filter((_, i) => i !== index),
                  })
                }
              >
                删除步骤
              </button>
            </div>
          ))}
          <button
            className="mini"
            onClick={() =>
              onChange({
                ...block,
                items: [...block.items, { title: "新步骤", body: "说明文字。" }],
              })
            }
          >
            + 增加步骤
          </button>
        </>
      );
    case "callout":
      return (
        <>
          <div className="row-inline">
            <select
              value={block.level}
              onChange={(event) =>
                onChange({ ...block, level: event.target.value as CalloutLevel })
              }
            >
              <option value="info">提示</option>
              <option value="caution">注意</option>
              <option value="warning">警告</option>
            </select>
            <input
              placeholder="卡片标题"
              value={block.title ?? ""}
              onChange={(event) =>
                onChange({ ...block, title: emptyToNull(event.target.value) })
              }
            />
          </div>
          <textarea
            rows={2}
            value={block.body}
            onChange={(event) => onChange({ ...block, body: event.target.value })}
          />
        </>
      );
    case "spec_table":
      return (
        <>
          <input
            placeholder="表格标题（可空）"
            value={block.title ?? ""}
            onChange={(event) => onChange({ ...block, title: emptyToNull(event.target.value) })}
          />
          <div className="row-inline">
            <input
              placeholder="表头 1"
              value={block.headers?.[0] ?? "参数"}
              onChange={(event) =>
                onChange({
                  ...block,
                  headers: [event.target.value, block.headers?.[1] ?? "数值"],
                })
              }
            />
            <input
              placeholder="表头 2"
              value={block.headers?.[1] ?? "数值"}
              onChange={(event) =>
                onChange({
                  ...block,
                  headers: [block.headers?.[0] ?? "参数", event.target.value],
                })
              }
            />
          </div>
          {block.rows.map((row, index) => (
            <div className="row-inline" key={index}>
              <input
                value={row.key}
                onChange={(event) => {
                  const rows = block.rows.slice();
                  rows[index] = { ...row, key: event.target.value };
                  onChange({ ...block, rows });
                }}
              />
              <input
                value={row.value}
                onChange={(event) => {
                  const rows = block.rows.slice();
                  rows[index] = { ...row, value: event.target.value };
                  onChange({ ...block, rows });
                }}
              />
              <button
                className="mini"
                onClick={() =>
                  onChange({ ...block, rows: block.rows.filter((_, i) => i !== index) })
                }
              >
                ×
              </button>
            </div>
          ))}
          <button
            className="mini"
            onClick={() =>
              onChange({ ...block, rows: [...block.rows, { key: "参数", value: "数值" }] })
            }
          >
            + 增加行
          </button>
        </>
      );
    case "figure":
      return (
        <>
          <div className="row-inline">
            <input
              value={block.label}
              onChange={(event) => onChange({ ...block, label: event.target.value })}
            />
            <input
              type="number"
              min={10}
              max={120}
              value={block.height_mm}
              onChange={(event) =>
                onChange({ ...block, height_mm: Number(event.target.value) || 0 })
              }
            />
          </div>
          <input
            value={block.caption}
            onChange={(event) => onChange({ ...block, caption: event.target.value })}
          />
        </>
      );
    case "legend":
      return (
        <>
          <input
            placeholder="图例标题（可空）"
            value={block.title ?? ""}
            onChange={(event) => onChange({ ...block, title: emptyToNull(event.target.value) })}
          />
          {block.items.map((item, index) => (
            <div className="row-inline" key={index}>
              <input
                className="mark"
                value={item.mark}
                onChange={(event) => {
                  const items = block.items.slice();
                  items[index] = { ...item, mark: event.target.value };
                  onChange({ ...block, items });
                }}
              />
              <input
                value={item.label}
                onChange={(event) => {
                  const items = block.items.slice();
                  items[index] = { ...item, label: event.target.value };
                  onChange({ ...block, items });
                }}
              />
              <button
                className="mini"
                onClick={() =>
                  onChange({ ...block, items: block.items.filter((_, i) => i !== index) })
                }
              >
                ×
              </button>
            </div>
          ))}
          <button
            className="mini"
            onClick={() =>
              onChange({ ...block, items: [...block.items, { mark: "1", label: "部件" }] })
            }
          >
            + 增加图例
          </button>
        </>
      );
    case "spacer":
      return (
        <input
          type="number"
          min={0}
          max={40}
          value={block.mm}
          onChange={(event) => onChange({ ...block, mm: Number(event.target.value) || 0 })}
        />
      );
  }
}

const BLOCK_LABELS: Record<Block["kind"], string> = {
  paragraph: "段落",
  steps: "步骤",
  callout: "提示卡",
  spec_table: "参数表",
  figure: "图位",
  legend: "图例",
  spacer: "间距",
};

function defaultBlock(kind: Block["kind"], index: number): Block {
  switch (kind) {
    case "paragraph":
      return { kind, text: "新的段落文字。" };
    case "steps":
      return {
        kind,
        title: "操作步骤",
        items: [{ title: "第一步", body: "说明文字。" }],
      };
    case "callout":
      return { kind, level: "caution", title: "注意", body: "说明文字。" };
    case "spec_table":
      return {
        kind,
        title: "参数",
        headers: ["参数", "数值"],
        rows: [{ key: "项目", value: "数值" }],
      };
    case "figure":
      return { kind, label: `FIG. ${index + 1}`, caption: "图示说明", height_mm: 40 };
    case "legend":
      return { kind, title: "图例", items: [{ mark: "1", label: "部件" }] };
    case "spacer":
      return { kind, mm: 3 };
  }
}

function emptyToNull(value: string): string | null {
  return value.trim() === "" ? null : value;
}

function finishedWidth(format: Format): number {
  return panelsOn(format, "Outside").reduce((max, panel) => Math.max(max, panel.w_mm), 0);
}

function panelWidth(format: Format): number {
  if (isBook(format)) return format.trim_w_mm;
  const kind = format.fold.kind ?? "CFold";
  if (kind === "Accordion" || kind === "ParallelFold") {
    const count = panelsOn(format, "Outside").length;
    return count ? format.trim_w_mm / count : format.trim_w_mm;
  }
  return finishedWidth(format);
}

function panelLabel(format: Format, panel: Panel): string {
  if (isBook(format)) return `第 ${panel.reading_index + 1} 页`;
  const side = panel.side === "Outside" ? "外" : "内";
  if ((panel.h_mm ?? 0) > 0) {
    const row = (panel.y_mm ?? 0) < format.trim_h_mm / 2 ? "上" : "下";
    const col = panel.x_mm < format.trim_w_mm / 2 ? "左" : "右";
    return `${col}${row} · ${side}`;
  }
  if (panel.role !== "Page") return ROLE_LABELS[panel.role];
  const index = panelsOn(format, panel.side).findIndex((item) => item.id === panel.id);
  return `画板 ${index + 1} · ${side}`;
}

function foldNote(format: Format, kind: FoldKind): string {
  if (isBook(format)) {
    const binding = BINDING_LABELS[format.binding ?? "None"];
    if ((format.binding ?? "None") === "None") {
      return "卡套 / 抽拉式：内页与底板分开排版，按阅读顺序逐张输出，方便裁切后装进卡套。";
    }
    const base = `${binding}：书册按页排版，页数自动补齐到 4 的倍数。`;
    const extra: Record<string, string> = {
      SaddleStitch: "骑马钉跨骑在书脊上，越厚的册子书脊爬移越明显。",
      Perfect: "胶装书脊铣背刷胶，内页不能完全摊平，装订边需多留内白。",
      Sewn: "锁线后再胶装，书脊可翻开，适合频繁翻阅的厚册。",
      WireO: "金属圈贯穿打孔书脊，可 180° 摊平，装订边要留出打孔位。",
      Coil: "塑料螺旋圈装订，成本低于铁圈，同样可以完全摊平。",
      Case: "硬封壳 + 锁线或胶装，内页四周需要更大的裁切余量。",
    };
    return `${base}${extra[format.binding ?? ""] ?? ""}`;
  }
  switch (kind) {
    case "Single":
      return format.template === "sticker"
        ? "不干胶标签：直接贴在产品或包装上，贴附后不可翻开，文字要极度精简，四周留模切余量。"
        : "单页不折叠，正反面各一块整版；正面放主视觉，反面放参数与警示。";
    case "HalfFold":
      return "中间对折一次，折合后封面在最外；4 面足够覆盖简短提示与简易警告。";
    case "CFold":
      return `折入页比其余面板窄 ${compensation(format).toFixed(1)} mm × 2，折合后正面与封底齐平。折线位置同时驱动折叠动画与印刷版折标。`;
    case "Accordion":
      return "每面等宽画板交替山折与谷折，可在“编辑版式”里随时增减画板，已有内容会按位置保留。";
    case "ParallelFold":
      return "所有折线同向平行，折合后叠成手风琴状；画板等宽，拉开是一条长条。";
    case "GateFold":
      return "左右两翼向中间合拢，中板是最完整的主版面，适合整幅产品图或效果图。";
    case "RollFold":
      return "三块依次向内收叠、逐层收窄，折合后不会鼓包；少见但适合创意宣传品。";
    case "CrossFold":
      return "先竖折再横折，摊开是一整张大图；十字折线同时驱动 2D 预览与印刷折标。";
    default:
      return "";
  }
}

function compensation(format: Format): number {
  const third = format.trim_w_mm / 3;
  return finishedWidth(format) - third;
}

function panelOrder(format: Format, panelId: number): number {
  return format.fold.panels.find((panel) => panel.id === panelId)?.reading_index ?? 99;
}
