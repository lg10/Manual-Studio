import type { UpdaterState } from "../updater";

export default function UpdateCard({ updater }: { updater: UpdaterState }) {
  if (updater.phase === "idle") return null;
  return (
    <div className="update-card" role="dialog" aria-live="polite">
      <div className="update-head">
        <span className="update-dot" />
        <strong>
          {updater.phase === "ready"
            ? `v${updater.version} 已就绪`
            : `发现新版本 v${updater.version}`}
        </strong>
        <button className="update-close" onClick={updater.dismiss} aria-label="关闭">
          ×
        </button>
      </div>
      {updater.phase === "available" && (
        <>
          <p className="update-note">当前 v{updater.currentVersion}。下载完成后重启应用即可生效。</p>
          <div className="update-actions">
            <button className="ghost" onClick={updater.dismiss}>
              稍后
            </button>
            <button className="primary" onClick={() => void updater.install()}>
              下载并安装
            </button>
          </div>
        </>
      )}
      {updater.phase === "downloading" && (
        <>
          <p className="update-note">
            正在下载更新…{updater.percent > 0 ? ` ${updater.percent}%` : ""}
          </p>
          <div className="update-progress">
            <span style={{ width: `${updater.percent}%` }} />
          </div>
        </>
      )}
      {updater.phase === "ready" && (
        <>
          <p className="update-note">更新已安装，重启应用后生效。</p>
          <div className="update-actions">
            <button className="ghost" onClick={updater.dismiss}>
              稍后
            </button>
            <button className="primary" onClick={() => void updater.restart()}>
              立即重启
            </button>
          </div>
        </>
      )}
    </div>
  );
}
