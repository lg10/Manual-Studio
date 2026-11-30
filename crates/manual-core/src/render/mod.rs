mod typst_gen;
mod world;

use std::collections::HashMap;
use std::io::Cursor;

use image::{ImageFormat, RgbaImage};
use typst_layout::PagedDocument;
use typst_render::RenderOptions;

use crate::model::Project;
use world::InMemoryWorld;

pub use typst_gen::RenderMode;

/// 页面上可点击内容元素的位置（mm，相对页面左上角），用于点击定位右侧编辑器。
#[derive(Debug, Clone, serde::Serialize)]
pub struct PanelHit {
    pub page: usize,
    pub panel_id: u8,
    /// kicker / heading / block
    pub kind: String,
    /// 块序号；眉题与标题为 -1
    pub index: i32,
    pub x_mm: f32,
    pub y_mm: f32,
    pub w_mm: f32,
    pub h_mm: f32,
}

pub fn typst_source(project: &Project, mode: RenderMode) -> String {
    typst_gen::generate(project, mode)
}

/// 提前扫描系统字体，避免第一次进入编辑器时才付出这份开销。
pub fn warm_up() {
    world::warm_fonts();
}

pub fn compile(project: &Project, mode: RenderMode) -> Result<PagedDocument, String> {
    let source = typst_source(project, mode);
    let mut files = HashMap::new();
    for asset in &project.assets {
        if let (Some(path), Some(bytes)) = (asset.path(), asset.bytes()) {
            files.insert(path.trim_start_matches('/').to_string(), typst::foundations::Bytes::new(bytes));
        }
    }
    let world = InMemoryWorld::with_files(source, files);
    let warned = typst::compile(&world);
    match warned.output {
        Ok(document) => Ok(document),
        Err(errors) => {
            let joined = errors
                .iter()
                .map(|error| error.message.to_string())
                .collect::<Vec<_>>()
                .join("\n");
            Err(format!("Typst 编译失败：\n{joined}"))
        }
    }
}

pub fn pdf_bytes(document: &PagedDocument) -> Result<Vec<u8>, String> {
    typst_pdf::pdf(document, &typst_pdf::PdfOptions::default()).map_err(|errors| {
        errors
            .iter()
            .map(|error| error.message.to_string())
            .collect::<Vec<_>>()
            .join("\n")
    })
}

pub fn png_bytes(
    document: &PagedDocument,
    page: usize,
    pixel_per_pt: f32,
    include_bleed: bool,
) -> Result<Vec<u8>, String> {
    let page = document
        .pages()
        .get(page)
        .ok_or_else(|| format!("第 {page} 页不存在"))?;

    let options = RenderOptions {
        pixel_per_pt: typst::utils::Scalar::new(pixel_per_pt as f64),
        render_bleed: include_bleed,
    };
    let pixmap = typst_render::render(page, &options);

    let buffer = RgbaImage::from_raw(pixmap.width(), pixmap.height(), pixmap.data().to_vec())
        .ok_or_else(|| "像素缓冲区尺寸不匹配".to_string())?;

    let mut bytes = Vec::new();
    image::DynamicImage::ImageRgba8(buffer)
        .write_to(&mut Cursor::new(&mut bytes), ImageFormat::Png)
        .map_err(|error| error.to_string())?;
    Ok(bytes)
}

/// 矢量版面：由浏览器按当前缩放栅格化，放大后文字仍然清晰。
pub fn svg_bytes(document: &PagedDocument, page: usize, pretty: bool) -> Result<Vec<u8>, String> {
    let page = document
        .pages()
        .get(page)
        .ok_or_else(|| format!("第 {page} 页不存在"))?;
    let options = typst_svg::SvgOptions {
        render_bleed: false,
        pretty,
    };
    Ok(typst_svg::svg(page, &options).into_bytes())
}

pub fn page_count(document: &PagedDocument) -> usize {
    document.pages().len()
}

