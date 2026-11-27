import type { PanelHit, Project, RenderResult } from "./types";

const isTauri = "__TAURI_INTERNALS__" in window;

async function invoke<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  const module = await import("@tauri-apps/api/core");
  return module.invoke<T>(command, args);
}

export function runningInTauri(): boolean {
  return isTauri;
}

export async function loadSampleProject(): Promise<Project> {
  if (isTauri) {
    const raw = await invoke<string>("load_sample");
    return JSON.parse(raw) as Project;
  }
  const response = await fetch("/sample/project.json");
  return (await response.json()) as Project;
}

export async function renderSheets(
  project: Project,
  mode: "digital" | "backdrop" = "digital",
): Promise<RenderResult> {
  if (!isTauri) {
    return {
      sheets: ["/sample/sheet-outside.png", "/sample/sheet-inside.png"],
      hits: [],
    };
  }
  const result = await invoke<{ sheets: string[]; hits: PanelHit[] }>("render_sheets", {
    project,
    mode,
  });
  // 矢量版面：浏览器按当前缩放栅格化，放大后文字仍清晰。
  return {
    sheets: result.sheets.map((svg) => `data:image/svg+xml;base64,${svg}`),
    hits: result.hits,
  };
}

const WORKSPACE_KEY = "manual-studio.workspace";

export async function loadWorkspaceText(): Promise<string | null> {
  if (!isTauri) {
    return localStorage.getItem(WORKSPACE_KEY);
  }
  return invoke<string | null>("load_workspace");
}

export async function saveWorkspaceText(text: string): Promise<void> {
  if (!isTauri) {
    localStorage.setItem(WORKSPACE_KEY, text);
    return;
  }
  await invoke<void>("save_workspace", { data: text });
}

export async function exportPdf(
  project: Project,
  mode: "digital" | "print",
): Promise<string> {
  if (!isTauri) {
    throw new Error("浏览器模式下无法导出 PDF，请在桌面应用中使用。");
  }
  return invoke<string>("export_pdf", { project, mode });
}
