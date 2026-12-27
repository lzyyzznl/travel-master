#!/usr/bin/env python3
# ──────────────────────────────────────────────────────────────────────
#  小红书视频 → 文字（字幕优先，音频转写兜底）
#
#  输入是 mcp__xiaohongshu-mcp__get_feed_detail 返回的 URL：
#    · 字幕：video.subtitles["zh-CN"][i].url（或 "source"）—— 免费、秒回，优先用
#    · 视频：video.media.stream.EF4[i].masterUrl —— 没字幕轨时，抽音轨走 DeepSeek ASR
#
#  用法：
#    python3 xhs-video-text.py "<srt 或 mp4 的签名 URL>" [-o out.md]
#         -o out.md          写到指定文件（默认写到 ./_tmp/xhs-asr/<名字>.md）
#         --json             只打印结构化结果（给程序读）
#         --chunk 110        音频分段秒数（DeepSeek 上限 120 秒，默认 110）
#
#  依赖：
#    · mp4 路线：Python 包 requests、imageio-ffmpeg（或 PATH 里的 ffmpeg）
#      python3 -m pip install --user --break-system-packages imageio-ffmpeg
#    · 密钥：DEEPSEEK_API_KEY（读环境变量；没有就读同目录的 .env）
#      https://platform.deepseek.com/api_keys —— 按音频时长计费，¥0.78/小时
#
#  已知限制：
#    · DeepSeek ASR 一次最多 120 秒、8 MiB，所以长视频会分段识别再拼接；
#      时间戳只能按分段边界估算（接口不返回逐句时间戳）
#    · 字幕（srt）自带时间轴，比音频转写准 —— 有字幕就别走音频
# ──────────────────────────────────────────────────────────────────────
import argparse
import hashlib
import json
import os
import re
import shutil
import sys
import time
import wave
from pathlib import Path
from urllib.parse import urlparse

import requests

HERE = Path(__file__).resolve().parent
ASR_URL = 'https://api.deepseek.com/v1/tools/asr'
SRT_RE = re.compile(r'\.srt(?:$|\?)', re.I)
UA = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36'}


def env_or_file(name):
    v = os.environ.get(name, '').strip()
    if v:
        return v
    envf = HERE / '.env'
    if envf.exists():
        for line in envf.read_text(encoding='utf-8').splitlines():
            line = line.strip()
            if line.startswith('#') or '=' not in line:
                continue
            k, val = line.split('=', 1)
            if k.strip() == name:
                return val.strip().strip('"').strip("'")
    return ''


def find_ffmpeg():
    exe = shutil.which('ffmpeg')
    if exe:
        return exe
    try:
        from imageio_ffmpeg import get_ffmpeg_exe
        return get_ffmpeg_exe()
    except Exception:
        return None


def download(url, dest, what):
    print(f'↓ 下载{what}…', file=sys.stderr)
    r = requests.get(url, headers=UA, stream=True, timeout=60)
    r.raise_for_status()
    with open(dest, 'wb') as f:
        for chunk in r.iter_content(1 << 20):
            f.write(chunk)
    size = dest.stat().st_size
    if size == 0:
        raise SystemExit(f'下载{what}失败：0 字节')
    print(f'  已存 {dest}（{size / 1024 / 1024:.1f} MB）', file=sys.stderr)
    return dest


# ── 字幕路径 ─────────────────────────────────────────────────────────
def srt_time(t):
    h, m, rest = t.split(':')
    s = rest.replace(',', '.')
    return int(h) * 3600 + int(m) * 60 + float(s)


def parse_srt(text):
    cues = []
    for block in re.split(r'\n\s*\n', text.strip()):
        lines = [l.strip() for l in block.strip().splitlines() if l.strip()]
        ti = next((i for i, l in enumerate(lines) if '-->' in l), None)
        if ti is None:
            continue
        a, b = [x.strip() for x in lines[ti].split('-->')[:2]]
        body = ' '.join(lines[ti + 1:]).replace('[话题]', '')
        if body:
            cues.append({'start': srt_time(a), 'end': srt_time(b), 'text': body})
    return cues


