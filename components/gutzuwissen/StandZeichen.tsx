import type { Stand } from '@/lib/gutZuWissen'

const ART: Record<Stand, [string, string]> = {
  ja: ['Ja', 'bg-kh-green-light text-[#1D6E4C]'],
  nein: ['Nein', 'bg-[#E9E5DB] text-kh-dark'],
  offen: ['Offen', 'bg-kh-amber-light text-[#7A5312]'],
}

/** Stand einer Foto-Erlaubnis, für Lehrpersonen. */
export default function StandZeichen({ stand }: { stand: Stand }) {
  const [text, farbe] = ART[stand]
  return <span className={`text-[13px] font-bold px-2.5 py-1 rounded-full flex-shrink-0 ${farbe}`}>{text}</span>
}
