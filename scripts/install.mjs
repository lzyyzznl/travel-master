#!/usr/bin/env node
// ──────────────────────────────────────────────────────────────────────
//  旅行专家 — 安装 / 升级 / 卸载
//
//    node scripts/install.mjs                 完整安装到 DSH（重复运行 = 升级）
//    node scripts/install.mjs --skills-only   只装技能 + 工具脚本（给其他 agent 用）
//    node scripts/install.mjs --uninstall     卸载
//    node scripts/install.mjs --help          全部选项
//
//  原则：
//    · 不覆盖你的 .env、地图瓦片缓存；
//    · 要替换的旧文件先挪进 $DSH_HOME/_trash/travel-planner-<时间>/，不直接删；
//    · 每一步失败都说清楚原因和手动补救办法，不半途装一半装不上就算了。
// ──────────────────────────────────────────────────────────────────────
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { spawnSync } from 'node:child_process'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { KEEP, makeTrash, syncAssets, syncSkills, writeInstallRecord } from './lib/sync.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PKG = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'))
const BUNDLE = PKG.name // dsh-travel-master
const LEGACY_BUNDLES = ['@local/dsh-travel-planner-preset']
const IS_WIN = process.platform === 'win32'
const DSH_HOME = process.env.DSH_HOME?.trim() || path.join(os.homedir(), '.dsh')
const ASSETS_DST = path.join(DSH_HOME, 'preset-assets', 'travel-planner')
const MCP_DST = path.join(DSH_HOME, 'tools', '12306-mcp')
const MCP_REPO = 'https://github.com/Joooook/12306-mcp.git'
const BILI_DST = path.join(DSH_HOME, 'tools', 'bilibili-mcp')
const BILI_PKG = '@xzxzzx/bilibili-mcp@1.14.8'
const DP_DST = path.join(DSH_HOME, 'tools', 'dianping-mcp')
const DP_REPO = 'https://github.com/qianwj/dp-mcp.git'

// ── 参数 ────────────────────────────────────────────────────────────
const HELP = `用法：node scripts/install.mjs [选项]

默认：完整安装旅行专家到 DSH（重复运行即升级）
  1. 工具脚本 assets/ → ${ASSETS_DST}
     （首次安装会从 .env.example 生成 .env；已有的 .env 不动）
  2. 技能 skills/ → ${path.join(DSH_HOME, 'skills')}
  3. 12306 MCP：从 GitHub 拉上游源码、打补丁、编译 → ${MCP_DST}
  4. Bilibili MCP：npm 安装 @xzxzzx/bilibili-mcp → ${BILI_DST}（登录态由你本人在终端 setup 扫码，脚本不碰 Cookie）
  5. 大众点评 MCP：拉上游源码、打解析补丁、npm ci 并编译 → ${DP_DST}（登录态由你本人在终端运行 login.js 扫码）
  6. 把本仓库注册成 DSH 的 bundle（dsh plugin add link:<仓库>）
  7. 跑一遍环境自检，告诉你还缺哪些 Key

选项：
  --profile <名字>     DSH profile，默认 desktop（桌面版）；用 dsh web 的填 web
  --skills-only        只装技能 + 工具脚本，不碰 DSH 配置、不装 12306 / Bilibili MCP
                       （给 DSH 里别的 agent，或 Claude Code / Codex 等其他 agent 用）
  --skills-dir <目录>  技能装到哪，可写多次。默认 ${path.join(DSH_HOME, 'skills')}
                       常用：~/.agents/skills（多种 agent 共用）  ~/.claude/skills（Claude Code）
  --no-12306           跳过 12306 MCP
  --no-bilibili        跳过 Bilibili MCP
  --no-dianping        跳过大众点评 MCP
  --no-bundle          不注册 DSH bundle
  --pnpm <路径>        指定 pnpm（找不到 dsh / pnpm 命令时用；DSH 桌面版自带一个：
                       <DSH 安装目录>/resources/runtime/pnpm/bin/pnpm.cjs）
  --dry-run            只列出要做的事，不改任何文件
  --uninstall          卸载（技能、工具脚本、12306 MCP 挪进 _trash；保留 .env；注销 bundle）
  -h, --help           显示本帮助`

