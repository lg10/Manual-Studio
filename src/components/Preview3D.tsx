import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import type { BindingKind, Panel, PanelRole, Project } from "../types";
import { BINDING_LABELS, formatPages, isBook, panelsOn } from "../types";
import { useCanvasZoom } from "../useCanvasZoom";
import LogoLoader from "./LogoLoader";

const STAGE_WIDTH = 640;
const DEFAULT_YAW = -24;
const DEFAULT_PITCH = 14;
const ANGLE_LIMIT = 360;
const FOLD_MS = 640;
/** 每折一层的 Z 间距，折合后叠成一摞时才看得出厚度。 */
const LAYER_GAP = 1.8;

interface Cell {
  inside: Panel;
  outside: Panel | undefined;
  w: number;
}

const rad = (deg: number) => (deg * Math.PI) / 180;
/** 绕竖直轴转 deg 后，宽度 len 在屏幕上的投影长度。 */
const proj = (len: number, deg: number) => len * Math.cos(rad(deg));
/** 纸面越接近侧对光线越暗，折动时画面才有明暗变化。 */
const shadeAt = (deg: number) => Math.min(0.2, Math.abs(Math.sin(rad(deg))) * 0.15);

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
  const progressRef = useRef(0);
  const foldFrame = useRef(0);
  // 视图状态放在 ref 里直接改样式：拖动旋转时不做 React 重渲染，画面才能跟手。
  const view = useRef({ yaw: DEFAULT_YAW, pitch: DEFAULT_PITCH });
  // 角度的 React 镜像，用来驱动旋转进度条。
  const [angles, setAngles] = useState({ yaw: DEFAULT_YAW, pitch: DEFAULT_PITCH });
  const orbitRef = useRef<HTMLDivElement | null>(null);
  const orbitBodyRef = useRef<HTMLDivElement | null>(null);
  // 画面平移补偿：把纸张包围盒的中心钉在画布中心，转动就不会被折起的内容带偏。
  const shift = useRef({ x: 0, y: 0 });
  // 折叠跳变后纸面还可能带着 CSS 过渡滑动，过渡期间要补几帧再钉。
  const settleFrame = useRef(0);
  const lastPaintedFold = useRef(progress);
  const frame = useRef(0);
  const drag = useRef<{ px: number; py: number; yaw: number; pitch: number } | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  // 进入预览时自动适配出来的缩放值；用户手动缩放后就不再自动接管。
  const fitZoom = useRef<number | null>(null);
  // 预览始终以画面中心缩放，不产生滚动条，也不做光标锚定滚动。
  useCanvasZoom(scrollRef, zoom, onZoom, ".preview-frame", { anchor: false });

  progressRef.current = progress;

  /**
   * 角度只写样式，拖动时不走 React 重渲染。平移放在旋转前面（外层），
   * 所以它是屏幕空间的补偿：不论开合到哪一步、镜头转到哪个角度，
   * 纸张的可视包围盒中心都会被挪回画布正中，旋转看起来就绕当前状态自身进行。
   */
  const paint = () => {
    const el = orbitRef.current;
    const body = orbitBodyRef.current;
    if (!el) return;
    const { yaw, pitch } = view.current;
    const apply = () => {
      el.style.transform = `translate3d(${shift.current.x}px, ${shift.current.y}px, 0) rotateX(${pitch}deg) rotateY(${yaw}deg)`;
    };
    apply();
    if (!body) return;
    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
    for (const paper of body.querySelectorAll("[data-paper]")) {
      const rect = paper.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) continue;
      left = Math.min(left, rect.left);
      top = Math.min(top, rect.top);
      right = Math.max(right, rect.right);
      bottom = Math.max(bottom, rect.bottom);
    }
    const viewport = el.parentElement;
    if (!viewport || !Number.isFinite(left)) return;
    const box = viewport.getBoundingClientRect();
    // 标尺实测缩放比，不直接信任 CSS zoom：不同内核的 rect 是否含 zoom 并不一致。
    const probe = el.closest(".preview-frame")?.querySelector(".preview-frame-probe");
    const probeWidth = probe ? probe.getBoundingClientRect().width : 0;
    const scale = probeWidth > 1 ? probeWidth / 100 : zoom || 1;
    shift.current = {
      x: shift.current.x + (box.left + box.width / 2 - (left + right) / 2) / scale,
      y: shift.current.y + (box.top + box.height / 2 - (top + bottom) / 2) / scale,
    };
    apply();
  };

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      cancelAnimationFrame(foldFrame.current);
      cancelAnimationFrame(settleFrame.current);
    },
    [],
  );

  /**
   * 量出当前折叠状态下所有纸面的屏幕包围盒，换算出整块样张刚好装进可视区的缩放。
   * 进入时统一收拢到“完整可见”，但最多放大到 100%，避免样张发虚。
   */
  const fitView = () => {
    const scroll = scrollRef.current;
    const orbit = orbitRef.current;
    const body = orbitBodyRef.current;
    if (!scroll || !orbit || !body) return;
    const probe = orbit.closest(".preview-frame")?.querySelector(".preview-frame-probe");
    const probeWidth = probe ? probe.getBoundingClientRect().width : 0;
    const scale = probeWidth > 1 ? probeWidth / 100 : zoom || 1;
    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
    for (const paper of body.querySelectorAll("[data-paper]")) {
      const rect = paper.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) continue;
      left = Math.min(left, rect.left);
      top = Math.min(top, rect.top);
      right = Math.max(right, rect.right);
      bottom = Math.max(bottom, rect.bottom);
    }
    const width = right - left;
    const boxHeight = bottom - top;
    if (!Number.isFinite(left) || width < 1 || boxHeight < 1) return;
    // 留边按屏幕像素算，换算回 frame 本地像素时除以当前缩放。
    const availW = scroll.clientWidth - 64 * scale;
    const availH = scroll.clientHeight - 64 * scale;
    if (availW < 40 || availH < 40) return;
    const ratio = Math.min(availW / width, availH / boxHeight);
    const target = Math.max(0.1, Math.min(1, Math.round(zoom * ratio * 100) / 100));
    fitZoom.current = target;
    if (Math.abs(target - zoom) >= 0.005) onZoom(target);
  };

  // 每次进入预览都按当前窗口尺寸适配一次，不继承上一个视图的缩放。
  useEffect(() => {
    const raf = requestAnimationFrame(() => fitView());
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 侧栏开合会改变可视区大小：用户没手动缩放过时跟着重新适配。
  useEffect(() => {
    const scroll = scrollRef.current;
    if (!scroll) return;
    let raf = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        if (fitZoom.current !== null && Math.abs(zoom - fitZoom.current) > 0.02) return;
        fitView();
      });
    });
    observer.observe(scroll);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom]);

  const releaseFrame = () => {
    if (frame.current) {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    }
  };

  const resetView = () => {
    view.current = { yaw: DEFAULT_YAW, pitch: DEFAULT_PITCH };
    setAngles({ yaw: DEFAULT_YAW, pitch: DEFAULT_PITCH });
    const el = orbitRef.current;
    if (!el) return;
    el.style.transition = "transform 220ms cubic-bezier(0.2, 0.7, 0.3, 1)";
    paint();
    window.setTimeout(() => {
      if (orbitRef.current) orbitRef.current.style.transition = "";
    }, 240);
  };

  const applyAngle = (axis: "yaw" | "pitch", value: number) => {
    const clamped = Math.max(-ANGLE_LIMIT, Math.min(ANGLE_LIMIT, value));
    view.current[axis] = clamped;
    setAngles((prev) => ({ ...prev, [axis]: clamped }));
    if (orbitRef.current) orbitRef.current.style.transition = "none";
    paint();
  };

  /** 按钮开合时缓动到目标进度，折叠过程才有"翻纸"的节奏。 */
  const animateFold = (target: number) => {
    cancelAnimationFrame(foldFrame.current);
    const from = progressRef.current;
    if (Math.abs(target - from) < 0.5) {
      setProgress(target);
      return;
    }
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / FOLD_MS);
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      setProgress(from + (target - from) * eased);
      foldFrame.current = t < 1 ? requestAnimationFrame(step) : 0;
    };
    foldFrame.current = requestAnimationFrame(step);
  };

  const format = project.format;
  const kind = format.fold.kind ?? "CFold";
  const book = isBook(format);
  const pageW = Math.min(420, STAGE_WIDTH * 0.62);
  const pageH = (pageW * format.trim_h_mm) / format.trim_w_mm;
  const pxPerMm = STAGE_WIDTH / format.trim_w_mm;
  const height = format.trim_h_mm * pxPerMm;

  useLayoutEffect(() => {
    paint();
    if (lastPaintedFold.current === progress) return;
    lastPaintedFold.current = progress;
    // 书页封面等纸面带着 CSS 过渡，折叠后的姿势还会滑动一小段：多补几帧再钉稳。
    cancelAnimationFrame(settleFrame.current);
    const until = performance.now() + 260;
    const step = (now: number) => {
      paint();
      settleFrame.current = now < until ? requestAnimationFrame(step) : 0;
    };
    settleFrame.current = requestAnimationFrame(step);
  });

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

  // WKWebView 的某些合成路径不做背面剔除、3D 层还会按 DOM 顺序压盖，
  // 所以按"面板折角 + 相机角度"只渲染朝向镜头的那一面，不依赖 backface-visibility。
  const facesViewer = (panelDeg: number) => {
    const rad = Math.PI / 180;
    return (
      Math.cos(angles.pitch * rad) * Math.cos((angles.yaw + panelDeg) * rad) >= 0
    );
  };
  // 从纸摞背面看时，叠放次序整体翻转：贴背页在近处，封面在远处。
  const backSide = !facesViewer(0);

  const twoSided = (
    inner: Panel | undefined,
    outer: Panel | undefined,
    extra?: CSSProperties,
    shade = 0,
    angle = 0,
  ) => {
    const showInside = facesViewer(angle) || !outer;
    const panel = showInside ? inner : outer;
    return (
      <div className="fold-face" data-paper style={extra}>
        {panel && (
          <div
            className={`face-side${showInside ? "" : " reverse"}`}
            style={slice(panel, showInside ? 1 : 0, !showInside)}
          />
        )}
        <span className="paper-edge top" />
        <span className="paper-edge bottom" />
        <span className="paper-edge left" />
        <span className="paper-edge right" />
        <span className="face-shade" style={{ opacity: shade }} />
      </div>
    );
  };

  const fold = progress / 100;
  let body: ReactNode;
  let stageHeight = height + 150;
  let slider = true;
  let note = "";
  let leftLabel = "展开";
  let rightLabel = "合起";
  // 折叠后可视内容会偏离画布中心，按投影包围盒把整块内容推回中心。
  let offsetX = 0;
  let offsetY = 0;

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
      const spread = progress / 100;
      const stageW = pageW + 220;
      const stageH = pageH + 40;
      const dxMin = -(count * 26) / 4;
      const dxMax = spread * (count - 1) * 26 - (count * 26) / 4;
      offsetX = stageW / 2 - (dxMin + dxMax + pageW) / 2;
      const dyTop = Math.min(0, spread * (count - 1) * -8);
      offsetY = stageH / 2 - (dyTop + pageH) / 2;
      body = (
        <div className="fan-stage" style={{ width: stageW, height: stageH }}>
          {Array.from({ length: count }).map((_, index) => (
            <div
              key={index}
              className="fan-card"
              data-paper
              style={{
                width: pageW,
                height: pageH,
                zIndex: count - index,
                transform: `translate3d(${
                  spread * index * 26 - (count * 26) / 4
                }px, ${spread * index * -8}px, ${spread * index * 1.2}px) rotate(${
                  spread * index * 1.6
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
      const coverAngle = progress * 1.55;
      const coverFar = proj(pageW, coverAngle);
      offsetX =
        pageW / 2 - (Math.min(0, coverFar) + Math.max(pageW, coverFar)) / 2;
      body = (
        <div
          className="book-stage"
          style={{ width: pageW, height: pageH, transformStyle: "preserve-3d" }}
        >
          <div
            className="book-block"
            data-paper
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
            data-paper
            style={{
              width: pageW,
              height: pageH,
              transformOrigin: "0% 50%",
              transform: `translateZ(1.6px) rotateY(${-coverAngle}deg)`,
              backgroundImage: textures?.[0] ? `url(${textures[0]})` : undefined,
            }}
          >
            <span
              className="face-shade"
              style={{ opacity: shadeAt(coverAngle) }}
            />
          </div>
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
          data-paper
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
          data-paper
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
    const half = STAGE_WIDTH / 2;
    const foldAngle = fold * 180;
    const rightEnd = half + proj(half, foldAngle);
    offsetX =
      STAGE_WIDTH / 2 - (Math.min(0, rightEnd) + Math.max(half, rightEnd)) / 2;
    body = (
      <div className="fold-row" style={{ width: STAGE_WIDTH, height }}>
        {twoSided(leftIn, leftOut, {
          width: half,
          height,
          zIndex: backSide ? 2 : 1,
          transformOrigin: "50% 50%",
        })}
        {twoSided(
          rightIn,
          rightOut,
          {
            width: half,
            height,
            zIndex: backSide ? 1 : 2,
            transformOrigin: "0% 50%",
            transform: `translateZ(${fold * 2.2}px) rotateY(${-foldAngle}deg)`,
          },
          shadeAt(foldAngle),
          -foldAngle,
        )}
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
    if (c && l) {
      const lw = l.w_mm * pxPerMm;
      const cw = c.w_mm * pxPerMm;
      const rw = (r?.w_mm ?? 0) * pxPerMm;
      const foldAngle = fold * 180;
      const rightHinge = lw + cw;
      const leftFar = lw - proj(lw, foldAngle);
      const rightFar = rightHinge + proj(rw, foldAngle);
      offsetX =
        STAGE_WIDTH / 2 -
        (Math.min(lw, leftFar) + Math.max(rightHinge, rightFar)) / 2;
    }
    body = (
      <div className="fold-row" style={{ width: STAGE_WIDTH, height }}>
        {l &&
          twoSided(
            l,
            lOut,
            {
              width: l.w_mm * pxPerMm,
              height,
              zIndex: backSide ? 1 : 3,
              transformOrigin: "100% 50%",
              transform: `translateZ(${fold * 2.2}px) rotateY(${fold * 180}deg)`,
            },
            shadeAt(fold * 180),
            fold * 180,
          )}
        {c &&
          twoSided(c, cOut, {
            width: c.w_mm * pxPerMm,
            height,
            zIndex: backSide ? 3 : 1,
            transformOrigin: "50% 50%",
          })}
        {r &&
          twoSided(
            r,
            rOut,
            {
              width: r.w_mm * pxPerMm,
              height,
              zIndex: backSide ? 1 : 2,
              transformOrigin: "0% 50%",
              transform: `translateZ(${fold * 2.2}px) rotateY(${-fold * 180}deg)`,
            },
            shadeAt(fold * 180),
            -fold * 180,
          )}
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
    if (cells.length > 0) {
      const { min, max } = pleatSpan(cells, fold, () => -1);
      offsetX = STAGE_WIDTH / 2 - (min + max) / 2;
    }
    note =
      "宝塔折：三块依次向内收叠，宽度逐层递减（内窄外宽），避免折后鼓包。";
  } else if (kind === "Accordion" || kind === "ParallelFold") {
    const equal = STAGE_WIDTH / inside.length;
    const sign = kind === "Accordion" ? (i: number) => (i % 2 === 1 ? 1 : -1) : () => -1;
    const cells: Cell[] = inside.map((panel, index) => ({
      inside: panel,
      outside: outside[outside.length - 1 - index],
      w: equal,
    }));
    body = pleatStage(cells, height, fold, sign);
    if (cells.length > 0) {
      const { min, max } = pleatSpan(cells, fold, sign);
      offsetX = STAGE_WIDTH / 2 - (min + max) / 2;
    }
    note =
      kind === "Accordion"
        ? `风琴折：锯齿往返折叠，封面在展开图最右一条；折合后整叠收成一摞，不强制翻到封面。`
        : `平行折：每面 ${outside.length} 块等宽画板同方向连续折，折合后收成一摞。`;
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

    if (kind === "CFold" && frontIn && backIn && tuckIn) {
      const fw = frontIn.w_mm * pxPerMm;
      const bw = backIn.w_mm * pxPerMm;
      const tw = tuckIn.w_mm * pxPerMm;
      const hingeFront = fw;
      const hingeTuck = fw + bw;
      const frontFar = hingeFront - proj(fw, cover);
      const tuckFar = hingeTuck + proj(tw, tuck);
      const spans: Array<[number, number]> = [
        [Math.min(hingeFront, frontFar), Math.max(hingeFront, frontFar)],
        [hingeFront, hingeTuck],
        [Math.min(hingeTuck, tuckFar), Math.max(hingeTuck, tuckFar)],
      ];
      const minX = Math.min(...spans.map(([start]) => start));
      const maxX = Math.max(...spans.map(([, end]) => end));
      offsetX = STAGE_WIDTH / 2 - (minX + maxX) / 2;
    }

    if (kind === "CFold" && frontIn && backIn && tuckIn) {
      body = (
        <div className="fold-row" style={{ width: STAGE_WIDTH, height }}>
          {twoSided(frontIn, frontOut, {
            width: frontIn.w_mm * pxPerMm,
            height,
            zIndex: backSide ? 1 : 3,
            transformOrigin: "100% 50%",
            transform: `translateZ(${1.2 + coverAmount * 4.4}px) rotateY(${cover}deg)`,
          }, shadeAt(cover), cover)}
          {twoSided(backIn, backOut, {
            width: backIn.w_mm * pxPerMm,
            height,
            zIndex: backSide ? 3 : 1,
            transformOrigin: "50% 50%",
          })}
          {twoSided(tuckIn, tuckOut, {
            width: tuckIn.w_mm * pxPerMm,
            height,
            zIndex: 2,
            transformOrigin: "0% 50%",
            transform: `translateZ(${1.2 + tuckAmount * 2.2}px) rotateY(${-tuck}deg)`,
          }, shadeAt(tuck), -tuck)}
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
            twoSided(c, cOut, {
              width: STAGE_WIDTH,
              height,
              transformOrigin: "50% 50%",
            })}
        </div>
      );
      note = "单面预览：未识别的折法，仅显示表面。";
    }
  }

  /** 折链在屏幕上的投影范围，用来把折合后的一摞放回画面中心。 */
  function pleatSpan(cells: Cell[], amount: number, sign: (index: number) => number) {
    let angle = 0;
    let edge = cells[0]?.w ?? 0;
    let min = 0;
    let max = edge;
    for (let index = 1; index < cells.length; index += 1) {
      angle += sign(index - 1) * amount * 180;
      edge += proj(cells[index].w, angle);
      min = Math.min(min, edge);
      max = Math.max(max, edge);
    }
    return { min, max };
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
    const chain = (index: number, angle: number): ReactNode => {
      const cell = cells[index];
      return (
        <div className="pleat-cell" style={{ width: cell.w, height: cellHeight }}>
          {twoSided(
            cell.inside,
            cell.outside,
            { width: cell.w, height: cellHeight, zIndex: backSide ? 2 : 1 },
            shadeAt(angle),
            angle,
          )}
          {index + 1 < count && (
            <div
              className="pleat-hinge"
              style={{
                left: cell.w,
                width: totalFrom(index + 1),
                height: cellHeight,
                // 显式定序：正面看后折的纸在上，背面看前折的纸在上。
                // 拍平合成的 WebView 不按深度排序，只认 DOM/z-index。
                zIndex: backSide ? 1 : 2,
                transformOrigin: "0% 50%",
                // 纸厚要沿世界 +z 单调叠加：父层转过 180° 后局部 z 是反的，
                // 直接加 translateZ 会让相邻两页落回同一平面，接近折平时来回换面。
                transform: `translateZ(${(
                  LAYER_GAP *
                  amount *
                  Math.cos(rad(angle))
                ).toFixed(3)}px) rotateY(${sign(index) * amount * 180}deg)`,
              }}
            >
              {chain(index + 1, angle + sign(index) * amount * 180)}
            </div>
          )}
        </div>
      );
    };
    return (
      <div
        className="pleat-stage"
        style={{ width: STAGE_WIDTH, height: cellHeight }}
      >
        <div className="pleat-root" style={{ width: cells[0].w, height: cellHeight }}>
          {chain(0, 0)}
        </div>
      </div>
    );
  }

  return (
    <div className="preview-wrap">
      <div className="preview-scroll" ref={scrollRef}>
        <div className="preview-frame" style={{ zoom }}>
          <span className="preview-frame-probe" aria-hidden="true" />
          <div
            className="orbit-viewport"
            style={{ height: stageHeight }}
            onPointerDown={(event) => {
              if (event.button !== 0) return;
              drag.current = {
                px: event.clientX,
                py: event.clientY,
                yaw: view.current.yaw,
                pitch: view.current.pitch,
              };
              if (orbitRef.current) orbitRef.current.style.transition = "none";
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={(event) => {
              const last = drag.current;
              if (!last) return;
              const clamp = (value: number) =>
                Math.max(-ANGLE_LIMIT, Math.min(ANGLE_LIMIT, value));
              // 抓哪转哪：横向拖动转水平角，纵向拖动转俯仰角。
              view.current.yaw = clamp(
                last.yaw + (event.clientX - last.px) * 0.45,
              );
              view.current.pitch = clamp(
                last.pitch - (event.clientY - last.py) * 0.35,
              );
              if (!frame.current) {
                frame.current = requestAnimationFrame(() => {
                  frame.current = 0;
                  paint();
                  setAngles({ ...view.current });
                });
              }
            }}
            onPointerUp={() => {
              drag.current = null;
              releaseFrame();
              paint();
              setAngles({ ...view.current });
            }}
            onPointerCancel={() => {
              drag.current = null;
              releaseFrame();
              paint();
              setAngles({ ...view.current });
            }}
            onDoubleClick={resetView}
          >
            <div className="orbit" ref={orbitRef}>
              <div
                className="orbit-body"
                ref={orbitBodyRef}
                style={
                  offsetX || offsetY
                    ? { transform: `translate3d(${offsetX}px, ${offsetY}px, 0)` }
                    : undefined
                }
              >
                {body}
              </div>
            </div>
            {!textures && loading && (
              <div className="preview-loading">
                <LogoLoader size={34} />
                <strong>正在生成 3D 样张…</strong>
                <span>排版完成后即可拖动查看</span>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="angle-pitch-panel">
        <span className="orbit-axis">俯仰</span>
        <AngleBar
          orientation="vertical"
          value={angles.pitch}
          onChange={(value) => applyAngle("pitch", value)}
        />
        <span className="mono">{Math.round(angles.pitch)}°</span>
      </div>

      <div className="orbit-controls">
        <span className="orbit-axis">水平</span>
        <AngleBar
          orientation="horizontal"
          value={angles.yaw}
          onChange={(value) => applyAngle("yaw", value)}
        />
        <span className="mono">{Math.round(angles.yaw)}°</span>
        <button className="orbit-reset" onClick={resetView}>
          <RotateIcon />
          复位
        </button>
      </div>
      <span className="orbit-hint">拖动旋转 · 双击复位 · ⌘/Ctrl+滚轮缩放</span>

      {slider && (
        <div className="fold-controls">
          <button className="ghost" onClick={() => animateFold(0)}>
            {leftLabel}
          </button>
          <input
            type="range"
            min={0}
            max={100}
            value={progress}
            onChange={(event) => {
              cancelAnimationFrame(foldFrame.current);
              setProgress(Number(event.target.value));
            }}
          />
          <button className="ghost" onClick={() => animateFold(100)}>
            {rightLabel}
          </button>
          <span className="mono">{Math.round(progress)}%</span>
        </div>
      )}
      <p className="fold-note">{note}</p>
    </div>
  );
}

/** 圆点进度条：中点为 0°，两端为 ±360°，拖动圆点直接旋转视图。 */
function AngleBar({
  orientation,
  value,
  onChange,
}: {
  orientation: "horizontal" | "vertical";
  value: number;
  onChange: (next: number) => void;
}) {
  const barRef = useRef<HTMLDivElement | null>(null);
  const dragging = useRef(false);

  const setFromPointer = (clientX: number, clientY: number) => {
    const el = barRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const raw =
      orientation === "horizontal"
        ? (clientX - rect.left) / Math.max(1, rect.width)
        : 1 - (clientY - rect.top) / Math.max(1, rect.height);
    const ratio = Math.min(1, Math.max(0, raw));
    onChange(Math.round(ratio * ANGLE_LIMIT * 2 - ANGLE_LIMIT));
  };

  const pct = ((value + ANGLE_LIMIT) / (ANGLE_LIMIT * 2)) * 100;
  const thumb =
    orientation === "horizontal"
      ? { left: `${pct}%`, top: "50%" }
      : { left: "50%", top: `${100 - pct}%` };
  const fill =
    orientation === "horizontal"
      ? { left: `${Math.min(50, pct)}%`, width: `${Math.abs(pct - 50)}%` }
      : { top: `${Math.min(50, 100 - pct)}%`, height: `${Math.abs(pct - 50)}%` };

  return (
    <div
      ref={barRef}
      className={`angle-bar ${orientation}`}
      role="slider"
      aria-label={orientation === "horizontal" ? "水平旋转" : "俯仰旋转"}
      aria-valuemin={-ANGLE_LIMIT}
      aria-valuemax={ANGLE_LIMIT}
      aria-valuenow={Math.round(value)}
      tabIndex={0}
      title="中点为 0°，两端为 ±360°"
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        dragging.current = true;
        event.currentTarget.setPointerCapture(event.pointerId);
        setFromPointer(event.clientX, event.clientY);
      }}
      onPointerMove={(event) => {
        if (dragging.current) setFromPointer(event.clientX, event.clientY);
      }}
      onPointerUp={() => {
        dragging.current = false;
      }}
      onPointerCancel={() => {
        dragging.current = false;
      }}
      onKeyDown={(event) => {
        const step = event.shiftKey ? 15 : 1;
        const clamp = (next: number) =>
          Math.max(-ANGLE_LIMIT, Math.min(ANGLE_LIMIT, next));
        if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
          event.preventDefault();
          onChange(clamp(value - step));
        } else if (event.key === "ArrowRight" || event.key === "ArrowUp") {
          event.preventDefault();
          onChange(clamp(value + step));
        } else if (event.key === "Home") {
          event.preventDefault();
          onChange(0);
        }
      }}
    >
      <span className="angle-track" />
      <span className="angle-fill" style={fill} />
      <span className="angle-notch" />
      <span className="angle-thumb" style={thumb} />
    </div>
  );
}

function RotateIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M13 8a5 5 0 1 1-1.6-3.7M13 2.6v3.2h-3.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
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
