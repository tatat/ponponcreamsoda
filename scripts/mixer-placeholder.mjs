// 仮の音源を合成して audio-src/<曲ID>/<file>.wav に書き出す。
// 本番の音源が揃うまでの置き換え用。音はループの終わりから頭へ回り込ませてあるので、継ぎ目はつながる。
//
//   npm run mixer:placeholder

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { songs } from '../src/app/mixer/catalog.ts'
import { beatSeconds, beatsPerBar, loopBeats, loopSeconds } from '../src/app/mixer/timing.ts'
import { buildWav, pcm16StereoFmt } from './mixer-wav.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const SAMPLE_RATE = 44100

const mtof = (note) => 440 * 2 ** ((note - 69) / 12)

const WAVES = {
  sine: (phase) => Math.sin(2 * Math.PI * phase),
  triangle: (phase) => 1 - 4 * Math.abs((phase % 1) - 0.5),
  // 高次倍音を抑えた矩形波・のこぎり波
  square: (phase) => [1, 3, 5, 7].reduce((sum, n) => sum + Math.sin(2 * Math.PI * n * phase) / n, 0) * 0.9,
  saw: (phase) => [1, 2, 3, 4, 5, 6].reduce((sum, n) => sum + Math.sin(2 * Math.PI * n * phase) / n, 0) * 0.6,
}

/** 1 周ぶんのステレオのバッファ。書き込みはループの長さで回り込む */
const createLoop = (seconds) => {
  const frames = Math.round(seconds * SAMPLE_RATE)
  const left = new Float32Array(frames)
  const right = new Float32Array(frames)

  const add = (time, duration, pan, sample) => {
    const start = Math.round(time * SAMPLE_RATE)
    const length = Math.round(duration * SAMPLE_RATE)
    for (let i = 0; i < length; i++) {
      const value = sample(i / SAMPLE_RATE, i / length)
      const index = (((start + i) % frames) + frames) % frames
      left[index] += value * (1 - Math.max(0, pan))
      right[index] += value * (1 + Math.min(0, pan))
    }
  }

  return {
    tone({ time, note, duration, gain, wave = 'sine', attack = 0.005, pan = 0, vibrato = 0 }) {
      const frequency = mtof(note)
      const shape = WAVES[wave]
      add(time, duration, pan, (t, progress) => {
        const envelope = Math.min(1, t / attack) * (1 - progress) ** 2
        return shape(frequency * t + vibrato * Math.sin(2 * Math.PI * 5 * t)) * envelope * gain
      })
    },
    kick({ time, gain = 0.9 }) {
      add(time, 0.35, 0, (t, progress) => {
        const phase = 45 * t + (105 / 30) * (1 - Math.exp(-30 * t))
        return Math.sin(2 * Math.PI * phase) * (1 - progress) ** 3 * gain
      })
    },
    noise({ time, duration, gain, pan = 0 }) {
      let previous = 0
      add(time, duration, pan, (_t, progress) => {
        const white = Math.random() * 2 - 1
        const high = white - previous
        previous = white
        return high * (1 - progress) ** 4 * gain
      })
    },
    toWav() {
      // 音が割れないよう、ピークが大きすぎるときは全体を下げる
      let peak = 0
      for (let i = 0; i < frames; i++) peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]))
      const scale = peak > 0.6 ? 0.6 / peak : 1

      const data = Buffer.alloc(frames * 4)
      for (let i = 0; i < frames; i++) {
        data.writeInt16LE(Math.round(left[i] * scale * 32767), i * 4)
        data.writeInt16LE(Math.round(right[i] * scale * 32767), i * 4 + 2)
      }
      return buildWav(pcm16StereoFmt(SAMPLE_RATE), data)
    },
  }
}

const CHORDS = [
  [57, 60, 64],
  [53, 57, 60],
  [55, 60, 64],
  [55, 59, 62],
]
const ROOTS = [45, 41, 36, 43]

