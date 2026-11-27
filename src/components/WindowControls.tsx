import { runningInTauri } from "../api";

async function windowApi() {
  const module = await import("@tauri-apps/api/window");
  return module.getCurrentWindow();
}

/** 自定义窗口按钮：无边框窗口下提供最小化 / 最大化 / 关闭。 */
export default function WindowControls() {
  if (!runningInTauri()) return null;
  return (
    <div className="window-controls">
      <button
        title="最小化"
        onClick={() => void windowApi().then((win) => win.minimize())}
      >
        <svg viewBox="0 0 10 10" aria-hidden="true">
          <path d="M2 5h6" />
        </svg>
      </button>
      <button
        title="最大化 / 还原"
        onClick={() => void windowApi().then((win) => win.toggleMaximize())}
      >
        <svg viewBox="0 0 10 10" aria-hidden="true">
          <rect x="2" y="2" width="6" height="6" />
        </svg>
      </button>
      <button
        className="close"
        title="关闭"
        onClick={() => void windowApi().then((win) => win.close())}
      >
        <svg viewBox="0 0 10 10" aria-hidden="true">
          <path d="M2 2l6 6M8 2l-6 6" />
        </svg>
      </button>
    </div>
  );
}
