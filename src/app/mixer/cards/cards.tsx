'use client'

import { css } from '@emotion/react'
import { useMemo, useState } from 'react'
import qrcode from 'qrcode-generator'
import { siteOrigin } from '@/config'
import { songs } from '../catalog'
import type { Song } from '../catalog'
import { padColors } from '../color'
import { buildCueUrl, parsePattern } from '../cue'
import type { Pattern } from '../cue'

const styles = {
  root: css`
    min-height: 100dvh;
    padding: 24px 16px 64px;
    box-sizing: border-box;
    background: #2c2c2a;
    color: #d3d1c7;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 13px;

    button {
      appearance: none;
      border: 0;
      border-radius: 0;
      margin: 0;
      font: inherit;
      color: inherit;
      cursor: pointer;
    }

    @media print {
      background: #fff;
      color: #000;
    }
  `,
  origins: css`
    display: flex;
    gap: 2px;
    margin-bottom: 24px;

    button {
      padding: 8px 12px;
      background: #444441;
    }

    button[aria-pressed='true'] {
      background: #d3d1c7;
      color: #2c2c2a;
    }

    @media print {
      display: none;
    }
  `,
  songs: css`
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
    gap: 32px 24px;
  `,
  card: css`
    display: flex;
    flex-direction: column;
    gap: 8px;
    break-inside: avoid;
  `,
  pads: css`
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 2px;

    button,
    span {
      aspect-ratio: 2;
      padding: 0;
      background: #323230;
    }

    @media print {
      display: none;
    }
  `,
  qr: css`
    background: #fff;

    svg {
      display: block;
      width: 100%;
      height: auto;
    }
  `,
  url: css`
    word-break: break-all;
    user-select: all;
  `,
}

function SongCard({ song, origin }: { song: Song; origin: string }) {
  const [pattern, setPattern] = useState<Pattern>(() => {
    const initial = parsePattern(song.initial, song)
    if (!initial) throw new Error(`${song.id} の initial が正しくありません: ${song.initial}`)
    return initial
  })
  const tones = useMemo(() => song.pads.map((slot) => (slot ? padColors(slot.color) : null)), [song])

  const url = buildCueUrl(origin, song.id, pattern)
  const svg = useMemo(() => {
    const qr = qrcode(0, 'M')
    qr.addData(url)
    qr.make()
    return qr.createSvgTag({ cellSize: 4, margin: 16, scalable: true })
  }, [url])

  return (
    <section css={styles.card}>
      <div>
        {song.title}({song.id})
      </div>
      <div css={styles.pads}>
        {song.pads.map((slot, pad) => {
          const tone = tones[pad]
          if (!slot || !tone) return <span key={pad} />
          return (
            <button
              key={pad}
              type="button"
              aria-label={`トラック ${pad + 1}`}
              aria-pressed={Boolean(pattern[pad])}
              style={{ background: pattern[pad] ? tone.on : tone.off }}
              onClick={() => setPattern(pattern.map((value, index) => (index === pad ? !value : value)))}
            />
          )
        })}
      </div>
      <div css={styles.qr} dangerouslySetInnerHTML={{ __html: svg }} />
      <div css={styles.url}>{url}</div>
    </section>
  )
}

/** 印刷用の QR を作るための制作ツール */
export default function Cards() {
  const origins = useMemo(() => Array.from(new Set([siteOrigin, window.location.origin])), [])
  const [origin, setOrigin] = useState(origins[0])

  return (
    <main css={styles.root}>
      <div css={styles.origins}>
        {origins.map((value) => (
          <button key={value} type="button" aria-pressed={value === origin} onClick={() => setOrigin(value)}>
            {value}
          </button>
        ))}
      </div>
      <div css={styles.songs}>
        {songs.map((song) => (
          <SongCard key={song.id} song={song} origin={origin} />
        ))}
      </div>
    </main>
  )
}
