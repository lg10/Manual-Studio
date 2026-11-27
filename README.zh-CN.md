<p align="center">
  <img src="docs/images/banner-zh.png" alt="Manual Studio — 说明书排版，应该从折法开始" width="100%">
</p>

<p align="center">
  <a href="https://github.com/lg10/Manual-Studio/blob/master/LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="License: MIT"></a>
  <img src="https://img.shields.io/badge/Tauri-2.x-24C8DB?logo=tauri&logoColor=white" alt="Tauri 2">
  <img src="https://img.shields.io/badge/Rust-stable-000000?logo=rust&logoColor=white" alt="Rust">
  <img src="https://img.shields.io/badge/Typst-0.15-239DAD" alt="Typst 0.15">
  <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black" alt="React 19">
  <img src="https://img.shields.io/badge/status-alpha-orange" alt="Status: alpha">
  <img src="https://img.shields.io/badge/platform-macOS%20tested-lightgrey?logo=apple" alt="macOS tested">
</p>

<p align="center"><a href="README.md">English</a> · <b>简体中文</b></p>

**Manual Studio** 是一款开源的纸质说明书排版编辑器。它不从一张"平铺的页面"开始，而是从**折法**开始——画板几何、阅读顺序、3D 预览和印刷标记，全部由你真正要印出来的那个实物推导而来。

![3D 折叠演示](docs/images/demo-3d.gif)
*3D 预览把一份风琴折说明书合起来：拖动画布旋转，滑杆控制从平铺纸张到合拢成册。*

## 为什么以折法为起点？

大多数排版工具把说明书当作一叠平铺的页面。但折页说明书本质上是纸艺工程：哪个面板是封面、两面如何对应到同一张纸上、折线落在哪里、读者实际按什么顺序阅读——这一切都由折法决定。

在 Manual Studio 里，物理模型是唯一的真相来源。选定成品类型、折法/装订、开本和纸张之后，其余全部自动计算：

- **面板图与角色** —— 封面、封底、内页、包边面板及其阅读顺序由折法推导，不需要手工指定。
- **纸张两面** —— 编辑器展示的是纸的正反两面，而不是抽象的页序列表。
- **折法补偿** —— 例如荷包折的包边面板会按 1.6 mm/折 做偏移，裁切后折口才不会崩开。

## 功能

### 真正的"折页编辑"，而不是假装成页面
段落、编号步骤、提示/注意/警告框、规格表、带题注的插图、图例、占位间隔都可以放在真实的面板区域上。切换折法后，内容会重新流入新的面板图。

![编辑器](docs/images/editor.png)
*编辑一份荷包折（C-fold）说明书：每个面板都是折页图中真实存在的区域，纸张两面之间可以实时翻看。*

