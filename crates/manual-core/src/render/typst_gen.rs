use crate::blocks::{Align, BackdropElement, Block, CalloutLevel, PanelContent};
use crate::model::{Format, Panel, Project, Side};
use crate::theme::Theme;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RenderMode {
    Preview,
    Digital,
    Print,
    /// 底纹模式：只输出纸张与底纹图层，隐藏正文、折线与标注。
    Backdrop,
}

pub(crate) const KICKER_SIZE_PT: f32 = 6.4;
pub(crate) const HEADING_SIZE_PT: f32 = 15.0;

pub fn generate(project: &Project, mode: RenderMode) -> String {
    let mut out = String::new();
    out.push_str(&prelude(project));
    if project.format.fold.kind.is_book() {
        let pages = project.format.page_panels();
        let total = pages.len();
        for (index, panel) in pages.into_iter().enumerate() {
            if index > 0 {
                out.push_str("\n#pagebreak(weak: true)\n");
            }
            render_page(project, panel, index, total, mode, &mut out);
        }
    } else {
        for (index, side) in [Side::Outside, Side::Inside].iter().enumerate() {
            if index > 0 {
                out.push_str("\n#pagebreak(weak: true)\n");
            }
            render_side(project, *side, mode, &mut out);
        }
    }
    out
}

/// 书册的一页：整页铺满成品尺寸，边距比折页画板略宽。
fn render_page(
    p: &Project,
    panel: &Panel,
    index: usize,
    total: usize,
    mode: RenderMode,
    out: &mut String,
) {
    let f = &p.format;
    let t = &p.theme;
    let stroke = if mode == RenderMode::Preview {
        format!(
            "(paint: {}, thickness: 0.35pt, dash: \"densely-dashed\")",
            color(&t.rule)
        )
    } else {
        "none".to_string()
    };

    out.push_str(&format!("\n// ===== 第 {} 页 / 共 {} 页 =====\n", index + 1, total));
    out.push_str(&format!(
        "#place(dx: {dx}, dy: {dy}, rect(width: {w}, height: {h}, fill: {fill}))\n",
        dx = mm(-f.bleed_mm),
        dy = mm(-f.bleed_mm),
        w = mm(f.trim_w_mm + 2.0 * f.bleed_mm),
        h = mm(f.trim_h_mm + 2.0 * f.bleed_mm),
        fill = color(&t.paper)
    ));
    out.push_str(&format!(
        "#place(dx: 0mm, dy: 0mm, block(width: {w}, height: {h}, fill: {fill}, inset: (x: 14mm, y: 15mm), stroke: {stroke})[\n",
        w = mm(f.trim_w_mm),
        h = mm(f.trim_h_mm),
        fill = color(&t.paper),
    ));
    backdrop_typst(p, panel.id, 14.0, 15.0, out);
    if mode != RenderMode::Backdrop {
        if let Some(pc) = p.panels.iter().find(|pc| pc.panel_id == panel.id) {
            out.push_str(&panel_content(pc, t, p));
        }
    }
    out.push_str("\n])\n");

    if mode == RenderMode::Preview {
        out.push_str(&format!(
            "#place(dx: {x}, dy: {y}, text(size: 5.5pt, fill: {c}, {label}))\n",
            x = mm(f.trim_w_mm - 30.0),
            y = mm(f.trim_h_mm - 8.0),
            c = color(&t.muted),
            label = lit(&format!("P. {} / {}", index + 1, total))
        ));
    }
    if mode == RenderMode::Print {
        print_marks(f, out);
    }
}

fn prelude(p: &Project) -> String {
    let f = &p.format;
    let t = &p.theme;
    let fonts = t
        .font_stack
        .iter()
        .map(|f| lit(f))
        .collect::<Vec<_>>()
        .join(", ");
    format!(
        "#set document(title: {title})\n\
         #set page(width: {w}, height: {h}, margin: 0mm, bleed: {bleed}, fill: {paper})\n\
         #set text(font: ({fonts}), size: 8pt, fill: {ink}, lang: \"zh\")\n\
         #set par(leading: 0.6em, justify: false)\n\
         #set list(indent: 0pt, body-indent: 3mm)\n\
         #set enum(indent: 0pt, body-indent: 3mm)\n",
        title = lit(&p.meta.title),
        w = mm(f.trim_w_mm),
        h = mm(f.trim_h_mm),
        bleed = mm(f.bleed_mm),
        paper = color(&t.paper),
        ink = color(&t.ink),
    )
}

