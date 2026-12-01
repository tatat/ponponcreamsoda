'use client'

import dynamic from 'next/dynamic'

const Mixer = dynamic(() => import('./mixer'), { ssr: false })

export default function MixerWrapper() {
  return <Mixer />
}
