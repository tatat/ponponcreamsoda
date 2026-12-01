import type { Song } from './catalog'

type Timed = Pick<Song, 'bpm' | 'bars' | 'meter'>

/** 1 小節の長さ(四分音符) */
export const beatsPerBar = (meter: readonly [number, number]): number => (meter[0] * 4) / meter[1]

/** 1 周の長さ(四分音符) */
export const loopBeats = (song: Timed): number => song.bars * beatsPerBar(song.meter)

export const beatSeconds = (song: Pick<Song, 'bpm'>): number => 60 / song.bpm

/** 1 周の長さ(秒) */
export const loopSeconds = (song: Timed): number => loopBeats(song) * beatSeconds(song)

/** 1 小節の長さ(秒) */
export const barSeconds = (song: Timed): number => beatsPerBar(song.meter) * beatSeconds(song)

/** 明滅が始まる時刻(秒)を、ループ 1 周ぶん昇順で返す */
export const pulseOnsets = (song: Timed & Pick<Song, 'pulse'>): number[] => {
  const total = loopBeats(song)
  const step = beatSeconds(song)
  const intervals = song.pulse.filter((value) => value > 0)
  if (intervals.length === 0) return []

  const onsets: number[] = []
  let beat = 0
  for (let i = 0; beat < total - 1e-9; i++) {
    onsets.push(beat * step)
    beat += intervals[i % intervals.length]
  }
  return onsets
}

/** 直近の明滅の開始からの経過秒。onsets は昇順 */
export const secondsSincePulse = (onsets: readonly number[], position: number): number => {
  let low = 0
  let high = onsets.length - 1
  let found = -1
  while (low <= high) {
    const mid = (low + high) >> 1
    if (onsets[mid] <= position) {
      found = mid
      low = mid + 1
    } else {
      high = mid - 1
    }
  }
  return found < 0 ? Infinity : position - onsets[found]
}

/**
 * 空きパッドを走る光の明るさ(0〜1)。
 * 小節の頭から order 番目のパッドへ順に進み、通り過ぎた後は tailSteps マス分の時間で消える。
 */
export const chaseLevel = (secondsInBar: number, order: number, stepSeconds = 0.11, tailSteps = 4): number => {
  const head = secondsInBar / stepSeconds
  if (head < order) return 0
  return Math.max(0, 1 - (head - order) / tailSteps)
}
