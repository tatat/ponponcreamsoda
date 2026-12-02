import { PAD_COUNT, PREROLL_SECONDS, audioUrl } from './catalog'
import type { Song } from './catalog'
import type { Pattern } from './cue'
import { beatSeconds, loopSeconds } from './timing'

/** トラックの on/off を切り替えるフェード(秒) */
const TRACK_FADE = 0.25
/** 曲を切り替えるクロスフェード(秒) */
const SONG_FADE = 0.4
/** 再生開始までの余裕(秒) */
const START_DELAY = 0.06
/** デコード済みの音源を残しておく曲数 */
const KEPT_SONGS = 2

type Buffers = (AudioBuffer | null)[]

type Deck = {
  song: Song
  loop: number
  pattern: Pattern
  out: GainNode
  /** out 以外の、このデッキが作ったノード。片づけるときにすべて切り離す */
  nodes: AudioNode[]
  gains: (GainNode | null)[]
  sources: (AudioBufferSourceNode | null)[]
  /** ループの頭が鳴る時刻。再生前は null */
  startedAt: number | null
}

export type EngineEvents = {
  /** トラックの音源が届いた */
  onLoaded?: (song: Song, pad: number) => void
}

const createImpulse = (ctx: BaseAudioContext, seconds: number): AudioBuffer => {
  const length = Math.max(1, Math.round(seconds * ctx.sampleRate))
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate)
  for (let channel = 0; channel < 2; channel++) {
    const data = impulse.getChannelData(channel)
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2.5
    }
  }
  return impulse
}

/**
 * 曲の全トラックを同期ループさせ、トラックごとのゲインのフェードで組み合わせを切り替える。
 * 曲の切り替えは、次の曲の準備ができ次第クロスフェードする。
 */
export class MixerEngine {
  private ctx: AudioContext
  private master: GainNode
  private cache = new Map<string, { song: Song; buffers: Buffers }>()
  private loading = new Set<string>()
  /** 画面に出している曲。再生前や読み込み中のこともある */
  private deck: Deck | null = null
  /** 切り替え中に鳴り続けている前の曲 */
  private outgoing: Deck | null = null
  private wanted = false

  constructor(private events: EngineEvents = {}) {
    const AudioContextClass =
      window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    this.ctx = new AudioContextClass()
    this.master = this.ctx.createGain()
    this.master.connect(this.ctx.destination)
  }

  get playing(): boolean {
    return this.wanted
  }

  /** 表示中の曲の、ループの頭からの経過秒。鳴っていなければ null */
  position(): number | null {
    const deck = this.deck
    if (!this.wanted || !deck || deck.startedAt === null) return null
    const elapsed = this.heardTime() - deck.startedAt
    return elapsed < 0 ? null : elapsed % deck.loop
  }

  /**
   * いまスピーカーから出ている音の時刻(AudioContext の時間軸)。
   * currentTime は音声処理のまとまりごとに段階的に進み、実際に聞こえるのは出力の遅れの分だけ後になる。
   * 画面の描画には、遅れを含めて滑らかに進む時刻を使う。
   */
  private heardTime(): number {
    const { ctx } = this
    const stamp = ctx.getOutputTimestamp?.()
    if (stamp?.contextTime && stamp.performanceTime) {
      const time = stamp.contextTime + (performance.now() - stamp.performanceTime) / 1000
      // 取得できた値がおかしいとき(一部の環境で古い値が返る)は使わない
      if (Math.abs(time - ctx.currentTime) < 1) return time
    }
    const latency = (ctx as AudioContext & { outputLatency?: number }).outputLatency || ctx.baseLatency || 0
    return ctx.currentTime - latency
  }

  isLoaded(song: Song, pad: number): boolean {
    return Boolean(this.cache.get(song.id)?.buffers[pad])
  }

  /** 曲とパターンを指定する。再生中に別の曲を指定すると、準備ができ次第切り替わる */
  setCue(song: Song, pattern: Pattern): void {
    if (this.deck?.song.id === song.id) {
      this.applyPattern(this.deck, pattern)
      this.tryStart()
      return
    }

    const previous = this.deck
    if (previous && previous.startedAt !== null) {
      if (this.outgoing) this.release(this.outgoing, 0)
      this.outgoing = previous
    } else if (previous) {
      this.release(previous, 0)
    }

    this.deck = this.createDeck(song, pattern)
    this.load(song)
    this.tryStart()
  }

