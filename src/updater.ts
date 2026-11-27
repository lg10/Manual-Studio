import { useCallback, useEffect, useRef, useState } from "react";
import type { Update } from "@tauri-apps/plugin-updater";
import { runningInTauri } from "./api";

type Phase = "idle" | "available" | "downloading" | "ready";

export interface UpdaterState {
  phase: Phase;
  version: string | null;
  currentVersion: string | null;
  percent: number;
  checkNow: (interactive: boolean) => Promise<void>;
  install: () => Promise<void>;
  restart: () => Promise<void>;
  dismiss: () => void;
}

export function useUpdater(onMessage: (text: string) => void): UpdaterState {
  const [phase, setPhase] = useState<Phase>("idle");
  const [version, setVersion] = useState<string | null>(null);
  const [currentVersion, setCurrentVersion] = useState<string | null>(null);
  const [percent, setPercent] = useState(0);
  const updateRef = useRef<Update | null>(null);
  const checkingRef = useRef(false);

  const checkNow = useCallback(
    async (interactive: boolean) => {
      if (!runningInTauri() || checkingRef.current) return;
      checkingRef.current = true;
      const hint = interactive
        ? window.setTimeout(() => onMessage("正在检查更新…"), 700)
        : 0;
      try {
        const { check } = await import("@tauri-apps/plugin-updater");
        const found = await check();
        if (!found) {
          if (interactive) {
            const { getVersion } = await import("@tauri-apps/api/app");
            const current = await getVersion().catch(() => "");
            onMessage(current ? `当前已是最新版本 v${current}` : "当前已是最新版本");
          }
          return;
        }
        updateRef.current = found;
        setVersion(found.version);
        setCurrentVersion(found.currentVersion);
        setPhase("available");
      } catch (error) {
        if (interactive) onMessage(`检查更新失败：${String(error)}`);
      } finally {
        window.clearTimeout(hint);
        checkingRef.current = false;
      }
    },
    [onMessage],
  );

  const install = useCallback(async () => {
    const update = updateRef.current;
    if (!update) return;
    setPhase("downloading");
    setPercent(0);
    try {
      let total = 0;
      let received = 0;
      await update.downloadAndInstall((event) => {
        if (event.event === "Started") {
          total = event.data.contentLength ?? 0;
        } else if (event.event === "Progress") {
          received += event.data.chunkLength;
          if (total > 0) {
            setPercent(Math.min(100, Math.round((received / total) * 100)));
          }
        } else if (event.event === "Finished") {
          setPercent(100);
        }
      });
      setPhase("ready");
    } catch (error) {
      setPhase("available");
      onMessage(`下载更新失败：${String(error)}`);
    }
  }, [onMessage]);

  const restart = useCallback(async () => {
    try {
      const { relaunch } = await import("@tauri-apps/plugin-process");
      await relaunch();
    } catch (error) {
      onMessage(`重启失败：${String(error)}`);
    }
  }, [onMessage]);

  const dismiss = useCallback(() => {
    updateRef.current = null;
    setPhase("idle");
  }, []);

  useEffect(() => {
    if (!runningInTauri()) return;
    const timer = window.setTimeout(() => void checkNow(false), 4000);
    return () => window.clearTimeout(timer);
  }, [checkNow]);

  useEffect(() => {
    if (!runningInTauri()) return;
    let disposed = false;
    let stop: (() => void) | undefined;
    void (async () => {
      try {
        const { listen } = await import("@tauri-apps/api/event");
        const unlisten = await listen("menu:check-updates", () => void checkNow(true));
        if (disposed) unlisten();
        else stop = unlisten;
      } catch {
        // 菜单事件不可用时保持静默
      }
    })();
    return () => {
      disposed = true;
      stop?.();
    };
  }, [checkNow]);

  return { phase, version, currentVersion, percent, checkNow, install, restart, dismiss };
}
