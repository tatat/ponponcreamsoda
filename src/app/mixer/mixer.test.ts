import { describe, expect, it } from 'vitest'
import { PAD_COUNT, songs } from './catalog'
import type { Song } from './catalog'
import { padColors, hexToHsl, pulseSteps } from './color'
import { buildCueUrl, formatPattern, parseCueParams, parseCueText, parsePattern, samePattern } from './cue'
import { barSeconds, chaseLevel, loopSeconds, pulseOnsets, secondsSincePulse } from './timing'

const track = { color: '#ff0000', file: 'x' }

const song: Song = {
  id: 'a1',
  title: 'test',
  bpm: 120,
  bars: 2,
  meter: [4, 4],
  pulse: [1],
  pads: [track, track, track, track, track, null, null, null],
  initial: '1',
}

const list = [song]
const on = (...indexes: number[]) => Array.from({ length: PAD_COUNT }, (_, index) => indexes.includes(index))

describe('parsePattern', () => {
  it('左から順にパッドの on/off として読む', () => {
    expect(parsePattern('1011', song)).toEqual(on(0, 2, 3))
    expect(parsePattern('00001', song)).toEqual(on(4))
  })

  it('足りない桁は off、余った桁とトラックのないパッドの桁は無視する', () => {
    expect(parsePattern('1', song)).toEqual(on(0))
    expect(parsePattern('', song)).toEqual(on())
    expect(parsePattern('11111111', song)).toEqual(on(0, 1, 2, 3, 4))
    expect(parsePattern('1011000000001', song)).toEqual(on(0, 2, 3))
  })

  it('0 と 1 以外が入っていれば null', () => {
    expect(parsePattern('xyz', song)).toBeNull()
    expect(parsePattern('10 1', song)).toBeNull()
  })
})

describe('formatPattern', () => {
  it('末尾の 0 を省く', () => {
    expect(formatPattern(on(0, 2, 3))).toBe('1011')
    expect(formatPattern(on(4))).toBe('00001')
    expect(formatPattern(on())).toBe('0')
  })

  it('parsePattern と往復できる', () => {
    const pattern = on(1, 4)
    expect(parsePattern(formatPattern(pattern), song)).toEqual(pattern)
  })
})

describe('parseCueParams', () => {
  const parse = (query: string) => parseCueParams(new URLSearchParams(query), list)

  it('曲とパターンを読む', () => {
    expect(parse('s=a1&t=1011')).toEqual({ ok: true, cue: { song, pattern: on(0, 2, 3), manual: false } })
  })

  it('t が無ければ曲の初期パターン', () => {
    expect(parse('s=a1')).toEqual({ ok: true, cue: { song, pattern: on(0), manual: false } })
  })

  it('m=1 でマニュアル開始', () => {
    const result = parse('s=a1&t=1&m=1')
    expect(result.ok && result.cue.manual).toBe(true)
  })

  it('壊れた指定はエラー', () => {
    expect(parse('')).toEqual({ ok: false, reason: 'no-song' })
    expect(parse('t=1011')).toEqual({ ok: false, reason: 'no-song' })
    expect(parse('s=zz&t=1011')).toEqual({ ok: false, reason: 'unknown-song' })
    expect(parse('s=a1&t=xyz')).toEqual({ ok: false, reason: 'bad-pattern' })
  })
})

describe('parseCueText', () => {
  const origins = ['https://example.com']
  const parse = (text: string) => parseCueText(text, origins, list)

  it('このアプリの URL を読む', () => {
    expect(parse('https://example.com/mixer/?s=a1&t=1011')).toEqual({
      ok: true,
      cue: { song, pattern: on(0, 2, 3), manual: false },
    })
    expect(parse('https://example.com/mixer?s=a1')?.ok).toBe(true)
  })

  it('このアプリの URL でなければ null', () => {
    expect(parse('hello')).toBeNull()
    expect(parse('https://other.example/mixer/?s=a1')).toBeNull()
    expect(parse('https://example.com/books/01/?s=a1')).toBeNull()
  })

  it('このアプリの URL で中身が壊れていればエラー', () => {
    expect(parse('https://example.com/mixer/?s=zz')).toEqual({ ok: false, reason: 'unknown-song' })
    expect(parse('https://example.com/mixer/?s=a1&t=2')).toEqual({ ok: false, reason: 'bad-pattern' })
  })

  it('buildCueUrl と往復できる', () => {
    const url = buildCueUrl('https://example.com', 'a1', on(0, 2, 3))
    expect(url).toBe('https://example.com/mixer/?s=a1&t=1011')
    expect(parse(url)).toEqual({ ok: true, cue: { song, pattern: on(0, 2, 3), manual: false } })
  })
})

