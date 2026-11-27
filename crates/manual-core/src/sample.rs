use crate::blocks::{Block, CalloutLevel, LegendItem, PanelContent, SpecRow, Step};
use crate::model::{Format, Meta, Project};
use crate::theme::Theme;

pub fn xr20_leaflet() -> Project {
    Project {
        meta: Meta {
            title: "XR-20 便携电动打气泵 · 使用说明书".into(),
            model: "XR-20".into(),
            revision: "REV B".into(),
            date: "2026-11".into(),
        },
        format: Format::a4_c_fold(128),
        theme: Theme::default(),
        assets: Vec::new(),
        backgrounds: Vec::new(),
        panels: vec![
            front_cover(),
            back_cover(),
            tuck_flap(),
            inside_front(),
            inside_back(),
            inside_tuck(),
        ],
    }
}

fn front_cover() -> PanelContent {
    let mut pc = PanelContent::new(0);
    pc.kicker = Some("XR-20 · QUICK START".into());
    pc.heading = Some("便携电动打气泵".into());
    pc.blocks = vec![
        Block::Paragraph {
            text: "45 秒补满一条 215/60 R16 轮胎。首次使用前，请完整阅读本说明书并妥善保管。"
                .into(),
        },
        Block::Figure {
            label: "FIG. 1".into(),
            caption: "整机外观与主按键".into(),
            height_mm: 62.0,
            asset_id: None,
        },
        Block::Spacer { mm: 2.0 },
        Block::Callout {
            level: CalloutLevel::Info,
            title: Some("首次使用".into()),
            body: "先使用 Type-C 线充电约 2 小时，指示灯转绿后即可使用。".into(),
        },
        Block::Spacer { mm: 1.0 },
        Block::Paragraph {
            text: "适用：轿车 / 摩托车 / 自行车 / 球类。".into(),
        },
    ];
    pc
}

fn back_cover() -> PanelContent {
    let mut pc = PanelContent::new(1);
    pc.kicker = Some("BACK · SUPPORT".into());
    pc.heading = Some("参数与支持".into());
    pc.blocks = vec![
        Block::SpecTable {
            title: Some("技术参数".into()),
            headers: None,
            rows: vec![
                row("型号", "XR-20"),
                row("额定输入", "5V ⎓ 2A"),
                row("最大气压", "150 PSI / 10.3 BAR"),
                row("电池容量", "4000 mAh"),
                row("气嘴接口", "Schrader / Presta"),
                row("净重", "480 g"),
                row("工作温度", "-10 – 45 °C"),
                row("制造商", "SeerRun Industrial"),
                row("执行标准", "GB 4706.1"),
                row("产地", "中国 · 宁波"),
            ],
        },
        Block::Legend {
            title: Some("图标说明".into()),
            items: vec![
                LegendItem {
                    mark: "▲".into(),
                    label: "警告：可能造成人身伤害".into(),
                },
                LegendItem {
                    mark: "!".into(),
                    label: "注意：可能损坏设备".into(),
                },
                LegendItem {
                    mark: "i".into(),
                    label: "提示：使用建议".into(),
                },
                LegendItem {
                    mark: "✓".into(),
                    label: "已完成 / 合格".into(),
                },
            ],
        },
        Block::Paragraph {
            text: "保修 12 个月。需要帮助时，请提供机身序列号与购买凭证。".into(),
        },
    ];
    pc
}

fn tuck_flap() -> PanelContent {
    let mut pc = PanelContent::new(2);
    pc.kicker = Some("WARRANTY".into());
    pc.heading = Some("保修卡".into());
    pc.blocks = vec![
        Block::Paragraph {
            text: "本产品自购买之日起享 12 个月有限保修，覆盖非人为的制造缺陷。".into(),
        },
        Block::Callout {
            level: CalloutLevel::Caution,
            title: Some("请保留凭证".into()),
            body: "保修时需出示购买凭证，序列号须清晰可辨。".into(),
        },
        Block::Spacer { mm: 3.0 },
        Block::Paragraph {
            text: "机身序列号 SN".into(),
        },
        Block::Spacer { mm: 2.0 },
        Block::Paragraph {
            text: "＿＿＿＿＿＿＿＿＿＿＿＿".into(),
        },
        Block::Spacer { mm: 4.0 },
        Block::Paragraph {
            text: "购买日期".into(),
        },
        Block::Spacer { mm: 2.0 },
        Block::Paragraph {
            text: "＿＿＿＿＿＿＿＿＿＿＿＿".into(),
        },
    ];
    pc
}

