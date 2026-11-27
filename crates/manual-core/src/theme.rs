use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Theme {
    pub ink: String,
    pub muted: String,
    pub accent: String,
    pub rule: String,
    pub paper: String,
    pub tint: String,
    pub info: String,
    pub caution: String,
    pub warning: String,
    pub font_stack: Vec<String>,
}

impl Default for Theme {
    fn default() -> Self {
        Self {
            ink: "#16181D".into(),
            muted: "#6E6A63".into(),
            accent: "#D9480F".into(),
            rule: "#DCD8D0".into(),
            paper: "#FFFFFF".into(),
            tint: "#F4F1EA".into(),
            info: "#1C64D9".into(),
            caution: "#C2410C".into(),
            warning: "#B3121C".into(),
            font_stack: vec![
                "Helvetica Neue".into(),
                "PingFang SC".into(),
                "Libertinus Serif".into(),
            ],
        }
    }
}
