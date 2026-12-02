export type Hsl = { h: number; s: number; l: number }

export type PadColors = {
  /** 点灯 */
  on: string
  /** 明滅の瞬間 */
  pulse: string
  /** 消灯 */
  off: string
}

const PULSE_LIGHTNESS = 12
const OFF_SATURATION = 15
const OFF_LIGHTNESS = 25

/** #rgb / #rrggbb を HSL(h: 0〜360、s・l: 0〜100)にする */
export const hexToHsl = (hex: string): Hsl => {
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim())
  if (!match) throw new Error(`色の指定が正しくありません: ${hex}`)

  const digits = match[1].length === 3 ? match[1].replace(/./g, '$&$&') : match[1]
  const r = parseInt(digits.slice(0, 2), 16) / 255
  const g = parseInt(digits.slice(2, 4), 16) / 255
  const b = parseInt(digits.slice(4, 6), 16) / 255

  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const delta = max - min
  const l = (max + min) / 2

  if (delta === 0) return { h: 0, s: 0, l: l * 100 }

  const s = delta / (1 - Math.abs(2 * l - 1))
  let h: number
  if (max === r) h = ((g - b) / delta) % 6
  else if (max === g) h = (b - r) / delta + 2
  else h = (r - g) / delta + 4

  return { h: (h * 60 + 360) % 360, s: s * 100, l: l * 100 }
}

const round = (value: number) => Math.round(value * 10) / 10

export const hslToCss = ({ h, s, l }: Hsl): string => `hsl(${round(h)} ${round(s)}% ${round(l)}%)`

/**
 * 明滅の色を、いちばん明るい色から点灯時の色まで steps 段階で並べる。
 * 先頭(0)が点灯時の色、末尾(steps)が明滅の瞬間の色。
 */
export const pulseSteps = (color: string, steps: number): string[] => {
  const hsl = hexToHsl(color)
  return Array.from({ length: steps + 1 }, (_, step) =>
    hslToCss({ ...hsl, l: Math.min(100, hsl.l + (PULSE_LIGHTNESS * step) / steps) }),
  )
}

/** 点灯時の色から、明滅と消灯の色を決める */
export const padColors = (color: string): PadColors => {
  const hsl = hexToHsl(color)
  return {
    on: hslToCss(hsl),
    pulse: hslToCss({ ...hsl, l: Math.min(100, hsl.l + PULSE_LIGHTNESS) }),
    off: hslToCss({ h: hsl.h, s: Math.min(hsl.s, OFF_SATURATION), l: OFF_LIGHTNESS }),
  }
}
