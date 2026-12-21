# 素材来源登记 · 重返未来（return）

> 以下清单记录原始素材。项目中的位图现已统一转为 AVIF，文件名主干不变。

## licensed/（原游戏素材）

**当前为空。** 原因：

1. 本机不存在 `C:\Users\10564\Desktop\网站\素材库\重返未来\` 目录；
2. 从官方渠道（Bluepoch 官网 / 官方 B 站、微博）取图需要外网下载，本机到 GitHub 与 CDN 的实际速率约 **4 KB/s**（实测 1.1 MB / 240 s），单张原画（3–8 MB）不可行，已在交付报告中记录。

CSS 已按总纲 §5 的双层写法写好（`background-image: url(licensed/…), url(gen/…)`），拿到官方图后按下列文件名放入本目录即可自动生效，无需改 CSS：

| 文件名 | 用途 | 要求 |
|---|---|---|
| `bg-street.webp` | 页面底层雨夜街景 | 1920×1200 以上，冷暗、可模糊 |
| `figure.webp` | 右栏后方角色立绘 | PNG/WebP 透明背景，竖构图 ≥1200 高 |
| `postmark.webp` | 弹窗/信纸的邮戳 | 透明背景、圆形 |
| `emblem.webp` | 顶栏徽记 | 透明背景、正方形 |

**版权方**：深蓝互动（Bluepoch）·《重返未来：1999》。仅用于本地演示，不得公开部署。

## gen/（image 2.6 生成素材）

全部由 `gpt-image-2.6` 按任务单提示词生成（追加负面约束：`no text, no letters, no numbers, no watermark, no signature, no logo, no human face, no recognizable characters`），本地裁切缩放后导出 webp q82。**0 次重试、0 张作废**：6 张中未发现文字或水印。

| 文件 | 尺寸 | 体积 | 来源 |
|---|---|---|---|
| `bg-street.webp` | 1920×1200 | 318 KB | gen（1536×1024 原图放大裁切） |
| `figure-silhouette.webp` | 900×1600 | 109 KB | gen |
| `paper-grain.webp` | 640×640 | 28 KB | gen（平铺） |
| `paper-torn-v.webp` | 753×1200 | 41 KB | gen |
| `paper-edge-mask.webp` | 800×600 | 5 KB | gen（白内黑外，用作 mask） |
| `tape.webp` | 200×80 | 1 KB | gen |
| `tape-edge.webp` | 1200×40 | 8 KB | gen |
| `brush-orange.webp` | 240×40 | 4 KB | gen |
| `divider-deco.webp` | 520×48 | 13 KB | gen |
| `emblem.webp` | 256×256 | 34 KB | gen |
| `stamp.webp` | 220×220 | 17 KB | gen |
| `postmark.webp` | 240×240 | 27 KB | gen |
| `ring-glow.webp` | 480×480 | 46 KB | gen |
| `tile-bottle.webp` | 320×240 | 13 KB | gen |
| `tile-capsule.webp` | 320×240 | 17 KB | gen |
| `cat-all / daily / question / confession / study / rant / lost_found / sentence` | 128×128 | 2–3 KB each | gen（8 张） |

合计 **0.69 MB**（上限 5 MB / 单张 900 KB）。

## _v1/

上一版 T3 的 6 张图（`paper-grain`、`ornament-corner`、`divider`、`empty-bottle`、`empty-capsule`、`stamp`），保留备用；当前只在空状态里作为兜底引用。

## 字体

`public-hpw/fonts/return-serif-*.woff2`（按字符分组的 WOFF2 文件）：由本机已安装的 **NotoSerifSC-VF.ttf** 子集化，覆盖 GB2312 一级字 3755 + ASCII + 中文标点 + 工程内全部用字，共 3937 字符，保留 200–900 可变字重轴。

未下载 Cormorant Garamond 与 Pinyon Script（网络不可用），拉丁斜体改用系统 `Garamond`，花体改用系统 `Edwardian Script ITC`，均在 CSS 变量 `--r-latin` / `--r-script` 里留了原字体名作为首选，装了会自动启用。
