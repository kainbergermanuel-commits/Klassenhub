import { artInfo, angabeText, gueltigBisText, zusatzText, type Art } from '@/lib/gutZuWissen'

type Anzeige = { art: Art; body: string; zusatz: string | null; notfall: boolean; valid_until: string }

/** Eine Angabe, überall gleich: Eltern sehen in der Vorschau genau das, was
 *  die Lehrpersonen sehen. */
export default function AngabeKarte({ a, fuss, rechts, unten, gestrichelt = false }: {
  a: Anzeige
  /** Zusatz neben der Gültigkeit, z. B. „von der Familie“. */
  fuss?: string
  rechts?: React.ReactNode
  /** Zeile unter dem Text, z. B. „Zurückziehen“. */
  unten?: React.ReactNode
  /** Noch nicht bestätigt (Vorschlag). */
  gestrichelt?: boolean
}) {
  const info = artInfo(a.art)
  const zusatz = zusatzText(a)
  return (
    <div className={`flex items-start gap-3 rounded-xl px-3 py-2.5 ${a.notfall ? 'bg-[#FBF0EC]' : 'bg-[#FAF8F3]'} ${gestrichelt ? 'border border-dashed border-[#7C8A89]/60' : `ring-1 ring-inset ${a.notfall ? 'ring-[#C95040]/45' : 'ring-[#7C8A89]/20'}`}`}>
      <span className="w-9 h-9 rounded-[10px] flex items-center justify-center flex-shrink-0" style={{ background: `${info.farbe}1f` }}>
        <span className="msym text-[20px]" style={{ color: info.farbe, fontVariationSettings: "'FILL' 1" }} aria-hidden="true">{info.icon}</span>
      </span>
      <div className="flex-1 min-w-0">
        {a.notfall && <div className="text-[13px] font-extrabold text-[#B23F30]">Im Notfall wichtig</div>}
        <div className="font-semibold text-[15px] leading-snug text-kh-dark [overflow-wrap:anywhere]">{angabeText(a)}</div>
        {zusatz && <div className="text-[14px] font-medium leading-snug text-kh-dark/80 mt-0.5 [overflow-wrap:anywhere]">{zusatz}</div>}
        <div className="text-[13px] font-semibold text-kh-leise mt-0.5">{gueltigBisText(a.valid_until)}{fuss ? ` · ${fuss}` : ''}</div>
        {unten}
      </div>
      {rechts}
    </div>
  )
}
