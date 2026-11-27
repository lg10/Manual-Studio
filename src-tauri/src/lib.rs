use base64::Engine;
use manual_core::model::Project;
use manual_core::render::{self, RenderMode};
use tauri::Emitter;

#[tauri::command]
fn load_sample() -> Result<String, String> {
    serde_json::to_string(&manual_core::sample::xr20_leaflet()).map_err(|error| error.to_string())
}

/// 单张版式输出外面/里面两张样张；书册按页输出缩略图，并附带可点击元素位置。
#[derive(serde::Serialize)]
struct RenderedSheets {
    sheets: Vec<String>,
    hits: Vec<manual_core::render::PanelHit>,
}

fn render_pages(project: &Project, mode: RenderMode) -> Result<RenderedSheets, String> {
    let document = render::compile(project, mode)?;
    let book = project.format.fold.kind.is_book();
    let count = if book {
        render::page_count(&document)
    } else {
        2.min(render::page_count(&document))
    };
    let engine = base64::engine::general_purpose::STANDARD;
    let mut pages = Vec::with_capacity(count);
    for index in 0..count {
        pages.push(engine.encode(render::svg_bytes(&document, index, false)?));
    }
    let hits = if mode == RenderMode::Backdrop {
        Vec::new()
    } else {
        render::panel_hits(project, &document)
    };
    Ok(RenderedSheets { sheets: pages, hits })
}

#[tauri::command]
async fn render_sheets(project: Project, mode: Option<String>) -> Result<RenderedSheets, String> {
    let mode = if mode.as_deref() == Some("backdrop") {
        RenderMode::Backdrop
    } else {
        RenderMode::Digital
    };
    tauri::async_runtime::spawn_blocking(move || render_pages(&project, mode))
        .await
        .map_err(|error| error.to_string())?
}

fn export_pdf_to(
    project: &Project,
    mode: &str,
    dir: &std::path::Path,
) -> Result<std::path::PathBuf, String> {
    let render_mode = if mode == "print" {
        RenderMode::Print
    } else {
        RenderMode::Digital
    };
    let document = render::compile(project, render_mode)?;
    let bytes = render::pdf_bytes(&document)?;

    std::fs::create_dir_all(dir).map_err(|error| error.to_string())?;
    let name = if mode == "print" {
        "manual-print.pdf"
    } else {
        "manual-digital.pdf"
    };
    let path = dir.join(name);
    std::fs::write(&path, bytes).map_err(|error| error.to_string())?;
    Ok(path)
}

#[tauri::command]
async fn export_pdf(project: Project, mode: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let dir = dirs::desktop_dir()
            .unwrap_or_else(std::env::temp_dir)
            .join("ManualStudio");
        Ok(export_pdf_to(&project, &mode, &dir)?.display().to_string())
    })
    .await
    .map_err(|error| error.to_string())?
}

fn workspace_path() -> Option<std::path::PathBuf> {
    dirs::data_dir().map(|dir| dir.join("ManualStudio").join("workspace.json"))
}

#[tauri::command]
fn load_workspace() -> Result<Option<String>, String> {
    let Some(path) = workspace_path() else {
        return Ok(None);
    };
    if !path.exists() {
        return Ok(None);
    }
    std::fs::read_to_string(path).map(Some).map_err(|error| error.to_string())
}

