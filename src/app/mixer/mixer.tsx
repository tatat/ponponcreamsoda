'use client'

import { css } from '@emotion/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { TbCamera, TbCameraOff, TbPlayerPlayFilled, TbPlayerStopFilled, TbX } from 'react-icons/tb'
import { siteOrigin } from '@/config'
import { PAD_COUNT } from './catalog'
import type { Song } from './catalog'
import { padColors, pulseSteps } from './color'
import { parseCueParams, parseCueText, samePattern } from './cue'
import type { Cue, Pattern } from './cue'
import { MixerEngine } from './engine'
import { QrScanner } from './scanner'
import type { CameraDevice } from './scanner'
import { barSeconds, chaseLevel, loopSeconds, pulseOnsets, secondsSincePulse } from './timing'

const CAMERA_KEY = 'mixer.camera'
/** 明滅が、いちばん明るい状態から点灯時の色に戻るまでの時間(秒) */
const PULSE_SECONDS = 0.22
/** 明滅の明るさの段階の数 */
const PULSE_STEPS = 12
/** 長押しと判定するまでの時間(ミリ秒) */
const LONG_PRESS = 500
/** トーストを出しておく時間(ミリ秒) */
const TOAST_DURATION = 2000
/** 同じ QR が映り続けているとみなす間隔(ミリ秒) */
const SAME_CODE_WINDOW = 3000
/** カメラの一覧を開いた長押しを離してから、外側のクリックを無視する時間(ミリ秒) */
const LIST_GUARD = 350
/** 指を離したことを検知できなかったときに、無視をやめるまでの時間(ミリ秒) */
const LIST_GUARD_TIMEOUT = 3000
const ERROR_TEXT = 'この QR は使えません'

const EMPTY_LIGHTNESS = 19.4
const CHASE_LIGHTNESS = 13
const emptyColor = (level: number) => `hsl(60 2% ${(EMPTY_LIGHTNESS + level * CHASE_LIGHTNESS).toFixed(1)}%)`

const colors = {
  outside: '#1b1b1a',
  ground: '#2c2c2a',
  panel: '#383836',
  control: '#444441',
  text: '#d3d1c7',
  fill: '#b4b2a9',
  error: '#c8322b',
  overlay: 'rgba(44, 44, 42, 0.8)',
}

const mono = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'

const styles = {
  root: css`
    --w: min(100vw, 56.25dvh);
    position: fixed;
    inset: 0;
    display: flex;
    justify-content: center;
    overflow: hidden;
    background: ${colors.outside};
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
    -webkit-tap-highlight-color: transparent;
    touch-action: manipulation;

    button {
      appearance: none;
      border: 0;
      border-radius: 0;
      margin: 0;
      padding: 0;
      font: inherit;
      color: inherit;
      cursor: pointer;
    }
  `,
  screen: css`
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 2px;
    width: var(--w);
    height: 100dvh;
    padding-bottom: env(safe-area-inset-bottom);
    box-sizing: border-box;
    background: ${colors.ground};
    color: ${colors.text};
    font-family: ${mono};
    font-size: calc(var(--w) / 30);
  `,
  camera: css`
    position: relative;
    flex: 1;
    min-height: 0;
    overflow: hidden;
    background: ${colors.panel};

    video {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
  `,
  toast: css`
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    padding: 0.5em 0.8em;
    background: ${colors.error};
    color: #fff;
  `,
  pads: css`
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 2px;
    flex: none;

    button {
      aspect-ratio: 1;
      background: ${emptyColor(0)};
      cursor: default;
    }
  `,
  padsManual: css`
    button[data-track] {
      cursor: pointer;
    }
  `,
  controls: css`
    display: flex;
    gap: 2px;
    flex: none;
    height: calc(var(--w) / 8);
  `,
  square: css`
    display: grid;
    place-items: center;
    flex: none;
    width: calc(var(--w) / 8);
    height: 100%;
    background: ${colors.control};
    font-size: calc(var(--w) / 18);
  `,
  squareActive: css`
    background: ${colors.text};
    color: ${colors.ground};
  `,
  progress: css`
    position: relative;
    flex: 1;
    min-width: 0;
    background: ${colors.panel};
  `,
  progressLabel: css`
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    padding: 0 0.8em;

    span {
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
  `,
  progressFill: css`
    background: ${colors.fill};
    color: ${colors.ground};
    clip-path: inset(0 100% 0 0);
  `,
  overlay: css`
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    width: 100%;
    background: ${colors.overlay};
  `,
  overlayMark: css`
    display: grid;
    place-items: center;
    width: calc(var(--w) * 0.3);
    aspect-ratio: 1;
    background: ${colors.text};
    color: ${colors.ground};
    font-size: calc(var(--w) * 0.12);
  `,
  list: css`
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    gap: 2px;
    padding-bottom: calc(var(--w) / 8 + 2px + env(safe-area-inset-bottom));
    box-sizing: border-box;
    background: ${colors.overlay};

    button {
      padding: 1em 0.8em;
      background: ${colors.control};
      text-align: left;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }

    button[aria-current='true'] {
      background: ${colors.text};
      color: ${colors.ground};
    }
  `,
  error: css`
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 1.2em;
    flex: 1;
  `,
  errorMark: css`
    display: grid;
    place-items: center;
    width: calc(var(--w) * 0.3);
    aspect-ratio: 1;
    background: ${colors.control};
    font-size: calc(var(--w) * 0.12);
  `,
}

