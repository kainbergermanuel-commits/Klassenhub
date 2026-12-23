import Avatar from '@/components/ui/Avatar'
import { angabeText, artInfo, gueltigBisText, zusatzText, type Angabe } from '@/lib/gutZuWissen'

export type KindLite = {
  id: string
  full_name: string
  avatar_color: string
  avatar_seed: string | null
  avatar_hair_color: string | null
  avatar_skin_color: string | null
}

export function KindZeile({ kind, rechts }: { kind: KindLite; rechts?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <Avatar name={kind.full_name} color={kind.avatar_color} seed={kind.avatar_seed} hairColor={kind.avatar_hair_color} skinColor={kind.avatar_skin_color} size={30} />
      <span className="flex-1 min-w-0 text-[15px] font-bold text-kh-dark truncate">{kind.full_name}</span>
      {rechts}
    </div>
  )
}

/**
 * Ein Kind mit allen passenden Angaben in EINER Karte, damit auch 25 Kinder
 * überschaubar bleiben. Die Gültigkeit steht nur da, wenn sie vor dem Ende
 * des Schuljahres abläuft: nur dann ist sie eine Information.
 */
export default function KindKarte({ kind, angaben }: { kind: KindLite; angaben: Angabe[] }) {
  const dringend = angaben.some(a => a.notfall)
  return (
    <div className={`rounded-xl overflow-hidden bg-[#FAF8F3] ring-1 ring-inset ${dringend ? 'ring-[#C95040]/45' : 'ring-[#7C8A89]/20'}`}>
      <div className="px-3 pt-2 pb-1"><KindZeile kind={kind} /></div>
      <ul>
        {angaben.map(a => {
          const info = artInfo(a.art)
          const zusatz = zusatzText(a)
          return (
            <li key={a.id} className={`flex items-start gap-2.5 pl-[17px] pr-3 py-1.5 last:pb-2.5 ${a.notfall ? 'bg-[#C95040]/10' : ''}`}>
              <span className="msym text-[20px] flex-shrink-0" style={{ color: info.farbe, fontVariationSettings: "'FILL' 1" }} aria-hidden="true">{info.icon}</span>
              <div className="flex-1 min-w-0 text-[14px] leading-snug text-kh-dark [overflow-wrap:anywhere]">
                {a.notfall && <span className="sr-only">Im Notfall wichtig: </span>}
                <span className={a.notfall ? 'font-bold' : 'font-semibold'}>{angabeText(a)}</span>
                {!a.valid_until.endsWith('-08-31') && <span className="font-medium text-kh-leise whitespace-nowrap"> ({gueltigBisText(a.valid_until)})</span>}
                {zusatz && <div className="font-medium text-kh-dark/80">{zusatz}</div>}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
