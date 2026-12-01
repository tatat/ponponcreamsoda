import { PAD_COUNT, findSong, songs as catalog } from './catalog'
import type { Song } from './catalog'

/** パッドごとの on/off。長さは PAD_COUNT */
export type Pattern = readonly boolean[]

export type Cue = {
  song: Song
  pattern: Pattern
  /** マニュアルモードで開始するか */
  manual: boolean
}

export type CueError = 'no-song' | 'unknown-song' | 'bad-pattern'

export type CueResult = { ok: true; cue: Cue } | { ok: false; reason: CueError }

export const MIXER_PATH = '/mixer/'

/**
 * `t` の文字列をパターンにする。左からパッド 0、1、2… の on/off。
 * 足りない桁は off、トラックのないパッドの桁は無視する。0 と 1 以外が入っていれば null。
 */
export const parsePattern = (text: string, song: Song): Pattern | null => {
  if (!/^[01]*$/.test(text)) return null
  return Array.from({ length: PAD_COUNT }, (_, index) => song.pads[index] !== null && text[index] === '1')
}

/** パターンを `t` の文字列にする。末尾の 0 は省く */
export const formatPattern = (pattern: Pattern): string => {
  const digits = Array.from({ length: PAD_COUNT }, (_, index) => (pattern[index] ? '1' : '0')).join('')
  return digits.replace(/0+$/, '') || '0'
}

export const parseCueParams = (params: URLSearchParams, list: readonly Song[] = catalog): CueResult => {
  const id = params.get('s')
  if (!id) return { ok: false, reason: 'no-song' }

  const song = findSong(id, list)
  if (!song) return { ok: false, reason: 'unknown-song' }

  const pattern = parsePattern(params.get('t') ?? song.initial, song)
  if (!pattern) return { ok: false, reason: 'bad-pattern' }

  return { ok: true, cue: { song, pattern, manual: params.get('m') === '1' } }
}

/**
 * QR から読んだ文字列を解釈する。
 * このアプリの URL でなければ null(エラーではなく、無視する対象)。
 */
export const parseCueText = (
  text: string,
  origins: readonly string[],
  list: readonly Song[] = catalog,
): CueResult | null => {
  let url: URL
  try {
    url = new URL(text.trim())
  } catch {
    return null
  }
  if (!origins.includes(url.origin)) return null
  if (url.pathname !== MIXER_PATH && `${url.pathname}/` !== MIXER_PATH) return null
  return parseCueParams(url.searchParams, list)
}

export const buildCueUrl = (origin: string, songId: string, pattern: Pattern): string =>
  `${origin}${MIXER_PATH}?s=${encodeURIComponent(songId)}&t=${formatPattern(pattern)}`

export const samePattern = (a: Pattern, b: Pattern): boolean =>
  Array.from({ length: PAD_COUNT }, (_, index) => Boolean(a[index]) === Boolean(b[index])).every(Boolean)
