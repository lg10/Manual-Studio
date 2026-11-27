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
  Align,
  Asset,
  BackdropElement,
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
import FlatView, { type ElementSelection } from "./components/FlatView";
import AssetLibrary from "./components/AssetLibrary";
import FormatDialog from "./components/FormatDialog";
import Home from "./components/Home";
import Preview3D from "./components/Preview3D";
import WindowControls from "./components/WindowControls";
import logo from "./assets/maulogo.png";
import {
  applyFormat,
  newId,
  normalizeWorkspace,
  replaceProject,
  seedWorkspace,
  type Workspace,
} from "./workspace";

type ViewMode = "edit" | "backdrop" | "preview";

type LibraryState =
  | { mode: "manage" }
  | { mode: "figure"; index: number }
  | { mode: "backdrop" }
  | null;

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
  const [railOpen, setRailOpen] = useState(true);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [library, setLibrary] = useState<LibraryState>(null);
  const [backdropSelection, setBackdropSelection] = useState<ElementSelection | null>(null);
  const renderedMode = useRef<"digital" | "backdrop" | null>(null);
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
    if (!runningInTauri()) return;
    let disposed = false;
    let unlisten: (() => void) | undefined;
    void (async () => {
      try {
        const [{ listen }, { getVersion }] = await Promise.all([
          import("@tauri-apps/api/event"),
          import("@tauri-apps/api/app"),
        ]);
        const stop = await listen("menu:check-updates", async () => {
          let version = "0.1.0";
          try {
            version = await getVersion();
          } catch {
            // 取不到版本号时仍提示占位信息
          }
          setToast(`当前已是最新版本 ${version}，自动更新将在后续版本接入。`);
        });
        if (disposed) stop();
        else unlisten = stop;
      } catch {
        // 菜单事件不可用时保持静默
      }
    })();
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  const renderMode = view === "backdrop" ? "backdrop" : "digital";

  useEffect(() => {
    if (!project || !runningInTauri()) return;
    if (!dirty && renderedMode.current === renderMode) return;
    let cancelled = false;
    setRendering(true);
    const timer = setTimeout(async () => {
      try {
        const result = await renderSheets(project, renderMode);
        if (cancelled) return;
        setTextures(result.sheets);
        setHits(result.hits);
        renderedMode.current = renderMode;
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
  }, [project, dirty, renderMode]);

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

  /** 工程内只保留被引用的资源副本，渲染与导出自带图片数据。 */
  const syncAssets = (next: Project): Project => {
    if (!workspace) return next;
    const ids = new Set<string>();
    for (const content of next.panels) {
      for (const block of content.blocks) {
        if (block.kind === "figure" && block.asset_id) ids.add(block.asset_id);
      }
    }
    for (const backdrop of next.backgrounds ?? []) {
      for (const element of backdrop.elements) {
        if (element.kind === "image") ids.add(element.asset_id);
      }
    }
    return {
      ...next,
      assets: workspace.assets.filter((asset) => ids.has(asset.id)),
    };
  };

  const updateProject = (next: Project) => {
    if (!workspace || !active) return;
    setWorkspace(replaceProject(workspace, active.groupId, active.projectId, syncAssets(next)));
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

  const backdropElements = (panelId: number): BackdropElement[] =>
    project?.backgrounds?.find((item) => item.panel_id === panelId)?.elements ?? [];

  const setBackdropElements = (panelId: number, elements: BackdropElement[]) => {
    if (!project) return;
    const rest = (project.backgrounds ?? []).filter((item) => item.panel_id !== panelId);
    updateProject({
      ...project,
      backgrounds: elements.length > 0
        ? [...rest, { panel_id: panelId, elements }]
        : rest,
    });
  };

  const selectedPanelSize = () => {
    const panel = project?.format.fold.panels.find((item) => item.id === selected);
    return {
      w: panel?.w_mm ?? project?.format.trim_w_mm ?? 100,
      h: panel && panel.h_mm && panel.h_mm > 0
        ? panel.h_mm
        : project?.format.trim_h_mm ?? 100,
    };
  };

  const addBackdropImage = (asset: Asset) => {
    if (!project) return;
    const { w, h } = selectedPanelSize();
    const elements = backdropElements(selected);
    const next = [
      ...elements,
      {
        kind: "image" as const,
        asset_id: asset.id,
        x_mm: Math.round(w * 0.15),
        y_mm: Math.round(h * 0.15),
        w_mm: Math.round(w * 0.7),
        h_mm: Math.round(h * 0.35),
      },
    ];
    setBackdropElements(selected, next);
    setBackdropSelection({ panelId: selected, index: next.length - 1 });
    setToast(`已添加底纹图片：${asset.name}`);
  };

  const addBackdropText = () => {
    if (!project) return;
    const { w, h } = selectedPanelSize();
    const elements = backdropElements(selected);
    const next = [
      ...elements,
      {
        kind: "text" as const,
        text: "底纹文字",
        x_mm: Math.round(w * 0.1),
        y_mm: Math.round(h * 0.1),
        w_mm: Math.round(w * 0.8),
        size_pt: 14,
        color: "#2f4858",
        align: "left" as Align,
      },
    ];
    setBackdropElements(selected, next);
    setBackdropSelection({ panelId: selected, index: next.length - 1 });
  };

  const pickAsset = (asset: Asset) => {
    if (!library) return;
    if (library.mode === "figure" && project) {
      const content = project.panels.find((item) => item.panel_id === selected);
      if (content) {
        const blocks = content.blocks.map((block, index) =>
          index === library.index && block.kind === "figure"
            ? { ...block, asset_id: asset.id }
            : block,
        );
        updatePanel(selected, { ...content, blocks });
      }
    } else if (library.mode === "backdrop") {
      addBackdropImage(asset);
    }
    setLibrary(null);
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
    setBackdropSelection(null);
    renderedMode.current = null;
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
    setBackdropSelection(null);
    setLibrary(null);
    renderedMode.current = null;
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

  const renameProject = (title: string) => {
    if (!active) return;
    setWorkspace((current) => {
      if (!current) return current;
      return {
        ...current,
        groups: current.groups.map((group) =>
          group.id === active.groupId
            ? {
                ...group,
                projects: group.projects.map((item) =>
                  item.id === active.projectId
                    ? {
                        ...item,
                        name: title.trim() || item.name,
                        project: {
                          ...item.project,
                          meta: { ...item.project.meta, title },
                        },
                      }
                    : item,
                ),
              }
            : group,
        ),
      };
    });
    setDirty(true);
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

  const toastNode = toast && (
    <div className="toast" onClick={() => setToast(null)}>
      {toast}
    </div>
  );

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
      <>
        <Home
          workspace={workspace}
          theme={theme}
          onChange={setWorkspace}
          onOpen={openProject}
        />
        {toastNode}
      </>
    );
  }

  const format = project.format;
  const book = isBook(format);
  const kind = (format.fold.kind ?? "CFold") as FoldKind;

  return (
    <div className="app">
      <header className="topbar" data-tauri-drag-region="deep">
        <div className="topbar-actions">
          <button className="ghost" onClick={leaveProject}>
            ← 工作台
          </button>
          <button className="ghost" onClick={() => setLibrary({ mode: "manage" })}>
            资源库
          </button>
        </div>
        <div className="topbar-meta">
          <input
            className="title-input"
            value={project.meta.title}
            aria-label="说明书名称"
            spellCheck={false}
            onChange={(event) => renameProject(event.target.value)}
            onBlur={(event) => {
              if (!event.target.value.trim()) renameProject("未命名说明书");
            }}
          />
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
        <WindowControls />
      </header>

      {!runningInTauri() && (
        <div className="banner">
          浏览器模拟模式：当前显示 CLI 生成的样张。启动桌面端后，编辑内容会实时重新排版。
        </div>
      )}

      <main
        className={`workspace ${railOpen ? "" : "rail-collapsed"} ${
          inspectorOpen ? "" : "inspector-collapsed"
        }`}
      >
        <aside className="rail">
          <div className="panel-bar">
            <button
              className="panel-toggle"
              data-tip="收起左侧面板"
              aria-label="收起左侧面板"
              onClick={() => setRailOpen(false)}
            >
              <Chevron dir="left" />
              收起
            </button>
          </div>
          <div className="rail-body">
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

          <section className="rail-panels">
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
          </div>
        </aside>

        <section className="stage">
          <div className="stage-toolbar">
            {!railOpen && (
              <button
                className="mini panel-expand"
                data-tip="展开左侧面板"
                aria-label="展开左侧面板"
                onClick={() => setRailOpen(true)}
              >
                <Chevron dir="right" />
                展开
              </button>
            )}
            <div className="segmented">
              <button
                className={view === "edit" ? "on" : ""}
                onClick={() => setView("edit")}
              >
                编辑
              </button>
              <button
                className={view === "backdrop" ? "on" : ""}
                onClick={() => {
                  setView("backdrop");
                  setBackdropSelection(null);
                }}
              >
                底纹
              </button>
              <button
                className={view === "preview" ? "on" : ""}
                onClick={() => setView("preview")}
              >
                预览
              </button>
            </div>
            {view === "backdrop" && (
              <div className="backdrop-tools">
                <button
                  className="ghost"
                  onClick={() => setLibrary({ mode: "backdrop" })}
                >
                  + 图片
                </button>
                <button className="ghost" onClick={addBackdropText}>
                  + 文字
                </button>
              </div>
            )}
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
                : view === "backdrop"
                  ? "底纹模式：正文已隐藏，拖动图片或文字调整位置"
                  : kind === "CrossFold" || kind === "Single"
                    ? "拖动旋转查看 · 双击复位 · ⌘/Ctrl+滚轮缩放"
                    : "拖动旋转 360° · 滑杆控制开合 · ⌘/Ctrl+滚轮缩放"}
            </span>
            {!inspectorOpen && (
              <button
                className="mini panel-expand expand-right tip-end"
                data-tip="展开右侧编辑框"
                aria-label="展开右侧编辑框"
                onClick={() => setInspectorOpen(true)}
              >
                展开
                <Chevron dir="left" />
              </button>
            )}
          </div>

          {view === "preview" ? (
            <Preview3D
              project={project}
              textures={textures}
              loading={rendering}
              zoom={zoom}
              onZoom={applyZoom}
            />
          ) : (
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
              backdropMode={view === "backdrop"}
              backdropSelection={backdropSelection}
              onSelectBackdrop={setBackdropSelection}
              onBackdropChange={setBackdropElements}
            />
          )}
        </section>

        <aside className="inspector">
          <div className="panel-bar end">
            <button
              className="panel-toggle tip-end"
              data-tip="收起右侧编辑框"
              aria-label="收起右侧编辑框"
              onClick={() => setInspectorOpen(false)}
            >
              收起
              <Chevron dir="right" />
            </button>
          </div>
          <div className="inspector-body">
          {content &&
            (view === "backdrop" ? (
              <BackdropEditor
                key={`bd-${content.panel_id}`}
                panel={format.fold.panels.find((item) => item.id === content.panel_id)}
                elements={backdropElements(content.panel_id)}
                assets={project.assets ?? []}
                selectedIndex={
                  backdropSelection?.panelId === content.panel_id
                    ? backdropSelection.index
                    : null
                }
                onSelect={(index) =>
                  setBackdropSelection(
                    index == null
                      ? null
                      : { panelId: content.panel_id, index },
                  )
                }
                onChange={(elements) => setBackdropElements(content.panel_id, elements)}
                onAddImage={() => setLibrary({ mode: "backdrop" })}
                onAddText={addBackdropText}
              />
            ) : (
              <PanelEditor
                key={content.panel_id}
                content={content}
                format={format}
                assets={project.assets ?? []}
                focus={
                  focus && focus.panelId === content.panel_id ? focus : null
                }
                onChange={(next) => updatePanel(content.panel_id, next)}
                onPickFigure={(index) => setLibrary({ mode: "figure", index })}
              />
            ))}
          </div>
        </aside>
      </main>

      {entering && (
        <div className={`editor-loader ${loaderLeaving ? "leaving" : ""}`}>
          <div className="loader-brand">
            <img className="mark" src={logo} alt="" draggable={false} />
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

      {library && (
        <AssetLibrary
          workspace={workspace}
          initialProjectId={active.projectId}
          pick={library.mode !== "manage"}
          onUpload={(asset) =>
            setWorkspace({ ...workspace, assets: [...workspace.assets, asset] })
          }
          onDelete={(assetId) =>
            setWorkspace({
              ...workspace,
              assets: workspace.assets.filter((item) => item.id !== assetId),
            })
          }
          onPick={pickAsset}
          onClose={() => setLibrary(null)}
        />
      )}

      {toastNode}
    </div>
  );
}

function Chevron({ dir }: { dir: "left" | "right" }) {
  return (
    <svg className="chev" viewBox="0 0 12 12" aria-hidden="true">
      <path d={dir === "left" ? "M7.5 2.5 4 6l3.5 3.5" : "M4.5 2.5 8 6l-3.5 3.5"} />
    </svg>
  );
}

function PanelEditor({
  content,
  format,
  assets,
  focus,
  onChange,
  onPickFigure,
}: {
  content: PanelContent;
  format: Format;
  assets: Asset[];
  focus: FocusTarget | null;
  onChange: (next: PanelContent) => void;
  onPickFigure: (index: number) => void;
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
      <div className="field-row">
        <div className="field">
          <span>页眉对齐</span>
          <AlignPicker
            value={content.header_align ?? "left"}
            onChange={(align) => setHeader({ header_align: align })}
          />
        </div>
        <div className="field">
          <span>页脚对齐</span>
          <AlignPicker
            value={content.footer_align ?? "left"}
            onChange={(align) => setHeader({ footer_align: align })}
          />
        </div>
      </div>
      <label className="field" data-field="footer">
        <span>页脚</span>
        <input
          value={content.footer ?? ""}
          placeholder="例如 XR-20 · REV B · 第 1 页"
          onChange={(event) => setHeader({ footer: emptyToNull(event.target.value) })}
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
            <BlockFields
              block={block}
              assets={assets}
              onPickAsset={() => onPickFigure(index)}
              onChange={(next) => setBlock(index, next)}
            />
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

function AlignPicker({
  value,
  onChange,
}: {
  value: Align;
  onChange: (align: Align) => void;
}) {
  return (
    <div className="segmented align-seg">
      {(["left", "center", "right"] as const).map((align) => (
        <button
          key={align}
          className={value === align ? "on" : ""}
          onClick={() => onChange(align)}
        >
          {align === "left" ? "左" : align === "center" ? "中" : "右"}
        </button>
      ))}
    </div>
  );
}

function BackdropEditor({
  panel,
  elements,
  assets,
  selectedIndex,
  onSelect,
  onChange,
  onAddImage,
  onAddText,
}: {
  panel: Panel | undefined;
  elements: BackdropElement[];
  assets: Asset[];
  selectedIndex: number | null;
  onSelect: (index: number | null) => void;
  onChange: (elements: BackdropElement[]) => void;
  onAddImage: () => void;
  onAddText: () => void;
}) {
  const element =
    selectedIndex != null ? elements[selectedIndex] : undefined;

  const update = (mutate: (el: BackdropElement) => BackdropElement) => {
    if (selectedIndex == null) return;
    const list = elements.slice();
    const current = list[selectedIndex];
    if (!current) return;
    list[selectedIndex] = mutate(current);
    onChange(list);
  };

  const numberField = (
    label: string,
    field: "x_mm" | "y_mm" | "w_mm" | "h_mm",
    value: number,
  ) => (
    <label className="field">
      <span>{label}</span>
      <input
        type="number"
        value={Math.round(value * 10) / 10}
        onChange={(event) => {
          const next = Number(event.target.value) || 0;
          update((el) => ({ ...el, [field]: next }) as BackdropElement);
        }}
      />
    </label>
  );

  return (
    <div className="editor">
      <div className="editor-head">
        <span className="eyebrow">底纹模式 · 母版</span>
        <h2>{panel ? panelLabel(panelWidthFormat(panel), panel) : "版心底纹"}</h2>
        <span className="mono">正文已隐藏，只编辑底纹图层</span>
      </div>

      <div className="backdrop-add">
        <button className="ghost" onClick={onAddImage}>
          + 图片
        </button>
        <button className="ghost" onClick={onAddText}>
          + 文字
        </button>
      </div>

      {elements.length === 0 ? (
        <div className="group-empty">
          当前版面还没有底纹元素。添加图片或文字后，可在画布上直接拖动定位。
        </div>
      ) : (
        <div className="backdrop-list">
          {elements.map((item, index) => (
            <button
              key={index}
              className={`backdrop-row ${selectedIndex === index ? "active" : ""}`}
              onClick={() => onSelect(index)}
            >
              <span className="backdrop-kind">
                {item.kind === "image" ? "图片" : "文字"}
              </span>
              <span className="backdrop-label">
                {item.kind === "image"
                  ? assets.find((asset) => asset.id === item.asset_id)?.name ?? "图片缺失"
                  : item.text.slice(0, 12) || "空文字"}
              </span>
              <span className="backdrop-pos">
                {Math.round(item.x_mm)} , {Math.round(item.y_mm)}
              </span>
            </button>
          ))}
        </div>
      )}

      {element && (
        <div className="backdrop-fields">
          <div className="field-row">
            {numberField("X (mm)", "x_mm", element.x_mm)}
            {numberField("Y (mm)", "y_mm", element.y_mm)}
          </div>
          <div className="field-row">
            {numberField("宽 (mm)", "w_mm", element.w_mm)}
            {element.kind === "image" && numberField("高 (mm)", "h_mm", element.h_mm)}
          </div>
          {element.kind === "text" ? (
            <>
              <label className="field">
                <span>文字</span>
                <textarea
                  rows={3}
                  value={element.text}
                  onChange={(event) =>
                    update((el) =>
                      el.kind === "text" ? { ...el, text: event.target.value } : el,
                    )
                  }
                />
              </label>
              <div className="field-row">
                <label className="field">
                  <span>字号 (pt)</span>
                  <input
                    type="number"
                    value={element.size_pt}
                    onChange={(event) =>
                      update((el) =>
                        el.kind === "text"
                          ? { ...el, size_pt: Number(event.target.value) || 6 }
                          : el,
                      )
                    }
                  />
                </label>
                <label className="field">
                  <span>颜色</span>
                  <input
                    type="color"
                    value={element.color}
                    onChange={(event) =>
                      update((el) =>
                        el.kind === "text" ? { ...el, color: event.target.value } : el,
                      )
                    }
                  />
                </label>
              </div>
              <div className="field">
                <span>对齐</span>
                <AlignPicker
                  value={element.align ?? "left"}
                  onChange={(align) =>
                    update((el) =>
                      el.kind === "text" ? { ...el, align } : el,
                    )
                  }
                />
              </div>
            </>
          ) : (
            <div className="field">
              <span>图片</span>
              <span className="mono">
                {assets.find((asset) => asset.id === element.asset_id)?.name ??
                  "图片缺失"}
              </span>
            </div>
          )}
          <button
            className="mini danger"
            onClick={() => {
              onChange(elements.filter((_, index) => index !== selectedIndex));
              onSelect(null);
            }}
          >
            删除该元素
          </button>
        </div>
      )}
    </div>
  );
}

function panelWidthFormat(panel: Panel): Format {
  return {
    kind: "Leaflet",
    trim_w_mm: panel.w_mm,
    trim_h_mm: panel.h_mm && panel.h_mm > 0 ? panel.h_mm : panel.w_mm,
    bleed_mm: 0,
    paper_gsm: 0,
    fold: { name: "", panels: [panel], hinges: [] },
  };
}


function BlockFields({
  block,
  assets,
  onPickAsset,
  onChange,
}: {
  block: Block;
  assets: Asset[];
  onPickAsset: () => void;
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
    case "figure": {
      const asset = block.asset_id
        ? assets.find((item) => item.id === block.asset_id)
        : undefined;
      return (
        <>
          <div className="figure-pick">
            <span className={`figure-thumb ${asset ? "has-image" : ""}`}>
              {asset ? <img src={asset.data} alt={asset.name} draggable={false} /> : "无图"}
            </span>
            <div className="figure-pick-actions">
              <button className="ghost" onClick={onPickAsset}>
                {asset ? "更换图片" : "选择图片"}
              </button>
              {asset && (
                <button
                  className="mini"
                  onClick={() => onChange({ ...block, asset_id: null })}
                >
                  清除
                </button>
              )}
            </div>
          </div>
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
    }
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
