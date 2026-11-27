import { useMemo, useState } from "react";
import type { Project, Theme } from "../types";
import { BINDING_LABELS, formatPages, isBook } from "../types";
import {
  CATEGORIES,
  FORMAT_SPECS,
  buildFromSpec,
  draftForSpec,
  round1,
  specByKey,
  specForFormat,
  specPageLabel,
  specPerFaceLabel,
  specsOf,
  widthForPerFace,
  type FormatCategory,
  type FormatSpec,
} from "../formats";
import {
  addProject,
  createProject,
  newId,
  removeProject,
  type Workspace,
} from "../workspace";
import FormatDiagram from "./FormatDiagram";
import AssetLibrary from "./AssetLibrary";
import WindowControls from "./WindowControls";
import logo from "../assets/maulogo.png";

type Tab = FormatCategory | "mine";

interface Draft {
  step: 1 | 2;
  name: string;
  groupId: string;
  category: Tab;
  specKey: string;
  presetId: string;
  width: number;
  height: number;
  gsm: number;
  bleed: number;
  perFace: number;
  pages: number;
  savePreset: boolean;
  presetName: string;
}

export default function Home({
  workspace,
  theme,
  onChange,
  onOpen,
}: {
  workspace: Workspace;
  theme: Theme;
  onChange: (workspace: Workspace) => void;
  onOpen: (groupId: string, projectId: string, project: Project) => void;
}) {
  const [groupName, setGroupName] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);

  const totalProjects = workspace.groups.reduce(
    (count, group) => count + group.projects.length,
    0,
  );
  const totalSpecs = FORMAT_SPECS.length + workspace.presets.length;
  const preset = draft?.presetId
    ? workspace.presets.find((item) => item.id === draft.presetId)
    : undefined;

  const startDraft = (groupId: string) => {
    const spec = specByKey("tri") ?? FORMAT_SPECS[0];
    const dims = draftForSpec(spec);
    setDraft({
      step: 1,
      name: "未命名说明书",
      groupId,
      category: spec.category,
      specKey: spec.key,
      presetId: "",
      ...dims,
      savePreset: false,
      presetName: "",
    });
  };

  const pickSpec = (spec: FormatSpec) => {
    if (!draft) return;
    const dims = draftForSpec(spec);
    setDraft({
      ...draft,
      category: spec.category,
      specKey: spec.key,
      presetId: "",
      ...dims,
    });
  };

  const pickPreset = (presetId: string) => {
    if (!draft) return;
    const item = workspace.presets.find((entry) => entry.id === presetId);
    if (!item) return;
    setDraft({
      ...draft,
      category: "mine",
      presetId,
      specKey: "",
      width: item.format.trim_w_mm,
      height: item.format.trim_h_mm,
      gsm: item.format.paper_gsm,
      bleed: item.format.bleed_mm,
    });
  };

  const changeTab = (tab: Tab) => {
    if (!draft) return;
    if (tab === "mine") {
      setDraft({
        ...draft,
        category: tab,
        presetId: workspace.presets[0]?.id ?? "",
        specKey: "",
      });
      return;
    }
    const specs = specsOf(tab);
    const next = specs[0];
    if (!next) return;
    const dims = draftForSpec(next);
    setDraft({
      ...draft,
      category: tab,
      specKey: next.key,
      presetId: "",
      ...dims,
    });
  };

  const addGroup = () => {
    const name = groupName.trim();
    if (!name) return;
    onChange({
      ...workspace,
      groups: [...workspace.groups, { id: newId(), name, projects: [] }],
    });
    setGroupName("");
  };

  const spec = draft?.specKey ? specByKey(draft.specKey) : undefined;
  const bookSpec = spec?.kind === "Book";
  const valid =
    !!draft &&
    (preset
      ? true
      : draft.width >= 40 &&
        draft.height >= 40 &&
        draft.bleed >= 0 &&
        draft.bleed <= 10 &&
        draft.gsm > 0);

  const create = () => {
    if (!draft || !valid) return;
    const name = draft.name.trim() || "未命名说明书";
    const format = preset
      ? structuredClone(preset.format)
      : spec
        ? buildFromSpec(spec, {
            width: draft.width,
            height: draft.height,
            gsm: draft.gsm,
            bleed: draft.bleed,
            perFace: draft.perFace,
            pages: draft.pages,
          })
        : undefined;
    if (!format) return;

    if (!preset && spec && draft.savePreset) {
      const presetName =
        draft.presetName.trim() ||
        `${spec.name} · ${format.trim_w_mm}×${format.trim_h_mm} · ${format.paper_gsm}g`;
      onChange({
        ...workspace,
        presets: [
          ...workspace.presets,
          { id: newId(), name: presetName, format: structuredClone(format) },
        ],
      });
    }

    const projectId = newId();
    const project = createProject(name, structuredClone(format), theme);
    const next = addProject(workspace, draft.groupId, {
      id: projectId,
      name,
      updated: Date.now(),
      project,
    });
    onChange(next);
    setDraft(null);
    onOpen(draft.groupId, projectId, project);
  };

  const remove = (groupId: string, projectId: string) => {
    if (pendingDelete !== projectId) {
      setPendingDelete(projectId);
      return;
    }
    onChange(removeProject(workspace, groupId, projectId));
    setPendingDelete(null);
  };

  const now = useMemo(() => Date.now(), [workspace]);

  return (
    <div className="home">
      <header className="topbar" data-tauri-drag-region>
        <div className="brand" data-tauri-drag-region>
          <img className="mark" src={logo} alt="" draggable={false} />
          <div>
            <strong>Manual Studio</strong>
            <span>说明书排版工作台</span>
          </div>
        </div>
        <div className="topbar-meta">
          <span className="chip">{workspace.groups.length} 个分组</span>
          <span className="chip">{totalProjects} 份说明书</span>
          <span className="chip">{totalSpecs} 个版式</span>
        </div>
        <div className="topbar-actions">
          <button className="ghost" onClick={() => setLibraryOpen(true)}>
            资源库
          </button>
          <button
            className="primary"
            onClick={() => startDraft(workspace.groups[0]?.id ?? "")}
            disabled={workspace.groups.length === 0}
          >
            新建说明书
          </button>
        </div>
        <WindowControls />
      </header>

      <main className="home-body">
        {workspace.groups.map((group) => (
          <section className="group" key={group.id}>
            <div className="group-head">
              <div>
                <h2>{group.name}</h2>
                <span>{group.projects.length} 份说明书</span>
              </div>
              <button className="ghost" onClick={() => startDraft(group.id)}>
                + 新建到这里
              </button>
            </div>
            {group.projects.length === 0 ? (
              <div className="group-empty">分组还是空的，新建一份说明书开始。</div>
            ) : (
              <div className="project-grid">
                {group.projects.map((item) => {
                  const spec = specForFormat(item.project.format);
                  return (
                    <article
                      className="project-card"
                      key={item.id}
                      onClick={() => onOpen(group.id, item.id, item.project)}
                    >
                      <div className="project-cover">
                        {spec && (
                          <FormatDiagram
                            specKey={spec.key}
                            className="project-diagram"
                          />
                        )}
                        <span className="project-fold">
                          {item.project.format.fold.name}
                        </span>
                        <strong>{item.project.meta.title}</strong>
                        <span className="project-size">
                          {item.project.format.trim_w_mm}×{item.project.format.trim_h_mm} mm ·{" "}
                          {item.project.format.paper_gsm}g
                          {isBook(item.project.format)
                            ? ` · ${formatPages(item.project.format)} 页`
                            : ""}
                        </span>
                      </div>
                      <div className="project-foot">
                        <span>{new Date(item.updated || now).toLocaleDateString("zh-CN")}</span>
                        <button
                          className={`mini ${pendingDelete === item.id ? "danger" : ""}`}
                          onClick={(event) => {
                            event.stopPropagation();
                            remove(group.id, item.id);
                          }}
                        >
                          {pendingDelete === item.id ? "确认删除" : "删除"}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        ))}

        <section className="group group-new">
          <div className="group-head">
            <h2>新建分组</h2>
          </div>
          <div className="group-create">
            <input
              placeholder="例如：家电 / 户外装备 / 2026 春季"
              value={groupName}
              onChange={(event) => setGroupName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") addGroup();
              }}
            />
            <button className="ghost" onClick={addGroup}>
              添加分组
            </button>
          </div>
        </section>
      </main>

      {draft && (
        <div className="modal-mask" onClick={() => setDraft(null)}>
          <div className="modal modal-wide" onClick={(event) => event.stopPropagation()}>
            <div className="modal-head">
              <div>
                <h2>新建说明书</h2>
                <p className="modal-sub">
                  {draft.step === 1
                    ? "第 1 步 / 共 2 步 · 选择版式形态"
                    : "第 2 步 / 共 2 步 · 设置名称、尺寸与页数"}
                </p>
              </div>
              <button className="mini" onClick={() => setDraft(null)}>
                关闭
              </button>
            </div>

            <div className="wizard-steps">
              <span className={draft.step === 1 ? "on" : "done"}>
                <em>1</em>选择版式
              </span>
              <i />
              <span className={draft.step === 2 ? "on" : ""}>
                <em>2</em>设置尺寸
              </span>
            </div>

            {draft.step === 1 && (
              <>
                <div className="segmented category-tabs">
                  {CATEGORIES.map((category) => (
                    <button
                      key={category.key}
                      className={draft.category === category.key ? "on" : ""}
                      onClick={() => changeTab(category.key)}
                    >
                      {category.name}
                    </button>
                  ))}
                  <button
                    className={draft.category === "mine" ? "on" : ""}
                    onClick={() => changeTab("mine")}
                  >
                    我的版式
                  </button>
                </div>

                {draft.category === "mine" ? (
                  workspace.presets.length === 0 ? (
                    <div className="group-empty">
                      还没有自定义版式。调整规格后勾选「保存为新版式」。
                    </div>
                  ) : (
                    <div className="format-grid">
                      {workspace.presets.map((item) => {
                        const specItem = specForFormat(item.format);
                        return (
                          <button
                            key={item.id}
                            className={`format-card ${draft.presetId === item.id ? "on" : ""}`}
                            onClick={() => pickPreset(item.id)}
                          >
                            {specItem && <FormatDiagram specKey={specItem.key} />}
                            <strong>{item.name}</strong>
                            <span className="format-alias">
                              {item.format.fold.name} · {item.format.trim_w_mm}×
                              {item.format.trim_h_mm} mm
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )
                ) : (
                  <div className="format-grid">
                    {specsOf(draft.category).map((item) => (
                      <button
                        key={item.key}
                        className={`format-card ${draft.specKey === item.key ? "on" : ""}`}
                        onClick={() => pickSpec(item)}
                      >
                        <FormatDiagram specKey={item.key} />
                        <div className="format-title">
                          <strong>{item.name}</strong>
                          <em>{item.alias}</em>
                        </div>
                        <span className="format-en">{item.en}</span>
                        <p className="format-blurb">{item.blurb}</p>
                        <span className="format-use">{item.use}</span>
                        <div className="format-badges">
                          {specPageLabel(item) && <span>{specPageLabel(item)}</span>}
                          {specPerFaceLabel(item) && <span>{specPerFaceLabel(item)}</span>}
                          {item.kind === "Book" && item.binding !== "None" && (
                            <span>{BINDING_LABELS[item.binding]}</span>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}

            {draft.step === 2 && (
              <>
                <div className="modal-row">
                  <label>名称</label>
                  <input
                    value={draft.name}
                    onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                  />
                </div>
                <div className="modal-row">
                  <label>分组</label>
                  <select
                    value={draft.groupId}
                    onChange={(event) => setDraft({ ...draft, groupId: event.target.value })}
                  >
                    {workspace.groups.map((group) => (
                      <option key={group.id} value={group.id}>
                        {group.name}
                      </option>
                    ))}
                  </select>
                </div>

                {spec && !preset && (
                  <>
                    <div className="format-summary">
                      <FormatDiagram specKey={spec.key} />
                      <div>
                        <strong>{spec.name}</strong>
                        <span>
                          {spec.en} · {spec.alias}
                        </span>
                        <p>
                          {spec.blurb} {spec.tip ?? ""}
                        </p>
                      </div>
                    </div>

                    <div className="custom-grid">
                      <label>
                        {bookSpec ? "成品页宽 (mm)" : "展开宽 (mm)"}
                        <input
                          type="number"
                          value={draft.width}
                          onChange={(event) =>
                            setDraft({ ...draft, width: Number(event.target.value) || 0 })
                          }
                        />
                      </label>
                      {spec.perFace && (
                        <label>
                          单块宽 (mm)
                          <input
                            type="number"
                            value={round1(draft.width / Math.max(1, draft.perFace))}
                            onChange={(event) => {
                              const single = Number(event.target.value) || 0;
                              setDraft({
                                ...draft,
                                width: round1(single * draft.perFace),
                              });
                            }}
                          />
                        </label>
                      )}
                      <label>
                        {bookSpec ? "成品页高 (mm)" : "展开高 (mm)"}
                        <input
                          type="number"
                          value={draft.height}
                          onChange={(event) =>
                            setDraft({ ...draft, height: Number(event.target.value) || 0 })
                          }
                        />
                      </label>
                      <label>
                        纸张克重
                        <input
                          type="number"
                          value={draft.gsm}
                          onChange={(event) =>
                            setDraft({ ...draft, gsm: Number(event.target.value) || 0 })
                          }
                        />
                      </label>
                      <label>
                        出血 (mm)
                        <input
                          type="number"
                          value={draft.bleed}
                          onChange={(event) =>
                            setDraft({ ...draft, bleed: Number(event.target.value) || 0 })
                          }
                        />
                      </label>
                      <label className="check-row">
                        <input
                          type="checkbox"
                          checked={draft.savePreset}
                          onChange={(event) =>
                            setDraft({ ...draft, savePreset: event.target.checked })
                          }
                        />
                        保存为新版式
                      </label>
                      {draft.savePreset && (
                        <label>
                          版式名称
                          <input
                            placeholder={`${spec.name} · ${draft.width}×${draft.height}`}
                            value={draft.presetName}
                            onChange={(event) =>
                              setDraft({ ...draft, presetName: event.target.value })
                            }
                          />
                        </label>
                      )}
                    </div>

                    {spec.pages && (
                      <div className="panel-stepper">
                        <span>书册页数</span>
                        <div className="stepper">
                          <button
                            className="ghost"
                            onClick={() => {
                              const next = Math.max(spec.pages!.min, draft.pages - 4);
                              setDraft({ ...draft, pages: next });
                            }}
                          >
                            −
                          </button>
                          <strong>{draft.pages}</strong>
                          <button
                            className="ghost"
                            onClick={() => {
                              const next = Math.min(spec.pages!.max, draft.pages + 4);
                              setDraft({ ...draft, pages: next });
                            }}
                          >
                            +
                          </button>
                        </div>
                        <span className="mono">
                          共 {Math.ceil(draft.pages / 4) * 4} 页 · 页面按阅读顺序导出
                        </span>
                      </div>
                    )}

                    {spec.perFace && (
                      <div className="panel-stepper">
                        <span>每面画板数</span>
                        <div className="stepper">
                          <button
                            className="ghost"
                            onClick={() => {
                              const next = Math.max(spec.perFace!.min, draft.perFace - 1);
                              setDraft({
                                ...draft,
                                perFace: next,
                                width: widthForPerFace(draft.width, draft.perFace, next),
                              });
                            }}
                          >
                            −
                          </button>
                          <strong>{draft.perFace}</strong>
                          <button
                            className="ghost"
                            onClick={() => {
                              const next = Math.min(spec.perFace!.max, draft.perFace + 1);
                              setDraft({
                                ...draft,
                                perFace: next,
                                width: widthForPerFace(draft.width, draft.perFace, next),
                              });
                            }}
                          >
                            +
                          </button>
                        </div>
                        <span className="mono">
                          共 {draft.perFace * 2} 块 · 单块{" "}
                          {round1(draft.width / Math.max(1, draft.perFace)).toFixed(1)} mm ·
                          展开 {round1(draft.width)} × {draft.height} mm
                        </span>
                      </div>
                    )}
                  </>
                )}

                {preset && (
                  <div className="format-note">
                    <strong>{preset.name}</strong>
                    <span>
                      {preset.format.fold.name} · {preset.format.trim_w_mm}×
                      {preset.format.trim_h_mm} mm · {preset.format.paper_gsm}g
                      {isBook(preset.format)
                        ? ` · ${BINDING_LABELS[preset.format.binding ?? "None"]} · ${formatPages(
                            preset.format,
                          )} 页`
                        : ""}
                    </span>
                  </div>
                )}
              </>
            )}

            <div className="modal-actions">
              {draft.step === 1 ? (
                <>
                  <button className="ghost" onClick={() => setDraft(null)}>
                    取消
                  </button>
                  <button
                    className="primary"
                    disabled={!spec && !preset}
                    onClick={() => setDraft({ ...draft, step: 2 })}
                  >
                    下一步：设置尺寸
                  </button>
                </>
              ) : (
                <>
                  <button className="ghost" onClick={() => setDraft({ ...draft, step: 1 })}>
                    上一步
                  </button>
                  <button className="primary" onClick={create} disabled={!valid}>
                    创建并编辑
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {libraryOpen && (
        <AssetLibrary
          workspace={workspace}
          onUpload={(asset) =>
            onChange({ ...workspace, assets: [...workspace.assets, asset] })
          }
          onDelete={(assetId) =>
            onChange({
              ...workspace,
              assets: workspace.assets.filter((item) => item.id !== assetId),
            })
          }
          onClose={() => setLibraryOpen(false)}
        />
      )}
    </div>
  );
}
