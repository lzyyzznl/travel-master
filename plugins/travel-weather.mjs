/**
 * travel-weather — 中国气象局公开天气接口（weather.cma.cn）的本地工具。
 *
 * 数据来源：中国气象局公共气象服务中心 weather.cma.cn 的公开 JSON 接口：
 *   - /api/station          全国气象站列表（用于城市 → 站点匹配）
 *   - /api/now/<stationId>  实况（温度/体感/湿度/风/气压/降水）+ 生效预警
 *   - /api/weather/<id>     7 天逐日预报（高低温、昼夜天气、风向风力）
 * 无需 Key。仅用于中国境内；境外天气按 travel-constraints 的规则走 Open-Meteo。
 *
 * This is an AGENT-PLANE local plugin: it registers the `weather` tool on the
 * host `tools` registry and publishes nothing.
 */

/** Cordis plugin name used by loader diagnostics. */
export const name = 'travel-weather'

/** The tools registry must exist before the tool can register. */
export const inject = ['tools']

const BASE = 'https://weather.cma.cn'
const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  Referer: 'https://weather.cma.cn/',
  Accept: 'application/json, text/plain, */*',
}
const REQUEST_TIMEOUT_MS = 15_000
const STATION_CACHE_TTL_MS = 12 * 60 * 60_000
const MAX_NEAREST_DISTANCE_KM = 500
const SOURCE = '中国气象局 weather.cma.cn'

/** 站点列表缓存：气象站变化很慢，12 小时内重复查询不再拉 290KB 列表。 */
let stationCache = null

