import type {
  BindingKind,
  FoldDir,
  FoldKind,
  Format,
  Hinge,
  Panel,
  PanelContent,
  PanelRole,
  Project,
  Side,
  Theme,
} from "./types";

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

export interface Workspace {
  groups: Group[];
  presets: Preset[];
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
  for (let i = 0; i < k; i++) {
    panels.push(strip(i, "Page", "Outside", i * w, w, i));
  }
  for (let i = 0; i < k; i++) {
    panels.push(strip(k + i, "Page", "Inside", i * w, w, 2 * k - 1 - i));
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
          strip(1, "InsideFront", "Inside", 0, trimW, 1),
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
          strip(0, "Page", "Outside", 0, wing, 5),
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
          strip(0, "Page", "Outside", 0, inner, 2),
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
      role: "Page",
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
    panels: format.fold.panels.map((panel) => ({
      panel_id: panel.id,
      kicker: null,
      heading:
        panel.role === "FrontCover" || (format.fold.kind === "Book" && panel.id === 0)
          ? name
          : null,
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

  const panels = format.fold.panels.map((panel) => {
    let previous: PanelContent | undefined;
    if (oldKind === "Book" || newKind === "Book") {
      previous = byReading.get(panel.reading_index);
    } else if (oldKind === "CFold" && newKind === "CFold") {
      previous = byRole.get(panel.role);
    } else {
      previous = byPos.get(`${panel.side}:${ordinalOf(format.fold.panels, panel)}`);
    }
    return {
      panel_id: panel.id,
      kicker: previous?.kicker ?? null,
      heading: previous?.heading ?? null,
      blocks: previous?.blocks ?? [],
    };
  });
  return { ...project, format, panels };
}

function normalizeFormat(format: Format): Format {
  const fold = format.fold ?? { name: "荷包折", panels: [], hinges: [] };
  const kind: FoldKind =
    fold.kind ??
    (fold.panels?.some((panel) => panel.role === "Page") ? "Accordion" : "CFold");
  return {
    ...format,
    kind: format.kind ?? (kind === "Book" ? "Booklet" : "Leaflet"),
    pages: format.pages ?? 0,
    binding: format.binding ?? "None",
    template: format.template ?? "",
    fold: {
      ...fold,
      kind,
      panels: (fold.panels ?? []).map((panel) => ({
        ...panel,
        y_mm: panel.y_mm ?? 0,
        h_mm: panel.h_mm ?? 0,
      })),
      hinges: (fold.hinges ?? []).map((hinge) => ({
        ...hinge,
        y_mm: hinge.y_mm ?? 0,
        horizontal: hinge.horizontal ?? false,
      })),
    },
  };
}

export function normalizeWorkspace(workspace: Workspace): Workspace {
  return {
    groups: (workspace.groups ?? []).map((group) => ({
      id: group.id ?? newId(),
      name: group.name ?? "未命名分组",
      projects: (group.projects ?? []).map((item) => ({
        ...item,
        project: item.project?.format
          ? { ...item.project, format: normalizeFormat(item.project.format) }
          : item.project,
      })),
    })),
    presets: (workspace.presets ?? []).map((preset) => ({
      ...preset,
      format: normalizeFormat(preset.format),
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