  /** 再生を始める。ユーザーの操作の中で呼ぶ */
  async start(): Promise<void> {
    this.wanted = true
    const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession
    if (session) {
      try {
        // iPhone の消音スイッチがオンでも鳴らす
        session.type = 'playback'
      } catch {
        // 設定できない環境ではそのまま
      }
    }
    await this.ctx.resume()
    this.tryStart()
  }

  stop(): void {
    this.wanted = false
    if (this.outgoing) {
      this.release(this.outgoing, 0)
      this.outgoing = null
    }
    if (this.deck) {
      this.stopSources(this.deck)
      this.deck.startedAt = null
    }
  }

  dispose(): void {
    this.stop()
    void this.ctx.close()
  }

  private createDeck(song: Song, pattern: Pattern): Deck {
    const { ctx } = this
    const out = ctx.createGain()
    out.gain.value = 0
    out.connect(this.master)

    const nodes: AudioNode[] = []

    let reverb: ConvolverNode | null = null
    if (song.fx?.reverb) {
      reverb = ctx.createConvolver()
      reverb.buffer = createImpulse(ctx, song.fx.reverb.seconds)
      reverb.connect(out)
      nodes.push(reverb)
    }

    let delay: DelayNode | null = null
    if (song.fx?.delay) {
      const seconds = song.fx.delay.beats * beatSeconds(song)
      delay = ctx.createDelay(Math.max(1, seconds + 0.1))
      delay.delayTime.value = seconds
      const feedback = ctx.createGain()
      feedback.gain.value = Math.min(0.9, Math.max(0, song.fx.delay.feedback))
      delay.connect(feedback).connect(delay)
      delay.connect(out)
      nodes.push(delay, feedback)
    }

    const gains = song.pads.map((slot, pad) => {
      if (!slot) return null
      const gain = ctx.createGain()
      gain.gain.value = pattern[pad] ? 1 : 0
      gain.connect(out)
      nodes.push(gain)

      // エフェクトへはトラックのゲインを通った後から送る。off にすると響きだけが残って消える
      if (reverb && slot.send?.reverb) {
        const send = ctx.createGain()
        send.gain.value = slot.send.reverb
        gain.connect(send).connect(reverb)
        nodes.push(send)
      }
      if (delay && slot.send?.delay) {
        const send = ctx.createGain()
        send.gain.value = slot.send.delay
        gain.connect(send).connect(delay)
        nodes.push(send)
      }
      return gain
    })

    return {
      song,
      loop: loopSeconds(song),
      pattern,
      out,
      nodes,
      gains,
      sources: Array.from({ length: PAD_COUNT }, () => null),
      startedAt: null,
    }
  }

  private applyPattern(deck: Deck, pattern: Pattern): void {
    deck.pattern = pattern
    const now = this.ctx.currentTime
    deck.gains.forEach((gain, pad) => {
      if (!gain) return
      gain.gain.cancelScheduledValues(now)
      gain.gain.setValueAtTime(gain.gain.value, now)
      gain.gain.linearRampToValueAtTime(pattern[pad] ? 1 : 0, now + TRACK_FADE)
    })
  }

  private load(song: Song): void {
    let entry = this.cache.get(song.id)
    if (!entry) {
      entry = { song, buffers: Array.from({ length: PAD_COUNT }, () => null) }
      this.cache.set(song.id, entry)
      this.evict(song.id)
    }
    const { buffers } = entry

    // 最初に鳴らすトラックを先に取りに行く
    const wanted = this.deck?.song.id === song.id ? this.deck.pattern : []
    const order = song.pads
      .map((slot, pad) => ({ slot, pad }))
      .sort((a, b) => Number(Boolean(wanted[b.pad])) - Number(Boolean(wanted[a.pad])))

    for (const { slot, pad } of order) {
      const key = `${song.id}/${pad}`
      if (!slot || buffers[pad] || this.loading.has(key)) continue
      this.loading.add(key)

      fetch(audioUrl(song, slot))
        .then((response) => {
          if (!response.ok) throw new Error(`${response.status}`)
          return response.arrayBuffer()
        })
        .then((data) => this.ctx.decodeAudioData(data))
        .then((buffer) => {
          // 読み込み中にこの曲が一度手放されていても、今の置き場所に入れる
          const current = this.cache.get(song.id)
          if (!current) return
          current.buffers[pad] = buffer
          this.events.onLoaded?.(song, pad)
          this.onBuffer(song, pad)
        })
        .catch((error) => console.error(`音源を読み込めませんでした: ${audioUrl(song, slot)}`, error))
        .finally(() => this.loading.delete(key))
    }
  }