/** 曲 ID → file → 合成の手順。time は四分音符で数える */
const RENDERERS = {
  a1: {
    drums: (loop, { beat, beats }) => {
      for (let i = 0; i < beats; i++) {
        loop.kick({ time: i * beat })
        if (i % 2 === 1) loop.noise({ time: i * beat, duration: 0.2, gain: 0.45 })
        loop.noise({ time: i * beat, duration: 0.05, gain: 0.12, pan: 0.3 })
        loop.noise({ time: (i + 0.5) * beat, duration: 0.05, gain: 0.2, pan: 0.3 })
      }
    },
    bass: (loop, { beat, bar, bars }) => {
      for (let b = 0; b < bars; b++) {
        for (let e = 0; e < bar * 2; e++) {
          const note = ROOTS[b % ROOTS.length] + (e % 2 ? 12 : 0)
          loop.tone({ time: (b * bar + e / 2) * beat, note, duration: 0.28, gain: 0.4, wave: 'saw' })
        }
      }
    },
    chords: (loop, { beat, bar, bars }) => {
      for (let b = 0; b < bars; b++) {
        for (const [index, note] of CHORDS[b % CHORDS.length].entries()) {
          const pan = (index - 1) * 0.4
          loop.tone({
            time: b * bar * beat,
            note,
            duration: bar * beat,
            gain: 0.14,
            wave: 'triangle',
            attack: 0.3,
            pan,
          })
        }
      }
    },
    arp: (loop, { beat, bar, bars }) => {
      const steps = [0, 1, 2, 3, 2, 1, 0, 1]
      for (let b = 0; b < bars; b++) {
        const chord = CHORDS[b % CHORDS.length]
        const tones = [...chord, chord[0] + 12].map((note) => note + 12)
        for (let s = 0; s < bar * 4; s++) {
          const pan = s % 2 ? 0.5 : -0.5
          loop.tone({
            time: (b * bar + s / 4) * beat,
            note: tones[steps[s % 8]],
            duration: 0.16,
            gain: 0.1,
            wave: 'square',
            pan,
          })
        }
      }
    },
    lead: (loop, { beat }) => {
      // [拍, 音の高さ, 長さ(拍)]
      const melody = [
        [0, 76, 1.5],
        [1.5, 72, 0.5],
        [2, 74, 2],
        [4, 72, 1.5],
        [5.5, 69, 0.5],
        [6, 72, 2],
        [8, 79, 1],
        [9, 76, 1],
        [10, 72, 2],
        [12, 74, 1.5],
        [13.5, 71, 0.5],
        [14, 67, 1.5],
      ]
      for (const [at, note, length] of melody) {
        loop.tone({ time: at * beat, note, duration: length * beat, gain: 0.22, attack: 0.02, vibrato: 0.08 })
      }
    },
  },
  a2: {
    drums: (loop, { beat, bar, bars }) => {
      for (let b = 0; b < bars; b++) {
        const start = b * bar
        for (const at of [0, 1, 2]) loop.kick({ time: (start + at) * beat, gain: at === 0 ? 0.9 : 0.6 })
        loop.noise({ time: (start + 2) * beat, duration: 0.18, gain: 0.4 })
        for (let e = 0; e < bar * 2; e++)
          loop.noise({ time: (start + e / 2) * beat, duration: 0.04, gain: 0.15, pan: -0.3 })
      }
    },
    bass: (loop, { beat, bar, bars }) => {
      const roots = [38, 38, 41, 36]
      for (let b = 0; b < bars; b++) {
        const root = roots[b % roots.length]
        for (const [at, note] of [
          [0, root],
          [1, root + 7],
          [2, root + 12],
          [3, root + 7],
        ]) {
          loop.tone({ time: (b * bar + at) * beat, note, duration: 0.3, gain: 0.4, wave: 'saw' })
        }
      }
    },
    keys: (loop, { beat, bar, bars }) => {
      const chords = [
        [62, 65, 69],
        [62, 65, 69],
        [65, 69, 72],
        [60, 64, 67],
      ]
      for (let b = 0; b < bars; b++) {
        for (const at of [0, 1, 2]) {
          for (const [index, note] of chords[b % chords.length].entries()) {
            const pan = (index - 1) * 0.5
            loop.tone({ time: (b * bar + at) * beat, note, duration: 0.35, gain: 0.12, wave: 'triangle', pan })
          }
        }
      }
    },
  },
}

for (const song of songs) {
  const renderers = RENDERERS[song.id]
  if (!renderers) {
    console.warn(`${song.id}: 仮音源の定義がないので飛ばします`)
    continue
  }

  const context = {
    beat: beatSeconds(song),
    beats: loopBeats(song),
    bar: beatsPerBar(song.meter),
    bars: song.bars,
  }

  for (const slot of song.pads) {
    if (!slot) continue
    const render = renderers[slot.file]
    if (!render) {
      console.warn(`${song.id}/${slot.file}: 仮音源の定義がないので飛ばします`)
      continue
    }

    const loop = createLoop(loopSeconds(song))
    render(loop, context)

    const output = join(root, 'audio-src', song.id, `${slot.file}.wav`)
    mkdirSync(dirname(output), { recursive: true })
    writeFileSync(output, loop.toWav())
    console.log(relative(root, output))
  }
}
