import { useMemo, useRef, useState } from "react";
import type { Asset } from "../types";
import { newId, type Workspace } from "../workspace";

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error ?? new Error("读取图片失败"));
    reader.readAsDataURL(file);
  });
}

type NodeKey = "all" | "ungrouped" | `group:${string}` | `project:${string}`;

interface ProjectInfo {
  id: string;
  name: string;
  groupId: string;
  groupName: string;
}

export default function AssetLibrary({
  workspace,
  initialProjectId = null,
  pick = false,
  onUpload,
  onDelete,
  onPick,
  onClose,
}: {
  workspace: Workspace;
  initialProjectId?: string | null;
  pick?: boolean;
  onUpload: (asset: Asset) => void;
  onDelete?: (assetId: string) => void;
  onPick?: (asset: Asset) => void;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const projects = useMemo(() => {
    const map = new Map<string, ProjectInfo>();
    for (const group of workspace.groups) {
      for (const item of group.projects) {
        map.set(item.id, {
          id: item.id,
          name: item.project.meta.title || item.name,
          groupId: group.id,
          groupName: group.name,
        });
      }
    }
    return map;
  }, [workspace.groups]);

  const initialNode: NodeKey =
    initialProjectId && projects.has(initialProjectId)
      ? `project:${initialProjectId}`
      : "all";
  const [node, setNode] = useState<NodeKey>(initialNode);
  const [expanded, setExpanded] = useState<Set<string>>(
    () => new Set(workspace.groups.map((group) => group.id)),
  );

  const infoOf = (asset: Asset) =>
    asset.project_id ? projects.get(asset.project_id) : undefined;

  const countOf = (match: (asset: Asset) => boolean) =>
    workspace.assets.filter(match).length;

  const visible = workspace.assets.filter((asset) => {
    if (node === "ungrouped") {
      if (infoOf(asset)) return false;
    } else if (node.startsWith("group:")) {
      const groupId = node.slice(6);
      if (infoOf(asset)?.groupId !== groupId) return false;
    } else if (node.startsWith("project:")) {
      if (asset.project_id !== node.slice(8)) return false;
    }
    const keyword = query.trim().toLowerCase();
    return keyword === "" || asset.name.toLowerCase().includes(keyword);
  });

  const targetProject =
    node.startsWith("project:") ? projects.get(node.slice(8)) : undefined;
  const targetLabel = targetProject ? targetProject.name : "未分组";

  const heading =
    node === "all"
      ? "全部图片"
      : node === "ungrouped"
        ? "未分组"
        : node.startsWith("group:")
          ? workspace.groups.find((group) => group.id === node.slice(6))?.name ??
            "分组"
          : projects.get(node.slice(8))?.name ?? "说明书";

  const select = (next: NodeKey) => {
    setNode(next);
    setRemoving(null);
  };

  const toggleGroup = (groupId: string) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  const upload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    try {
      for (const file of Array.from(files)) {
        const data = await readFile(file);
        onUpload({
          id: newId(),
          name: file.name || "未命名图片",
          data,
          project_id: targetProject?.id ?? null,
        });
      }
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const ungroupedCount = countOf((asset) => !infoOf(asset));

  return (
    <div className="modal-mask" onClick={onClose}>
      <div className="modal asset-modal" onClick={(event) => event.stopPropagation()}>
        <div className="modal-head">
          <div>
            <h2>{pick ? "选择图片" : "资源库"}</h2>
            <p className="modal-sub">
              {workspace.assets.length} 张图片 · 左侧按分组 / 说明书归档，可跨组选择
            </p>
          </div>
          <button className="mini" onClick={onClose}>
            关闭
          </button>
        </div>

        <div className="asset-upload">
          <span className="asset-target">
            上传到 <strong>{targetLabel}</strong>
          </span>
          <input
            className="asset-search"
            placeholder="搜索图片名"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <button
            className="ghost"
            onClick={() => inputRef.current?.click()}
            disabled={busy}
          >
            {busy ? "读取中…" : "上传新图"}
          </button>
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(event) => void upload(event.target.files)}
          />
        </div>

        <div className="asset-body">
          <nav className="asset-tree" aria-label="图片分组">
            <button
              className={`tree-row ${node === "all" ? "active" : ""}`}
              onClick={() => select("all")}
            >
              <span className="tree-label">全部图片</span>
              <span className="tree-count">{workspace.assets.length}</span>
            </button>
            <button
              className={`tree-row ${node === "ungrouped" ? "active" : ""}`}
              onClick={() => select("ungrouped")}
            >
              <span className="tree-label">未分组</span>
              <span className="tree-count">{ungroupedCount}</span>
            </button>

            {workspace.groups.map((group) => {
              const groupKey: NodeKey = `group:${group.id}`;
              const open = expanded.has(group.id);
              const groupCount = countOf(
                (asset) => infoOf(asset)?.groupId === group.id,
              );
              return (
                <div className="tree-group" key={group.id}>
                  <div
                    className={`tree-row branch ${node === groupKey ? "active" : ""}`}
                  >
                    <button
                      className="tree-caret"
                      aria-label={open ? "折叠分组" : "展开分组"}
                      onClick={() => toggleGroup(group.id)}
                    >
                      {open ? "▾" : "▸"}
                    </button>
                    <button
                      className="tree-label-btn"
                      onClick={() => select(groupKey)}
                    >
                      {group.name}
                    </button>
                    <span className="tree-count">{groupCount}</span>
                  </div>
                  {open &&
                    group.projects.map((project) => {
                      const projectKey: NodeKey = `project:${project.id}`;
                      return (
                        <button
                          key={project.id}
                          className={`tree-row leaf ${
                            node === projectKey ? "active" : ""
                          }`}
                          onClick={() => select(projectKey)}
                        >
                          <span className="tree-label">
                            {project.project.meta.title || project.name}
                          </span>
                          <span className="tree-count">
                            {countOf((asset) => asset.project_id === project.id)}
                          </span>
                        </button>
                      );
                    })}
                  {open && group.projects.length === 0 && (
                    <span className="tree-empty">还没有说明书</span>
                  )}
                </div>
              );
            })}
          </nav>

          <section className="asset-list">
            <div className="asset-list-head">
              <strong>{heading}</strong>
              <span>{visible.length} 张</span>
            </div>
            {visible.length === 0 ? (
              <div className="group-empty">
                {query.trim()
                  ? "没有匹配的图片，换个关键词试试。"
                  : `「${heading}」还没有图片，可以在右上角上传新图。`}
              </div>
            ) : (
              <div className="asset-grid">
                {visible.map((asset) => (
                  <article
                    key={asset.id}
                    className={`asset-card ${pick ? "pickable" : ""}`}
                    onClick={() => pick && onPick?.(asset)}
                  >
                    <img src={asset.data} alt={asset.name} draggable={false} />
                    <span className="asset-name" title={asset.name}>
                      {asset.name}
                    </span>
                    {!pick && onDelete && (
                      <button
                        className={`mini ${removing === asset.id ? "danger" : ""}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          if (removing === asset.id) {
                            onDelete(asset.id);
                            setRemoving(null);
                          } else {
                            setRemoving(asset.id);
                          }
                        }}
                      >
                        {removing === asset.id ? "确认删除" : "删除"}
                      </button>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