fn render_side(p: &Project, side: Side, mode: RenderMode, out: &mut String) {
    let f = &p.format;
    let t = &p.theme;

    out.push_str(&format!("\n// ===== {} =====\n", side.label_zh()));
    out.push_str(&format!(
        "#place(dx: {dx}, dy: {dy}, rect(width: {w}, height: {h}, fill: {fill}))\n",
        dx = mm(-f.bleed_mm),
        dy = mm(-f.bleed_mm),
        w = mm(f.trim_w_mm + 2.0 * f.bleed_mm),
        h = mm(f.trim_h_mm + 2.0 * f.bleed_mm),
        fill = color(&t.paper)
    ));

    for panel in f.panels_on(side) {
        let content = p.panels.iter().find(|pc| pc.panel_id == panel.id);
        let stroke = if mode == RenderMode::Preview {
            format!(
                "(paint: {}, thickness: 0.35pt, dash: \"densely-dashed\")",
                color(&t.rule)
            )
        } else {
            "none".to_string()
        };
        let panel_h = if panel.h_mm > 0.0 {
            panel.h_mm
        } else {
            f.trim_h_mm
        };
        out.push_str(&format!(
            "#place(dx: {x}, dy: {y}, block(width: {w}, height: {h}, fill: {fill}, inset: (x: 12mm, y: 13mm), stroke: {stroke})[\n",
            x = mm(panel.x_mm),
            y = mm(panel.y_mm),
            w = mm(panel.w_mm),
            h = mm(panel_h),
            fill = color(&t.paper),
        ));
        backdrop_typst(p, panel.id, 12.0, 13.0, out);
        if mode != RenderMode::Backdrop {
            if let Some(pc) = content {
                out.push_str(&panel_content(pc, t, p));
            }
        }
        out.push_str("\n])\n");
    }

    if mode == RenderMode::Preview {
        for (x, _, _) in f.hinges_on(side) {
            out.push_str(&format!(
                "#place(dx: {x}, dy: 0mm, line(length: {h}, angle: 90deg, stroke: (paint: {c}, thickness: 0.5pt, dash: \"densely-dashed\")))\n",
                x = mm(x),
                h = mm(f.trim_h_mm),
                c = color("#E2B79F")
            ));
        }
        for hinge in f.fold.hinges.iter().filter(|hinge| hinge.horizontal) {
            out.push_str(&format!(
                "#place(dx: 0mm, dy: {y}, line(length: {w}, stroke: (paint: {c}, thickness: 0.5pt, dash: \"densely-dashed\")))\n",
                y = mm(hinge.y_mm),
                w = mm(f.trim_w_mm),
                c = color("#E2B79F")
            ));
        }
        for panel in f.panels_on(side) {
            let panel_h = if panel.h_mm > 0.0 {
                panel.h_mm
            } else {
                f.trim_h_mm
            };
            out.push_str(&format!(
                "#place(dx: {x}, dy: {y}, text(size: 5.5pt, fill: {c}, {label}))\n",
                x = mm(panel.x_mm + 2.0),
                y = mm(panel.y_mm + panel_h - 5.0),
                c = color(&t.muted),
                label = lit(panel.role.label())
            ));
        }
    }

    if mode == RenderMode::Print {
        print_marks(f, out);
    }
}