#[tauri::command]
fn save_workspace(data: String) -> Result<(), String> {
    let Some(path) = workspace_path() else {
        return Err("无法定位应用数据目录".into());
    };
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    }
    std::fs::write(path, data).map_err(|error| error.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn render_sheets_returns_svg_base64() {
        let json = load_sample().unwrap();
        let project: Project = serde_json::from_str(&json).unwrap();
        let rendered = render_pages(&project, RenderMode::Digital).unwrap();
        assert_eq!(rendered.sheets.len(), 2);
        for payload in rendered.sheets {
            let bytes = base64::engine::general_purpose::STANDARD
                .decode(payload)
                .unwrap();
            let svg = String::from_utf8(bytes).unwrap();
            assert!(svg.contains("<svg"), "样张应为矢量图");
            assert!(svg.contains("width="), "矢量图应带页面尺寸");
            assert!(svg.len() > 2_000);
        }
        assert!(!rendered.hits.is_empty(), "样张应产出可点击元素位置");
        for hit in &rendered.hits {
            assert!(hit.page < 2);
            assert!(hit.x_mm >= 0.0 && hit.y_mm >= 0.0);
            assert!(hit.w_mm > 0.0 && hit.h_mm > 0.0);
        }
    }

    #[test]
    fn book_project_renders_every_page() {
        let mut project = manual_core::sample::xr20_leaflet();
        let format = manual_core::model::Format::book(
            148.0,
            210.0,
            3.0,
            128,
            8,
            manual_core::model::BindingKind::SaddleStitch,
            "saddle",
        );
        project.panels = format
            .fold
            .panels
            .iter()
            .enumerate()
            .map(|(index, panel)| manual_core::blocks::PanelContent {
                panel_id: panel.id,
                kicker: None,
                heading: Some(format!("第 {} 页", index + 1)),
                blocks: Vec::new(),
                ..manual_core::blocks::PanelContent::new(panel.id)
            })
            .collect();
        project.format = format;

        let pages = render_pages(&project, RenderMode::Digital).unwrap().sheets;
        assert_eq!(pages.len(), 8);
        let bytes = base64::engine::general_purpose::STANDARD
            .decode(&pages[0])
            .unwrap();
        let svg = String::from_utf8(bytes).unwrap();
        assert!(svg.contains("<svg"), "书册页面应为矢量图");

        let dir = std::env::temp_dir().join(format!("manual-book-test-{}", std::process::id()));
        let pdf = export_pdf_to(&project, "digital", &dir).unwrap();
        let bytes = std::fs::read(pdf).unwrap();
        assert_eq!(&bytes[..5], b"%PDF-");
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn cross_fold_renders_both_sides() {
        let mut project = manual_core::sample::xr20_leaflet();
        let format = manual_core::model::Format::sheet(
            manual_core::model::FoldKind::CrossFold,
            420.0,
            297.0,
            3.0,
            128,
            2,
            "cross",
        );
        project.panels = format
            .fold
            .panels
            .iter()
            .enumerate()
            .map(|(index, panel)| manual_core::blocks::PanelContent {
                panel_id: panel.id,
                kicker: None,
                heading: Some(format!("区块 {}", index + 1)),
                blocks: Vec::new(),
                ..manual_core::blocks::PanelContent::new(panel.id)
            })
            .collect();
        project.format = format;

        let document = render::compile(&project, RenderMode::Preview).unwrap();
        assert_eq!(document.pages().len(), 2);
        for index in 0..2 {
            let png = render::png_bytes(&document, index, 1.5, false).unwrap();
            assert_eq!(&png[..8], b"\x89PNG\r\n\x1a\n");
        }
    }

    #[test]
    fn export_writes_both_pdf_variants() {
        let project = manual_core::sample::xr20_leaflet();
        let dir = std::env::temp_dir().join(format!("manual-studio-test-{}", std::process::id()));
        let digital = export_pdf_to(&project, "digital", &dir).unwrap();
        let print = export_pdf_to(&project, "print", &dir).unwrap();
        for path in [&digital, &print] {
            let bytes = std::fs::read(path).unwrap();
            assert_eq!(&bytes[..5], b"%PDF-");
        }
        assert_eq!(digital.file_name().unwrap(), "manual-digital.pdf");
        assert_eq!(print.file_name().unwrap(), "manual-print.pdf");
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn accordion_project_renders_and_exports() {
        let mut project = manual_core::sample::xr20_leaflet();
        let format = manual_core::model::Format::accordion(297.0, 210.0, 3.0, 128, 5);
        project.panels = format
            .fold
            .panels
            .iter()
            .enumerate()
            .map(|(index, panel)| manual_core::blocks::PanelContent {
                panel_id: panel.id,
                kicker: None,
                heading: Some(format!("画板 {}", index + 1)),
                blocks: Vec::new(),
                ..manual_core::blocks::PanelContent::new(panel.id)
            })
            .collect();
        project.format = format;

        let document = render::compile(&project, RenderMode::Digital).unwrap();
        assert_eq!(document.pages().len(), 2);
        for index in 0..2 {
            let png = render::png_bytes(&document, index, 2.0, false).unwrap();
            assert_eq!(&png[..8], b"\x89PNG\r\n\x1a\n");
        }

        let dir = std::env::temp_dir().join(format!("manual-acc-test-{}", std::process::id()));
        let pdf = export_pdf_to(&project, "digital", &dir).unwrap();
        let bytes = std::fs::read(pdf).unwrap();
        assert_eq!(&bytes[..5], b"%PDF-");
        std::fs::remove_dir_all(&dir).unwrap();
    }
}

#[tauri::command]
fn window_is_transparent(app: tauri::AppHandle) -> bool {
    app.config()
        .app
        .windows
        .iter()
        .find(|window| window.label == "main")
        .map(|window| window.transparent)
        .unwrap_or(false)
}

/// macOS 顶部菜单：应用菜单带自定义“关于”面板，“检查更新”先发事件给前端占位。
#[cfg(target_os = "macos")]
fn build_menu(app: &tauri::AppHandle) -> tauri::Result<tauri::menu::Menu<tauri::Wry>> {
    use tauri::menu::{AboutMetadataBuilder, MenuBuilder, MenuItemBuilder, SubmenuBuilder};

    let version = app.package_info().version.to_string();
    let icon = tauri::image::Image::from_bytes(include_bytes!("../icons/128x128@2x.png")).ok();
    let about = AboutMetadataBuilder::new()
        .name(Some("Manual Studio"))
        .version(Some(version))
        .copyright(Some("© 2026 SeerRun"))
        .credits(Some("说明书版式编辑器\n折叠预览 · 印刷级 PDF"))
        .icon(icon)
        .build();

    let check_updates = MenuItemBuilder::new("检查更新…")
        .id("check-updates")
        .build(app)?;

    let app_menu = SubmenuBuilder::new(app, "Manual Studio")
        .about_with_text("关于 Manual Studio", Some(about))
        .item(&check_updates)
        .separator()
        .services_with_text("服务")
        .separator()
        .hide_with_text("隐藏 Manual Studio")
        .hide_others_with_text("隐藏其他")
        .show_all_with_text("显示全部")
        .separator()
        .quit_with_text("退出 Manual Studio")
        .build()?;

    let edit_menu = SubmenuBuilder::new(app, "编辑")
        .undo_with_text("撤销")
        .redo_with_text("重做")
        .separator()
        .cut_with_text("剪切")
        .copy_with_text("复制")
        .paste_with_text("粘贴")
        .select_all_with_text("全选")
        .build()?;

    let window_menu = SubmenuBuilder::new(app, "窗口")
        .minimize_with_text("最小化")
        .maximize_with_text("缩放")
        .separator()
        .close_window_with_text("关闭窗口")
        .build()?;

    MenuBuilder::new(app)
        .item(&app_menu)
        .item(&edit_menu)
        .item(&window_menu)
        .build()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            tauri::async_runtime::spawn_blocking(manual_core::render::warm_up);
            #[cfg(target_os = "macos")]
            app.set_menu(build_menu(app.handle())?)?;
            Ok(())
        })
        .on_menu_event(|app, event| {
            if event.id() == "check-updates" {
                let _ = app.emit("menu:check-updates", ());
            }
        })
        .invoke_handler(tauri::generate_handler![
            load_sample,
            render_sheets,
            export_pdf,
            load_workspace,
            save_workspace,
            window_is_transparent
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
