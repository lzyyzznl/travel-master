---
name: dianping-mcp
description: 大众点评查询技能（mcp__dianping-mcp__*）。按城市+关键词搜餐厅、景点、密室、足疗等本地生活商户，读店铺详情（评分、人均、地址、营业时间、口味/环境/服务细分分）；只读、使用用户本人登录态；含登录、限流与解析失效的处理。
whenToUse: 用户要找吃的、本地玩法/体验类商户（火锅、本帮菜、密室、足疗等），需要大众点评的评分、人均、商圈或店铺详情时。
---

# 大众点评查询（mcp__dianping-mcp__*）

本地 MCP（stdio，源码 qianwj/dp-mcp + 解析补丁），用 Playwright 驱动本机 Chrome，以**用户本人登录态**打开 `www.dianping.com` 搜索结果页和店铺页，再解析 HTML。不是官方 API，不绕验证码，不抓登录态以外的页面。

## 工具清单

| 工具 | 用途 | 关键参数 |
|---|---|---|
| `mcp__dianping-mcp__search_places` | 按城市 + 关键词搜商户 | `keyword`（如「静安寺 火锅」）、`city`（中文名/拼音/点评城市 ID，默认上海）、`page` 1–10、`limit` 1–20 |
| `mcp__dianping-mcp__get_place_details` | 按店铺 ID 或 URL 读详情 | `shop`（搜索结果里的 `id` 或 `url`）、`reviewLimit` 0–10 |
| `mcp__dianping-mcp__check_session` | 查浏览器与登录态 | 无 |

`search_places` 每页最多返回 15 条（点评页面一页 15 家），字段：`name` `rating` `reviewCount` `averagePrice` `category` `region` `imageUrl` `url` `id`。`get_place_details` 返回 `name` `address` `openingHours` `rating` `reviewCount` `averagePrice` `scores`（口味/环境/服务）`reviews`（公开首页最多约 5 条）等。

## 用法要点

- **先搜候选再拉详情**：一次 `search_places` 取 10–15 家，按评分/人均/商圈筛出 2–4 家，再对这几家调 `get_place_details`；不要对 15 家逐个拉详情。
- **搜索结果的 `rating` 是星级的粗粒度值**（如 4.5、4.0），详情页的 `rating` 才是精确分（如 4.7）并带细分分；`search_places` 不返回街道地址，地址在详情里。
- **评论只取公开首页**：详情页的评论异步接口受签名/风控保护（403），工具改走点评移动版 `m.dianping.com/shop/<数字ID>/review_all` 的公开页，能拿到约 5 条带作者、时间、星级、正文的评价（`reviews` 字段，受 `reviewLimit` 限制）；更多评价只在 App 内，拿不到。不要把「只有 5 条」当成「只有 5 条评价」；口碑结论仍按 `travel-research` 走小红书/B 站/高德评论做交叉。
- **评分是平台分数，不是体验证据**：可用作事实（存在/人均/营业时间/地址）和候选排序，口碑结论仍要独立来源交叉核验。
- **关键词要具体**：商圈 + 品类，如「人民广场 火锅」「静安寺 密室」「徐家汇 本帮菜」；泛词会返回全城头部连锁。城市不在内置列表时可传点评城市 ID。
- **只读**：只调用上面三个工具；不发布、不收藏、不点单、不团购。任何下单/支付交还用户。
- **频率**：MCP 自身限制最小请求间隔 1.5 秒、内存缓存 5 分钟。规划里不要反复搜同一个词，能复用就复用。

## 登录与失效

- 登录由**用户本人**在终端执行（不要把 Cookie 交给 agent，也不要写进文件）：

  ```bash
  node ~/.dsh/tools/dianping-mcp/dist/login.js
  ```

  在打开的 Chrome 窗口里扫码登录并完成安全验证，确认页面显示自己的昵称后，回到终端按 Ctrl+C。登录资料存在 `~/.dianping-mcp/browser-profile`，不随插件安装覆盖或卸载挪走。
- 会话失效、被要求验证码：`check_session` 返回 `login_required` / `verification_required`，工具也会报错。此时如实告诉用户去运行上面的登录命令，**不要反复重试**，也不要尝试绕过验证码。
- 若工具报「profile directory is already in use」：上次的浏览器进程没退干净。让用户关掉残留的点评 Chrome 窗口后重试；仍不行再手动删 `~/.dianping-mcp/browser-profile/Singleton*`（仅在这些文件存在且没有已打开的该 profile Chrome 窗口时）。
- 页面改版导致解析报错（「未解析到搜索结果」「未找到店铺信息」）：如实告知该数据源暂不可用，改走高德 POI、小红书/飞猪/途牛，不要编造点评数据。
