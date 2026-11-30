import type {
  Asset,
  BackdropElement,
  BindingKind,
  FoldDir,
  FoldKind,
  Format,
  Hinge,
  Panel,
  PanelContent,
  PanelRole,
  Project,
  SheetBackdrop,
  Side,
  Theme,
} from "./types";
import { isBook, pagePanels } from "./types";

export interface StoredProject {
  id: string;
  name: string;
  updated: number;
  project: Project;
}

export interface Group {
  id: string;
  name: string;
  projects: StoredProject[];
}

export interface Preset {
  id: string;
  name: string;
  format: Format;
}

export interface TrashedProject extends StoredProject {
  /** 进入垃圾箱的时间戳（ms）。 */
  deleted_at: number;
  /** 删除时所在的分组名，恢复时优先放回同名分组。 */
  from_group?: string;
}

export interface Workspace {
  groups: Group[];
  presets: Preset[];
  /** 资源库：按说明书分组，跨组可选。 */
  assets: Asset[];
  /** 垃圾箱：删除的说明书写明保留期限。 */
  trash?: TrashedProject[];
}

export const TRASH_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export function trashDaysLeft(item: TrashedProject): number {
  const elapsed = Date.now() - (item.deleted_at ?? Date.now());
  return Math.max(0, Math.ceil((TRASH_TTL_MS - elapsed) / (24 * 60 * 60 * 1000)));
}

export function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function compensationMm(gsm: number): number {
  if (gsm <= 100) return 0.8;
  if (gsm <= 130) return 1.6;
  if (gsm <= 200) return 2.4;
  return 3.2;
}

function strip(
  id: number,
  role: PanelRole,
  side: Side,
  x: number,
  w: number,
  reading: number,
): Panel {
  return { id, role, side, x_mm: x, w_mm: w, y_mm: 0, h_mm: 0, reading_index: reading };
}

function area(
  id: number,
  side: Side,
  x: number,
  y: number,
  w: number,
  h: number,
  reading: number,
): Panel {
  return {
    id,
    role: "Page",
    side,
    x_mm: x,
    w_mm: w,
    y_mm: y,
    h_mm: h,
    reading_index: reading,
  };
}

const foldDir = (value: boolean): FoldDir => (value ? "Mountain" : "Valley");

function vertical(x: number, dir: FoldDir, order: number): Hinge {
  return { x_mm: x, y_mm: 0, horizontal: false, dir, order };
}

function horizontal(y: number, order: number): Hinge {
  return { x_mm: 0, y_mm: y, horizontal: true, dir: "Valley", order };
}

function equalStrips(trimW: number, perFace: number, alternating: boolean) {
  const k = Math.max(2, Math.min(16, Math.round(perFace)));
  const w = trimW / k;
  const panels: Panel[] = [];
  // 风琴折合起后外面纸右端（阅读 1）朝外是封面；背面是里面纸最右一条（阅读 2k，即 10）。
  for (let i = 0; i < k; i++) {
    const role: PanelRole = i + 1 === k ? "FrontCover" : "Page";
    panels.push(strip(i, role, "Outside", i * w, w, k - 1 - i));
  }
  for (let i = 0; i < k; i++) {
    const role: PanelRole = i + 1 === k ? "BackCover" : "Page";
    panels.push(strip(k + i, role, "Inside", i * w, w, k + i));
  }
  const hinges: Hinge[] = [];
  for (let i = 1; i < k; i++) {
    hinges.push(
      vertical(i * w, foldDir(!alternating || i % 2 === 1), i),
    );
  }
  return { panels, hinges };
}

interface FoldBuild {
  kind: FoldKind;
  name: string;
  panels: Panel[];
  hinges: Hinge[];
}