/// 查询每个眉题 / 标题 / 内容块的排版位置，换算为页面内 mm 坐标。
///
/// 标签由 `typst_gen::panel_content` 写入，位置来自 Typst introspector；
/// 每个元素占一条整宽窄带，便于在页面上点击后定位到右侧对应字段。
pub fn panel_hits(project: &Project, document: &PagedDocument) -> Vec<PanelHit> {
    use crate::blocks::Block;
    use typst::foundations::Label;
    use typst::introspection::Introspector;

    let introspector = document.introspector();
    let book = project.format.fold.kind.is_book();
    let (inset_x, inset_y) = if book { (14.0f32, 15.0f32) } else { (12.0f32, 13.0f32) };
    let trim_h = project.format.trim_h_mm;

    let mut hits = Vec::new();
    let mut bottoms: HashMap<u8, f32> = HashMap::new();

    for pc in &project.panels {
        let Some(panel) = project
            .format
            .fold
            .panels
            .iter()
            .find(|panel| panel.id == pc.panel_id)
        else {
            continue;
        };
        let panel_h = if panel.h_mm > 0.0 {
            panel.h_mm
        } else {
            trim_h
        };
        let content_x = panel.x_mm + inset_x;
        let content_w = (panel.w_mm - 2.0 * inset_x).max(1.0);
        let content_top = panel.y_mm + inset_y;
        let content_bottom = (panel.y_mm + panel_h - inset_y).max(content_top + 1.0);
        bottoms.insert(pc.panel_id, content_bottom);

        let mut entries: Vec<(&str, i32, String)> = Vec::new();
        if pc.kicker.is_some() {
            entries.push(("kicker", -1, format!("msb-{}-k0", pc.panel_id)));
        }
        if pc.heading.is_some() {
            entries.push(("heading", -1, format!("msb-{}-h0", pc.panel_id)));
        }
        for (index, block) in pc.blocks.iter().enumerate() {
            if matches!(block, Block::Spacer { .. }) {
                continue;
            }
            entries.push(("block", index as i32, format!("msb-{}-b{index}", pc.panel_id)));
        }

        for (kind, index, name) in entries {
            let Some(label) = Label::new(typst::utils::PicoStr::intern(&name)) else {
                continue;
            };
            let Ok(content) = introspector.query_label(label) else {
                continue;
            };
            let Some(location) = content.location() else {
                continue;
            };
            let Some(paged) = introspector.position(location) else {
                continue;
            };
            // 块标签指向块顶；行内文字标签指向行底，按字号回推行顶。
            let point_y = paged.point.y.to_mm() as f32;
            let line_top = match kind {
                "kicker" => point_y - pt_to_mm(typst_gen::KICKER_SIZE_PT),
                "heading" => point_y - pt_to_mm(typst_gen::HEADING_SIZE_PT),
                _ => point_y,
            };
            let y = line_top.clamp(content_top, content_bottom);
            hits.push(PanelHit {
                page: paged.page.get() - 1,
                panel_id: pc.panel_id,
                kind: kind.into(),
                index,
                x_mm: round1(content_x),
                y_mm: round1(y),
                w_mm: round1(content_w),
                h_mm: 0.0,
            });
        }
    }

    let mut groups: HashMap<(usize, u8), Vec<usize>> = HashMap::new();
    for (position, hit) in hits.iter().enumerate() {
        groups
            .entry((hit.page, hit.panel_id))
            .or_default()
            .push(position);
    }
    for ((_, panel_id), mut members) in groups {
        members.sort_by(|a, b| {
            hits[*a]
                .y_mm
                .partial_cmp(&hits[*b].y_mm)
                .unwrap_or(std::cmp::Ordering::Equal)
        });
        let bottom = bottoms
            .get(&panel_id)
            .copied()
            .unwrap_or(project.format.trim_h_mm);
        for (slot, member) in members.iter().enumerate() {
            let start = hits[*member].y_mm;
            let end = members
                .get(slot + 1)
                .map(|next| hits[*next].y_mm)
                .unwrap_or(bottom);
            hits[*member].h_mm = round1((end - start).max(2.0));
        }
    }

    hits
}

fn round1(value: f32) -> f32 {
    (value * 10.0).round() / 10.0
}