const argv = process.argv.slice(2)
const opt = { profile: null, skillsOnly: false, skillsDirs: [], no12306: false, noBilibili: false, noDianping: false, noBundle: false, pnpm: null, dryRun: false, uninstall: false }
for (let i = 0; i < argv.length; i++) {
  const a = argv[i]
  const val = () => {
    const v = argv[++i]
    if (!v) die(`${a} 后面要跟一个值`)
    return v
  }
  if (a === '-h' || a === '--help') {
    console.log(HELP)
    process.exit(0)
  } else if (a === '--profile') opt.profile = val()
  else if (a === '--skills-only') opt.skillsOnly = true
  else if (a === '--skills-dir') opt.skillsDirs.push(expandHome(val()))
  else if (a === '--no-12306') opt.no12306 = true
  else if (a === '--no-bilibili') opt.noBilibili = true
  else if (a === '--no-dianping') opt.noDianping = true
  else if (a === '--no-bundle') opt.noBundle = true
  else if (a === '--pnpm') opt.pnpm = expandHome(val())
  else if (a === '--dry-run') opt.dryRun = true
  else if (a === '--uninstall') opt.uninstall = true
  else die(`不认识的选项：${a}\n\n${HELP}`)
}
if (opt.skillsOnly) {
  opt.no12306 = true
  opt.noBilibili = true
  opt.noDianping = true
  opt.noBundle = true
}
if (opt.skillsDirs.length === 0) opt.skillsDirs.push(path.join(DSH_HOME, 'skills'))

// ── 小工具 ──────────────────────────────────────────────────────────
function expandHome(p) {
  return p === '~' || p.startsWith('~/') || p.startsWith('~\\') ? path.join(os.homedir(), p.slice(2)) : path.resolve(p)
}
function die(msg) {
  console.error(`\n❌ ${msg}`)
  process.exit(1)
}
const log = (s = '') => console.log(s)
const step = (n, s) => log(`\n[${n}] ${s}`)
const fwd = (p) => p.split(path.sep).join('/')
let warnings = 0
const warn = (s) => {
  warnings++
  log(`  ⚠️ ${s}`)
}

function onPath(cmd) {
  // Windows 上只认 PATHEXT 里的扩展名：nvm / npm 目录里同名的无扩展名文件是给 Git Bash 用的 sh 脚本，Node 执行不了
  const exts = IS_WIN ? (process.env.PATHEXT || '.EXE;.CMD;.BAT').split(';').filter(Boolean).map((e) => e.toLowerCase()) : ['']
  for (const dir of (process.env.PATH || '').split(path.delimiter)) {
    if (!dir) continue
    for (const ext of exts) {
      const p = path.join(dir, cmd + ext)
      try {
        if (fs.statSync(p).isFile()) return p
      } catch {}
    }
  }
  return null
}

