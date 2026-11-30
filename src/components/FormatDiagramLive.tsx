/**
 * 版式示意图的折叠演示：选中版式时在示意图原位播一次分层折叠动画，
 * 播完卸掉覆盖层，回到静态示意图。
 */
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import FormatDiagram from "./FormatDiagram";

/** [左, 右, 上, 下]，单位为示意图 viewBox 坐标（240 × 132）。 */
type Rect = [number, number, number, number];

interface FlapSpec {
  x0: number;
  x1: number;
  origin: "left" | "right";
  sign: number;
  order: number;
}

type Recipe =
  | { mode: "chain"; rect: Rect; folds: number[]; signs: number[] }
  | { mode: "flaps"; rect: Rect; base: [number, number]; flaps: FlapSpec[] }
  | { mode: "cross"; rect: Rect; foldX: number }
  | { mode: "peek"; rect: Rect; origin: number; angle: number }
  | { mode: "flip"; rect: Rect }
  | { mode: "slide"; rect: Rect; dx: number };

/** 坐标与 FormatDiagram 里各版式的纸面矩形、折线一一对应。 */
const RECIPES: Record<string, Recipe | undefined> = {
  single: { mode: "flip", rect: [65, 175, 18, 110] },
  sticker: { mode: "flip", rect: [55, 185, 24, 102] },
  half: {
    mode: "chain",
    rect: [30, 210, 16, 108],
    folds: [120],
    signs: [-1],
  },
  tri: {
    mode: "flaps",
    rect: [30, 210, 16, 108],
    base: [90, 156],
    flaps: [
      { x0: 156, x1: 210, origin: "left", sign: -1, order: 0 },
      { x0: 30, x1: 90, origin: "right", sign: 1, order: 1 },
    ],
  },
  "z-fold": {
    mode: "chain",
    rect: [30, 210, 16, 108],
    folds: [90, 150],
    signs: [1, -1],
  },
  gate: {
    mode: "flaps",
    rect: [30, 210, 16, 108],
    base: [75, 165],
    flaps: [
      { x0: 165, x1: 210, origin: "left", sign: -1, order: 0 },
      { x0: 30, x1: 75, origin: "right", sign: 1, order: 1 },
    ],
  },
  cross: { mode: "cross", rect: [40, 200, 14, 114], foldX: 120 },
  roll: {
    mode: "chain",
    rect: [30, 210, 16, 108],
    folds: [85, 145],
    signs: [-1, -1],
  },
  parallel: {
    mode: "chain",
    rect: [30, 210, 16, 108],
    folds: [75, 120, 165],
    signs: [-1, -1, -1],
  },
  saddle: { mode: "peek", rect: [42, 180, 16, 116], origin: 0, angle: -26 },
  perfect: { mode: "peek", rect: [70, 180, 18, 108], origin: 0, angle: -26 },
  sewn: { mode: "peek", rect: [70, 180, 18, 108], origin: 0, angle: -26 },
  wireo: { mode: "peek", rect: [78, 180, 18, 108], origin: 0, angle: -26 },
  coil: { mode: "peek", rect: [78, 180, 18, 108], origin: 0, angle: -26 },
  case: { mode: "peek", rect: [52, 188, 14, 114], origin: 0, angle: -26 },
  pullout: { mode: "slide", rect: [40, 190, 26, 100], dx: 24 },
  sleeve: { mode: "slide", rect: [44, 186, 22, 102], dx: 24 },
};

export default function FormatDiagramLive({
  specKey,
  play,
}: {
  specKey: string;
  /** 每次自增表示“选中该版式一次”，只对当前选中的卡片传入非 0 值。 */
  play: number;
}) {
  const [run, setRun] = useState(0);
  const seen = useRef(0);

  useEffect(() => {
    if (play <= 0 || play === seen.current) return;
    seen.current = play;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setRun((value) => value + 1);
  }, [play]);

  return (
    <span className="format-live">
      <FormatDiagram specKey={specKey} />
      {run > 0 && (
        <FoldScene key={run} specKey={specKey} onDone={() => setRun(0)} />
      )}
    </span>
  );
}