/** 与 Rust `FoldPattern::sheet` 保持同一套几何。 */
export function buildFold(
  kind: FoldKind,
  trimW: number,
  trimH: number,
  gsm: number,
  perFace: number,
): FoldBuild {
  const c = compensationMm(gsm);
  const third = trimW / 3;
  switch (kind) {
    case "Single":
      return {
        kind,
        name: "单页 · 无折",
        panels: [
          strip(0, "FrontCover", "Outside", 0, trimW, 0),
          strip(1, "BackCover", "Inside", 0, trimW, 1),
        ],
        hinges: [],
      };
    case "HalfFold": {
      const half = trimW / 2;
      return {
        kind,
        name: "对折",
        panels: [
          strip(0, "BackCover", "Outside", 0, half, 3),
          strip(1, "FrontCover", "Outside", half, half, 0),
          strip(2, "InsideFront", "Inside", 0, half, 1),
          strip(3, "InsideBack", "Inside", half, half, 2),
        ],
        hinges: [vertical(half, "Mountain", 1)],
      };
    }
    case "CFold": {
      const narrow = third - 2 * c;
      const wide = third + c;
      return {
        kind,
        name: "荷包折 · 三折页",
        panels: [
          strip(0, "FrontCover", "Outside", narrow + wide, wide, 0),
          strip(1, "BackCover", "Outside", narrow, wide, 4),
          strip(2, "TuckFlap", "Outside", 0, narrow, 5),
          strip(3, "InsideFront", "Inside", 0, wide, 1),
          strip(4, "InsideBack", "Inside", wide, wide, 2),
          strip(5, "InsideTuck", "Inside", 2 * wide, narrow, 3),
        ],
        hinges: [
          vertical(narrow, "Mountain", 1),
          vertical(narrow + wide, "Mountain", 2),
        ],
      };
    }
    case "Accordion": {
      const { panels, hinges } = equalStrips(trimW, perFace, true);
      return { kind, name: "风琴折 · Z 折", panels, hinges };
    }
    case "ParallelFold": {
      const { panels, hinges } = equalStrips(trimW, perFace, false);
      return { kind, name: "平行折", panels, hinges };
    }
    case "GateFold": {
      const center = third + c;
      const wing = (trimW - center) / 2;
      return {
        kind,
        name: "关门折 · 观音折",
        panels: [
          strip(0, "BackCover", "Outside", 0, wing, 5),
          strip(1, "FrontCover", "Outside", wing, center, 0),
          strip(2, "Page", "Outside", wing + center, wing, 4),
          strip(3, "Page", "Inside", 0, wing, 1),
          strip(4, "Page", "Inside", wing, center, 3),
          strip(5, "Page", "Inside", wing + center, wing, 2),
        ],
        hinges: [
          vertical(wing, "Mountain", 1),
          vertical(wing + center, "Mountain", 2),
        ],
      };
    }
    case "RollFold": {
      const inner = third - c;
      const middle = third;
      const outer = third + c;
      return {
        kind,
        name: "宝塔折 · Roll 折",
        panels: [
          strip(0, "BackCover", "Outside", 0, inner, 2),
          strip(1, "Page", "Outside", inner, middle, 1),
          strip(2, "FrontCover", "Outside", inner + middle, outer, 0),
          strip(3, "Page", "Inside", 0, inner, 3),
          strip(4, "Page", "Inside", inner, middle, 4),
          strip(5, "Page", "Inside", inner + middle, outer, 5),
        ],
        hinges: [
          vertical(inner, "Mountain", 1),
          vertical(inner + middle, "Mountain", 2),
        ],
      };
    }
    case "CrossFold": {
      const w = trimW / 2;
      const h = trimH / 2;
      const corners: Array<[number, number]> = [
        [0, 0],
        [w, 0],
        [w, h],
        [0, h],
      ];
      const panels: Panel[] = [];
      corners.forEach(([x, y], index) => {
        panels.push(area(index, "Outside", x, y, w, h, index));
      });
      // 地图折合拢后正面朝上的右下角作封面，左下角作封底。
      panels[2].role = "FrontCover";
      panels[3].role = "BackCover";
      corners.forEach(([x, y], index) => {
        panels.push(area(4 + index, "Inside", x, y, w, h, 4 + index));
      });
      return {
        kind,
        name: "十字折 · 地图折",
        panels,
        hinges: [vertical(w, "Mountain", 1), horizontal(h, 2)],
      };
    }
    default:
      return buildFold("CFold", trimW, trimH, gsm, perFace);
  }
}

