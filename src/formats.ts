import type { BindingKind, FoldKind, Format } from "./types";
import { buildBookFormat, buildSheetFormat } from "./workspace";

export type FormatCategory = "fold" | "book" | "special";

export const CATEGORIES: Array<{ key: FormatCategory; name: string; en: string }> = [
  { key: "fold", name: "单张折页", en: "SHEET FOLDS" },
  { key: "book", name: "成册装订", en: "BOUND BOOKLETS" },
  { key: "special", name: "特殊异型", en: "SPECIAL FORMATS" },
];

export interface FormatSpec {
  key: string;
  category: FormatCategory;
  name: string;
  en: string;
  alias: string;
  /** 结构说明：这张纸怎么折 / 怎么订。 */
  blurb: string;
  /** 典型说明书场景。 */
  use: string;
  tip?: string;
  kind: FoldKind;
  binding: BindingKind;
  size: { w: number; h: number; gsm: number; bleed: number };
  perFace?: { min: number; max: number; default: number };
  pages?: { min: number; max: number; default: number };
}

export interface SpecDraft {
  width: number;
  height: number;
  gsm: number;
  bleed: number;
  perFace: number;
  pages: number;
}

export const FORMAT_SPECS: FormatSpec[] = [
  {
    key: "single",
    category: "fold",
    name: "单页",
    en: "Single Sheet",
    alias: "散页 · 单张",
    blurb: "纸张不折叠，正反印刷，共 2 面。",
    use: "简短警示、参数标签、简易提示卡。",
    kind: "Single",
    binding: "None",
    size: { w: 210, h: 297, gsm: 128, bleed: 3 },
  },
  {
    key: "half",
    category: "fold",
    name: "对折",
    en: "Half Fold",
    alias: "两折页 · 对折",
    blurb: "纸张中间折 1 次，共 4 面。",
    use: "版面少的简短提示与简易警告说明。",
    kind: "HalfFold",
    binding: "None",
    size: { w: 297, h: 210, gsm: 128, bleed: 3 },
  },
  {
    key: "tri",
    category: "fold",
    name: "荷包折",
    en: "Tri-Fold / Barrel",
    alias: "三折页 · C 折",
    blurb: "三等分，左右两页向中间包入，折入页收窄补偿。",
    use: "市面最常见的产品折页；简介与基础说明。",
    tip: "折入页比其余面板窄 2×补偿量。",
    kind: "CFold",
    binding: "None",
    size: { w: 297, h: 210, gsm: 128, bleed: 3 },
  },
  {
    key: "z-fold",
    category: "fold",
    name: "风琴折",
    en: "Accordion / Z-Fold",
    alias: "Z 折 · 扇子折 · 弹簧折",
    blurb: "正反交替连续折，拉开是一整条长条。",
    use: "长流程安装步骤、多语言说明。",
    tip: "等宽画板不需要折缝补偿，画板数可随时增减。",
    kind: "Accordion",
    binding: "None",
    size: { w: 297, h: 210, gsm: 128, bleed: 3 },
    perFace: { min: 2, max: 16, default: 3 },
  },
  {
    key: "gate",
    category: "fold",
    name: "关门折",
    en: "Gate Fold",
    alias: "观音折 · 开门折",
    blurb: "左右两个窄页向中间合拢，中间是完整主版面。",
    use: "中间放大图、产品效果图；高档宣传类说明。",
    tip: "两侧等宽、中板略宽。",
    kind: "GateFold",
    binding: "None",
    size: { w: 297, h: 210, gsm: 128, bleed: 3 },
  },
  {
    key: "cross",
    category: "fold",
    name: "十字折",
    en: "Cross Fold",
    alias: "地图折",
    blurb: "先竖折、再横折，双向折叠成四块。",
    use: "摊开是一张大整图：图纸、布局图、大版面指引。",
    kind: "CrossFold",
    binding: "None",
    size: { w: 420, h: 297, gsm: 100, bleed: 3 },
  },
  {
    key: "roll",
    category: "fold",
    name: "宝塔折",
    en: "Roll Fold",
    alias: "阶梯折",
    blurb: "页面依次向内收叠，逐层收窄形成阶梯缩进。",
    use: "少见，多用于特殊创意宣传品。",
    tip: "逐层递减宽度，避免折后鼓包。",
    kind: "RollFold",
    binding: "None",
    size: { w: 297, h: 210, gsm: 128, bleed: 3 },
  },
  {
    key: "parallel",
    category: "fold",
    name: "平行折",
    en: "Parallel Fold",
    alias: "连续平行折",
    blurb: "多条同方向平行折，不交替反向。",
    use: "多等分长条，较少单独用于说明书。",
    kind: "ParallelFold",
    binding: "None",
    size: { w: 297, h: 210, gsm: 128, bleed: 3 },
    perFace: { min: 2, max: 16, default: 4 },
  },
  {
    key: "saddle",
    category: "book",
    name: "骑马钉",
    en: "Saddle Stitch",
    alias: "骑马订小册子",
    blurb: "书脊处用订书钉装订，页数必须是 4 的倍数。",
    use: "小家电、数码产品说明书主流；8–48 页。",
    tip: "页数自动补齐到 4 的倍数；越厚的册子书脊爬移越明显。",
    kind: "Book",
    binding: "SaddleStitch",
    size: { w: 148, h: 210, gsm: 128, bleed: 3 },
    pages: { min: 4, max: 48, default: 8 },
  },
  {
    key: "perfect",
    category: "book",
    name: "无线胶装",
    en: "Perfect Binding",
    alias: "胶装",
    blurb: "书脊铣背刷胶，无铁丝。",
    use: "厚手册，40 页以上；设备操作手册、规范手册。",
    kind: "Book",
    binding: "Perfect",
    size: { w: 148, h: 210, gsm: 157, bleed: 3 },
    pages: { min: 4, max: 48, default: 16 },
  },
  {
    key: "sewn",
    category: "book",
    name: "锁线胶装",
    en: "Sewn Binding",
    alias: "锁线装",
    blurb: "先锁线再胶装，书脊可完全翻开。",
    use: "很厚、需要反复翻阅的专业仪器手册与工具书。",
    kind: "Book",
    binding: "Sewn",
    size: { w: 148, h: 210, gsm: 157, bleed: 3 },
    pages: { min: 4, max: 48, default: 24 },
  },
  {
    key: "wireo",
    category: "book",
    name: "铁圈装",
    en: "Wire-O Binding",
    alias: "圈装 · 双线圈",
    blurb: "金属圈贯穿打孔书脊，可 180° 完全摊平。",
    use: "维修手册、工作台操作手册，翻页方便。",
    kind: "Book",
    binding: "WireO",
    size: { w: 148, h: 210, gsm: 120, bleed: 3 },
    pages: { min: 4, max: 48, default: 12 },
  },
  {
    key: "coil",
    category: "book",
    name: "螺旋胶圈装",
    en: "Plastic Coil",
    alias: "胶圈 · 蛇圈",
    blurb: "塑料单螺旋圈装订，可完全摊平。",
    use: "成本低于铁圈、耐用性一般的翻页手册。",
    kind: "Book",
    binding: "Coil",
    size: { w: 148, h: 210, gsm: 120, bleed: 3 },
    pages: { min: 4, max: 48, default: 12 },
  },
  {
    key: "case",
    category: "book",
    name: "精装",
    en: "Case Binding",
    alias: "硬壳精装",
    blurb: "硬封壳 + 内页锁线或胶装。",
    use: "高端纪念手册；普通产品说明书极少使用。",
    kind: "Book",
    binding: "Case",
    size: { w: 148, h: 210, gsm: 128, bleed: 3 },
    pages: { min: 4, max: 48, default: 24 },
  },
  {
    key: "pullout",
    category: "special",
    name: "拉页卡",
    en: "Pull-out Card",
    alias: "抽拉说明书",
    blurb: "基底卡 + 可抽拉内页，卡片式收纳。",
    use: "包装空间极小但需要较多文字；耳机、小型配件。",
    kind: "Book",
    binding: "None",
    size: { w: 85, h: 54, gsm: 300, bleed: 3 },
    pages: { min: 4, max: 8, default: 4 },
  },
  {
    key: "sticker",
    category: "special",
    name: "不干胶标签",
    en: "Sticker Manual",
    alias: "标签说明书",
    blurb: "不干胶底纸，直接贴在产品或包装上。",
    use: "空间极度受限、文字精简；小配件、电池类。",
    kind: "Single",
    binding: "None",
    size: { w: 90, h: 50, gsm: 80, bleed: 2 },
  },
  {
    key: "sleeve",
    category: "special",
    name: "折叠卡套",
    en: "Sleeve Card",
    alias: "卡套式",
    blurb: "卡纸围成套，内放小单页。",
    use: "小样、美妆配件，保护内页。",
    kind: "Book",
    binding: "None",
    size: { w: 100, h: 70, gsm: 250, bleed: 3 },
    pages: { min: 4, max: 8, default: 4 },
  },
];