def join_text(parts):
    out = ''
    for p in parts:
        p = p.strip()
        if not p:
            continue
        if out and re.search(r'[A-Za-z0-9]$', out) and re.match(r'[A-Za-z0-9]', p):
            out += ' '
        out += p
    return out


def fmt_t(sec):
    sec = int(round(sec))
    return f'{sec // 60:02d}:{sec % 60:02d}'


def from_srt(raw):
    cues = parse_srt(raw)
    if not cues:
        raise SystemExit('字幕文件解析不到内容，可能不是标准 srt')
    # 去掉相邻重复句（自动字幕常有重复）
    dedup = []
    for c in cues:
        if dedup and dedup[-1]['text'] == c['text']:
            dedup[-1]['end'] = c['end']
        else:
            dedup.append(c)
    full = join_text([c['text'] for c in dedup])
    lines = [f'- [{fmt_t(c["start"])}] {c["text"]}' for c in dedup]
    return {
        'kind': 'subtitle',
        'duration': dedup[-1]['end'] if dedup else 0,
        'segments': [{'start': c['start'], 'end': c['end'], 'text': c['text']} for c in dedup],
        'text': full,
        'lines': lines,
    }


# ── 音频路径 ─────────────────────────────────────────────────────────
def extract_wav(mp4, wav, ffmpeg):
    cmd = [ffmpeg, '-y', '-loglevel', 'error', '-i', str(mp4), '-vn',
           '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', str(wav)]
    import subprocess
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0 or not wav.exists() or wav.stat().st_size <= 44:
        raise SystemExit(f'ffmpeg 抽音轨失败：{(r.stderr or "").strip()[:500] or "视频里可能没有音轨"}')
    return wav


def split_wav(wav, outdir, chunk_sec):
    """把 16k 单声道 wav 按 chunk_sec 切成若干段，返回 [(path, start_sec, end_sec)]。"""
    with wave.open(str(wav), 'rb') as w:
        params = w.getparams()
        rate = params.framerate
        total = params.nframes
        step = int(chunk_sec * rate)
        parts = []
        for i, start in enumerate(range(0, total, step)):
            w.setpos(start)
            frames = w.readframes(min(step, total - start))
            p = outdir / f'chunk-{i:02d}.wav'
            with wave.open(str(p), 'wb') as o:
                o.setnchannels(params.nchannels)
                o.setsampwidth(params.sampwidth)
                o.setframerate(rate)
                o.writeframes(frames)
            parts.append((p, start / rate, min(total, start + step) / rate))
    return parts


def transcribe(wav_file, key, retries=3):
    for attempt in range(1, retries + 1):
        try:
            with open(wav_file, 'rb') as f:
                r = requests.post(
                    ASR_URL,
                    headers={'Authorization': f'Bearer {key}'},
                    files={'file': (wav_file.name, f, 'audio/wav')},
                    timeout=180,
                )
            if r.status_code == 200:
                body = r.json()
                return body.get('text', '').strip(), int(body.get('duration_ms') or 0)
            if r.status_code == 401:
                raise SystemExit('DeepSeek 返回 401：DEEPSEEK_API_KEY 无效或已过期（检查 .env）')
            if r.status_code == 429 and attempt == retries:
                raise SystemExit('DeepSeek 返回 429：请求过多，稍后再试')
            if r.status_code == 413:
                raise SystemExit('DeepSeek 返回 413：音频段超过 8 MiB，把 --chunk 调小')
            msg = f'HTTP {r.status_code} {r.text[:300]}'
        except requests.RequestException as e:
            msg = f'网络错误 {e}'
        if attempt < retries and (msg.startswith('HTTP 429') or msg.startswith('HTTP 5') or msg.startswith('网络')):
            time.sleep(2 * attempt)
            continue
        raise SystemExit(f'DeepSeek ASR 失败：{msg}')
    raise SystemExit('DeepSeek ASR 失败')