export function buildSheetFormat(
  kind: FoldKind,
  trimW: number,
  trimH: number,
  bleed: number,
  gsm: number,
  perFace = 3,
  template = "",
): Format {
  const fold = buildFold(kind, trimW, trimH, gsm, perFace);
  return {
    kind: "Leaflet",
    trim_w_mm: trimW,
    trim_h_mm: trimH,
    bleed_mm: bleed,
    paper_gsm: gsm,
    pages: 0,
    binding: "None",
    template,
    fold,
  };
}

export function buildBookFormat(
  trimW: number,
  trimH: number,
  bleed: number,
  gsm: number,
  pages: number,
  binding: BindingKind,
  template = "",
): Format {
  const count = Math.min(48, Math.max(4, Math.ceil(Math.round(pages) / 4) * 4));
  const panels: Panel[] = [];
  for (let index = 0; index < count; index++) {
    panels.push({
      id: index,
      role:
        index === 0
          ? "FrontCover"
          : index === count - 1
            ? "BackCover"
            : "Page",
      side: "Outside",
      x_mm: 0,
      w_mm: trimW,
      y_mm: 0,
      h_mm: trimH,
      reading_index: index,
    });
  }
  return {
    kind: binding === "None" ? "Special" : "Booklet",
    trim_w_mm: trimW,
    trim_h_mm: trimH,
    bleed_mm: bleed,
    paper_gsm: gsm,
    pages: count,
    binding,
    template,
    fold: { kind: "Book", name: "书册", panels, hinges: [] },
  };
}

export function buildCFoldFormat(
  trimW: number,
  trimH: number,
  bleed: number,
  gsm: number,
): Format {
  return buildSheetFormat("CFold", trimW, trimH, bleed, gsm, 3, "tri");
}

export function buildAccordionFormat(
  trimW: number,
  trimH: number,
  bleed: number,
  gsm: number,
  perFace: number,
): Format {
  return buildSheetFormat("Accordion", trimW, trimH, bleed, gsm, perFace, "z-fold");
}

export function formatLabel(format: Format): string {
  const w = Number.isInteger(format.trim_w_mm) ? format.trim_w_mm : format.trim_w_mm.toFixed(1);
  const h = Number.isInteger(format.trim_h_mm) ? format.trim_h_mm : format.trim_h_mm.toFixed(1);
  const perFace = format.fold.panels.filter((panel) => panel.side === "Outside").length;
  const suffix =
    format.fold.kind === "Accordion" || format.fold.kind === "ParallelFold"
      ? ` · ${perFace}画板/面`
      : "";
  return `${format.fold.name} · ${w}×${h} · ${format.paper_gsm}g${suffix}`;
}

export function createProject(name: string, format: Format, theme: Theme): Project {
  const date = new Date();
  const stamp = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  return {
    meta: { title: name, model: "", revision: "REV A", date: stamp },
    format,
    theme,
    assets: [],
    backgrounds: [],
    panels: format.fold.panels.map((panel) => ({
      panel_id: panel.id,
      kicker: null,
      heading:
        panel.role === "FrontCover" || (format.fold.kind === "Book" && panel.id === 0)
          ? name
          : null,
      header_align: "left",
      footer: null,
      footer_align: "left",
      blocks: [],
    })),
  };
}

/**
 * 书册按阅读页序迁移；C 折之间按角色迁移；其余按“面 + 位置”迁移，
 * 增减画板只会影响末尾面板，已有内容不会丢。
 */
