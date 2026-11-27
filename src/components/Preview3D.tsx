import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { BindingKind, Panel, PanelRole, Project } from "../types";
import { BINDING_LABELS, formatPages, isBook, panelsOn } from "../types";
import { useCanvasZoom } from "../useCanvasZoom";

const STAGE_WIDTH = 640;
const DEFAULT_YAW = -24;
const DEFAULT_PITCH = 14;

interface Cell {
  inside: Panel;
  outside: Panel | undefined;
  w: number;
}

export default function Preview3D({
  project,
  textures,
  loading,
  zoom,
  onZoom,
}: {
  project: Project;
  textures: string[] | null;
  loading: boolean;
  zoom: number;
  onZoom: (next: number) => void;
}) {
  const [progress, setProgress] = useState(0);
  const [yaw, setYaw] = useState(DEFAULT_YAW);
  const [pitch, setPitch] = useState(DEFAULT_PITCH);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  useCanvasZoom(scrollRef, zoom, onZoom, ".preview-frame");

  const format = project.format;
  const kind = format.fold.kind ?? "CFold";
  const book = isBook(format);
  const pageW = Math.min(420, STAGE_WIDTH * 0.62);
  const pageH = (pageW * format.trim_h_mm) / format.trim_w_mm;
  const pxPerMm = STAGE_WIDTH / format.trim_w_mm;
  const height = format.trim_h_mm * pxPerMm;

  const outside = panelsOn(format, "Outside");
  const inside = panelsOn(format, "Inside");

  const slice = (
    panel: Panel,
    face: 0 | 1,
    flipped: boolean,
  ): CSSProperties => ({
    backgroundImage: textures ? `url(${textures[face]})` : undefined,
    backgroundSize: `${STAGE_WIDTH}px ${height}px`,
    backgroundPosition: `-${panel.x_mm * pxPerMm}px -${(panel.y_mm ?? 0) * pxPerMm}px`,
    transform: flipped ? "rotateY(180deg)" : undefined,
  });

  const twoSided = (
    inner: Panel | undefined,
    outer: Panel | undefined,
    flipped: boolean,
    extra?: CSSProperties,
  ) => (
    <div className="fold-face" style={extra}>
      {inner && <div className="face-side" style={slice(inner, 1, false)} />}
      {outer && (
        <div className="face-side reverse" style={slice(outer, 0, flipped)} />
      )}
    </div>
  );

  const fold = progress / 100;
  let body: ReactNode;
  let stageHeight = height + 150;
  let slider = true;
  let note = "";
  let leftLabel = "展开";
  let rightLabel = "合起";
  /** 旋转中轴（px，相对 orbit 左上角）；null 表示画面中心。 */
  let pivotX: number | null = null;

  if (book) {
    const count = formatPages(format);
    const binding = format.binding ?? "None";
    slider = true;
    if (binding === "None") {
      stageHeight = pageH + 190;
      leftLabel = "收起";
      rightLabel = "铺开";
      note =
        "卡套 / 抽拉式：内页作为独立卡片与底板一起排版，按阅读顺序逐张输出。";
      const meanShift =
        (progress / 100) * 26 * ((count - 1) / 2) - (count * 26) / 4;
      pivotX = pageW / 2 + meanShift;
      body = (
        <div className="fan-stage" style={{ width: pageW + 220, height: pageH + 40 }}>
          {Array.from({ length: count }).map((_, index) => (
            <div
              key={index}
              className="fan-card"
              style={{
                width: pageW,
                height: pageH,
                zIndex: count - index,
                transform: `translateX(${
                  (progress / 100) * index * 26 - (count * 26) / 4
                }px) translateY(${(progress / 100) * index * -8}px) rotate(${
                  (progress / 100) * index * 1.6
                }deg)`,
                backgroundImage: textures?.[index]
                  ? `url(${textures[index]})`
                  : undefined,
              }}
            >
              <span className="fan-index">{index + 1}</span>
            </div>
          ))}
        </div>
      );
    } else {
      stageHeight = pageH + 190;
      leftLabel = "合上";
      rightLabel = "翻开";
      note = `${BINDING_LABELS[binding]}：书册按页排版，封面在左；书脊的钉线、胶槽或圈孔按装订方式示意。`;
      const depth = Math.min(30, 8 + count * 0.9);
      const layers = Array.from({ length: Math.max(3, Math.min(9, count)) });
      body = (
        <div
          className="book-stage"
          style={{ width: pageW, height: pageH, transformStyle: "preserve-3d" }}
        >
          <div
            className="book-block"
            style={{ width: pageW, height: pageH }}
          >
            {layers.map((_, index) => (
              <div
                key={index}
                className="book-layer"
                style={{
                  transform: `translateZ(${-index * (depth / layers.length)}px)`,
                  backgroundImage:
                    index === 0 && textures?.[1]
                      ? `url(${textures[1]})`
                      : undefined,
                }}
              />
            ))}
          </div>
          <div
            className="book-cover"
            style={{
              width: pageW,
              height: pageH,
              transformOrigin: "0% 50%",
              transform: `rotateY(${-progress * 1.55}deg)`,
              backgroundImage: textures?.[0] ? `url(${textures[0]})` : undefined,
            }}
          />
          <Spine binding={binding} height={pageH} depth={depth} />
          <span className="book-pages-count">{count} 页</span>
        </div>
      );
    }
  } else if (kind === "CrossFold") {
    slider = false;
    stageHeight = Math.min(560, height) + 140;
    note = "十字折：先竖折再横折，摊开是一整张大图；这里以 2D 展开图显示折线位置。";
    body = (
      <div className="cross-stage" style={{ width: STAGE_WIDTH * 0.78 }}>
        <div
          className="cross-sheet"
          style={{
            aspectRatio: `${format.trim_w_mm} / ${format.trim_h_mm}`,
            backgroundImage: textures?.[0] ? `url(${textures[0]})` : undefined,
          }}
        >
          <span className="cross-fold vertical" />
          <span className="cross-fold horizontal" />
          <span className="cross-tag tl">版面 1</span>
          <span className="cross-tag tr">版面 2</span>
          <span className="cross-tag br">版面 3</span>
          <span className="cross-tag bl">版面 4</span>
        </div>
      </div>
    );
  } else if (kind === "Single") {
    slider = false;
    const singleW = STAGE_WIDTH * 0.62;
    const singleH = (singleW * format.trim_h_mm) / format.trim_w_mm;
    stageHeight = singleH + 150;
    const sticker = format.template === "sticker";
    note = sticker
      ? "不干胶标签：底纸直接贴在产品或包装上，文字需精简，四周留出模切余量。"
      : "单页：不折叠，正反面各一块整版；正面用于主视觉，反面放参数与警示。";
    body = (
      <div className="single-stage" style={{ width: singleW, height: singleH }}>
        <div
          className="single-sheet"
          style={{
            width: singleW,
            height: singleH,
            backgroundImage: textures?.[0] ? `url(${textures[0]})` : undefined,
          }}
        />
      </div>
    );
  } else if (kind === "HalfFold") {
    const [leftIn, rightIn] = inside;
    const [leftOut, rightOut] = outside;
    // 折合后剩左半幅，中轴随之移到左半幅中心。
    pivotX = STAGE_WIDTH * (0.5 - 0.25 * fold);
    body = (
      <div className="fold-row" style={{ width: STAGE_WIDTH, height }}>
        {twoSided(leftIn, leftOut, true, {
          width: STAGE_WIDTH / 2,
          height,
          transformOrigin: "50% 50%",
        })}
        {twoSided(rightIn, rightOut, true, {
          width: STAGE_WIDTH / 2,
          height,
          transformOrigin: "0% 50%",
          transform: `rotateY(${-fold * 180}deg)`,
        })}
      </div>
    );
    note =
      "对折：中间折一次，右边（正面）向左覆盖；折合后共 4 面，封面在最外。";
  } else if (kind === "GateFold") {
    const c = inside[1];
    const l = inside[0];
    const r = inside[2];
    const cOut = outside[1];
    const lOut = outside[0];
    const rOut = outside[2];
    if (c) {
      const foldedCenter = (l?.w_mm ?? 0) * pxPerMm + (c.w_mm * pxPerMm) / 2;
      pivotX = STAGE_WIDTH / 2 + (foldedCenter - STAGE_WIDTH / 2) * fold;
    }
    body = (
      <div className="fold-row" style={{ width: STAGE_WIDTH, height }}>
        {l &&
          twoSided(l, lOut, true, {
            width: l.w_mm * pxPerMm,
            height,
            transformOrigin: "100% 50%",
            transform: `rotateY(${fold * 180}deg)`,
          })}
        {c &&
          twoSided(c, cOut, true, {
            width: c.w_mm * pxPerMm,
            height,
            transformOrigin: "50% 50%",
          })}
        {r &&
          twoSided(r, rOut, true, {
            width: r.w_mm * pxPerMm,
            height,
            transformOrigin: "0% 50%",
            transform: `rotateY(${-fold * 180}deg)`,
          })}
      </div>
    );
    note =
      "关门折：左右两翼向中间合拢，中板是最大主版面，适合整幅产品图。";
  } else if (kind === "RollFold") {
    const cells: Cell[] = inside.map((panel, index) => ({
      inside: panel,
      outside: outside[index],
      w: panel.w_mm * pxPerMm,
    }));
    body = pleatStage(cells, height, fold, () => -1);
    if (cells.length > 0) pivotX = cells[0].w / 2;
    note =
      "宝塔折：三块依次向内收叠，宽度逐层递减（内窄外宽），避免折后鼓包。";
  } else if (kind === "Accordion" || kind === "ParallelFold") {
    const cells: Cell[] = inside.map((panel, index) => ({
      inside: panel,
      outside: outside[outside.length - 1 - index],
      w: (STAGE_WIDTH / inside.length) * (format.trim_w_mm / format.trim_w_mm),
    }));
    const equal = STAGE_WIDTH / inside.length;
    const mapped = cells.map((cell) => ({ ...cell, w: equal }));
    body = pleatStage(
      mapped,
      height,
      fold,
      kind === "Accordion" ? (i) => (i % 2 === 1 ? 1 : -1) : () => -1,
    );
    if (mapped.length > 0) pivotX = mapped[0].w / 2;
    note =
      kind === "Accordion"
        ? `风琴折：每面 ${outside.length} 块等宽画板交替山折与谷折，全部折合后叠成一叠。`
        : `平行折：每面 ${outside.length} 块等宽画板同方向连续折，折合后呈手风琴叠。`;
  } else {
    const pick = (panels: Panel[], role: PanelRole) =>
      panels.find((panel) => panel.role === role);
    const frontIn = pick(inside, "InsideFront");
    const backIn = pick(inside, "InsideBack");
    const tuckIn = pick(inside, "InsideTuck");
    const frontOut = pick(outside, "FrontCover");
    const backOut = pick(outside, "BackCover");
    const tuckOut = pick(outside, "TuckFlap");

    const tuckAmount = Math.min(progress / 55, 1);
    const coverAmount = Math.max(Math.min((progress - 45) / 55, 1), 0);
    const tuck = tuckAmount * 180;
    const cover = coverAmount * 180;

    if (kind === "CFold" && frontIn && backIn) {
      // 折合后中页居中：中轴从展开中心滑到中页中心。
      const foldedCenter =
        frontIn.w_mm * pxPerMm + (backIn.w_mm * pxPerMm) / 2;
      const amount = Math.max(tuckAmount, coverAmount);
      pivotX = STAGE_WIDTH / 2 + (foldedCenter - STAGE_WIDTH / 2) * amount;
    }

    if (kind === "CFold" && frontIn && backIn && tuckIn) {
      body = (
        <div className="fold-row" style={{ width: STAGE_WIDTH, height }}>
          {twoSided(frontIn, frontOut, true, {
            width: frontIn.w_mm * pxPerMm,
            height,
            transformOrigin: "100% 50%",
            transform: `translateZ(${0.4 + coverAmount * 1.2}px) rotateY(${cover}deg)`,
          })}
          {twoSided(backIn, backOut, true, {
            width: backIn.w_mm * pxPerMm,
            height,
            transformOrigin: "50% 50%",
          })}
          {twoSided(tuckIn, tuckOut, true, {
            width: tuckIn.w_mm * pxPerMm,
            height,
            transformOrigin: "0% 50%",
            transform: `translateZ(${0.4 + tuckAmount * 0.6}px) rotateY(${-tuck}deg)`,
          })}
        </div>
      );
      note =
        "内面朝上：折入页先向左折到中页上，正面再向右折覆盖。接缝落在正面左侧。";
    } else {
      const c = inside[0];
      const cOut = outside[0];
      body = (
        <div className="fold-row" style={{ width: STAGE_WIDTH, height }}>
          {c &&
            twoSided(c, cOut, true, {
              width: STAGE_WIDTH,
              height,
              transformOrigin: "50% 50%",
            })}
        </div>
      );
      note = "单面预览：未识别的折法，仅显示表面。";
    }
  }

  function pleatStage(
    cells: Cell[],
    cellHeight: number,
    amount: number,
    sign: (index: number) => number,
  ): ReactNode {
    const count = cells.length;
    if (count === 0) return null;
    const totalFrom = (index: number) =>
      cells.slice(index).reduce((sum, cell) => sum + cell.w, 0);
    const chain = (index: number): ReactNode => {
      const cell = cells[index];
      return (
        <div className="pleat-cell" style={{ width: cell.w, height: cellHeight }}>
          {twoSided(cell.inside, cell.outside, false, {
            width: cell.w,
            height: cellHeight,
          })}
          {index + 1 < count && (
            <div
              className="pleat-hinge"
              style={{
                left: cell.w,
                width: totalFrom(index + 1),
                height: cellHeight,
                transformOrigin: "0% 50%",
                transform: `rotateY(${sign(index) * amount * 180}deg)`,
              }}
            >
              {chain(index + 1)}
            </div>
          )}
        </div>
      );
    };
    return (
      <div className="pleat-stage" style={{ width: STAGE_WIDTH, height: cellHeight }}>
        <div className="pleat-root" style={{ width: cells[0].w, height: cellHeight }}>
          {chain(0)}
        </div>
      </div>
    );
  }

  return (
    <div className="preview-wrap" ref={scrollRef}>
      <div className="preview-frame" style={{ zoom }}>
        <div
          className="orbit-viewport"
          style={{ height: stageHeight }}
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            drag.current = { x: event.clientX, y: event.clientY };
            setDragging(true);
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            const last = drag.current;
            if (!last) return;
            const dx = event.clientX - last.x;
            const dy = event.clientY - last.y;
            drag.current = { x: event.clientX, y: event.clientY };
            setYaw((value) => value + dx * 0.45);
            setPitch((value) => Math.max(-75, Math.min(75, value + dy * 0.35)));
          }}
          onPointerUp={() => {
            drag.current = null;
            setDragging(false);
          }}
          onPointerCancel={() => {
            drag.current = null;
            setDragging(false);
          }}
          onDoubleClick={() => {
            setYaw(DEFAULT_YAW);
            setPitch(DEFAULT_PITCH);
          }}
        >
          <div
            className={`orbit ${dragging ? "dragging" : ""}`}
            style={{
              transform: `rotateX(${pitch}deg) rotateY(${yaw}deg)`,
              transformOrigin: pivotX != null ? `${pivotX}px 50%` : undefined,
            }}
          >
            {body}
          </div>
          <span className="orbit-hint">拖动旋转 · 双击复位</span>
          {!textures && loading && (
            <div className="preview-loading">
              <span className="spinner" />
              <strong>正在生成 3D 样张…</strong>
              <span>排版完成后即可拖动旋转</span>
            </div>
          )}
        </div>
      </div>

      {slider && (
        <div className="fold-controls">
          <button className="ghost" onClick={() => setProgress(0)}>
            {leftLabel}
          </button>
          <input
            type="range"
            min={0}
            max={100}
            value={progress}
            onChange={(event) => setProgress(Number(event.target.value))}
          />
          <button className="ghost" onClick={() => setProgress(100)}>
            {rightLabel}
          </button>
          <span className="mono">{Math.round(progress)}%</span>
        </div>
      )}
      <p className="fold-note">{note}</p>
    </div>
  );
}

function Spine({
  binding,
  height,
  depth,
}: {
  binding: BindingKind;
  height: number;
  depth: number;
}) {
  if (binding === "WireO" || binding === "Coil") {
    const rings = Array.from({ length: 7 });
    return (
      <div className={`book-spine ${binding === "Coil" ? "coil" : "wire"}`} style={{ height }}>
        {rings.map((_, index) => (
          <span
            key={index}
            className="book-ring"
            style={{ top: `${(index + 0.5) * (height / 7) - 7}px` }}
          />
        ))}
      </div>
    );
  }
  if (binding === "SaddleStitch") {
    return (
      <div className="book-spine saddle" style={{ height }}>
        <span className="book-staple" style={{ top: "24%" }} />
        <span className="book-staple" style={{ top: "62%" }} />
      </div>
    );
  }
  return (
    <div
      className={`book-spine glue ${binding === "Case" ? "case" : ""}`}
      style={{ height, width: binding === "Case" ? 10 : 6, transform: `translateZ(${-depth}px)` }}
    />
  );
}
