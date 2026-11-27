mod typst_gen;
mod world;

use std::io::Cursor;

use image::{ImageFormat, RgbaImage};
use typst_layout::PagedDocument;
use typst_render::RenderOptions;

use crate::model::Project;
use world::InMemoryWorld;

pub use typst_gen::RenderMode;

pub fn typst_source(project: &Project, mode: RenderMode) -> String {
    typst_gen::generate(project, mode)
}

/// 提前扫描系统字体，避免第一次进入编辑器时才付出这份开销。
pub fn warm_up() {
    world::warm_fonts();
}

pub fn compile(project: &Project, mode: RenderMode) -> Result<PagedDocument, String> {
    let source = typst_source(project, mode);
    let world = InMemoryWorld::new(source);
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

pub fn page_count(document: &PagedDocument) -> usize {
    document.pages().len()
}