export function applyFormat(project: Project, format: Format): Project {
  const oldPanels = project.format.fold.panels;
  const oldKind = project.format.fold.kind ?? "CFold";
  const newKind = format.fold.kind ?? "CFold";

  const ordinalOf = (panels: Panel[], panel: Panel) => {
    const sameSide = panels
      .filter((item) => item.side === panel.side)
      .sort((a, b) => {
        const x = a.x_mm - b.x_mm;
        if (Math.abs(x) > 0.001) return x;
        const y = (a.y_mm ?? 0) - (b.y_mm ?? 0);
        return Math.abs(y) > 0.001 ? y : a.id - b.id;
      });
    return sameSide.findIndex((item) => item.id === panel.id);
  };

  const byRole = new Map<PanelRole, PanelContent>();
  const byPos = new Map<string, PanelContent>();
  const byReading = new Map<number, PanelContent>();
  for (const content of project.panels) {
    const panel = oldPanels.find((item) => item.id === content.panel_id);
    if (!panel) continue;
    byRole.set(panel.role, content);
    byPos.set(`${panel.side}:${ordinalOf(oldPanels, panel)}`, content);
    byReading.set(panel.reading_index, content);
  }

  const panels: PanelContent[] = [];
  for (const panel of format.fold.panels) {
    let previous: PanelContent | undefined;
    if (oldKind === "Book" || newKind === "Book") {
      previous = byReading.get(panel.reading_index);
    } else if (oldKind === "CFold" && newKind === "CFold") {
      previous = byRole.get(panel.role);
    } else {
      const key = `${panel.side}:${ordinalOf(format.fold.panels, panel)}`;
      previous = byPos.get(key);
    }
    panels.push({
      panel_id: panel.id,
      kicker: previous?.kicker ?? null,
      heading: previous?.heading ?? null,
      header_align: previous?.header_align ?? "left",
      footer: previous?.footer ?? null,
      footer_align: previous?.footer_align ?? "left",
      blocks: previous?.blocks ?? [],
    });
  }
  // 底纹按整张纸保留：折页外面/里面各一份，书册按页序；版式变化后仍留在原纸面。
  const sheetCount = newKind === "Book" ? format.fold.panels.length : 2;
  const backgrounds = (project.backgrounds ?? [])
    .filter((backdrop) => backdrop.sheet < sheetCount && backdrop.elements.length > 0)
    .map((backdrop) => ({ sheet: backdrop.sheet, elements: backdrop.elements }));
  return { ...project, format, panels, backgrounds };
}

/**
 * 校正风琴折/平行折的封面封底：封面是外面纸最右一条，封底是里面纸最右一条
 * （合起时朝外的那两面）。旧版曾把封底放在外面纸最左一条，载入时迁移过来。
 */
function restoreStripRoles(kind: FoldKind, panels: Panel[]): Panel[] {
  if (kind !== "Accordion" && kind !== "ParallelFold") return panels;
  const ordered = (side: "Outside" | "Inside") =>
    panels
      .filter((panel) => panel.side === side)
      .sort((a, b) => a.x_mm - b.x_mm || a.id - b.id);
  const outside = ordered("Outside");
  const inside = ordered("Inside");
  if (outside.length < 2 || inside.length < 2) return panels;
  const front = outside[outside.length - 1];
  const back = inside[inside.length - 1];
  const settled =
    panels.find((panel) => panel.role === "FrontCover")?.id === front.id &&
    panels.find((panel) => panel.role === "BackCover")?.id === back.id &&
    panels.filter((panel) => panel.role !== "Page").length === 2;
  if (settled) return panels;
  return panels.map((panel) => {
    const role: PanelRole =
      panel.id === front.id ? "FrontCover" : panel.id === back.id ? "BackCover" : "Page";
    return panel.role === role ? panel : { ...panel, role };
  });
}

/**
 * 风琴折/平行折的阅读序号沿折条排：封面（外右）为 1 向左递增，内侧从左到右续排。
 * 旧版按外侧从左到右编号并让内侧倒序，载入时按几何重排。
 */
function renumberStrip(kind: FoldKind, panels: Panel[]): Panel[] {
  if (kind !== "Accordion" && kind !== "ParallelFold") return panels;
  const ordered = (side: "Outside" | "Inside") =>
    panels
      .filter((panel) => panel.side === side)
      .sort((a, b) => a.x_mm - b.x_mm || a.id - b.id);
  const outside = ordered("Outside");
  const inside = ordered("Inside");
  const k = outside.length;
  const readings = new Map<number, number>();
  outside.forEach((panel, i) => readings.set(panel.id, k - 1 - i));
  inside.forEach((panel, i) => readings.set(panel.id, k + i));
  if (panels.every((panel) => readings.get(panel.id) === panel.reading_index)) {
    return panels;
  }
  return panels.map((panel) => ({
    ...panel,
    reading_index: readings.get(panel.id) ?? panel.reading_index,
  }));
}