describe('samePattern', () => {
  it('on/off が同じなら true', () => {
    expect(samePattern(on(0, 2), on(0, 2))).toBe(true)
    expect(samePattern(on(0, 2), on(0))).toBe(false)
    expect(samePattern([true], on(0))).toBe(true)
  })
})

describe('timing', () => {
  it('ループと小節の長さを拍子から計算する', () => {
    expect(loopSeconds(song)).toBe(4)
    expect(barSeconds(song)).toBe(2)
    expect(loopSeconds({ bpm: 120, bars: 4, meter: [7, 8] })).toBe(7)
    expect(barSeconds({ bpm: 120, bars: 4, meter: [6, 8] })).toBe(1.5)
  })

  it('明滅の開始時刻をループの頭から繰り返して並べる', () => {
    expect(pulseOnsets(song)).toEqual([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5])
    expect(pulseOnsets({ bpm: 120, bars: 1, meter: [7, 8], pulse: [1, 1, 1.5] })).toEqual([0, 0.5, 1])
    expect(pulseOnsets({ bpm: 120, bars: 1, meter: [4, 4], pulse: [1.5, 1.5, 1] })).toEqual([0, 0.75, 1.5])
    expect(pulseOnsets({ bpm: 120, bars: 1, meter: [4, 4], pulse: [] })).toEqual([])
  })

  it('直近の明滅からの経過秒を返す', () => {
    const onsets = [0, 0.5, 1]
    expect(secondsSincePulse(onsets, 0)).toBe(0)
    expect(secondsSincePulse(onsets, 0.6)).toBeCloseTo(0.1)
    expect(secondsSincePulse(onsets, 2)).toBe(1)
    expect(secondsSincePulse([], 1)).toBe(Infinity)
  })

  it('空きパッドの光は順に進み、尾を引いて消える', () => {
    expect(chaseLevel(0, 0)).toBe(1)
    expect(chaseLevel(0, 1)).toBe(0)
    expect(chaseLevel(0.11, 1)).toBeCloseTo(1)
    expect(chaseLevel(0.22, 0)).toBeCloseTo(0.5)
    expect(chaseLevel(1, 0)).toBe(0)
  })
})

describe('color', () => {
  it('16 進の色を HSL にする', () => {
    expect(hexToHsl('#ff0000')).toEqual({ h: 0, s: 100, l: 50 })
    expect(hexToHsl('#0f0')).toEqual({ h: 120, s: 100, l: 50 })
    expect(hexToHsl('#808080').s).toBe(0)
    expect(() => hexToHsl('red')).toThrow()
  })

  it('点灯色から明滅と消灯の色を決める', () => {
    expect(padColors('#ff0000')).toEqual({
      on: 'hsl(0 100% 50%)',
      pulse: 'hsl(0 100% 62%)',
      off: 'hsl(0 15% 25%)',
    })
    expect(padColors('#808080').off).toBe('hsl(0 0% 25%)')
  })

  it('明滅の色を、点灯時の色からいちばん明るい色まで段階で並べる', () => {
    const steps = pulseSteps('#ff0000', 4)
    expect(steps).toEqual([
      'hsl(0 100% 50%)',
      'hsl(0 100% 53%)',
      'hsl(0 100% 56%)',
      'hsl(0 100% 59%)',
      'hsl(0 100% 62%)',
    ])
    expect(steps[0]).toBe(padColors('#ff0000').on)
    expect(steps[4]).toBe(padColors('#ff0000').pulse)
  })
})

