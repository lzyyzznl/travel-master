#!/usr/bin/env node
// ──────────────────────────────────────────────────────────────────────
//  旅行专家 — 环境自检（doctor.mjs）
//
//  查四样东西，缺了就告诉你去哪弄：
//    1. 密钥：.env 里的必需 Key 有没有填、是不是还是占位值、格式像不像
//    2. 工具：flyai / amap-gui / tuniu CLI、Python + Pillow、Chrome/Edge、Node 版本
//    3. 12306 MCP 有没有编译好、Bilibili MCP 有没有装好/登录、大众点评 MCP 有没有装好/登录
//    4. 服务/授权：小红书 MCP 是否在线、登录态是否有效；途牛 OAuth 是否已授权
//
//  用法：
//    node ~/.dsh/preset-assets/travel-planner/doctor.mjs           人看的报告
//    node ~/.dsh/preset-assets/travel-planner/doctor.mjs --quiet   全部就绪时只打一行
//    node ~/.dsh/preset-assets/travel-planner/doctor.mjs --json    给程序读
//
//  退出码：0 = 必需项齐全（可选项缺了也是 0）；1 = 缺必需项。
//  只读：不改任何文件，不打印完整 Key；会查询本机服务和本地 CLI 状态
//  （小红书登录校验会由本机服务联网访问小红书）。
// ──────────────────────────────────────────────────────────────────────
import { existsSync, readFileSync, statSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { dirname, join, delimiter } from 'node:path'
import { fileURLToPath } from 'node:url'
import { homedir } from 'node:os'

const HERE = dirname(fileURLToPath(import.meta.url))
const DSH_HOME = process.env.DSH_HOME?.trim() || join(homedir(), '.dsh')
// 装好的副本读同目录的 .env；在仓库里直接跑（npm run doctor）时读已安装位置的 .env
const INSTALLED_DIR = join(DSH_HOME, 'preset-assets', 'travel-planner')
const ENV_FILE = existsSync(join(HERE, '.env')) ? join(HERE, '.env') : join(INSTALLED_DIR, '.env')
const args = new Set(process.argv.slice(2))
const asJson = args.has('--json')
const quiet = args.has('--quiet')

for (const s of [process.stdout, process.stderr]) s.setDefaultEncoding?.('utf8')

// ── 密钥清单：去哪申请、怎么申请 ────────────────────────────────────
const KEYS = [
  {
    names: ['AMAP_KEY', 'AMAP_SECURITY_KEY'],
    level: 'required',
    title: '高德地图 Key + 安全密钥',
    purpose: 'POI 查询、市内路线、路书里的真实路线（地铁/公交/步行/驾车）',
    without: '查不了景点坐标和市内交通，地图没有真实路线',
    url: 'https://console.amap.com/dev/key/app',
    steps: [
      '注册并登录高德开放平台（个人开发者认证即可，免费额度够用）',
      '「应用管理 → 我的应用」→ 创建新应用 → 「添加 Key」',
      '服务平台选「Web端(JS API)」，提交',
      '列表里这个 Key 的值填 AMAP_KEY，同一行的「安全密钥」填 AMAP_SECURITY_KEY',
    ],
    format: (v) => /^[0-9a-f]{32}$/i.test(v) || '高德 Key 一般是 32 位十六进制，检查是否多复制了空格或引号',
  },
  {
    names: ['FLYAI_API_KEY'],
    level: 'required',
    title: '飞猪旅行 AI 开放平台 Key',
    purpose: '机票、酒店、景点门票的实时价格（机票/酒店首选数据源）',
    without: 'flyai 退回「体验模式」：酒店价格被遮蔽成 ¥3xx 这种，三档酒店推荐做不出来',
    url: 'https://flyai.open.fliggy.com/',
    steps: ['注册并登录', '完成平台实名认证', '在控制台领取 API Key，填 FLYAI_API_KEY'],
  },
  {
    names: ['UNSPLASH_ACCESS_KEY'],
    level: 'optional',
    title: 'Unsplash Access Key（可选）',
    purpose: '路书配图（氛围图）',
    without: '改用 --source wiki（Wikimedia，免 Key，需署名）或跳过配图',
    url: 'https://unsplash.com/developers',
    steps: ['「Your apps → New Application」，同意条款', '复制 Access Key（不是 Secret Key）'],
  },
  {
    names: ['TUNIU_API_KEY'],
    level: 'optional',
    title: '途牛 Key（可选）',
    purpose: '途牛机票/酒店/门票（飞猪之后的第二数据源）',
    without: '通常不用填：在终端运行 tuniu auth login --daemon，打开链接网页授权即可',
    url: 'https://open.tuniu.com',
    steps: ['一般走 OAuth：tuniu auth login --daemon'],
  },
  {
    names: ['DEEPSEEK_API_KEY'],
    level: 'optional',
    title: 'DeepSeek Key（视频无字幕时转文字）',
    purpose: '小红书 / B 站视频没有字幕轨时，抽音轨 → 语音识别（video-text.py）',
    without: '有字幕的视频照常读字幕；没字幕的视频拿不到文字稿',
    url: 'https://platform.deepseek.com/api_keys',
    steps: ['登录 DeepSeek 开放平台 → API keys → 创建 API key', '填 DEEPSEEK_API_KEY（按音频时长计费，约 ¥0.78/小时）'],
    format: (v) => /^sk-[A-Za-z0-9]{20,}$/.test(v) || 'DeepSeek Key 一般以 sk- 开头',
  },
]

const PLACEHOLDER_RE = /^(PLACEHOLDER|YOUR[_-]|CHANGE[_-]?ME|XXX+|TODO|REPLACE)/i

function parseEnv(text) {
  const out = {}
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq <= 0) continue
    const key = line.slice(0, eq).trim()
    let value = line.slice(eq + 1).trim()
    if (value.length >= 2 && /^(['"]).*\1$/.test(value)) value = value.slice(1, -1)
    out[key] = value
  }
  return out
}

// ── 工具探测 ────────────────────────────────────────────────────────
const IS_WIN = process.platform === 'win32'
const PATHEXT = IS_WIN ? (process.env.PATHEXT || '.EXE;.CMD;.BAT;.COM').split(';').filter(Boolean).map((e) => e.toLowerCase()) : ['']

function onPath(cmd) {
  for (const dir of (process.env.PATH || '').split(delimiter)) {
    if (!dir) continue
    for (const ext of PATHEXT) {
      const p = join(dir, cmd + ext)
      try {
        if (statSync(p).isFile()) return p
      } catch {}
    }
  }
  return null
}

function run(cmd, argv, timeout = 15000) {
  const r = spawnSync(cmd, argv, { encoding: 'utf8', timeout, shell: IS_WIN && /\.(cmd|bat)$/i.test(cmd), windowsHide: true })
  return { ok: r.status === 0, out: `${r.stdout || ''}${r.stderr || ''}`.trim() }
}

function findPython() {
  const cands = process.env.PYTHON ? [[process.env.PYTHON, []]] : []
  cands.push(['python', []], ['python3', []])
  if (IS_WIN) cands.push(['py', ['-3']])
  for (const [cmd, pre] of cands) {
    const exe = onPath(cmd) || (existsSync(cmd) ? cmd : null)
    if (!exe) continue
    const r = run(exe, [...pre, '-c', 'import sys;print(sys.version.split()[0])'])
    if (!r.ok || !/^3\./.test(r.out)) continue // Windows 应用商店的 python 占位程序会在这里被筛掉
    const pil = run(exe, [...pre, '-c', 'import PIL;print(PIL.__version__)'])
    return { exe, cmd, version: r.out, pillow: pil.ok ? pil.out : null }
  }
  return null
}

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/microsoft-edge',
].filter(Boolean)

// ── 开查 ────────────────────────────────────────────────────────────
const report = { envFile: ENV_FILE, envExists: existsSync(ENV_FILE), keys: [], tools: [], ok: true }
const env = report.envExists ? parseEnv(readFileSync(ENV_FILE, 'utf8')) : {}
// .env.example 里有的变量才叫"已知"；系统环境变量里已有的也算数（和 travel-env 插件一致）
const valueOf = (name) => {
  const v = (env[name] ?? '').trim() || (process.env[name] ?? '').trim()
  return v && !PLACEHOLDER_RE.test(v) ? v : ''
}

for (const k of KEYS) {
  const missing = k.names.filter((n) => !valueOf(n))
  const warnings = []
  if (missing.length === 0 && k.format) {
    for (const n of k.names) {
      const r = k.format(valueOf(n))
      if (r !== true) warnings.push(`${n}：${r}`)
    }
  }
  const status = missing.length === 0 ? 'ok' : 'missing'
  if (status === 'missing' && k.level === 'required') report.ok = false
  report.keys.push({ ...k, format: undefined, status, missing, warnings })
}

const nodeMajor = Number(process.versions.node.split('.')[0])
report.tools.push({
  name: 'Node.js ≥ 22',
  level: 'required',
  status: nodeMajor >= 22 ? 'ok' : 'missing',
  detail: `当前 ${process.version}`,
  fix: '装 Node.js 22 或更新版本：https://nodejs.org/（地图真实路线和交付检查要用内置 WebSocket）',
})

const py = findPython()
report.tools.push({
  name: 'Python 3 + Pillow',
  level: 'required',
  status: py && py.pillow ? 'ok' : 'missing',
  detail: py ? `${py.cmd} ${py.version}${py.pillow ? `，Pillow ${py.pillow}` : '，没装 Pillow'}` : '找不到 python / python3',
  fix: py ? `${py.cmd} -m pip install pillow` : '装 Python 3.9+：https://www.python.org/downloads/（勾选 Add to PATH），然后 python -m pip install pillow',
})

const chrome = CHROME_CANDIDATES.find((p) => existsSync(p))
report.tools.push({
  name: 'Chrome 或 Edge',
  level: 'required',
  status: chrome ? 'ok' : 'missing',
  detail: chrome || '常见位置都没找到',
  fix: '装 Chrome / Edge；装在别处就在 .env 里写 CHROME_PATH=浏览器可执行文件的完整路径（真实路线、截图和交付检查都靠无头浏览器）',
})

// ffmpeg：视频「抽音轨 → 转文字」要用；系统 ffmpeg 或 pip 的 imageio-ffmpeg 都行
let ffmpeg = onPath('ffmpeg')
if (!ffmpeg && py) {
  const pre = IS_WIN && py.cmd === 'py' ? ['-3'] : []
  const r = run(py.exe || py.cmd, [...pre, '-c', 'from imageio_ffmpeg import get_ffmpeg_exe as g;print(g())'])
  if (r.ok) ffmpeg = r.out.split(/\r?\n/).filter(Boolean).pop()
}
report.tools.push({
  name: 'ffmpeg（视频转文字）',
  level: 'optional',
  status: ffmpeg ? 'ok' : 'missing',
  detail: ffmpeg || 'PATH 里没有 ffmpeg，也没装 imageio-ffmpeg',
  fix: IS_WIN
    ? `${py?.cmd || 'python'} -m pip install imageio-ffmpeg`
    : `${py?.cmd || 'python3'} -m pip install --user --break-system-packages imageio-ffmpeg`,
})

for (const [cmd, pkg, level, why] of [
  ['flyai', '@fly-ai/flyai-cli', 'required', '飞猪机票/酒店查询'],
  ['amap-gui', '@amap-lbs/amap-gui', 'required', '高德 POI 与路线查询'],
  ['tuniu', 'tuniu-cli', 'recommended', '途牛（第二数据源）'],
]) {
  const p = onPath(cmd)
  report.tools.push({
    name: `${cmd} CLI`,
    level,
    status: p ? 'ok' : 'missing',
    detail: p ? why : `${why}；PATH 里没有 ${cmd}`,
    fix: `npm install -g ${pkg}`,
  })
}

// 安装记录（安装脚本或插件自举写的）：用来给出「补装」的准确命令
try {
  report.install = JSON.parse(readFileSync(join(dirname(ENV_FILE), '.install.json'), 'utf8'))
} catch {}
const installer = report.install?.repo ? `node "${report.install.repo}/scripts/install.mjs"` : 'node scripts/install.mjs（在项目仓库目录里）'

const mcp = join(DSH_HOME, 'tools', '12306-mcp', 'build', 'index.js')
const mcpOk = existsSync(mcp)
const mcpPatched = mcpOk && readFileSync(mcp, 'utf8').includes('dsh-travel-planner')
report.tools.push({
  name: '12306 MCP',
  level: 'recommended',
  status: mcpOk ? 'ok' : 'missing',
  detail: mcpOk ? (mcpPatched ? '已编译（含预售期补丁）' : '已编译，但没有预售期补丁') : `没找到 ${mcp}`,
  fix: `${installer} --no-bundle（从 GitHub 拉取并编译，约 1–3 分钟；需要 git 和 npm），装完完全退出并重开 DSH。没装之前查火车票用 flyai search-train`,
})

// B 站 MCP（@xzxzzx/bilibili-mcp）：本地状态自检用它的 doctor --json；登录是否有效由会话里的 check_bilibili_credentials 现场查。
const biliCli = join(DSH_HOME, 'tools', 'bilibili-mcp', 'node_modules', '@xzxzzx', 'bilibili-mcp', 'dist', 'cli.js')
let bili
if (!existsSync(biliCli)) {
  bili = {
    status: 'missing',
    detail: `没找到 ${biliCli}`,
    fix: `${installer} --no-bundle（npm 安装 @xzxzzx/bilibili-mcp，约 10 秒），装完完全退出并重开 DSH。没装之前 B 站来源不可用`,
  }
} else {
  const dr = run(process.execPath, [biliCli, 'doctor', '--json'], 15000)
  let info = null
  try {
    info = JSON.parse(dr.out.slice(dr.out.indexOf('{'), dr.out.lastIndexOf('}') + 1))
  } catch {}
  const configured = info?.credentials?.configured === true
  bili = configured
    ? {
        status: 'ok',
        detail: '已安装，凭据已配置（登录是否有效以会话里的 check_bilibili_credentials 为准）',
        fix: '',
      }
    : {
        status: 'missing',
        detail: '已安装，但 B 站凭据未配置（未登录时搜索/字幕/评论不可用）',
        fix: `在终端运行：node "${biliCli}" setup，由用户本人用 B 站 App 扫码或按提示配置。不要把 Cookie 交给 agent 或写进聊天、配置文件。装好后重连 DSH 并用 check_bilibili_credentials 复查`,
      }
}
report.tools.push({
  name: 'Bilibili MCP',
  level: 'recommended',
  status: bili.status,
  detail: bili.detail,
  fix: bili.fix,
})

// 大众点评 MCP：查是否安装 + 本地登录资料有没有保存（不启动浏览器，避免抢占 profile 锁）。
const dpEntry = join(DSH_HOME, 'tools', 'dianping-mcp', 'dist', 'index.js')
let dp
if (!existsSync(dpEntry)) {
  dp = {
    status: 'missing',
    detail: `没找到 ${dpEntry}`,
    fix: `${installer} --no-bundle（从 GitHub 拉取并编译，约 1–2 分钟），装完完全退出并重开 DSH；没装之前查美食用高德 POI`,
  }
} else {
  const cookieDb = join(homedir(), '.dianping-mcp', 'browser-profile', 'Default', 'Cookies')
  let hasCookie = false
  try {
    hasCookie = readFileSync(cookieDb).includes('dper')
  } catch {}
  dp = hasCookie
    ? { status: 'ok', detail: '已安装，本地登录资料已保存（登录是否有效以会话里的 check_session 为准）', fix: '' }
    : {
        status: 'missing',
        detail: '已安装，但没发现点评登录凭据（尚未登录或已过期）',
        fix: `在终端运行：node "${join(DSH_HOME, 'tools', 'dianping-mcp', 'dist', 'login.js')}"，由用户本人扫码并完成验证，完成后按 Ctrl+C；再到会话里用 check_session 复查`,
      }
}
report.tools.push({ name: '大众点评 MCP', level: 'recommended', status: dp.status, detail: dp.detail, fix: dp.fix })

// 小红书 MCP：服务不常驻时，MCP 工具的 failOnStartupError:false 会让它静默消失，
// 所以 doctor 要主动探一下 /health 和登录态。登录校验由本机服务联网完成，约 5–8 秒。
async function checkXhs() {
  const base = 'http://127.0.0.1:18060'
  let health
  try {
    const res = await fetch(`${base}/health`, { signal: AbortSignal.timeout(3000) })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    health = await res.json()
    if (health?.success === false) throw new Error(health.message || 'health 返回失败')
  } catch {
    return {
      ok: false,
      detail: `${base} 未启动（/health 不可达）`,
      fix: '启动：systemctl --user start xiaohongshu-mcp（本机已配 systemd 用户服务，日志走 journalctl --user -u xiaohongshu-mcp，避免日志无限增长）；没有该服务时按 xiaohongshu-mcp 的说明启动，装好后用 doctor 复查',
    }
  }
  const version = health?.data?.version ? `（${health.data.version}）` : ''
  try {
    const res = await fetch(`${base}/api/v1/login/status`, { signal: AbortSignal.timeout(12000) })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const body = await res.json()
    if (body?.success === false) throw new Error(body.message || '登录状态接口返回失败')
    const data = body?.data ?? {}
    if (!data.is_logged_in) {
      return {
        ok: false,
        detail: `服务在线${version}，但小红书未登录`,
        fix: '在旅行专家会话里让 agent 用 get_login_qrcode 生成二维码，由用户自己扫码登录；不要读取、导出或保存 cookies。',
      }
    }
    return {
      ok: true,
      detail: `服务在线${version}，已登录：${data.username || '（接口未返回用户名）'}`,
      fix: '',
    }
  } catch (error) {
    return {
      ok: false,
      detail: `服务在线${version}，但登录状态查询失败：${error?.message ?? String(error)}`,
      fix: '稍后重试：curl -s http://127.0.0.1:18060/api/v1/login/status；一直失败就重启服务，或在旅行专家会话里用 check_login_status 复查。',
    }
  }
}

const xhs = await checkXhs()
report.tools.push({
  name: '小红书 MCP',
  level: 'recommended',
  status: xhs.ok ? 'ok' : 'missing',
  detail: xhs.detail,
  fix: xhs.fix,
})

// 途牛 OAuth：不打印 token；只显示是否已授权、有效期和服务数量。
const tuniuPath = onPath('tuniu')
if (tuniuPath) {
  const authRun = run(tuniuPath, ['auth', 'status'], 8000)
  const raw = authRun.out
  let authBody
  try {
    authBody = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1))
  } catch {}
  const auth = authBody?.result ?? {}
  if (!authRun.ok || !authBody?.success || !auth.authorized) {
    report.tools.push({
      name: '途牛 OAuth',
      level: 'recommended',
      status: 'missing',
      detail: authRun.ok ? '未授权或授权已失效' : 'tuniu auth status 执行失败',
      fix: '在旅行专家会话里运行 tuniu auth login --daemon，把授权链接交给用户自己完成；授权后 doctor 复查。',
    })
  } else {
    const expires = auth.expires_at ? new Date(auth.expires_at) : null
    const expiry = expires && !Number.isNaN(expires.getTime())
      ? `，有效至 ${expires.toISOString().slice(0, 10)}（支持续期）`
      : ''
    const services = Array.isArray(auth.services) ? auth.services.length : 0
    report.tools.push({
      name: '途牛 OAuth',
      level: 'recommended',
      status: 'ok',
      detail: `已授权${expiry}；${services} 个服务可用`,
      fix: '',
    })
  }
}

