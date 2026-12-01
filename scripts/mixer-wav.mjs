// WAV(PCM)の読み書き。mixer の音源スクリプトで共有する。

/**
 * @typedef {object} Wav
 * @property {Buffer} fmt fmt チャンクの中身
 * @property {Buffer} data PCM データ
 * @property {number} sampleRate
 * @property {number} blockAlign 1 フレームのバイト数
 * @property {number} frames
 */

/**
 * @param {Buffer} buffer
 * @returns {Wav}
 */
export const parseWav = (buffer) => {
  if (buffer.toString('latin1', 0, 4) !== 'RIFF' || buffer.toString('latin1', 8, 12) !== 'WAVE') {
    throw new Error('WAV ファイルではありません')
  }

  let fmt = null
  let data = null
  for (let offset = 12; offset + 8 <= buffer.length;) {
    const id = buffer.toString('latin1', offset, offset + 4)
    const size = buffer.readUInt32LE(offset + 4)
    const body = buffer.subarray(offset + 8, Math.min(buffer.length, offset + 8 + size))
    if (id === 'fmt ') fmt = body
    if (id === 'data') data = body
    offset += 8 + size + (size % 2)
  }
  if (!fmt || !data) throw new Error('fmt または data チャンクがありません')

  const sampleRate = fmt.readUInt32LE(4)
  const blockAlign = fmt.readUInt16LE(12)
  return { fmt, data, sampleRate, blockAlign, frames: Math.floor(data.length / blockAlign) }
}

/**
 * @param {Buffer} fmt
 * @param {Buffer} data
 * @returns {Buffer}
 */
export const buildWav = (fmt, data) => {
  const header = Buffer.alloc(12)
  header.write('RIFF', 0, 'latin1')
  header.writeUInt32LE(4 + 8 + fmt.length + 8 + data.length, 4)
  header.write('WAVE', 8, 'latin1')

  const fmtHeader = Buffer.alloc(8)
  fmtHeader.write('fmt ', 0, 'latin1')
  fmtHeader.writeUInt32LE(fmt.length, 4)

  const dataHeader = Buffer.alloc(8)
  dataHeader.write('data', 0, 'latin1')
  dataHeader.writeUInt32LE(data.length, 4)

  return Buffer.concat([header, fmtHeader, fmt, dataHeader, data])
}

/**
 * 16bit ステレオの fmt チャンクを作る
 * @param {number} sampleRate
 * @returns {Buffer}
 */
export const pcm16StereoFmt = (sampleRate) => {
  const fmt = Buffer.alloc(16)
  fmt.writeUInt16LE(1, 0)
  fmt.writeUInt16LE(2, 2)
  fmt.writeUInt32LE(sampleRate, 4)
  fmt.writeUInt32LE(sampleRate * 4, 8)
  fmt.writeUInt16LE(4, 12)
  fmt.writeUInt16LE(16, 14)
  return fmt
}