fn panel_content(pc: &PanelContent, t: &Theme, p: &Project) -> String {
    let mut s = String::new();
    if let Some(k) = &pc.kicker {
        s.push_str(&format!(
            "#align({a})[#text(size: {size}pt, fill: {c}, {k}) <{label}>]\n#v(2.2mm)\n",
            a = align_kw(pc.header_align),
            size = KICKER_SIZE_PT,
            c = color(&t.muted),
            k = lit(k),
            label = hit_label(pc.panel_id, "k", 0),
        ));
    }
    if let Some(h) = &pc.heading {
        s.push_str(&format!(
            "#align({a})[#text(size: {size}pt, weight: \"bold\", {h}) <{label}>]\n#v(3mm)\n",
            a = align_kw(pc.header_align),
            size = HEADING_SIZE_PT,
            h = lit(h),
            label = hit_label(pc.panel_id, "h", 0),
        ));
    }
    for (index, block) in pc.blocks.iter().enumerate() {
        s.push_str(&block_typst(block, t, p));
        if !matches!(block, Block::Spacer { .. }) {
            s.push_str(&format!(" <{}>", hit_label(pc.panel_id, "b", index)));
        }
        s.push('\n');
    }
    if let Some(footer) = pc.footer.as_deref().map(str::trim).filter(|f| !f.is_empty()) {
        s.push_str(&format!(
            "#place(bottom + {a}, dy: -0.5mm, text(size: 6.4pt, fill: {c}, {f}))\n",
            a = align_kw(pc.footer_align),
            c = color(&t.muted),
            f = lit(footer),
        ));
    }
    s
}

fn align_kw(align: Align) -> &'static str {
    match align {
        Align::Left => "left",
        Align::Center => "center",
        Align::Right => "right",
    }
}

/// 底纹图层：坐标相对版面左上角，渲染时换算到内容区内边距。
fn backdrop_typst(p: &Project, panel_id: u8, inset_x: f32, inset_y: f32, out: &mut String) {
    let Some(backdrop) = p
        .backgrounds
        .iter()
        .find(|backdrop| backdrop.panel_id == panel_id)
    else {
        return;
    };
    for element in &backdrop.elements {
        match element {
            BackdropElement::Image {
                asset_id,
                x_mm,
                y_mm,
                w_mm,
                h_mm,
            } => {
                let Some(path) = p
                    .assets
                    .iter()
                    .find(|asset| &asset.id == asset_id)
                    .and_then(|asset| asset.path())
                else {
                    continue;
                };
                out.push_str(&format!(
                    "#place(dx: {x}, dy: {y}, image({src}, width: {w}, height: {h}, fit: \"cover\"))\n",
                    x = mm(*x_mm - inset_x),
                    y = mm(*y_mm - inset_y),
                    src = lit(&path),
                    w = mm(*w_mm),
                    h = mm(*h_mm),
                ));
            }
            BackdropElement::Text {
                text,
                x_mm,
                y_mm,
                w_mm,
                size_pt,
                color: fill,
                align,
            } => {
                out.push_str(&format!(
                    "#place(dx: {x}, dy: {y}, block(width: {w}, [#align({a})[#text(size: {size}pt, fill: {c}, {text})]]))\n",
                    x = mm(*x_mm - inset_x),
                    y = mm(*y_mm - inset_y),
                    w = mm(*w_mm),
                    a = align_kw(*align),
                    size = size_pt,
                    c = safe_color(fill),
                    text = lit(text),
                ));
            }
        }
    }
}

fn safe_color(raw: &str) -> String {
    let valid = raw.len() == 7
        && raw.starts_with('#')
        && raw[1..].chars().all(|c| c.is_ascii_hexdigit());
    color(if valid { raw } else { "#4b4b4b" })
}

fn hit_label(panel_id: u8, part: &str, index: usize) -> String {
    format!("msb-{panel_id}-{part}{index}")
}

