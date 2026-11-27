<p align="center">
  <img src="docs/images/banner-en.png" alt="Manual Studio — design manuals that actually fold" width="100%">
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

<p align="center"><b>English</b> · <a href="README.zh-CN.md">简体中文</a></p>

**Manual Studio** is an open-source desktop editor for printed product manuals. Instead of starting from a flat page, you start from the fold pattern — panel geometry, reading order, 3D preview and print marks all derive from the physical object you are actually going to print.

![3D fold preview demo](docs/images/demo-3d.gif)
*The 3D preview folding an accordion manual shut: drag to orbit, the slider drives the fold from flat sheet to closed booklet.*

## Why fold-first?

Most layout tools treat a manual as a stack of flat pages. But a folded manual is a piece of paper engineering: which panel is the front cover, how panels map across the two sides of a sheet, where the fold lines land, and what reading order a person actually follows are all decided by the fold.

In Manual Studio the physical model is the single source of truth. Pick the product type, fold pattern / binding, trim size and paper, and everything else is computed:

- **Panel map & roles** — front/back cover, inside panels, tuck panels, and their reading order are derived from the fold, not assigned by hand.
- **Sheet sides** — the editor shows the two real sides of the sheet, not an abstract page list.
- **Fold compensation** — e.g. a C-fold tuck panel is offset by 1.6 mm per fold so the fold doesn't burst when trimmed.

## Features

### Fold-aware editing, not fake pages
Paragraphs, numbered steps, info/caution/warning callouts, spec tables, figures with captions, legend and spacers are placed on genuine panel regions. Switch folds and the content re-flows into the new panel map.

![Editor](docs/images/editor.png)
*Editing a C-fold manual: every panel is a real region of the fold map, with a live page turn between the two sides of a sheet.*

