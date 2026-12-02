// audio-src/<曲ID>/<file>.wav を、前後にループの端を足した配信用の音源に変換する。
//
//   npm run mixer:audio                      全曲を既定の形式で変換
//   npm run mixer:audio -- --song a1         1 曲だけ
//   npm run mixer:audio -- --format m4a,mp3  形式を指定(m4a / mp3 / flac)

import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { AUDIO_EXTENSION, PREROLL_SECONDS, songs } from '../src/app/mixer/catalog.ts'
import { loopSeconds } from '../src/app/mixer/timing.ts'
import { buildWav, parseWav } from './mixer-wav.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const sourceDir = join(root, 'audio-src')
const outputDir = join(root, 'public', 'mixer', 'audio')

/** 1 周の長さと WAV の長さのずれとして許す量(フレーム) */
const TOLERANCE_FRAMES = 2

const ENCODERS = {
  m4a: ['-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart'],
  mp3: ['-c:a', 'libmp3lame', '-q:a', '2'],
  flac: ['-c:a', 'flac'],
}

const option = (name) => {
  const index = process.argv.indexOf(`--${name}`)
  return index < 0 ? undefined : process.argv[index + 1]
}

const formats = (option('format') ?? AUDIO_EXTENSION).split(',').map((value) => value.trim())
const unknown = formats.filter((format) => !(format in ENCODERS))
if (unknown.length > 0) {
  console.error(`対応していない形式です: ${unknown.join(', ')}(使えるのは ${Object.keys(ENCODERS).join(' / ')})`)
  process.exit(1)
}

const only = option('song')
const targets = only ? songs.filter((song) => song.id === only) : songs
if (targets.length === 0) {
  console.error(`曲が見つかりません: ${only}`)
  process.exit(1)
}

/**
 * WAV から最後の 1 周を取り出し、前後にループの端を足す
 */
const pad = (wav, seconds) => {
  const loopFrames = seconds * wav.sampleRate
  const cycles = Math.round(wav.frames / loopFrames)
  if (cycles < 1 || Math.abs(wav.frames - cycles * loopFrames) > TOLERANCE_FRAMES) {
    const actual = (wav.frames / wav.sampleRate).toFixed(4)
    throw new Error(`長さが 1 周(${seconds.toFixed(4)} 秒)の整数倍ではありません(${actual} 秒)`)
  }

  const cycleFrames = Math.round(loopFrames)
  const preFrames = Math.round(PREROLL_SECONDS * wav.sampleRate)
  if (preFrames > cycleFrames) throw new Error('ループが短すぎます')

  const bytes = (frames) => frames * wav.blockAlign
  const end = bytes(wav.frames)
  const start = end - bytes(cycleFrames)
  const cycle = wav.data.subarray(start, end)
  const head = cycle.subarray(0, bytes(preFrames))
  const tail = cycle.subarray(cycle.length - bytes(preFrames))

  return { data: Buffer.concat([tail, cycle, head]), cycles }
}

let failed = 0

for (const song of targets) {
  const seconds = loopSeconds(song)
  for (const slot of song.pads) {
    if (!slot) continue

    const source = join(sourceDir, song.id, `${slot.file}.wav`)
    const label = relative(root, source)
    try {
      const wav = parseWav(readFileSync(source))
      const { data, cycles } = pad(wav, seconds)
      const input = buildWav(wav.fmt, data)

      for (const format of formats) {
        const output = join(outputDir, song.id, `${slot.file}.${format}`)
        mkdirSync(dirname(output), { recursive: true })
        const result = spawnSync(
          'ffmpeg',
          ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'wav', '-i', 'pipe:0', ...ENCODERS[format], output],
          { input, maxBuffer: 1024 * 1024 * 64 },
        )
        if (result.error) throw result.error
        if (result.status !== 0) throw new Error(`ffmpeg が失敗しました: ${result.stderr.toString().trim()}`)

        const size = (statSync(output).size / 1024).toFixed(0)
        const note = cycles > 1 ? `(${cycles} 周のうち最後の 1 周)` : ''
        console.log(`${label} → ${relative(root, output)}  ${size} KB ${note}`)
      }
    } catch (error) {
      failed++
      const reason = error.code === 'ENOENT' && error.path === source ? 'ファイルがありません' : error.message
      console.error(`${label}: ${reason}`)
    }
  }
}

if (failed > 0) {
  console.error(`${failed} 件のトラックを変換できませんでした`)
  process.exit(1)
}