function FoldScene({
  specKey,
  onDone,
}: {
  specKey: string;
  onDone: () => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });

  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const read = () => setSize({ w: host.clientWidth, h: host.clientHeight });
    read();
    const observer = new ResizeObserver(read);
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  const recipe = RECIPES[specKey];
  const scale =
    size.w > 0 && size.h > 0 ? Math.min(size.w / 240, size.h / 132) : 0;

  useLayoutEffect(() => {
    const scene = sceneRef.current;
    if (!scene || scale <= 0) return;
    if (!recipe) {
      onDone();
      return;
    }
    const moves = Array.from(
      scene.querySelectorAll<HTMLElement>("[data-fold-move]"),
    );
    if (moves.length === 0) {
      onDone();
      return;
    }

    const apply = (el: HTMLElement, folded: boolean) => {
      if (el.dataset.tx != null) {
        el.style.transform = `translateX(${folded ? Number(el.dataset.tx) : 0}px)`;
        return;
      }
      const axis = el.dataset.axis === "x" ? "X" : "Y";
      const angle = folded ? Number(el.dataset.angle ?? 0) : 0;
      el.style.transform = `rotate${axis}(${angle}deg)`;
    };

    const steps = moves.reduce(
      (max, el) => Math.max(max, Number(el.dataset.order ?? 0) + 1),
      1,
    );
    const foldLead = 170;
    const foldStep = 190;
    const hold = 380;
    const unfoldStep = 190;
    const tail = 360;
    // 里层折线先折、外层后折；展开时反过来，先摊外层。
    const unfoldBase = foldLead + steps * foldStep + hold;
    const timers: number[] = [];

    moves.forEach((el) => {
      el.style.transition = "transform 380ms cubic-bezier(0.32, 0.06, 0.24, 1)";
      apply(el, false);
    });
    moves.forEach((el) => {
      const order = Number(el.dataset.order ?? 0);
      timers.push(
        window.setTimeout(() => apply(el, true), foldLead + order * foldStep),
      );
      timers.push(
        window.setTimeout(
          () => apply(el, false),
          unfoldBase + (steps - 1 - order) * unfoldStep,
        ),
      );
    });
    const total = foldLead + steps * foldStep + hold + steps * unfoldStep + tail;
    timers.push(window.setTimeout(onDone, total));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [scale, specKey, recipe, onDone]);

  return (
    <div className="fold-demo" ref={hostRef} aria-hidden="true">
      <div
        className="fold-demo-box"
        style={{ width: 240 * scale, height: 132 * scale, perspective: "640px" }}
      >
        {scale > 0 && recipe ? (
          <div
            className="fold-demo-backdrop"
            style={{
              left: recipe.rect[0] * scale - 1,
              top: recipe.rect[2] * scale - 1,
              width: (recipe.rect[1] - recipe.rect[0]) * scale + 2,
              height: (recipe.rect[3] - recipe.rect[2]) * scale + 2,
            }}
          />
        ) : null}
        <div className="fold-demo-scene" ref={sceneRef}>
          {scale > 0 && recipe ? buildScene(recipe, scale, specKey) : null}
        </div>
      </div>
    </div>
  );
}