function normalizeFormat(format: Format): Format {
  const fold = format.fold ?? { name: "荷包折", panels: [], hinges: [] };
  const kind: FoldKind =
    fold.kind ??
    (fold.panels?.some((panel) => panel.role === "Page") ? "Accordion" : "CFold");
  const panels = (fold.panels ?? []).map((panel) => ({
    ...panel,
    y_mm: panel.y_mm ?? 0,
    h_mm: panel.h_mm ?? 0,
  }));
  return {
    ...format,
    kind: format.kind ?? (kind === "Book" ? "Booklet" : "Leaflet"),
    pages: format.pages ?? 0,
    binding: format.binding ?? "None",
    template: format.template ?? "",
    fold: {
      ...fold,
      kind,
      panels: renumberStrip(kind, restoreStripRoles(kind, panels)),
      hinges: (fold.hinges ?? []).map((hinge) => ({
        ...hinge,
        y_mm: hinge.y_mm ?? 0,
        horizontal: hinge.horizontal ?? false,
      })),
    },
  };
}

function normalizeContent(content: PanelContent): PanelContent {
  return {
    ...content,
    header_align: content.header_align ?? "left",
    footer: content.footer ?? null,
    footer_align: content.footer_align ?? "left",
    blocks: (content.blocks ?? []).map((block) =>
      block.kind === "figure" ? { ...block, asset_id: block.asset_id ?? null } : block,
    ),
  };
}

/**
 * 底纹按整张纸存放。旧数据按版面保存，载入时按版面位置折算到纸面坐标
 * （`sheet_x = panel.x_mm + x_mm`），同一纸面的多份底纹合并成一层。
 */
function normalizeBackdrops(project: Project, format: Format): SheetBackdrop[] {
  const raw = (project.backgrounds ?? []) as unknown as Array<
    Partial<SheetBackdrop> & { panel_id?: number; elements?: BackdropElement[] }
  >;
  const merged = new Map<number, BackdropElement[]>();
  for (const item of raw) {
    if (!item) continue;
    const elements = item.elements ?? [];
    if (elements.length === 0) continue;
    let sheet = typeof item.sheet === "number" ? item.sheet : -1;
    let dx = 0;
    let dy = 0;
    if (sheet < 0 && typeof item.panel_id === "number") {
      const panel = format.fold.panels.find((p) => p.id === item.panel_id);
      if (!panel) continue;
      sheet = isBook(format)
        ? pagePanels(format).findIndex((p) => p.id === panel.id)
        : panel.side === "Outside"
          ? 0
          : 1;
      dx = panel.x_mm;
      dy = panel.y_mm ?? 0;
    }
    if (sheet < 0) continue;
    const round = (value: number) => Math.round(value * 10) / 10;
    merged.set(
      sheet,
      (merged.get(sheet) ?? []).concat(
        elements.map((element) => ({
          ...element,
          x_mm: round(element.x_mm + dx),
          y_mm: round(element.y_mm + dy),
        })),
      ),
    );
  }
  return [...merged.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([sheet, elements]) => ({ sheet, elements }));
}

function normalizeProject(project: Project): Project {
  const format = normalizeFormat(project.format);
  return {
    ...project,
    format,
    panels: (project.panels ?? []).map(normalizeContent),
    assets: project.assets ?? [],
    backgrounds: normalizeBackdrops(project, format),
  };
}

export function normalizeWorkspace(workspace: Workspace): Workspace {
  const now = Date.now();
  return {
    groups: (workspace.groups ?? []).map((group) => ({
      id: group.id ?? newId(),
      name: group.name ?? "未命名分组",
      projects: (group.projects ?? []).map((item) => ({
        ...item,
        project: item.project ? normalizeProject(item.project) : item.project,
      })),
    })),
    presets: (workspace.presets ?? []).map((preset) => ({
      ...preset,
      format: normalizeFormat(preset.format),
    })),
    assets: workspace.assets ?? [],
    trash: (workspace.trash ?? [])
      .filter((item) => now - (item.deleted_at ?? now) < TRASH_TTL_MS)
      .map((item) => ({
        ...item,
        project: item.project ? normalizeProject(item.project) : item.project,
      })),
  };
}

