use serde::{Deserialize, Serialize};

use crate::blocks::{Asset, PanelContent, SheetBackdrop};
use crate::theme::Theme;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Project {
    pub meta: Meta,
    pub format: Format,
    pub theme: Theme,
    pub panels: Vec<PanelContent>,
    /// 说明书引用的图片副本，随项目一起保存与渲染。
    #[serde(default)]
    pub assets: Vec<Asset>,
    /// 每张纸的底纹图层（折页分外面/里面，书册按页序）。
    #[serde(default)]
    pub backgrounds: Vec<SheetBackdrop>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Meta {
    pub title: String,
    pub model: String,
    pub revision: String,
    pub date: String,
}

impl Default for Meta {
    fn default() -> Self {
        Self {
            title: "产品说明书".into(),
            model: "XR-20".into(),
            revision: "REV A".into(),
            date: "2026-11".into(),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum Side {
    Outside,
    Inside,
}

impl Side {
    pub fn label_zh(self) -> &'static str {
        match self {
            Side::Outside => "外面",
            Side::Inside => "里面",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum FoldDir {
    Mountain,
    Valley,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum PanelRole {
    FrontCover,
    BackCover,
    TuckFlap,
    InsideFront,
    InsideBack,
    InsideTuck,
    Page,
}

impl PanelRole {
    pub fn label(self) -> &'static str {
        match self {
            PanelRole::FrontCover => "正面 FRONT COVER",
            PanelRole::BackCover => "封底 BACK COVER",
            PanelRole::TuckFlap => "折入页 TUCK FLAP",
            PanelRole::InsideFront => "内页 · 前 INSIDE FRONT",
            PanelRole::InsideBack => "内页 · 中 INSIDE BACK",
            PanelRole::InsideTuck => "内页 · 折口 INSIDE TUCK",
            PanelRole::Page => "画板 PANEL",
        }
    }
}

/// 单张纸的折法。`Book` 不是折法，而是“多页装订”的占位，
/// 用它区分同一套面板模型下的书册。
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
pub enum FoldKind {
    #[default]
    CFold,
    Accordion,
    Single,
    HalfFold,
    GateFold,
    RollFold,
    ParallelFold,
    CrossFold,
    Book,
}

impl FoldKind {
    pub fn is_book(self) -> bool {
        matches!(self, FoldKind::Book)
    }
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
pub enum BindingKind {
    #[default]
    None,
    SaddleStitch,
    Perfect,
    Sewn,
    WireO,
    Coil,
    Case,
}

impl BindingKind {
    pub fn label_zh(self) -> &'static str {
        match self {
            BindingKind::None => "无装订",
            BindingKind::SaddleStitch => "骑马钉",
            BindingKind::Perfect => "无线胶装",
            BindingKind::Sewn => "锁线胶装",
            BindingKind::WireO => "铁圈装",
            BindingKind::Coil => "螺旋胶圈装",
            BindingKind::Case => "精装",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Panel {
    pub id: u8,
    pub role: PanelRole,
    pub side: Side,
    pub x_mm: f32,
    pub w_mm: f32,
    /// 十字折等多行版式使用；0 表示与整张纸同高。
    #[serde(default)]
    pub y_mm: f32,
    /// 0 表示使用成品高度。
    #[serde(default)]
    pub h_mm: f32,
    pub reading_index: u8,
}

impl Panel {
    fn strip(
        id: u8,
        role: PanelRole,
        side: Side,
        x_mm: f32,
        w_mm: f32,
        reading_index: u8,
    ) -> Self {
        Self {
            id,
            role,
            side,
            x_mm,
            w_mm,
            y_mm: 0.0,
            h_mm: 0.0,
            reading_index,
        }
    }

    fn area(
        id: u8,
        side: Side,
        x_mm: f32,
        y_mm: f32,
        w_mm: f32,
        h_mm: f32,
        reading_index: u8,
    ) -> Self {
        Self {
            id,
            role: PanelRole::Page,
            side,
            x_mm,
            w_mm,
            y_mm,
            h_mm,
            reading_index,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Hinge {
    pub x_mm: f32,
    /// 横向折线（十字折）使用。
    #[serde(default)]
    pub y_mm: f32,
    #[serde(default)]
    pub horizontal: bool,
    pub dir: FoldDir,
    pub order: u8,
}

impl Hinge {
    fn vertical(x_mm: f32, dir: FoldDir, order: u8) -> Self {
        Self {
            x_mm,
            y_mm: 0.0,
            horizontal: false,
            dir,
            order,
        }
    }

    fn horizontal(y_mm: f32, order: u8) -> Self {
        Self {
            x_mm: 0.0,
            y_mm,
            horizontal: true,
            dir: FoldDir::Valley,
            order,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FoldPattern {
    #[serde(default)]
    pub kind: FoldKind,
    pub name: String,
    pub panels: Vec<Panel>,
    pub hinges: Vec<Hinge>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum FormatKind {
    Leaflet,
    Booklet,
    Special,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Format {
    pub kind: FormatKind,
    pub trim_w_mm: f32,
    pub trim_h_mm: f32,
    pub bleed_mm: f32,
    pub paper_gsm: u16,
    /// 书册总页数；单张版式为 0。
    #[serde(default)]
    pub pages: u16,
    #[serde(default)]
    pub binding: BindingKind,
    /// 版式库里的模板 key，用于前端还原示意图。
    #[serde(default)]
    pub template: String,
    pub fold: FoldPattern,
}

impl Format {
    pub fn c_fold(trim_w_mm: f32, trim_h_mm: f32, bleed_mm: f32, paper_gsm: u16) -> Self {
        Self {
            kind: FormatKind::Leaflet,
            trim_w_mm,
            trim_h_mm,
            bleed_mm,
            paper_gsm,
            pages: 0,
            binding: BindingKind::None,
            template: "tri".into(),
            fold: FoldPattern::c_fold(trim_w_mm, paper_gsm),
        }
    }

    pub fn accordion(
        trim_w_mm: f32,
        trim_h_mm: f32,
        bleed_mm: f32,
        paper_gsm: u16,
        per_face: u16,
    ) -> Self {
        Self::sheet(
            FoldKind::Accordion,
            trim_w_mm,
            trim_h_mm,
            bleed_mm,
            paper_gsm,
            per_face,
            "z-fold",
        )
    }

    pub fn sheet(
        kind: FoldKind,
        trim_w_mm: f32,
        trim_h_mm: f32,
        bleed_mm: f32,
        paper_gsm: u16,
        per_face: u16,
        template: &str,
    ) -> Self {
        Self {
            kind: FormatKind::Leaflet,
            trim_w_mm,
            trim_h_mm,
            bleed_mm,
            paper_gsm,
            pages: 0,
            binding: BindingKind::None,
            template: template.into(),
            fold: FoldPattern::sheet(kind, trim_w_mm, trim_h_mm, paper_gsm, per_face),
        }
    }

    pub fn book(
        trim_w_mm: f32,
        trim_h_mm: f32,
        bleed_mm: f32,
        paper_gsm: u16,
        pages: u16,
        binding: BindingKind,
        template: &str,
    ) -> Self {
        let fold = FoldPattern::book(trim_w_mm, trim_h_mm, pages);
        let pages = fold.panels.len() as u16;
        Self {
            kind: if binding == BindingKind::None {
                FormatKind::Special
            } else {
                FormatKind::Booklet
            },
            trim_w_mm,
            trim_h_mm,
            bleed_mm,
            paper_gsm,
            pages,
            binding,
            template: template.into(),
            fold,
        }
    }

    pub fn of_kind(
        kind: FoldKind,
        trim_w_mm: f32,
        trim_h_mm: f32,
        bleed_mm: f32,
        paper_gsm: u16,
        per_face: u16,
        pages: u16,
        binding: BindingKind,
        template: &str,
    ) -> Self {
        if kind.is_book() {
            Self::book(trim_w_mm, trim_h_mm, bleed_mm, paper_gsm, pages, binding, template)
        } else {
            Self::sheet(kind, trim_w_mm, trim_h_mm, bleed_mm, paper_gsm, per_face, template)
        }
    }

    pub fn a4_c_fold(gsm: u16) -> Self {
        Self::c_fold(297.0, 210.0, 3.0, gsm)
    }

    pub fn panel(&self, id: u8) -> Option<&Panel> {
        self.fold.panels.iter().find(|p| p.id == id)
    }

    pub fn panels_on(&self, side: Side) -> Vec<&Panel> {
        let mut panels: Vec<&Panel> =
            self.fold.panels.iter().filter(|p| p.side == side).collect();
        panels.sort_by(|a, b| {
            a.x_mm
                .total_cmp(&b.x_mm)
                .then(a.y_mm.total_cmp(&b.y_mm))
                .then(a.id.cmp(&b.id))
        });
        panels
    }

    /// 书册页按阅读顺序排列。
    pub fn page_panels(&self) -> Vec<&Panel> {
        let mut panels: Vec<&Panel> = self.fold.panels.iter().collect();
        panels.sort_by_key(|p| p.reading_index);
        panels
    }

    pub fn hinges_on(&self, side: Side) -> Vec<(f32, FoldDir, u8)> {
        let mut hinges: Vec<(f32, FoldDir, u8)> = self
            .fold
            .hinges
            .iter()
            .filter(|h| !h.horizontal)
            .map(|h| {
                let x = match side {
                    Side::Outside => h.x_mm,
                    Side::Inside => self.trim_w_mm - h.x_mm,
                };
                (x, h.dir, h.order)
            })
            .collect();
        hinges.sort_by(|a, b| a.0.total_cmp(&b.0));
        hinges
    }

    pub fn finished_w_mm(&self) -> f32 {
        if self.fold.kind.is_book() {
            return self.trim_w_mm;
        }
        self.fold
            .panels
            .iter()
            .filter(|p| p.side == Side::Outside)
            .fold(0.0f32, |acc, p| acc.max(p.w_mm))
    }
}

impl FoldPattern {
    pub fn sheet(kind: FoldKind, trim_w: f32, trim_h: f32, gsm: u16, per_face: u16) -> Self {
        match kind {
            FoldKind::CFold => Self::c_fold(trim_w, gsm),
            FoldKind::Accordion => Self::accordion(trim_w, per_face),
            FoldKind::Single => Self::single(trim_w, trim_h),
            FoldKind::HalfFold => Self::half(trim_w),
            FoldKind::GateFold => Self::gate(trim_w, gsm),
            FoldKind::RollFold => Self::roll(trim_w, gsm),
            FoldKind::ParallelFold => Self::parallel(trim_w, per_face),
            FoldKind::CrossFold => Self::cross(trim_w, trim_h),
            FoldKind::Book => Self::book(trim_w, trim_h, 8),
        }
    }

    /// C 折（荷包折）：外侧从左到右为 折入页 | 封底 | 正面，
    /// 折入页收窄 2c，两张外侧页各加宽 c，总宽不变。
    pub fn c_fold(trim_w: f32, gsm: u16) -> Self {
        let c = compensation_mm(gsm);
        let third = trim_w / 3.0;
        let narrow = third - 2.0 * c;
        let wide = third + c;

        let panels = vec![
            Panel::strip(0, PanelRole::FrontCover, Side::Outside, narrow + wide, wide, 0),
            Panel::strip(1, PanelRole::BackCover, Side::Outside, narrow, wide, 4),
            Panel::strip(2, PanelRole::TuckFlap, Side::Outside, 0.0, narrow, 5),
            Panel::strip(3, PanelRole::InsideFront, Side::Inside, 0.0, wide, 1),
            Panel::strip(4, PanelRole::InsideBack, Side::Inside, wide, wide, 2),
            Panel::strip(5, PanelRole::InsideTuck, Side::Inside, 2.0 * wide, narrow, 3),
        ];

        let hinges = vec![
            Hinge::vertical(narrow, FoldDir::Mountain, 1),
            Hinge::vertical(narrow + wide, FoldDir::Mountain, 2),
        ];

        Self {
            kind: FoldKind::CFold,
            name: "荷包折 · 三折页".into(),
            panels,
            hinges,
        }
    }

    /// 风琴折：每面 per_face 块等宽画板，沿书脊交替山谷折，可随时增减画板。
    pub fn accordion(trim_w: f32, per_face: u16) -> Self {
        let (panels, hinges, _) = equal_strips(trim_w, per_face, true);
        Self {
            kind: FoldKind::Accordion,
            name: "风琴折 · Z 折".into(),
            panels,
            hinges,
        }
    }

    /// 平行折：同样等分，但所有折线同向。
    pub fn parallel(trim_w: f32, per_face: u16) -> Self {
        let (panels, hinges, _) = equal_strips(trim_w, per_face, false);
        Self {
            kind: FoldKind::ParallelFold,
            name: "平行折".into(),
            panels,
            hinges,
        }
    }

    pub fn single(trim_w: f32, _trim_h: f32) -> Self {
        Self {
            kind: FoldKind::Single,
            name: "单页 · 无折".into(),
            panels: vec![
                Panel::strip(0, PanelRole::FrontCover, Side::Outside, 0.0, trim_w, 0),
                Panel::strip(1, PanelRole::BackCover, Side::Inside, 0.0, trim_w, 1),
            ],
            hinges: vec![],
        }
    }

    pub fn half(trim_w: f32) -> Self {
        let half = trim_w / 2.0;
        Self {
            kind: FoldKind::HalfFold,
            name: "对折".into(),
            panels: vec![
                Panel::strip(0, PanelRole::BackCover, Side::Outside, 0.0, half, 3),
                Panel::strip(1, PanelRole::FrontCover, Side::Outside, half, half, 0),
                Panel::strip(2, PanelRole::InsideFront, Side::Inside, 0.0, half, 1),
                Panel::strip(3, PanelRole::InsideBack, Side::Inside, half, half, 2),
            ],
            hinges: vec![Hinge::vertical(half, FoldDir::Mountain, 1)],
        }
    }

    /// 关门折（观音折）：左右窄页向中间合拢，中间主版面略宽。
    pub fn gate(trim_w: f32, gsm: u16) -> Self {
        let c = compensation_mm(gsm);
        let center = trim_w / 3.0 + c;
        let wing = (trim_w - center) / 2.0;

        Self {
            kind: FoldKind::GateFold,
            name: "关门折 · 观音折".into(),
            panels: vec![
                Panel::strip(0, PanelRole::BackCover, Side::Outside, 0.0, wing, 5),
                Panel::strip(1, PanelRole::FrontCover, Side::Outside, wing, center, 0),
                Panel::strip(2, PanelRole::Page, Side::Outside, wing + center, wing, 4),
                Panel::strip(3, PanelRole::Page, Side::Inside, 0.0, wing, 1),
                Panel::strip(4, PanelRole::Page, Side::Inside, wing, center, 3),
                Panel::strip(5, PanelRole::Page, Side::Inside, wing + center, wing, 2),
            ],
            hinges: vec![
                Hinge::vertical(wing, FoldDir::Mountain, 1),
                Hinge::vertical(wing + center, FoldDir::Mountain, 2),
            ],
        }
    }

    /// 宝塔折：三层逐级收窄，同向卷叠。
    pub fn roll(trim_w: f32, gsm: u16) -> Self {
        let c = compensation_mm(gsm);
        let third = trim_w / 3.0;
        let inner = third - c;
        let middle = third;
        let outer = third + c;

        Self {
            kind: FoldKind::RollFold,
            name: "宝塔折 · Roll 折".into(),
            panels: vec![
                Panel::strip(0, PanelRole::BackCover, Side::Outside, 0.0, inner, 2),
                Panel::strip(1, PanelRole::Page, Side::Outside, inner, middle, 1),
                Panel::strip(2, PanelRole::FrontCover, Side::Outside, inner + middle, outer, 0),
                Panel::strip(3, PanelRole::Page, Side::Inside, 0.0, inner, 3),
                Panel::strip(4, PanelRole::Page, Side::Inside, inner, middle, 4),
                Panel::strip(5, PanelRole::Page, Side::Inside, inner + middle, outer, 5),
            ],
            hinges: vec![
                Hinge::vertical(inner, FoldDir::Mountain, 1),
                Hinge::vertical(inner + middle, FoldDir::Mountain, 2),
            ],
        }
    }

    /// 十字折（地图折）：先竖折再横折，每面 2×2 四块。
    pub fn cross(trim_w: f32, trim_h: f32) -> Self {
        let w = trim_w / 2.0;
        let h = trim_h / 2.0;
        let mut panels = Vec::with_capacity(8);
        for (index, (x, y)) in
            [(0.0, 0.0), (w, 0.0), (w, h), (0.0, h)].into_iter().enumerate()
        {
            panels.push(Panel::area(
                index as u8,
                Side::Outside,
                x,
                y,
                w,
                h,
                index as u8,
            ));
        }
        // 地图折合拢后正面朝上的右下角作封面，左下角作封底。
        if let Some(panel) = panels.get_mut(2) {
            panel.role = PanelRole::FrontCover;
        }
        if let Some(panel) = panels.get_mut(3) {
            panel.role = PanelRole::BackCover;
        }
        for (index, (x, y)) in
            [(0.0, 0.0), (w, 0.0), (w, h), (0.0, h)].into_iter().enumerate()
        {
            panels.push(Panel::area(
                (4 + index) as u8,
                Side::Inside,
                x,
                y,
                w,
                h,
                (4 + index) as u8,
            ));
        }

        Self {
            kind: FoldKind::CrossFold,
            name: "十字折 · 地图折".into(),
            panels,
            hinges: vec![
                Hinge::vertical(w, FoldDir::Mountain, 1),
                Hinge::horizontal(h, 2),
            ],
        }
    }

    /// 书册：每个面板就是成品一页，页数补齐到 4 的倍数。
    pub fn book(trim_w: f32, trim_h: f32, pages: u16) -> Self {
        let count = pages.clamp(4, 48);
        let count = ((count + 3) / 4) * 4;
        let panels = (0..count)
            .map(|index| Panel {
                id: index as u8,
                role: if index == 0 {
                    PanelRole::FrontCover
                } else if index + 1 == count {
                    PanelRole::BackCover
                } else {
                    PanelRole::Page
                },
                side: Side::Outside,
                x_mm: 0.0,
                w_mm: trim_w,
                y_mm: 0.0,
                h_mm: trim_h,
                reading_index: index as u8,
            })
            .collect();
        Self {
            kind: FoldKind::Book,
            name: "书册".into(),
            panels,
            hinges: vec![],
        }
    }
}

fn equal_strips(
    trim_w: f32,
    per_face: u16,
    alternating: bool,
) -> (Vec<Panel>, Vec<Hinge>, f32) {
    let k = per_face.clamp(2, 16) as usize;
    let w = trim_w / k as f32;
    let mut panels = Vec::with_capacity(k * 2);
    for i in 0..k {
        let role = if i + 1 == k {
            PanelRole::FrontCover
        } else {
            PanelRole::Page
        };
        panels.push(Panel::strip(
            i as u8,
            role,
            Side::Outside,
            i as f32 * w,
            w,
            (k - 1 - i) as u8,
        ));
    }
    for i in 0..k {
        let role = if i + 1 == k {
            PanelRole::BackCover
        } else {
            PanelRole::Page
        };
        panels.push(Panel::strip(
            (k + i) as u8,
            role,
            Side::Inside,
            i as f32 * w,
            w,
            (k + i) as u8,
        ));
    }
    let hinges = (1..k)
        .map(|i| {
            let dir = if !alternating || i % 2 == 1 {
                FoldDir::Mountain
            } else {
                FoldDir::Valley
            };
            Hinge::vertical(i as f32 * w, dir, i as u8)
        })
        .collect();
    (panels, hinges, w)
}

/// 单条折缝需要的收位量，按纸张克重估算。
pub fn compensation_mm(gsm: u16) -> f32 {
    match gsm {
        0..=100 => 0.8,
        101..=130 => 1.6,
        131..=200 => 2.4,
        _ => 3.2,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn c_fold_tiles_any_trim_width() {
        for width in [297.0, 220.0, 210.0] {
            for gsm in [90, 128, 157, 250] {
                let format = Format::c_fold(width, 148.0, 3.0, gsm);
                let outside: f32 = format
                    .panels_on(Side::Outside)
                    .iter()
                    .map(|panel| panel.w_mm)
                    .sum();
                assert!((outside - width).abs() < 0.001, "width {} gsm {}", width, gsm);
                let narrow = format
                    .fold
                    .panels
                    .iter()
                    .find(|panel| panel.role == PanelRole::TuckFlap)
                    .unwrap()
                    .w_mm;
                assert!((width / 3.0 - narrow - 2.0 * compensation_mm(gsm)).abs() < 0.001);
            }
        }
    }
}

#[cfg(test)]
mod accordion_tests {
    use super::*;

    #[test]
    fn accordion_panels_tile_and_number_in_reading_order() {
        for per_face in [2u16, 3, 4, 6] {
            let format = Format::accordion(297.0, 210.0, 3.0, 128, per_face);
            let k = per_face as usize;
            let outside: f32 = format.panels_on(Side::Outside).iter().map(|p| p.w_mm).sum();
            assert!((outside - 297.0).abs() < 0.001);
            assert_eq!(format.fold.panels.len(), k * 2);
            assert_eq!(format.fold.hinges.len(), k - 1);
            let mut reading: Vec<u8> = format.fold.panels.iter().map(|p| p.reading_index).collect();
            reading.sort();
            let expected: Vec<u8> = (0..(2 * k) as u8).collect();
            assert_eq!(reading, expected);
            let mut ids: Vec<u8> = format.fold.panels.iter().map(|p| p.id).collect();
            ids.sort();
            assert_eq!(ids, (0..(2 * k) as u8).collect::<Vec<_>>());
        }
    }

    #[test]
    fn sheet_formats_tile_the_sheet_and_number_each_face() {
        let kinds = [
            FoldKind::Single,
            FoldKind::HalfFold,
            FoldKind::CFold,
            FoldKind::Accordion,
            FoldKind::GateFold,
            FoldKind::RollFold,
            FoldKind::ParallelFold,
            FoldKind::CrossFold,
        ];
        for kind in kinds {
            let format = Format::sheet(kind, 297.0, 210.0, 3.0, 128, 4, "test");
            for side in [Side::Outside, Side::Inside] {
                let area: f32 = format
                    .panels_on(side)
                    .iter()
                    .map(|p| p.w_mm * if p.h_mm > 0.0 { p.h_mm } else { format.trim_h_mm })
                    .sum();
                assert!(
                    (area - 297.0 * 210.0).abs() < 1.0,
                    "{kind:?} {side:?} area {area}"
                );
            }
            let mut reading: Vec<u8> = format
                .fold
                .panels
                .iter()
                .map(|p| p.reading_index)
                .collect();
            reading.sort();
            assert_eq!(
                reading,
                (0..format.fold.panels.len() as u8).collect::<Vec<_>>(),
                "{kind:?}"
            );
        }
    }

    #[test]
    fn every_layout_marks_a_front_and_back_cover() {
        let kinds = [
            FoldKind::Single,
            FoldKind::HalfFold,
            FoldKind::CFold,
            FoldKind::Accordion,
            FoldKind::GateFold,
            FoldKind::RollFold,
            FoldKind::ParallelFold,
            FoldKind::CrossFold,
        ];
        for kind in kinds {
            for per_face in [2u16, 3, 4] {
                let format = Format::sheet(kind, 297.0, 210.0, 3.0, 128, per_face, "test");
                assert!(
                    format
                        .fold
                        .panels
                        .iter()
                        .any(|panel| panel.role == PanelRole::FrontCover),
                    "{kind:?} 缺少封面"
                );
                assert!(
                    format
                        .fold
                        .panels
                        .iter()
                        .any(|panel| panel.role == PanelRole::BackCover),
                    "{kind:?} 缺少封底"
                );
            }
        }
        let book = Format::book(148.0, 210.0, 3.0, 128, 9, BindingKind::SaddleStitch, "saddle");
        assert_eq!(book.fold.panels.first().unwrap().role, PanelRole::FrontCover);
        assert_eq!(book.fold.panels.last().unwrap().role, PanelRole::BackCover);
    }

    #[test]
    fn books_round_pages_to_multiple_of_four() {        let format = Format::book(
            148.0,
            210.0,
            3.0,
            128,
            9,
            BindingKind::SaddleStitch,
            "saddle",
        );
        assert_eq!(format.pages, 12);
        assert_eq!(format.fold.panels.len(), 12);
        assert_eq!(format.fold.kind, FoldKind::Book);
        assert!(format.kind == FormatKind::Booklet);
        assert!(format
            .fold
            .panels
            .iter()
            .all(|p| p.reading_index == p.id));
    }
}
