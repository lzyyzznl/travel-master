<p align="right">
  <strong>简体中文</strong> · <a href="./README.en.md">English</a>
</p>

<p align="center">
  <img src="docs/images/banner.svg" width="100%" alt="旅行专家：一句话需求，交付一份主内容离线可读的旅行路书">
</p>

<p align="center">
  <a href="https://github.com/deepseek-ai/deepseek-harness"><img src="https://img.shields.io/badge/DeepSeek%20Harness-Agent%20Preset-a33a2c?style=flat-square" alt="DeepSeek Harness Agent Preset"></a>
  <a href="./package.json"><img src="https://img.shields.io/badge/DSH-0.3.0--rc.3%20%7C%200.4.0--alpha.1-5B4CF0?style=flat-square" alt="DSH ^0.3.0-rc.3 || ^0.4.0-alpha.1"></a>
  <img src="https://img.shields.io/badge/Node.js-%E2%89%A5%2022-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js ≥ 22">
  <a href="https://github.com/lzyyzznl/travel-master/actions/workflows/check.yml"><img src="https://github.com/lzyyzznl/travel-master/actions/workflows/check.yml/badge.svg" alt="check"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-0B7285?style=flat-square" alt="MIT"></a>
  <a href="https://github.com/lzyyzznl/travel-master/stargazers"><img src="https://img.shields.io/github/stars/lzyyzznl/travel-master?style=flat-square&color=f39c12" alt="GitHub stars"></a>
</p>

<p align="center">
  <a href="#-快速开始">快速开始</a> ·
  <a href="#️-效果预览">效果预览</a> ·
  <a href="#-需要哪些-key">需要哪些 Key</a> ·
  <a href="#-技能也能单独用">技能单独用</a> ·
  <a href="docs/INSTALL.md">安装指南</a> ·
  <a href="#-常见问题">常见问题</a>
</p>

## 一句话需求，交付一份能用的路书