def from_mp4(mp4, workdir, key, chunk_sec):
    ffmpeg = find_ffmpeg()
    if not ffmpeg:
        raise SystemExit('找不到 ffmpeg：运行 python3 -m pip install --user --break-system-packages imageio-ffmpeg（或系统里装 ffmpeg）')
    wav = extract_wav(mp4, workdir / 'audio-16k.wav', ffmpeg)
    parts = split_wav(wav, workdir, chunk_sec)
    segs = []
    for p, start, end in parts:
        print(f'… ASR 第 {len(segs) + 1}/{len(parts)} 段（{fmt_t(start)}–{fmt_t(end)}）', file=sys.stderr)
        text, _ = transcribe(p, key)
        if text:
            segs.append({'start': start, 'end': end, 'text': text})
    if not segs:
        raise SystemExit('ASR 没有返回文字（视频里可能没有语音）')
    full = join_text([s['text'] for s in segs])
    return {
        'kind': 'asr',
        'duration': segs[-1]['end'],
        'segments': segs,
        'text': full,
        'lines': [f'- [{fmt_t(s["start"])}–{fmt_t(s["end"])}] {s["text"]}' for s in segs],
    }


def render(result, source_name):
    title = '# 小红书视频文字稿\n'
    if result['kind'] == 'subtitle':
        src = '小红书字幕（srt，自带时间轴）'
    else:
        src = 'DeepSeek ASR 音频转写（时间戳按分段估算）'
    head = (f'- 来源：{src}\n'
            f'- 文件：{source_name}\n'
            f'- 时长：{fmt_t(result["duration"])} · {len(result["segments"])} 段\n')
    body = ('\n## 全文\n\n' + result['text'] + '\n\n'
            '## 分段\n\n' + '\n'.join(result['lines']) + '\n')
    return title + head + body


def main():
    ap = argparse.ArgumentParser(description='小红书视频 → 文字（字幕优先，音频转写兜底）')
    ap.add_argument('url', help='get_feed_detail 返回的字幕(.srt)或视频(.mp4)签名 URL（.NET 转义的 & 要还原成 &）')
    ap.add_argument('-o', '--out', help='输出 Markdown 文件路径（默认 ./_tmp/xhs-asr/<名字>.md）')
    ap.add_argument('--json', action='store_true', help='只打印 JSON 结果')
    ap.add_argument('--chunk', type=int, default=110, help='音频分段秒数（DeepSeek 上限 120，默认 110）')
    args = ap.parse_args()

    url = args.url.strip()
    if not url.startswith('http'):
        raise SystemExit('参数应是 http(s) 的签名 URL（来自 get_feed_detail 的 subtitles / masterUrl）')
    base = os.path.basename(urlparse(url).path) or hashlib.sha1(url.encode()).hexdigest()[:12]
    workdir = Path('_tmp') / 'xhs-asr'
    workdir.mkdir(parents=True, exist_ok=True)

    if SRT_RE.search(url) or '.srt' in base:
        dest = workdir / base
        if not dest.exists():
            download(url, dest, '字幕')
        result = from_srt(dest.read_text(encoding='utf-8', errors='replace'))
    else:
        dest = workdir / base
        if not dest.exists():
            download(url, dest, '视频')
        key = env_or_file('DEEPSEEK_API_KEY')
        if not key:
            raise SystemExit('缺 DEEPSEEK_API_KEY：填进 ~/.dsh/preset-assets/travel-planner/.env（申请：https://platform.deepseek.com/api_keys）')
        result = from_mp4(dest, workdir, key, max(10, min(args.chunk, 118)))

    out = Path(args.out) if args.out else workdir / (dest.stem + '.md')
    out.parent.mkdir(parents=True, exist_ok=True)
    md = render(result, dest.name)
    out.write_text(md, encoding='utf-8')
    if args.json:
        print(json.dumps({'out': str(out), **result}, ensure_ascii=False))
    else:
        print(md)
        print(f'\n已写入 {out}', file=sys.stderr)


if __name__ == '__main__':
    main()
