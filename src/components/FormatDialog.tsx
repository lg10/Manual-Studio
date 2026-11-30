import { useState } from "react";
import type { Format } from "../types";
import { BINDING_LABELS, formatPages } from "../types";
import {
  CATEGORIES,
  buildFromSpec,
  panelWidthOf,
  round1,
  specByKey,
  specForFormat,
  specsOf,
  widthForPerFace,
  type FormatCategory,
} from "../formats";
import { compensationMm } from "../workspace";
import FormatDiagramLive from "./FormatDiagramLive";

export default function FormatDialog({
  format,
  onApply,
  onSavePreset,
  onClose,
}: {
  format: Format;
  onApply: (format: Format) => void;
  onSavePreset: (name: string, format: Format) => void;
  onClose: () => void;
}) {
  const initial = specForFormat(format);
  const outsidePanels = format.fold.panels.filter(
    (panel) => panel.side === "Outside",
  ).length;

  const [category, setCategory] = useState<FormatCategory>(
    initial?.category ?? "fold",
  );
  const [specKey, setSpecKey] = useState(initial?.key ?? "tri");
  const [width, setWidth] = useState(format.trim_w_mm);
  const [height, setHeight] = useState(format.trim_h_mm);
  const [bleed, setBleed] = useState(format.bleed_mm);
  const [gsm, setGsm] = useState(format.paper_gsm);
  const [perFace, setPerFace] = useState(outsidePanels || 3);
  const [pages, setPages] = useState(format.pages ?? 8);
  const [presetName, setPresetName] = useState("");
  const [saved, setSaved] = useState(false);
  const [demoTick, setDemoTick] = useState(0);

  const spec = specByKey(specKey);
  const book = spec?.kind === "Book";

  const pick = (key: string) => {
    const next = specByKey(key);
    if (!next) return;
    setSpecKey(key);
    setCategory(next.category);
    setWidth(next.size.w);
    setHeight(next.size.h);
    setBleed(next.size.bleed);
    setGsm(next.size.gsm);
    setPerFace(next.perFace?.default ?? 3);
    setPages(next.pages?.default ?? 8);
    setSaved(false);
    setDemoTick((value) => value + 1);
  };

  const next = () =>
    spec ? buildFromSpec(spec, { width, height, gsm, bleed, perFace, pages }) : format;

  const valid =
    !!spec &&
    width >= 40 &&
    height >= 40 &&
    bleed >= 0 &&
    bleed <= 10 &&
    gsm > 0;

  const c = compensationMm(gsm);
  const panelWidth = spec ? panelWidthOf(spec.kind, width, perFace) : width;

  return (
    <div className="modal-mask" onClick={onClose}>
      <div className="modal modal-wide" onClick={(event) => event.stopPropagation()}>
        <div className="modal-head">
          <div>
            <h2>版式设置</h2>
            <p className="modal-sub">
              换版式时画板按角色或位置自动迁移，内容不会丢失。
            </p>
          </div>
          <button className="mini" onClick={onClose}>
            关闭
          </button>
        </div>

        <div className="segmented category-tabs">
          {CATEGORIES.map((item) => (
            <button
              key={item.key}
              className={category === item.key ? "on" : ""}
              onClick={() => setCategory(item.key)}
            >
              {item.name}
            </button>
          ))}
        </div>

        <div className="format-grid dialog-formats">
          {specsOf(category).map((item) => (
            <button
              key={item.key}
              className={`format-card compact ${specKey === item.key ? "on" : ""}`}
              onClick={() => pick(item.key)}
            >
              <FormatDiagramLive
                specKey={item.key}
                play={specKey === item.key ? demoTick : 0}
              />
              <div className="format-title">
                <strong>{item.name}</strong>
                <em>{item.alias}</em>
              </div>
            </button>
          ))}
        </div>

        {spec && (
          <div className="format-note">
            <strong>
              {spec.name} · {spec.en}
            </strong>
            <span>
              {spec.blurb} {spec.use} {spec.tip ?? ""}
            </span>
          </div>
        )}

        <div className="custom-grid">
          <label>
            {book ? "成品页宽 (mm)" : "展开宽 (mm)"}
            <input
              type="number"
              value={width}
              onChange={(event) => setWidth(Number(event.target.value) || 0)}
            />
          </label>
          {spec?.perFace && (
            <label>
              单块宽 (mm)
              <input
                type="number"
                value={round1(width / Math.max(1, perFace))}
                onChange={(event) => {
                  const single = Number(event.target.value) || 0;
                  setWidth(round1(single * perFace));
                }}
              />
            </label>
          )}
          <label>
            {book ? "成品页高 (mm)" : "展开高 (mm)"}
            <input
              type="number"
              value={height}
              onChange={(event) => setHeight(Number(event.target.value) || 0)}
            />
          </label>
          <label>
            纸张克重
            <input
              type="number"
              value={gsm}
              onChange={(event) => setGsm(Number(event.target.value) || 0)}
            />
          </label>
          <label>
            出血 (mm)
            <input
              type="number"
              value={bleed}
              onChange={(event) => setBleed(Number(event.target.value) || 0)}
            />
          </label>
        </div>

        {spec?.pages && (
          <div className="panel-stepper">
            <span>书册页数</span>
            <div className="stepper">
              <button
                className="ghost"
                onClick={() =>
                  setPages((value) => Math.max(spec.pages!.min, value - 4))
                }
              >
                −
              </button>
              <strong>{pages}</strong>
              <button
                className="ghost"
                onClick={() =>
                  setPages((value) => Math.min(spec.pages!.max, value + 4))
                }
              >
                +
              </button>
            </div>
            <span className="mono">
              共 {Math.ceil(pages / 4) * 4} 页 · 页面按阅读顺序导出
            </span>
          </div>
        )}

        {spec?.perFace && (
          <div className="panel-stepper">
            <span>每面画板数</span>
            <div className="stepper">
              <button
                className="ghost"
                onClick={() => {
                  const next = Math.max(spec.perFace!.min, perFace - 1);
                  setPerFace(next);
                  setWidth(widthForPerFace(width, perFace, next));
                }}
              >
                −
              </button>
              <strong>{perFace}</strong>
              <button
                className="ghost"
                onClick={() => {
                  const next = Math.min(spec.perFace!.max, perFace + 1);
                  setPerFace(next);
                  setWidth(widthForPerFace(width, perFace, next));
                }}
              >
                +
              </button>
            </div>
            <span className="mono">
              共 {perFace * 2} 块 · 单块{" "}
              {round1(panelWidth).toFixed(1)} mm · 展开 {round1(width)} mm
            </span>
          </div>
        )}

        {spec && (
          <dl className="spec dialog-spec">
            <div>
              <dt>折法 / 装订</dt>
              <dd>
                {book ? `${BINDING_LABELS[spec.binding]} · 书册` : spec.name}
              </dd>
            </div>
            {book ? (
              <div>
                <dt>页数</dt>
                <dd>
                  {formatPages(next())} 页（4 的倍数）
                </dd>
              </div>
            ) : (
              <>
                <div>
                  <dt>单块宽</dt>
                  <dd>{panelWidth.toFixed(1)} mm</dd>
                </div>
                {spec.kind === "CFold" && (
                  <div>
                    <dt>折缝补偿</dt>
                    <dd>{c} mm / 折</dd>
                  </div>
                )}
              </>
            )}
            <div>
              <dt>成品尺寸</dt>
              <dd>
                {book
                  ? `${width} × ${height} mm`
                  : `${panelWidth.toFixed(1)} × ${height} mm`}
              </dd>
            </div>
          </dl>
        )}

        <div className="preset-save">
          <input
            placeholder="版式名称（保存为新版式时使用）"
            value={presetName}
            onChange={(event) => {
              setPresetName(event.target.value);
              setSaved(false);
            }}
          />
          <button
            className="ghost"
            disabled={!valid}
            onClick={() => {
              if (!valid || !spec) return;
              const name =
                presetName.trim() ||
                `${spec.name} · ${width}×${height} · ${gsm}g`;
              onSavePreset(name, next());
              setPresetName(name);
              setSaved(true);
            }}
          >
            保存为新版式
          </button>
          {saved && <span className="saved-note">已保存</span>}
        </div>

        <div className="modal-actions">
          <button className="ghost" onClick={onClose}>
            取消
          </button>
          <button className="primary" disabled={!valid} onClick={() => onApply(next())}>
            应用版式
          </button>
        </div>
      </div>
    </div>
  );
}
