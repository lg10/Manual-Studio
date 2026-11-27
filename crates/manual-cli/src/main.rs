use std::error::Error;
use std::path::PathBuf;

use manual_core::render::{self, RenderMode};
use manual_core::sample;

fn main() -> Result<(), Box<dyn Error>> {
    let dir = std::env::args()
        .nth(1)
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("out"));
    std::fs::create_dir_all(&dir)?;

    let project = sample::xr20_leaflet();

    let preview = render::compile(&project, RenderMode::Preview)?;
    for index in 0..render::page_count(&preview) {
        let png = render::png_bytes(&preview, index, 2.0, true)?;
        let path = dir.join(format!("preview-{}.png", index + 1));
        std::fs::write(&path, png)?;
        println!("{}", path.display());
    }

    let digital = render::compile(&project, RenderMode::Digital)?;
    for (index, name) in ["sheet-outside.png", "sheet-inside.png"].iter().enumerate() {
        let png = render::png_bytes(&digital, index, 2.0, false)?;
        let path = dir.join(name);
        std::fs::write(&path, png)?;
        println!("{}", path.display());
    }
    let path = dir.join("xr20-digital.pdf");
    std::fs::write(&path, render::pdf_bytes(&digital)?)?;
    println!("{}", path.display());

    let print = render::compile(&project, RenderMode::Print)?;
    for index in 0..render::page_count(&print) {
        let png = render::png_bytes(&print, index, 2.0, true)?;
        let path = dir.join(format!("print-{}.png", index + 1));
        std::fs::write(&path, png)?;
        println!("{}", path.display());
    }
    let path = dir.join("xr20-print.pdf");
    std::fs::write(&path, render::pdf_bytes(&print)?)?;
    println!("{}", path.display());

    let path = dir.join("xr20-preview.typ");
    std::fs::write(&path, render::typst_source(&project, RenderMode::Preview))?;
    println!("{}", path.display());

    let path = dir.join("xr20.json");
    std::fs::write(&path, serde_json::to_vec_pretty(&project)?)?;
    println!("{}", path.display());

    Ok(())
}
