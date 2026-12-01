'use client'

import dynamic from 'next/dynamic'

const Cards = dynamic(() => import('./cards'), { ssr: false })

export default function CardsWrapper() {
  return <Cards />
}
