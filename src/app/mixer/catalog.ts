// 曲とトラックの定義。scripts/mixer-audio.mjs からも読むので、型だけの構文と相対 import に限る。

export type Track = {
  /** 点灯時の色(#rrggbb)。消灯と明滅の色はここから計算する */
  color: string
  /** 音源の名前。拡張子は書かない */
  file: string
  /** エフェクトへ送る量(0〜1) */
  send?: { reverb?: number; delay?: number }
}

/** null は空きパッド */
export type Slot = Track | null

export type Pads = readonly [Slot, Slot, Slot, Slot, Slot, Slot, Slot, Slot]

export type Song = {
  /** URL の s。公開後は変えない */
  id: string
  /** プログレスの中に表示する */
  title: string
  /** 四分音符が 1 分間にいくつか */
  bpm: number
  /** ループの小節数 */
  bars: number
  /** 拍子。小節の長さを決める */
  meter: readonly [number, number]
  /** 明滅の間隔。四分音符で数え、ループの頭から繰り返す */
  pulse: readonly number[]
  fx?: {
    /** 残響の長さ(秒) */
    reverb?: { seconds: number }
    /** 間隔(四分音符)と、繰り返しの強さ(0〜1) */
    delay?: { beats: number; feedback: number }
  }
  pads: Pads
  /** t が無いときのパターン(t と同じ書式) */
  initial: string
}

export const PAD_COUNT = 8

/** 配信する音源の拡張子。全曲共通 */
export const AUDIO_EXTENSION = 'm4a'

/** 音源ファイルの前後に足してあるループの端の長さ(秒)。変換スクリプトと再生側で共有する */
export const PREROLL_SECONDS = 0.25

const drums: Track = { color: '#f9521f', file: 'drums' }
const bass: Track = { color: '#f9a91f', file: 'bass' }
const chords: Track = { color: '#1ff9b8', file: 'chords', send: { reverb: 0.5 } }
const arp: Track = { color: '#5a48fa', file: 'arp', send: { delay: 0.4, reverb: 0.2 } }
const lead: Track = { color: '#f91f6f', file: 'lead', send: { delay: 0.3, reverb: 0.4 } }

/** 仮の音源で動かすための曲 */
const a1: Song = {
  id: 'a1',
  title: 'DEMO LOOP',
  bpm: 96,
  bars: 4,
  meter: [4, 4],
  pulse: [1],
  fx: {
    reverb: { seconds: 1.8 },
    delay: { beats: 0.75, feedback: 0.35 },
  },
  // prettier-ignore
  pads: [
    drums, bass, chords, arp,
    lead,  null, null,   null,
  ],
  initial: '1',
}

/** 曲の切り替えを試すための、仮の 2 曲目 */
const a2: Song = {
  id: 'a2',
  title: 'DEMO SEVEN',
  bpm: 132,
  bars: 4,
  meter: [7, 8],
  pulse: [1, 1, 1.5],
  fx: {
    reverb: { seconds: 1.2 },
  },
  // prettier-ignore
  pads: [
    { color: '#1fc8f9', file: 'drums' }, { color: '#b6f91f', file: 'bass' }, null, null,
    { color: '#f9e71f', file: 'keys', send: { reverb: 0.5 } }, null, null, null,
  ],
  initial: '11',
}

/** 4 トラック、1 周 40 秒 */
const ioi: Song = {
  id: 'ioi',
  title: 'Interlude, or Improvisation',
  bpm: 96,
  bars: 16,
  meter: [4, 4],
  pulse: [1],
  // prettier-ignore
  pads: [
    { color: '#f9a91f', file: 'guitar' }, { color: '#f9521f', file: 'beat' }, { color: '#5a48fa', file: 'crow' }, { color: '#1ff9b8', file: 'piano' },
    null, null, null, null,
  ],
  initial: '01',
}

export const songs: readonly Song[] = [a1, a2, ioi]

export const findSong = (id: string, list: readonly Song[] = songs): Song | undefined =>
  list.find((song) => song.id === id)

export const audioUrl = (song: Song, track: Track): string => `/mixer/audio/${song.id}/${track.file}.${AUDIO_EXTENSION}`
