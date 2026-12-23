'use client'

import { useState } from 'react'
import Link from 'next/link'
import Avatar from '@/components/ui/Avatar'
import { Hinweis } from '@/components/ui/Abschnitt'
import Blatt from './Blatt'
import AngabeKarte from './AngabeKarte'
import { FRAGEN, SITUATIONEN, findeFrage, fotoCheck, fuerSituation, type Angabe, type ErlaubnisZeile, type Situation } from '@/lib/gutZuWissen'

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
      <span className="flex-1 min-w-0 text-[14.5px] font-bold text-kh-dark truncate">{kind.full_name}</span>
      {rechts}
    </div>
  )
}

/** Eine Situation im Schulalltag und alles, was dafür zählt. */
export default function SituationBlatt({ situation, kinder, angaben, erlaubnisse, heute, mitDruck = true, onClose }: {
  situation: Situation
  kinder: KindLite[]
  angaben: Angabe[]
  erlaubnisse: ErlaubnisZeile[]
  heute: string
  mitDruck?: boolean
  onClose: () => void
}) {
  const s = SITUATIONEN.find(x => x.key === situation)!
  return (
    <Blatt titel={s.titel} untertitel="Vertraulich. Nicht vor der Klasse öffnen." icon={s.icon} farbe={s.farbe} onClose={onClose}>
      {situation === 'foto'
        ? <FotoCheck kinder={kinder} erlaubnisse={erlaubnisse} heute={heute} />
        : <Liste situation={situation} kinder={kinder} angaben={angaben} heute={heute} mitDruck={mitDruck} />}
    </Blatt>
  )
}

function Liste({ situation, kinder, angaben, heute, mitDruck }: { situation: Situation; kinder: KindLite[]; angaben: Angabe[]; heute: string; mitDruck: boolean }) {
  const { mit, ohne } = fuerSituation(kinder, angaben, situation, heute)
  return (
    <div className="flex flex-col gap-4">
      {mit.map(({ kind, angaben: a }) => (
        <div key={kind.id}>
          <KindZeile kind={kind} />
          <div className="flex flex-col gap-2 mt-2">{a.map(x => <AngabeKarte key={x.id} a={x} />)}</div>
        </div>
      ))}
      {ohne.length > 0 && (
        <div>
          <p className="text-[13.5px] font-extrabold text-kh-dark">{situation === 'ausflug' ? 'Keine Angabe' : 'Keine Angabe dazu'} ({ohne.length})</p>
          <p className="text-[13.5px] font-medium text-kh-muted leading-relaxed mt-0.5">{ohne.map(k => k.full_name.split(' ')[0]).join(', ')}</p>
        </div>
      )}
      <Hinweis ton="achtung">Keine Angabe heißt nicht, dass es nichts gibt. Es zählt weiterhin das Notfallblatt.</Hinweis>
      {situation === 'ausflug' && mitDruck && (
        <Link href="/ausflugsblatt" className="min-h-[48px] rounded-full bg-white ring-1 ring-inset ring-kh-border text-[14.5px] font-bold text-kh-dark flex items-center justify-center gap-2 hover:ring-kh-teal/50 tap">
          <span className="msym text-[20px]" aria-hidden="true">print</span>Ausflugsblatt drucken
        </Link>
      )}
    </div>
  )
}

const ZWECKE = FRAGEN.filter(f => f.gruppe !== 'name')
const NAME_TEXT = { voll: 'voller Name', vorname: 'nur Vorname', ohne: 'ohne Namen' } as const