### Vector typesetting with Typst
Every render goes through [Typst](https://typst.app): real typography, CJK support, vector figures, and deterministic output. You get SVG for the canvas and PDF for delivery from the same source.

### Click-to-edit panels
The renderer returns a panel hit map in millimetres, so clicking any area of the rendered sheet selects the panel that owns it.

### 3D fold preview
A live 3D view folds the sheet from 0 % to 100 % — see exactly how the manual closes, what the back cover reads like, and whether the fold order makes sense before you send it to print.

![Closed cover](docs/images/preview-closed.png)
*Fully folded and facing front: the cover closes last, with the back cover on the reverse.*

### Print-ready output
- **Preview mode** — dashed panel boundaries and page labels for layout work.
- **Digital mode** — trimmed pages for on-screen distribution.
- **Print mode** — bleed, crop marks and fold marks at the hinges, exported as PDF.

![New manual](docs/images/formats.png)
*Starting a new manual: choose from 17 built-in formats. The fold pattern is picked before any content is written.*

### A workspace built for real projects
Projects live in groups with thumbnails, a 30-day trash, a shared asset library and master backgrounds — so a family of manuals for one product stays together.

![Workspace](docs/images/workspace.png)
*The workspace: project cards with live sheet thumbnails.*

## Supported formats

| Category | Formats |
| --- | --- |
| Folds (8) | Single page · Half fold · C-fold · Accordion · Gate fold · Cross fold · Pagoda fold · Parallel fold |
| Bindings (6) | Saddle stitch · Perfect binding · Thread-sewn · Wire-O · Spiral coil · Hardcover case |
| Specials (3) | Pull-out card · Sticker sheet · Folded sleeve |

Each format carries its own panel map, reading order and fold marks. Trim sizes are defined per format (A4, A5, 297×210 mm accordion, and so on).

## Quick start

Prerequisites:

- [Rust](https://rustup.rs) (stable)
- [Bun](https://bun.sh)
- [Tauri 2 platform dependencies](https://v2.tauri.app/start/prerequisites/) (WebView, build tools)

```bash
git clone https://github.com/lg10/Manual-Studio.git
cd manual-studio
bun install
bun run tauri dev
```

The app opens with a sample workspace. Open **新建说明书** to create a manual, or load the bundled XR-20 leaflet project from `public/sample/project.json`.

> Built and tested on macOS. Linux is not packaged yet — run from source there.

## Download & updates

Installers are published on the [Releases](https://github.com/lg10/Manual-Studio/releases) page, built by GitHub Actions on every `v*` tag:

| Platform | Installer |
| --- | --- |
| macOS (Apple silicon) | `.dmg` / `.app` — `aarch64-apple-darwin` |
| macOS (Intel) | `.dmg` / `.app` — `x86_64-apple-darwin` |
| Windows (x64) | `.exe` (NSIS) / `.msi` |

The builds are **not code-signed**: on macOS, right-click the app → **Open** the first time; on Windows, allow it past SmartScreen.

**Auto-update** is built in. The app checks for a new release shortly after launch, and you can also trigger a check from the menu **Manual Studio → 检查更新…**. When a release is found, a card appears in the corner — download it with progress, then relaunch with one click. Update artifacts are minisign-verified against the public key baked into the app, so only releases signed by the maintainer key are accepted.

## Headless rendering (CLI)

`manual-cli` renders the bundled sample project without the UI — useful for CI, regression checks, and a quick look at the pipeline:

```bash
cargo run -p manual-cli -- out
```

This writes to `out/`:

| File | What it is |
| --- | --- |
| `preview-*.png` | Preview mode with panel strokes and labels |
| `sheet-outside.png`, `sheet-inside.png` | Digital mode, both sides of the sheet |
| `xr20-digital.pdf` | Delivery PDF |
| `print-*.png`, `xr20-print.pdf` | Print mode with bleed, crop and fold marks |
| `xr20-preview.typ` | The generated Typst source |
| `xr20.json` | The project document |

## How it works

```
crates/manual-core   physical model, content blocks, Typst generation,
                     compile → SVG / PNG / PDF, panel hit map
crates/manual-cli    headless batch renderer
src-tauri            Tauri commands: load/save workspace, render sheets,
                     assets, PDF export
src/                 React 19 + Vite 7 UI: editor canvas, inspector,
                     3D fold preview, workspace & trash
```

The 5-layer physical model — **product type → fold/binding → trim size → paper → panel map** — lives in `manual-core` and is shared by the editor, the 3D preview and the print exporter. One model, three renderers.

The canvas is SVG produced by Typst, which is why zooming stays crisp and clicking a panel is exact: the hit areas come from the same layout pass that produced the drawing.

## Status

Manual Studio is at **0.1.2 (alpha)**. It is used to produce real manuals, but expect rough edges.

- Workspace, groups, trash (30-day retention), asset library, master backgrounds, page numbers and footers are in place.
- The UI is currently Chinese-only; an English UI is on the roadmap.
- macOS (Intel + Apple silicon) and Windows installers are built by CI on tag push, with minisign-signed updater artifacts (not code-signed yet).
- Linux builds are planned.

## Releasing

Releases are cut by pushing a version tag; [`.github/workflows/release.yml`](.github/workflows/release.yml) builds all three targets and uploads installers plus `latest.json` (the updater feed) to a GitHub Release.

Maintainer setup (one-time):

1. Generate an updater keypair: `bunx tauri signer generate --ci -p "" -w ~/.tauri/manualstudio.key`. The public key goes into `plugins.updater.pubkey` in `src-tauri/tauri.conf.json`.
2. Add the repository secret `TAURI_SIGNING_PRIVATE_KEY` (content of the private key file). No password secret is needed for the empty-password key above; if you generate the key with a real password, also add `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` and pass it in the workflow. The workflow strips stray whitespace and checks the key's SHA-256 fingerprint against the `EXPECTED` constant in the workflow — update that constant if you rotate the key.

To ship a version:

```bash
# bump "version" in src-tauri/tauri.conf.json, commit
git tag v0.2.0 && git push origin v0.2.0
```

The workflow refuses to run if the tag does not match the configured version.

## Contributing

Issues and PRs are welcome. Before sending a PR, please run:

```bash
bunx tsc --noEmit        # type check
bun run build            # frontend build
cargo test -p manual-core
```

If you are changing layout behaviour, please include a screenshot or a PDF in the PR — it makes reviews much faster.

## License

[MIT](LICENSE).

---

If this project is useful to you, a star helps other people find it. ⭐
