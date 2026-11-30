export type Side = "Outside" | "Inside";

export type FoldDir = "Mountain" | "Valley";

export type PanelRole =
  | "FrontCover"
  | "BackCover"
  | "TuckFlap"
  | "InsideFront"
  | "InsideBack"
  | "InsideTuck"
  | "Page";

export type FoldKind =
  | "CFold"
  | "Accordion"
  | "Single"
  | "HalfFold"
  | "GateFold"
  | "RollFold"
  | "ParallelFold"
  | "CrossFold"
  | "Book";

export type BindingKind =
  | "None"
  | "SaddleStitch"
  | "Perfect"
  | "Sewn"
  | "WireO"
  | "Coil"
  | "Case";

export interface Meta {
  title: string;
  model: string;
  revision: string;
  date: string;
}

export interface Panel {
  id: number;
  role: PanelRole;
  side: Side;
  x_mm: number;
  w_mm: number;
  y_mm?: number;
  h_mm?: number;
  reading_index: number;
}

export interface Hinge {
  x_mm: number;
  y_mm?: number;
  horizontal?: boolean;
  dir: FoldDir;
  order: number;
}

export interface FoldPattern {
  kind?: FoldKind;
  name: string;
  panels: Panel[];
  hinges: Hinge[];
}

export interface Format {
  kind: "Leaflet" | "Booklet" | "Special";
  trim_w_mm: number;
  trim_h_mm: number;
  bleed_mm: number;
  paper_gsm: number;
  pages?: number;
  binding?: BindingKind;
  template?: string;
  fold: FoldPattern;
}

export interface Theme {
  ink: string;
  muted: string;
  accent: string;
  rule: string;
  paper: string;
  tint: string;
  info: string;
  caution: string;
  warning: string;
  font_stack: string[];
}

export interface Step {
  title: string;
  body: string;
}

export interface SpecRow {
  key: string;
  value: string;
}

export interface LegendItem {
  mark: string;
  label: string;
}

export type Align = "left" | "center" | "right";

export type CalloutLevel = "info" | "caution" | "warning";

export type Block =
  | { kind: "paragraph"; text: string }
  | { kind: "steps"; title?: string | null; items: Step[] }
  | {
      kind: "callout";
      level: CalloutLevel;
      title?: string | null;
      body: string;
    }
  | {
      kind: "spec_table";
      title?: string | null;
      headers?: [string, string] | null;
      rows: SpecRow[];
    }
  | {
      kind: "figure";
      label: string;
      caption: string;
      height_mm: number;
      asset_id?: string | null;
    }
  | { kind: "legend"; title?: string | null; items: LegendItem[] }
  | { kind: "spacer"; mm: number };

export interface PanelContent {
  panel_id: number;
  kicker?: string | null;
  heading?: string | null;
  header_align?: Align;
  footer?: string | null;
  footer_align?: Align;
  blocks: Block[];
}

export interface Asset {
  id: string;
  name: string;
  /** data URL，例如 data:image/png;base64,... */
  data: string;
  project_id?: string | null;
}

export type BackdropElement =
  | {
      kind: "image";
      asset_id: string;
      x_mm: number;
      y_mm: number;
      w_mm: number;
      h_mm: number;
      /** 0–1，缺省为 1 */
      opacity?: number;
      /** 绕中心旋转的角度（顺时针，度） */
      rotate_deg?: number;
    }
  | {
      kind: "text";
      text: string;
      x_mm: number;
      y_mm: number;
      w_mm: number;
      size_pt: number;
      color: string;
      align?: Align;
      /** 0–1，缺省为 1 */
      opacity?: number;
      /** 字重 100–900，缺省 400 */
      weight?: number;
      /** 行距倍数，缺省 1.4 */
      line_height?: number;
      /** 绕中心旋转的角度（顺时针，度） */
      rotate_deg?: number;
    };

/** 整张纸的底纹图层：一张纸一份，元素可自由跨越折线。 */
export interface SheetBackdrop {
  /** 折页：0 = 外面，1 = 里面；书册：页序号（从 0 开始）。 */
  sheet: number;
  elements: BackdropElement[];
}

export interface Project {
  meta: Meta;
  format: Format;
  theme: Theme;
  panels: PanelContent[];
  assets?: Asset[];
  backgrounds?: SheetBackdrop[];
}

/** 页面上可点击的内容元素位置（mm，相对页面左上角）。 */
export interface PanelHit {
  page: number;
  panel_id: number;
  kind: "kicker" | "heading" | "block";
  index: number;
  x_mm: number;
  y_mm: number;
  w_mm: number;
  h_mm: number;
}

export interface RenderResult {
  sheets: string[];
  hits: PanelHit[];
}

export const ROLE_LABELS: Record<PanelRole, string> = {
  FrontCover: "正面",
  BackCover: "封底",
  TuckFlap: "折入页",
  InsideFront: "内页 · 前",
  InsideBack: "内页 · 中",
  InsideTuck: "内页 · 折口",
  Page: "画板",
};

export function foldKind(format: Format): FoldKind {
  return format.fold.kind ?? "CFold";
}

export function isBook(format: Format): boolean {
  return foldKind(format) === "Book";
}

export function bindingOf(format: Format): BindingKind {
  return format.binding ?? "None";
}

export function formatPages(format: Format): number {
  return isBook(format) ? format.fold.panels.length : format.pages ?? 0;
}

export const BINDING_LABELS: Record<BindingKind, string> = {
  None: "无装订",
  SaddleStitch: "骑马钉",
  Perfect: "无线胶装",
  Sewn: "锁线胶装",
  WireO: "铁圈装",
  Coil: "螺旋胶圈装",
  Case: "精装",
};

export function panelsPerFace(format: Format): number {
  return format.fold.panels.filter((panel) => panel.side === "Outside").length;
}

export function panelsOn(format: Format, side: Side): Panel[] {
  return format.fold.panels
    .filter((panel) => panel.side === side)
    .sort((a, b) => {
      const x = a.x_mm - b.x_mm;
      if (Math.abs(x) > 0.001) return x;
      const y = (a.y_mm ?? 0) - (b.y_mm ?? 0);
      return Math.abs(y) > 0.001 ? y : a.id - b.id;
    });
}

export function pagePanels(format: Format): Panel[] {
  return [...format.fold.panels].sort(
    (a, b) => a.reading_index - b.reading_index,
  );
}

/** 版面所在纸面编号：折页 0/1（外面/里面），书册按阅读页序。 */
export function sheetOf(format: Format, panel: Panel): number {
  if (isBook(format)) {
    return pagePanels(format).findIndex((item) => item.id === panel.id);
  }
  return panel.side === "Outside" ? 0 : 1;
}

export function panelTop(panel: Panel): number {
  return panel.y_mm ?? 0;
}

export function panelHeight(format: Format, panel: Panel): number {
  return panel.h_mm && panel.h_mm > 0 ? panel.h_mm : format.trim_h_mm;
}
