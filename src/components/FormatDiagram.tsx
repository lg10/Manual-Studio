/**
 * 版式示意图：用折线 + 折向箭头表达每种说明书形态，
 * 不依赖渲染内核，选版式时就能看懂结构。
 */
export default function FormatDiagram({
  specKey,
  className,
}: {
  specKey: string;
  className?: string;
}) {
  const body = (() => {
    switch (specKey) {
      case "single":
        return (
          <>
            <rect x={65} y={18} width={110} height={92} rx={4} className="fd-sheet" />
            <path d="M65 110 L175 18" className="fd-fold" strokeDasharray="3 4" />
            <text x={120} y={126} className="fd-text" textAnchor="middle">
              正面 1 · 背面 2
            </text>
          </>
        );
      case "half":
        return (
          <>
            <rect x={30} y={16} width={180} height={92} rx={4} className="fd-sheet" />
            <path d="M120 16 V108" className="fd-fold" />
            <path d="M160 44 C 148 30 132 30 118 42 M118 42 l8 -2 M118 42 l6 5" className="fd-accent" />
            <text x={75} y={126} className="fd-text" textAnchor="middle">外 3</text>
            <text x={120} y={126} className="fd-text" textAnchor="middle">内 1 · 2</text>
            <text x={165} y={126} className="fd-text" textAnchor="middle">外 1</text>
          </>
        );
      case "tri":
        return (
          <>
            <rect x={30} y={16} width={180} height={92} rx={4} className="fd-sheet" />
            <path d="M90 16 V108" className="fd-fold" />
            <path d="M156 16 V108" className="fd-fold" />
            <path d="M72 54 C 82 40 96 40 106 54 M106 54 l-7 -2 M106 54 l-6 5" className="fd-accent" />
            <path d="M168 54 C 158 40 144 40 134 54 M134 54 l7 -2 M134 54 l6 5" className="fd-accent" />
            <text x={60} y={126} className="fd-text" textAnchor="middle">折入 3</text>
            <text x={123} y={126} className="fd-text" textAnchor="middle">1 · 2 主面</text>
            <text x={185} y={126} className="fd-text" textAnchor="middle">封底</text>
          </>
        );
      case "z-fold":
        return (
          <>
            <rect x={30} y={16} width={180} height={92} rx={4} className="fd-sheet" />
            <path d="M90 16 V108" className="fd-fold" />
            <path d="M150 16 V108" className="fd-fold" />
            <path d="M40 70 L70 70 L90 48 L120 48 L140 70 L170 70 L190 48" className="fd-accent" />
            <text x={60} y={126} className="fd-text" textAnchor="middle">1</text>
            <text x={120} y={126} className="fd-text" textAnchor="middle">2</text>
            <text x={180} y={126} className="fd-text" textAnchor="middle">3</text>
            <text x={210} y={22} className="fd-text">Z</text>
          </>
        );
      case "gate":
        return (
          <>
            <rect x={30} y={16} width={45} height={92} rx={4} className="fd-sheet" />
            <rect x={75} y={16} width={90} height={92} rx={4} className="fd-sheet fd-emphasis" />
            <rect x={165} y={16} width={45} height={92} rx={4} className="fd-sheet" />
            <path d="M75 16 V108" className="fd-fold" />
            <path d="M165 16 V108" className="fd-fold" />
            <path d="M62 52 L92 52 M92 52 l-7 -4 M92 52 l-7 4" className="fd-accent" />
            <path d="M178 52 L148 52 M148 52 l7 -4 M148 52 l7 4" className="fd-accent" />
            <text x={120} y={126} className="fd-text" textAnchor="middle">主版面 · 向内合拢</text>
          </>
        );
      case "cross":
        return (
          <>
            <rect x={40} y={14} width={160} height={100} rx={4} className="fd-sheet" />
            <path d="M120 14 V114" className="fd-fold" />
            <path d="M40 64 H200" className="fd-fold" />
            <path d="M120 40 V56 M120 40 l-4 7 M120 40 l4 7" className="fd-accent" />
            <path d="M120 88 V72 M120 88 l-4 -7 M120 88 l4 -7" className="fd-accent" />
            <text x={80} y={44} className="fd-text" textAnchor="middle">1</text>
            <text x={160} y={44} className="fd-text" textAnchor="middle">2</text>
            <text x={80} y={88} className="fd-text" textAnchor="middle">4</text>
            <text x={160} y={88} className="fd-text" textAnchor="middle">3</text>
            <text x={120} y={126} className="fd-text" textAnchor="middle">竖折 + 横折</text>
          </>
        );
      case "roll":
        return (
          <>
            <rect x={30} y={16} width={55} height={92} rx={4} className="fd-sheet" />
            <rect x={85} y={16} width={60} height={92} rx={4} className="fd-sheet" />
            <rect x={145} y={16} width={65} height={92} rx={4} className="fd-sheet fd-emphasis" />
            <path d="M85 16 V108" className="fd-fold" />
            <path d="M145 16 V108" className="fd-fold" />
            <path d="M60 52 C 74 38 96 38 110 52 M120 52 C 134 38 156 38 170 52" className="fd-accent" />
            <text x={60} y={126} className="fd-text" textAnchor="middle">窄</text>
            <text x={115} y={126} className="fd-text" textAnchor="middle">中</text>
            <text x={178} y={126} className="fd-text" textAnchor="middle">封面</text>
          </>
        );
      case "parallel":
        return (
          <>
            <rect x={30} y={16} width={180} height={92} rx={4} className="fd-sheet" />
            {[75, 120, 165].map((x) => (
              <path key={x} d={`M${x} 16 V108`} className="fd-fold" />
            ))}
            {[44, 89, 134, 179].map((x) => (
              <path key={x} d={`M${x} 46 l8 8 l-8 8`} className="fd-accent" />
            ))}
            <text x={120} y={126} className="fd-text" textAnchor="middle">同向连续折</text>
          </>
        );
      case "saddle":
        return (
          <>
            <rect x={62} y={16} width={118} height={88} rx={5} className="fd-sheet" />
            <rect x={52} y={22} width={118} height={88} rx={5} className="fd-sheet" />
            <rect x={42} y={28} width={118} height={88} rx={5} className="fd-sheet fd-emphasis" />
            <path d="M42 72 H160" className="fd-fold" strokeDasharray="2 4" />
            <path d="M42 47 H52 M42 68 H52" className="fd-accent" strokeWidth={2} />
            <text x={120} y={126} className="fd-text" textAnchor="middle">书脊订钉 · 4 的倍数页</text>
          </>
        );
      case "perfect":
        return (
          <>
            <rect x={70} y={18} width={110} height={90} rx={4} className="fd-sheet" />
            <rect x={58} y={18} width={14} height={90} rx={3} className="fd-sheet fd-emphasis" />
            <path d="M58 22 V104" className="fd-accent" />
            <path d="M66 30 H180 M66 50 H180 M66 70 H180 M66 90 H180" className="fd-fold" strokeDasharray="2 5" />
            <text x={120} y={126} className="fd-text" textAnchor="middle">铣背刷胶 · 40 页以上</text>
          </>
        );
      case "sewn":
        return (
          <>
            <rect x={70} y={18} width={110} height={90} rx={4} className="fd-sheet" />
            <rect x={58} y={18} width={14} height={90} rx={3} className="fd-sheet fd-emphasis" />
            <path d="M65 26 L65 100 M61 34 L69 42 M61 50 L69 58 M61 66 L69 74 M61 82 L69 90" className="fd-accent" />
            <text x={125} y={126} className="fd-text" textAnchor="middle">锁线 + 胶装</text>
          </>
        );
      case "wireo":
        return (
          <>
            <rect x={78} y={18} width={102} height={90} rx={4} className="fd-sheet" />
            {[28, 46, 64, 82, 100].map((y) => (
              <g key={y}>
                <rect x={58} y={y - 6} width={26} height={12} rx={6} className="fd-sheet fd-emphasis" />
                <path d={`M72 ${y - 5} V${y + 5}`} className="fd-fold" strokeDasharray="0" />
              </g>
            ))}
            <text x={130} y={126} className="fd-text" textAnchor="middle">金属双线圈 · 180° 摊平</text>
          </>
        );
      case "coil":
        return (
          <>
            <rect x={78} y={18} width={102} height={90} rx={4} className="fd-sheet" />
            <path d="M62 24 C 46 32 78 40 62 48 C 46 56 78 64 62 72 C 46 80 78 88 62 96 C 52 100 56 104 60 104" className="fd-accent" />
            <text x={130} y={126} className="fd-text" textAnchor="middle">塑料单螺旋圈</text>
          </>
        );
      case "case":
        return (
          <>
            <rect x={52} y={14} width={136} height={100} rx={5} className="fd-sheet fd-emphasis" />
            <rect x={66} y={26} width={110} height={76} rx={3} className="fd-sheet" />
            <path d="M66 26 V102" className="fd-fold" />
            <text x={120} y={126} className="fd-text" textAnchor="middle">硬封壳 + 锁线内页</text>
          </>
        );
      case "pullout":
        return (
          <>
            <rect x={40} y={26} width={110} height={74} rx={5} className="fd-sheet fd-emphasis" />
            <rect x={98} y={34} width={92} height={58} rx={4} className="fd-sheet" />
            <path d="M190 63 H208 M208 63 l-8 -5 M208 63 l-8 5" className="fd-accent" />
            <path d="M98 34 L120 63 L98 92" className="fd-fold" />
            <text x={90} y={124} className="fd-text" textAnchor="middle">基底卡 + 抽拉内页</text>
          </>
        );
      case "sticker":
        return (
          <>
            <rect x={55} y={24} width={130} height={78} rx={5} className="fd-sheet fd-emphasis" />
            <path d="M185 24 L185 52 L155 24 Z" className="fd-sheet" />
            <path d="M155 24 L185 52" className="fd-fold" />
            <path d="M55 110 H185" className="fd-fold" strokeDasharray="2 4" />
            <text x={120} y={126} className="fd-text" textAnchor="middle">不干胶底纸 · 直接粘贴</text>
          </>
        );
      case "sleeve":
        return (
          <>
            <rect x={44} y={22} width={104} height={80} rx={5} className="fd-sheet fd-emphasis" />
            <path d="M44 42 H148" className="fd-fold" />
            <rect x={100} y={34} width={86} height={56} rx={4} className="fd-sheet" />
            <path d="M186 62 H202 M202 62 l-8 -5 M202 62 l-8 5" className="fd-accent" />
            <text x={96} y={124} className="fd-text" textAnchor="middle">卡套 + 内页单页</text>
          </>
        );
      default:
        return <rect x={60} y={20} width={120} height={86} rx={4} className="fd-sheet" />;
    }
  })();

  return (
    <svg
      viewBox="0 0 240 132"
      className={`format-diagram ${className ?? ""}`}
      role="img"
      aria-hidden="true"
    >
      {body}
    </svg>
  );
}
