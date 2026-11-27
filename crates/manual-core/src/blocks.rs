use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PanelContent {
    pub panel_id: u8,
    pub kicker: Option<String>,
    pub heading: Option<String>,
    pub blocks: Vec<Block>,
}

impl PanelContent {
    pub fn new(panel_id: u8) -> Self {
        Self {
            panel_id,
            kicker: None,
            heading: None,
            blocks: Vec::new(),
        }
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
