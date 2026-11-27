use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Align {
    #[default]
    Left,
    Center,
    Right,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PanelContent {
    pub panel_id: u8,
    pub kicker: Option<String>,
    pub heading: Option<String>,
    #[serde(default)]
    pub header_align: Align,
    #[serde(default)]
    pub footer: Option<String>,
    #[serde(default)]
    pub footer_align: Align,
    pub blocks: Vec<Block>,
}

impl PanelContent {
    pub fn new(panel_id: u8) -> Self {
        Self {
            panel_id,
            kicker: None,
            heading: None,
            header_align: Align::Left,
            footer: None,
            footer_align: Align::Left,
            blocks: Vec::new(),
        }
    }
}

/// 底纹元素：坐标相对版面左上角（mm），渲染时换算到内容区内边距。
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum BackdropElement {
    Image {
        asset_id: String,
        x_mm: f32,
        y_mm: f32,
        w_mm: f32,
        h_mm: f32,
    },
    Text {
        text: String,
        x_mm: f32,
        y_mm: f32,
        w_mm: f32,
        size_pt: f32,
        color: String,
        #[serde(default)]
        align: Align,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PanelBackdrop {
    pub panel_id: u8,
    #[serde(default)]
    pub elements: Vec<BackdropElement>,
}

/// 资源库图片，`data` 为 data URL；`project_id` 记录上传时所属说明书。
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Asset {
    pub id: String,
    #[serde(default)]
    pub name: String,
    pub data: String,
    #[serde(default)]
    pub project_id: Option<String>,
}

impl Asset {
    /// 图片在 Typst 虚拟文件系统里的路径，扩展名取自 data URL 的 MIME。
    pub fn path(&self) -> Option<String> {
        let mime = self.data.strip_prefix("data:")?.split(';').next()?;
        let ext = match mime {
            "image/png" => "png",
            "image/jpeg" | "image/jpg" => "jpg",
            "image/webp" => "webp",
            _ => return None,
        };
        let safe: String = self
            .id
            .chars()
            .filter(|c| c.is_ascii_alphanumeric() || *c == '-')
            .collect();
        Some(format!("/assets/{safe}.{ext}"))
    }

    pub fn bytes(&self) -> Option<Vec<u8>> {
        use base64::Engine;
        let encoded = self.data.split_once(',')?.1;
        base64::engine::general_purpose::STANDARD.decode(encoded).ok()
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Block {
    Paragraph {
        text: String,
    },
    Steps {
        title: Option<String>,
        items: Vec<Step>,
    },
    Callout {
        level: CalloutLevel,
        title: Option<String>,
        body: String,
    },
    SpecTable {
        title: Option<String>,
        headers: Option<[String; 2]>,
        rows: Vec<SpecRow>,
    },
    Figure {
        label: String,
        caption: String,
        height_mm: f32,
        #[serde(default)]
        asset_id: Option<String>,
    },
    Legend {
        title: Option<String>,
        items: Vec<LegendItem>,
    },
    Spacer {
        mm: f32,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Step {
    pub title: String,
    pub body: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SpecRow {
    pub key: String,
    pub value: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LegendItem {
    pub mark: String,
    pub label: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CalloutLevel {
    Info,
    Caution,
    Warning,
}

impl CalloutLevel {
    pub fn default_title(self) -> &'static str {
        match self {
            CalloutLevel::Info => "提示",
            CalloutLevel::Caution => "注意",
            CalloutLevel::Warning => "警告",
        }
    }

    pub fn mark(self) -> &'static str {
        match self {
            CalloutLevel::Info => "i",
            CalloutLevel::Caution => "!",
            CalloutLevel::Warning => "▲",
        }
    }
}
