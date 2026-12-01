import jsQR from 'jsqr'

export type ScanRequest = { id: number; data: ArrayBuffer; width: number; height: number }
export type ScanResponse = { id: number; text: string | null }

addEventListener('message', (event: MessageEvent<ScanRequest>) => {
  const { id, data, width, height } = event.data
  const result = jsQR(new Uint8ClampedArray(data), width, height, { inversionAttempts: 'dontInvert' })
  const response: ScanResponse = { id, text: result ? result.data : null }
  ;(postMessage as (message: ScanResponse) => void)(response)
})