export function specsOf(category: FormatCategory): FormatSpec[] {
  return FORMAT_SPECS.filter((spec) => spec.category === category);
}

export function specByKey(key: string): FormatSpec | undefined {
  return FORMAT_SPECS.find((spec) => spec.key === key);
}

export function draftForSpec(spec: FormatSpec): SpecDraft {
  return {
    width: spec.size.w,
    height: spec.size.h,
    gsm: spec.size.gsm,
    bleed: spec.size.bleed,
    perFace: spec.perFace?.default ?? 3,
    pages: spec.pages?.default ?? 8,
  };
}

/** 每面画板等宽时，展开宽与单块宽按画板数互相换算。 */
export function panelWidthOf(kind: FoldKind, width: number, perFace: number): number {
  switch (kind) {
    case "HalfFold":
      return width / 2;
    case "CFold":
    case "GateFold":
    case "RollFold":
      return width / 3;
    case "CrossFold":
      return width / 2;
    case "Accordion":
    case "ParallelFold":
      return width / Math.max(1, perFace);
    default:
      return width;
  }
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/** 调整画板数时保持单块宽不变，展开宽随画板数增长。 */
export function widthForPerFace(width: number, perFace: number, next: number): number {
  if (perFace <= 0 || width <= 0) return width;
  return round1((width / perFace) * next);
}

export function buildFromSpec(spec: FormatSpec, draft: SpecDraft): Format {
  if (spec.kind === "Book") {
    return buildBookFormat(
      draft.width,
      draft.height,
      draft.bleed,
      draft.gsm,
      draft.pages,
      spec.binding,
      spec.key,
    );
  }
  return buildSheetFormat(
    spec.kind,
    draft.width,
    draft.height,
    draft.bleed,
    draft.gsm,
    draft.perFace,
    spec.key,
  );
}

/** 从现有格式反推目录条目，便于版式设置里回显示意图。 */
export function specForFormat(format: Format): FormatSpec | undefined {
  if (format.template) {
    const exact = specByKey(format.template);
    if (exact) return exact;
  }
  const kind = format.fold.kind ?? "CFold";
  if (kind === "Book") {
    const binding = format.binding ?? "None";
    if (binding === "None") {
      const pullout = specByKey("pullout");
      return format.trim_h_mm <= 60 ? pullout : specByKey("sleeve");
    }
    return FORMAT_SPECS.find(
      (spec) => spec.kind === "Book" && spec.binding === binding,
    );
  }
  if (kind === "Single") {
    return format.kind === "Special" ? specByKey("sticker") : specByKey("single");
  }
  return FORMAT_SPECS.find((spec) => spec.kind === kind);
}

export function specPageLabel(spec: FormatSpec): string | null {
  if (!spec.pages) return null;
  return `${spec.pages.min}–${spec.pages.max} 页`;
}

export function specPerFaceLabel(spec: FormatSpec): string | null {
  if (!spec.perFace) return null;
  return `${spec.perFace.min}–${spec.perFace.max} 画板/面`;
}