fn pt_to_mm(pt: f32) -> f32 {
    pt * 25.4 / 72.0
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::blocks::{Align, Asset, BackdropElement, Block, SheetBackdrop};
    use crate::sample::xr20_leaflet;

    const TINY_PNG: &str = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
    const TINY_SVG: &str = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxMCIgaGVpZ2h0PSIxMCI+PHJlY3Qgd2lkdGg9IjEwIiBoZWlnaHQ9IjEwIiBmaWxsPSIjZDk0ODBmIi8+PC9zdmc+";

    #[test]
    fn assets_backdrops_and_footers_render() {
        let mut project = xr20_leaflet();
        project.assets.push(Asset {
            id: "dot-1".into(),
            name: "dot.png".into(),
            data: TINY_PNG.into(),
            project_id: None,
        });
        project.assets.push(Asset {
            id: "svg-1".into(),
            name: "logo.svg".into(),
            data: TINY_SVG.into(),
            project_id: None,
        });
        let cover = project
            .panels
            .iter_mut()
            .find(|panel| panel.panel_id == 0)
            .unwrap();
        if let Some(Block::Figure { asset_id, .. }) = cover
            .blocks
            .iter_mut()
            .find(|block| matches!(block, Block::Figure { .. }))
        {
            *asset_id = Some("dot-1".into());
        }
        cover.footer = Some("XR-20 · 使用前请阅读".into());
        cover.footer_align = Align::Center;
        project.backgrounds.push(SheetBackdrop {
            sheet: 0,
            elements: vec![
                BackdropElement::Image {
                    asset_id: "svg-1".into(),
                    x_mm: 0.0,
                    y_mm: 0.0,
                    w_mm: 40.0,
                    h_mm: 20.0,
                    opacity: 0.5,
                    rotate_deg: 12.0,
                },
                BackdropElement::Text {
                    text: "底纹".into(),
                    x_mm: 20.0,
                    y_mm: 30.0,
                    w_mm: 50.0,
                    size_pt: 10.0,
                    color: "#2f4858".into(),
                    align: Align::Center,
                    opacity: 0.8,
                    weight: 700,
                    line_height: 1.6,
                    rotate_deg: -6.0,
                },
            ],
        });

        let digital = compile(&project, RenderMode::Digital).unwrap();
        assert_eq!(page_count(&digital), 2);
        let digital_src = typst_source(&project, RenderMode::Digital);
        assert!(digital_src.contains("工作温度"), "数字版应包含正文");
        assert!(digital_src.contains("/assets/svg-1.svg"), "SVG 资源应写入排版");
        assert!(
            digital_src.contains("block(width: 297.00mm, height: 210.00mm, clip: true)"),
            "底纹应按整张纸裁剪输出"
        );
        assert!(digital_src.contains("rgb(\"#2f4858cc\")"), "底纹文字应带透明度");
        assert!(
            digital_src.contains("rotate(12.0deg, origin: center, image("),
            "底纹图片应支持倾斜"
        );
        assert!(
            digital_src.contains("rotate(-6.0deg, origin: center, block(width: 50.00mm,"),
            "底纹文字应支持倾斜"
        );
        assert!(digital_src.contains("weight: 700"), "底纹文字应输出字重");
        assert!(
            digital_src.contains("#set par(leading: 6.00pt)"),
            "底纹文字行距应换算成 Typst leading"
        );
        let backdrop = compile(&project, RenderMode::Backdrop).unwrap();
        assert_eq!(page_count(&backdrop), 2);
        let backdrop_src = typst_source(&project, RenderMode::Backdrop);
        assert!(!backdrop_src.contains("工作温度"), "底纹模式应隐藏正文");
        assert!(!backdrop_src.contains("底纹"), "底纹元素由画布覆盖层绘制，样张不重复输出");
        let hits = panel_hits(&project, &digital);
        assert!(hits.iter().any(|hit| hit.kind == "heading"));
    }

    #[test]
    fn panel_hits_stay_inside_pages() {
        let project = xr20_leaflet();
        let document = compile(&project, RenderMode::Digital).unwrap();
        let hits = panel_hits(&project, &document);
        assert!(!hits.is_empty(), "样张应有可点击元素");

        for hit in &hits {
            assert!(hit.page < 2, "折页只有两页: {:?}", hit);
            assert!(hit.x_mm >= 0.0 && hit.y_mm >= 0.0);
            assert!(hit.w_mm > 0.0 && hit.h_mm >= 2.0);
            assert!(hit.x_mm + hit.w_mm <= project.format.trim_w_mm + 0.5);
            assert!(hit.y_mm + hit.h_mm <= project.format.trim_h_mm + 0.5);
        }

        let heading = hits
            .iter()
            .find(|hit| hit.kind == "heading")
            .expect("样张应至少有一个标题");
        assert!(heading.y_mm > 0.0, "标题应落在页面内部: {:?}", heading);

        // 行内标题标签指向行底，命中带顶应回推一个字高以上。
        let block_below = hits
            .iter()
            .find(|hit| hit.kind == "block" && hit.panel_id == heading.panel_id)
            .expect("标题下方应有内容块");
        assert!(
            block_below.y_mm - heading.y_mm > 4.0,
            "标题命中带应覆盖标题本身: {:?} / {:?}",
            heading,
            block_below
        );
    }
}