const now = () => performance.now()

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

const readStoredCamera = (): string | undefined => {
  try {
    return window.localStorage.getItem(CAMERA_KEY) ?? undefined
  } catch {
    return undefined
  }
}

const storeCamera = (id: string) => {
  try {
    window.localStorage.setItem(CAMERA_KEY, id)
  } catch {
    // 保存できない環境では覚えない
  }
}

type WakeLockSentinelLike = { release: () => Promise<void> }

const requestWakeLock = async (): Promise<WakeLockSentinelLike | null> => {
  const wakeLock = (
    navigator as unknown as { wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> } }
  ).wakeLock
  try {
    return (await wakeLock?.request('screen')) ?? null
  } catch {
    return null
  }
}

function ErrorScreen() {
  return (
    <main css={styles.root}>
      <div css={styles.screen}>
        <div css={styles.error} role="alert">
          <div css={styles.errorMark}>
            <TbX aria-hidden />
          </div>
          <span>{ERROR_TEXT}</span>
        </div>
      </div>
    </main>
  )
}

function Player({ initial }: { initial: Cue }) {
  const [song, setSong] = useState<Song>(initial.song)
  const [pattern, setPattern] = useState<Pattern>(initial.pattern)
  const [started, setStarted] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [cameraOn, setCameraOn] = useState(false)
  const [toast, setToast] = useState(false)
  const [cameraList, setCameraList] = useState<{ devices: CameraDevice[]; current?: string } | null>(null)

  const engineRef = useRef<MixerEngine | null>(null)
  const scannerRef = useRef<QrScanner | null>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const padRefs = useRef<(HTMLButtonElement | null)[]>([])
  const fillRef = useRef<HTMLDivElement>(null)
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null)

  // イベントから読む最新の状態
  const cueRef = useRef({ song: initial.song, pattern: initial.pattern })
  const cameraOnRef = useRef(false)
  const playingRef = useRef(false)
  const lastErrorRef = useRef({ text: '', at: 0 })
  const toastTimerRef = useRef<number | null>(null)
  const pressRef = useRef<{ timer: number | null; long: boolean }>({ timer: null, long: false })
  const onTextRef = useRef<(text: string) => void>(() => undefined)
  const listGuardRef = useRef(0)
  /** カメラ起動の試行の番号。止めたり起動し直したりすると進み、古い試行の続きを無効にする */
  const cameraAttemptRef = useRef(0)
  const listRef = useRef<HTMLDivElement>(null)
  const cameraButtonRef = useRef<HTMLButtonElement>(null)
  /** カメラの一覧をキーボードで開いたか。開いたときと閉じたときのフォーカスの移動に使う */
  const listByKeyboardRef = useRef(false)
  const onKeyRef = useRef<(event: KeyboardEvent) => void>(() => undefined)
  const wantWakeLockRef = useRef(false)

  const applyCue = useCallback((nextSong: Song, nextPattern: Pattern) => {
    cueRef.current = { song: nextSong, pattern: nextPattern }
    setSong(nextSong)
    setPattern(nextPattern)
    engineRef.current?.setCue(nextSong, nextPattern)
  }, [])

  const showToast = useCallback(() => {
    setToast(true)
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => setToast(false), TOAST_DURATION)
  }, [])

  const handleText = useCallback(
    (text: string) => {
      const result = parseCueText(text, [window.location.origin, siteOrigin])
      // このアプリの URL でない QR は無視する
      if (!result) return

      if (!result.ok) {
        const at = now()
        const last = lastErrorRef.current
        const repeated = last.text === text && at - last.at < SAME_CODE_WINDOW
        lastErrorRef.current = { text, at }
        if (!repeated) showToast()
        return
      }

      const current = cueRef.current
      const { cue } = result
      if (cue.song.id === current.song.id && samePattern(cue.pattern, current.pattern)) return
      applyCue(cue.song, cue.pattern)
    },
    [applyCue, showToast],
  )

  useEffect(() => {
    onTextRef.current = handleText
  }, [handleText])

  const setCamera = useCallback((on: boolean) => {
    cameraOnRef.current = on
    setCameraOn(on)
  }, [])

  /** カメラを起動する。使えなければマニュアルモードに入る */
  const startCamera = useCallback(
    async (deviceId?: string) => {
      const scanner = scannerRef.current
      if (!scanner) return

      const preferred = deviceId ?? readStoredCamera()
      const attempt = ++cameraAttemptRef.current
      const stale = () => attempt !== cameraAttemptRef.current
      setCamera(true)
      try {
        await scanner.start(preferred)
      } catch (error) {
        // 待っている間にカメラを切られていたら、起動し直さない
        if (stale()) return
        try {
          if (!preferred) throw error
          await scanner.start()
        } catch (fallbackError) {
          if (stale()) return
          // 画面には何も出さない。原因を調べられるよう、理由だけコンソールに残す
          console.warn('[mixer] カメラを起動できませんでした:', fallbackError)
          setCamera(false)
        }
      }
    },
    [setCamera],
  )

  const stopCamera = useCallback(() => {
    cameraAttemptRef.current++
    scannerRef.current?.stop()
    setCamera(false)
  }, [setCamera])

  const acquireWakeLock = useCallback(() => {
    wantWakeLockRef.current = true
    void requestWakeLock().then((lock) => {
      if (!lock) return
      // 取得を待つ間に不要になった、または既に持っている場合は、すぐ手放す
      if (!wantWakeLockRef.current || wakeLockRef.current) {
        void lock.release().catch(() => undefined)
        return
      }
      wakeLockRef.current = lock
    })
  }, [])

  const releaseWakeLock = useCallback(() => {
    wantWakeLockRef.current = false
    void wakeLockRef.current?.release().catch(() => undefined)
    wakeLockRef.current = null
  }, [])

  const setPlayback = useCallback(
    (on: boolean) => {
      const engine = engineRef.current
      if (!engine) return
      playingRef.current = on
      setPlaying(on)
      if (on) {
        void engine.start()
        acquireWakeLock()
      } else {
        engine.stop()
        releaseWakeLock()
      }
    },
    [acquireWakeLock, releaseWakeLock],
  )

  // エンジンとスキャナの生成。音源の読み込みは最初のタップを待たずに始める
  useEffect(() => {
    const attempts = cameraAttemptRef
    const engine = new MixerEngine()
    engineRef.current = engine
    engine.setCue(cueRef.current.song, cueRef.current.pattern)

    const scanner = videoRef.current ? new QrScanner(videoRef.current, (text) => onTextRef.current(text)) : null
    scannerRef.current = scanner

    return () => {
      attempts.current++
      scanner?.dispose()
      engine.dispose()
      engineRef.current = null
      scannerRef.current = null
    }
  }, [])

  // 画面が裏に回ったらカメラを止め、戻ったら再開する
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) {
        cameraAttemptRef.current++
        scannerRef.current?.stop()
        return
      }
      if (cameraOnRef.current) void startCamera()
      if (playingRef.current) {
        // 画面が裏に回ると、スリープの抑止はブラウザ側で解除されている
        wakeLockRef.current = null
        acquireWakeLock()
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [startCamera, acquireWakeLock])

  useEffect(
    () => () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current)
      releaseWakeLock()
    },
    [releaseWakeLock],
  )

  const padColorList = useMemo(
    () =>
      song.pads.map((slot) =>
        slot ? { off: padColors(slot.color).off, steps: pulseSteps(slot.color, PULSE_STEPS) } : null,
      ),
    [song],
  )

  // パッドとプログレスの描画。React の再レンダリングを経由せず、エンジンの再生位置から毎フレーム決める
  useEffect(() => {
    const loop = loopSeconds(song)
    const bar = barSeconds(song)
    const onsets = pulseOnsets(song)
    const chase = !prefersReducedMotion()
    const painted: string[] = []
    let paintedProgress = ''
    let frame = 0

    const draw = () => {
      const engine = engineRef.current
      const position = engine?.position() ?? null
      // 明滅の明るさは、直近の拍からの経過時間だけで決める。描画が 1 コマ遅れても、次のコマで正しい明るさに戻る
      const sincePulse = position === null ? Infinity : secondsSincePulse(onsets, position)
      const pulseStep = Math.round(Math.max(0, 1 - sincePulse / PULSE_SECONDS) * PULSE_STEPS)
      const inBar = position === null ? null : position % bar

      let emptyOrder = 0
      for (let pad = 0; pad < PAD_COUNT; pad++) {
        const slot = song.pads[pad]
        const tone = padColorList[pad]
        let color: string
        if (slot && tone && engine?.isLoaded(song, pad)) {
          color = pattern[pad] && position !== null ? tone.steps[pulseStep] : tone.off
        } else if (slot) {
          // 音源が届くまでは空きパッドと同じ見た目
          color = emptyColor(0)
        } else {
          color = emptyColor(inBar !== null && chase ? chaseLevel(inBar, emptyOrder) : 0)
          emptyOrder++
        }

        if (painted[pad] !== color) {
          painted[pad] = color
          const element = padRefs.current[pad]
          if (element) element.style.backgroundColor = color
        }
      }

      const progress = `inset(0 ${(100 - (position === null ? 0 : position / loop) * 100).toFixed(2)}% 0 0)`
      if (paintedProgress !== progress) {
        paintedProgress = progress
        if (fillRef.current) fillRef.current.style.clipPath = progress
      }

      frame = requestAnimationFrame(draw)
    }

    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [song, pattern, padColorList])

  const begin = () => {
    setStarted(true)
    setPlayback(true)
    if (!initial.manual) void startCamera()
  }

  const togglePad = (pad: number) => {
    if (!started || cameraOn || !song.pads[pad]) return
    applyCue(
      song,
      pattern.map((value, index) => (index === pad ? !value : value)),
    )
  }

  const openCameraList = async (byKeyboard = false) => {
    listByKeyboardRef.current = byKeyboard
    if (byKeyboard) {
      listGuardRef.current = 0
    } else {
      // 長押しの指を離した瞬間のクリックで、開いたばかりの一覧が閉じないようにする
      listGuardRef.current = Infinity
      const release = () => {
        listGuardRef.current = now() + LIST_GUARD
      }
      window.addEventListener('pointerup', release, { once: true })
      window.addEventListener('pointercancel', release, { once: true })
      window.setTimeout(() => {
        if (listGuardRef.current === Infinity) release()
      }, LIST_GUARD_TIMEOUT)
    }

    try {
      const devices = await QrScanner.devices()
      setCameraList({ devices, current: scannerRef.current?.deviceId })
    } catch {
      // 一覧を取れない環境では何も出さない
    }
  }

  const dismissCameraList = () => {
    setCameraList(null)
    if (listByKeyboardRef.current) cameraButtonRef.current?.focus()
  }

  const closeCameraList = () => {
    if (now() < listGuardRef.current) return
    dismissCameraList()
  }

  const chooseCamera = (id: string) => {
    storeCamera(id)
    dismissCameraList()
    void startCamera(id)
  }

  const onListKeyDown = (event: React.KeyboardEvent) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    const items = Array.from(listRef.current?.querySelectorAll('button') ?? [])
    if (items.length === 0) return
    event.preventDefault()
    const index = items.indexOf(document.activeElement as HTMLButtonElement)
    const step = event.key === 'ArrowDown' ? 1 : -1
    items[(index + step + items.length) % items.length].focus()
  }

  const onCameraPointerDown = () => {
    const press = pressRef.current
    press.long = false
    if (press.timer !== null) window.clearTimeout(press.timer)
    press.timer = window.setTimeout(() => {
      press.long = true
      press.timer = null
      void openCameraList()
    }, LONG_PRESS)
  }

  const cancelCameraPress = () => {
    const press = pressRef.current
    if (press.timer !== null) window.clearTimeout(press.timer)
    press.timer = null
  }

  // タッチ端末の長押しは、タイマーより先にブラウザのコンテキストメニューとして届くことがある
  const onCameraContextMenu = (event: React.MouseEvent) => {
    event.preventDefault()
    event.stopPropagation()
    cancelCameraPress()
    if (pressRef.current.long) return
    pressRef.current.long = true
    void openCameraList()
  }

  const toggleCamera = () => {
    if (cameraOn) stopCamera()
    else void startCamera()
  }

  const onCameraClick = () => {
    cancelCameraPress()
    if (pressRef.current.long) {
      pressRef.current.long = false
      return
    }
    toggleCamera()
  }

  // キーボード: Space で再生と停止、C でカメラのオンとオフ、Shift+C でカメラの一覧
  const onKey = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return

    if (cameraList) {
      if (event.key === 'Escape') {
        event.preventDefault()
        dismissCameraList()
      }
      return
    }

    if (event.code === 'Space') {
      // ボタンにフォーカスがあるときは、そのボタンの操作に任せる
      const target = event.target instanceof Element ? event.target : null
      if (target?.closest('button, a, input, select, textarea')) return
      event.preventDefault()
      if (started) setPlayback(!playing)
      else begin()
      return
    }

    if (event.code === 'KeyC' && started) {
      event.preventDefault()
      if (event.shiftKey) void openCameraList(true)
      else toggleCamera()
    }
  }

  useEffect(() => {
    onKeyRef.current = onKey
  })

  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKeyRef.current(event)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])

  // キーボードで開いた一覧は、今のカメラ(なければ先頭)にフォーカスを移す
  useEffect(() => {
    if (!cameraList || !listByKeyboardRef.current) return
    const root = listRef.current
    const item = root?.querySelector<HTMLButtonElement>('button[aria-current="true"]') ?? root?.querySelector('button')
    item?.focus()
  }, [cameraList])

  const title = <span>{song.title}</span>

  return (
    <main css={styles.root} onContextMenu={(event) => event.preventDefault()}>
      <div css={styles.screen}>
        <div css={styles.camera}>
          <video ref={videoRef} playsInline muted hidden={!cameraOn} />
          {toast && (
            <div css={styles.toast} role="alert">
              {ERROR_TEXT}
            </div>
          )}
        </div>

        <div css={[styles.pads, started && !cameraOn && styles.padsManual]}>
          {song.pads.map((slot, pad) => (
            <button
              key={pad}
              type="button"
              ref={(element) => {
                padRefs.current[pad] = element
              }}
              data-track={slot ? '' : undefined}
              aria-label={slot ? `トラック ${pad + 1}` : undefined}
              aria-pressed={slot ? Boolean(pattern[pad]) : undefined}
              aria-disabled={slot ? cameraOn || !started : undefined}
              aria-hidden={slot ? undefined : true}
              tabIndex={slot && !cameraOn ? 0 : -1}
              onClick={() => togglePad(pad)}
            />
          ))}
        </div>

        <div css={styles.controls}>
          <button
            type="button"
            css={styles.square}
            aria-label={playing ? '停止' : '再生'}
            aria-keyshortcuts="Space"
            onClick={() => setPlayback(!playing)}
          >
            {playing ? <TbPlayerStopFilled aria-hidden /> : <TbPlayerPlayFilled aria-hidden />}
          </button>

          <div css={styles.progress}>
            <div css={styles.progressLabel}>{title}</div>
            <div css={[styles.progressLabel, styles.progressFill]} ref={fillRef} aria-hidden>
              {title}
            </div>
          </div>

          <button
            type="button"
            css={[styles.square, !cameraOn && styles.squareActive]}
            ref={cameraButtonRef}
            aria-keyshortcuts="C Shift+C"
            aria-label={cameraOn ? 'カメラを切る(長押しでカメラを選ぶ)' : 'カメラを使う(長押しでカメラを選ぶ)'}
            onPointerDown={onCameraPointerDown}
            onPointerLeave={cancelCameraPress}
            onPointerCancel={cancelCameraPress}
            onContextMenu={onCameraContextMenu}
            onClick={onCameraClick}
          >
            {cameraOn ? <TbCamera aria-hidden /> : <TbCameraOff aria-hidden />}
          </button>
        </div>

        {cameraList && (
          <div
            css={styles.list}
            ref={listRef}
            role="dialog"
            aria-label="カメラを選ぶ"
            onClick={closeCameraList}
            onKeyDown={onListKeyDown}
          >
            {cameraList.devices.map((device) => (
              <button
                key={device.id}
                type="button"
                aria-current={cameraOn && device.id === cameraList.current}
                onClick={(event) => {
                  event.stopPropagation()
                  chooseCamera(device.id)
                }}
              >
                {device.label}
              </button>
            ))}
          </div>
        )}

        {!started && (
          <button type="button" css={styles.overlay} aria-label="再生" aria-keyshortcuts="Space" onClick={begin}>
            <span css={styles.overlayMark}>
              <TbPlayerPlayFilled aria-hidden />
            </span>
          </button>
        )}
      </div>
    </main>
  )
}

export default function Mixer() {
  const [result] = useState(() => parseCueParams(new URLSearchParams(window.location.search)))
  return result.ok ? <Player initial={result.cue} /> : <ErrorScreen />
}
