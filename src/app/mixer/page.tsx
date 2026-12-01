import { siteOrigin } from '@/config'
import MixerWrapper from './mixer-wrapper'
import type { Metadata, ResolvingMetadata, Viewport } from 'next'

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#2c2c2a',
}

export async function generateMetadata(_props: unknown, parent: ResolvingMetadata): Promise<Metadata> {
  const metadata = await parent
  const siteName = metadata.title?.absolute ?? 'Pon Pon Creamsoda'
  const title = `Mixer | ${siteName}`
  const url = `${siteOrigin}/mixer/`

  return {
    title,
    openGraph: {
      type: 'website',
      siteName,
      url,
      title,
    },
  }
}

export default function MixerPage() {
  return <MixerWrapper />
}