fn block_typst(block: &Block, t: &Theme, p: &Project) -> String {
    match block {
        Block::Paragraph { text } => format!(
            "#block(above: 0mm, below: 2.4mm)[#text(size: 7.9pt, {text})]",
            text = lit(text)
        ),
        Block::Steps { title, items } => {
            let mut s = String::from("#block(width: 100%, above: 1mm, below: 3mm)[\n");
            if let Some(title) = title {
                s.push_str(&format!(
                    "#text(size: 8.6pt, weight: \"bold\", {title})\n#v(2.4mm)\n",
                    title = lit(title)
                ));
            }
            s.push_str(
                "#grid(columns: (6.2mm, 1fr), column-gutter: 3mm, row-gutter: 3.4mm,\n",
            );
            for (i, step) in items.iter().enumerate() {
                s.push_str(&format!(
                    "block(width: 6.2mm, height: 6.2mm, radius: 50%, fill: {accent})[#align(center + horizon, text(size: 6.8pt, weight: \"bold\", fill: white, \"{n}\"))],\n\
                     [#text(size: 8.2pt, weight: \"bold\", {title}) \\ #text(size: 7.3pt, {body})],\n",
                    accent = color(&t.accent),
                    n = i + 1,
                    title = lit(&step.title),
                    body = lit(&step.body)
                ));
            }
            s.push_str(")\n]");
            s
        }
        Block::Callout {
            level,
            title,
            body,
        } => {
            let (accent, fill, mark) = match level {
                CalloutLevel::Info => (&t.info, Some("#EEF3FC"), "i"),
                CalloutLevel::Caution => (&t.caution, Some("#FDF0E7"), "!"),
                CalloutLevel::Warning => (&t.warning, Some("#FBEAEA"), "▲"),
            };
            let title = title.clone().unwrap_or_else(|| level.default_title().into());
            format!(
                "#block(width: 100%, inset: (x: 3.4mm, y: 2.8mm), radius: 1.2mm, fill: {fill}, stroke: (left: 1.8pt + {accent}), above: 2mm, below: 2.4mm)[#text(size: 6.6pt, weight: \"bold\", fill: {accent}, {title}) #v(1.2mm) #text(size: 7.4pt, {body})]",
                fill = color(fill.unwrap_or(t.tint.as_str())),
                accent = color(accent),
                title = lit(&format!("{mark}  {title}")),
                body = lit(body)
            )
        }
        Block::SpecTable {
            title,
            headers,
            rows,
        } => {
            let mut s = String::from("#block(width: 100%, above: 2mm, below: 2.4mm)[\n");
            if let Some(title) = title {
                s.push_str(&format!(
                    "#text(size: 8.6pt, weight: \"bold\", {title})\n#v(2mm)\n",
                    title = lit(title)
                ));
            }
            let [head_a, head_b] =
                headers.clone().unwrap_or_else(|| ["参数".into(), "数值".into()]);
            s.push_str(&format!(
                "#table(columns: (1fr, 1.35fr), inset: (x: 0pt, y: 1.5mm), stroke: none,\n\
                 table.header([#text(size: 6.6pt, weight: \"bold\", fill: {muted}, {a})], [#text(size: 6.6pt, weight: \"bold\", fill: {muted}, {b})]),\n\
                 table.hline(stroke: 0.6pt + {rule}),\n",
                muted = color(&t.muted),
                rule = color(&t.rule),
                a = lit(&head_a),
                b = lit(&head_b)
            ));
            for row in rows {
                s.push_str(&format!(
                    "[#text(size: 7.2pt, {key})], [#text(size: 7.2pt, {value})],\n",
                    key = lit(&row.key),
                    value = lit(&row.value)
                ));
            }
            s.push_str(")\n]");
            s
        }
        Block::Figure {
            label,
            caption,
            height_mm,
            asset_id,
        } => {
            let source = asset_id
                .as_ref()
                .and_then(|id| p.assets.iter().find(|asset| &asset.id == id))
                .and_then(|asset| asset.path());
            if let Some(path) = source {
                let caption = if caption.trim().is_empty() {
                    String::new()
                } else {
                    format!(
                        "#v(0.8mm)\n#text(size: 6.4pt, fill: {muted}, {caption})\n",
                        muted = color(&t.muted),
                        caption = lit(caption)
                    )
                };
                return format!(
                    "#block(width: 100%, above: 2.2mm, below: 2mm)[\n#image({src}, width: 100%, height: {h}, fit: \"cover\")\n{caption}]",
                    src = lit(&path),
                    h = mm(*height_mm),
                    caption = caption
                );
            }
            format!(
                "#block(width: 100%, height: {h}, fill: {tint}, radius: 1.4mm, stroke: (paint: {rule}, thickness: 0.5pt, dash: \"dashed\"), above: 2.2mm, below: 2mm, align(center + horizon, [#text(size: 7.2pt, weight: \"bold\", fill: {muted}, {label}) \\ #v(1.5mm) #text(size: 6.4pt, fill: {muted}, {caption})]))",
                h = mm(*height_mm),
                tint = color(&t.tint),
                rule = color(&t.rule),
                muted = color(&t.muted),
                label = lit(label),
                caption = lit(caption)
            )
        }
        Block::Legend { title, items } => {
            let mut s = String::from("#block(width: 100%, above: 2mm, below: 2.4mm)[\n");
            if let Some(title) = title {
                s.push_str(&format!(
                    "#text(size: 8.6pt, weight: \"bold\", {title})\n#v(2mm)\n",
                    title = lit(title)
                ));
            }
            s.push_str("#grid(columns: (1fr, 1fr), column-gutter: 4mm, row-gutter: 2.6mm,\n");
            for item in items {
                s.push_str(&format!(
                    "[#grid(columns: (4.4mm, 1fr), column-gutter: 1.8mm, align: (center + horizon, left + horizon), [#text(size: 7.4pt, weight: \"bold\", fill: {accent}, {mark})], [#text(size: 7.4pt, {label})])],\n",
                    accent = color(&t.accent),
                    mark = lit(&item.mark),
                    label = lit(&item.label)
                ));
            }
            s.push_str(")\n]");
            s
        }
        Block::Spacer { mm: height } => format!("#v({})", mm(*height)),
    }
}

