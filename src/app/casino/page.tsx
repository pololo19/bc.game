import type { Metadata } from 'next'
import { CasinoLobby } from '@/components/home/CasinoLobby'

export const metadata: Metadata = { title: 'Casino' }

export default function CasinoPage() {
  return <CasinoLobby />
}
