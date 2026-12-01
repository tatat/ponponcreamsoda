import CardsWrapper from './cards-wrapper'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Mixer Cards | Pon Pon Creamsoda',
  robots: { index: false },
}

export default function MixerCardsPage() {
  return <CardsWrapper />
}
