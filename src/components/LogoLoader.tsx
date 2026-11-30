import type { CSSProperties } from "react";
import logo from "../assets/maulogo.png";

/** 品牌卡片式加载态：图标随呼吸轻微起伏，一道高光周期性地扫过图标表面。 */
export default function LogoLoader({ size = 36 }: { size?: number }) {
  return (
    <span
      className="logo-loader"
      style={{ "--logo-size": `${size}px` } as CSSProperties}
      role="status"
      aria-live="polite"
    >
      <img className="logo-loader-mark" src={logo} alt="" draggable={false} />
      <span className="logo-loader-sheen" aria-hidden="true" />
    </span>
  );
}