### Typst 矢量排版
每次渲染都经过 [Typst](https://typst.app)：真正的排版引擎、中文支持、矢量插图、输出结果确定。画布用的 SVG 和交付用的 PDF 来自同一份源文件。

### 点击面板即可编辑
渲染器会返回以毫米为单位的面板命中图，点渲染稿上的任意位置，就会选中该位置所属的面板。

### 3D 折叠预览
实时 3D 视图可以把纸张从 0% 折到 100%——在送去印刷之前，就能看到合起来是什么样、封底上写了什么、折页顺序是否合理。

![合上的封面](docs/images/preview-closed.png)
*完全合上，正面朝外：封面最后合拢，封底落在背面。*

### 可直接印刷的输出
- **预览模式** —— 虚线面板边界与页标签，用于排版校对。
- **数字模式** —— 成品裁切尺寸，用于线上分发。
- **印刷模式** —— 出血、裁切线，以及在折线处生成折标，导出为 PDF。

![新建说明书](docs/images/formats.png)
*新建说明书：内置 17 种版式，先定折法，再写内容。*

### 为真实项目准备的工作区
项目按分组管理，缩略图实时更新，回收站保留 30 天，还有共享资源库和母版背景——同一产品的一系列说明书可以放在一起。

![工作区](docs/images/workspace.png)
*工作区：带实时纸张缩略图的项目卡片。*

## 支持的版式

| 类别 | 版式 |
| --- | --- |
| 折法（8 种） | 单页 · 对折 · 荷包折 · 风琴折 · 关门折 · 十字折 · 宝塔折 · 平行折 |
| 装订（6 种） | 骑马钉 · 无线胶装 · 锁线胶装 · 铁圈装 · 螺旋胶圈装 · 精装 |
| 特殊（3 种） | 拉页卡 · 不干胶标签 · 折叠卡套 |

每种版式都有自己的面板图、阅读顺序和折标。开本按版式定义（A4、A5、297×210 mm 风琴折等）。

## 快速开始

环境要求：

- [Rust](https://rustup.rs)（stable）
- [Bun](https://bun.sh)
- [Tauri 2 平台依赖](https://v2.tauri.app/start/prerequisites/)（WebView、构建工具）

```bash
git clone https://github.com/lg10/Manual-Studio.git
cd manual-studio
bun install
bun run tauri dev
```

启动后自带示例工作区。点击 **新建说明书** 创建新文档，或从 `public/sample/project.json` 载入内置的 XR-20 单页项目。

> 已在 macOS 上构建和验证。Linux 暂未打包，请从源码运行。

## 下载与自动更新

安装包发布在 [Releases](https://github.com/lg10/Manual-Studio/releases) 页面，由 GitHub Actions 在推送 `v*` 标签时自动构建：

| 平台 | 安装包 |
| --- | --- |
| macOS（Apple 芯片） | `.dmg` / `.app` —— `aarch64-apple-darwin` |
| macOS（Intel） | `.dmg` / `.app` —— `x86_64-apple-darwin` |
| Windows（x64） | `.exe`（NSIS）/ `.msi` |

安装包**未做代码签名**：macOS 首次打开请右键 → **打开**；Windows 需要通过 SmartScreen 提示。

**自动更新**已内置。应用启动后不久会自动检查新版本，也可以在菜单 **Manual Studio → 检查更新…** 手动触发。发现新版本后，右下角会出现更新卡片——显示下载进度，下载完成一键重启生效。更新包会用内置公钥做 minisign 校验，只接受维护者私钥签名的版本。

## 无界面渲染（CLI）

`manual-cli` 可以在不启动界面的情况下渲染内置示例项目——适合 CI、回归检查，或快速验证整条渲染管线：

```bash
cargo run -p manual-cli -- out
```

输出到 `out/`：

| 文件 | 内容 |
| --- | --- |
| `preview-*.png` | 预览模式，带面板线和标签 |
| `sheet-outside.png`、`sheet-inside.png` | 数字模式，纸张正反两面 |
| `xr20-digital.pdf` | 交付用 PDF |
| `print-*.png`、`xr20-print.pdf` | 印刷模式，带出血、裁切线和折标 |
| `xr20-preview.typ` | 生成的 Typst 源码 |
| `xr20.json` | 项目文档 |

## 实现原理

```
crates/manual-core   物理模型、内容块、Typst 生成、
                     编译 → SVG / PNG / PDF、面板命中图
crates/manual-cli    无界面批量渲染
src-tauri            Tauri 命令：工作区读写、渲染纸张、资源、导出 PDF
src/                 React 19 + Vite 7 界面：编辑画布、属性面板、
                     3D 折叠预览、工作区与回收站
```

五层物理模型——**成品类型 → 折法/装订 → 开本 → 纸张 → 面板图**——位于 `manual-core`，被编辑器、3D 预览和印刷导出共同使用。一套模型，三个渲染器。

画布上的 SVG 由 Typst 生成，所以放大始终清晰；点击选中的位置也足够精确——命中区域和绘图来自同一次布局计算。

## 当前状态

Manual Studio 目前是 **0.1.1（alpha）**。它已经在产出真实说明书，但仍会有毛刺。

- 工作区、分组、回收站（保留 30 天）、资源库、母版背景、页码与页脚已就绪。
- 界面目前仅支持中文，英文界面在计划中。
- macOS（Intel + Apple 芯片）与 Windows 安装包由 CI 在推送标签时构建，更新包带 minisign 签名（尚未做代码签名）。
- Linux 构建在计划中。

## 发版流程

推送版本标签即可发版：[`.github/workflows/release.yml`](.github/workflows/release.yml) 会构建三个平台，把安装包和 `latest.json`（更新源）上传到 GitHub Release。

维护者一次性配置：

1. 生成更新密钥对：`bunx tauri signer generate --ci -p "" -w ~/.tauri/manualstudio.key`。公钥填入 `src-tauri/tauri.conf.json` 的 `plugins.updater.pubkey`。
2. 在仓库 Secrets 中添加 `TAURI_SIGNING_PRIVATE_KEY`（私钥文件内容）。上面命令生成的是空密码私钥，无需密码 secret；如果私钥设置了密码，再添加 `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` 并在 workflow 中传入。工作流会自动去除粘贴产生的空白字符，并核对密钥的 SHA-256 指纹（workflow 中的 `EXPECTED` 常量）——更换密钥时记得同步更新该常量。

发布新版本：

```bash
# 修改 src-tauri/tauri.conf.json 中的 "version" 并提交
git tag v0.2.0 && git push origin v0.2.0
```

标签与配置版本不一致时，工作流会直接拒绝执行。

## 参与贡献

欢迎提交 Issue 和 PR。提交 PR 前请先运行：

```bash
bunx tsc --noEmit        # 类型检查
bun run build            # 前端构建
cargo test -p manual-core
```

如果改动涉及版式行为，请在 PR 中附上截图或 PDF——这会让评审快很多。

## 许可证

[MIT](LICENSE)。

---

如果这个项目对你有用，一颗 Star 能让更多人看到它。⭐
