'use client'

import { css } from '@emotion/react'
import { useMemo, useState } from 'react'
import { songs } from '../catalog'
import type { Song } from '../catalog'
import { padColors } from '../color'
import { buildCueUrl, parsePattern } from '../cue'
import type { Pattern } from '../cue'
import { cardFileName, isLocalOrigin, normalizeOrigin, qrSvg, svgDataUrl } from './qr-svg'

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
  choices: css`
    display: flex;
    flex-direction: column;
    gap: 12px;
    max-width: 360px;
    margin-bottom: 24px;

    label {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    select,
    input {
      appearance: none;
      border: 0;
      border-radius: 0;
      padding: 8px 12px;
      background: #444441;
      color: inherit;
      font: inherit;
    }

    @media print {
      display: none;
    }
  `,
  card: css`
    display: flex;
    flex-direction: column;
    gap: 8px;
    max-width: 360px;
    break-inside: avoid;
  `,
  warning: css`
    align-self: flex-start;
    padding: 4px 8px;
    background: #c8322b;
    color: #fff;

    @media print {
      display: none;
    }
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
  download: css`
    align-self: flex-start;
    padding: 8px 12px;
    background: #444441;
    color: inherit;
    text-decoration: none;

    @media print {
      display: none;
    }
  `,
}

function SongCard({ song, origin }: { song: Song; origin: string }) {
  const local = isLocalOrigin(origin)
  const [pattern, setPattern] = useState<Pattern>(() => {
    const initial = parsePattern(song.initial, song)
    if (!initial) throw new Error(`${song.id} の initial が正しくありません: ${song.initial}`)
    return initial
  })
  const tones = useMemo(() => song.pads.map((slot) => (slot ? padColors(slot.color) : null)), [song])

  const url = buildCueUrl(origin, song.id, pattern)
  const svg = useMemo(() => qrSvg(url), [url])
  const download = useMemo(() => svgDataUrl(svg), [svg])
  const fileName = cardFileName(song.id, pattern, local ? origin : null)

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
      {local && <div css={styles.warning}>公開用の URL ではありません</div>}
      <a css={styles.download} href={download} download={fileName}>
        SVG をダウンロード
      </a>
    </section>
  )
}

/** 印刷用の QR を作るための制作ツール。URL を確かめ、曲を選んでから QR を出す */
export default function Cards() {
  const [text, setText] = useState(() => window.location.origin)
  const [songId, setSongId] = useState('')
  const origin = normalizeOrigin(text)
  const song = songs.find((item) => item.id === songId)

  return (
    <main css={styles.root}>
      <div css={styles.choices}>
        <label>
          URL
          <input
            type="url"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            value={text}
            aria-invalid={origin === null}
            onChange={(event) => setText(event.target.value)}
          />
        </label>
        {origin === null && <div css={styles.warning}>URL が正しくありません</div>}
        <label>
          曲
          <select value={songId} onChange={(event) => setSongId(event.target.value)}>
            <option value="">選んでください</option>
            {songs.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title}({item.id})
              </option>
            ))}
          </select>
        </label>
      </div>
      {origin && song && <SongCard key={`${origin} ${song.id}`} song={song} origin={origin} />}
    </main>
  )
}
