import { useRef, useState } from "react";
import type { Asset } from "../types";
import { assetCategory, newId, type Workspace } from "../workspace";

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error ?? new Error("读取图片失败"));
    reader.readAsDataURL(file);
  });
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
  const [target, setTarget] = useState(initialProjectId ?? "");
  const [removing, setRemoving] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const projects = workspace.groups.flatMap((group) =>
    group.projects.map((item) => ({ id: item.id, name: item.name })),
  );

  const sections = new Map<string, Asset[]>();
  for (const asset of workspace.assets) {
    const key = assetCategory(asset, workspace);
    const list = sections.get(key) ?? [];
    list.push(asset);
    sections.set(key, list);
  }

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
          project_id: target || null,
        });
      }
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className="modal-mask" onClick={onClose}>
      <div className="modal asset-modal" onClick={(event) => event.stopPropagation()}>
        <div className="modal-head">
          <div>
            <h2>{pick ? "选择图片" : "资源库"}</h2>
            <p className="modal-sub">
              {workspace.assets.length} 张图片 · 按说明书分组，可跨组引用
            </p>
          </div>
          <button className="mini" onClick={onClose}>
            关闭
          </button>
        </div>

        <div className="asset-upload">
          <select value={target} onChange={(event) => setTarget(event.target.value)}>
            <option value="">未分组</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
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

        {workspace.assets.length === 0 ? (
          <div className="group-empty">还没有图片，先上传几张产品图或示意图。</div>
        ) : (
          <div className="asset-groups">
            {[...sections.entries()].map(([name, assets]) => (
              <section key={name} className="asset-group">
                <h3>
                  {name}
                  <span>{assets.length}</span>
                </h3>
                <div className="asset-grid">
                  {assets.map((asset) => (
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
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