function buildScene(recipe: Recipe, px: number, specKey: string): ReactNode {
  const [x0, x1, y0, y1] = recipe.rect;
  const sheetH = (y1 - y0) * px;
  const boxW = 240 * px;
  const boxH = 132 * px;

  // 每个分层都是一扇裁到纸面的窗，窗里放整张示意图，按纸面坐标偏移；
  // 折线只切纸面，所以示意图下方的文字标注不会跟着翻。
  const face = (stageX: number) => (
    <div className="fold-demo-face">
      <div
        className="fold-demo-canvas"
        style={{
          width: boxW,
          height: boxH,
          left: -stageX * px,
          top: -y0 * px,
        }}
      >
        <FormatDiagram specKey={specKey} />
      </div>
    </div>
  );
  const back = <div className="fold-demo-back" />;

  if (recipe.mode === "chain") {
    const bounds = [x0, ...recipe.folds, x1];
    const cellW = (index: number) => (bounds[index + 1] - bounds[index]) * px;
    const render = (index: number): ReactNode => (
      <div
        key={index}
        className="fold-demo-cell"
        style={{
          left: index === 0 ? x0 * px : 0,
          top: index === 0 ? y0 * px : 0,
          width: cellW(index),
          height: sheetH,
        }}
      >
        {face(bounds[index])}
        {back}
        {index < recipe.folds.length && (
          <div
            className="fold-demo-hinge"
            data-fold-move
            data-order={recipe.folds.length - 1 - index}
            data-angle={recipe.signs[index] * 180}
            style={{
              left: cellW(index),
              top: 0,
              width: (x1 - bounds[index + 1]) * px,
              height: sheetH,
              transformOrigin: "0% 50%",
            }}
          >
            {render(index + 1)}
          </div>
        )}
      </div>
    );
    return render(0);
  }

  if (recipe.mode === "flaps") {
    const [baseX0, baseX1] = recipe.base;
    return (
      <>
        <div
          className="fold-demo-cell"
          style={{
            left: baseX0 * px,
            top: y0 * px,
            width: (baseX1 - baseX0) * px,
            height: sheetH,
          }}
        >
          {face(baseX0)}
          {back}
        </div>
        {recipe.flaps.map((flap) => (
          <div
            key={flap.x0}
            className="fold-demo-cell"
            data-fold-move
            data-order={flap.order}
            data-angle={flap.sign * 180}
            style={{
              left: flap.x0 * px,
              top: y0 * px,
              width: (flap.x1 - flap.x0) * px,
              height: sheetH,
              zIndex: 2 + flap.order,
              transformOrigin: flap.origin === "left" ? "0% 50%" : "100% 50%",
            }}
          >
            {face(flap.x0)}
            {back}
          </div>
        ))}
      </>
    );
  }

  if (recipe.mode === "cross") {
    const { foldX } = recipe;
    return (
      <div
        className="fold-demo-group"
        data-fold-move
        data-order="1"
        data-angle="-180"
        data-axis="x"
        style={{
          left: x0 * px,
          top: y0 * px,
          width: (x1 - x0) * px,
          height: sheetH,
          transformOrigin: "50% 50%",
        }}
      >
        <div
          className="fold-demo-cell"
          style={{
            left: 0,
            top: 0,
            width: (foldX - x0) * px,
            height: sheetH,
          }}
        >
          {face(x0)}
          {back}
        </div>
        <div
          className="fold-demo-cell"
          data-fold-move
          data-order="0"
          data-angle="-180"
          style={{
            left: (foldX - x0) * px,
            top: 0,
            width: (x1 - foldX) * px,
            height: sheetH,
            transformOrigin: "0% 50%",
          }}
        >
          {face(foldX)}
          {back}
        </div>
      </div>
    );
  }

  if (recipe.mode === "peek" || recipe.mode === "flip") {
    const peek = recipe.mode === "peek";
    return (
      <div
        className="fold-demo-cell"
        data-fold-move
        data-order="0"
        data-angle={peek ? recipe.angle : 180}
        style={{
          left: x0 * px,
          top: y0 * px,
          width: (x1 - x0) * px,
          height: sheetH,
          transformOrigin: peek ? `${recipe.origin * 100}% 50%` : "50% 50%",
        }}
      >
        {face(x0)}
        {back}
      </div>
    );
  }

  return (
    <div
      className="fold-demo-cell"
      data-fold-move
      data-order="0"
      data-tx={recipe.dx * px}
      style={{
        left: x0 * px,
        top: y0 * px,
        width: (x1 - x0) * px,
        height: sheetH,
      }}
    >
      {face(x0)}
      {back}
    </div>
  );
}
