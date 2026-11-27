import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { runningInTauri } from "./api";
import "./styles.css";

document.addEventListener("contextmenu", (event) => event.preventDefault());

const isMac = /Mac OS X|Macintosh|iPhone|iPad/.test(navigator.userAgent);

if (isMac && runningInTauri()) {
  const root = document.documentElement;
  void (async () => {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      if (!(await invoke<boolean>("window_is_transparent"))) return;
      root.classList.add("tauri-mac");
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      const win = getCurrentWindow();
      const sync = async () => {
        const [maximized, fullscreen] = await Promise.all([
          win.isMaximized(),
          win.isFullscreen(),
        ]);
        root.classList.toggle("window-maximized", maximized || fullscreen);
      };
      await sync();
      await win.onResized(() => void sync());
    } catch {
      root.classList.remove("tauri-mac");
    }
  })();
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