describe('catalog', () => {
  it('曲 ID が重複していない', () => {
    const ids = songs.map((item) => item.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it.each(songs.map((item) => [item.id, item] as const))('%s の定義が読める', (_id, item) => {
    expect(parsePattern(item.initial, item)).not.toBeNull()
    expect(loopSeconds(item)).toBeGreaterThan(0)
    expect(pulseOnsets(item).length).toBeGreaterThan(0)
    for (const slot of item.pads) {
      if (slot) expect(() => padColors(slot.color)).not.toThrow()
    }
    const files = item.pads.flatMap((slot) => (slot ? [slot.file] : []))
    expect(new Set(files).size).toBe(files.length)
  })
})

describe('QR の往復', () => {
  it('カード用に作った QR を読むと、同じ曲とパターンに戻る', async () => {
    const { default: qrcode } = await import('qrcode-generator')
    const { default: jsQR } = await import('jsqr')

    const url = buildCueUrl('https://example.com', 'a1', on(0, 2, 3))
    const qr = qrcode(0, 'M')
    qr.addData(url)
    qr.make()

    const scale = 4
    const margin = 4
    const size = (qr.getModuleCount() + margin * 2) * scale
    const pixels = new Uint8ClampedArray(size * size * 4).fill(255)
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const row = Math.floor(y / scale) - margin
        const col = Math.floor(x / scale) - margin
        const inside = row >= 0 && col >= 0 && row < qr.getModuleCount() && col < qr.getModuleCount()
        if (inside && qr.isDark(row, col)) pixels.fill(0, (y * size + x) * 4, (y * size + x) * 4 + 3)
      }
    }

    const decoded = jsQR(pixels, size, size, { inversionAttempts: 'dontInvert' })
    expect(decoded?.data).toBe(url)
    expect(parseCueText(decoded?.data ?? '', ['https://example.com'], list)).toEqual({
      ok: true,
      cue: { song, pattern: on(0, 2, 3), manual: false },
    })
  })
})

describe('qrSvg', () => {
  it('QR の黒いセルを、余白つきの SVG にする', async () => {
    const { default: qrcode } = await import('qrcode-generator')
    const { qrSvg } = await import('./cards/qr-svg')

    const url = buildCueUrl('https://example.com', 'a1', on(0, 2, 3))
    const qr = qrcode(0, 'M')
    qr.addData(url)
    qr.make()
    const count = qr.getModuleCount()
    let dark = 0
    for (let row = 0; row < count; row++) for (let col = 0; col < count; col++) if (qr.isDark(row, col)) dark++

    const svg = qrSvg(url)
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true)
    expect(svg).toContain(`viewBox="0 0 ${count + 8} ${count + 8}"`)

    // 矩形の幅の合計が、黒いセルの数と一致する
    const widths = [...svg.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)].map((match) => Number(match[3]))
    expect(widths.reduce((sum, width) => sum + width, 0)).toBe(dark)
    // 余白の内側から始まる
    const starts = [...svg.matchAll(/M(\d+) (\d+)h/g)].flatMap((match) => [Number(match[1]), Number(match[2])])
    expect(Math.min(...starts)).toBe(4)
  })
})

describe('cardFileName', () => {
  it('曲 ID とパターンをファイル名にし、公開用でない URL はホスト名を付ける', async () => {
    const { cardFileName } = await import('./cards/qr-svg')
    expect(cardFileName('a1', on(0, 2, 3), null)).toBe('mixer-a1-1011.svg')
    expect(cardFileName('a1', on(0, 2, 3), 'http://localhost:3210')).toBe('mixer-a1-1011-localhost-3210.svg')
  })
})

describe('カード用の URL', () => {
  it('入力からオリジンを取り出す', async () => {
    const { normalizeOrigin } = await import('./cards/qr-svg')
    expect(normalizeOrigin('https://example.com')).toBe('https://example.com')
    expect(normalizeOrigin(' https://example.com/mixer/?s=a1 ')).toBe('https://example.com')
    expect(normalizeOrigin('http://localhost:3210/')).toBe('http://localhost:3210')
    expect(normalizeOrigin('example.com')).toBeNull()
    expect(normalizeOrigin('ftp://example.com')).toBeNull()
    expect(normalizeOrigin('')).toBeNull()
  })

  it('公開用でない URL を見分ける', async () => {
    const { isLocalOrigin } = await import('./cards/qr-svg')
    expect(isLocalOrigin('https://example.com')).toBe(false)
    expect(isLocalOrigin('http://example.com')).toBe(true)
    expect(isLocalOrigin('https://localhost:3210')).toBe(true)
    expect(isLocalOrigin('https://192.168.0.10:3210')).toBe(true)
  })
})
