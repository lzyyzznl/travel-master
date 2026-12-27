# 第三方说明

本项目本身以 MIT 许可证发布（见 [LICENSE](LICENSE)）。以下内容来自第三方或依赖第三方服务：

## 上游项目

本仓库基于 [TravelPlanner](https://github.com/AusertDream/TravelPlanner)（作者 Tianyi Jiang）改造，原项目的代码、文档与图片素材（部分经本仓库调整）以 MIT 许可发布；原始版权与许可声明保留在 [LICENSE](LICENSE)。

本仓库的主要改动：预设更名为「旅行专家」（`travel-expert`），包名改为 `dsh-travel-master`；新增中国气象局天气工具、时间上下文与定时提醒；`doctor` 增加小红书 MCP 状态/登录与途牛 OAuth 检查；`doctor` 增加 Bilibili MCP 安装/登录检查；补充技能优先级与 Hindsight 偏好记忆规则；补充插件列表的中英文标题、描述与图标；整理公开仓库的安装与开发文档。

## 随仓库分发（改编）

| 内容 | 来源 | 许可证 | 改动 |
|---|---|---|---|
| `skills/amap-cli-skill/SKILL.md` | [`@amap-lbs/amap-gui`](https://www.npmjs.com/package/@amap-lbs/amap-gui) 自带的 SKILL.md | MIT | Key 读取方式改为本项目的 `.env` + `run.sh`；补充 DSH 下的实测坑 |
| `skills/tuniu-cli/` | [`tuniu-cli`](https://www.npmjs.com/package/tuniu-cli)（途牛）自带的技能与 references | MIT | 随仓库带一份快照用于自举，顶部加只读/不代订提示；目标目录缺失时安装脚本再从 npm 包补齐 |
| `vendor/12306-mcp/presale-guard.patch` | 针对 [Joooook/12306-mcp](https://github.com/Joooook/12306-mcp) 的补丁（不含上游源码） | MIT | 预售期外的日期不再抛异常 |

## 安装时从官方渠道获取（不随仓库分发）

| 依赖 | 获取方式 | 许可证 |
|---|---|---|
| 12306 MCP | 安装脚本从 GitHub 克隆 | MIT |
| Bilibili MCP（`@xzxzzx/bilibili-mcp`） | 安装脚本从 npm 安装到 `~/.dsh/tools/bilibili-mcp` | Apache-2.0 |
| 大众点评 MCP（qianwj/dp-mcp） | 安装脚本从 GitHub 克隆固定提交并打解析补丁到 `~/.dsh/tools/dianping-mcp` | 上游未声明许可证 |
| `flyai` CLI（飞猪） | `npm install -g @fly-ai/flyai-cli` | MIT |
| `amap-gui` CLI（高德） | `npm install -g @amap-lbs/amap-gui` | MIT |
| `tuniu` CLI（途牛） | `npm install -g tuniu-cli` | MIT |
| `design-taste-frontend`（可选） | [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) | MIT |

`multi-web-search`、`travel-journal-creator`、`tourmind-booking`、Hindsight 属于可选外部能力，不随本仓库分发，是否存在取决于当前 DSH profile / 本机安装；未安装时按技能或 persona 的降级路径继续。本仓库不包含其代码。

## 运行时调用的在线服务

高德开放平台、飞猪旅行 AI 开放平台、途牛开放平台、12306、哔哩哔哩、大众点评、Unsplash、Wikimedia Commons、DeepSeek（语音识别）、open.er-api.com / Frankfurter（汇率）。
使用这些服务须遵守各自的服务条款；Key 由使用者自行申请，本项目不提供任何 Key。

地图瓦片与路线数据 © 高德地图（GCJ-02 坐标）。