function FotoCheck({ kinder, erlaubnisse, heute }: { kinder: KindLite[]; erlaubnisse: ErlaubnisZeile[]; heute: string }) {
  const [zweck, setZweck] = useState('website')
  const [amBild, setAmBild] = useState<Set<string>>(new Set())
  const { duerfen, nicht } = fotoCheck(kinder, erlaubnisse, zweck, heute)
  const kurz = findeFrage(zweck)!.kurz
  const gesperrt = nicht.filter(n => amBild.has(n.kind.id))

  function tippe(id: string) {
    setAmBild(prev => {
      const n = new Set(prev)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="text-[13.5px] font-bold text-kh-dark mb-1.5">Wofür ist das Bild?</p>
        <div className="flex flex-wrap gap-2">
          {ZWECKE.map(f => (
            <button key={f.key} aria-pressed={zweck === f.key} onClick={() => setZweck(f.key)}
              className={`min-h-[40px] px-3.5 rounded-full text-[13.5px] font-bold tap-sm ${zweck === f.key ? 'bg-kh-violet text-white' : 'bg-white text-kh-dark ring-1 ring-inset ring-kh-border'}`}>
              {f.kurz}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-2xl bg-[#FAF8F3] ring-1 ring-inset ring-[#7C8A89]/20 p-4">
        <p className="text-[19px] font-extrabold text-kh-dark" aria-live="polite">{duerfen.length} {duerfen.length === 1 ? 'darf' : 'dürfen'}, {nicht.length} nicht</p>
        {nicht.length > 0 && (
          <div className="flex flex-col gap-2.5 mt-3">
            {nicht.map(n => (
              <KindZeile key={n.kind.id} kind={n.kind} rechts={
                <span className={`text-[12.5px] font-bold px-2.5 py-1 rounded-full flex-shrink-0 ${n.stand === 'offen' ? 'bg-kh-amber-light text-[#7A5312]' : 'bg-[#E9E5DB] text-kh-dark'}`}>{n.stand === 'offen' ? 'Offen' : 'Nein'}</span>
              } />
            ))}
          </div>
        )}
        {nicht.some(n => n.stand === 'offen') && (
          <p className="text-[13px] font-medium leading-snug text-kh-muted mt-3"><b>Offen:</b> Die Familie hat noch nicht geantwortet. Das zählt als Nein.</p>
        )}
        {duerfen.length > 0 && (
          <details className="mt-3 group">
            <summary className="min-h-[44px] flex items-center gap-1 text-[13.5px] font-bold text-kh-teal cursor-pointer list-none [&::-webkit-details-marker]:hidden">
              Wer darf, und mit welchem Namen?
              <span className="msym text-[18px] transition-[rotate] group-open:rotate-180" aria-hidden="true">expand_more</span>
            </summary>
            <div className="flex flex-col gap-2.5 pt-1">
              {duerfen.map(d => <KindZeile key={d.kind.id} kind={d.kind} rechts={<span className="text-[12.5px] font-semibold text-kh-muted flex-shrink-0">{NAME_TEXT[d.name]}</span>} />)}
            </div>
          </details>
        )}
      </div>

      <div>
        <p className="text-[13.5px] font-bold text-kh-dark mb-1.5">Ein Bild prüfen: Wer ist darauf?</p>
        <div className="flex flex-wrap gap-2">
          {kinder.map(k => (
            <button key={k.id} aria-pressed={amBild.has(k.id)} onClick={() => tippe(k.id)}
              className={`min-h-[40px] px-3.5 rounded-full text-[13.5px] font-bold tap-sm ${amBild.has(k.id) ? 'bg-kh-dark text-white' : 'bg-white text-kh-dark ring-1 ring-inset ring-kh-border'}`}>
              {rufname(k, kinder)}
            </button>
          ))}
        </div>
        <div aria-live="polite">
          {amBild.size > 0 && (
            <div className={`flex items-start gap-2.5 rounded-xl px-3.5 py-3 mt-3 ${gesperrt.length ? 'bg-kh-red-light text-[#9A3526]' : 'bg-kh-green-light text-[#1D6E4C]'}`}>
              <span className="msym text-[20px]" style={{ fontVariationSettings: "'FILL' 1" }} aria-hidden="true">{gesperrt.length ? 'block' : 'check_circle'}</span>
              <p className="text-[14px] font-bold leading-snug">
                {gesperrt.length
                  ? `${kurz}: nicht mit ${gesperrt.map(g => rufname(g.kind, kinder)).join(', ')}`
                  : `${kurz}: Dieses Bild ist in Ordnung.`}
              </p>
            </div>
          )}
        </div>
      </div>
      <Hinweis>Kinder ohne Erlaubnis bitte nie sichtbar ausschließen. Besser ein anderes Motiv wählen, etwa von hinten oder nur die Hände.</Hinweis>
    </div>
  )
}

/** Vorname, bei Namensgleichheit mit Anfangsbuchstaben des Nachnamens. */
function rufname(k: KindLite, alle: KindLite[]): string {
  const [vor, ...rest] = k.full_name.split(' ')
  const doppelt = alle.some(a => a.id !== k.id && a.full_name.split(' ')[0] === vor)
  return doppelt && rest.length ? `${vor} ${rest[rest.length - 1][0]}.` : vor
}