fn print_marks(f: &Format, out: &mut String) {
    let b = f.bleed_mm;
    let len = (b - 1.0).max(1.0);
    let w = f.trim_w_mm;
    let h = f.trim_h_mm;
    let stroke = format!("0.3pt + {}", color("#000000"));
    let start = -b + 0.5;

    let mut mark = |dx: f32, dy: f32, vertical: bool| {
        out.push_str(&format!(
            "#place(dx: {dx}, dy: {dy}, line(length: {len}, {angle}stroke: {stroke}))\n",
            dx = mm(dx),
            dy = mm(dy),
            len = mm(len),
            angle = if vertical { "angle: 90deg, " } else { "" },
        ));
    };

    mark(start, 0.0, false);
    mark(w + 0.5, 0.0, false);
    mark(start, h, false);
    mark(w + 0.5, h, false);
    mark(0.0, start, true);
    mark(w, start, true);
    mark(0.0, h + 0.5, true);
    mark(w, h + 0.5, true);

    for hinge in f.fold.hinges.iter().filter(|hinge| !hinge.horizontal) {
        mark(hinge.x_mm, start, true);
        mark(hinge.x_mm, h + 0.5, true);
    }
}

fn mm(v: f32) -> String {
    format!("{v:.2}mm")
}

fn color(hex: &str) -> String {
    format!("rgb({})", lit(hex))
}

fn lit(s: &str) -> String {
    let escaped = s
        .replace('\\', "\\\\")
        .replace('"', "\\\"")
        .replace('\n', "\\n")
        .replace('\r', "");
    format!("\"{escaped}\"")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn string_literal_is_escaped() {
        assert_eq!(lit("a \"b\" \\ c"), "\"a \\\"b\\\" \\\\ c\"");
    }

    #[test]
    fn panels_tile_the_sheet() {
        let f = Format::a4_c_fold(100);
        let outside: f32 = f.panels_on(Side::Outside).iter().map(|p| p.w_mm).sum();
        let inside: f32 = f.panels_on(Side::Inside).iter().map(|p| p.w_mm).sum();
        assert!((outside - f.trim_w_mm).abs() < 0.01);
        assert!((inside - f.trim_w_mm).abs() < 0.01);
    }
}