  /** 表示中の曲と直前の曲以外の音源を手放す */
  private evict(keepId: string): void {
    const keep = new Set([keepId, this.deck?.song.id, this.outgoing?.song.id])
    for (const id of this.cache.keys()) {
      if (this.cache.size <= KEPT_SONGS) break
      if (!keep.has(id)) this.cache.delete(id)
    }
  }

  private onBuffer(song: Song, pad: number): void {
    const deck = this.deck
    if (!deck || deck.song.id !== song.id) return
    if (deck.startedAt === null) this.tryStart()
    else this.startSource(deck, pad)
  }

  /** 鳴らすトラックが揃っていれば、表示中の曲を鳴らし始める */
  private tryStart(): void {
    const deck = this.deck
    if (!this.wanted || !deck || deck.startedAt !== null) return

    const buffers = this.cache.get(deck.song.id)?.buffers
    if (!buffers) return
    const ready = deck.song.pads.every((slot, pad) => !slot || !deck.pattern[pad] || buffers[pad])
    if (!ready) return

    const now = this.ctx.currentTime
    deck.startedAt = now + START_DELAY
    deck.song.pads.forEach((_slot, pad) => this.startSource(deck, pad))

    const fade = this.outgoing ? SONG_FADE : START_DELAY
    deck.out.gain.cancelScheduledValues(now)
    deck.out.gain.setValueAtTime(0, now)
    deck.out.gain.linearRampToValueAtTime(1, now + fade)

    if (this.outgoing) {
      this.release(this.outgoing, SONG_FADE)
      this.outgoing = null
    }
  }

  private startSource(deck: Deck, pad: number): void {
    const buffer = this.cache.get(deck.song.id)?.buffers[pad]
    const gain = deck.gains[pad]
    if (!buffer || !gain || deck.sources[pad] || deck.startedAt === null) return

    const source = this.ctx.createBufferSource()
    source.buffer = buffer
    source.loop = true
    // ファイルの前後にはループの端が足してある。内側のちょうど 1 周分だけを繰り返す
    const loopStart = Math.min(PREROLL_SECONDS, Math.max(0, buffer.duration - deck.loop))
    source.loopStart = loopStart
    source.loopEnd = Math.min(buffer.duration, loopStart + deck.loop)
    source.connect(gain)

    // 後から届いたトラックは、今のループ位置に合わせて合流させる
    const when = Math.max(this.ctx.currentTime + 0.02, deck.startedAt)
    source.start(when, loopStart + ((when - deck.startedAt) % deck.loop))
    deck.sources[pad] = source
  }

  private stopSources(deck: Deck, when = 0): void {
    deck.sources.forEach((source, pad) => {
      if (!source) return
      try {
        source.stop(when)
      } catch {
        // 既に停止済み
      }
      deck.sources[pad] = null
    })
  }

  /** デッキをフェードアウトさせて片づける */
  private release(deck: Deck, fade: number): void {
    const now = this.ctx.currentTime
    deck.out.gain.cancelScheduledValues(now)
    deck.out.gain.setValueAtTime(deck.out.gain.value, now)
    deck.out.gain.linearRampToValueAtTime(0, now + fade)
    this.stopSources(deck, now + fade + 0.05)
    window.setTimeout(
      () => {
        // ディレイは自分に戻る輪になっているので、出口だけでなく全部を切り離す
        for (const node of deck.nodes) node.disconnect()
        deck.out.disconnect()
      },
      (fade + 0.2) * 1000,
    )
  }
}
