'use client'

import { useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Hinweis } from '@/components/ui/Abschnitt'
import Blatt from './Blatt'
import AngabeKarte from './AngabeKarte'
import SituationBlatt, { KindZeile, type KindLite } from './SituationBlatt'
import { SITUATIONEN, findeFrage, neueAngaben, offeneWiderrufe, type Angabe, type ErlaubnisZeile, type Situation } from '@/lib/gutZuWissen'
import { merkeGesehen, widerrufErledigt } from '@/app/actions/gutZuWissen'

/**
 * Einstieg für Lehrpersonen, nach Situation statt nach Kategorie. Diese Karte
 * kann am Beamer stehen: Sie zeigt nur Anzahlen, nie Namen oder Inhalte.
 */
export default function KlasseUeberblick({ classId, kinder, daten, zuletzt, heute, start = null }: {
  classId: string
  kinder: KindLite[]
  daten: { angaben: Angabe[]; erlaubnisse: ErlaubnisZeile[] } | null
  zuletzt: string | null
  heute: string
  /** Situation, die gleich offen sein soll (?ansicht=…). */
  start?: Situation | null
}) {
  const router = useRouter()
  const [, startTransition] = useTransition()
  const [offen, setOffen] = useState<Situation | 'neu' | 'widerruf' | null>(null)
  // Beim Öffnen festhalten: „gesehen“ leert die Liste sonst vor den Augen.
  const [neuListe, setNeuListe] = useState<Angabe[]>([])
  const [erledigt, setErledigt] = useState<Set<string>>(new Set())
  const [fehler, setFehler] = useState<string | null>(null)

  // Erst im Browser: Der Dialog hängt an document.body, das gibt es beim
  // Rendern am Server noch nicht.
  useEffect(() => { if (start) setOffen(start) }, [start])

  const neu = daten ? neueAngaben(daten.angaben, zuletzt, heute) : []
  const widerrufe = daten ? offeneWiderrufe(daten.erlaubnisse).filter(w => kinder.some(k => k.id === w.student_id)) : []
  const kindVon = (id: string) => kinder.find(k => k.id === id)

  function zeigeNeu() {
    setNeuListe(neu)
    setOffen('neu')
    const bis = neu.map(a => a.confirmed_at!).reduce((a, b) => (Date.parse(b) > Date.parse(a) ? b : a))
    merkeGesehen(classId, bis).then(() => startTransition(() => router.refresh())).catch(() => {})
  }

  async function entfernt(id: string) {
    setFehler(null)
    setErledigt(e => new Set(e).add(id))
    const r = await widerrufErledigt(id).catch(() => ({ error: 'Keine Verbindung.' }))
    if (r.error) {
      setErledigt(e => { const n = new Set(e); n.delete(id); return n })
      setFehler('Nicht gespeichert. Bitte nochmal versuchen.')
      return
    }
    startTransition(() => router.refresh())
  }

  return (
    <section className="kh-card p-4 sm:p-5">
      <h2 className="flex items-center gap-2 font-extrabold text-base text-kh-dark mb-1">
        <span className="msym text-[20px] text-kh-teal" style={{ fontVariationSettings: "'FILL' 1" }} aria-hidden="true">lightbulb</span>
        Gut zu wissen
      </h2>
      <p className="text-[14px] font-medium leading-snug text-kh-dark/75 mb-3">Die Eltern tragen ein, du schaust nach. Vorschlagen kannst du ihnen etwas beim einzelnen Kind oder im Mitteilungsheft.</p>
      {!daten ? (
        <Hinweis ton="achtung">Die Angaben der Eltern können gerade nicht geladen werden. Bitte nicht als „keine Angaben“ verstehen.</Hinweis>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
            {SITUATIONEN.map(s => (
              <button key={s.key} onClick={() => setOffen(s.key)}
                className="flex items-center gap-2.5 min-h-[60px] rounded-2xl bg-[#FAF8F3] ring-1 ring-inset ring-[#7C8A89]/20 px-3 py-2.5 text-left hover:ring-kh-teal/50 transition-shadow tap">
                <span className="msym text-[24px] flex-shrink-0" style={{ color: s.farbe, fontVariationSettings: "'FILL' 1" }} aria-hidden="true">{s.icon}</span>
                <span className="text-[14px] font-bold leading-tight text-kh-dark min-w-0">{s.titel}</span>
              </button>
            ))}
          </div>
          {(neu.length > 0 || widerrufe.length > 0) && (
            <div className="flex flex-col gap-2 mt-3">
              {neu.length > 0 && <Zeile icon="fiber_new" text={neu.length === 1 ? '1 neue Angabe ansehen' : `${neu.length} neue Angaben ansehen`} onClick={zeigeNeu} />}
              {widerrufe.length > 0 && <Zeile icon="hide_image" achtung text={widerrufe.length === 1 ? '1 Erlaubnis zurückgezogen: Bild entfernen' : `${widerrufe.length} Erlaubnisse zurückgezogen: Bilder entfernen`} onClick={() => setOffen('widerruf')} />}
            </div>
          )}
        </>
      )}

      {daten && offen && offen !== 'neu' && offen !== 'widerruf' && (
        <SituationBlatt situation={offen} kinder={kinder} angaben={daten.angaben} erlaubnisse={daten.erlaubnisse} heute={heute} onClose={() => setOffen(null)} />
      )}
      {offen === 'neu' && (
        <Blatt titel="Neu seit deinem letzten Blick" untertitel="Vertraulich. Nicht vor der Klasse öffnen." icon="fiber_new" onClose={() => setOffen(null)}>
          <div className="flex flex-col gap-4">
            {neuListe.map(a => {
              const k = kindVon(a.student_id)
              return k && <div key={a.id}><KindZeile kind={k} /><div className="mt-2"><AngabeKarte a={a} /></div></div>
            })}
          </div>
        </Blatt>
      )}
      {offen === 'widerruf' && (
        <Blatt titel="Zurückgezogene Erlaubnisse" untertitel="Bitte die Bilder entfernen oder entfernen lassen." icon="hide_image" farbe="#C98A2B" onClose={() => setOffen(null)}>
          <div className="flex flex-col gap-3">
            {widerrufe.filter(w => !erledigt.has(w.id)).map(w => {
              const k = kindVon(w.student_id)
              return k && (
                <div key={w.id} className="rounded-xl bg-[#FAF8F3] ring-1 ring-inset ring-[#7C8A89]/20 p-3">
                  <KindZeile kind={k} />
                  <p className="text-[14px] font-medium text-kh-dark/80 mt-1.5">
                    {findeFrage(w.frage)?.kurz ?? 'Frühere Erlaubnis'}, zurückgezogen am {new Date(w.answered_at).toLocaleDateString('de-AT', { day: 'numeric', month: 'long', timeZone: 'Europe/Vienna' })}
                  </p>
                  <button onClick={() => entfernt(w.id)} className="mt-2.5 min-h-[44px] px-4 rounded-full gradient-teal text-white text-[14px] font-bold tap">Ist entfernt</button>
                </div>
              )
            })}
            {widerrufe.every(w => erledigt.has(w.id)) && <p className="text-[14px] font-medium text-kh-dark/80">Alles erledigt.</p>}
            {fehler && <p role="alert" className="text-[14px] font-semibold text-[#B23F30]">{fehler}</p>}
          </div>
        </Blatt>
      )}
    </section>
  )
}

function Zeile({ icon, text, achtung = false, onClick }: { icon: string; text: string; achtung?: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} className={`w-full min-h-[48px] flex items-center gap-2.5 rounded-xl px-3 text-left tap ${achtung ? 'bg-kh-amber-light' : 'bg-kh-teal-light'}`}>
      <span className={`msym text-[22px] ${achtung ? 'text-[#8A5E14]' : 'text-kh-teal'}`} aria-hidden="true">{icon}</span>
      <span className="flex-1 min-w-0 text-[14px] font-bold text-kh-dark leading-tight">{text}</span>
      <span className="msym text-[20px] text-kh-leise" aria-hidden="true">chevron_right</span>
    </button>
  )
}
