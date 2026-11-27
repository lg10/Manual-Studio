import { runningInTauri } from "../api";

async function windowApi() {
  const module = await import("@tauri-apps/api/window");
  return module.getCurrentWindow();
}

const isMac = /Mac OS X|Macintosh|iPhone|iPad/.test(navigator.userAgent);

/** 自定义窗口按钮：无边框窗口下按当前系统模拟最小化 / 最大化 / 关闭。 */
export default function WindowControls() {
  if (!runningInTauri()) return null;
  const buttons = [
    {
      key: "min",
      title: "最小化",
      icon: <svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 5h6" /></svg>,
      run: (win: Awaited<ReturnType<typeof windowApi>>) => win.minimize(),
    },
    {
      key: "max",
      title: "最大化 / 还原",
      icon: (
        <svg viewBox="0 0 10 10" aria-hidden="true">
          <rect x="2" y="2" width="6" height="6" />
        </svg>
      ),
      run: (win: Awaited<ReturnType<typeof windowApi>>) => win.toggleMaximize(),
    },
    {
      key: "close",
      title: "关闭",
      icon: <svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 2l6 6M8 2l-6 6" /></svg>,
      run: (win: Awaited<ReturnType<typeof windowApi>>) => win.close(),
    },
  ];
  const ordered = isMac ? [buttons[2], buttons[0], buttons[1]] : buttons;
  return (
    <div className={`window-controls ${isMac ? "mac" : "win"}`}>
      {ordered.map((button) => (
        <button
          key={button.key}
          className={button.key === "close" ? "close" : ""}
          title={button.title}
          aria-label={button.title}
          onClick={() => void windowApi().then(button.run)}
        >
          {button.icon}
        </button>
      ))}
    </div>
  );
}