fn inside_front() -> PanelContent {
    let mut pc = PanelContent::new(3);
    pc.kicker = Some("01 / 开始之前".into());
    pc.heading = Some("包装清单".into());
    pc.blocks = vec![
        Block::Legend {
            title: None,
            items: vec![
                LegendItem {
                    mark: "1".into(),
                    label: "打气泵主机".into(),
                },
                LegendItem {
                    mark: "2".into(),
                    label: "尼龙气管".into(),
                },
                LegendItem {
                    mark: "3".into(),
                    label: "法式气嘴转接头".into(),
                },
                LegendItem {
                    mark: "4".into(),
                    label: "球针 / 泳圈嘴".into(),
                },
                LegendItem {
                    mark: "5".into(),
                    label: "Type-C 充电线".into(),
                },
                LegendItem {
                    mark: "6".into(),
                    label: "收纳袋".into(),
                },
            ],
        },
        Block::Spacer { mm: 2.0 },
        Block::Figure {
            label: "FIG. 2".into(),
            caption: "按键、显示屏与接口".into(),
            height_mm: 56.0,
            asset_id: None,
        },
        Block::Paragraph {
            text: "若缺少任何部件或发现损坏，请勿使用并联系售后。".into(),
        },
    ];
    pc
}

fn inside_back() -> PanelContent {
    let mut pc = PanelContent::new(4);
    pc.kicker = Some("02 / 操作".into());
    pc.heading = Some("充气步骤".into());
    pc.blocks = vec![
        Block::Steps {
            title: None,
            items: vec![
                Step {
                    title: "连接气嘴".into(),
                    body: "旋下轮胎气门帽，将气管接头压入气门并扣紧锁扣。".into(),
                },
                Step {
                    title: "设定气压".into(),
                    body: "短按「+ / −」选择目标值，长按 2 秒切换单位。".into(),
                },
                Step {
                    title: "开始充气".into(),
                    body: "按「◉」启动。达到设定值后自动停止，取下气嘴并装回气门帽。".into(),
                },
            ],
        },
        Block::Callout {
            level: CalloutLevel::Caution,
            title: Some("连续工作".into()),
            body: "连续充气 10 分钟后请静置冷却 5 分钟，避免电机过热。".into(),
        },
        Block::Callout {
            level: CalloutLevel::Warning,
            title: Some("高压禁止".into()),
            body: "禁止用于卡车、高压胎或任何超过 150 PSI 的充气对象。".into(),
        },
        Block::Paragraph {
            text: "胎压参考：轿车 32–36 PSI，公路自行车 80–100 PSI，篮球 8–9 PSI。".into(),
        },
        Block::Figure {
            label: "FIG. 3".into(),
            caption: "气嘴连接示意：压下锁扣后顺时针锁紧".into(),
            height_mm: 32.0,
            asset_id: None,
        },
    ];
    pc
}

fn inside_tuck() -> PanelContent {
    let mut pc = PanelContent::new(5);
    pc.kicker = Some("03 / 故障排除".into());
    pc.heading = Some("故障排除".into());
    pc.blocks = vec![
        Block::SpecTable {
            title: None,
            headers: Some(["现象".into(), "处理".into()]),
            rows: vec![
                row("无法开机", "电量不足，先充电"),
                row("气压不上升", "检查气管与气嘴密封"),
                row("异常发热", "停止使用并冷却"),
                row("显示 E1", "传感器异常，联系售后"),
            ],
        },
        Block::Spacer { mm: 1.0 },
        Block::Callout {
            level: CalloutLevel::Warning,
            title: Some("禁止拆解".into()),
            body: "本机含锂电池，禁止自行拆解、挤压或投入火中。".into(),
        },
        Block::Paragraph {
            text: "保养：用干布擦拭机身，避免水洗；每 3 个月充电一次以维持电池寿命。".into(),
        },
        Block::Spacer { mm: 2.0 },
        Block::Paragraph {
            text: "售后服务：请提供机身序列号与购买凭证。".into(),
        },
    ];
    pc
}

fn row(key: &str, value: &str) -> SpecRow {
    SpecRow {
        key: key.into(),
        value: value.into(),
    }
}