/** 运行命令；Windows 上 .cmd/.bat 必须经 shell，这时手动给带空格的参数加引号。 */
function exec(cmd, args, { cwd, inherit = true, timeout } = {}) {
  const viaShell = IS_WIN && /\.(cmd|bat)$/i.test(cmd)
  const q = (s) => (/[\s"&|<>^]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)
  const r = viaShell
    ? spawnSync([cmd, ...args].map(q).join(' '), { cwd, shell: true, stdio: inherit ? 'inherit' : 'pipe', encoding: 'utf8', timeout, windowsHide: true })
    : spawnSync(cmd, args, { cwd, stdio: inherit ? 'inherit' : 'pipe', encoding: 'utf8', timeout, windowsHide: true })
  return { ok: r.status === 0, status: r.status, out: `${r.stdout || ''}${r.stderr || ''}`, error: r.error }
}

const trash = makeTrash(DSH_HOME, { dryRun: opt.dryRun })
const TRASH = trash.dir
const toTrash = (p, sub) => trash.move(p, sub)

function copyFile(src, dst) {
  if (opt.dryRun) return
  fs.mkdirSync(path.dirname(dst), { recursive: true })
  fs.copyFileSync(src, dst)
}

function readJson(p) {
  return JSON.parse(fs.readFileSync(p, 'utf8'))
}
function writeJson(p, data) {
  if (!opt.dryRun) fs.writeFileSync(p, JSON.stringify(data, null, 2) + '\n', 'utf8')
}

// ── 1. 工具脚本 ─────────────────────────────────────────────────────
function installAssets() {
  step(1, `工具脚本 → ${ASSETS_DST}`)
  const r = syncAssets({ root: ROOT, dest: ASSETS_DST, trash, dryRun: opt.dryRun })
  const will = opt.dryRun ? '将' : '已'
  log(`  新增 ${r.added}，更新 ${r.updated}，未变 ${r.same}${r.updated ? `（旧版本${will}挪到 ${path.join(TRASH, 'assets')}）` : ''}`)
  log(r.envCreated ? `  ${will}从模板生成 .env：${r.envPath}` : '  .env 已存在，保持不动')
  if (!opt.dryRun) {
    writeInstallRecord(ASSETS_DST, {
      name: BUNDLE,
      version: PKG.version,
      repo: fwd(ROOT),
      installedAt: new Date().toISOString(),
      mode: opt.skillsOnly ? 'skills-only' : 'full',
      skillsDirs: opt.skillsDirs.map(fwd),
    })
  }
}

// ── 2. 技能 ─────────────────────────────────────────────────────────
function installSkills() {
  step(2, '技能')
  for (const dir of opt.skillsDirs) {
    const r = syncSkills({ root: ROOT, dest: dir, trash, dryRun: opt.dryRun })
    log(`  ${dir}：${r.names.length} 个技能，新增 ${r.added}，更新 ${r.updated}，未变 ${r.same}`)

    // 途牛技能已随本仓库分发；若目标目录缺了（旧版或手动删除），再从 tuniu-cli 的 npm 包补一份兜底
    const tuniuDst = path.join(dir, 'tuniu-cli', 'SKILL.md')
    if (!fs.existsSync(tuniuDst)) {
      const root = npmRootGlobal()
      const tuniuSrc = root && path.join(root, 'tuniu-cli', 'SKILL.md')
      if (tuniuSrc && fs.existsSync(tuniuSrc)) {
        copyFile(tuniuSrc, tuniuDst)
        log(`  tuniu-cli 技能：已从 ${tuniuSrc} 复制`)
      } else log('  tuniu-cli 技能：目标目录缺失，且 npm 包里也没找到（先 npm install -g tuniu-cli，再重跑本脚本补上）')
    }
  }
}

let _npmRoot
function npmRootGlobal() {
  if (_npmRoot !== undefined) return _npmRoot
  const npm = onPath('npm')
  const r = npm ? exec(npm, ['root', '-g'], { inherit: false, timeout: 30000 }) : { ok: false }
  _npmRoot = r.ok ? r.out.trim().split(/\r?\n/).pop() : null
  return _npmRoot
}

// ── 3. 12306 MCP ────────────────────────────────────────────────────
function install12306() {
  step(3, `12306 MCP → ${MCP_DST}`)
  const entry = path.join(MCP_DST, 'build', 'index.js')
  if (fs.existsSync(entry) && fs.readFileSync(entry, 'utf8').includes('PATCHED (dsh-travel-planner)')) {
    log('  已安装（含预售期补丁），跳过')
    return
  }
  const git = onPath('git')
  const npm = onPath('npm')
  if (!git || !npm) {
    warn(`缺 ${!git ? 'git' : 'npm'}，跳过 12306 MCP。装好后重跑本脚本；不装也能用，只是查火车票要改用飞猪 flyai search-train`)
    return
  }
  if (opt.dryRun) {
    log(`  将：git clone ${MCP_REPO} → checkout 固定版本 → 打补丁 → npm ci（自动编译）`)
    return
  }
  if (fs.existsSync(MCP_DST)) log(`  旧目录挪到 ${toTrash(MCP_DST, 'tools')}`)
  const commit = fs.readFileSync(path.join(ROOT, 'vendor', '12306-mcp', 'UPSTREAM_COMMIT'), 'utf8').trim()
  const patch = path.join(ROOT, 'vendor', '12306-mcp', 'presale-guard.patch')
  fs.mkdirSync(path.dirname(MCP_DST), { recursive: true })
  const steps = [
    ['拉取上游源码', git, ['clone', '--quiet', MCP_REPO, MCP_DST]],
    [`切到固定版本 ${commit.slice(0, 7)}`, git, ['-C', MCP_DST, '-c', 'advice.detachedHead=false', 'checkout', '--quiet', commit]],
    ['打预售期补丁', git, ['-C', MCP_DST, 'apply', '--whitespace=nowarn', patch]],
    ['安装依赖并编译（npm ci，约 1–3 分钟）', npm, ['ci', '--no-audit', '--no-fund', '--loglevel=error']],
  ]
  for (const [title, cmd, args] of steps) {
    log(`  · ${title}`)
    const r = exec(cmd, args, { cwd: title.startsWith('安装') ? MCP_DST : undefined })
    if (!r.ok) {
      warn(`${title}失败。${title === '拉取上游源码' ? '国内访问 GitHub 不通时，先给 git 配代理（git config --global http.proxy http://127.0.0.1:端口）再重跑。' : ''}12306 MCP 没装好不影响其他功能，修好后重跑本脚本即可`)
      return
    }
  }
  if (fs.existsSync(entry) && fs.readFileSync(entry, 'utf8').includes('PATCHED (dsh-travel-planner)')) log('  ✅ 编译完成')
  else warn(`编译后没找到带补丁的 ${entry}，请到该目录手动运行 npm run build 看报错`)
}

// ── 4. Bilibili MCP ─────────────────────────────────────────────────
function installBilibili() {
  step(4, `Bilibili MCP → ${BILI_DST}`)
  const entry = path.join(BILI_DST, 'node_modules', '@xzxzzx', 'bilibili-mcp', 'dist', 'cli.js')
  if (fs.existsSync(entry)) {
    log('  已安装，跳过（升级请重跑：npm install --prefix "' + BILI_DST + '" ' + BILI_PKG + '）')
    return
  }
  const npm = onPath('npm')
  if (!npm) {
    warn('缺 npm，跳过 Bilibili MCP。装好后重跑本脚本；不装也能用，只是 B 站来源不可用')
    return
  }
  if (opt.dryRun) {
    log(`  将：npm install ${BILI_PKG} → ${BILI_DST}`)
    return
  }
  if (fs.existsSync(BILI_DST)) log(`  旧目录挪到 ${toTrash(BILI_DST, 'tools')}`)
  fs.mkdirSync(BILI_DST, { recursive: true })
  log(`  · npm install ${BILI_PKG}（约 10–30 秒）`)
  const r = exec(npm, ['install', '--no-audit', '--no-fund', '--loglevel=error', BILI_PKG], { cwd: BILI_DST })
  if (!r.ok) {
    warn('Bilibili MCP 安装失败。修好后重跑本脚本（或手动：npm install --prefix "' + BILI_DST + '" ' + BILI_PKG + '）；不影响其他功能')
    return
  }
  if (!fs.existsSync(entry)) {
    warn(`装完没找到 ${entry}，请到 ${BILI_DST} 检查 npm 输出`)
    return
  }
  log('  ✅ 已安装；登录态需要你本人在终端运行：node "' + entry + '" setup 扫码（脚本不碰 Cookie）')
}

// ── 5. 大众点评 MCP ─────────────────────────────────────────────────
function installDianping() {
  step(5, `大众点评 MCP → ${DP_DST}`)
  const entry = path.join(DP_DST, 'dist', 'index.js')
  const patch = path.join(ROOT, 'vendor', 'dianping-mcp', 'dianping-patch.patch')
  const patchHash = crypto.createHash('sha1').update(fs.readFileSync(patch)).digest('hex')
  if (fs.existsSync(entry) && readFileSyncSafe(path.join(DP_DST, '.patch-sha')).trim() === patchHash) {
    log('  已安装（补丁版本一致），跳过')
    return
  }
  const git = onPath('git')
  const npm = onPath('npm')
  if (!git || !npm) {
    warn(`缺 ${!git ? 'git' : 'npm'}，跳过大众点评 MCP。装好后重跑本脚本；不装也能用，只是查美食/本地商户评分改用高德 POI`)
    return
  }
  if (opt.dryRun) {
    log(`  将：git clone ${DP_REPO} → checkout 固定版本 → 打解析补丁 → npm ci → npm run build`)
    return
  }
  if (fs.existsSync(DP_DST)) log(`  旧目录挪到 ${toTrash(DP_DST, 'tools')}`)
  const commit = fs.readFileSync(path.join(ROOT, 'vendor', 'dianping-mcp', 'UPSTREAM_COMMIT'), 'utf8').trim()
  fs.mkdirSync(path.dirname(DP_DST), { recursive: true })
  const steps = [
    ['拉取上游源码', git, ['clone', '--quiet', DP_REPO, DP_DST]],
    [`切到固定版本 ${commit.slice(0, 7)}`, git, ['-C', DP_DST, '-c', 'advice.detachedHead=false', 'checkout', '--quiet', commit]],
    ['打页面解析补丁', git, ['-C', DP_DST, 'apply', '--whitespace=nowarn', patch]],
    ['安装依赖', npm, ['ci', '--no-audit', '--no-fund', '--loglevel=error'], DP_DST],
    ['编译', npm, ['run', 'build'], DP_DST],
  ]
  for (const [title, cmd, cmdArgs, cwd] of steps) {
    log(`  · ${title}`)
    const r = exec(cmd, cmdArgs, { cwd })
    if (!r.ok) {
      warn(`${title}失败。${title === '拉取上游源码' ? '国内访问 GitHub 不通时，先给 git 配代理（git config --global http.proxy http://127.0.0.1:端口）再重跑。' : ''}大众点评 MCP 没装好不影响其他功能，修好后重跑本脚本即可`)
      return
    }
  }
  if (fs.existsSync(entry)) {
    fs.writeFileSync(path.join(DP_DST, '.patch-sha'), `${patchHash}\n`)
    log(`  ✅ 已安装；登录需要你本人在终端运行：node "${path.join(DP_DST, 'dist', 'login.js')}" 扫码，然后回到终端按 Ctrl+C（脚本不碰 Cookie）`)
  }
  else warn(`编译后没找到 ${entry}，请到该目录手动运行 npm run build 看报错`)
}

function readFileSyncSafe(p) {
  try {
    return fs.readFileSync(p, 'utf8')
  } catch {
    return ''
  }
}

// ── 5. 注册 DSH bundle ──────────────────────────────────────────────
function profileDir() {
  const name = opt.profile || (fs.existsSync(path.join(DSH_HOME, 'profiles', 'desktop')) ? 'desktop' : fs.existsSync(path.join(DSH_HOME, 'profiles', 'web')) ? 'web' : null)
  if (!name) return { name: opt.profile || 'desktop', dir: null }
  return { name, dir: path.join(DSH_HOME, 'profiles', name) }
}

/** 只用 pnpm 管 profile 依赖（不动 dsh.profile.bundles，由 settleBundles 负责登记）。 */
function pnpmManager(dir) {
  const pnpmOnPath = onPath('pnpm')
  const pnpmJs = [
    opt.pnpm,
    process.env.DSH_DESKTOP_DIR && path.join(process.env.DSH_DESKTOP_DIR, 'resources', 'runtime', 'pnpm', 'bin', 'pnpm.cjs'),
    IS_WIN && process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs', 'DeepSeek Harness', 'resources', 'runtime', 'pnpm', 'bin', 'pnpm.cjs'),
    IS_WIN && path.join(process.env.ProgramFiles || 'C:/Program Files', 'DeepSeek Harness', 'resources', 'runtime', 'pnpm', 'bin', 'pnpm.cjs'),
    process.platform === 'darwin' && '/Applications/DeepSeek Harness.app/Contents/Resources/runtime/pnpm/bin/pnpm.cjs',
  ].filter(Boolean)
  if (opt.pnpm) {
    if (!fs.existsSync(opt.pnpm)) die(`--pnpm 指定的文件不存在：${opt.pnpm}`)
    return /\.c?js$/.test(opt.pnpm)
      ? { label: opt.pnpm, run: (args) => exec(process.execPath, [opt.pnpm, ...args], { cwd: dir }) }
      : { label: opt.pnpm, run: (args) => exec(opt.pnpm, args, { cwd: dir }) }
  }
  if (pnpmOnPath) return { label: 'pnpm', run: (args) => exec(pnpmOnPath, args, { cwd: dir }) }
  const js = pnpmJs.slice(1).find((p) => fs.existsSync(p))
  if (js) return { label: js, run: (args) => exec(process.execPath, [js, ...args], { cwd: dir }) }
  const npx = onPath('npx')
  if (npx) return { label: 'npx pnpm@11', run: (args) => exec(npx, ['--yes', 'pnpm@11', ...args], { cwd: dir }) }
  return null
}

/** 找一个能管 profile 插件的工具：dsh plugin（会自动登记 bundle）> pnpm。 */
function packageManager(profile, dir) {
  const dsh = onPath('dsh')
  // PATH 里的 dsh 未必是正在用的那一个（可能是旧版全局安装），版本不符会被它拒绝；
  // 所以 dsh plugin 只是首选，失败时 registerBundle 会退回 pnpmManager。
  if (dsh && onPath('pnpm')) return { label: 'dsh plugin', run: (args) => exec(dsh, ['plugin', '--profile', profile, ...args]) }
  return pnpmManager(dir)
}

/**
 * 改完依赖后，以「改之前的 bundles 列表」为底，只增删本项目的条目。
 * 不能交给 dsh plugin 自己登记：它会把 profile 里所有声明了 dsh.bundle 的依赖都启用，
 * 包括用户特意没启用的插件。
 */
function settleBundles(dir, before) {
  const file = path.join(dir, 'package.json')
  const pkg = readJson(file)
  const deps = pkg.dependencies || {}
  const next = before.filter((b) => b !== BUNDLE && !(LEGACY_BUNDLES.includes(b) && !deps[b]))
  if (deps[BUNDLE]) next.push(BUNDLE)
  if (JSON.stringify(next) !== JSON.stringify(pkg.dsh?.profile?.bundles || [])) {
    pkg.dsh = { ...pkg.dsh, profile: { ...pkg.dsh?.profile, bundles: next } }
    writeJson(file, pkg)
  }
}

function registerBundle() {
  const { name, dir } = profileDir()
  step(6, `注册 DSH bundle（profile：${name}）`)
  if (!dir || !fs.existsSync(path.join(dir, 'package.json'))) {
    warn(`没找到 DSH profile「${name}」（${path.join(DSH_HOME, 'profiles', name)}）。先打开一次 DSH 让它初始化，再重跑本脚本；用 dsh web 的加 --profile web`)
    return false
  }
  const pkg = readJson(path.join(dir, 'package.json'))
  const deps = pkg.dependencies || {}
  const beforeBundles = pkg.dsh?.profile?.bundles || []
  const spec = `link:${fwd(ROOT)}`
  const legacy = LEGACY_BUNDLES.filter((b) => deps[b])
  const already = deps[BUNDLE] === spec && (pkg.dsh?.profile?.bundles || []).includes(BUNDLE) && legacy.length === 0
  if (already && fs.existsSync(path.join(dir, 'node_modules', BUNDLE, 'package.json'))) {
    log(`  已登记：${BUNDLE} → ${spec}`)
    return true
  }
  if (opt.dryRun) {
    if (legacy.length) log(`  将移除旧版：${legacy.join(', ')}`)
    log(`  将执行：plugin add ${spec}`)
    return true
  }
  let pm = packageManager(name, dir)
  if (!pm) {
    warn('找不到 dsh / pnpm / npx。用 --pnpm 指定 DSH 桌面版自带的 pnpm（<DSH 安装目录>/resources/runtime/pnpm/bin/pnpm.cjs）后重跑')
    return false
  }
  log(`  使用 ${pm.label}（建议先完全退出 DSH，避免 Windows 上文件被占用）`)
  // dsh plugin 会拿 PATH 里那个 dsh 的版本去比对 engines.dsh，旧版全局安装会直接拒绝；
  // 退回 pnpm 只装依赖，bundles 登记仍由 settleBundles 完成。
  const runPm = (args) => {
    const r = pm.run(args)
    if (r.ok || pm.label !== 'dsh plugin') return r
    const alt = pnpmManager(dir)
    if (!alt) return r
    log(`  dsh plugin 失败（PATH 里的 dsh 可能和运行中的 DSH 版本不同），改用 ${alt.label} 直接装依赖`)
    pm = alt
    return alt.run(args)
  }
  if (legacy.length) {
    log(`  · 移除旧版 ${legacy.join(', ')}（同一个 agent，换了包名）`)
    if (!runPm(['remove', ...legacy]).ok) {
      settleBundles(dir, beforeBundles)
      warn('移除旧版失败；两个版本同时启用会冲突，请在 DSH 插件管理里手动移除旧版后重跑')
      return false
    }
  }
  log(`  · 添加 ${spec}`)
  const added = runPm(['add', spec]).ok
  settleBundles(dir, beforeBundles)
  if (!added) {
    warn('pnpm add 失败（看上面的报错）。可以在 DSH 的终端里手动运行：dsh plugin --profile ' + name + ' add ' + spec)
    return false
  }
  const after = readJson(path.join(dir, 'package.json'))
  if (after.dependencies?.[BUNDLE] && after.dsh?.profile?.bundles?.includes(BUNDLE)) {
    log('  ✅ 已登记为 DSH bundle')
    return true
  }
  warn(`依赖装上了，但 ${BUNDLE} 没进 dsh.profile.bundles，请检查 ${path.join(dir, 'package.json')}`)
  return false
}

// ── 卸载 ────────────────────────────────────────────────────────────
function uninstall() {
  log(`卸载旅行专家${opt.dryRun ? '（演练，不改文件）' : ''}`)
  const { name, dir } = profileDir()
  if (!opt.noBundle && dir && fs.existsSync(path.join(dir, 'package.json'))) {
    const before = readJson(path.join(dir, 'package.json'))
    const deps = before.dependencies || {}
    const present = [BUNDLE, ...LEGACY_BUNDLES].filter((b) => deps[b])
    if (present.length) {
      step(1, `从 profile「${name}」移除 ${present.join(', ')}`)
      const pm = opt.dryRun ? null : packageManager(name)
      if (!opt.dryRun && (!pm || !pm.run(['remove', ...present]).ok)) warn('移除失败，请在 DSH 插件管理里手动移除')
      if (!opt.dryRun) settleBundles(dir, (before.dsh?.profile?.bundles || []).filter((b) => !present.includes(b)))
    }
  }
  step(2, '技能与工具脚本挪进 _trash')
  const names = fs.readdirSync(path.join(ROOT, 'skills'))
  for (const d of opt.skillsDirs) for (const n of names) {
    const p = path.join(d, n)
    if (fs.existsSync(p)) log(`  ${p} → ${toTrash(p, 'skills')}`)
  }
  if (fs.existsSync(ASSETS_DST)) {
    for (const n of fs.readdirSync(ASSETS_DST)) {
      if (KEEP.has(n) && n !== '.install.json') continue
      toTrash(path.join(ASSETS_DST, n), 'assets')
    }
    log(`  工具脚本已挪走；保留了 ${path.join(ASSETS_DST, '.env')}（你的 Key），不需要可自行删除`)
  }
  if (!opt.no12306 && fs.existsSync(MCP_DST)) log(`  12306 MCP → ${toTrash(MCP_DST, 'tools')}`)
  if (!opt.noBilibili && fs.existsSync(BILI_DST)) log(`  Bilibili MCP → ${toTrash(BILI_DST, 'tools')}（你的 B 站登录态在 ~/.bilibili-mcp，不在这里，不会被动）`)
  if (!opt.noDianping && fs.existsSync(DP_DST)) log(`  大众点评 MCP → ${toTrash(DP_DST, 'tools')}（你的点评登录态在 ~/.dianping-mcp，不在这里，不会被动）`)
  log(`\n完成。挪走的东西都在 ${TRASH}，确认不要了再删。重启 DSH 生效。`)
}

// ── 主流程 ──────────────────────────────────────────────────────────
const major = Number(process.versions.node.split('.')[0])
if (major < 22) die(`需要 Node.js 22 或更新（当前 ${process.version}）：https://nodejs.org/`)
if (opt.uninstall) {
  uninstall()
  process.exit(0)
}

log(`旅行专家 ${PKG.version} 安装${opt.skillsOnly ? '（仅技能 + 工具脚本）' : ''}${opt.dryRun ? '（演练，不改文件）' : ''}`)
log(`  仓库：${ROOT}`)
log(`  DSH 目录：${DSH_HOME}`)

installAssets()
installSkills()
if (opt.no12306) log('\n[3] 12306 MCP：跳过')
else install12306()
if (opt.noBilibili) log('\n[4] Bilibili MCP：跳过')
else installBilibili()
if (opt.noDianping) log('\n[5] 大众点评 MCP：跳过')
else installDianping()
let registered = false
if (opt.noBundle) log('\n[6] DSH bundle：跳过')
else registered = registerBundle()

step(7, '环境自检')
let doctorOk = false
if (opt.dryRun) log('  （演练模式跳过）')
else doctorOk = exec(process.execPath, [path.join(ASSETS_DST, 'doctor.mjs')]).ok

log('\n──────────────── 接下来 ────────────────')
const todo = []
if (!doctorOk && !opt.dryRun) todo.push(`按上面自检报告把缺的 Key 填进 ${path.join(ASSETS_DST, '.env')}（填完运行 node "${path.join(ASSETS_DST, 'doctor.mjs')}" 复查）`)
if (registered) {
  todo.push('完全退出 DSH 再打开（桌面版：托盘图标右键退出；只关窗口不算）')
  todo.push('新建会话，模式选「旅行专家」，说一句「帮我规划国庆去成都 3 天，从上海出发，2 个人，预算 5000」试试')
} else if (opt.skillsOnly) {
  todo.push(`技能已装到：${opt.skillsDirs.join('、')}`)
  todo.push('在你的 agent 里说「用 travel-planning 技能帮我规划一次旅行」即可；train-booking 技能需要另外接入 12306 MCP（见 docs/INSTALL.md）')
}
todo.forEach((t, i) => log(`${i + 1}. ${t}`))
if (warnings) log(`\n有 ${warnings} 条警告，见上方 ⚠️。`)
if (trash.used) log(`被替换的旧文件在：${TRASH}`)