export function seedWorkspace(sample: Project): Workspace {
  return {
    groups: [
      {
        id: "sample",
        name: "样张",
        projects: [
          { id: "xr20", name: sample.meta.title, updated: Date.now(), project: sample },
        ],
      },
      { id: "default", name: "我的说明书", projects: [] },
    ],
    presets: [],
    assets: [],
    trash: [],
  };
}

export function addProject(
  workspace: Workspace,
  groupId: string,
  project: StoredProject,
): Workspace {
  return {
    ...workspace,
    groups: workspace.groups.map((group) =>
      group.id === groupId
        ? { ...group, projects: [project, ...group.projects] }
        : group,
    ),
  };
}

export function removeProject(
  workspace: Workspace,
  groupId: string,
  projectId: string,
): Workspace {
  return {
    ...workspace,
    groups: workspace.groups.map((group) =>
      group.id === groupId
        ? { ...group, projects: group.projects.filter((item) => item.id !== projectId) }
        : group,
    ),
  };
}

export function renameGroup(
  workspace: Workspace,
  groupId: string,
  name: string,
): Workspace {
  return {
    ...workspace,
    groups: workspace.groups.map((group) =>
      group.id === groupId ? { ...group, name } : group,
    ),
  };
}

/** 删除分组：分组内说明书全部移入垃圾箱，30 天后自动清理。 */
export function deleteGroup(workspace: Workspace, groupId: string): Workspace {
  const group = workspace.groups.find((item) => item.id === groupId);
  if (!group) return workspace;
  const now = Date.now();
  const trashed: TrashedProject[] = group.projects.map((item) => ({
    ...item,
    deleted_at: now,
    from_group: group.name,
  }));
  return {
    ...workspace,
    groups: workspace.groups.filter((item) => item.id !== groupId),
    trash: [...(workspace.trash ?? []), ...trashed],
  };
}

export function trashProject(
  workspace: Workspace,
  groupId: string,
  projectId: string,
): Workspace {
  const group = workspace.groups.find((item) => item.id === groupId);
  const target = group?.projects.find((item) => item.id === projectId);
  if (!group || !target) return workspace;
  return {
    ...removeProject(workspace, groupId, projectId),
    trash: [
      ...(workspace.trash ?? []),
      { ...target, deleted_at: Date.now(), from_group: group.name },
    ],
  };
}

export function restoreFromTrash(workspace: Workspace, trashId: string): Workspace {
  const item = (workspace.trash ?? []).find((entry) => entry.id === trashId);
  if (!item) return workspace;
  const { deleted_at: _deleted, from_group: _from, ...stored } = item;
  const target =
    workspace.groups.find((group) => group.name === item.from_group) ??
    workspace.groups[0];
  let groups = workspace.groups;
  if (!target) {
    const created: Group = {
      id: newId(),
      name: item.from_group?.trim() || "已恢复",
      projects: [stored],
    };
    groups = [created];
  } else {
    groups = workspace.groups.map((group) =>
      group.id === target.id
        ? { ...group, projects: [stored, ...group.projects] }
        : group,
    );
  }
  return {
    ...workspace,
    groups,
    trash: (workspace.trash ?? []).filter((entry) => entry.id !== trashId),
  };
}

export function purgeFromTrash(workspace: Workspace, trashId: string): Workspace {
  return {
    ...workspace,
    trash: (workspace.trash ?? []).filter((entry) => entry.id !== trashId),
  };
}

export function pruneTrash(
  workspace: Workspace,
  now = Date.now(),
): Workspace {
  return {
    ...workspace,
    trash: (workspace.trash ?? []).filter(
      (item) => now - (item.deleted_at ?? now) < TRASH_TTL_MS,
    ),
  };
}

export function replaceProject(
  workspace: Workspace,
  groupId: string,
  projectId: string,
  project: Project,
): Workspace {
  return {
    ...workspace,
    groups: workspace.groups.map((group) =>
      group.id === groupId
        ? {
            ...group,
            projects: group.projects.map((item) =>
              item.id === projectId
                ? { ...item, project, updated: Date.now() }
                : item,
            ),
          }
        : group,
    ),
  };
}