for (const t of report.tools) if (t.status !== 'ok' && t.level === 'required') report.ok = false


// ── 输出 ────────────────────────────────────────────────────────────
if (asJson) {
  console.log(JSON.stringify(report, null, 2))
  process.exit(report.ok ? 0 : 1)
}

const L = []
const missReq = report.keys.filter((k) => k.level === 'required' && k.status !== 'ok')
const missTools = report.tools.filter((t) => t.status !== 'ok' && t.level === 'required')
const missRec = report.tools.filter((t) => t.status !== 'ok' && t.level !== 'required' && t.level !== 'optional')
const warns = report.keys.flatMap((k) => k.warnings)

if (quiet && report.ok && missRec.length === 0 && warns.length === 0) {
  console.log('✅ 旅行专家环境就绪')
  process.exit(0)
}

L.push('旅行专家 · 环境自检')
L.push(`密钥文件：${ENV_FILE}${report.envExists ? '' : '（不存在！先复制同目录的 .env.example 为 .env 再填）'}`)
L.push('')
L.push('【密钥】')
for (const k of report.keys) {
  const mark = k.status === 'ok' ? '✅' : k.level === 'required' ? '❌' : '○ '
  const tag = k.level === 'required' ? '必需' : '可选'
  L.push(`${mark} ${k.names.join(' + ')}（${tag}）— ${k.purpose}`)
  if (k.status !== 'ok' && (k.level !== 'optional' || !quiet)) {
    if (k.missing.length < k.names.length) L.push(`   还缺：${k.missing.join(', ')}`)
    L.push(`   没有它：${k.without}`)
    if (k.level !== 'optional') {
      L.push(`   申请：${k.url}`)
      k.steps.forEach((s, i) => L.push(`     ${i + 1}. ${s}`))
    }
  }
  for (const w of k.warnings) L.push(`   ⚠️ ${w}`)
}
L.push('')
L.push('【工具】')
for (const t of report.tools) {
  const mark = t.status === 'ok' ? '✅' : t.level === 'required' ? '❌' : t.level === 'optional' ? '○ ' : '⚠️'
  L.push(`${mark} ${t.name}：${t.detail}`)
  if (t.status !== 'ok') L.push(`   修复：${t.fix}`)
}
L.push('')
if (report.ok) {
  L.push('结论：✅ 必需项齐全，可以开始规划。')
} else {
  const parts = []
  if (missReq.length) parts.push(`缺 ${missReq.map((k) => k.names.join('+')).join('、')}`)
  if (missTools.length) parts.push(`缺工具 ${missTools.map((t) => t.name).join('、')}`)
  L.push(`结论：❌ ${parts.join('；')}。`)
  if (missReq.length) L.push(`把 Key 填进 ${ENV_FILE}（格式 NAME=值，等号两边别留空格），保存即生效，不用重启 DSH。`)
  if (missTools.length) L.push('缺工具：先按上面各工具的“修复”命令安装；装完 12306 MCP 需完全退出并重开 DSH。')
}
if (report.install?.repo) L.push(`安装来源：${report.install.repo}（${report.install.version}）`)
console.log(L.join('\n'))
process.exit(report.ok ? 0 : 1)
