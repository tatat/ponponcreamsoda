import type { ScanRequest, ScanResponse } from './scan-worker'

/** 読み取りの間隔(ミリ秒) */
const SCAN_INTERVAL = 250
/** デコーダに渡す画像の長辺(px) */
const SCAN_SIZE = 480

type BarcodeDetectorLike = { detect: (source: CanvasImageSource) => Promise<{ rawValue: string }[]> }
type BarcodeDetectorClass = {
  new (options: { formats: string[] }): BarcodeDetectorLike
  getSupportedFormats?: () => Promise<string[]>
}

export type CameraDevice = { id: string; label: string }

/**
 * カメラの映像から QR を読み、読めた文字列を渡すだけの層。
 * ブラウザ内蔵の検出器があれば使い、無ければ Web Worker 上のデコーダで読む。
 */
export class QrScanner {
  private stream: MediaStream | null = null
  private timer: number | null = null
  private busy = false
  private detector: BarcodeDetectorLike | null | undefined
  private worker: Worker | null = null
  private canvas: HTMLCanvasElement | null = null
  private generation = 0
  private requestId = 0
  private requests = new Map<number, { resolve: (text: string | null) => void; reject: (error: Error) => void }>()

  constructor(
    private video: HTMLVideoElement,
    private onText: (text: string) => void,
  ) {}

  get active(): boolean {
    return this.stream !== null
  }

  /** いま使っているカメラの ID */
  get deviceId(): string | undefined {
    return this.stream?.getVideoTracks()[0]?.getSettings().deviceId
  }

  /** カメラを起動して読み取りを始める。deviceId を省くと背面カメラを優先する */
  async start(deviceId?: string): Promise<void> {
    this.stop()
    const generation = ++this.generation

    const base = { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 15 } }
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: deviceId ? { ...base, deviceId: { exact: deviceId } } : { ...base, facingMode: { ideal: 'environment' } },
    })

    if (generation !== this.generation) {
      stream.getTracks().forEach((track) => track.stop())
      return
    }

    this.stream = stream
    this.video.srcObject = stream
    await this.video.play().catch(() => undefined)
    // 再生を待つ間に止められていたら、タイマーを仕掛けない
    if (generation !== this.generation) return
    this.timer = window.setInterval(() => void this.scan(), SCAN_INTERVAL)
  }

  stop(): void {
    this.generation++
    if (this.timer !== null) window.clearInterval(this.timer)
    this.timer = null
    this.stream?.getTracks().forEach((track) => track.stop())
    this.stream = null
    this.video.srcObject = null
    this.busy = false
  }

  dispose(): void {
    this.stop()
    this.worker?.terminate()
    this.worker = null
    this.failRequests()
  }

  /** 使えるカメラの一覧。名前はカメラの許可をもらった後でないと取れない */
  static async devices(): Promise<CameraDevice[]> {
    const devices = await navigator.mediaDevices.enumerateDevices()
    return devices
      .filter((device) => device.kind === 'videoinput' && device.deviceId)
      .map((device, index) => ({ id: device.deviceId, label: device.label || `Camera ${index + 1}` }))
  }

  private async scan(): Promise<void> {
    const { video } = this
    if (this.busy || !this.stream || !video.videoWidth) return
    this.busy = true
    const generation = this.generation
    try {
      const text = await this.decode(video)
      if (text && generation === this.generation) this.onText(text)
    } catch {
      // 次の回で読み直す
    } finally {
      if (generation === this.generation) this.busy = false
    }
  }

  private async decode(video: HTMLVideoElement): Promise<string | null> {
    const detector = await this.getDetector()
    if (detector) {
      const results = await detector.detect(video)
      return results[0]?.rawValue ?? null
    }

    const scale = Math.min(1, SCAN_SIZE / Math.max(video.videoWidth, video.videoHeight))
    const width = Math.max(1, Math.round(video.videoWidth * scale))
    const height = Math.max(1, Math.round(video.videoHeight * scale))

    this.canvas ??= document.createElement('canvas')
    const canvas = this.canvas
    if (canvas.width !== width) canvas.width = width
    if (canvas.height !== height) canvas.height = height
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) return null
    context.drawImage(video, 0, 0, width, height)
    const pixels = context.getImageData(0, 0, width, height).data.buffer

    return this.decodeInWorker(pixels, width, height)
  }

  private async getDetector(): Promise<BarcodeDetectorLike | null> {
    if (this.detector !== undefined) return this.detector
    this.detector = null
    const Detector = (window as unknown as { BarcodeDetector?: BarcodeDetectorClass }).BarcodeDetector
    if (Detector) {
      try {
        const formats = (await Detector.getSupportedFormats?.()) ?? ['qr_code']
        if (formats.includes('qr_code')) this.detector = new Detector({ formats: ['qr_code'] })
      } catch {
        this.detector = null
      }
    }
    return this.detector
  }

  private getWorker(): Worker {
    if (!this.worker) {
      const worker = new Worker(new URL('./scan-worker.ts', import.meta.url), { type: 'module' })
      // 応答は依頼の番号で突き合わせる。古い映像の結果が、別の依頼の結果として扱われないようにする
      worker.onmessage = (event: MessageEvent<ScanResponse>) => {
        const request = this.requests.get(event.data.id)
        this.requests.delete(event.data.id)
        request?.resolve(event.data.text)
      }
      worker.onerror = () => this.failRequests()
      this.worker = worker
    }
    return this.worker
  }

  private failRequests(): void {
    const error = new Error('QR のデコードに失敗しました')
    for (const request of this.requests.values()) request.reject(error)
    this.requests.clear()
  }

  private decodeInWorker(data: ArrayBuffer, width: number, height: number): Promise<string | null> {
    const worker = this.getWorker()
    const id = ++this.requestId
    return new Promise((resolve, reject) => {
      this.requests.set(id, { resolve, reject })
      const request: ScanRequest = { id, data, width, height }
      worker.postMessage(request, [data])
    })
  }
}
