import qrcode from 'qrcode-generator'
import { formatPattern } from '../cue'
import type { Pattern } from '../cue'

/** QR の周りに空ける余白(セル数)。規格で必要とされる幅 */
const QUIET_ZONE = 4

/**
 * 文字列を QR にして、単体のファイルとしても使える SVG にする。
 * 座標は 1 セル = 1 で、横に並んだ黒いセルは 1 つの矩形にまとめる。
 */
export const qrSvg = (text: string): string => {
  const qr = qrcode(0, 'M')
  qr.addData(text)
  qr.make()

  const count = qr.getModuleCount()
  const size = count + QUIET_ZONE * 2

  const runs: string[] = []
  for (let row = 0; row < count; row++) {
    let start = -1
    for (let col = 0; col <= count; col++) {
      const dark = col < count && qr.isDark(row, col)
      if (dark && start < 0) start = col
      if (!dark && start >= 0) {
        runs.push(`M${start + QUIET_ZONE} ${row + QUIET_ZONE}h${col - start}v1h${start - col}z`)
        start = -1
      }
    }
  }

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" shape-rendering="crispEdges">`,
    `<rect width="${size}" height="${size}" fill="#fff"/>`,
    `<path fill="#000" d="${runs.join('')}"/>`,
    '</svg>',
  ].join('')
}

/** ダウンロード用のリンクに使う data URL */
export const svgDataUrl = (svg: string): string => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`

/** 入力された URL から、QR に使うオリジン(https://example.com の形)を取り出す。読めなければ null */
export const normalizeOrigin = (text: string): string | null => {
  try {
    const url = new URL(text.trim())
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.origin : null
  } catch {
    return null
  }
}

/** 公開用ではない URL(https でない、または自分の端末を指す)かどうか */
export const isLocalOrigin = (origin: string): boolean => {
  const url = new URL(origin)
  return url.protocol !== 'https:' || url.hostname === 'localhost' || /^[\d.]+$/.test(url.hostname)
}

/**
 * ダウンロードする SVG のファイル名。
 * 公開用ではない URL で作った QR は、取り違えないようにホスト名を付ける。
 */
export const cardFileName = (songId: string, pattern: Pattern, localOrigin: string | null): string => {
  const base = `mixer-${songId}-${formatPattern(pattern)}`
  if (!localOrigin) return `${base}.svg`
  const host = localOrigin.replace(/^[a-z]+:\/\//i, '').replace(/[^a-z0-9.]+/gi, '-')
  return `${base}-${host}.svg`
}