**旅行专家**是 [DeepSeek Harness（DSH）](https://github.com/deepseek-ai/deepseek-harness) 里的一个中文旅行规划 agent。

你说「国庆从上海去成都玩 3 天，2 个人，预算 6000」。它会**当场查** 12306 余票、飞猪 / 途牛的机票和酒店价、高德的真实路线，核实闭馆日、预约放票和天气，最后交给你**一个单文件 HTML 路书**（日程、预算与静态地图断网也能读；可拖动地图和真实路线需联网）：逐日时间轴、可拖动地图、三档酒店、分项预算、每一站的导航链接都在里面，转发给同行的人直接就能看。

> [!IMPORTANT]
> 它只做规划和查询，**绝不代订、代付**。所有价格都是查询时的参考价，预订由你自己在官方渠道完成。

> [!NOTE]
> 本仓库基于 [TravelPlanner](https://github.com/AusertDream/TravelPlanner)（作者 Tianyi Jiang）改造，原项目与部分素材以 MIT 许可发布。改造要点：预设更名「旅行专家」，新增中国气象局天气工具、时间上下文与定时提醒、小红书 MCP 状态检查、技能优先级与 Hindsight 偏好记忆规则；详见 [NOTICE.md](NOTICE.md)。

<p align="center">
  <img src="docs/images/map.jpg" width="88%" alt="路书里的地图：高德底图、真实地铁路线、编号站点与每站导航链接">
</p>

## 🆚 和「问一句 AI 给个攻略」有什么不同

| | 普通对话 | 旅行专家 |
|---|---|---|
| **车次、票价、房价** | 凭记忆，常常过时或编造 | 当场查 12306 / 飞猪 / 途牛，标注来源和查询日期 |
| **市内怎么走** | 「坐地铁大概 30 分钟」 | 高德真实路线：几号线换几号线、几分钟、票价几块 |
| **闭馆、预约、末班车** | 经常漏 | 先盘硬约束（闭馆日、放票时间、实名限量、末班缆车），再排行程 |
| **住哪** | 一个笼统的区域 | 按动线重心选址，三档价格（必有 < ¥200 和 < ¥400 的整间房），附房型实拍 |
| **口碑与值不值** | 看几篇高赞笔记就下结论 | 评论优先，追作者/评论者主页，广告与模板推广降权；独立来源计数，再和官方、实时价格、高德事实交叉；证据不够就标「待核实」 |
| **避雷与负面** | 看几条好评就下单 | 负面词先搜够（避雷/踩雷/踩坑/翻车），客观硬伤与主观体验分开；单条主观差评不否决，独立重复才降级；多数正面、客观细节和图文一致也要过独立来源与事实核验 |
| **交付** | 一大段聊天文字 | 一个 HTML 文件：图片内联、手机也能看；断网可读日程/预算/静态图，在线地图需联网 |
| **出错了怎么办** | 你自己发现 | 交付前自动跑门禁：静态检查、桌面 + 手机两种宽度的布局检查、首屏截图自检 |

## 🖼️ 效果预览

<table>
  <tr>
    <td width="50%" align="center"><img src="docs/images/hero.png" alt="路书首屏"><br><sub><b>首屏</b>：这趟为什么这么排，一段话讲清取舍</sub></td>
    <td width="50%" align="center"><img src="docs/images/day.jpg" alt="逐日时间轴"><br><sub><b>逐日时间轴</b>：几点到哪、怎么去、花多少，附 Plan B</sub></td>
  </tr>
  <tr>
    <td width="50%" align="center"><img src="docs/images/budget.jpg" alt="分项预算"><br><sub><b>花多少钱</b>：分项预算 + 环形图，每一项可追溯</sub></td>
    <td width="50%" align="center"><img src="docs/images/weather.jpg" alt="天气"><br><sub><b>天气</b>：出行那几天的预报与穿衣、改期建议</sub></td>
  </tr>
</table>

## 🧭 它是怎么规划的

```mermaid
flowchart LR
  A["一句话需求"] --> B["需求访谈<br/>只问必要的几件事"]
  B --> C["硬约束盘点<br/>闭馆 · 放票 · 末班车 · 天气"]
  C --> D["大交通<br/>12306 · 飞猪 · 途牛"]
  D --> E["住宿<br/>选址 + 三档价格"]
  E --> F["逐日编排<br/>高德真实路线"]
  F --> F2["口碑核验<br/>评论优先 · 广告降权 · 事实交叉"]
  F2 --> G["写路书网页<br/>地图 · 预算 · 天气"]
  G --> H{"交付门禁"}
  H -- 通过 --> I["单文件 HTML"]
  H -- 不通过 --> G
```

每一步对应一个技能模块，按需加载，不会一次把所有规则塞进上下文；查口碑/近况时加载 `travel-research`。开工前它还会先跑一遍**环境自检**：缺了必需的 Key 会停下来告诉你去哪申请、填到哪；只是没配可选的 Key，就不打断你。

## 🚀 快速开始

**前提**：Node.js ≥ 22、Python ≥ 3.9、Git、Chrome 或 Edge。数据源 CLI（飞猪 / 高德 / 途牛）可以先不装，agent 第一次开工时会告诉你缺什么，你同意的话它能帮你装。

### 方式一：DSH 桌面版「添加插件」（推荐）

1. 侧栏 **插件 → 添加插件**，粘贴仓库地址，点「安装」：

   ```text
   https://github.com/lzyyzznl/travel-master
   ```

2. **完全退出 DSH 再打开**（托盘图标右键退出；只关窗口不算）。第一次启动时，插件会自动把工具脚本和技能装到 `~/.dsh` 下。
3. 新建会话，模式选「**旅行专家**」，说一句需求。

> 桌面版的插件目前不能自动更新：升级时先在插件管理里卸载，再按上面的步骤装新版。

### 方式二：插件市场

收录进 [awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin) 精选列表后，就能在 [dsh-market](https://github.com/dsh-market/dsh-market) 插件市场（设置 → 插件市场）里搜「旅行专家」或「dsh-travel-master」一键安装，装完同样要完全退出并重开 DSH。

### 方式三：克隆仓库 + 安装脚本（一次装齐）

```bash
npm install -g @fly-ai/flyai-cli @amap-lbs/amap-gui tuniu-cli   # 飞猪 / 高德 / 途牛 CLI
python -m pip install pillow

git clone https://github.com/lzyyzznl/travel-master.git
cd travel-master
node scripts/install.mjs
```

> 用 DSH Web / NEXT（`web` profile）的，把最后一步换成 `node scripts/install.mjs --profile web`：脚本会优先选已存在的 `desktop` profile。

脚本会装好工具脚本、技能、12306 MCP、Bilibili MCP 和大众点评 MCP（后两者的登录态需你自己在终端扫码），把仓库注册成 DSH 的 bundle，最后跑一遍环境自检。选项、升级、卸载、排障见 **[docs/INSTALL.md](docs/INSTALL.md)**。

## 🔑 需要哪些 Key

都在一个文件里：`~/.dsh/preset-assets/travel-planner/.env`（首次安装时自动生成）。除 DeepSeek 语音转写按量计费外，其余 Key 均可免费申请；图文步骤见 **[docs/KEYS.md](docs/KEYS.md)**。

| Key | | 管什么 | 没有会怎样 |
|---|---|---|---|
| `AMAP_KEY` + `AMAP_SECURITY_KEY` | **必需** | 高德 POI、市内路线、地图上的真实路线 | 查不了景点坐标和市内交通 |
| `FLYAI_API_KEY` | **必需** | 飞猪机票、酒店、门票实时价 | 进「体验模式」，酒店价格被遮蔽 |
| `UNSPLASH_ACCESS_KEY` | 可选 | 路书配图（氛围图） | 改用 `--source wiki`（Wikimedia，免 Key，需署名）或跳过配图 |
| `DEEPSEEK_API_KEY` | 可选 | 小红书视频没字幕时抽音轨 → 语音转文字 | 只拿得到有字幕（`.srt`）的视频文字稿 |
| `TUNIU_API_KEY` | 可选 | 途牛（第二数据源） | 一般走 `tuniu auth login` 网页授权，不用填 |

填完保存即生效，不用重启 DSH。随时可以手动自检：

```bash
node ~/.dsh/preset-assets/travel-planner/doctor.mjs
```

## 🧩 技能也能单独用

规划方法论、交通、住宿、地图、路书、口碑核验都写成了独立的技能（标准 `SKILL.md` 格式），可以单独装给 DSH 里的其他 agent，或 Claude Code 等支持技能的 agent：

```bash
node scripts/install.mjs --skills-only                                # DSH 所有 agent（~/.dsh/skills）
node scripts/install.mjs --skills-only --skills-dir ~/.agents/skills  # 多种 agent 共用的目录
node scripts/install.mjs --skills-only --skills-dir ~/.claude/skills  # Claude Code
```

| 技能 | 内容 |
|---|---|
| `travel-planning` | **总控**：规划信条、需求访谈、行程骨架、逐日编排、自检；告诉 agent 每一步加载哪个模块 |
| `travel-research` | **口碑核验**：小红书作者/评论者主页与评论评审、正面与避雷/踩雷/踩坑负面搜索、客观硬伤 vs 主观体验分级、广告与推广降权、独立来源计数与图文证据、官方/飞猪/途牛/高德事实交叉、B 站视频/评论作外部体验来源（`bilibili-mcp` 只读，文字稿优先原生字幕、无字幕走 DeepSeek ASR）、证据台账与结论分级 |
| `travel-constraints` | 硬约束：闭馆日、预约放票、实名限量、时段票、末班车、天气窗口、高原 |
| `travel-transport` | 大交通取舍（按门到门时间比较飞机和高铁）、市内每段怎么走 |
| `travel-hotels` | 选址、三档价格梯度、途牛低配额下怎么挑、房型实拍图 |
| `travel-maps` | 地图组件 `map-widget.py`、高德真实路线、出图尺寸 |
| `travel-roadbook` | 路书网页骨架、来源标注、天气与预算图表、交付门禁 |
| `train-booking` · `flyai-cli` · `tuniu-cli` · `amap-cli-skill` | 12306 / 飞猪 / 途牛 / 高德 的用法与实测踩过的坑 |

> 可选外部技能（不随本仓库分发）：`travel-journal-creator`（仅旅行日记/照片回忆）、`tourmind-booking`（国际酒店公共比价）、`multi-web-search`（多引擎搜索）、`design-taste-frontend`（排版）。未安装时跳过或使用内置替代；即使已装，在「旅行专家」模式内也不替代本流程，TourMind 的预订/支付/下单能力不调用；`tuniu-cli` 的预订/支付/下单能力在本预设中一律不调用。Hindsight 偏好记忆若本机未配置则跳过。

## 💬 怎么用

在「旅行专家」模式里正常说话就行：

- 「十一从杭州去西安 4 天，两个大人一个 6 岁小孩，预算一万，想看兵马俑」
- 「帮我看看这份行程有没有问题」+ 贴上行程文字或截图
- 「第二天太赶了，换个轻松点的」——它会改网页，并告诉你改了哪里

它只问必要的几件事：从哪出发（**绝不默认**）、目的地、日期、人数、预算、硬性要求（含这趟最在意的 1–3 件事）。偏好和节奏先按常理假设，直接出方案让你改。一次完整规划大约 20–30 分钟，产出放在会话的工作目录里。

## 🛡️ 它会守的规矩

- **不代订代付**：不下单、不提交证件信息、不替你确认价格。
- **数据不编**：时刻、价格、开放时间都来自当次查询并标注来源；查不到就写「未查到，需自行核实」。
- **不爬小红书**：只通过小红书 MCP 只读查看公开笔记与评论（不抓页面、不读写 cookies）；你也可以直接贴正文或截图。
- **B 站只读**：只通过 Bilibili MCP 检索视频、字幕/转写与评论；不抓页面、不导出 cookies，写操作一律不调用。
- **Key 只在 `.env` 一处**：技能、persona、脚本里都不写明文 Key。

## ❓ 常见问题

<details>
<summary><b>要花钱吗？</b></summary>

除 DeepSeek 语音转写按量计费外，其余 Key 都可以免费申请，额度够个人用。模型的 token 费用按你在 DSH 里用的模型照常计算。
</details>

<details>
<summary><b>能规划国外的行程吗？</b></summary>

主要面向国内行程：12306、高德真实路线、飞猪 / 途牛的国内酒店都是它的强项。境外目的地也能规划（机票、天气、公开资料照查），但市内真实路线这类能力不覆盖。
</details>

<details>
<summary><b>路书能直接发给同行的人吗？</b></summary>

能。图片都内联在一个 HTML 文件里，对方用浏览器打开即可，手机也能看。
</details>

<details>
<summary><b>它说「当前为体验模式」/ 酒店价格是 ¥3xx 这种？</b></summary>

`FLYAI_API_KEY` 没填或填错了。跑一下 `doctor.mjs` 看看，填好后保存即生效。
</details>

<details>
<summary><b>模式列表里没有「旅行专家」？</b></summary>

先看「插件」里 `dsh-travel-master` 是否已启用；如果被禁用了，重新启用。桌面版还要在托盘图标上右键「退出」再重新打开；已经开着的旧会话不会自动切换模式，请新建一个会话。更多排障见 [docs/INSTALL.md](docs/INSTALL.md#排障)。
</details>

<details>
<summary><b>怎么卸载？</b></summary>

在 DSH 插件管理里移除 `dsh-travel-master`，然后运行 `node scripts/install.mjs --uninstall` 清掉工具脚本和技能（会挪进 `~/.dsh/_trash/`，你的 `.env` 保留）。
</details>

## 🤝 兼容性

| | 状态 |
|---|---|
| DeepSeek Harness | `0.3.0-rc.3`（web profile）实测通过；`0.4.0-alpha.1` 实测预设挂载通过；要求 `^0.3.0-rc.3 \|\| ^0.4.0-alpha.1` |
| 系统 | 当前分叉在 Linux（DSH NEXT Web）实测；Windows / macOS 沿用上游的跨平台处理，未完整复测 |
| 运行环境 | Node.js ≥ 22、Python ≥ 3.9 + Pillow、Chrome 或 Edge |
| 目的地 | 中国大陆为主；时间一律按北京时间 |

## 🗂️ 仓库结构

<details>
<summary>展开看看</summary>

```
travel-master/
├── package.json          DSH bundle 清单（dsh.bundle.patch → preset/cordis.patch.yml）
├── preset/
│   ├── persona.txt       人格（唯一真相）
│   └── cordis.patch.yml  agent 的插件组合；persona 由 scripts/build-persona.mjs 写入
├── plugins/              DSH 插件：travel-env（读 .env、env_status / env_reload、首次启动自举）、travel-finance（汇率）、travel-weather（中国气象局天气）
├── assets/               工具脚本 → ~/.dsh/preset-assets/travel-planner/
│   ├── doctor.mjs          环境自检
│   ├── run.sh              带 Key 执行 CLI（DSH 的 shell 拿不到 Host 注入的环境变量）
│   ├── map-widget.py       路书地图组件（静态底图 + 可拖动地图 + 真实路线 + 导航链接）
│   ├── amap-route.mjs      高德真实路线（无头浏览器里调 JSAPI）
│   ├── video-text.py      视频 → 文字（小红书 / B 站；字幕优先，无字幕则抽音轨走 DeepSeek ASR）
│   ├── deliver-check.sh    交付门禁
│   └── …
├── skills/               技能 → ~/.dsh/skills/
├── locale/               插件列表里的中英文标题与描述
├── icon.png              插件图标（插画）
├── vendor/12306-mcp/     12306 MCP 的上游版本号 + 预售期补丁
├── vendor/dianping-mcp/  大众点评 MCP 的上游版本号 + 页面解析补丁
├── scripts/              install.mjs（安装 / 升级 / 卸载）、build-persona.mjs、check.mjs、lib/sync.mjs
├── .github/workflows/    提交前自检 CI
└── docs/                 INSTALL · KEYS · DEVELOPMENT
```

改 agent、跑端到端测试、踩过的坑：见 [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)。
</details>

## 📄 许可证与致谢

[MIT](LICENSE) © 2026 Tianyi Jiang（原 TravelPlanner）。本仓库基于原项目改造，改造部分由 [lzyyzznl](https://github.com/lzyyzznl) 维护；详见 [NOTICE.md](NOTICE.md)。

数据来自 12306、高德开放平台、飞猪旅行 AI 开放平台、途牛开放平台；12306 查询基于 [Joooook/12306-mcp](https://github.com/Joooook/12306-mcp)。第三方组件与在线服务的说明见 [NOTICE.md](NOTICE.md)。