function normalizeName(value) {
  return String(value ?? '')
    .trim()
    .replace(/\s+/g, '')
    .replace(/(特别行政区|自治州|地区|盟|市|县|区)$/u, '')
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const rad = (d) => (d * Math.PI) / 180
  const dLat = rad(lat2 - lat1)
  const dLon = rad(lon2 - lon1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

async function requestJson(path, exec) {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  const signal = exec?.signal ? AbortSignal.any([exec.signal, timeout]) : timeout
  let response
  try {
    response = await fetch(new URL(path, BASE), { headers: HEADERS, signal })
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
      throw new Error('weather.cma.cn 请求超时，请稍后重试')
    }
    throw new Error(`weather.cma.cn 请求失败：${error?.message ?? String(error)}`)
  }
  if (!response.ok) throw new Error(`weather.cma.cn 返回 HTTP ${response.status}`)
  const body = await response.json()
  if (body?.code !== 0) throw new Error(`weather.cma.cn 返回异常：${body?.msg ?? '未知错误'}`)
  return body
}

async function getStations(exec) {
  if (stationCache && Date.now() - stationCache.at < STATION_CACHE_TTL_MS) return stationCache.data
  const body = await requestJson('/api/station', exec)
  if (!Array.isArray(body.data) || body.data.length === 0) {
    throw new Error('weather.cma.cn 站点列表为空，无法按城市匹配；可改用 stationId 查询')
  }
  stationCache = { at: Date.now(), data: body.data }
  return body.data
}

/** 给中国气象局站点打分：优先精确站名，其次所在城市/区县名；同分时地级站优先。 */
function scoreStation(station, query) {
  const q = normalizeName(query)
  if (!q) return 0
  const stationName = normalizeName(station.name)
  const locationParts = String(station.location ?? '')
    .split(/[,，]/)
    .map(normalizeName)
    .filter(Boolean)
  let score = 0
  if (stationName === q) score = 1000
  else if (locationParts.includes(q)) score = 900
  else if (stationName.startsWith(q)) score = 750
  else if (stationName.includes(q)) score = 600
  else if (locationParts.some((part) => part.startsWith(q) || part.includes(q))) score = 350
  if (score === 0) return 0
  if (station.level === 0) score += 100
  else if (station.level === 1) score += 80
  else if (station.level === 2) score += 40
  return score
}

function describeCandidate(station) {
  return `${station.name}（${station.stationid}，${station.location}）`
}

/** 依据输入（siteId / 经纬度 / 地名）确定唯一站点，并给出相近候选。 */
async function resolveStation(args, exec) {
  const stationId = typeof args.stationId === 'string' ? args.stationId.trim() : ''
  if (stationId) {
    if (!/^[0-9A-Za-z_-]+$/.test(stationId)) throw new Error('stationId 只能是站点编号（如 54511）')
    return { stationId, candidates: [], distanceKm: undefined }
  }

  const hasLat = args.lat !== undefined && args.lat !== null
  const hasLon = args.lon !== undefined && args.lon !== null
  if (hasLat !== hasLon) throw new Error('lat 和 lon 必须同时提供')
  const stations = await getStations(exec)

  if (hasLat) {
    const lat = Number(args.lat)
    const lon = Number(args.lon)
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      throw new Error('lat / lon 不是有效经纬度')
    }
    const ranked = stations
      .filter((station) => Number.isFinite(station.lat) && Number.isFinite(station.lon))
      .map((station) => ({ station, km: haversineKm(lat, lon, station.lat, station.lon) }))
      .sort((a, b) => a.km - b.km)
    if (ranked.length === 0) throw new Error('没有可用的气象站坐标数据')
    if (ranked[0].km > MAX_NEAREST_DISTANCE_KM) {
      throw new Error(
        `最近的中国气象局站点是 ${ranked[0].station.name}（约 ${Math.round(ranked[0].km)} km 外）。` +
          '这个位置可能在中国境外，境外天气请改用 Open-Meteo（web_fetch）。',
      )
    }
    return {
      stationId: ranked[0].station.stationid,
      candidates: ranked.slice(1, 4).map(({ station, km }) => `${describeCandidate(station)}，约 ${Math.round(km)} km`),
      distanceKm: Math.round(ranked[0].km),
    }
  }

  const city = typeof args.city === 'string' ? args.city.trim() : ''
  if (!city) throw new Error('请提供 city、stationId 或 lat+lon 之一')
  const q = normalizeName(city)
  const scored = stations
    .map((station) => ({ station, score: scoreStation(station, city) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
  if (scored.length === 0) {
    throw new Error(
      `没有找到与「${city}」匹配的中国气象局站点。可换成附近县城名、站点编号，或景区 POI 的经纬度；` +
        '境外地点请改用 Open-Meteo（web_fetch）。',
    )
  }
  const top = scored[0]
  const nextScore = scored[1]?.score ?? 0
  const isExactName = normalizeName(top.station.name) === q
  const candidates =
    isExactName && top.score - nextScore >= 100
      ? []
      : scored
          .slice(1, 4)
          .map(({ station }) => describeCandidate(station))
  return { stationId: top.station.stationid, candidates, distanceKm: undefined }
}

function alarmText(alarm) {
  if (typeof alarm === 'string') return alarm
  if (!alarm || typeof alarm !== 'object') return String(alarm)
  const title = alarm.title ?? alarm.name ?? JSON.stringify(alarm)
  return alarm.effective ? `${title}（${alarm.effective} 发布）` : title
}

export function apply(ctx) {
  ctx.tools.register({
    name: 'weather',
    description: [
      '查询中国气象局的实况与未来 7 天逐日预报，并附带生效中的气象预警。',
      '* 数据来自中国气象局公共气象服务中心 weather.cma.cn（无需 Key）；仅覆盖中国境内。',
      '* city：中文城市/县城/站点名（如 北京、安图、崇礼），自动匹配 CMA 站点；景区等小地名可改用 lat+lon，或附近县城名。',
      '* stationId：CMA 站点编号（如 54511）；与 city、lat+lon 任选其一。',
      '* lat + lon：按最近的中国气象局站点查询（结果会标注距离）；境外地点请改用 Open-Meteo（web_fetch）。',
      '* days：返回 1–7 天，默认 7。',
      '* 返回：当前实况（含体感、湿度、风、气压、降水）、逐日高低温与昼夜天气/风力、生效预警、站点与更新时间。',
      '* 预警与临期变化以中央气象台、当地气象台最新发布为准；山区/景区与城区可能有差异，出发前 24 小时应复查。',
    ].join('\n'),
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        city: { type: 'string', description: '中文城市/县城/站点名，如 北京、安图、崇礼。' },
        stationId: { type: 'string', description: '中国气象局站点编号，如 54511。' },
        lat: { type: 'number', description: '目标纬度；需与 lon 同时提供，自动取最近气象站。' },
        lon: { type: 'number', description: '目标经度；需与 lat 同时提供，自动取最近气象站。' },
        days: { type: 'integer', minimum: 1, maximum: 7, description: '返回未来几天，默认 7。' },
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          stationId: { type: 'string' },
          location: { type: 'string' },
          path: { type: 'string' },
          distanceKm: { type: 'number' },
          now: {
            type: 'object',
            additionalProperties: false,
            properties: {
              condition: { type: 'string' },
              temperature: { type: 'number' },
              feelsLike: { type: 'number' },
              humidity: { type: 'number' },
              windDirection: { type: 'string' },
              windScale: { type: 'string' },
              windSpeed: { type: 'number' },
              pressure: { type: 'number' },
              precipitation: { type: 'number' },
              time: { type: 'string' },
            },
            required: [
              'condition',
              'temperature',
              'feelsLike',
              'humidity',
              'windDirection',
              'windScale',
              'windSpeed',
              'pressure',
              'precipitation',
              'time',
            ],
          },
          daily: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                date: { type: 'string' },
                high: { type: 'number' },
                low: { type: 'number' },
                dayText: { type: 'string' },
                nightText: { type: 'string' },
                dayWindDirection: { type: 'string' },
                dayWindScale: { type: 'string' },
                nightWindDirection: { type: 'string' },
                nightWindScale: { type: 'string' },
              },
              required: [
                'date',
                'high',
                'low',
                'dayText',
                'nightText',
                'dayWindDirection',
                'dayWindScale',
                'nightWindDirection',
                'nightWindScale',
              ],
            },
          },
          alarms: { type: 'array', items: { type: 'string' } },
          updated: { type: 'string' },
          source: { type: 'string' },
          note: { type: 'string' },
          candidates: { type: 'array', items: { type: 'string' } },
        },
        required: ['stationId', 'location', 'path', 'now', 'daily', 'alarms', 'updated', 'source', 'note', 'candidates'],
      },
      render: (_args, value) => {
        const lines = []
        const distance = Number.isFinite(value.distanceKm) ? `，距目标约 ${value.distanceKm} km` : ''
        lines.push(`【${value.source}】${value.location}（站点 ${value.stationId}${distance}）`)
        lines.push(
          `实况 ${value.now.time}：${value.now.condition || '—'}，${value.now.temperature}℃（体感 ${value.now.feelsLike}℃），` +
            `湿度 ${value.now.humidity}%，${value.now.windDirection} ${value.now.windScale}（${value.now.windSpeed} m/s），` +
            `气压 ${value.now.pressure} hPa，降水 ${value.now.precipitation} mm`,
        )
        for (const day of value.daily) {
          lines.push(
            `${day.date}：白天${day.dayText} / 夜间${day.nightText}，${day.low}~${day.high}℃，` +
              `白天${day.dayWindDirection}${day.dayWindScale}，夜间${day.nightWindDirection}${day.nightWindScale}`,
          )
        }
        lines.push(value.alarms.length ? `生效预警：${value.alarms.join('；')}` : '生效预警：当前无')
        if (value.candidates.length) lines.push(`其他候选站点：${value.candidates.join('；')}`)
        lines.push(`更新：${value.updated}。${value.note}`)
        return [{ type: 'text', text: lines.join('\n') }]
      },
    },
    async execute(args, exec) {
      const days = args.days === undefined || args.days === null ? 7 : Number(args.days)
      if (!Number.isInteger(days) || days < 1 || days > 7) {
        throw new Error('weather: days 必须是 1–7 的整数')
      }
      const resolved = await resolveStation(args, exec)
      const id = encodeURIComponent(resolved.stationId)
      const [nowBody, dailyBody] = await Promise.all([
        requestJson(`/api/now/${id}`, exec),
        requestJson(`/api/weather/${id}`, exec),
      ])
      const nowData = nowBody.data ?? {}
      const dailyData = dailyBody.data ?? {}
      const location = dailyData.location ?? nowData.location ?? {}
      const now = nowData.now ?? {}
      const daily = (Array.isArray(dailyData.daily) ? dailyData.daily : []).slice(0, days)
      if (daily.length === 0) throw new Error('weather.cma.cn 没有返回逐日预报')
      const alarms = (Array.isArray(nowData.alarm) ? nowData.alarm : []).map(alarmText)
      const noteParts = [
        '中国气象局站点预报；山区、景区与城区天气可能有差异，临期变化与预警以中央气象台/当地气象台最新发布为准，出发前 24 小时请复查。',
      ]
      if (Number.isFinite(resolved.distanceKm)) noteParts.push(`站点按最近的中国气象局气象站选取（距目标约 ${resolved.distanceKm} km）。`)
      if (alarms.length) noteParts.push('当前有生效预警，请以原文为准并据此调整行程。')
      const value = {
        stationId: String(location.id ?? resolved.stationId),
        location: String(location.name ?? ''),
        path: String(location.path ?? ''),
        ...(Number.isFinite(resolved.distanceKm) ? { distanceKm: resolved.distanceKm } : {}),
        now: {
          condition: String(daily[0]?.dayText ?? ''),
          temperature: Number(now.temperature),
          feelsLike: Number(now.feelst),
          humidity: Number(now.humidity),
          windDirection: String(now.windDirection ?? ''),
          windScale: String(now.windScale ?? ''),
          windSpeed: Number(now.windSpeed),
          pressure: Number(now.pressure),
          precipitation: Number(now.precipitation),
          time: String(nowData.lastUpdate ?? ''),
        },
        daily: daily.map((day) => ({
          date: String(day.date ?? ''),
          high: Number(day.high),
          low: Number(day.low),
          dayText: String(day.dayText ?? ''),
          nightText: String(day.nightText ?? ''),
          dayWindDirection: String(day.dayWindDirection ?? ''),
          dayWindScale: String(day.dayWindScale ?? ''),
          nightWindDirection: String(day.nightWindDirection ?? ''),
          nightWindScale: String(day.nightWindScale ?? ''),
        })),
        alarms,
        updated: `实况 ${nowData.lastUpdate ?? '—'}；预报 ${dailyData.lastUpdate ?? '—'}`,
        source: SOURCE,
        note: noteParts.join(''),
        candidates: resolved.candidates,
      }
      return value
    },
  })
}
