'use client'

import { useState } from 'react'
import Link from 'next/link'
import Avatar from '@/components/ui/Avatar'
import { Hinweis } from '@/components/ui/Abschnitt'
import Blatt from './Blatt'
import AngabeKarte from './AngabeKarte'
import StandZeichen from './StandZeichen'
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
      <span className="flex-1 min-w-0 text-[15px] font-bold text-kh-dark truncate">{kind.full_name}</span>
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
          <p className="text-[14px] font-extrabold text-kh-dark">{situation === 'ausflug' ? 'Keine Angabe' : 'Keine Angabe dazu'} ({ohne.length})</p>
          <p className="text-[14px] font-medium text-kh-leise leading-relaxed mt-0.5">{ohne.map(k => k.full_name.split(' ')[0]).join(', ')}</p>
        </div>
      )}
      <Hinweis ton="achtung">Keine Angabe heißt nicht, dass es nichts gibt. Es zählt weiterhin das Notfallblatt.</Hinweis>
      {situation === 'ausflug' && mitDruck && (
        <Link href="/ausflugsblatt" className="min-h-[48px] rounded-full bg-white ring-1 ring-inset ring-kh-border text-[15px] font-bold text-kh-dark flex items-center justify-center gap-2 hover:ring-kh-teal/50 tap">
          <span className="msym text-[20px]" aria-hidden="true">print</span>Ausflugsblatt drucken
        </Link>
      )}
    </div>
  )
}

function Aufklappen({ titel, children }: { titel: string; children: React.ReactNode }) {
  return (
    <details className="group">
      <summary className="min-h-[44px] flex items-center gap-1 text-[14px] font-bold text-kh-teal-tief cursor-pointer list-none [&::-webkit-details-marker]:hidden">
        {titel}<span className="msym text-[18px] transition-[rotate] group-open:rotate-180" aria-hidden="true">expand_more</span>
      </summary>
      <div className="flex flex-col gap-2.5 pt-1 pb-2">{children}</div>
    </details>
  )
}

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
        <p className="text-[14px] font-bold text-kh-dark mb-1.5">Wofür ist das Bild?</p>
        <div className="flex flex-wrap gap-2">
          {FRAGEN.map(f => (
            <button key={f.key} aria-pressed={zweck === f.key} onClick={() => setZweck(f.key)}
              className={`min-h-[44px] px-3.5 rounded-full text-[14px] font-bold tap-sm ${zweck === f.key ? 'bg-kh-teal-tief text-white' : 'bg-white text-kh-dark ring-1 ring-inset ring-kh-border'}`}>
              {f.kurz}
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className="text-[14px] font-bold text-kh-dark mb-1.5">Wer ist auf dem Bild?</p>
        <div className="flex flex-wrap gap-2">
          {kinder.map(k => (
            <button key={k.id} aria-pressed={amBild.has(k.id)} onClick={() => tippe(k.id)}
              className={`min-h-[44px] px-3.5 rounded-full text-[14px] font-bold tap-sm ${amBild.has(k.id) ? 'bg-kh-teal-tief text-white' : 'bg-white text-kh-dark ring-1 ring-inset ring-kh-border'}`}>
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
      <div className="rounded-2xl bg-[#FAF8F3] ring-1 ring-inset ring-[#7C8A89]/20 px-4 pt-4 pb-2">
        <p className="text-[17px] font-extrabold text-kh-dark" aria-live="polite">{duerfen.length} {duerfen.length === 1 ? 'darf' : 'dürfen'}, {nicht.length} nicht</p>
        {nicht.some(n => n.stand === 'offen') && (
          <p className="text-[14px] font-medium leading-snug text-kh-dark/80 mt-1">Bei {nicht.filter(n => n.stand === 'offen').length} hat die Familie noch nicht geantwortet. Das zählt als Nein.</p>
        )}
        {nicht.length > 0 && (
          <Aufklappen titel="Wer darf nicht?">
            {nicht.map(n => <KindZeile key={n.kind.id} kind={n.kind} rechts={<StandZeichen stand={n.stand} />} />)}
          </Aufklappen>
        )}
        {duerfen.length > 0 && <Aufklappen titel="Wer darf?">{duerfen.map(k => <KindZeile key={k.id} kind={k} />)}</Aufklappen>}
      </div>
      {zweck !== 'schulalltag' && <p className="text-[14px] font-medium leading-snug text-kh-dark/80">Den Eltern zugesagt: Auf Website und Social Media stehen keine Namen neben den Bildern.</p>}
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
