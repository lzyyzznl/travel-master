<p align="right">
  <a href="./README.md">简体中文</a> · <strong>English</strong>
</p>

<p align="center">
  <img src="docs/images/banner.svg" width="100%" alt="Travel expert: one sentence in, a travel roadbook whose main content reads offline">
</p>

<p align="center">
  <a href="https://github.com/deepseek-ai/deepseek-harness"><img src="https://img.shields.io/badge/DeepSeek%20Harness-Agent%20Preset-a33a2c?style=flat-square" alt="DeepSeek Harness Agent Preset"></a>
  <a href="./package.json"><img src="https://img.shields.io/badge/DSH-0.3.0--rc.3%20%7C%200.4.0--alpha.1-5B4CF0?style=flat-square" alt="DSH ^0.3.0-rc.3 || ^0.4.0-alpha.1"></a>
  <img src="https://img.shields.io/badge/Node.js-%E2%89%A5%2022-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js ≥ 22">
  <a href="https://github.com/lzyyzznl/travel-master/actions/workflows/check.yml"><img src="https://github.com/lzyyzznl/travel-master/actions/workflows/check.yml/badge.svg" alt="check"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-0B7285?style=flat-square" alt="MIT"></a>
</p>

## What it is

**Travel Expert** (旅行专家) is a Chinese-language trip-planning agent preset for [DeepSeek Harness (DSH)](https://github.com/deepseek-ai/deepseek-harness), built for trips within mainland China.

Tell it "3 days in Chengdu from Shanghai over the National Day holiday, 2 people, ¥6,000". It queries **live** data — 12306 train availability, flight and hotel prices from Fliggy and Tuniu, real transit routes from Amap — checks closing days, ticket-release windows and the weather, then hands you **a single HTML roadbook** (itinerary, budget and the static map remain readable offline; the draggable map and live routes need a connection): a day-by-day timeline, three hotel price tiers, an itemized budget and navigation links for every stop.

> [!IMPORTANT]
> It plans and looks things up. It **never books or pays** for anything. Every price is a reference price at query time.

> [!NOTE]
> This repository is a fork of [TravelPlanner](https://github.com/AusertDream/TravelPlanner) by Tianyi Jiang (MIT). Changes: the preset is now **旅行专家**; added a China Meteorological Administration weather tool, time context and scheduled reminders, Xiaohongshu MCP status checks, skill priority and Hindsight preference rules. See [NOTICE.md](NOTICE.md).

<p align="center">
  <img src="docs/images/map.jpg" width="88%" alt="Roadbook map: Amap base map, real metro route, numbered stops and per-stop navigation links">
</p>

## Why not just ask a chatbot

| | Plain chat | Travel expert |
|---|---|---|
| **Trains, fares, room rates** | From memory, often stale or invented | Queried live from 12306 / Fliggy / Tuniu, with source and query date |
| **Getting around** | "About 30 minutes by metro" | Real Amap routes: which lines, transfers, minutes, fare |
| **Closures, reservations, last trains** | Often missed | Hard constraints first (closing days, ticket release, ID-capped entry, last cable car), then the itinerary |
| **Where to stay** | A vague district | Chosen by where your days actually go; three tiers, always including whole rooms under ¥200 and under ¥400, with room photos |
| **Reputation and "worth it?"** | A few high-like posts and star ratings | Comments first, author/commenter profiles checked, ads and template posts downweighted; independent sources counted and cross-checked against official, live pricing and Amap facts; marked "unverified" when evidence is thin |
| **Red flags and negatives** | A few positive posts and off you go | Negative searches first (avoid / bad experience / pitfalls / flops); objective deal-breakers separated from subjective complaints; one subjective complaint does not veto, repeated independent complaints do; a mostly positive, detailed, photo-backed consensus still goes through independent-source and fact checks |
| **Deliverable** | A wall of chat text | One HTML file: images inlined, mobile-friendly; itinerary/budget/static map readable offline, live map needs a connection |
| **Quality check** | You find the bugs | A delivery gate: static checks, layout checks at desktop and phone widths, and a screenshot review |

## Gallery

<table>
  <tr>
    <td width="50%" align="center"><img src="docs/images/hero.png" alt="Roadbook opening"><br><sub><b>Opening</b>: why the trip is laid out this way</sub></td>
    <td width="50%" align="center"><img src="docs/images/day.jpg" alt="Daily timeline"><br><sub><b>Daily timeline</b>: when, where, how and how much, plus a Plan B</sub></td>
  </tr>
  <tr>
    <td width="50%" align="center"><img src="docs/images/budget.jpg" alt="Budget"><br><sub><b>Budget</b>: itemized, with a donut chart</sub></td>
    <td width="50%" align="center"><img src="docs/images/weather.jpg" alt="Weather"><br><sub><b>Weather</b>: forecast for the trip dates, with packing and rescheduling advice</sub></td>
  </tr>
</table>

## Quick start

**Prerequisites**: Node.js ≥ 22, Python ≥ 3.9, Git, Chrome or Edge. The data-source CLIs (Fliggy, Amap, Tuniu) can wait: on its first run the agent tells you what is missing and can install it for you if you agree.

### Option 1: DSH desktop "Add plugin" (recommended)

1. Sidebar **Plugins → Add plugin**, paste the repository URL and click Install:

   ```text
   https://github.com/lzyyzznl/travel-master
   ```

2. **Quit DSH completely and reopen it** (right-click the tray icon → Quit; closing the window is not enough). On first start the plugin copies its tool scripts and skills into `~/.dsh`.
3. Start a new session, pick the **旅行专家** mode and describe your trip.

### Option 2: the plugin market

Once it is listed on [awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin), you can search for "Travel expert" or "dsh-travel-master" in the [dsh-market](https://github.com/dsh-market/dsh-market) plugin market (Settings → Plugin Market) and install it in one click. Restart DSH afterwards.

### Option 3: clone and run the installer

```bash
npm install -g @fly-ai/flyai-cli @amap-lbs/amap-gui tuniu-cli
python -m pip install pillow

git clone https://github.com/lzyyzznl/travel-master.git
cd travel-master
node scripts/install.mjs
```

> On DSH Web / NEXT (the `web` profile), use `node scripts/install.mjs --profile web` instead: the installer prefers an existing `desktop` profile.

The installer sets up the tool scripts, the skills, the 12306 MCP server and the Bilibili MCP server (you finish its login yourself by scanning a QR code in a terminal), registers the repository as a DSH bundle, and finishes with an environment check. Options, upgrades, uninstalling and troubleshooting: [docs/INSTALL.md](docs/INSTALL.md) (Chinese).

## API keys

All keys live in one file, `~/.dsh/preset-assets/travel-planner/.env`, created on first install. All keys except DeepSeek ASR (pay-as-you-go) are free to apply for; step-by-step guide in [docs/KEYS.md](docs/KEYS.md) (Chinese).

| Key | | For | Without it |
|---|---|---|---|
| `AMAP_KEY` + `AMAP_SECURITY_KEY` | **Required** | Amap POIs, in-city routes, real routes on the map | No coordinates or in-city transit |
| `FLYAI_API_KEY` | **Required** | Live Fliggy flight, hotel and ticket prices | "Trial mode": hotel prices are masked |
| `UNSPLASH_ACCESS_KEY` | Optional | Roadbook photos (mood images) | Use `--source wiki` (Wikimedia, no key, attribution required) or skip photos |
| `DEEPSEEK_API_KEY` | Optional | Transcripts for Xiaohongshu videos without subtitles (audio → ASR) | Only videos with subtitle tracks (`.srt`) can be transcribed |
| `TUNIU_API_KEY` | Optional | Tuniu as a second source | Usually not needed; use `tuniu auth login` instead |

Changes take effect as soon as you save; no restart needed. Check anytime with:

```bash
node ~/.dsh/preset-assets/travel-planner/doctor.mjs
```

## The skills work on their own

The planning method, transport, hotels, maps, roadbook and reputation-check rules are standalone skills in the standard `SKILL.md` format. Install them for other DSH agents, or for Claude Code and other agents that read skills:

```bash
node scripts/install.mjs --skills-only                                # all DSH agents (~/.dsh/skills)
node scripts/install.mjs --skills-only --skills-dir ~/.agents/skills  # shared agents directory
node scripts/install.mjs --skills-only --skills-dir ~/.claude/skills  # Claude Code
```

| Skill | Covers |
|---|---|
| `travel-planning` | **Orchestrator**: principles, intake, itinerary skeleton, day planning, self-review; tells the agent which module to load at each step |
| `travel-research` | **Reputation checks**: Xiaohongshu author/commenter profiles and comments, positive and negative searches (avoid / bad experience / pitfalls), objective deal-breakers vs subjective complaints, ad and promo downweighting, independent-source counting with photo evidence, official/Fliggy/Tuniu/Amap fact cross-checks, Bilibili videos/comments as an external experience source (read-only via Bilibili MCP; transcripts via native subtitles or DeepSeek ASR when none exist), evidence ledger and confidence labels |
| `travel-constraints` | Hard constraints: closing days, reservations, capped entry, timed tickets, last departures, weather windows, altitude |
| `travel-transport` | Plane vs. train by door-to-door time; every in-city leg |
| `travel-hotels` | Location, three price tiers, room photos |
| `travel-maps` | The `map-widget.py` component, real Amap routes |
| `travel-roadbook` | Page skeleton, sourcing, charts, the delivery gate |
| `train-booking` · `flyai-cli` · `tuniu-cli` · `amap-cli-skill` | How to use 12306 / Fliggy / Tuniu / Amap, and the pitfalls found in testing |

> Optional external skills (not bundled): `travel-journal-creator` (travel journals/photo memories only), `tourmind-booking` (international hotel comparison), `multi-web-search` (multi-engine search), `design-taste-frontend` (page styling). If absent, skip them or use built-in alternatives; even when installed, inside Travel expert they do not replace this workflow, and TourMind's booking/payment paths are not used. `tuniu-cli`'s booking/payment/order paths are never used by this preset. Hindsight preference memory is skipped if not configured locally.

## Ground rules

- **No booking or payment**, no submitting ID details, no confirming prices on your behalf.
- **No made-up data**: times, prices and opening hours come from live queries and cite their source.
- **Xiaohongshu is read-only**: it only reads public notes and comments through the Xiaohongshu MCP (no posting, likes, comments, follows, page scraping or cookie access). You can also paste note text or a screenshot.
- **Bilibili is read-only**: it only searches videos, subtitles/transcripts and comments through the Bilibili MCP (no page scraping, no cookie export, no write calls).
- **Keys live only in `.env`**.

## Compatibility

| | Status |
|---|---|
| DeepSeek Harness | `0.3.0-rc.3` (web profile), tested; `0.4.0-alpha.1` mounts the preset in testing; requires `^0.3.0-rc.3 \|\| ^0.4.0-alpha.1` |
| OS | This fork is tested on Linux (DSH NEXT Web); Windows / macOS inherit upstream cross-platform handling and were not fully retested |
| Runtime | Node.js ≥ 22, Python ≥ 3.9 + Pillow, Chrome or Edge |
| Destinations | Mainland China first; all times in Beijing time |

## License

[MIT](LICENSE) © 2026 Tianyi Jiang (original TravelPlanner). This fork is maintained by [lzyyzznl](https://github.com/lzyyzznl); third-party components and services: [NOTICE.md](NOTICE.md).
